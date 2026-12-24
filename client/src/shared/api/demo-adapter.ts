import type { AxiosAdapter } from 'axios';
import type { TQuiz, TQuizAnswer, TQuizSession, TSessionCompleted } from '@/shared/types/quiz';
import i18n from '@/shared/config/i18n';
import { getDemoLocale, isDemoLocale, setDemoLocale, type DemoLocale } from '@/shared/config/demo-locale';
import { buildUrl } from '@/shared/utils/buildUrl';
import { matchesDemoFilters } from './demo-quiz-topics';
import seeds from './demo-quizzes.json';
import seedsEn from './demo-quizzes.en.json';
import seedsVi from './demo-quizzes.vi.json';
import jokeIq from './demo-joke-iq.json';
import jokeIqEn from './demo-joke-iq.en.json';
import jokeIqVi from './demo-joke-iq.vi.json';
import { JOKE_IQ_ART, jokeIqSceneArt, scoreJokeIq, type JokeIqOutcome } from './demo-joke-iq-model';
import temperament from './demo-temperament.json';
import temperamentEn from './demo-temperament.en.json';
import temperamentVi from './demo-temperament.vi.json';
import { scoreTemperament, TEMPERAMENT_ASSETS, temperamentQuestionAsset, type TemperamentResult } from './demo-temperament-model';

type DemoCompleted = TSessionCompleted & { demoTemperament?: TemperamentResult; demoJokeIq?: JokeIqOutcome };
const isCustomPath = (id: string) => id === temperament.slug || id === jokeIq.slug;

const today = new Date().toISOString();
const identity = { id: 'demo-user', username: 'quizland_demo', avatar: '' };
const author = { id: 'demo-quizland', username: 'Quizland', avatar: buildUrl('quizland-avatar.webp') };
const banks = {
  ru: { seeds, jokeIq, temperament },
  en: { seeds: seedsEn, jokeIq: jokeIqEn, temperament: temperamentEn },
  vi: { seeds: seedsVi, jokeIq: jokeIqVi, temperament: temperamentVi },
};
const userQuizzes: TQuiz[] = [];
const builtInRecords = new Map<DemoLocale, TQuiz[]>();
const t = (key: string) => i18n.t('quizUi.' + key, { lng: getDemoLocale() });
const makeRecords = (locale: DemoLocale): TQuiz[] => {
  const { seeds, jokeIq, temperament } = banks[locale];
  const records: TQuiz[] = seeds.quizzes.map((seed): TQuiz => ({
    id: seed.slug, title: seed.title, description: seed.description,
    poster: `demo-covers/${seed.slug}.webp`, authorId: author.id, author, isPublic: true,
    category: '', resultPositive: seed.type === 'knowledge', timeLimit: 0, timeLimitChoice: false,
    createdAt: today, updatedAt: today,
    scoringAlgorithm: seed.type === 'knowledge' ? 'STRICT_MATCH' : 'WEIGHTED_SCALE',
    resultNotice: seed.type === 'assessment' ? t('notMedical') : undefined,
    results: seed.scoring?.bands.map(b => ({ from: b.min, to: b.max, title: b.title, text: `${b.title}. ${b.description}` })),
    questions: seed.questions.map((q, order): TQuiz['questions'][number] => ({
      id: q.id, order, text: q.prompt, quizId: seed.slug, type: 'SINGLE_CHOICE',
      field: 'TEXT', weight: 1, image: null,
      options: q.options.map((o, i) => ({
        id: q.id + '-o' + i, order: i, text: o.text, questionId: q.id,
        isCorrect: seed.type === 'knowledge' && o.points === 1,
        weight: seed.type === 'assessment' ? o.points : null, image: null, category: null,
      })),
    })),
  }));
  records.unshift({
    id: temperament.slug, title: temperament.title,
    description: `${temperament.subtitle}\n\n${temperament.intro}\n\n${temperament.disclaimer}`,
    poster: `${TEMPERAMENT_ASSETS}/cover.webp`, authorId: author.id, author, isPublic: true,
    category: '', resultPositive: false, timeLimit: 0, timeLimitChoice: false,
    createdAt: today, updatedAt: today, scoringAlgorithm: 'PERSONALITY_TEST',
    resultNotice: temperament.disclaimer,
    questionCategories: temperament.archetypes.map(item => ({ id: item.id, text: item.title })),
    categoriesCounts: Object.fromEntries(temperament.archetypes.map(item => [item.id, temperament.questions.length])),
    questions: temperament.questions.map((question, order) => ({
      id: question.id, order, text: question.prompt, quizId: temperament.slug, type: 'SINGLE_CHOICE',
      field: 'TEXT', weight: 1, image: temperamentQuestionAsset(order),
      options: question.options.map((option, i) => ({
        id: option.id, order: i, text: option.text, questionId: question.id,
        isCorrect: false, weight: null, image: null, category: option.category,
      })),
    })),
  });
  records.unshift({
    id: jokeIq.slug, title: jokeIq.title,
    description: `${jokeIq.subtitle}\n\n${jokeIq.intro}\n\n${jokeIq.disclaimer}`,
    poster: `${JOKE_IQ_ART}/cover.webp`, authorId: author.id, author, isPublic: true,
    category: '', resultPositive: true, timeLimit: 0, timeLimitChoice: false,
    createdAt: today, updatedAt: today, scoringAlgorithm: 'STRICT_MATCH',
    resultNotice: jokeIq.disclaimer,
    questions: jokeIq.questions.map((question, order) => ({
      id: question.id, order, text: question.prompt, quizId: jokeIq.slug, type: 'SINGLE_CHOICE',
      field: 'TEXT', weight: 1, image: jokeIqSceneArt(order),
      options: question.options.map((option, i) => ({
        id: option.id, order: i, text: option.text, questionId: question.id,
        isCorrect: option.correct, weight: null, image: null, category: null,
      })),
    })),
  });
  return records;
};
const recordsForLocale = () => {
  const locale = getDemoLocale();
  if (!builtInRecords.has(locale)) builtInRecords.set(locale, makeRecords(locale));
  return [...userQuizzes, ...builtInRecords.get(locale)!];
};
const sessions = new Map<string, TQuizSession>();
const files = new Map<string, string>();

