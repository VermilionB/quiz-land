import { Injectable, NotFoundException } from '@nestjs/common';
import { SessionStatus } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  private async withStats<
    T extends { id: string; createdAt: Date; updatedAt: Date },
  >(user: T) {
    const [quizzesCreated, completedSessions] = await Promise.all([
      this.prisma.quiz.count({ where: { authorId: user.id } }),
      this.prisma.quizSession.findMany({
        where: { userId: user.id, status: SessionStatus.COMPLETED },
        select: { score: true, timeSpentSeconds: true },
      }),
    ]);

    const quizzesCompleted = completedSessions.length;
    const averageScore =
      quizzesCompleted > 0
        ? Math.round(
            completedSessions.reduce(
              (sum, session) => sum + (session.score || 0),
              0,
            ) / quizzesCompleted,
          )
        : 0;
    const totalTimeSpent = completedSessions.reduce(
      (sum, session) => sum + (session.timeSpentSeconds || 0),
      0,
    );

    return {
      ...user,
      quizzes_created: quizzesCreated,
      quizzes_completed: quizzesCompleted,
      average_score: averageScore,
      total_time_spent: totalTimeSpent,
      joined_at: user.createdAt,
      last_active_at: user.updatedAt,
    };
  }

  async findOne(telegram_id: number = 0) {
    const user = await this.prisma.user.findUnique({
      where: { telegram_id: String(telegram_id) },
    });

    if (!user) {
      throw new NotFoundException(`Пользователь ${telegram_id} не найден`);
    }

    return this.withStats(user);
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    const user = await this.prisma.user.update({
      where: { id },
      data: updateUserDto,
    });

    return this.withStats(user);
  }
}
