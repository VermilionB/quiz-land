import { api } from '@/shared/api';

export interface TPaymentsStatus {
  paymentsEnabled: boolean;
  defaultReportPriceXtr: number;
  quizId?: string;
  accessMode?: 'FREE' | 'PAID';
  reportMode?: 'FREE' | 'PREMIUM';
  accessPriceXtr?: number | null;
  reportPriceXtr?: number | null;
  hasQuizAccess?: boolean;
  hasReportAccess?: boolean;
  reportId?: string;
}

export const getPaymentsStatus = async (params: {
  quizId?: string;
  reportId?: string;
}): Promise<TPaymentsStatus> => {
  const response = await api.get('/payments/status', { params });
  return response?.data;
};

export const createPaymentOrder = async (payload: {
  product: 'quiz_access' | 'quiz_report' | 'beta_report';
  quizId?: string;
  reportId?: string;
}): Promise<{
  alreadyOwned?: boolean;
  orderId?: string;
  amountXtr?: number;
  currency?: string;
  invoiceLink?: string;
}> => {
  const response = await api.post('/payments/orders', payload);
  return response?.data;
};

export const getAdminPaymentOrders = async () => {
  const response = await api.get('/payments/admin/orders');
  return response?.data;
};

export const refundPaymentOrder = async (payload: {
  orderId: string;
  reason?: string;
}) => {
  const response = await api.post('/payments/admin/refund', payload);
  return response?.data;
};
