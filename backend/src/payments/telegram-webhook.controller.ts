import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  Post,
} from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { PaymentsService } from './payments.service';

@Controller('telegram')
export class TelegramWebhookController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Public()
  @Post('webhook')
  async webhook(
    @Headers('x-telegram-bot-api-secret-token') secret: string | undefined,
    @Body() update: any,
  ) {
    const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!expected || secret !== expected) {
      throw new ForbiddenException('Invalid webhook secret');
    }

    const preCheckout = update?.pre_checkout_query;
    if (preCheckout) {
      await this.paymentsService.handlePreCheckout(preCheckout);
    }

    const message = update?.message;
    if (message && !message.successful_payment && !message.refunded_payment) {
      await this.paymentsService.handleBotMessage(message);
    }
    if (message?.successful_payment) {
      await this.paymentsService.handleSuccessfulPayment(
        message.successful_payment,
        message.from?.id,
      );
    }
    if (message?.refunded_payment?.telegram_payment_charge_id) {
      await this.paymentsService.handleRefundedPayment(
        message.refunded_payment.telegram_payment_charge_id,
      );
    }

    return { ok: true };
  }
}
