export type TBetaLocale = 'ru' | 'en' | 'vi';

export const BETA_LOCALES: TBetaLocale[] = ['ru', 'en', 'vi'];
export const BETA_CONSENT_VERSION = 'beta-demo-v1';
export const BETA_CATEGORIES = ['matrices', 'sequences', 'spatial'] as const;

export function normalizeLocale(value: unknown, fallback: TBetaLocale = 'ru'): TBetaLocale {
  if (typeof value === 'string' && (BETA_LOCALES as string[]).includes(value)) {
    return value as TBetaLocale;
  }
  return fallback;
}

export function localize(
  value: Partial<Record<TBetaLocale, string>> | string | null | undefined,
  locale: TBetaLocale,
): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[locale] || value.ru || value.en || value.vi || '';
}

export function localizeList(
  value: Partial<Record<TBetaLocale, string[]>> | null | undefined,
  locale: TBetaLocale,
): string[] {
  if (!value) return [];
  return value[locale] || value.ru || value.en || value.vi || [];
}

export interface TBetaOption {
  id: string;
  text?: Partial<Record<TBetaLocale, string>>;
  image?: string | null;
}

export interface TBetaTask {
  id: string;
  category: string;
  difficulty: number;
  type?: string;
  prompt?: Partial<Record<TBetaLocale, string>>;
  image?: string | null;
  options: TBetaOption[];
  correctOptionId: string;
  explanation?: Partial<Record<TBetaLocale, string>>;
}

export interface TBetaInterpretation {
  min: number;
  max: number;
  title: Partial<Record<TBetaLocale, string>>;
  text: Partial<Record<TBetaLocale, string>>;
  recommendations?: Partial<Record<TBetaLocale, string[]>>;
}

export interface TBetaVersionContent {
  version: string;
  title: Partial<Record<TBetaLocale, string>>;
  description: Partial<Record<TBetaLocale, string>>;
  tasks: TBetaTask[];
  interpretations: TBetaInterpretation[];
  timeLimitSeconds?: number | null;
}

export interface TBetaAnswers {
  [taskId: string]: {
    optionId: string;
    answeredAt: string;
  };
}

export function parseTasks(raw: unknown): TBetaTask[] {
  return Array.isArray(raw) ? (raw as TBetaTask[]) : [];
}

export function parseInterpretations(raw: unknown): TBetaInterpretation[] {
  return Array.isArray(raw) ? (raw as TBetaInterpretation[]) : [];
}

export function parseAnswers(raw: unknown): TBetaAnswers {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: TBetaAnswers = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (
      key &&
      value &&
      typeof value === 'object' &&
      typeof (value as { optionId?: unknown }).optionId === 'string'
    ) {
      result[key] = {
        optionId: (value as { optionId: string }).optionId,
        answeredAt:
          typeof (value as { answeredAt?: unknown }).answeredAt === 'string'
            ? (value as { answeredAt: string }).answeredAt
            : new Date().toISOString(),
      };
    }
  }
  return result;
}
