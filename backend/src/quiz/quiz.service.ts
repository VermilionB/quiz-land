import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import {
  Prisma,
  QuizType,
  SessionStatus,
  ScoringAlgorithm,
} from '@prisma/client';
import { FilesService } from '../files/files.service';
import { CreateQuestionDto, CreateQuizDto } from './dto/create-quiz.dto';
import { PrismaService } from '../prisma.service';
import type { TUser } from '../user/user.decorator';

const getImagePath = (quizId: string, image: string) =>
  `uploads/quizzes/${quizId}/${image}`;

@Injectable()
export class QuizService {
  constructor(
    private prisma: PrismaService,
    private filesService: FilesService,
  ) {}

  private collectDtoImages(dto: CreateQuizDto): string[] {
    const images = new Set<string>();
    if (dto.poster) images.add(dto.poster);
    for (const question of dto.questions ?? []) {
      if (question.image) images.add(question.image);
      for (const option of question.options ?? []) {
        if (option.image) images.add(option.image);
      }
    }
    return [...images];
  }

  async create(createQuizDto: CreateQuizDto, user: TUser) {
    if (!createQuizDto.poster) {
      throw new BadRequestException('Постер обязателен');
    }

    const quizId = uuid();
    const images = this.collectDtoImages(createQuizDto);

    for (const image of images) {
      if (
        !this.filesService.isSafeImageFileName(image) ||
        !this.filesService.hasTempImage(user.id, image)
      ) {
        throw new BadRequestException('Некорректная ссылка на изображение');
      }
    }

    const questionsData = createQuizDto.questions?.length
      ? {
          create: this.prepareQuestionData(quizId, createQuizDto.questions),
        }
      : undefined;

    const data: Prisma.QuizUncheckedCreateInput = {
      id: quizId,
      isPublic: false,
      title: createQuizDto.title,
      description: createQuizDto.description,
      poster: getImagePath(quizId, createQuizDto.poster),
      authorId: user.id,
      scoringAlgorithm:
        createQuizDto.scoringAlgorithm || ScoringAlgorithm.STRICT_MATCH,
      timeLimit: createQuizDto.timeLimit ? Number(createQuizDto.timeLimit) : 0,
      timeLimitChoice: !!createQuizDto.timeLimitChoice,
      results: createQuizDto.results as Prisma.InputJsonValue,
      resultNotice: createQuizDto.resultNotice,
      resultPositive: createQuizDto.resultPositive,
      authorTelegramId: String(user.telegramId),
      questionCategories: createQuizDto.questionCategories?.map((category) => {
        if (createQuizDto.categoriesCounts) {
          return {
            ...category,
            count: createQuizDto.categoriesCounts[category.id],
          };
        }

        return category;
      }) as Prisma.InputJsonValue,
      type: QuizType.USER_GENERATED,
      questions: questionsData,
    };

    try {
      for (const image of images) {
        this.filesService.moveTempImageToQuiz(user.id, quizId, image);
      }

      return await this.prisma.quiz.create({ data });
    } catch (e) {
      this.filesService.deleteQuizDirectory(quizId);
      if (e instanceof HttpException) throw e;
      console.error('Ошибка создания квиза', e);
      throw new BadRequestException('Ошибка создания квиза');
    }
  }