const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

const buildDemoWeeklyActivity = () => {
  const counts = new Map<string, number>();
  for (const session of sessions.values()) {
    if (session.status !== 'COMPLETED') continue;
    const at = new Date(session.completedAt || session.updatedAt);
    const key = localDateKey(at);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getTime() - (6 - index) * 24 * 60 * 60 * 1000);
    const key = localDateKey(date);
    return { date: key, count: counts.get(key) || 0 };
  });
};
const getQuiz = (id?: string): TQuiz => {
  const quiz = recordsForLocale().find(q => q.id === id);
  if (!quiz) throw new Error(t('demoNotFound'));
  return quiz;
};
const getSession = (id?: string): TQuizSession => {
  const session = id ? sessions.get(id) : undefined;
  if (!session) throw new Error(t('demoSessionMissing'));
  return session;
};
const latest = (id: string) => [...sessions.values()].reverse().find(s => s.quizId === id && s.status === 'IN_PROGRESS');
const unwrapAsset = (v?: string) => (v ? files.get(v) || v : 'demo-poster.svg');
const completed = (s: TQuizSession): DemoCompleted => {
  const quiz = getQuiz(s.quizId);
  const locale = getDemoLocale();
  const { temperament, jokeIq } = banks[locale];
  if (quiz.id === jokeIq.slug) {
    const outcome = scoreJokeIq(jokeIq, s.userAnswers || [], {
      shareText: (points, title) => i18n.t('quizUi.iqShare', { lng: locale, quiz: jokeIq.title, points, title }),
    });
    return {
      id: s.id, userId: s.userId, quizId: s.quizId, scoringAlgorithm: s.scoringAlgorithm, quiz,
      score: null, timeSpentSeconds: s.timeSpentSeconds, feedbackNotice: outcome.disclaimer,
      feedback: outcome.description, demoJokeIq: outcome,
    };
  }
  if (quiz.id === temperament.slug) {
    const outcome = scoreTemperament(temperament, s.userAnswers || [], { mixedTitle: t('mixedResult') });
    return {
      id: s.id, userId: s.userId, quizId: s.quizId, scoringAlgorithm: s.scoringAlgorithm, quiz,
      score: null, timeSpentSeconds: s.timeSpentSeconds, feedbackNotice: outcome.disclaimer,
      feedback: outcome.take || null, finalCategory: outcome.title,
      categoryStatistic: outcome.counts.map(item => ({
        id: item.id, title: item.title, value: item.votes, count: outcome.total,
      })),
      demoTemperament: outcome,
    };
  }
  return {
    id: s.id, userId: s.userId, quizId: s.quizId, scoringAlgorithm: s.scoringAlgorithm, quiz,
    score: s.score, timeSpentSeconds: s.timeSpentSeconds, feedbackNotice: quiz.resultNotice || null,
    feedback: quiz.results?.find(band => Number(band.from) <= (s.score || 0) && Number(band.to) >= (s.score || 0))?.text || null,
  };
};

