import { api } from '@/shared/api';

export interface TLeaderboardProfile {
  optedIn: boolean;
  nickname: string;
  showAvatar: boolean;
  avatar: string | null;
  avatarAvailable: boolean;
}

export interface TLeaderboardEntry {
  rank: number;
  nickname: string;
  avatar: string | null;
  score: number;
  maxScore: number;
  percentage: number | null;
  isMe: boolean;
}

export interface TLeaderboardData {
  scope: 'overall' | 'quiz' | 'beta';
  period: 'week' | 'all';
  periodStart: string | null;
  quizId: string | null;
  title: string | null;
  generatedAt: string;
  totalParticipants: number;
  entries: TLeaderboardEntry[];
  me: TLeaderboardEntry | null;
}

export const getLeaderboardProfile = async (): Promise<TLeaderboardProfile> => {
  const response = await api.get('/leaderboard/profile');
  return response?.data;
};

export const updateLeaderboardProfile = async (payload: {
  optedIn: boolean;
  nickname?: string;
  showAvatar?: boolean;
}): Promise<TLeaderboardProfile> => {
  const response = await api.put('/leaderboard/profile', payload);
  return response?.data;
};

export const deleteLeaderboardProfile = async (): Promise<TLeaderboardProfile> => {
  const response = await api.delete('/leaderboard/profile');
  return response?.data;
};

export const getLeaderboard = async (params: {
  scope: 'overall' | 'quiz' | 'beta';
  period: 'week' | 'all';
  quizId?: string;
}): Promise<TLeaderboardData> => {
  const response = await api.get('/leaderboard', { params });
  return response?.data;
};

export const getRankableQuizzes = async (): Promise<
  { id: string; title: string; version: number; scoringAlgorithm: string }[]
> => {
  const response = await api.get('/leaderboard/quizzes');
  return response?.data;
};