  async update(quizId: string, updateQuizDto: CreateQuizDto, userId: string) {
    try {
      const currentQuiz = await this.prisma.quiz.findUnique({
        where: { id: quizId },
        select: {
          authorId: true,
          poster: true,
          questions: {
            select: {
              image: true,
              options: { select: { image: true } },
            },
          },
        },
      });

      if (!currentQuiz) {
        throw new BadRequestException(
          'Невозможно обновить несуществующий квиз',
        );
      }

      if (currentQuiz.authorId !== userId) {
        throw new ForbiddenException('Нет прав на редактирование этого квиза');
      }

      const existingImages = new Set<string>();
      const addBasename = (value?: string | null) => {
        if (!value) return;
        const base = value.split('/').pop();
        if (base) existingImages.add(base);
      };
      addBasename(currentQuiz.poster);
      for (const question of currentQuiz.questions) {
        addBasename(question.image);
        for (const option of question.options) {
          addBasename(option.image);
        }
      }

      const filesToMove = new Set<string>();
      const resolveImage = (image: string): string => {
        if (!this.filesService.isSafeImageFileName(image)) {
          throw new BadRequestException('Некорректная ссылка на изображение');
        }
        if (existingImages.has(image)) {
          return getImagePath(quizId, image);
        }
        if (!this.filesService.hasTempImage(userId, image)) {
          throw new BadRequestException('Файл изображения не найден');
        }
        filesToMove.add(image);
        return getImagePath(quizId, image);
      };

      const newPosterPath = updateQuizDto.poster
        ? resolveImage(updateQuizDto.poster)
        : currentQuiz.poster;

      for (const question of updateQuizDto.questions ?? []) {
        if (question.image) resolveImage(question.image);
        for (const option of question.options ?? []) {
          if (option.image) resolveImage(option.image);
        }
      }

      const updateQuizBaseData = {
        title: updateQuizDto.title,
        description: updateQuizDto.description,
        poster: newPosterPath,
        scoringAlgorithm:
          updateQuizDto.scoringAlgorithm || ScoringAlgorithm.STRICT_MATCH,
        timeLimit: updateQuizDto.timeLimit
          ? Number(updateQuizDto.timeLimit)
          : 0,
        timeLimitChoice: !!updateQuizDto.timeLimitChoice,
        results: updateQuizDto.results,
        resultNotice: updateQuizDto.resultNotice,
        resultPositive: updateQuizDto.resultPositive,
        questionCategories: updateQuizDto.questionCategories?.map(
          (category) => {
            if (updateQuizDto.categoriesCounts) {
              return {
                ...category,
                count: updateQuizDto.categoriesCounts[category.id],
              };
            }

            return category;
          },
        ),
      };

      const newQuestionsData = this.prepareQuestionData(
        quizId,
        updateQuizDto.questions ?? [],
      );

      const updatedQuiz = await this.prisma.$transaction(async (prisma) => {
        await prisma.questionOption.deleteMany({
          where: { quizId: quizId },
        });

        await prisma.question.deleteMany({
          where: { quizId: quizId },
        });

        for (const questionData of newQuestionsData) {
          await prisma.question.create({
            data: {
              ...questionData,
              quizId: quizId,
              options: questionData.options,
            },
          });
        }

        return prisma.quiz.update({
          where: { id: quizId },
          data: updateQuizBaseData,
        });
      });

      for (const image of filesToMove) {
        this.filesService.moveTempImageToQuiz(userId, quizId, image);
      }

      return updatedQuiz;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      console.log('Ошибка обновления квиза', e);
      throw new BadRequestException('Ошибка обновления квиза');
    }
  }

  private prepareQuestionData(
    quizId: string,
    questionsDto: CreateQuestionDto[],
  ) {
    return questionsDto.map((question, questionOrder) => {
      const optionsData = question.options?.map((option, optionOrder) => {
        return {
          quizId,
          order: optionOrder,
          weight:
            option.weight !== undefined && option.weight !== null
              ? Number(option.weight)
              : null,
          image: option.image ? getImagePath(quizId, option.image) : null,
          text: option.text,
          isCorrect: option.isCorrect,
          category: option.category,
        };
      });

      return {
        order: questionOrder,
        text: question.text,
        image: question.image ? getImagePath(quizId, question.image) : null,
        type: question.type || 'SINGLE_CHOICE',
        field: question.field || 'TEXT',
        options:
          optionsData && optionsData.length > 0
            ? { createMany: { data: optionsData } }
            : undefined,
      };
    });
  }

