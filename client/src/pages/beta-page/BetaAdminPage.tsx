import { Download, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  cleanupBetaAdmin,
  exportBetaAdmin,
  getBetaAdminStats,
  resetBetaParticipant,
  updateBetaAdminSettings,
} from '@/features/beta/api';
import {
  getAdminPaymentOrders,
  refundPaymentOrder,
} from '@/features/payments/api';
import {
  getAdminQuizzes,
  updateAdminQuizCatalog,
  type TAdminQuiz,
} from '@/features/quiz/api/catalog-admin';
import { PageLayout } from '@/layouts/page-layout';
import { Button } from '@/shared/components/Button';
import { Loader } from '@/shared/components/Loader';
import { Select } from '@/shared/components/Select';

import styles from './BetaAdminPage.module.css';

function CatalogAdminRow({
  quiz,
  onSave,
  saving,
}: {
  quiz: TAdminQuiz;
  onSave: (id: string, payload: Record<string, unknown>) => void;
  saving: boolean;
}) {
  const initialMode =
    quiz.accessMode === 'PAID'
      ? 'PAID'
      : quiz.reportMode === 'PREMIUM'
        ? 'PREMIUM'
        : 'FREE';
  const [mode, setMode] = useState<'FREE' | 'PAID' | 'PREMIUM'>(initialMode);
  const [price, setPrice] = useState(String(quiz.priceXtr ?? 199));
  const [status, setStatus] = useState<'PUBLISHED' | 'UNPUBLISHED' | 'DRAFT'>(
    quiz.publicationStatus || 'PUBLISHED',
  );

  const handleSave = () => {
    const numericPrice = Number(price);
    onSave(quiz.id, {
      accessMode: mode === 'PAID' ? 'PAID' : 'FREE',
      reportMode: mode === 'PREMIUM' ? 'PREMIUM' : 'FREE',
      priceXtr: mode === 'FREE' ? null : Number.isFinite(numericPrice) ? numericPrice : 199,
      publicationStatus: status,
    });
  };

  return (
    <div className={styles.catalogRow}>
      <div className={styles.catalogTitle}>
        <strong>{quiz.title}</strong>
        <span>
          {quiz.type} · {quiz.isPublic ? 'public' : 'private'} · v{quiz.version}
          {quiz._count ? ` · ${quiz._count.questions} q` : ''}
        </span>
      </div>
      <div className={styles.catalogControls}>
        <Select
          className={styles.catalogSelect}
          size='compact'
          variant='pill'
          value={mode}
          onChange={(value) => setMode(value as 'FREE' | 'PAID' | 'PREMIUM')}
          ariaLabel='Режим доступа'
          options={[
            { value: 'FREE', label: 'Бесплатно' },
            { value: 'PAID', label: 'Платное прохождение' },
            { value: 'PREMIUM', label: 'Платный отчёт' },
          ]}
        />
        {mode !== 'FREE' && (
          <input
            type='number'
            min={1}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            aria-label='Цена в Stars'
          />
        )}
        <Select
          className={styles.catalogSelect}
          size='compact'
          variant='pill'
          value={status}
          onChange={(value) =>
            setStatus(value as 'PUBLISHED' | 'UNPUBLISHED' | 'DRAFT')
          }
          ariaLabel='Статус публикации'
          options={[
            { value: 'PUBLISHED', label: 'Опубликован' },
            { value: 'UNPUBLISHED', label: 'Снят с публикации' },
            { value: 'DRAFT', label: 'Черновик' },
          ]}
        />
        <Button
          size='sm'
          style='white'
          loading={saving}
          onClick={handleSave}
        >
          Сохранить
        </Button>
      </div>
    </div>
  );
}

