import { invoice } from '@tma.js/sdk-react';

import { createPaymentOrder } from './api';

export type TPaymentResult = 'paid' | 'cancelled' | 'failed' | 'pending';

export async function payWithStars(payload: {
  product: 'quiz_access' | 'quiz_report' | 'beta_report';
  quizId?: string;
  reportId?: string;
}): Promise<TPaymentResult> {
  const order = await createPaymentOrder(payload);
  if (order.alreadyOwned) return 'paid';
  if (!order.invoiceLink) {
    throw new Error('Не удалось получить ссылку на оплату');
  }
  const status = await invoice.openUrl(order.invoiceLink);
  if (status === 'paid' || status === 'cancelled' || status === 'failed' || status === 'pending') {
    return status;
  }
  return 'pending';
}
