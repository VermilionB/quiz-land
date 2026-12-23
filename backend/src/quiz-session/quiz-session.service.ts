import {
  Prisma,
  QuestionType,
  QuizAccessMode,
  SessionStatus,
} from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { SubmitAnswerDto } from './dto/submit-answer.dto';
import { QuizSessionRepository } from './quiz-session.repository';
import { ScoringService } from './scoring/scoring.service';

@Injectable()
export class QuizSessionService {
  constructor(
    private prisma: PrismaService,
    private repository: QuizSessionRepository,
    private scoring: ScoringService,
  ) {}

  /**
   * Стартуем новую сессию или перезапускаем существующую.
   */
  async startSession(userId: string, quizId: string, restart: boolean) {
    const quiz = await this.repository.findQuiz(quizId);

    if (!quiz || quiz.questions.length === 0) {
      throw new BadRequestException('Квиз не найден или не содержит вопросов.');
    }

    const canAccessQuiz =
      quiz.authorId === userId ||
      quiz.isPublic ||
      quiz.accessTo.includes(userId);
    if (!canAccessQuiz) {
      throw new ForbiddenException('Нет доступа к этому квизу.');
    }

    if (
      (quiz.accessMode ?? QuizAccessMode.FREE) === QuizAccessMode.PAID &&
      quiz.authorId !== userId
    ) {
      const entitlement = await this.prisma.entitlement.findUnique({
        where: { key: `quiz_access:${userId}:${quiz.id}` },
      });
      if (!entitlement || entitlement.revokedAt) {
        throw new ForbiddenException('Требуется покупка доступа к тесту');
      }
    }

    let existingSession: Prisma.QuizSessionGetPayload<{
      include: { userAnswers: true };
    }> | null = null;

    if (restart) {
      // Удаляем все активные сессии пользователя для этого квиза
      await this.repository.deleteSession(userId, quizId);
    } else {
      // Ищем активную сессию с уже данными ответами
      existingSession = await this.repository.findActiveSession(userId, quizId);
    }

    if (existingSession) {
      // Сессия найдена (и это не был restart), возобновляем
      const answeredQuestionIds = existingSession.userAnswers?.map(
        (ua) => ua.questionId,
      );

      const nextQuestion = await this.repository.findNextUnansweredQuestion(
        quizId,
        answeredQuestionIds,
      );

      return {
        session: existingSession,
        status: 'resumed',
        nextQuestionId: nextQuestion?.id || null,
      };
    }

    // Если сессии нет (либо не найдена, либо удалена при рестарте), создаем новую
    const newSession = await this.repository.createSession(
      userId,
      quizId,
      quiz.scoringAlgorithm,
      quiz.version ?? 1,
    );

    // Для новой сессии следующий вопрос - это самый первый вопрос в списке
    const firstQuestionId = quiz.questions[0].id;

    return {
      session: newSession,
      status: 'started',
      nextQuestionId: firstQuestionId,
    };
  }

  /**
   * Записывает ответ пользователя на вопрос.
   */
  async submitAnswer(
    {
      sessionId,
      questionId,
      submittedOptionIds,
      submittedAnswerText,
      timeSpentSeconds,
    }: SubmitAnswerDto,
    userId: string,
  ) {
    const session = await this.repository.findSession(sessionId);

    if (!session) {
      throw new BadRequestException('Сессия не активна или не найдена.');
    }

    if (session.userId !== userId) {
      throw new ForbiddenException('Нет доступа к этой сессии.');
    }

    const question = await this.repository.findQuestionById(
      questionId,
      session.quizId,
    );

    if (!question) {
      throw new BadRequestException('Вопрос не найден в этом квизе.');
    }

    if (
      !Array.isArray(submittedOptionIds) ||
      submittedOptionIds.some((id) => typeof id !== 'string')
    ) {
      throw new BadRequestException('Некорректный ответ.');
    }

    if (question.type !== QuestionType.TEXT_ANSWER) {
      const validOptionIds = new Set(
        question.options.map((option) => option.id),
      );

      if (
        submittedOptionIds.length === 0 ||
        submittedOptionIds.some((id) => !validOptionIds.has(id))
      ) {
        throw new BadRequestException('Некорректный ответ.');
      }
    } else if (
      submittedAnswerText !== undefined &&
      typeof submittedAnswerText !== 'string'
    ) {
      throw new BadRequestException('Некорректный ответ.');
    }

    if (
      typeof timeSpentSeconds !== 'number' ||
      !Number.isFinite(timeSpentSeconds) ||
      timeSpentSeconds < 0
    ) {
      throw new BadRequestException('Некорректное время ответа.');
    }

    // TODO: Здесь должна быть проверка времени, если квиз ограничен по времени
    await this.repository.updateSessionTime(
      sessionId,
      Math.floor(timeSpentSeconds),
    );

    return this.repository.updateAnswer(
      sessionId,
      questionId,
      submittedOptionIds,
      submittedAnswerText,
    );
  }

  /**
   * Финализируем сессию, подсчитываем результаты и обновляет статистику.
   */
  async completeSession(sessionId: string, userId: string) {
    // Загружаем связанные данные, необходимые для расчетов и статистики
    const session = await this.repository.findFullSession(sessionId);

    if (!session || session.status !== SessionStatus.IN_PROGRESS) {
      throw new BadRequestException('Сессия не может быть завершена.');
    }

    if (session.userId !== userId) {
      throw new ForbiddenException('Нет доступа к этой сессии.');
    }

    const result = this.scoring.calculateSessionResult(session);

    if (!result) return null;

    if ('updates' in result && result.updates.length > 0) {
      await Promise.all(result.updates);
    }

    return this.prisma.quizSession.update({
      where: { id: sessionId },
      data: {
        status: SessionStatus.COMPLETED,
        completedAt: new Date(),
        score: 'totalScore' in result ? result.totalScore : null,
        feedback: 'feedback' in result ? result.feedback : null,
        finalCategory: 'finalCategory' in result ? result.finalCategory : null,
        categoryStatistic:
          'categoryStatistic' in result ? result.categoryStatistic : null,
        feedbackNotice: session.quiz.resultNotice,
      },
    });
  }

  async getCompletedSession(sessionId: string) {
    const session = await this.repository.findFullSession(sessionId);

    if (!session || session.status !== SessionStatus.COMPLETED) {
      throw new BadRequestException('Сессия не найдена или не завершена.');
    }

    // Завершённый результат можно открыть по ссылке, но не отдаём данные владельца
    const safeSession = { ...session };
    delete (safeSession as { user?: unknown }).user;

    return safeSession;
  }

  async updateSessionTime(
    data: { sessionId: string; seconds: number },
    userId: string,
  ) {
    if (
      !data?.sessionId ||
      typeof data.seconds !== 'number' ||
      !Number.isFinite(data.seconds) ||
      data.seconds < 0
    ) {
      throw new BadRequestException(
        'Не правильно переданы параметры sessionId или seconds',
      );
    }

    const session = await this.repository.findSession(data.sessionId);
    if (!session || session.userId !== userId) {
      throw new BadRequestException('Сессия не найдена или не активна.');
    }

    await this.repository.updateSessionTime(
      data.sessionId,
      Math.floor(data.seconds),
    );
    return true;
  }
}