export const demoAdapter: AxiosAdapter = async (config) => {
  const url = new URL(config.url || '/', 'https://demo.invalid');
  const method = (config.method || 'get').toLowerCase();
  const [entity, action, id] = url.pathname.split('/').filter(Boolean);
  const params = { ...Object.fromEntries(url.searchParams), ...config.params };
  const data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data || {};
  let result: unknown;
  if (entity === 'user' && (method === 'get' || method === 'patch')) {
    if (method === 'patch' && isDemoLocale(data.language)) setDemoLocale(data.language);
    const done = [...sessions.values()].filter(s => s.status === 'COMPLETED');
    result = {
      ...identity, telegram_id: '0', first_name: t('guest'), language: getDemoLocale(),
      quizzes_created: userQuizzes.length,
      quizzes_completed: done.length,
      average_score: done.length ? Math.round(done.reduce((a, s) => a + (s.score || 0), 0) / done.length) : 0,
      total_time_spent: done.reduce((a, s) => a + s.timeSpentSeconds, 0),
      weekly_activity: buildDemoWeeklyActivity(),
      joined_at: today, last_active_at: today,
    };
  } else if (entity === 'quiz' && method === 'get') {
    if (action) {
      const q = getQuiz(action);
      result = { ...q, hasActiveSession: !!latest(q.id) };
    } else {
      const type = params.type;
      const page = Math.max(1, Number(params.page) || 1);
      const limit = Math.min(60, Math.max(1, Number(params.limit) || 15));
      const list = recordsForLocale()
        .filter(q => type === 'my' ? q.authorId === identity.id : type === 'shared' ? false :
          type === 'progress' ? !!latest(q.id) : type === 'completed' ? [...sessions.values()].some(s => s.quizId === q.id && s.status === 'COMPLETED') : q.isPublic)
        .filter(q => matchesDemoFilters(q, params))
        .map(q => ({ ...q, sessions: [...sessions.values()].reverse().filter(s => s.quizId === q.id).slice(0, 1) }));
      result = params.demoCount === '1' ? list.length : list.slice((page - 1) * limit, page * limit);
    }
  } else if (entity === 'quiz' && ['post', 'patch'].includes(method)) {
    const existing = action ? getQuiz(action) : undefined;
    if (existing && existing.authorId !== identity.id) throw new Error(t('demoOwnEdit'));
    const quizId = existing?.id || 'local-' + crypto.randomUUID();
    const alg = data.scoringAlgorithm === 'WEIGHTED_SCALE' ? 'WEIGHTED_SCALE' : 'STRICT_MATCH';
    const newQuiz: TQuiz = {
      id: quizId, title: String(data.title || t('demoUntitled')), description: String(data.description || ''),
      poster: unwrapAsset(data.poster), authorId: identity.id, author: identity, isPublic: false,
      category: '', resultPositive: data.resultPositive ?? true, timeLimit: Number(data.timeLimit) || 0,
      timeLimitChoice: !!data.timeLimitChoice, createdAt: existing?.createdAt ?? today, updatedAt: today,
      scoringAlgorithm: alg, results: data.results, resultNotice: data.resultNotice,
      questions: (Array.isArray(data.questions) ? data.questions : []).map((q: Record<string, any>, order: number) => ({
        id: quizId + '-q' + order, order, text: String(q.text || ''), quizId,
        type: q.type || 'SINGLE_CHOICE', field: q.field || 'TEXT', weight: 1,
        image: q.image ? unwrapAsset(q.image) : null,
        options: (Array.isArray(q.options) ? q.options : []).map((o: Record<string, any>, i: number) => ({
          id: quizId + '-q' + order + '-o' + i, order: i, text: String(o.text || ''),
          questionId: quizId + '-q' + order, isCorrect: !!o.isCorrect, weight: Number(o.weight) || null,
          image: o.image ? unwrapAsset(o.image) : null, category: null,
        })),
      })),
    };
    if (existing) userQuizzes[userQuizzes.indexOf(existing)] = newQuiz;
    else userQuizzes.unshift(newQuiz);
    result = newQuiz;
  } else if (entity === 'quiz' && action && method === 'delete') {
    const quiz = getQuiz(action);
    if (quiz.authorId !== identity.id) throw new Error(t('demoOwnDelete'));
    userQuizzes.splice(userQuizzes.indexOf(quiz), 1); result = { success: true };
  } else if (entity === 'quiz-session' && action === 'start' && method === 'post') {
    const quiz = getQuiz(id);
    const ongoing = latest(quiz.id);
    if (data.restart && ongoing) sessions.delete(ongoing.id);
    const session = (!data.restart && ongoing) || {
      id: crypto.randomUUID(), createdAt: today, startedAt: today, updatedAt: today, completedAt: null,
      userId: identity.id, quizId: quiz.id, score: null, userAnswers: [],
      scoringAlgorithm: quiz.scoringAlgorithm, status: 'IN_PROGRESS' as const, timeSpentSeconds: 0,
    };
    sessions.set(session.id, session);
    const nextQuestionId = quiz.questions.find(q => !session.userAnswers?.some(a => a.questionId === q.id))?.id || null;
    result = { session, status: !data.restart && ongoing ? 'resumed' : 'started', nextQuestionId };
  } else if (entity === 'quiz-session' && action === 'submit-answer' && method === 'post') {
    const session = getSession(data.sessionId);
    const q = getQuiz(session.quizId).questions.find(q => q.id === data.questionId);
    if (session.status !== 'IN_PROGRESS' || !q) throw new Error(t('demoNoQuestion'));
    if (isCustomPath(session.quizId) && (
      !Array.isArray(data.submittedOptionIds) || data.submittedOptionIds.length !== 1 ||
      !q.options.some(option => option.id === data.submittedOptionIds[0])
    )) throw new Error(t('demoOneOption'));
    const answer: TQuizAnswer = {
      id: crypto.randomUUID(), sessionId: session.id, questionId: q.id,
      submittedOptionIds: Array.isArray(data.submittedOptionIds) ? data.submittedOptionIds.filter((v: unknown) => q.options.some(o => o.id === v)) : [],
      submittedAnswerText: data.submittedAnswerText, timeSpentSeconds: Number(data.timeSpentSeconds) || 0,
    };
    session.userAnswers = [...(session.userAnswers || []).filter(a => a.questionId !== q.id), answer];
    session.timeSpentSeconds = Math.max(session.timeSpentSeconds, answer.timeSpentSeconds);
    result = answer;
  } else if (entity === 'quiz-session' && action === 'update-time' && method === 'post') {
    const session = getSession(data.sessionId);
    session.timeSpentSeconds = Math.max(session.timeSpentSeconds, Number(data.seconds) || 0); result = true;
  } else if (entity === 'quiz-session' && action === 'complete' && method === 'post') {
    const session = getSession(id); const quiz = getQuiz(session.quizId);
    if (isCustomPath(quiz.id) && session.status !== 'IN_PROGRESS') throw new Error(t('demoInactive'));
    const customResult = isCustomPath(quiz.id) ? completed(session) : null;
    session.score = customResult ? null : quiz.questions.reduce((score, q) => {
      const answer = session.userAnswers?.find(a => a.questionId === q.id);
      if (!answer) return score;
      const selected = q.options.filter(o => answer.submittedOptionIds.includes(o.id));
      if (quiz.scoringAlgorithm === 'WEIGHTED_SCALE') return score + selected.reduce((a, o) => a + (o.weight || 0), 0);
      if (q.type === 'TEXT_ANSWER') return score + (q.options.some(o => o.isCorrect && o.text.trim().toLowerCase() === answer.submittedAnswerText?.trim().toLowerCase()) ? 1 : 0);
      return score + (selected.length > 0 && selected.length === q.options.filter(o => o.isCorrect).length && selected.every(o => o.isCorrect) ? 1 : 0);
    }, 0);
    session.status = 'COMPLETED'; session.completedAt = new Date().toISOString();
    result = { ...session, ...(customResult || completed(session)) };
  } else if (entity === 'quiz-session' && action === 'completed' && method === 'get') {
    const session = getSession(id);
    if (session.status !== 'COMPLETED') throw new Error(t('demoNotCompleted'));
    result = completed(session);
  } else if (entity === 'files' && !action && method === 'post') {
    const file = data instanceof FormData ? data.get('file') : null;
    if (!(file instanceof Blob)) throw new Error(t('demoNoFile'));
    const fileName = crypto.randomUUID();
    const tempPath = URL.createObjectURL(file); files.set(fileName, tempPath);
    result = { tempPath, fileName, type: data.get('type') };
  } else if (entity === 'files' && action === 'delete' && method === 'post') {
    const src = files.get(data.fileName); if (src) URL.revokeObjectURL(src);
    files.delete(data.fileName); result = { success: true };
  } else {
    throw new Error(t('demoUnavailable'));
  }
  return { config, data: { success: true, data: result, statusCode: 200, message: 'Demo', error: null }, status: 200, statusText: 'OK', headers: {} };
};
