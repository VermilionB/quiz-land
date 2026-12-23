import { api } from '@/shared/api';

export interface TAdminQuiz {
  id: string;
  title: string;
  isPublic: boolean;
  accessMode: 'FREE' | 'PAID';
  reportMode: 'FREE' | 'PREMIUM';
  priceXtr: number | null;
  publicationStatus: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';
  version: number;
  categories: string[];
  difficulty: string | null;
  estimatedMinutes: number | null;
  languages: string[];
  type: string;
  _count?: { questions: number; sessions: number };
}

export const getAdminQuizzes = async (): Promise<TAdminQuiz[]> => {
  const response = await api.get('/quiz/admin/all');
  return response?.data;
};

export const updateAdminQuizCatalog = async (
  quizId: string,
  payload: Record<string, unknown>,
) => {
  const response = await api.patch(`/quiz/${quizId}/catalog`, payload);
  return response?.data;
};
