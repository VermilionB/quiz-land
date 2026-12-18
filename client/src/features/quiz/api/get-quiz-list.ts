import { api } from '@/shared/api';
import { IS_DEMO } from '@/shared/constants';
import type { TQuiz, TQuizListType } from '@/shared/types/quiz';
import { quizFilterParams, type QuizFilters } from '@/shared/types/quiz-filter';

type TParams = {
  type: TQuizListType;
  limit?: number;
  pageParam?: number;
  filters?: QuizFilters;
};

export const getQuizList = async ({ pageParam, limit, type, filters }: TParams): Promise<TQuiz[]> => {
  const response = await api.get<TQuiz[]>('/quiz', {
    params: { type, page: pageParam, limit: limit ?? 15, ...(IS_DEMO ? quizFilterParams(filters) : {}) },
  });
  return response.data;
};

export const getDemoQuizCount = async (type: TQuizListType, filters: QuizFilters): Promise<number> => {
  if (!IS_DEMO) return 0;
  const response = await api.get<number>('/quiz', {
    params: { type, demoCount: '1', ...quizFilterParams(filters) },
  });
  return response.data;
};
