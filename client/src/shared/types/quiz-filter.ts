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

export const PROD_QUIZ_CATEGORIES = [
  'educational',
  'psychology',
  'personality',
  'intelligence',
  'logic',
  'erudition',
  'geography',
  'memory',
  'emotional_intelligence',
  'entertainment',
] as const;
export type TProdQuizCategory = typeof PROD_QUIZ_CATEGORIES[number];
export const PROD_QUIZ_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type TProdQuizDifficulty = typeof PROD_QUIZ_DIFFICULTIES[number];
export const PROD_QUIZ_DURATIONS = ['short', 'medium', 'long'] as const;
export type TProdQuizDuration = typeof PROD_QUIZ_DURATIONS[number];
export const PROD_QUIZ_ACCESS = ['free', 'paid', 'premium'] as const;
export type TProdQuizAccess = typeof PROD_QUIZ_ACCESS[number];
export const PROD_QUIZ_FORMATS = ['scores', 'profile', 'correct'] as const;
export type TProdQuizFormat = typeof PROD_QUIZ_FORMATS[number];
export const PROD_QUIZ_LANGUAGES = ['ru', 'en', 'vi'] as const;
export type TProdQuizLanguage = typeof PROD_QUIZ_LANGUAGES[number];
export const PROD_QUIZ_STATUSES = ['new', 'completed', 'not_completed'] as const;
export type TProdQuizStatus = typeof PROD_QUIZ_STATUSES[number];
export const PROD_QUIZ_SORTS = ['popular', 'new', 'duration'] as const;
export type TProdQuizSort = typeof PROD_QUIZ_SORTS[number];

export type TProdQuizFilters = {
  categories: TProdQuizCategory[];
  difficulty: TProdQuizDifficulty[];
  duration: TProdQuizDuration[];
  access: TProdQuizAccess[];
  format: TProdQuizFormat[];
  languages: TProdQuizLanguage[];
  status: TProdQuizStatus[];
  sort: TProdQuizSort | '';
};

export const EMPTY_PROD_QUIZ_FILTERS: TProdQuizFilters = {
  categories: [],
  difficulty: [],
  duration: [],
  access: [],
  format: [],
  languages: [],
  status: [],
  sort: '',
};

export function activeProdQuizFilters(filters: TProdQuizFilters) {
  return (
    filters.categories.length +
    filters.difficulty.length +
    filters.duration.length +
    filters.access.length +
    filters.format.length +
    filters.languages.length +
    filters.status.length +
    Number(Boolean(filters.sort))
  );
}

export function prodFilterParams(filters: TProdQuizFilters = EMPTY_PROD_QUIZ_FILTERS) {
  return {
    ...(filters.categories.length ? { categories: filters.categories.join(',') } : {}),
    ...(filters.difficulty.length ? { difficulty: filters.difficulty.join(',') } : {}),
    ...(filters.duration.length ? { duration: filters.duration.join(',') } : {}),
    ...(filters.access.length ? { access: filters.access.join(',') } : {}),
    ...(filters.format.length ? { format: filters.format.join(',') } : {}),
    ...(filters.languages.length ? { language: filters.languages.join(',') } : {}),
    ...(filters.status.length ? { status: filters.status.join(',') } : {}),
    ...(filters.sort ? { sort: filters.sort } : {}),
  };
}
