import type { TQuiz } from '@/shared/types/quiz';

export type TQuizAccessBadge = 'paid' | 'premium';

export function getQuizAccessBadges(
  quiz: Pick<TQuiz, 'accessMode' | 'reportMode'>,
): TQuizAccessBadge[] {
  const badges: TQuizAccessBadge[] = [];
  if (quiz.accessMode === 'PAID') badges.push('paid');
  if (quiz.reportMode === 'PREMIUM') badges.push('premium');
  return badges;
}
