import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  BetaAttemptStatus,
  BetaEnrollmentStatus,
  Prisma,
} from '@prisma/client';
import { createHmac, randomUUID } from 'crypto';
import { PrismaService } from '../prisma.service';
import type { TUser } from '../user/user.decorator';
import {
  BETA_CONSENT_VERSION,
  localize,
  localizeList,
  normalizeLocale,
  parseAnswers,
  parseInterpretations,
  parseTasks,
  type TBetaLocale,
  type TBetaTask,
} from './beta.types';
import type {
  BetaAdminResetDto,
  BetaAdminSettingsDto,
  BetaEnrollDto,
  BetaEventDto,
  BetaFinishAttemptDto,
  BetaStartAttemptDto,
  BetaSubmitAnswerDto,
} from './dto/create-beta.dto';

const DEFAULT_CAP = 50;
const DISCLAIMER: Record<TBetaLocale, string> = {
  ru: 'Экспериментальный тест. Не клиническая оценка и не официальный IQ-сертификат.',
  en: 'Experimental test. Not a clinical assessment and not an official IQ certificate.',
  vi: 'Bài kiểm tra thử nghiệm. Không phải đánh giá lâm sàng và không phải chứng chỉ IQ chính thức.',
};

@Injectable()
export class BetaService implements OnModuleInit, OnModuleDestroy {
  private cleanupTimer?: NodeJS.Timeout;
  private cleanupStartTimer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.BETA_RETENTION_SWEEP === 'false') return;
    const intervalRaw = Number(
      process.env.BETA_RETENTION_SWEEP_INTERVAL_MS ?? 24 * 60 * 60 * 1000,
    );
    const interval =
      Number.isFinite(intervalRaw) && intervalRaw >= 60_000
        ? intervalRaw
        : 24 * 60 * 60 * 1000;
    const sweep = () => {
      void this.runCleanup().catch(() => undefined);
    };
    this.cleanupStartTimer = setTimeout(sweep, 10_000);
    this.cleanupStartTimer.unref?.();
    this.cleanupTimer = setInterval(sweep, interval);
    this.cleanupTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.cleanupStartTimer) clearTimeout(this.cleanupStartTimer);
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  private getTestTelegramIds(): Set<string> {
    return new Set(
      (process.env.BETA_TEST_TELEGRAM_IDS ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
        .slice(0, 5),
    );
  }

  private isTestTelegramId(telegramId: string | number): boolean {
    return this.getTestTelegramIds().has(String(telegramId));
  }

  private normalizePlatform(raw?: string | null): string | null {
    if (typeof raw !== 'string') return null;
    const value = raw.trim().toLowerCase().slice(0, 32);
    return value || null;
  }

  private normalizeCampaign(raw?: string | null): string {
    const value = (raw ?? '').trim().toLowerCase();
    if (!value) return 'beta';
    if (!/^beta(?:_[a-z0-9_-]{1,40})?$/.test(value)) {
      throw new BadRequestException('Некорректный код приглашения');
    }
    return value;
  }

  private normalizeCampaignForUser(
    raw: string | null | undefined,
    userId: string,
  ): string {
    try {
      return this.normalizeCampaign(raw);
    } catch (error) {
      void this.recordEventInternal('invalid_invite', userId, {
        payload: {
          campaign: String(raw ?? '').slice(0, 64),
        } as Prisma.InputJsonValue,
      });
      throw error;
    }
  }

  private getSubjectKey(userId: string): string {
    const secret =
      process.env.ANALYTICS_HASH_SECRET ||
      process.env.TELEGRAM_BOT_TOKEN ||
      'quizland-analytics';
    return createHmac('sha256', secret).update(userId).digest('hex').slice(0, 32);
  }

  private async recordEventInternal(
    eventName: string,
    userId: string | null,
    data: {
      campaignCode?: string | null;
      locale?: TBetaLocale;
      platform?: string | null;
      payload?: Prisma.InputJsonValue;
    } = {},
  ) {
    try {
      await this.prisma.betaAnalyticsEvent.create({
        data: {
          eventName,
          subjectKey: userId ? this.getSubjectKey(userId) : null,
          campaignCode: data.campaignCode ?? null,
          locale: data.locale ?? null,
          platform: data.platform ?? null,
          payload: data.payload,
        },
      });
    } catch {
      // Analytics must never break the beta flow.
    }
  }

  private async getSettings() {
    const existing = await this.prisma.betaSettings.findUnique({
      where: { id: 'default' },
    });
    if (existing) return existing;
    try {
      return await this.prisma.betaSettings.create({
        data: { id: 'default', enrollmentEnabled: true },
      });
    } catch {
      return this.prisma.betaSettings.findUniqueOrThrow({
        where: { id: 'default' },
      });
    }
  }

  private async getQuota() {
    const existing = await this.prisma.betaQuota.findUnique({
      where: { id: 'beta' },
    });
    if (existing) return existing;
    const capRaw = Number(process.env.BETA_CAP ?? DEFAULT_CAP);
    const cap = Number.isFinite(capRaw) && capRaw > 0 ? Math.floor(capRaw) : DEFAULT_CAP;
    try {
      return await this.prisma.betaQuota.create({
        data: { id: 'beta', cap, used: 0 },
      });
    } catch {
      return this.prisma.betaQuota.findUniqueOrThrow({ where: { id: 'beta' } });
    }
  }

  private async getActiveVersion() {
    const version = await this.prisma.betaQuizVersion.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!version) {
      throw new ServiceUnavailableException('Тест ещё не настроен');
    }
    return version;
  }

  private enrollmentView(enrollment: {
    status: BetaEnrollmentStatus;
    campaignCode: string | null;
    consentVersion: string | null;
    consentAcceptedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      status: enrollment.status,
      campaignCode: enrollment.campaignCode,
      consentVersion: enrollment.consentVersion,
      consentAcceptedAt: enrollment.consentAcceptedAt,
      createdAt: enrollment.createdAt,
    };
  }

  async getStatus(
    user: TUser,
    campaignRaw?: string,
    langRaw?: string,
    platformRaw?: string,
  ) {
    const campaignCode = this.normalizeCampaignForUser(campaignRaw, user.id);
    const locale = normalizeLocale(langRaw, normalizeLocale(user.language_code));
    const platform = this.normalizePlatform(platformRaw);
    const [settings, quota, version, enrollment] = await Promise.all([
      this.getSettings(),
      this.getQuota(),
      this.prisma.betaQuizVersion.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.betaEnrollment.findUnique({ where: { userId: user.id } }),
    ]);

    let attempt:
      | null
      | {
          id: string;
          status: BetaAttemptStatus;
          attemptNumber: number;
          startedAt: Date;
          completedAt: Date | null;
          reportId: string | null;
        } = null;

    if (enrollment) {
      const latest = await this.prisma.betaAttempt.findFirst({
        where: { userId: user.id },
        orderBy: { attemptNumber: 'desc' },
        include: { report: { select: { id: true } } },
      });
      if (latest) {
        attempt = {
          id: latest.id,
          status: latest.status,
          attemptNumber: latest.attemptNumber,
          startedAt: latest.startedAt,
          completedAt: latest.completedAt,
          reportId: latest.report?.id ?? null,
        };
      }
    }

    await this.recordEventInternal('visit', user.id, {
      campaignCode,
      locale,
      platform,
    });

    const tasks = version ? parseTasks(version.tasks) : [];

    return {
      campaignCode,
      locale,
      consentVersion: BETA_CONSENT_VERSION,
      enrollmentEnabled: settings.enrollmentEnabled,
      quota: {
        cap: quota.cap,
        used: quota.used,
        remaining: Math.max(0, quota.cap - quota.used),
      },
      version: version
        ? {
            version: version.version,
            title: localize(version.title as Record<string, string>, locale),
            description: localize(
              version.description as Record<string, string>,
              locale,
            ),
            taskCount: tasks.length,
            timeLimitSeconds: version.timeLimitSeconds ?? null,
          }
        : null,
      enrollment: enrollment ? this.enrollmentView(enrollment) : null,
      attempt,
    };
  }

  async enroll(user: TUser, dto: BetaEnrollDto) {
    const campaignCode = this.normalizeCampaignForUser(
      dto.campaignCode,
      user.id,
    );
    const locale = normalizeLocale(dto.locale, normalizeLocale(user.language_code));
    const platform = this.normalizePlatform(dto.platform);

    const existing = await this.prisma.betaEnrollment.findUnique({
      where: { userId: user.id },
    });
    if (existing) {
      return { ...this.enrollmentView(existing), alreadyEnrolled: true };
    }

    if (!dto.ageConfirmed || !dto.consentAccepted) {
      throw new BadRequestException(
        'Необходимо подтвердить возраст 18+ и согласие на участие в beta',
      );
    }

    const [settings, quota] = await Promise.all([
      this.getSettings(),
      this.getQuota(),
    ]);

    let status: BetaEnrollmentStatus = BetaEnrollmentStatus.WAITLIST;
    let quotaClaimed = false;
    const testUser = this.isTestTelegramId(user.telegramId);

    if (testUser) {
      status = BetaEnrollmentStatus.ENROLLED;
    } else if (settings.enrollmentEnabled && quota.used < quota.cap) {
      const update = await this.prisma.betaQuota.updateMany({
        where: { id: 'beta', used: { lt: quota.cap } },
        data: { used: { increment: 1 } },
      });
      if (update.count === 1) {
        status = BetaEnrollmentStatus.ENROLLED;
        quotaClaimed = true;
      }
    }

    try {
      const created = await this.prisma.betaEnrollment.create({
        data: {
          userId: user.id,
          status,
          campaignCode,
          consentVersion: BETA_CONSENT_VERSION,
          consentAcceptedAt: new Date(),
          ageConfirmed: true,
          waitlistedAt:
            status === BetaEnrollmentStatus.WAITLIST ? new Date() : null,
        },
      });
      await this.recordEventInternal(
        status === BetaEnrollmentStatus.ENROLLED ? 'enrolled' : 'waitlisted',
        user.id,
        {
          campaignCode,
          locale,
          platform,
          payload: testUser ? { testUser: true } : undefined,
        },
      );
      return { ...this.enrollmentView(created), alreadyEnrolled: false };
    } catch (error) {
      if (quotaClaimed) {
        await this.prisma.betaQuota
          .updateMany({
            where: { id: 'beta', used: { gt: 0 } },
            data: { used: { decrement: 1 } },
          })
          .catch(() => undefined);
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await this.prisma.betaEnrollment.findUnique({
          where: { userId: user.id },
        });
        if (raced) {
          return { ...this.enrollmentView(raced), alreadyEnrolled: true };
        }
      }
      throw error;
    }
  }

  private getAttemptView(
    attempt: {
      id: string;
      status: BetaAttemptStatus;
      attemptNumber: number;
      startedAt: Date;
      completedAt: Date | null;
      timeSpentSeconds: number | null;
      questionOrder: Prisma.JsonValue;
      answers: Prisma.JsonValue;
      report?: { id: string } | null;
    },
    version: {
      version: string;
      title: Prisma.JsonValue;
      description: Prisma.JsonValue;
      tasks: Prisma.JsonValue;
      timeLimitSeconds: number | null;
    },
    locale: TBetaLocale,
  ) {
    const tasks = parseTasks(version.tasks);
    const taskMap = new Map(tasks.map((task) => [task.id, task]));
    const order = Array.isArray(attempt.questionOrder)
      ? (attempt.questionOrder as string[])
      : tasks.map((task) => task.id);
    const orderedTasks = order
      .map((id) => taskMap.get(id))
      .filter((task): task is TBetaTask => Boolean(task));
    const answers = parseAnswers(attempt.answers);
    const selectedAnswers: Record<string, string> = {};
    for (const [questionId, answer] of Object.entries(answers)) {
      selectedAnswers[questionId] = answer.optionId;
    }
    const answeredCount = order.filter((id) => Boolean(selectedAnswers[id])).length;

    return {
      id: attempt.id,
      status: attempt.status,
      attemptNumber: attempt.attemptNumber,
      startedAt: attempt.startedAt,
      completedAt: attempt.completedAt,
      timeSpentSeconds:
        attempt.timeSpentSeconds ??
        Math.max(
          0,
          Math.round((Date.now() - new Date(attempt.startedAt).getTime()) / 1000),
        ),
      timeLimitSeconds: version.timeLimitSeconds,
      totalQuestions: orderedTasks.length,
      answeredCount,
      currentIndex:
        attempt.status === BetaAttemptStatus.COMPLETED
          ? orderedTasks.length
          : Math.min(answeredCount, Math.max(0, orderedTasks.length - 1)),
      title: localize(version.title as Record<string, string>, locale),
      description: localize(
        version.description as Record<string, string>,
        locale,
      ),
      reportId: attempt.report?.id ?? null,
      questions: orderedTasks.map((task, index) => ({
        id: task.id,
        index,
        category: task.category,
        difficulty: task.difficulty,
        type: task.type || 'single',
        prompt: localize(task.prompt, locale),
        image: task.image ?? null,
        options: task.options.map((option) => ({
          id: option.id,
          text: localize(option.text, locale),
          image: option.image ?? null,
        })),
      })),
      answers: selectedAnswers,
    };
  }

  async startAttempt(user: TUser, dto: BetaStartAttemptDto) {
    const locale = normalizeLocale(dto.lang, normalizeLocale(user.language_code));
    const platform = this.normalizePlatform(dto.platform);
    this.normalizeCampaignForUser(dto.campaignCode, user.id);
    const enrollment = await this.prisma.betaEnrollment.findUnique({
      where: { userId: user.id },
    });
    if (!enrollment) {
      throw new BadRequestException('Сначала примите участие в beta');
    }
    if (enrollment.status !== BetaEnrollmentStatus.ENROLLED) {
      throw new ForbiddenException('Вы находитесь в листе ожидания');
    }

    const latest = await this.prisma.betaAttempt.findFirst({
      where: { userId: user.id },
      orderBy: { attemptNumber: 'desc' },
      include: { version: true, report: { select: { id: true } } },
    });

    if (latest) {
      const canRetake =
        Boolean(dto.retake) && latest.status === BetaAttemptStatus.COMPLETED;
      if (!canRetake) {
        return this.getAttemptView(latest, latest.version, locale);
      }
    }

    const version = await this.getActiveVersion();
    const tasks = parseTasks(version.tasks);
    if (tasks.length === 0) {
      throw new ServiceUnavailableException('В тесте пока нет заданий');
    }
    const questionOrder = tasks.map((task) => task.id);
    const attemptNumber = latest ? latest.attemptNumber + 1 : 1;

    try {
      const created = await this.prisma.betaAttempt.create({
        data: {
          userId: user.id,
          enrollmentId: enrollment.id,
          versionId: version.id,
          attemptNumber,
          questionOrder,
          answers: {},
        },
        include: { version: true, report: { select: { id: true } } },
      });
      await this.recordEventInternal('started', user.id, {
        campaignCode: enrollment.campaignCode,
        locale,
        platform,
        payload: { attemptId: created.id, version: version.version },
      });
      return this.getAttemptView(created, created.version, locale);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await this.prisma.betaAttempt.findFirst({
          where: { userId: user.id },
          orderBy: { attemptNumber: 'desc' },
          include: { version: true, report: { select: { id: true } } },
        });
        if (raced) return this.getAttemptView(raced, raced.version, locale);
      }
      throw error;
    }
  }

  async getCurrentAttempt(
    user: TUser,
    attemptId: string | undefined,
    langRaw?: string,
  ) {
    const locale = normalizeLocale(langRaw, normalizeLocale(user.language_code));
    const attempt = attemptId
      ? await this.prisma.betaAttempt.findUnique({
          where: { id: attemptId },
          include: { version: true, report: { select: { id: true } } },
        })
      : await this.prisma.betaAttempt.findFirst({
          where: { userId: user.id },
          orderBy: { attemptNumber: 'desc' },
          include: { version: true, report: { select: { id: true } } },
        });

    if (!attempt) return null;
    if (attempt.userId !== user.id) {
      throw new ForbiddenException('Нет доступа к попытке');
    }
    return this.getAttemptView(attempt, attempt.version, locale);
  }

  async submitAnswer(user: TUser, attemptId: string, dto: BetaSubmitAnswerDto) {
    const attempt = await this.prisma.betaAttempt.findUnique({
      where: { id: attemptId },
      include: { version: true },
    });
    if (!attempt) throw new NotFoundException('Попытка не найдена');
    if (attempt.userId !== user.id) {
      throw new ForbiddenException('Нет доступа к попытке');
    }
    if (attempt.status !== BetaAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Попытка уже завершена');
    }

    const order = Array.isArray(attempt.questionOrder)
      ? (attempt.questionOrder as string[])
      : [];
    if (!order.includes(dto.questionId)) {
      throw new BadRequestException('Вопрос не относится к этой попытке');
    }
    const tasks = parseTasks(attempt.version.tasks);
    const task = tasks.find((item) => item.id === dto.questionId);
    if (!task) throw new BadRequestException('Вопрос не найден');
    if (!task.options.some((option) => option.id === dto.optionId)) {
      throw new BadRequestException('Некорректный вариант ответа');
    }

    const answers = parseAnswers(attempt.answers);
    answers[dto.questionId] = {
      optionId: dto.optionId,
      answeredAt: new Date().toISOString(),
    };
    const answeredCount = order.filter((id) => Boolean(answers[id])).length;

    await this.prisma.betaAttempt.update({
      where: { id: attempt.id },
      data: {
        answers: answers as Prisma.InputJsonValue,
        lastActivityAt: new Date(),
      },
    });

    return {
      ok: true,
      answeredCount,
      totalQuestions: order.length,
    };
  }

  private snapshotTasks(tasks: TBetaTask[]) {
    return tasks.map((task) => ({
      id: task.id,
      category: task.category,
      difficulty: task.difficulty,
      type: task.type || 'single',
      prompt: task.prompt || {},
      image: task.image ?? null,
      options: task.options.map((option) => ({
        id: option.id,
        text: option.text || {},
        image: option.image ?? null,
      })),
      correctOptionId: task.correctOptionId,
      explanation: task.explanation || {},
    }));
  }

  async finishAttempt(user: TUser, attemptId: string, dto: BetaFinishAttemptDto) {
    const locale = normalizeLocale(dto.lang, normalizeLocale(user.language_code));
    const platform = this.normalizePlatform(dto.platform);
    const attempt = await this.prisma.betaAttempt.findUnique({
      where: { id: attemptId },
      include: { version: true, report: true, enrollment: true },
    });
    if (!attempt) throw new NotFoundException('Попытка не найдена');
    if (attempt.userId !== user.id) {
      throw new ForbiddenException('Нет доступа к попытке');
    }
    if (attempt.report) {
      return this.buildReportView(attempt.report, attempt.version, locale);
    }
    if (attempt.status !== BetaAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Попытка уже завершена');
    }

    const version = attempt.version;
    const tasks = parseTasks(version.tasks);
    const taskMap = new Map(tasks.map((task) => [task.id, task]));
    const order = Array.isArray(attempt.questionOrder)
      ? (attempt.questionOrder as string[])
      : tasks.map((task) => task.id);
    const orderedTasks = order
      .map((id) => taskMap.get(id))
      .filter((task): task is TBetaTask => Boolean(task));
    const answers = parseAnswers(attempt.answers);
    const categoryTotals: Record<string, number> = {};
    const categoryCorrect: Record<string, number> = {};
    let score = 0;

    const answerDetails = orderedTasks.map((task) => {
      categoryTotals[task.category] = (categoryTotals[task.category] || 0) + 1;
      if (categoryCorrect[task.category] === undefined) {
        categoryCorrect[task.category] = 0;
      }
      const answer = answers[task.id];
      const selectedOptionId =
        answer && task.options.some((option) => option.id === answer.optionId)
          ? answer.optionId
          : null;
      const isCorrect = selectedOptionId === task.correctOptionId;
      if (isCorrect) {
        score++;
        categoryCorrect[task.category]++;
      }
      return {
        questionId: task.id,
        selectedOptionId,
        correctOptionId: task.correctOptionId,
        isCorrect,
        answeredAt: answer?.answeredAt ?? null,
      };
    });

    const maxScore = orderedTasks.length;
    const completedAt = new Date();
    const timeSpentSeconds = Math.max(
      0,
      Math.min(
        4 * 60 * 60,
        Math.round(
          (completedAt.getTime() - new Date(attempt.startedAt).getTime()) / 1000,
        ),
      ),
    );
    const categories = Object.entries(categoryTotals).map(([key, total]) => ({
      key,
      correct: categoryCorrect[key] || 0,
      total,
    }));
    const interpretations = parseInterpretations(version.interpretations ?? []);
    const interpretation =
      interpretations.find((item) => score >= item.min && score <= item.max) ||
      interpretations[interpretations.length - 1] ||
      null;
    const reportId = randomUUID();
    const snapshot = {
      reportId,
      attemptId: attempt.id,
      attemptNumber: attempt.attemptNumber,
      version: version.version,
      title: version.title,
      description: version.description,
      startedAt: attempt.startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      timeSpentSeconds,
      score,
      maxScore,
      percentage: maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0,
      categories,
      interpretation,
      tasks: this.snapshotTasks(orderedTasks),
      answers: answerDetails,
      disclaimer: DISCLAIMER,
    };

    let report;
    try {
      report = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.betaAttempt.updateMany({
          where: { id: attempt.id, status: BetaAttemptStatus.IN_PROGRESS },
          data: {
            status: BetaAttemptStatus.COMPLETED,
            completedAt,
            lastActivityAt: completedAt,
            timeSpentSeconds,
            score,
            maxScore,
            categoryScores: { categories } as Prisma.InputJsonValue,
          },
        });
        if (updated.count === 0) {
          return tx.betaReport.findUnique({ where: { attemptId: attempt.id } });
        }
        const created = await tx.betaReport.create({
          data: {
            id: reportId,
            attemptId: attempt.id,
            userId: user.id,
            versionId: version.id,
            snapshot: snapshot as unknown as Prisma.InputJsonValue,
          },
        });
        await tx.entitlement.upsert({
          where: { key: `beta_report:${user.id}:${created.id}` },
          update: { revokedAt: null },
          create: {
            key: `beta_report:${user.id}:${created.id}`,
            userId: user.id,
            productSku: 'beta_full_report',
            productType: 'BETA_REPORT',
            targetId: created.id,
            source: 'BETA',
          },
        });
        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        report = await this.prisma.betaReport.findUnique({
          where: { attemptId: attempt.id },
        });
      } else {
        throw error;
      }
    }

    if (!report) {
      report = await this.prisma.betaReport.findUnique({
        where: { attemptId: attempt.id },
      });
    }
    if (!report) {
      throw new BadRequestException('Не удалось сохранить результат');
    }

    if (attempt.status === BetaAttemptStatus.IN_PROGRESS) {
      await this.recordEventInternal('completed', user.id, {
        campaignCode: attempt.enrollment.campaignCode,
        locale,
        platform,
        payload: { reportId: report.id, score, maxScore },
      });
    }

    return this.buildReportView(report, version, locale);
  }

  private buildReportView(
    report: {
      id: string;
      attemptId: string;
      userId: string;
      versionId: string;
      snapshot: Prisma.JsonValue;
      createdAt: Date;
    },
    version: {
      version: string;
      title: Prisma.JsonValue;
      description: Prisma.JsonValue;
    },
    locale: TBetaLocale,
  ) {
    const snapshot = (report.snapshot || {}) as Record<string, any>;
    const answersMap = new Map<string, any>();
    if (Array.isArray(snapshot.answers)) {
      for (const item of snapshot.answers) {
        if (item && typeof item.questionId === 'string') {
          answersMap.set(item.questionId, item);
        }
      }
    }
    const tasks = Array.isArray(snapshot.tasks) ? snapshot.tasks : [];
    const interpretationRaw = snapshot.interpretation || null;
    const interpretation = interpretationRaw
      ? {
          title: localize(interpretationRaw.title, locale),
          text: localize(interpretationRaw.text, locale),
          recommendations: localizeList(
            interpretationRaw.recommendations,
            locale,
          ),
        }
      : null;

    return {
      id: report.id,
      attemptId: report.attemptId,
      createdAt: report.createdAt,
      version: snapshot.version || version.version,
      title: localize(snapshot.title || version.title, locale),
      description: localize(
        snapshot.description || version.description,
        locale,
      ),
      startedAt: snapshot.startedAt || null,
      completedAt: snapshot.completedAt || null,
      timeSpentSeconds: snapshot.timeSpentSeconds ?? 0,
      score: snapshot.score ?? 0,
      maxScore: snapshot.maxScore ?? tasks.length,
      percentage: snapshot.percentage ?? 0,
      categories: Array.isArray(snapshot.categories) ? snapshot.categories : [],
      interpretation,
      disclaimer:
        localize(snapshot.disclaimer, locale) || DISCLAIMER[locale],
      isBeta: true,
      hasFullAccess: true,
      questions: tasks.map((task: any, index: number) => {
        const answer = answersMap.get(task.id);
        const selectedOptionId = answer?.selectedOptionId ?? null;
        const correctOptionId = task.correctOptionId;
        return {
          id: task.id,
          order: index + 1,
          category: task.category,
          difficulty: task.difficulty,
          prompt: localize(task.prompt, locale),
          image: task.image ?? null,
          options: (task.options || []).map((option: any) => ({
            id: option.id,
            text: localize(option.text, locale),
            image: option.image ?? null,
          })),
          correctOptionId,
          selectedOptionId,
          isCorrect: selectedOptionId === correctOptionId,
          explanation: localize(task.explanation, locale),
        };
      }),
    };
  }

  async getReport(user: TUser, reportId: string, langRaw?: string) {
    const locale = normalizeLocale(langRaw, normalizeLocale(user.language_code));
    const report = await this.prisma.betaReport.findUnique({
      where: { id: reportId },
    });
    if (!report) throw new NotFoundException('Отчёт не найден');
    if (report.userId !== user.id) {
      throw new ForbiddenException('Нет доступа к отчёту');
    }
    const version = await this.prisma.betaQuizVersion.findUnique({
      where: { id: report.versionId },
      select: { version: true, title: true, description: true },
    });
    if (!version) {
      return this.buildReportView(
        report,
        {
          version: 'unknown',
          title: {},
          description: {},
        },
        locale,
      );
    }
    await this.recordEventInternal('report_opened', user.id, {
      locale,
      payload: { reportId: report.id },
    });
    return this.buildReportView(report, version, locale);
  }

  async listReports(user: TUser, langRaw?: string) {
    const locale = normalizeLocale(langRaw, normalizeLocale(user.language_code));
    const reports = await this.prisma.betaReport.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        attempt: {
          select: {
            attemptNumber: true,
            score: true,
            maxScore: true,
            timeSpentSeconds: true,
            completedAt: true,
            version: { select: { title: true, version: true } },
          },
        },
      },
    });
    return reports.map((report) => {
      const snapshot = (report.snapshot || {}) as Record<string, any>;
      const score = snapshot.score ?? report.attempt.score ?? 0;
      const maxScore = snapshot.maxScore ?? report.attempt.maxScore ?? 30;
      return {
        id: report.id,
        attemptId: report.attemptId,
        attemptNumber: report.attempt.attemptNumber,
        title: localize(
          snapshot.title || report.attempt.version.title,
          locale,
        ),
        version: report.attempt.version.version,
        score,
        maxScore,
        percentage:
          snapshot.percentage ??
          (maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0),
        timeSpentSeconds:
          snapshot.timeSpentSeconds ?? report.attempt.timeSpentSeconds ?? 0,
        completedAt:
          snapshot.completedAt || report.attempt.completedAt || report.createdAt,
        createdAt: report.createdAt,
      };
    });
  }

  async getLatestReport(user: TUser, langRaw?: string) {
    const report = await this.prisma.betaReport.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    if (!report) return null;
    return this.getReport(user, report.id, langRaw);
  }

  async recordClientEvent(user: TUser, dto: BetaEventDto) {
    const locale = normalizeLocale(dto.locale, normalizeLocale(user.language_code));
    const platform = this.normalizePlatform(dto.platform);
    let campaignCode: string | null = null;
    if (dto.reportId) {
      const report = await this.prisma.betaReport.findUnique({
        where: { id: dto.reportId },
        select: { userId: true },
      });
      if (report && report.userId !== user.id) {
        throw new ForbiddenException('Нет доступа к отчёту');
      }
      if (
        !report &&
        (dto.eventName === 'report_opened' ||
          dto.eventName === 'downloaded' ||
          dto.eventName === 'share_clicked')
      ) {
        throw new NotFoundException('Отчёт не найден');
      }
    }
    const enrollment = await this.prisma.betaEnrollment.findUnique({
      where: { userId: user.id },
      select: { campaignCode: true },
    });
    campaignCode = enrollment?.campaignCode ?? null;

    if (dto.eventName === 'visit') return { ok: true };

    let payload = { ...(dto.payload ?? {}) };
    if (dto.eventName === 'voluntary_feedback' && typeof payload.message === 'string') {
      payload.message = payload.message.slice(0, 2000);
    }
    if (dto.eventName === 'client_error') {
      const context =
        typeof payload.context === 'string'
          ? payload.context.slice(0, 64)
          : 'unknown';
      const message =
        typeof payload.message === 'string'
          ? payload.message.slice(0, 300)
          : '';
      payload = message ? { context, message } : { context };
    }
    await this.recordEventInternal(dto.eventName, user.id, {
      campaignCode,
      locale,
      platform,
      payload: payload as Prisma.InputJsonValue,
    });
    return { ok: true };
  }

  async deleteMyData(user: TUser) {
    const enrollment = await this.prisma.betaEnrollment.findUnique({
      where: { userId: user.id },
    });
    const reports = await this.prisma.betaReport.findMany({
      where: { userId: user.id },
      select: { id: true },
    });
    const reportIds = reports.map((report) => report.id);
    const subjectKey = this.getSubjectKey(user.id);
    const wasCountedSeat =
      enrollment?.status === BetaEnrollmentStatus.ENROLLED &&
      !this.isTestTelegramId(user.telegramId);

    await this.prisma.$transaction(async (tx) => {
      await tx.betaAnalyticsEvent.deleteMany({ where: { subjectKey } });
      await tx.entitlement.deleteMany({
        where: { userId: user.id, productType: 'BETA_REPORT' },
      });
      await tx.betaReport.deleteMany({ where: { userId: user.id } });
      await tx.betaAttempt.deleteMany({ where: { userId: user.id } });
      await tx.betaEnrollment.deleteMany({ where: { userId: user.id } });
      if (wasCountedSeat) {
        await tx.betaQuota.updateMany({
          where: { id: 'beta', used: { gt: 0 } },
          data: { used: { decrement: 1 } },
        });
      }
      await tx.adminAudit.create({
        data: {
          action: 'beta.user.delete',
          actorTelegramId: 'self-service',
          details: {
            reports: reportIds.length,
            hadEnrollment: Boolean(enrollment),
            releasedQuotaSeat: wasCountedSeat,
          } as Prisma.InputJsonValue,
        },
      });
    });

    return {
      ok: true,
      deletedReports: reportIds.length,
      hadEnrollment: Boolean(enrollment),
    };
  }

  async adminStats() {
    const testIds = this.getTestTelegramIds();
    const [settings, quota, enrollments, attempts, reportRows, events, testUsers] =
      await Promise.all([
        this.getSettings(),
        this.getQuota(),
        this.prisma.betaEnrollment.findMany({
          select: {
            status: true,
            campaignCode: true,
            userId: true,
            user: { select: { telegram_id: true } },
          },
        }),
        this.prisma.betaAttempt.findMany({
          select: {
            id: true,
            userId: true,
            status: true,
            score: true,
            maxScore: true,
            user: { select: { telegram_id: true } },
          },
        }),
        this.prisma.betaReport.findMany({
          select: { id: true, user: { select: { telegram_id: true } } },
        }),
        this.prisma.betaAnalyticsEvent.findMany({
          select: {
            eventName: true,
            subjectKey: true,
            platform: true,
            locale: true,
            campaignCode: true,
          },
        }),
        testIds.size
          ? this.prisma.user.findMany({
              where: { telegram_id: { in: Array.from(testIds) } },
              select: { id: true },
            })
          : Promise.resolve([] as { id: string }[]),
      ]);

    const isTest = (telegramId: string | number) =>
      testIds.has(String(telegramId));
    const testSubjectKeys = new Set(
      testUsers.map((item) => this.getSubjectKey(item.id)),
    );
    const realEnrollments = enrollments.filter(
      (item) => !isTest(item.user.telegram_id),
    );
    const testEnrollments = enrollments.length - realEnrollments.length;
    const realAttempts = attempts.filter(
      (attempt) => !isTest(attempt.user.telegram_id),
    );
    const realReports = reportRows.filter(
      (report) => !isTest(report.user.telegram_id),
    );
    const realEvents = events.filter(
      (event) =>
        !event.subjectKey || !testSubjectKeys.has(event.subjectKey),
    );

    const enrollmentCounts: Record<string, number> = {};
    const campaignsMap = new Map<
      string,
      {
        enrolled: number;
        waitlist: number;
        visits: number;
        visitors: Set<string>;
      }
    >();
    const getCampaign = (campaignCode: string) => {
      let campaign = campaignsMap.get(campaignCode);
      if (!campaign) {
        campaign = {
          enrolled: 0,
          waitlist: 0,
          visits: 0,
          visitors: new Set<string>(),
        };
        campaignsMap.set(campaignCode, campaign);
      }
      return campaign;
    };
    for (const enrollment of realEnrollments) {
      enrollmentCounts[enrollment.status] =
        (enrollmentCounts[enrollment.status] || 0) + 1;
      const campaign = getCampaign(enrollment.campaignCode || 'unknown');
      if (enrollment.status === BetaEnrollmentStatus.ENROLLED) {
        campaign.enrolled++;
      } else {
        campaign.waitlist++;
      }
    }

    const eventsMap = new Map<string, { count: number; subjects: Set<string> }>();
    const platformsMap = new Map<string, { count: number; subjects: Set<string> }>();
    const languagesMap = new Map<string, { count: number; subjects: Set<string> }>();
    for (const event of realEvents) {
      const entry = eventsMap.get(event.eventName) || {
        count: 0,
        subjects: new Set<string>(),
      };
      entry.count++;
      if (event.subjectKey) entry.subjects.add(event.subjectKey);
      eventsMap.set(event.eventName, entry);
      if (event.platform) {
        const platform = platformsMap.get(event.platform) || {
          count: 0,
          subjects: new Set<string>(),
        };
        platform.count++;
        if (event.subjectKey) platform.subjects.add(event.subjectKey);
        platformsMap.set(event.platform, platform);
      }
      if (event.locale) {
        const language = languagesMap.get(event.locale) || {
          count: 0,
          subjects: new Set<string>(),
        };
        language.count++;
        if (event.subjectKey) language.subjects.add(event.subjectKey);
        languagesMap.set(event.locale, language);
      }
      if (event.eventName === 'visit' && event.campaignCode) {
        const campaign = getCampaign(event.campaignCode);
        campaign.visits++;
        if (event.subjectKey) campaign.visitors.add(event.subjectKey);
      }
    }

    const startedUsers = new Set(
      realAttempts.map((attempt) => attempt.userId),
    ).size;
    const completedAttempts = realAttempts.filter(
      (attempt) => attempt.status === BetaAttemptStatus.COMPLETED,
    );
    const eventCount = (name: string) => eventsMap.get(name)?.count || 0;
    const invalidInviteCount = eventCount('invalid_invite');
    const clientErrorCount = eventCount('client_error');
    const waitlistCount = enrollmentCounts[BetaEnrollmentStatus.WAITLIST] || 0;

    return {
      settings: { enrollmentEnabled: settings.enrollmentEnabled },
      quota: {
        cap: quota.cap,
        used: quota.used,
        remaining: Math.max(0, quota.cap - quota.used),
      },
      enrollments: {
        total: realEnrollments.length,
        enrolled: enrollmentCounts[BetaEnrollmentStatus.ENROLLED] || 0,
        waitlist: waitlistCount,
        testAccounts: testEnrollments,
      },
      attempts: {
        total: realAttempts.length,
        startedUsers,
        inProgress: realAttempts.filter(
          (attempt) => attempt.status === BetaAttemptStatus.IN_PROGRESS,
        ).length,
        completed: completedAttempts.length,
        completedUsers: new Set(
          completedAttempts.map((attempt) => attempt.userId),
        ).size,
        testAttempts: attempts.length - realAttempts.length,
      },
      reports: realReports.length,
      feedback: eventCount('voluntary_feedback'),
      refusals: waitlistCount + invalidInviteCount,
      errors: clientErrorCount + invalidInviteCount,
      languages: Array.from(languagesMap.entries())
        .map(([language, entry]) => ({
          language,
          count: entry.count,
          uniqueUsers: entry.subjects.size,
        }))
        .sort((a, b) => a.language.localeCompare(b.language)),
      platforms: Array.from(platformsMap.entries())
        .map(([platform, entry]) => ({
          platform,
          count: entry.count,
          uniqueUsers: entry.subjects.size,
        }))
        .sort((a, b) => a.platform.localeCompare(b.platform)),
      events: Array.from(eventsMap.entries())
        .map(([eventName, entry]) => ({
          eventName,
          count: entry.count,
          uniqueUsers: entry.subjects.size,
        }))
        .sort((a, b) => a.eventName.localeCompare(b.eventName)),
      campaigns: Array.from(campaignsMap.entries())
        .map(([campaignCode, counts]) => ({
          campaignCode,
          enrolled: counts.enrolled,
          waitlist: counts.waitlist,
          visits: counts.visits,
          uniqueVisitors: counts.visitors.size,
        }))
        .sort((a, b) => a.campaignCode.localeCompare(b.campaignCode)),
    };
  }

  async adminUpdateSettings(actor: TUser, dto: BetaAdminSettingsDto) {
    const data: { enrollmentEnabled?: boolean; cap?: number } = {};
    if (typeof dto.enrollmentEnabled === 'boolean') {
      data.enrollmentEnabled = dto.enrollmentEnabled;
    }
    if (dto.cap !== undefined) {
      const cap = Number(dto.cap);
      if (!Number.isInteger(cap) || cap < 1 || cap > 1000) {
        throw new BadRequestException('Некорректный лимит участников');
      }
      const quota = await this.getQuota();
      if (cap < quota.used) {
        throw new BadRequestException(
          'Нельзя установить лимит ниже уже выданного количества мест',
        );
      }
      await this.prisma.betaQuota.update({
        where: { id: 'beta' },
        data: { cap },
      });
      data.cap = cap;
    }
    if (data.enrollmentEnabled !== undefined) {
      await this.prisma.betaSettings.upsert({
        where: { id: 'default' },
        update: { enrollmentEnabled: data.enrollmentEnabled },
        create: {
          id: 'default',
          enrollmentEnabled: data.enrollmentEnabled,
        },
      });
    }
    await this.prisma.adminAudit.create({
      data: {
        action: 'beta.settings.update',
        actorTelegramId: String(actor.telegramId),
        details: data as Prisma.InputJsonValue,
      },
    });
    return this.adminStats();
  }

  async adminReset(actor: TUser, dto: BetaAdminResetDto) {
    const user = await this.prisma.user.findUnique({
      where: { telegram_id: String(dto.telegramId) },
    });
    if (!user) throw new NotFoundException('Пользователь не найден');
    const attempts = await this.prisma.betaAttempt.findMany({
      where: { userId: user.id },
      orderBy: { attemptNumber: 'desc' },
    });
    const completed = attempts.find(
      (attempt) => attempt.status === BetaAttemptStatus.COMPLETED,
    );
    if (completed) {
      const report = await this.prisma.betaReport.findUnique({
        where: { attemptId: completed.id },
      });
      await this.prisma.adminAudit.create({
        data: {
          action: 'beta.reset',
          actorTelegramId: String(actor.telegramId),
          targetId: user.id,
          details: {
            reason: dto.reason || null,
            preservedReportId: report?.id || null,
          } as Prisma.InputJsonValue,
        },
      });
      return {
        ok: true,
        preservedReport: true,
        reportId: report?.id || null,
        message: 'Отчёт уже завершён и сохранён; сброс не затронул результат',
      };
    }
    const inProgress = attempts.filter(
      (attempt) => attempt.status === BetaAttemptStatus.IN_PROGRESS,
    );
    if (inProgress.length > 0) {
      await this.prisma.betaAttempt.deleteMany({
        where: { id: { in: inProgress.map((attempt) => attempt.id) } },
      });
    }
    await this.prisma.adminAudit.create({
      data: {
        action: 'beta.reset',
        actorTelegramId: String(actor.telegramId),
        targetId: user.id,
        details: {
          reason: dto.reason || null,
          deletedAttempts: inProgress.map((attempt) => attempt.id),
        } as Prisma.InputJsonValue,
      },
    });
    return {
      ok: true,
      preservedReport: false,
      deletedAttempts: inProgress.length,
    };
  }

  async adminExport() {
    const enrollments = await this.prisma.betaEnrollment.findMany({
      include: {
        attempts: {
          orderBy: { attemptNumber: 'asc' },
          include: { report: true },
        },
        user: { select: { language: true, telegram_id: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return {
      exportedAt: new Date().toISOString(),
      version: 1,
      participants: enrollments
        .filter(
          (enrollment) =>
            !this.isTestTelegramId(enrollment.user.telegram_id),
        )
        .map((enrollment) => {
        const firstAttempt = enrollment.attempts.find(
          (attempt) => attempt.attemptNumber === 1,
        );
        const report = firstAttempt?.report;
        const snapshot = (report?.snapshot || {}) as Record<string, any>;
        return {
          subjectKey: this.getSubjectKey(enrollment.userId),
          status: enrollment.status,
          campaignCode: enrollment.campaignCode,
          locale: enrollment.user.language,
          enrolledAt: enrollment.createdAt,
          firstAttempt: firstAttempt
            ? {
                status: firstAttempt.status,
                startedAt: firstAttempt.startedAt,
                completedAt: firstAttempt.completedAt,
                timeSpentSeconds: firstAttempt.timeSpentSeconds,
                score: firstAttempt.score,
                maxScore: firstAttempt.maxScore,
                categoryScores: snapshot.categories || [],
                answers: Array.isArray(snapshot.answers)
                  ? snapshot.answers.map((answer: any) => ({
                      questionId: answer.questionId,
                      selectedOptionId: answer.selectedOptionId,
                      isCorrect: answer.isCorrect,
                    }))
                  : [],
              }
            : null,
        };
      }),
    };
  }

  private async runCleanup() {
    const daysRaw = Number(process.env.BETA_RETENTION_DAYS ?? 90);
    const days =
      Number.isFinite(daysRaw) && daysRaw > 0 ? Math.floor(daysRaw) : 90;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const oldAttempts = await this.prisma.betaAttempt.findMany({
      where: { createdAt: { lt: cutoff } },
      select: { id: true },
    });
    const attemptIds = oldAttempts.map((attempt) => attempt.id);
    const oldReports = attemptIds.length
      ? await this.prisma.betaReport.findMany({
          where: { attemptId: { in: attemptIds } },
          select: { id: true },
        })
      : [];
    const reportIds = oldReports.map((report) => report.id);
    const deletedEntitlements = reportIds.length
      ? await this.prisma.entitlement.deleteMany({
          where: {
            productType: 'BETA_REPORT',
            targetId: { in: reportIds },
          },
        })
      : { count: 0 };
    const deletedReports = attemptIds.length
      ? await this.prisma.betaReport.deleteMany({
          where: { attemptId: { in: attemptIds } },
        })
      : { count: 0 };
    const deletedAttempts = attemptIds.length
      ? await this.prisma.betaAttempt.deleteMany({
          where: { id: { in: attemptIds } },
        })
      : { count: 0 };
    const deletedEvents = await this.prisma.betaAnalyticsEvent.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    return {
      retentionDays: days,
      deletedReports: deletedReports.count,
      deletedEntitlements: deletedEntitlements.count,
      deletedAttempts: deletedAttempts.count,
      deletedEvents: deletedEvents.count,
    };
  }

  async adminCleanup(actor?: TUser) {
    const result = await this.runCleanup();
    if (actor) {
      await this.prisma.adminAudit.create({
        data: {
          action: 'beta.cleanup',
          actorTelegramId: String(actor.telegramId),
          details: result as unknown as Prisma.InputJsonValue,
        },
      });
    }
    return result;
  }
}
