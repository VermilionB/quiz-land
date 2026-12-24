import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BetaAttemptStatus, SessionStatus } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';

const ALLOWED_LANGUAGES = new Set(['ru', 'en', 'vi']);
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  private normalizeTzOffset(raw: number | string | undefined): number {
    const value = Number(raw ?? 0);
    if (!Number.isFinite(value)) return 0;
    return Math.min(840, Math.max(-840, Math.trunc(value)));
  }

  private buildWeeklyActivity(
    dates: (Date | null | undefined)[],
    tzOffsetMinutes: number,
  ): { date: string; count: number }[] {
    const offsetMs = this.normalizeTzOffset(tzOffsetMinutes) * 60_000;
    const todayKey = new Date(Date.now() + offsetMs).toISOString().slice(0, 10);
    const todayMs = Date.parse(`${todayKey}T00:00:00.000Z`);
    const startMs = todayMs - 6 * DAY_MS;
    const counts = new Map<string, number>();
    for (let i = 0; i < 7; i += 1) {
      const key = new Date(startMs + i * DAY_MS).toISOString().slice(0, 10);
      counts.set(key, 0);
    }
    for (const date of dates) {
      if (!date) continue;
      const key = new Date(date.getTime() + offsetMs)
        .toISOString()
        .slice(0, 10);
      if (counts.has(key)) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([date, count]) => ({
      date,
      count,
    }));
  }

  private async withStats<
    T extends { id: string; createdAt: Date; updatedAt: Date },
  >(user: T, tzOffset?: number | string) {
    const [quizzesCreated, completedSessions, completedBetaAttempts] =
      await Promise.all([
        this.prisma.quiz.count({ where: { authorId: user.id } }),
        this.prisma.quizSession.findMany({
          where: { userId: user.id, status: SessionStatus.COMPLETED },
          select: {
            score: true,
            timeSpentSeconds: true,
            completedAt: true,
            updatedAt: true,
          },
        }),
        this.prisma.betaAttempt.findMany({
          where: {
            userId: user.id,
            status: BetaAttemptStatus.COMPLETED,
          },
          select: {
            timeSpentSeconds: true,
            completedAt: true,
            updatedAt: true,
          },
        }),
      ]);

    const quizzesCompleted =
      completedSessions.length + completedBetaAttempts.length;
    const averageScore =
      completedSessions.length > 0
        ? Math.round(
            completedSessions.reduce(
              (sum, session) => sum + (session.score || 0),
              0,
            ) / completedSessions.length,
          )
        : 0;
    const totalTimeSpent =
      completedSessions.reduce(
        (sum, session) => sum + (session.timeSpentSeconds || 0),
        0,
      ) +
      completedBetaAttempts.reduce(
        (sum, attempt) => sum + (attempt.timeSpentSeconds || 0),
        0,
      );
    const weeklyActivity = this.buildWeeklyActivity(
      [
        ...completedSessions.map(
          (session) => session.completedAt ?? session.updatedAt,
        ),
        ...completedBetaAttempts.map(
          (attempt) => attempt.completedAt ?? attempt.updatedAt,
        ),
      ],
      this.normalizeTzOffset(tzOffset),
    );

    return {
      ...user,
      quizzes_created: quizzesCreated,
      quizzes_completed: quizzesCompleted,
      average_score: averageScore,
      total_time_spent: totalTimeSpent,
      weekly_activity: weeklyActivity,
      joined_at: user.createdAt,
      last_active_at: user.updatedAt,
    };
  }

  async findOne(telegram_id: number = 0, tzOffset?: number | string) {
    const user = await this.prisma.user.findUnique({
      where: { telegram_id: String(telegram_id) },
    });

    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    return this.withStats(user, tzOffset);
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    tzOffset?: number | string,
  ) {
    if (
      updateUserDto.language !== undefined &&
      !ALLOWED_LANGUAGES.has(updateUserDto.language)
    ) {
      throw new BadRequestException('Некорректный язык');
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: updateUserDto,
    });

    return this.withStats(user, tzOffset);
  }
}
