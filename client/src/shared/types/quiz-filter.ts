export const QUIZ_TOPICS = ['people', 'emotions', 'geography', 'learning', 'logic', 'culture'] as const;
export type QuizTopic = typeof QUIZ_TOPICS[number];
export type QuizFormat = 'all' | 'trivia' | 'scale' | 'profile';

export type QuizFilters = { topics: QuizTopic[]; format: QuizFormat };
export const EMPTY_QUIZ_FILTERS: QuizFilters = { topics: [], format: 'all' };

export function activeQuizFilters(filters: QuizFilters) {
  return filters.topics.length + Number(filters.format !== 'all');
}

export function quizFilterParams(filters: QuizFilters = EMPTY_QUIZ_FILTERS) {
  return {
    ...(filters.topics.length ? { topics: filters.topics.join(',') } : {}),
    ...(filters.format !== 'all' ? { format: filters.format } : {}),
  };
}
