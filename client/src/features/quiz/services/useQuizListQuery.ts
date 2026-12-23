import { useInfiniteQuery } from '@tanstack/react-query';

import type { TQuizListType } from '@/shared/types/quiz.ts';
import type { QuizFilters, TProdQuizFilters } from '@/shared/types/quiz-filter';

import { getQuizList } from '../api/get-quiz-list';

type TQuizListParams = {
  type: TQuizListType;
  limit?: number;
  filters?: QuizFilters | TProdQuizFilters;
};

export function useQuizListQuery(params: TQuizListParams) {
  const limit = params?.limit ?? 15;

  return useInfiniteQuery({
    queryKey: ['getQuizList', params],
    queryFn: ({ pageParam }) => getQuizList({ pageParam, limit, type: params.type, filters: params.filters }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage.length) return undefined;
      return allPages.length + 1;
    },
  });
}
