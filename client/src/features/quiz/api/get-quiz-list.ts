import { api } from '@/shared/api';
import { IS_DEMO } from '@/shared/constants';
import type { TQuiz, TQuizListType } from '@/shared/types/quiz';
import {
  prodFilterParams,
  quizFilterParams,
  type QuizFilters,
  type TProdQuizFilters,
} from '@/shared/types/quiz-filter';

type TParams = {
  type: TQuizListType;
  limit?: number;
  pageParam?: number;
  filters?: QuizFilters | TProdQuizFilters;
};

export const getQuizList = async ({ pageParam, limit, type, filters }: TParams): Promise<TQuiz[]> => {
  const response = await api.get<TQuiz[]>('/quiz', {
    params: {
      type,
      page: pageParam,
      limit: limit ?? 15,
      ...(IS_DEMO
        ? quizFilterParams((filters as QuizFilters) || undefined)
        : prodFilterParams((filters as TProdQuizFilters) || undefined)),
    },
  });
  return response.data;
};

export const getQuizCount = async ({
  type,
  filters,
}: {
  type: TQuizListType;
  filters?: QuizFilters | TProdQuizFilters;
}): Promise<number> => {
  if (IS_DEMO) {
    const response = await api.get<number>('/quiz', {
      params: {
        type,
        demoCount: '1',
        ...quizFilterParams((filters as QuizFilters) || undefined),
      },
    });
    return response.data;
  }
  const response = await api.get<{ count: number }>('/quiz/count', {
    params: {
      type,
      ...prodFilterParams((filters as TProdQuizFilters) || undefined),
    },
  });
  return response.data?.count ?? 0;
};

export const getCatalogMeta = async () => {
  const response = await api.get<{
    total: number;
    categories: Record<string, number>;
    difficulty: Record<string, number>;
    duration: Record<string, number>;
    languages: Record<string, number>;
    access: Record<string, number>;
    formats: Record<string, number>;
  }>('/quiz/filters/meta');
  return response.data;
};

export const getDemoQuizCount = async (type: TQuizListType, filters: QuizFilters): Promise<number> => {
  if (!IS_DEMO) return 0;
  const response = await api.get<number>('/quiz', {
    params: { type, demoCount: '1', ...quizFilterParams(filters) },
  });
  return response.data;
};
