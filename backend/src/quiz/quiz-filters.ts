import { QuizDifficulty, QuizPublicationStatus } from '@prisma/client';

export type TCatalogSort = 'popular' | 'new' | 'duration';

export type TCatalogResultFormat = 'scores' | 'profile' | 'correct';

export interface TCatalogFilters {
  categories: string[];
  difficulty: QuizDifficulty[];
  duration: ('short' | 'medium' | 'long')[];
  access: ('free' | 'paid' | 'premium')[];
  languages: string[];
  status: ('new' | 'completed' | 'not_completed')[];
  format: TCatalogResultFormat[];
  sort?: TCatalogSort;
}

function splitList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => String(item).split(','))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export function parseCatalogFilters(query: Record<string, unknown>): TCatalogFilters {
  const difficulty = splitList(query.difficulty)
    .map((value) => value.toUpperCase())
    .filter((value): value is QuizDifficulty =>
      (Object.values(QuizDifficulty) as string[]).includes(value),
    );
  const duration = splitList(query.duration).filter((value): value is 'short' | 'medium' | 'long' =>
    ['short', 'medium', 'long'].includes(value),
  );
  const access = splitList(query.access).filter((value): value is 'free' | 'paid' | 'premium' =>
    ['free', 'paid', 'premium'].includes(value),
  );
  const status = splitList(query.status).filter(
    (value): value is 'new' | 'completed' | 'not_completed' =>
      ['new', 'completed', 'not_completed'].includes(value),
  );
  const format = splitList(query.format).filter(
    (value): value is TCatalogResultFormat =>
      ['scores', 'profile', 'correct'].includes(value),
  );
  const sortRaw = String(query.sort ?? '').trim();
  const sort = (['popular', 'new', 'duration'] as const).includes(
    sortRaw as TCatalogSort,
  )
    ? (sortRaw as TCatalogSort)
    : undefined;

  return {
    categories: splitList(query.categories),
    difficulty,
    duration,
    access,
    languages: splitList(query.language).length
      ? splitList(query.language)
      : splitList(query.languages),
    status,
    format,
    sort,
  };
}

export function resultFormatOf(
  scoringAlgorithm: string | null | undefined,
): TCatalogResultFormat {
  if (scoringAlgorithm === 'PERSONALITY_TEST') return 'profile';
  if (scoringAlgorithm === 'WEIGHTED_SCALE') return 'scores';
  return 'correct';
}

export function durationBucket(minutes: number | null | undefined): 'short' | 'medium' | 'long' | null {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return null;
  if (minutes <= 5) return 'short';
  if (minutes <= 15) return 'medium';
  return 'long';
}

export function isPublished(publicationStatus: QuizPublicationStatus | null | undefined): boolean {
  return !publicationStatus || publicationStatus === QuizPublicationStatus.PUBLISHED;
}
