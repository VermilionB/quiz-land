export const QUIZ_TITLE_WORD_MAX_LENGTH = 20;

export function findTooLongTitleWord(
  title: string | null | undefined,
  maxLength: number = QUIZ_TITLE_WORD_MAX_LENGTH,
): string | null {
  if (typeof title !== 'string') return null;
  for (const rawWord of title.trim().split(/\s+/u)) {
    const word = rawWord.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (Array.from(word).length > maxLength) return word;
  }
  return null;
}
