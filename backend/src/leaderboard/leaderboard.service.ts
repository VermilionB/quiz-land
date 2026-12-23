import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  QuizPublicationStatus,
  ScoringAlgorithm,
  SessionStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma.service';
import type { TUser } from '../user/user.decorator';
import type { UpdateLeaderboardProfileDto } from './dto/leaderboard.dto';

type LeaderboardScope = 'overall' | 'quiz' | 'beta';
type LeaderboardPeriod = 'week' | 'all';

interface BoardRow {
  userId: string;
  nickname: string;
  avatar: string | null;
  score: number;
  maxScore: number;
  percentage: number | null;
  firstAt: string;
}

interface RankedRow extends BoardRow {
  rank: number;
}

const CACHE_TTL_MS = 30_000;

@Injectable()
export class LeaderboardService {
  private readonly cache = new Map<
    string,
    { expiresAt: number; data: { entries: RankedRow[]; title?: string; quizId?: string; total: number } }
  >();

  constructor(private readonly prisma: PrismaService) {}

  private getExcludedTelegramIds(): Set<string> {
    return new Set(
      [
        ...(process.env.LEADERBOARD_EXCLUDED_TELEGRAM_IDS ?? '').split(','),
        ...(process.env.BETA_TEST_TELEGRAM_IDS ?? '').split(','),
      ]
        .map((value) => value.trim())
        .filter(Boolean),
    );
  }

  private isExcludedTelegramId(telegramId: string): boolean {
    if (telegramId.startsWith('777000')) return true;
    return this.getExcludedTelegramIds().has(telegramId);
  }

  private clearCache() {
    this.cache.clear();
  }

