import { api } from '@/shared/api';
import type { TBetaAttempt, TBetaReport, TBetaStatus } from './types';

export const getBetaStatus = async (params: {
  campaign?: string;
  lang: string;
}): Promise<TBetaStatus> => {
  const response = await api.get('/beta/status', { params });
  return response?.data;
};

export const enrollBeta = async (payload: {
  campaignCode?: string;
  consentAccepted: boolean;
  ageConfirmed: boolean;
  locale: string;
}) => {
  const response = await api.post('/beta/enroll', payload);
  return response?.data;
};

export const startBetaAttempt = async (payload: {
  campaignCode?: string;
  lang: string;
  retake?: boolean;
}): Promise<TBetaAttempt> => {
  const response = await api.post('/beta/attempt/start', payload);
  return response?.data;
};

export const getBetaAttempt = async (params: {
  attemptId?: string;
  lang: string;
}): Promise<TBetaAttempt | null> => {
  const response = await api.get('/beta/attempt', { params });
  return response?.data;
};

export const submitBetaAnswer = async (
  attemptId: string,
  payload: { questionId: string; optionId: string },
) => {
  const response = await api.put(`/beta/attempt/${attemptId}/answer`, payload);
  return response?.data;
};

export const finishBetaAttempt = async (
  attemptId: string,
  lang: string,
): Promise<TBetaReport> => {
  const response = await api.post(`/beta/attempt/${attemptId}/finish`, { lang });
  return response?.data;
};

export const getBetaReport = async (
  reportId: string,
  lang: string,
): Promise<TBetaReport> => {
  const response = await api.get(`/beta/report/${reportId}`, {
    params: { lang },
  });
  return response?.data;
};

export interface TBetaReportSummary {
  id: string;
  attemptId: string;
  attemptNumber: number;
  title: string;
  version: string;
  score: number;
  maxScore: number;
  percentage: number;
  timeSpentSeconds: number;
  completedAt: string;
  createdAt: string;
}

export const getBetaReports = async (
  lang: string,
): Promise<TBetaReportSummary[]> => {
  const response = await api.get('/beta/reports', { params: { lang } });
  return response?.data;
};

export const getLatestBetaReport = async (
  lang: string,
): Promise<TBetaReport | null> => {
  const response = await api.get('/beta/report/latest', { params: { lang } });
  return response?.data;
};

export const sendBetaEvent = async (payload: {
  eventName:
    | 'visit'
    | 'report_opened'
    | 'downloaded'
    | 'share_clicked'
    | 'voluntary_feedback';
  reportId?: string;
  locale?: string;
  payload?: Record<string, unknown>;
}) => {
  const response = await api.post('/beta/events', payload);
  return response?.data;
};

export const getBetaAdminStats = async () => {
  const response = await api.get('/beta/admin/stats');
  return response?.data;
};

export const updateBetaAdminSettings = async (payload: {
  enrollmentEnabled?: boolean;
  cap?: number;
}) => {
  const response = await api.patch('/beta/admin/settings', payload);
  return response?.data;
};

export const resetBetaParticipant = async (payload: {
  telegramId: string;
  reason?: string;
}) => {
  const response = await api.post('/beta/admin/reset', payload);
  return response?.data;
};

export const exportBetaAdmin = async () => {
  const response = await api.get('/beta/admin/export');
  return response?.data;
};

export const cleanupBetaAdmin = async () => {
  const response = await api.post('/beta/admin/cleanup', {});
  return response?.data;
};
