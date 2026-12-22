import { APP_URL } from '@/shared/constants';

const CATALOG = 'ql_demo_catalog';
const QUIZ_PREFIX = 'ql_demo_quiz_';

// Public content IDs only. User-created quiz/session IDs are never shareable.
const published = new Set([
  'logic-sprint', 'vietnam-first-steps', 'kitchen-science', 'digital-common-sense',
  'world-map-quick', 'screen-sound', 'science-around', 'travel-basics', 'colors-and-design',
  'animal-surprises', 'numbers-in-life', 'words-and-stories', 'q-weekend-switch', 'q-photo-eye',
  'q-group-chat', 'q-workshop-approach', 'q-team-role', 'q-new-place', 'q-day-reset',
  'q-puzzle-style', 'q-four-modes', 'q-joke-iq',
]);

export function demoTelegramLink(quizId?: string) {
  const url = new URL('https://' + APP_URL);
  url.searchParams.set('startapp', quizId && published.has(quizId) ? QUIZ_PREFIX + quizId : CATALOG);
  return url.toString();
}

// A start parameter can choose a public route, never a private record or URL.
export function demoRouteFromStart(value: string | null | undefined): string | undefined {
  if (value === CATALOG) return '/quizzes';
  if (!value?.startsWith(QUIZ_PREFIX)) return;
  const quizId = value.slice(QUIZ_PREFIX.length);
  return published.has(quizId) ? '/quiz/' + quizId : '/quizzes';
}