  private getPeriodStart(period: LeaderboardPeriod): Date | null {
    if (period !== 'week') return null;
    const now = new Date();
    const day = (now.getUTCDay() + 6) % 7;
    return new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - day,
        0,
        0,
        0,
        0,
      ),
    );
  }

  private async getProfiles() {
    const profiles = await this.prisma.leaderboardProfile.findMany({
      include: {
        user: { select: { id: true, avatar: true, telegram_id: true } },
      },
    });
    return profiles.filter(
      (profile) => !this.isExcludedTelegramId(profile.user.telegram_id),
    );
  }

  async getProfile(user: TUser) {
    const [profile, dbUser] = await Promise.all([
      this.prisma.leaderboardProfile.findUnique({
        where: { userId: user.id },
      }),
      this.prisma.user.findUnique({
        where: { id: user.id },
        select: { avatar: true },
      }),
    ]);
    return {
      optedIn: Boolean(profile),
      nickname: profile?.nickname ?? '',
      showAvatar: profile?.showAvatar ?? false,
      avatar: profile?.showAvatar ? dbUser?.avatar ?? null : null,
      avatarAvailable: Boolean(dbUser?.avatar),
    };
  }

  async updateProfile(user: TUser, dto: UpdateLeaderboardProfileDto) {
    if (!dto.optedIn) {
      await this.prisma.leaderboardProfile.deleteMany({
        where: { userId: user.id },
      });
      this.clearCache();
      return this.getProfile(user);
    }

    const nickname = String(dto.nickname ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!/^[\p{L}\p{N} ._-]{2,30}$/u.test(nickname)) {
      throw new BadRequestException(
        'Ник должен содержать от 2 до 30 букв, цифр, пробелов, точек, дефисов или подчёркиваний',
      );
    }

    await this.prisma.leaderboardProfile.upsert({
      where: { userId: user.id },
      update: {
        nickname,
        showAvatar: Boolean(dto.showAvatar),
      },
      create: {
        userId: user.id,
        nickname,
        showAvatar: Boolean(dto.showAvatar),
      },
    });
    this.clearCache();
    return this.getProfile(user);
  }

  private rankRows(rows: BoardRow[]): RankedRow[] {
    const sorted = [...rows].sort((a, b) => {
      const diff = b.score - a.score;
      if (diff !== 0) return diff;
      const timeDiff = new Date(a.firstAt).getTime() - new Date(b.firstAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return a.userId.localeCompare(b.userId);
    });
    const ranked: RankedRow[] = [];
    let previousScore: number | null = null;
    let previousRank = 0;
    sorted.forEach((row, index) => {
      const rank =
        previousScore !== null && row.score === previousScore
          ? previousRank
          : index + 1;
      previousScore = row.score;
      previousRank = rank;
      ranked.push({ ...row, rank });
    });
    return ranked;
  }

  private toPublicRow(row: RankedRow, currentUserId: string) {
    return {
      rank: row.rank,
      nickname: row.nickname,
      avatar: row.avatar,
      score: row.score,
      maxScore: row.maxScore,
      percentage: row.percentage,
      isMe: row.userId === currentUserId,
    };
  }

  async getRankableQuizzes() {
    const quizzes = await this.prisma.quiz.findMany({
      where: {
        isPublic: true,
        publicationStatus: QuizPublicationStatus.PUBLISHED,
        scoringAlgorithm: {
          in: [ScoringAlgorithm.STRICT_MATCH, ScoringAlgorithm.WEIGHTED_SCALE],
        },
      },
      select: {
        id: true,
        title: true,
        version: true,
        scoringAlgorithm: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return quizzes.map((quiz) => ({
      ...quiz,
      version: quiz.version ?? 1,
    }));
  }

  private async buildOverall(
    period: LeaderboardPeriod,
    profiles: Awaited<ReturnType<LeaderboardService['getProfiles']>>,
  ): Promise<{ rows: BoardRow[]; total: number }> {
    const periodStart = this.getPeriodStart(period);
    const [sessions, totalQuizzes] = await Promise.all([
      this.prisma.quizSession.findMany({
        where: {
          status: SessionStatus.COMPLETED,
          quiz: {
            isPublic: true,
            publicationStatus: QuizPublicationStatus.PUBLISHED,
          },
        },
        select: { userId: true, quizId: true, completedAt: true, updatedAt: true },
      }),
      this.prisma.quiz.count({
        where: {
          isPublic: true,
          publicationStatus: QuizPublicationStatus.PUBLISHED,
        },
      }),
    ]);

    const firstByUserQuiz = new Map<
      string,
      { userId: string; quizId: string; firstAt: Date }
    >();
    for (const session of sessions) {
      const at = session.completedAt || session.updatedAt;
      if (!at) continue;
      const key = `${session.userId}:${session.quizId}`;
      const existing = firstByUserQuiz.get(key);
      if (!existing || at.getTime() < existing.firstAt.getTime()) {
        firstByUserQuiz.set(key, {
          userId: session.userId,
          quizId: session.quizId,
          firstAt: at,
        });
      }
    }

    const perUser = new Map<string, { quizIds: Set<string>; firstAt: Date }>();
    for (const item of firstByUserQuiz.values()) {
      if (periodStart && item.firstAt.getTime() < periodStart.getTime()) continue;
      const entry = perUser.get(item.userId) || {
        quizIds: new Set<string>(),
        firstAt: item.firstAt,
      };
      entry.quizIds.add(item.quizId);
      if (item.firstAt.getTime() < entry.firstAt.getTime()) entry.firstAt = item.firstAt;
      perUser.set(item.userId, entry);
    }

    const rows: BoardRow[] = [];
    for (const profile of profiles) {
      const stats = perUser.get(profile.userId);
      if (!stats) continue;
      rows.push({
        userId: profile.userId,
        nickname: profile.nickname,
        avatar: profile.showAvatar ? profile.user.avatar ?? null : null,
        score: stats.quizIds.size,
        maxScore: totalQuizzes,
        percentage: null,
        firstAt: stats.firstAt.toISOString(),
      });
    }

    return { rows, total: profiles.length };
  }

  private scoringTotal(quiz: {
    scoringAlgorithm: ScoringAlgorithm;
    questions: { options: { weight: number | null }[] }[];
  }): number {
    if (quiz.scoringAlgorithm === ScoringAlgorithm.STRICT_MATCH) {
      return quiz.questions.length;
    }
    if (quiz.scoringAlgorithm === ScoringAlgorithm.WEIGHTED_SCALE) {
      return quiz.questions.reduce((sum, question) => {
        const weights = question.options.map((option) => option.weight ?? 0);
        return sum + Math.max(0, ...weights);
      }, 0);
    }
    return 0;
  }

  private async buildQuiz(
    quizId: string,
    period: LeaderboardPeriod,
    profiles: Awaited<ReturnType<LeaderboardService['getProfiles']>>,
  ): Promise<{ rows: BoardRow[]; total: number; title: string }> {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      include: {
        questions: { select: { options: { select: { weight: true } } } },
      },
    });
    if (
      !quiz ||
      !quiz.isPublic ||
      (quiz.publicationStatus ?? QuizPublicationStatus.PUBLISHED) !==
        QuizPublicationStatus.PUBLISHED
    ) {
      throw new NotFoundException('Опубликованный тест не найден');
    }
    if (quiz.scoringAlgorithm === ScoringAlgorithm.PERSONALITY_TEST) {
      throw new BadRequestException('Для этого типа теста рейтинг не ведётся');
    }
    const totalPoints = this.scoringTotal(quiz);
    if (totalPoints <= 0) {
      throw new BadRequestException('Для теста не настроено объективное оценивание');
    }
    const version = quiz.version ?? 1;
    const periodStart = this.getPeriodStart(period);
    const versionFilter =
      version === 1
        ? [{ quizVersion: 1 }, { quizVersion: null }]
        : [{ quizVersion: version }];

    const sessions = await this.prisma.quizSession.findMany({
      where: {
        quizId: quiz.id,
        status: SessionStatus.COMPLETED,
        OR: versionFilter,
      },
      select: { userId: true, score: true, completedAt: true, updatedAt: true },
    });

    const firstPerUser = new Map<
      string,
      { score: number; firstAt: Date }
    >();
    for (const session of sessions) {
      const at = session.completedAt || session.updatedAt;
      if (!at) continue;
      const score = Number(session.score ?? 0);
      const existing = firstPerUser.get(session.userId);
      if (!existing || at.getTime() < existing.firstAt.getTime()) {
        firstPerUser.set(session.userId, { score, firstAt: at });
      }
    }

    const profileMap = new Map(profiles.map((profile) => [profile.userId, profile]));
    const rows: BoardRow[] = [];
    for (const [userId, stat] of firstPerUser.entries()) {
      if (periodStart && stat.firstAt.getTime() < periodStart.getTime()) continue;
      const profile = profileMap.get(userId);
      if (!profile) continue;
      const rawPercent = (stat.score / totalPoints) * 100;
      rows.push({
        userId,
        nickname: profile.nickname,
        avatar: profile.showAvatar ? profile.user.avatar ?? null : null,
        score: Math.round(rawPercent * 10) / 10,
        maxScore: 100,
        percentage: Math.round(rawPercent * 10) / 10,
        firstAt: stat.firstAt.toISOString(),
      });
    }
    return { rows, total: profiles.length, title: quiz.title };
  }

  private async buildBeta(
    period: LeaderboardPeriod,
    profiles: Awaited<ReturnType<LeaderboardService['getProfiles']>>,
  ): Promise<{ rows: BoardRow[]; total: number }> {
    const periodStart = this.getPeriodStart(period);
    const activeVersion = await this.prisma.betaQuizVersion.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (!activeVersion) return { rows: [], total: profiles.length };
    const reports = await this.prisma.betaReport.findMany({
      where: { attempt: { versionId: activeVersion.id } },
      include: {
        attempt: {
          select: {
            score: true,
            maxScore: true,
            completedAt: true,
            updatedAt: true,
            attemptNumber: true,
            version: { select: { version: true } },
          },
        },
      },
    });
    const firstPerUser = new Map<
      string,
      { score: number; maxScore: number; firstAt: Date; version: string }
    >();
    for (const report of reports) {
      const attempt = report.attempt;
      const at = attempt.completedAt || attempt.updatedAt;
      if (!at) continue;
      const existing = firstPerUser.get(report.userId);
      if (!existing || at.getTime() < existing.firstAt.getTime()) {
        const snapshot = (report.snapshot || {}) as Record<string, any>;
        const score = attempt.score ?? snapshot.score ?? 0;
        const maxScore = attempt.maxScore ?? snapshot.maxScore ?? 30;
        firstPerUser.set(report.userId, {
          score,
          maxScore,
          firstAt: at,
          version: attempt.version?.version ?? snapshot.version ?? 'unknown',
        });
      }
    }
    const profileMap = new Map(profiles.map((profile) => [profile.userId, profile]));
    const rows: BoardRow[] = [];
    for (const [userId, stat] of firstPerUser.entries()) {
      if (periodStart && stat.firstAt.getTime() < periodStart.getTime()) continue;
      const profile = profileMap.get(userId);
      if (!profile) continue;
      const percentage =
        stat.maxScore > 0
          ? Math.round((stat.score / stat.maxScore) * 1000) / 10
          : 0;
      rows.push({
        userId,
        nickname: profile.nickname,
        avatar: profile.showAvatar ? profile.user.avatar ?? null : null,
        score: stat.score,
        maxScore: stat.maxScore,
        percentage,
        firstAt: stat.firstAt.toISOString(),
      });
    }
    return { rows, total: profiles.length };
  }

  async getLeaderboard(
    user: TUser,
    query: {
      scope?: string;
      period?: string;
      quizId?: string;
      limit?: string | number;
    },
  ) {
    const scope: LeaderboardScope = ['overall', 'quiz', 'beta'].includes(
      String(query.scope),
    )
      ? (query.scope as LeaderboardScope)
      : 'overall';
    const period: LeaderboardPeriod = query.period === 'week' ? 'week' : 'all';
    const limitRaw = Number(query.limit ?? 100);
    const limit =
      Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100, Math.floor(limitRaw)) : 100;
    if (scope === 'quiz' && !query.quizId) {
      throw new BadRequestException('Не указан тест для рейтинга');
    }
    const cacheKey = `${scope}:${period}:${scope === 'quiz' ? query.quizId : ''}`;
    const now = Date.now();
    const cached = this.cache.get(cacheKey);
    let board: {
      entries: RankedRow[];
      total: number;
      title?: string;
      quizId?: string;
    } | null = cached && cached.expiresAt > now ? cached.data : null;

    if (!board) {
      const profiles = await this.getProfiles();
      if (scope === 'overall') {
        const result = await this.buildOverall(period, profiles);
        board = { entries: this.rankRows(result.rows), total: profiles.length };
      } else if (scope === 'beta') {
        const result = await this.buildBeta(period, profiles);
        board = { entries: this.rankRows(result.rows), total: profiles.length };
      } else {
        const result = await this.buildQuiz(query.quizId as string, period, profiles);
        board = {
          entries: this.rankRows(result.rows),
          total: result.total,
          title: result.title,
          quizId: query.quizId as string,
        };
      }
      this.cache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, data: board });
    }

    const ranked = board.entries;
    const top = ranked.slice(0, limit);
    const mine = ranked.find((row) => row.userId === user.id) || null;
    const periodStart = this.getPeriodStart(period);

    return {
      scope,
      period,
      periodStart: periodStart ? periodStart.toISOString() : null,
      quizId: scope === 'quiz' ? query.quizId : null,
      title: board.title ?? null,
      generatedAt: new Date().toISOString(),
      totalParticipants: ranked.length,
      entries: top.map((row) => this.toPublicRow(row, user.id)),
      me:
        mine && !top.some((row) => row.userId === user.id)
          ? this.toPublicRow(mine, user.id)
          : null,
    };
  }
}