  findQuizzes(
    type: 'my' | 'shared' | 'public' | 'progress' | 'completed',
    userId: string,
    page: number,
    limit: number,
  ) {
    try {
      const pageNumber = Math.max(1, page);
      const pageLimit = Math.min(Math.max(1, limit), 100);
      const skip = (pageNumber - 1) * pageLimit;

      const baseSelect = {
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageLimit,
      } as const;

      if (type === 'my') {
        return this.prisma.quiz.findMany({
          ...baseSelect,
          where: { authorId: userId },
        });
      }

      if (type === 'progress') {
        return this.prisma.quiz.findMany({
          ...baseSelect,
          where: {
            sessions: {
              some: {
                userId: userId,
                status: SessionStatus.IN_PROGRESS,
              },
            },
          },
          include: {
            sessions: {
              where: { userId, status: SessionStatus.IN_PROGRESS },
              orderBy: { updatedAt: 'desc' },
              take: 1,
            },
          },
        });
      }

      if (type === 'completed') {
        return this.prisma.quiz.findMany({
          ...baseSelect,
          where: {
            sessions: {
              some: {
                userId: userId,
                status: SessionStatus.COMPLETED,
              },
            },
          },
          include: {
            sessions: {
              where: { userId, status: SessionStatus.COMPLETED },
              orderBy: { updatedAt: 'desc' },
              take: 1,
            },
          },
        });
      }

      if (type === 'shared') {
        return this.prisma.quiz.findMany({
          ...baseSelect,
          where: {
            accessTo: { has: userId },
            NOT: { authorId: userId },
          },
          include: {
            author: { select: { username: true, id: true, avatar: true } },
          },
        });
      }

      return this.prisma.quiz.findMany({
        ...baseSelect,
        where: { isPublic: true },
      });
    } catch (e) {
      console.error('Не удалось найти квизы', e);
      throw new BadRequestException('Не удалось найти квизы в базе');
    }
  }

  async findOne(id: string, userId: string) {
    try {
      const quiz = await this.prisma.quiz.findUnique({
        where: { id },
        include: {
          author: {
            select: { id: true, username: true, avatar: true },
          },
          questions: {
            include: {
              options: true,
            },
          },
        },
      });

      if (!quiz) {
        throw new BadRequestException('Не удалось найти квиз в базе');
      }

      if (quiz.authorId !== userId && !quiz.accessTo.includes(userId)) {
        await this.prisma.quiz.update({
          where: { id: quiz.id },
          data: {
            accessTo: {
              push: userId,
            },
          },
        });
      }

      const activeSession = await this.prisma.quizSession.findFirst({
        where: {
          userId,
          quizId: quiz.id,
          status: SessionStatus.IN_PROGRESS,
        },
        include: {
          userAnswers: true,
        },
        orderBy: { startedAt: 'desc' },
      });

      return { ...quiz, hasActiveSession: !!activeSession };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      console.log('Не удалось найти квиз в базе', e);
      throw new BadRequestException('Не удалось найти квиз в базе');
    }
  }

  async remove(quizId: string, userId: string) {
    try {
      const quizToDelete = await this.prisma.quiz.findUnique({
        where: { id: quizId },
        select: {
          authorId: true,
          poster: true,
        },
      });

      if (!quizToDelete) {
        throw new BadRequestException('Квиз не найден');
      }

      if (quizToDelete.authorId !== userId) {
        throw new ForbiddenException(
          'У вас нет прав для удаления этого квиза.',
        );
      }

      const result = await this.prisma.quiz.delete({
        where: { id: quizId },
      });

      this.filesService.deleteQuizDirectory(quizId);

      return {
        success: true,
        message: `Квиз "${result.title}" и все связанные данные успешно удалены.`,
      };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      console.log('Ошибка удаления квиза', e);
      throw new BadRequestException('Ошибка удаления квиза');
    }
  }
}
