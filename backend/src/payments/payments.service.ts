import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderState,
  Prisma,
  QuizAccessMode,
  QuizReportMode,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { assertAdminTelegramId } from '../common/admin';
import { PrismaService } from '../prisma.service';
import type { TUser } from '../user/user.decorator';
import type { CreateOrderDto, RefundOrderDto } from './dto/payments.dto';

export interface TelegramPreCheckoutQuery {
  id: string;
  from: { id: number; username?: string };
  currency: string;
  total_amount: number;
  invoice_payload: string;
}

export interface TelegramSuccessfulPayment {
  currency: string;
  total_amount: number;
  invoice_payload: string;
  telegram_payment_charge_id: string;
  provider_payment_charge_id?: string;
}

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  private botToken(): string {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');
    return token;
  }

  isPaymentsEnabled(): boolean {
    return process.env.PAYMENTS_ENABLED === 'true';
  }

  private defaultReportPrice(): number {
    const raw = Number(process.env.STARS_REPORT_PRICE_XTR ?? 199);
    return Number.isInteger(raw) && raw >= 1 ? raw : 199;
  }

  private async botApi(method: string, payload?: Record<string, unknown>) {
    const response = await fetch(
      `https://api.telegram.org/bot${this.botToken()}/${method}`,
      payload
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        : undefined,
    );
    return response.json() as Promise<{
      ok: boolean;
      result?: unknown;
      description?: string;
    }>;
  }

  private entitlementKey(
    productType: string,
    userId: string,
    targetId: string,
  ): string {
    if (productType === 'QUIZ_ACCESS') return `quiz_access:${userId}:${targetId}`;
    if (productType === 'QUIZ_REPORT') return `quiz_report:${userId}:${targetId}`;
    if (productType === 'BETA_REPORT') return `beta_report:${userId}:${targetId}`;
    return `${productType.toLowerCase()}:${userId}:${targetId}`;
  }

  async getStatus(
    user: TUser,
    query: { quizId?: string; reportId?: string } = {},
  ) {
    const result: Record<string, unknown> = {
      paymentsEnabled: this.isPaymentsEnabled(),
      defaultReportPriceXtr: this.defaultReportPrice(),
    };

    if (query.quizId) {
      const quiz = await this.prisma.quiz.findUnique({
        where: { id: query.quizId },
      });
      if (!quiz) throw new NotFoundException('Тест не найден');
      const isOwner = quiz.authorId === user.id;
      const accessMode = quiz.accessMode ?? QuizAccessMode.FREE;
      const reportMode = quiz.reportMode ?? QuizReportMode.FREE;
      const accessEntitlement =
        accessMode === QuizAccessMode.PAID && !isOwner
          ? await this.prisma.entitlement.findUnique({
              where: {
                key: this.entitlementKey('QUIZ_ACCESS', user.id, quiz.id),
              },
            })
          : null;
      const reportEntitlement =
        reportMode === QuizReportMode.PREMIUM && !isOwner
          ? await this.prisma.entitlement.findUnique({
              where: {
                key: this.entitlementKey('QUIZ_REPORT', user.id, quiz.id),
              },
            })
          : null;
      result.quizId = quiz.id;
      result.accessMode = accessMode;
      result.reportMode = reportMode;
      result.accessPriceXtr =
        accessMode === QuizAccessMode.PAID
          ? quiz.priceXtr ?? this.defaultReportPrice()
          : null;
      result.reportPriceXtr =
        reportMode === QuizReportMode.PREMIUM
          ? quiz.priceXtr ?? this.defaultReportPrice()
          : null;
      result.hasQuizAccess =
        isOwner ||
        accessMode === QuizAccessMode.FREE ||
        Boolean(accessEntitlement && !accessEntitlement.revokedAt);
      result.hasReportAccess =
        isOwner ||
        reportMode === QuizReportMode.FREE ||
        Boolean(reportEntitlement && !reportEntitlement.revokedAt);
    }

    if (query.reportId) {
      const report = await this.prisma.betaReport.findUnique({
        where: { id: query.reportId },
        select: { id: true, userId: true },
      });
      result.reportId = query.reportId;
      if (!report) {
        result.hasReportAccess = false;
      } else {
        const ent = await this.prisma.entitlement.findUnique({
          where: {
            key: this.entitlementKey(
              'BETA_REPORT',
              report.userId,
              report.id,
            ),
          },
        });
        result.hasReportAccess = Boolean(
          report.userId === user.id && ent && !ent.revokedAt,
        );
      }
    }

    return result;
  }

  async createOrder(user: TUser, dto: CreateOrderDto) {
    if (!this.isPaymentsEnabled()) {
      throw new ForbiddenException('Оплата пока отключена');
    }

    let productType: string;
    let productSku: string;
    let targetId: string;
    let amountXtr: number;
    let title: string;
    let description: string;

    if (dto.product === 'quiz_access' || dto.product === 'quiz_report') {
      const quizId = dto.quizId || dto.targetId;
      if (!quizId) throw new BadRequestException('Не указан тест');
      const quiz = await this.prisma.quiz.findUnique({ where: { id: quizId } });
      if (!quiz) throw new NotFoundException('Тест не найден');
      if (quiz.authorId === user.id) {
        throw new BadRequestException('Автору теста доступ не требуется');
      }
      if (dto.product === 'quiz_access') {
        if ((quiz.accessMode ?? QuizAccessMode.FREE) !== QuizAccessMode.PAID) {
          throw new BadRequestException('Этот тест бесплатный');
        }
        productType = 'QUIZ_ACCESS';
        productSku = 'quiz_access';
        targetId = quiz.id;
        amountXtr = quiz.priceXtr ?? this.defaultReportPrice();
        title = `Доступ к тесту «${quiz.title}»`;
        description = 'Одноразовый доступ к прохождению теста в QuizLand';
      } else {
        if ((quiz.reportMode ?? QuizReportMode.FREE) !== QuizReportMode.PREMIUM) {
          throw new BadRequestException('У этого теста бесплатный отчёт');
        }
        productType = 'QUIZ_REPORT';
        productSku = 'quiz_report';
        targetId = quiz.id;
        amountXtr = quiz.priceXtr ?? this.defaultReportPrice();
        title = `Расширенный отчёт: «${quiz.title}»`;
        description = 'Полный отчёт и PDF с разбором результатов теста';
      }
    } else {
      const reportId = dto.reportId || dto.targetId;
      if (!reportId) throw new BadRequestException('Не указан отчёт');
      const report = await this.prisma.betaReport.findUnique({
        where: { id: reportId },
        select: { id: true, userId: true },
      });
      if (!report) throw new NotFoundException('Отчёт не найден');
      if (report.userId !== user.id) {
        throw new ForbiddenException('Нет доступа к отчёту');
      }
      productType = 'BETA_REPORT';
      productSku = 'iq_full_report';
      targetId = report.id;
      amountXtr = this.defaultReportPrice();
      title = 'Полный отчёт теста логического мышления';
      description = 'Расширенный отчёт и PDF с пояснениями к заданиям';
    }

    const key = this.entitlementKey(productType, user.id, targetId);
    const existing = await this.prisma.entitlement.findUnique({ where: { key } });
    if (existing && !existing.revokedAt) {
      return { alreadyOwned: true, hasAccess: true };
    }

    const invoicePayload = randomUUID();
    const order = await this.prisma.paymentOrder.create({
      data: {
        userId: user.id,
        telegramId: String(user.telegramId),
        productSku,
        productType,
        targetId,
        title,
        amountXtr,
        currency: 'XTR',
        state: OrderState.PENDING,
        invoicePayload,
      },
    });

    const invoiceResponse = await this.botApi('createInvoiceLink', {
      title,
      description,
      payload: invoicePayload,
      currency: 'XTR',
      prices: [{ label: title, amount: amountXtr }],
      provider_token: '',
    });

    if (!invoiceResponse.ok || typeof invoiceResponse.result !== 'string') {
      await this.prisma.paymentOrder.update({
        where: { id: order.id },
        data: { state: OrderState.FAILED },
      });
      throw new BadRequestException('Не удалось создать счёт на оплату');
    }

    return {
      alreadyOwned: false,
      orderId: order.id,
      amountXtr,
      currency: 'XTR',
      product: dto.product,
      targetId,
      invoiceLink: invoiceResponse.result,
    };
  }

  async handleBotMessage(message: {
    chat?: { id?: number | string };
    text?: string;
  }) {
    const text = String(message?.text || '').trim();
    if (!text.toLowerCase().startsWith('/paysupport')) return;
    const chatId = message?.chat?.id;
    if (!chatId) return;
    const supportText =
      process.env.PAYMENT_SUPPORT_TEXT ||
      'Поддержка QuizLand по оплате Telegram Stars: опишите проблему и номер заказа в ответ на это сообщение. Оплата — разовая покупка цифрового отчёта или доступа к тесту; подписка не оформляется. Если отчёт не открылся, мы проверим платёж и при необходимости оформим возврат Stars.';
    await this.botApi('sendMessage', {
      chat_id: chatId,
      text: supportText,
      disable_web_page_preview: true,
    }).catch(() => undefined);
  }

  async handlePreCheckout(query: TelegramPreCheckoutQuery) {
    try {
      const order = await this.prisma.paymentOrder.findUnique({
        where: { invoicePayload: query.invoice_payload },
      });
      const valid = Boolean(
        order &&
          order.state === OrderState.PENDING &&
          order.currency === query.currency &&
          order.amountXtr === query.total_amount &&
          order.telegramId === String(query.from?.id),
      );
      if (!valid) {
        await this.botApi('answerPreCheckoutQuery', {
          pre_checkout_query_id: query.id,
          ok: false,
          error_message: 'Заказ устарел или не совпадает. Попробуйте создать новый счёт.',
        });
        return;
      }
      await this.botApi('answerPreCheckoutQuery', {
        pre_checkout_query_id: query.id,
        ok: true,
      });
    } catch {
      try {
        await this.botApi('answerPreCheckoutQuery', {
          pre_checkout_query_id: query.id,
          ok: false,
          error_message: 'Не удалось проверить заказ. Попробуйте позже.',
        });
      } catch {
        // Telegram will expire the pre-checkout query itself.
      }
    }
  }

  async handleSuccessfulPayment(
    payment: TelegramSuccessfulPayment,
    payerTelegramId?: number | string,
  ) {
    const order = await this.prisma.paymentOrder.findUnique({
      where: { invoicePayload: payment.invoice_payload },
    });
    if (!order) return;
    if (order.state === OrderState.PAID) {
      if (order.telegramPaymentChargeId === payment.telegram_payment_charge_id) {
        return;
      }
      return;
    }
    if (
      order.currency !== payment.currency ||
      order.amountXtr !== payment.total_amount ||
      (payerTelegramId !== undefined &&
        order.telegramId !== String(payerTelegramId))
    ) {
      return;
    }

    const key = this.entitlementKey(
      order.productType,
      order.userId,
      order.targetId,
    );

    try {
      await this.prisma.$transaction(async (tx) => {
        const claim = await tx.paymentOrder.updateMany({
          where: { id: order.id, state: OrderState.PENDING },
          data: {
            state: OrderState.PAID,
            telegramPaymentChargeId: payment.telegram_payment_charge_id,
            paidAt: new Date(),
          },
        });
        if (claim.count === 0) return;
        await tx.entitlement.upsert({
          where: { key },
          update: { revokedAt: null, orderId: order.id, source: 'STARS' },
          create: {
            key,
            userId: order.userId,
            productSku: order.productSku,
            productType: order.productType,
            targetId: order.targetId,
            source: 'STARS',
            orderId: order.id,
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return;
      }
      throw error;
    }
  }

  async handleRefundedPayment(chargeId: string) {
    const order = await this.prisma.paymentOrder.findUnique({
      where: { telegramPaymentChargeId: chargeId },
    });
    if (!order) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.paymentOrder.updateMany({
        where: { id: order.id, state: OrderState.PAID },
        data: { state: OrderState.REFUNDED, refundedAt: new Date() },
      });
      await tx.entitlement.updateMany({
        where: {
          key: this.entitlementKey(
            order.productType,
            order.userId,
            order.targetId,
          ),
        },
        data: { revokedAt: new Date() },
      });
    });
  }

  async adminListOrders(actor: TUser) {
    assertAdminTelegramId(actor.telegramId);
    const orders = await this.prisma.paymentOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return orders;
  }

  async adminRefund(actor: TUser, dto: RefundOrderDto) {
    assertAdminTelegramId(actor.telegramId);
    const order = await this.prisma.paymentOrder.findUnique({
      where: { id: dto.orderId },
    });
    if (!order) throw new NotFoundException('Заказ не найден');
    if (order.state !== OrderState.PAID || !order.telegramPaymentChargeId) {
      throw new BadRequestException('Возврат возможен только для оплаченного заказа');
    }
    const response = await this.botApi('refundStarPayment', {
      user_id: Number(order.telegramId),
      telegram_payment_charge_id: order.telegramPaymentChargeId,
    });
    if (!response.ok) {
      throw new BadRequestException(
        response.description || 'Telegram не подтвердил возврат',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.paymentOrder.updateMany({
        where: { id: order.id, state: OrderState.PAID },
        data: { state: OrderState.REFUNDED, refundedAt: new Date() },
      });
      await tx.entitlement.updateMany({
        where: {
          key: this.entitlementKey(
            order.productType,
            order.userId,
            order.targetId,
          ),
        },
        data: { revokedAt: new Date() },
      });
      await tx.adminAudit.create({
        data: {
          action: 'payment.refund',
          actorTelegramId: String(actor.telegramId),
          targetId: order.id,
          details: {
            reason: dto.reason || null,
            amountXtr: order.amountXtr,
          } as Prisma.InputJsonValue,
        },
      });
    });
    return {
      ok: true,
      orderId: order.id,
      state: OrderState.REFUNDED,
    };
  }
}
