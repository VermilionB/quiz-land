import type { IFormData } from '@/features/create-quiz/types';
import type { TQuiz } from '@/shared/types/quiz';

export const TITLE_WORD_MAX_LENGTH = 20;

export function findTooLongTitleWord(
  title: string | null | undefined,
  maxLength: number = TITLE_WORD_MAX_LENGTH,
): string | null {
  if (typeof title !== 'string') return null;
  for (const rawWord of title.trim().split(/\s+/u)) {
    const word = rawWord.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (Array.from(word).length > maxLength) return word;
  }
  return null;
}

export const validateTitleWords = (
  title: string | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
) => {
  if (!title || !findTooLongTitleWord(title)) return true;
  return t('validation.word_max_length', { value: TITLE_WORD_MAX_LENGTH });
};

export const validateDescription =
  ({ min, max }, t) =>
  (value = '') => {
    if (!value) {
      return t('validation.required');
    }

    if (value.length < min) {
      return t('validation.min_length', { value: min });
    }

    const length = value.replace(/<[^>]*>?/gm, '').replace(/\n\s*\n/g, '\n').length;

    if (length > max) {
      return t('validation.length_limit', { value: length - max });
    }
    return true;
  };

const setImage = (image?: string | null) => {
  let result = '';

  if (image) {
    const chunks = image.split('/');
    result = chunks[chunks.length - 1];
  }

  return result;
};

export const getDefaultValues = (data: TQuiz): IFormData => {
  return {
    optionPopup: {
      isOpen: false,
      optionIndex: 0,
      questionIndex: 0,
    },
    title: data.title,
    description: data.description,
    loadedImg: data.poster,
    poster: setImage(data.poster),
    scoringAlgorithm: data.scoringAlgorithm || 'STRICT_MATCH',
    timeLimit: data.timeLimit,
    timeLimitChoice: data.timeLimitChoice,
    results: data.results,
    resultNotice: data.resultNotice,
    resultPositive: data.resultPositive,
    questionCategories: data.questionCategories,
    categoriesCounts: data.categoriesCounts,
    questions: data.questions.map((question) => {
      return {
        order: question.order,
        image: setImage(question.image),
        text: question.text,
        loadedImg: question.image,
        type: question.type || 'SINGLE_CHOICE',
        field: question.field || 'TEXT',
        options: question.options.map((option) => {
          return {
            text: option.text,
            image: setImage(option.image),
            weight: option.weight,
            loadedImg: option.image,
            isCorrect: option.isCorrect,
            category: option.category,
          };
        }),
      };
    }),
  };
};
