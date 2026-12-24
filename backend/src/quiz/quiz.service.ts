import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import {
  Prisma,
  QuizAccessMode,
  QuizDifficulty,
  QuizPublicationStatus,
  QuizReportMode,
  QuizType,
  SessionStatus,
  ScoringAlgorithm,
} from '@prisma/client';
import { FilesService } from '../files/files.service';
import { assertAdminTelegramId } from '../common/admin';
import { CreateQuestionDto, CreateQuizDto } from './dto/create-quiz.dto';
import { AdminUpdateQuizCatalogDto } from './dto/update-quiz-catalog.dto';
import { PrismaService } from '../prisma.service';
import type { TUser } from '../user/user.decorator';
import {
  durationBucket,
  isPublished,
  resultFormatOf,
  type TCatalogFilters,
} from './quiz-filters';
import {
  findTooLongTitleWord,
  QUIZ_TITLE_WORD_MAX_LENGTH,
} from './quiz-title';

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
    if (findTooLongTitleWord(createQuizDto.title)) {
      throw new BadRequestException(
        `Каждое слово в названии — не более ${QUIZ_TITLE_WORD_MAX_LENGTH} символов`,
      );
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
    if (findTooLongTitleWord(updateQuizDto.title)) {
      throw new BadRequestException(
        `Каждое слово в названии — не более ${QUIZ_TITLE_WORD_MAX_LENGTH} символов`,
      );
    }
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

  async findQuizzes(
    type: 'my' | 'shared' | 'public' | 'progress' | 'completed',
    userId: string,
    page: number,
    limit: number,
    filters: TCatalogFilters = {
      categories: [],
      difficulty: [],
      duration: [],
      access: [],
      languages: [],
      status: [],
      format: [],
    },
  ) {
    try {
      const pageNumber = Math.max(1, page);
      const pageLimit = Math.min(Math.max(1, limit), 1000);
      const skip = (pageNumber - 1) * pageLimit;

      let quizzes: any[] = [];
      if (type === 'my') {
        quizzes = await this.prisma.quiz.findMany({
          where: { authorId: userId },
          orderBy: { createdAt: 'desc' },
        });
      } else if (type === 'progress') {
        quizzes = await this.prisma.quiz.findMany({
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
      } else if (type === 'completed') {
        quizzes = await this.prisma.quiz.findMany({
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
      } else if (type === 'shared') {
        quizzes = await this.prisma.quiz.findMany({
          where: {
            accessTo: { has: userId },
            NOT: { authorId: userId },
          },
          include: {
            author: { select: { username: true, id: true, avatar: true } },
          },
        });
      } else {
        quizzes = await this.prisma.quiz.findMany({
          where: {
            isPublic: true,
            publicationStatus: QuizPublicationStatus.PUBLISHED,
          },
        });
      }

      let completedQuizIds = new Set<string>();
      if (filters.status.length > 0) {
        const completedSessions = await this.prisma.quizSession.findMany({
          where: { userId, status: SessionStatus.COMPLETED },
          select: { quizId: true },
        });
        completedQuizIds = new Set(completedSessions.map((item) => item.quizId));
      }
      const now = Date.now();
      const newCutoff = now - 14 * 24 * 60 * 60 * 1000;

      const filtered = quizzes.filter((quiz) => {
        const quizCategories = Array.isArray(quiz.categories)
          ? quiz.categories
          : [];
        if (
          filters.categories.length > 0 &&
          !filters.categories.some((category) => quizCategories.includes(category))
        ) {
          return false;
        }
        if (
          filters.difficulty.length > 0 &&
          (!quiz.difficulty || !filters.difficulty.includes(quiz.difficulty))
        ) {
          return false;
        }
        if (filters.duration.length > 0) {
          const bucket = durationBucket(quiz.estimatedMinutes);
          if (!bucket || !filters.duration.includes(bucket)) return false;
        }
        if (filters.languages.length > 0) {
          const quizLanguages =
            Array.isArray(quiz.languages) && quiz.languages.length
              ? quiz.languages
              : ['ru'];
          if (!filters.languages.some((lang) => quizLanguages.includes(lang))) {
            return false;
          }
        }
        if (filters.access.length > 0) {
          const accessMode = quiz.accessMode ?? QuizAccessMode.FREE;
          const reportMode = quiz.reportMode ?? QuizReportMode.FREE;
          const matches = filters.access.some((access) => {
            if (access === 'free') {
              return (
                accessMode === QuizAccessMode.FREE &&
                reportMode === QuizReportMode.FREE
              );
            }
            if (access === 'paid') return accessMode === QuizAccessMode.PAID;
            if (access === 'premium') return reportMode === QuizReportMode.PREMIUM;
            return false;
          });
          if (!matches) return false;
        }
        if (
          filters.format.length > 0 &&
          !filters.format.includes(resultFormatOf(quiz.scoringAlgorithm))
        ) {
          return false;
        }
        if (filters.status.length > 0 && filters.status.length < 3) {
          const createdAt = new Date(quiz.createdAt).getTime();
          const isNew = createdAt >= newCutoff;
          const isCompleted = completedQuizIds.has(quiz.id);
          const matches = filters.status.some((status) => {
            if (status === 'new') return isNew;
            if (status === 'completed') return isCompleted;
            if (status === 'not_completed') return !isCompleted;
            return false;
          });
          if (!matches) return false;
        }
        return true;
      });

      const sorted = [...filtered];
      const byCreatedDesc = (a: any, b: any) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
        String(a.id).localeCompare(String(b.id));

      if (filters.sort === 'popular') {
        const ids = sorted.map((quiz) => quiz.id);
        const counts = ids.length
          ? await this.prisma.quizSession.groupBy({
              by: ['quizId'],
              where: {
                quizId: { in: ids },
                status: SessionStatus.COMPLETED,
              },
              _count: { _all: true },
            })
          : [];
        const countMap = new Map(
          counts.map((item) => [item.quizId, item._count._all]),
        );
        sorted.sort((a, b) => {
          const diff = (countMap.get(b.id) || 0) - (countMap.get(a.id) || 0);
          return diff || byCreatedDesc(a, b);
        });
      } else if (filters.sort === 'duration') {
        sorted.sort((a, b) => {
          const am = a.estimatedMinutes ?? Number.MAX_SAFE_INTEGER;
          const bm = b.estimatedMinutes ?? Number.MAX_SAFE_INTEGER;
          return am - bm || byCreatedDesc(a, b);
        });
      } else {
        sorted.sort(byCreatedDesc);
      }

      return sorted.slice(skip, skip + pageLimit).map((quiz) => ({
        ...quiz,
        accessMode: quiz.accessMode ?? QuizAccessMode.FREE,
        reportMode: quiz.reportMode ?? QuizReportMode.FREE,
        categories: Array.isArray(quiz.categories) ? quiz.categories : [],
        languages:
          Array.isArray(quiz.languages) && quiz.languages.length
            ? quiz.languages
            : ['ru'],
        publicationStatus:
          quiz.publicationStatus ?? QuizPublicationStatus.PUBLISHED,
        version: quiz.version ?? 1,
      }));
    } catch (e) {
      if (e instanceof HttpException) throw e;
      console.error('Не удалось найти квизы', e);
      throw new BadRequestException('Не удалось найти квизы в базе');
    }
  }

  async countQuizzes(
    type: 'my' | 'shared' | 'public' | 'progress' | 'completed',
    userId: string,
    filters: TCatalogFilters,
  ) {
    const list = await this.findQuizzes(type, userId, 1, 1000, filters);
    return { count: list.length };
  }

  async getCatalogMeta() {
    const quizzes = await this.prisma.quiz.findMany({
      where: {
        isPublic: true,
        publicationStatus: QuizPublicationStatus.PUBLISHED,
      },
      select: {
        id: true,
        categories: true,
        difficulty: true,
        estimatedMinutes: true,
        languages: true,
        accessMode: true,
        reportMode: true,
        scoringAlgorithm: true,
      },
    });
    const categories: Record<string, number> = {};
    const difficulty: Record<string, number> = {};
    const duration: Record<string, number> = { short: 0, medium: 0, long: 0 };
    const languages: Record<string, number> = {};
    const access: Record<string, number> = { free: 0, paid: 0, premium: 0 };
    const formats: Record<string, number> = { scores: 0, profile: 0, correct: 0 };

    for (const quiz of quizzes) {
      for (const category of quiz.categories || []) {
        categories[category] = (categories[category] || 0) + 1;
      }
      if (quiz.difficulty) {
        difficulty[quiz.difficulty] = (difficulty[quiz.difficulty] || 0) + 1;
      }
      const bucket = durationBucket(quiz.estimatedMinutes);
      if (bucket) duration[bucket]++;
      for (const language of quiz.languages?.length ? quiz.languages : ['ru']) {
        languages[language] = (languages[language] || 0) + 1;
      }
      const accessMode = quiz.accessMode ?? QuizAccessMode.FREE;
      const reportMode = quiz.reportMode ?? QuizReportMode.FREE;
      if (
        accessMode === QuizAccessMode.FREE &&
        reportMode === QuizReportMode.FREE
      ) {
        access.free++;
      }
      if (accessMode === QuizAccessMode.PAID) access.paid++;
      if (reportMode === QuizReportMode.PREMIUM) access.premium++;
      const format = resultFormatOf(quiz.scoringAlgorithm);
      formats[format] = (formats[format] || 0) + 1;
    }

    return {
      total: quizzes.length,
      categories,
      difficulty,
      duration,
      languages,
      access,
      formats,
    };
  }

  async findAllAdmin(actor: TUser) {
    assertAdminTelegramId(actor.telegramId);
    const quizzes = await this.prisma.quiz.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { id: true, username: true, avatar: true } },
        _count: { select: { questions: true, sessions: true } },
      },
    });
    return quizzes.map((quiz) => ({
      ...quiz,
      accessMode: quiz.accessMode ?? QuizAccessMode.FREE,
      reportMode: quiz.reportMode ?? QuizReportMode.FREE,
      publicationStatus:
        quiz.publicationStatus ?? QuizPublicationStatus.PUBLISHED,
      version: quiz.version ?? 1,
      languages: quiz.languages?.length ? quiz.languages : ['ru'],
    }));
  }

  async updateCatalog(
    quizId: string,
    dto: AdminUpdateQuizCatalogDto,
    actor: TUser,
  ) {
    assertAdminTelegramId(actor.telegramId);
    const quiz = await this.prisma.quiz.findUnique({ where: { id: quizId } });
    if (!quiz) throw new BadRequestException('Тест не найден');

    const accessMode = dto.accessMode ?? quiz.accessMode ?? QuizAccessMode.FREE;
    const reportMode = dto.reportMode ?? quiz.reportMode ?? QuizReportMode.FREE;
    if (
      accessMode === QuizAccessMode.PAID &&
      reportMode === QuizReportMode.PREMIUM
    ) {
      throw new BadRequestException(
        'Нельзя одновременно включить платное прохождение и платный отчёт',
      );
    }
    const needsPayment =
      accessMode === QuizAccessMode.PAID ||
      reportMode === QuizReportMode.PREMIUM;
    const priceXtr =
      dto.priceXtr !== undefined ? dto.priceXtr : quiz.priceXtr ?? null;
    if (needsPayment) {
      if (!Number.isInteger(priceXtr) || (priceXtr as number) < 1) {
        throw new BadRequestException('Укажите цену в целых Stars');
      }
    }

    const publicationStatus =
      dto.publicationStatus ??
      quiz.publicationStatus ??
      QuizPublicationStatus.PUBLISHED;
    const isPublic =
      publicationStatus === QuizPublicationStatus.PUBLISHED
        ? dto.publicationStatus !== undefined
          ? dto.isPublic ?? true
          : dto.isPublic ?? quiz.isPublic
        : false;

    const updated = await this.prisma.quiz.update({
      where: { id: quizId },
      data: {
        accessMode,
        reportMode,
        priceXtr: needsPayment ? priceXtr : null,
        ...(dto.categories !== undefined ? { categories: dto.categories } : {}),
        ...(dto.difficulty !== undefined
          ? { difficulty: dto.difficulty as QuizDifficulty | null }
          : {}),
        ...(dto.estimatedMinutes !== undefined
          ? { estimatedMinutes: dto.estimatedMinutes }
          : {}),
        ...(dto.languages !== undefined ? { languages: dto.languages } : {}),
        publicationStatus,
        isPublic,
        ...(dto.version !== undefined ? { version: dto.version } : {}),
      },
    });

    await this.prisma.adminAudit.create({
      data: {
        action: 'quiz.catalog.update',
        actorTelegramId: String(actor.telegramId),
        targetId: quizId,
        details: {
          accessMode,
          reportMode,
          priceXtr: needsPayment ? priceXtr : null,
          publicationStatus,
          isPublic,
          categories: dto.categories,
          difficulty: dto.difficulty,
          estimatedMinutes: dto.estimatedMinutes,
          languages: dto.languages,
          version: dto.version,
        } as Prisma.InputJsonValue,
      },
    });

    return updated;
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

      const isOwner = quiz.authorId === userId;
      if (!isPublished(quiz.publicationStatus) && !isOwner) {
        throw new ForbiddenException('Тест снят с публикации или недоступен');
      }
      if (!isOwner && !quiz.isPublic && !quiz.accessTo.includes(userId)) {
        throw new ForbiddenException('Нет доступа к тесту');
      }

      if (!isOwner && !quiz.accessTo.includes(userId)) {
        await this.prisma.quiz.update({
          where: { id: quiz.id },
          data: {
            accessTo: {
              push: userId,
            },
          },
        });
      }

      let hasAccess = true;
      if (
        !isOwner &&
        (quiz.accessMode ?? QuizAccessMode.FREE) === QuizAccessMode.PAID
      ) {
        const entitlement = await this.prisma.entitlement.findUnique({
          where: { key: `quiz_access:${userId}:${quiz.id}` },
        });
        hasAccess = Boolean(entitlement && !entitlement.revokedAt);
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

      const questions = isOwner
        ? quiz.questions
        : quiz.questions.map((question) => ({
            ...question,
            options: question.options.map((option) => {
              const { isCorrect: _hidden, ...publicOption } = option;
              return publicOption;
            }),
          }));

      return {
        ...quiz,
        questions,
        accessMode: quiz.accessMode ?? QuizAccessMode.FREE,
        reportMode: quiz.reportMode ?? QuizReportMode.FREE,
        categories: Array.isArray(quiz.categories) ? quiz.categories : [],
        languages:
          Array.isArray(quiz.languages) && quiz.languages.length
            ? quiz.languages
            : ['ru'],
        publicationStatus:
          quiz.publicationStatus ?? QuizPublicationStatus.PUBLISHED,
        version: quiz.version ?? 1,
        hasActiveSession: !!activeSession,
        hasAccess,
      };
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
