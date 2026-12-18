import type { TQuiz } from '@/shared/types/quiz';
import type { QuizTopic } from '@/shared/types/quiz-filter';

const topicsById: Record<string, readonly QuizTopic[]> = {
  'logic-sprint': ['logic'],
  'vietnam-first-steps': ['geography'],
  'kitchen-science': ['learning'],
  'digital-common-sense': ['learning'],
  'world-map-quick': ['geography'],
  'screen-sound': ['culture'],
  'science-around': ['learning'],
  'travel-basics': ['geography'],
  'colors-and-design': ['culture'],
  'animal-surprises': ['learning'],
  'numbers-in-life': ['logic', 'learning'],
  'words-and-stories': ['culture', 'learning'],
  'q-weekend-switch': ['emotions'],
  'q-photo-eye': ['culture'],
  'q-group-chat': ['people'],
  'q-workshop-approach': ['culture'],
  'q-team-role': ['people'],
  'q-new-place': ['geography'],
  'q-day-reset': ['emotions'],
  'q-puzzle-style': ['logic'],
  'q-four-modes': ['people', 'emotions'],
  'q-joke-iq': ['logic'],
};

export function matchesDemoFilters(
  quiz: Pick<TQuiz, 'id' | 'scoringAlgorithm'>,
  params: { topics?: unknown; format?: unknown },
) {
  const topics = typeof params.topics === 'string' ? params.topics.split(',') : [];
  const format = quiz.scoringAlgorithm === 'PERSONALITY_TEST' ? 'profile' :
    quiz.scoringAlgorithm === 'WEIGHTED_SCALE' ? 'scale' : 'trivia';
  return (!topics.length || topicsById[quiz.id]?.some(topic => topics.includes(topic))) &&
    ((!params.format || params.format === 'all' || params.format === format));
}
