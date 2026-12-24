import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  FileText,
  ListChecks,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import {
  deleteMyBetaData,
  enrollBeta,
  getBetaStatus,
  reportBetaClientError,
  startBetaAttempt,
} from '@/features/beta/api';
import { PageLayout } from '@/layouts/page-layout';
import { Button } from '@/shared/components/Button';
import { Loader } from '@/shared/components/Loader';

import styles from './BetaPage.module.css';

function normalizeLocale(language: string | undefined): 'ru' | 'en' | 'vi' {
  if (language === 'en' || language === 'vi') return language;
  return 'ru';
}

export default function BetaPage() {
  const { t, i18n } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage || i18n.language);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const campaign = searchParams.get('campaign') || 'beta';
  const queryClient = useQueryClient();
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteMessage, setDeleteMessage] = useState('');

  const statusQuery = useQuery({
    queryKey: ['betaStatus', campaign, locale],
    queryFn: () => getBetaStatus({ campaign, lang: locale }),
  });
  const reportedStatusError = useRef<unknown>(null);

  useEffect(() => {
    if (statusQuery.isError && statusQuery.error !== reportedStatusError.current) {
      reportedStatusError.current = statusQuery.error;
      reportBetaClientError('status_load', statusQuery.error, locale);
    }
  }, [statusQuery.isError, statusQuery.error, locale]);

  const startMutation = useMutation({
    mutationFn: (retake?: boolean) =>
      startBetaAttempt({
        campaignCode: campaign,
        lang: locale,
        retake: Boolean(retake),
      }),
    onSuccess: (attempt) => {
      void queryClient.invalidateQueries({ queryKey: ['betaStatus'] });
      if (attempt.status === 'COMPLETED' && attempt.reportId) {
        navigate(`/beta/result/${attempt.reportId}`, { replace: true });
      } else {
        navigate('/beta/test', { replace: true });
      }
    },
    onError: (error) => {
      reportBetaClientError('attempt_start', error, locale);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMyBetaData,
    onSuccess: () => {
      setDeleteMessage(t('beta.deleteDone'));
      void queryClient.invalidateQueries({ queryKey: ['betaStatus'] });
      void queryClient.invalidateQueries({ queryKey: ['betaAttempt'] });
      void queryClient.invalidateQueries({ queryKey: ['betaReports'] });
      void queryClient.invalidateQueries({ queryKey: ['getUserData'] });
    },
    onError: (error) => {
      reportBetaClientError('delete_my_data', error, locale);
      setDeleteMessage(
        error instanceof Error ? error.message : t('beta.errorTitle'),
      );
    },
  });

  const handleDeleteMyData = () => {
    if (deleteMutation.isPending) return;
    if (!window.confirm(t('beta.deleteConfirm'))) return;
    setDeleteMessage('');
    deleteMutation.mutate();
  };

  const enrollMutation = useMutation({
    mutationFn: () =>
      enrollBeta({
        campaignCode: campaign,
        consentAccepted,
        ageConfirmed,
        locale,
      }),
    onSuccess: async (result) => {
      setFormError('');
      await queryClient.invalidateQueries({ queryKey: ['betaStatus'] });
      if (result?.status === 'ENROLLED') {
        startMutation.mutate(false);
      }
    },
    onError: (error) => {
      reportBetaClientError('enroll', error, locale);
      setFormError(error instanceof Error ? error.message : t('beta.errorTitle'));
    },
  });

  if (statusQuery.isLoading) {
    return (
      <PageLayout>
        <div className={styles.center}>
          <Loader />
          <p>{t('beta.loading')}</p>
        </div>
      </PageLayout>
    );
  }

  if (statusQuery.isError || !statusQuery.data) {
    const error = statusQuery.error;
    const message =
      error instanceof Error
        ? error.message
        : t('beta.errorTitle');
    return (
      <PageLayout>
        <div className={styles.center}>
          <div className={styles.errorCard}>
            <BrainCircuit size={42} />
            <h2>{t('beta.errorTitle')}</h2>
            <p>{message}</p>
            <div className={styles.actions}>
              <Button
                style='white'
                onClick={() => void statusQuery.refetch()}
                after={<RotateCcw />}
              >
                {t('beta.retry')}
              </Button>
              <Button to='/' after={<ArrowRight />}>
                {t('beta.goHome')}
              </Button>
            </div>
          </div>
        </div>
      </PageLayout>
    );
  }

  const status = statusQuery.data;
  const title = status.version?.title || t('beta.title');
  const description = status.version?.description || t('beta.subtitle');
  const enrollment = status.enrollment;
  const attempt = status.attempt;
  const isEnrolled = enrollment?.status === 'ENROLLED';
  const isWaitlist = enrollment?.status === 'WAITLIST';
  const remaining = status.quota.remaining;
  const canEnroll = status.enrollmentEnabled && remaining > 0;
  const busy = enrollMutation.isPending || startMutation.isPending;
  const consentMissing = !ageConfirmed || !consentAccepted;

  const handleEnroll = () => {
    if (consentMissing) {
      setFormError(t('beta.consentRequired'));
      return;
    }
    setFormError('');
    enrollMutation.mutate();
  };

  return (
    <PageLayout>
      <div className={styles.container}>
        <section className={styles.hero}>
          <div className={styles.badgeRow}>
            <span className={styles.badge}>
              <Sparkles size={14} />
              {t('beta.badge')}
            </span>
            <span className={styles.seats}>
              {remaining > 0
                ? t('beta.seatsLeft', { count: remaining, cap: status.quota.cap })
                : t('beta.seatsFull')}
            </span>
          </div>
          <div className={styles.heroIcon}>
            <BrainCircuit size={46} />
          </div>
          <h1>{title}</h1>
          <p className={styles.subtitle}>{description}</p>
          <div className={styles.facts}>
            <div>
              <ListChecks size={18} />
              {t('beta.facts.tasks')}
            </div>
            <div>
              <Clock3 size={18} />
              {t('beta.facts.time')}
            </div>
            <div>
              <CheckCircle2 size={18} />
              {t('beta.facts.free')}
            </div>
            <div>
              <FileText size={18} />
              {t('beta.facts.pdf')}
            </div>
          </div>
        </section>

        {isEnrolled && attempt?.status === 'COMPLETED' && attempt.reportId && (
          <section className={styles.panel}>
            <h2>{t('beta.enrolledTitle')}</h2>
            <p>{t('beta.reportReady')}</p>
            <div className={styles.actions}>
              <Button
                after={<ArrowRight />}
                onClick={() => navigate(`/beta/result/${attempt.reportId}`, { replace: true })}
              >
                {t('beta.openReport')}
              </Button>
              <Button
                style='white'
                loading={busy}
                after={<RotateCcw />}
                onClick={() => startMutation.mutate(true)}
              >
                {t('beta.retake')}
              </Button>
            </div>
            {startMutation.isError && (
              <p className={styles.errorText}>
                {startMutation.error instanceof Error
                  ? startMutation.error.message
                  : t('beta.errorTitle')}
              </p>
            )}
          </section>
        )}

        {isEnrolled && attempt?.status === 'IN_PROGRESS' && (
          <section className={styles.panel}>
            <h2>{t('beta.enrolledTitle')}</h2>
            <p>{t('beta.enrolledText')}</p>
            <div className={styles.actions}>
              <Button
                loading={busy}
                after={<ArrowRight />}
                onClick={() => navigate('/beta/test', { replace: true })}
              >
                {t('beta.continue')}
              </Button>
            </div>
          </section>
        )}

        {isEnrolled && !attempt && (
          <section className={styles.panel}>
            <h2>{t('beta.enrolledTitle')}</h2>
            <p>{t('beta.enrolledText')}</p>
            <div className={styles.actions}>
              <Button
                loading={busy}
                after={<ArrowRight />}
                onClick={() => startMutation.mutate(false)}
              >
                {t('beta.start')}
              </Button>
            </div>
            {startMutation.isError && (
              <p className={styles.errorText}>
                {startMutation.error instanceof Error
                  ? startMutation.error.message
                  : t('beta.errorTitle')}
              </p>
            )}
          </section>
        )}

        {isWaitlist && (
          <section className={styles.panel}>
            <h2>{t('beta.waitlistTitle')}</h2>
            <p>{t('beta.waitlistText')}</p>
          </section>
        )}

        {!enrollment && (
          <section className={styles.panel}>
            <h2>{t('beta.consentTitle')}</h2>
            {!status.enrollmentEnabled && (
              <p className={styles.notice}>{t('beta.closed')}</p>
            )}
            <label className={styles.check}>
              <input
                type='checkbox'
                checked={ageConfirmed}
                onChange={(event) => setAgeConfirmed(event.target.checked)}
              />
              <span>{t('beta.ageConfirm')}</span>
            </label>
            <label className={styles.check}>
              <input
                type='checkbox'
                checked={consentAccepted}
                onChange={(event) => setConsentAccepted(event.target.checked)}
              />
              <span>{t('beta.consentConfirm')}</span>
            </label>
            {formError && <p className={styles.errorText}>{formError}</p>}
            {enrollMutation.isError && !formError && (
              <p className={styles.errorText}>
                {enrollMutation.error instanceof Error
                  ? enrollMutation.error.message
                  : t('beta.errorTitle')}
              </p>
            )}
            <div className={styles.actions}>
              <Button
                loading={busy}
                disabled={consentMissing || busy}
                after={canEnroll ? <ArrowRight /> : <LockKeyhole />}
                onClick={handleEnroll}
              >
                {canEnroll ? t('beta.enroll') : t('beta.enrollWaitlist')}
              </Button>
            </div>
          </section>
        )}

        <section className={styles.infoGrid}>
          <details className={styles.infoCard}>
            <summary>
              <ShieldCheck size={18} />
              {t('beta.privacyTitle')}
            </summary>
            <p>{t('beta.privacyText')}</p>
          </details>
          <details className={styles.infoCard}>
            <summary>
              <FileText size={18} />
              {t('beta.termsTitle')}
            </summary>
            <p>{t('beta.termsText')}</p>
          </details>
        </section>

        <section className={styles.privacyActions}>
          <p>{t('beta.deleteHint')}</p>
          <Button
            size='sm'
            style='white'
            loading={deleteMutation.isPending}
            onClick={handleDeleteMyData}
            after={<Trash2 />}
          >
            {t('beta.deleteData')}
          </Button>
          {deleteMessage && <p className={styles.deleteMessage}>{deleteMessage}</p>}
        </section>
      </div>
    </PageLayout>
  );
}
