export type TBetaLocale = 'ru' | 'en' | 'vi';

export interface TBetaOption {
  id: string;
  text: string;
  image: string | null;
}

export interface TBetaQuestion {
  id: string;
  index: number;
  category: string;
  difficulty: number;
  type: string;
  prompt: string;
  image: string | null;
  options: TBetaOption[];
}

export interface TBetaAttempt {
  id: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  attemptNumber: number;
  startedAt: string;
  completedAt: string | null;
  timeSpentSeconds: number;
  timeLimitSeconds: number | null;
  totalQuestions: number;
  answeredCount: number;
  currentIndex: number;
  title: string;
  description: string;
  reportId: string | null;
  questions: TBetaQuestion[];
  answers: Record<string, string>;
}

export interface TBetaStatus {
  campaignCode: string;
  locale: TBetaLocale;
  consentVersion: string;
  enrollmentEnabled: boolean;
  quota: { cap: number; used: number; remaining: number };
  version: {
    version: string;
    title: string;
    description: string;
    taskCount: number;
    timeLimitSeconds: number | null;
  } | null;
  enrollment: {
    status: 'ENROLLED' | 'WAITLIST';
    campaignCode: string | null;
    consentVersion: string | null;
    consentAcceptedAt: string | null;
    createdAt: string;
  } | null;
  attempt: {
    id: string;
    status: 'IN_PROGRESS' | 'COMPLETED';
    attemptNumber: number;
    startedAt: string;
    completedAt: string | null;
    reportId: string | null;
  } | null;
}

export interface TBetaReportQuestion {
  id: string;
  order: number;
  category: string;
  difficulty: number;
  prompt: string;
  image: string | null;
  options: TBetaOption[];
  correctOptionId: string;
  selectedOptionId: string | null;
  isCorrect: boolean;
  explanation: string;
}

export interface TBetaReport {
  id: string;
  attemptId: string;
  createdAt: string;
  version: string;
  title: string;
  description: string;
  startedAt: string | null;
  completedAt: string | null;
  timeSpentSeconds: number;
  score: number;
  maxScore: number;
  percentage: number;
  categories: { key: string; correct: number; total: number }[];
  interpretation: {
    title: string;
    text: string;
    recommendations: string[];
  } | null;
  disclaimer: string;
  isBeta: boolean;
  hasFullAccess: boolean;
  questions: TBetaReportQuestion[];
}