export default function BetaAdminPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [resetTelegramId, setResetTelegramId] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [message, setMessage] = useState('');

  const statsQuery = useQuery({
    queryKey: ['betaAdminStats'],
    queryFn: getBetaAdminStats,
    retry: false,
  });
  const ordersQuery = useQuery({
    queryKey: ['adminPaymentOrders'],
    queryFn: getAdminPaymentOrders,
    retry: false,
  });
  const quizzesQuery = useQuery({
    queryKey: ['adminQuizzes'],
    queryFn: getAdminQuizzes,
    enabled: Boolean(statsQuery.data),
    retry: false,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['betaAdminStats'] });
    void queryClient.invalidateQueries({ queryKey: ['adminPaymentOrders'] });
    void queryClient.invalidateQueries({ queryKey: ['adminQuizzes'] });
    void queryClient.invalidateQueries({ queryKey: ['catalogMeta'] });
  };

  const catalogMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Record<string, unknown>;
    }) => updateAdminQuizCatalog(id, payload),
    onSuccess: () => {
      setMessage('Настройки теста сохранены');
      invalidate();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : 'Ошибка'),
  });

  const settingsMutation = useMutation({
    mutationFn: updateBetaAdminSettings,
    onSuccess: () => {
      setMessage('Настройки обновлены');
      invalidate();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : 'Ошибка'),
  });

  const resetMutation = useMutation({
    mutationFn: resetBetaParticipant,
    onSuccess: (data: any) => {
      setMessage(data?.message || 'Сброс выполнен');
      setResetTelegramId('');
      setResetReason('');
      invalidate();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : 'Ошибка'),
  });

  const cleanupMutation = useMutation({
    mutationFn: cleanupBetaAdmin,
    onSuccess: (data: any) => {
      setMessage(
        `Очищено: отчётов ${data?.deletedReports ?? 0}, попыток ${data?.deletedAttempts ?? 0}, событий ${data?.deletedEvents ?? 0}`,
      );
      invalidate();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : 'Ошибка'),
  });

  const refundMutation = useMutation({
    mutationFn: refundPaymentOrder,
    onSuccess: () => {
      setMessage('Возврат выполнен');
      invalidate();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : 'Ошибка'),
  });

  const handleExport = async () => {
    try {
      const data = await exportBetaAdmin();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `quizland-beta-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Ошибка экспорта');
    }
  };

  if (statsQuery.isLoading) {
    return (
      <PageLayout>
        <div className={styles.center}>
          <Loader />
        </div>
      </PageLayout>
    );
  }

  if (statsQuery.isError || !statsQuery.data) {
    return (
      <PageLayout>
        <div className={styles.center}>
          <h2>{t('beta.admin.forbidden')}</h2>
          <p>
            {statsQuery.error instanceof Error
              ? statsQuery.error.message
              : t('beta.admin.forbidden')}
          </p>
        </div>
      </PageLayout>
    );
  }

  const stats: any = statsQuery.data;
  const orders: any[] = Array.isArray(ordersQuery.data) ? ordersQuery.data : [];

  return (
    <PageLayout>
      <div className={styles.container}>
        <header className={styles.header}>
          <h1>{t('beta.admin.title')}</h1>
          <Button
            size='sm'
            style='white'
            onClick={() => invalidate()}
            after={<RefreshCw />}
          >
            {t('beta.admin.refresh')}
          </Button>
        </header>

        {message && <p className={styles.message}>{message}</p>}

        <section className={styles.statsGrid}>
          <div className={styles.statCard}>
            <span>{t('beta.admin.quota')}</span>
            <strong>
              {stats.quota?.used}/{stats.quota?.cap}
            </strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.enrolled')}</span>
            <strong>{stats.enrollments?.enrolled ?? 0}</strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.waitlist')}</span>
            <strong>{stats.enrollments?.waitlist ?? 0}</strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.started')}</span>
            <strong>{stats.attempts?.startedUsers ?? 0}</strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.completed')}</span>
            <strong>{stats.attempts?.completedUsers ?? 0}</strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.reports')}</span>
            <strong>{stats.reports ?? 0}</strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.feedback')}</span>
            <strong>{stats.feedback ?? 0}</strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.refusals')}</span>
            <strong>{stats.refusals ?? 0}</strong>
          </div>
          <div className={styles.statCard}>
            <span>{t('beta.admin.errors')}</span>
            <strong>{stats.errors ?? 0}</strong>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.admin.settings')}</h2>
          <p>
            {t('beta.admin.enrollmentEnabled')}:{' '}
            <strong>{stats.settings?.enrollmentEnabled ? 'ON' : 'OFF'}</strong>
          </p>
          <p>
            {t('beta.admin.testAccounts')}:{' '}
            <strong>{stats.enrollments?.testAccounts ?? 0}</strong>
            {' · '}
            {t('beta.admin.testAttempts')}:{' '}
            <strong>{stats.attempts?.testAttempts ?? 0}</strong>
          </p>
          <div className={styles.actions}>
            <Button
              size='sm'
              loading={settingsMutation.isPending}
              onClick={() =>
                settingsMutation.mutate({
                  enrollmentEnabled: !stats.settings?.enrollmentEnabled,
                })
              }
            >
              {t('beta.admin.toggleEnrollment')}
            </Button>
            <Button
              size='sm'
              style='white'
              onClick={() => void handleExport()}
              after={<Download />}
            >
              {t('beta.admin.export')}
            </Button>
            <Button
              size='sm'
              style='white'
              loading={cleanupMutation.isPending}
              onClick={() => cleanupMutation.mutate()}
              after={<Trash2 />}
            >
              {t('beta.admin.cleanup')}
            </Button>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.admin.resetTitle')}</h2>
          <div className={styles.formRow}>
            <input
              value={resetTelegramId}
              onChange={(event) => setResetTelegramId(event.target.value)}
              placeholder={t('beta.admin.resetPlaceholder')}
            />
            <input
              value={resetReason}
              onChange={(event) => setResetReason(event.target.value)}
              placeholder={t('beta.admin.resetReason')}
            />
            <Button
              size='sm'
              style='white'
              loading={resetMutation.isPending}
              disabled={!resetTelegramId.trim()}
              onClick={() =>
                resetMutation.mutate({
                  telegramId: resetTelegramId.trim(),
                  reason: resetReason.trim() || undefined,
                })
              }
              after={<RotateCcw />}
            >
              {t('beta.admin.reset')}
            </Button>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.admin.campaigns')}</h2>
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>{t('beta.admin.visits')}</th>
                  <th>{t('beta.admin.unique')}</th>
                  <th>{t('beta.admin.enrolled')}</th>
                  <th>{t('beta.admin.waitlist')}</th>
                </tr>
              </thead>
              <tbody>
                {(stats.campaigns || []).map((campaign: any) => (
                  <tr key={campaign.campaignCode}>
                    <td>{campaign.campaignCode}</td>
                    <td>{campaign.visits ?? 0}</td>
                    <td>{campaign.uniqueVisitors ?? 0}</td>
                    <td>{campaign.enrolled}</td>
                    <td>{campaign.waitlist}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.admin.events')}</h2>
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Count</th>
                  <th>{t('beta.admin.unique')}</th>
                </tr>
              </thead>
              <tbody>
                {(stats.events || []).map((event: any) => (
                  <tr key={event.eventName}>
                    <td>{event.eventName}</td>
                    <td>{event.count}</td>
                    <td>{event.uniqueUsers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.admin.languages')}</h2>
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>{t('beta.admin.language')}</th>
                  <th>Count</th>
                  <th>{t('beta.admin.unique')}</th>
                </tr>
              </thead>
              <tbody>
                {(stats.languages || []).map((item: any) => (
                  <tr key={item.language}>
                    <td>{item.language}</td>
                    <td>{item.count}</td>
                    <td>{item.uniqueUsers ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.admin.platforms')}</h2>
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>{t('beta.admin.platform')}</th>
                  <th>Count</th>
                  <th>{t('beta.admin.unique')}</th>
                </tr>
              </thead>
              <tbody>
                {(stats.platforms || []).map((item: any) => (
                  <tr key={item.platform}>
                    <td>{item.platform}</td>
                    <td>{item.count}</td>
                    <td>{item.uniqueUsers ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>Каталог тестов: доступ и публикация</h2>
          {quizzesQuery.isLoading ? (
            <Loader />
          ) : (
            <div className={styles.catalogList}>
              {(quizzesQuery.data || []).map((quiz) => (
                <CatalogAdminRow
                  key={quiz.id}
                  quiz={quiz}
                  saving={
                    catalogMutation.isPending &&
                    catalogMutation.variables?.id === quiz.id
                  }
                  onSave={(id, payload) =>
                    catalogMutation.mutate({ id, payload })
                  }
                />
              ))}
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.admin.orders')}</h2>
          {orders.length === 0 ? (
            <p>{t('beta.admin.noOrders')}</p>
          ) : (
            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Product</th>
                    <th>XTR</th>
                    <th>State</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order: any) => (
                    <tr key={order.id}>
                      <td className={styles.mono}>{order.id.slice(0, 8)}…</td>
                      <td>{order.productType}</td>
                      <td>{order.amountXtr}</td>
                      <td>{order.state}</td>
                      <td>
                        {order.state === 'PAID' && (
                          <Button
                            size='sm'
                            style='white'
                            loading={refundMutation.isPending}
                            onClick={() =>
                              refundMutation.mutate({ orderId: order.id })
                            }
                          >
                            {t('beta.admin.refund')}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PageLayout>
  );
}
