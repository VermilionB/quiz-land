import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Flag,
} from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import {
  finishBetaAttempt,
  reportBetaClientError,
  startBetaAttempt,
  submitBetaAnswer,
} from '@/features/beta/api';
import type { TBetaAttempt } from '@/features/beta/types';
import { PageLayout } from '@/layouts/page-layout';
import { Button } from '@/shared/components/Button';
import { Loader } from '@/shared/components/Loader';

import styles from './BetaTestPage.module.css';

function normalizeLocale(language: string | undefined): 'ru' | 'en' | 'vi' {
  if (language === 'en' || language === 'vi') return language;
  return 'ru';
}

function difficultyKey(difficulty: number): 'easy' | 'medium' | 'hard' {
  if (difficulty <= 1) return 'easy';
  if (difficulty === 2) return 'medium';
  return 'hard';
}

function formatTime(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export default function BetaTestPage() {
  const { t, i18n } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage || i18n.language);
  const navigate = useNavigate();
  const goBackToBeta = () => navigate('/beta', { replace: true });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [initializedAttemptId, setInitializedAttemptId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [clientError, setClientError] = useState('');

  const attemptQuery = useQuery<TBetaAttempt>({
    queryKey: ['betaAttempt', locale],
    queryFn: () => startBetaAttempt({ lang: locale }),
    retry: false,
    staleTime: 0,
  });

  const attempt = attemptQuery.data;
  const reportedAttemptError = useRef<unknown>(null);

  useEffect(() => {
    if (
      attemptQuery.isError &&
      attemptQuery.error !== reportedAttemptError.current
    ) {
      reportedAttemptError.current = attemptQuery.error;
      reportBetaClientError('attempt_load', attemptQuery.error, locale);
    }
  }, [attemptQuery.isError, attemptQuery.error, locale]);

  useEffect(() => {
    if (!attempt || initializedAttemptId === attempt.id) return;
    setInitializedAttemptId(attempt.id);
    setAnswers(attempt.answers || {});
    const firstUnanswered = attempt.questions.findIndex(
      (question) => !attempt.answers?.[question.id],
    );
    setCurrentIndex(
      firstUnanswered >= 0
        ? firstUnanswered
        : Math.max(0, attempt.questions.length - 1),
    );
    setElapsed(attempt.timeSpentSeconds || 0);
  }, [attempt, initializedAttemptId]);

  useEffect(() => {
    if (!attempt) return;
    const baseMs = (attempt.timeSpentSeconds || 0) * 1000;
    const mountedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((baseMs + Date.now() - mountedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt?.id, attempt?.timeSpentSeconds]);

  const submitMutation = useMutation({
    mutationFn: ({ questionId, optionId }: { questionId: string; optionId: string }) =>
      submitBetaAnswer(attempt!.id, { questionId, optionId }),
    onError: (error) => {
      reportBetaClientError('answer_save', error, locale);
      setClientError(
        error instanceof Error ? error.message : t('beta.saveError'),
      );
    },
  });

  const finishMutation = useMutation({
    mutationFn: () => finishBetaAttempt(attempt!.id, locale),
    onSuccess: (report) => {
      navigate(`/beta/result/${report.id}?autopdf=1`, { replace: true });
    },
    onError: (error) => {
      reportBetaClientError('attempt_finish', error, locale);
      setClientError(
        error instanceof Error ? error.message : t('beta.saveError'),
      );
    },
  });

  useEffect(() => {
    if (attempt?.status === 'COMPLETED' && attempt.reportId) {
      navigate(`/beta/result/${attempt.reportId}`, { replace: true });
    }
  }, [attempt?.status, attempt?.reportId, navigate]);

  const currentQuestion = useMemo(
    () => attempt?.questions?.[currentIndex],
    [attempt, currentIndex],
  );

  const handleSelect = (optionId: string) => {
    if (!attempt || !currentQuestion) return;
    if (submitMutation.isPending) return;
    setClientError('');
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionId }));
    submitMutation.mutate({ questionId: currentQuestion.id, optionId });
  };

  const handleNext = () => {
    if (!attempt) return;
    if (currentIndex < attempt.questions.length - 1) {
      setCurrentIndex((index) => index + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      finishMutation.mutate();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((index) => index - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (attemptQuery.isLoading) {
    return (
      <PageLayout withNavigation={false} backCallback={goBackToBeta}>
        <div className={styles.center}>
          <Loader />
          <p>{t('beta.loading')}</p>
        </div>
      </PageLayout>
    );
  }

  if (attemptQuery.isError || !attempt) {
    const error = attemptQuery.error;
    return (
      <PageLayout withNavigation={false} backCallback={goBackToBeta}>
        <div className={styles.center}>
          <h2>{t('beta.errorTitle')}</h2>
          <p>
            {error instanceof Error ? error.message : t('beta.notEnrolled')}
          </p>
          <Button onClick={goBackToBeta} after={<ArrowLeft />}>
            {t('beta.prev')}
          </Button>
        </div>
      </PageLayout>
    );
  }

  if (attempt.status === 'COMPLETED') {
    return (
      <PageLayout withNavigation={false}>
        <div className={styles.center}>
          <h2>{t('beta.finishedTitle')}</h2>
          <p>{t('beta.completedRedirect')}</p>
          <Loader />
        </div>
      </PageLayout>
    );
  }

  if (!currentQuestion) {
    return (
      <PageLayout withNavigation={false} backCallback={goBackToBeta}>
        <div className={styles.center}>
          <p>{t('beta.loading')}</p>
        </div>
      </PageLayout>
    );
  }

  const selected = answers[currentQuestion.id] || null;
  const total = attempt.questions.length;
  const isLast = currentIndex === total - 1;
  const isSavingHere =
    submitMutation.isPending &&
    submitMutation.variables?.questionId === currentQuestion.id;
  const answeredCount = Object.keys(answers).length;
  const progressPercent = Math.round(((currentIndex + 1) / total) * 100);

  return (
    <PageLayout withNavigation={false} backCallback={goBackToBeta}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>{attempt.title}</p>
            <h1>{t('beta.progress', { current: currentIndex + 1, total })}</h1>
          </div>
          <div className={styles.timer} aria-label={t('beta.time')}>
            <Clock3 size={17} />
            {formatTime(elapsed)}
          </div>
        </header>

        <div className={styles.progressBar} aria-hidden>
          <span style={{ width: `${progressPercent}%` }} />
        </div>

        <div className={styles.metaRow}>
          <span>{t(`beta.category.${currentQuestion.category}`)}</span>
          <span>{t(`beta.difficulty.${difficultyKey(currentQuestion.difficulty)}`)}</span>
          <span>{answeredCount}/{total}</span>
        </div>

        <section className={styles.card}>
          {currentQuestion.image && (
            <div className={styles.taskImageWrap}>
              <img
                className={styles.taskImage}
                src={currentQuestion.image}
                alt={currentQuestion.prompt}
                draggable={false}
              />
            </div>
          )}
          <h2 className={styles.prompt}>{currentQuestion.prompt}</h2>

          <div
            className={
              currentQuestion.options.some((option) => option.image)
                ? `${styles.options} ${styles.optionsImages}`
                : styles.options
            }
          >
            {currentQuestion.options.map((option) => {
              const active = selected === option.id;
              return (
                <button
                  key={option.id}
                  type='button'
                  className={`${styles.option} ${active ? styles.optionActive : ''}`}
                  onClick={() => handleSelect(option.id)}
                  aria-pressed={active}
                  disabled={submitMutation.isPending}
                >
                  <span className={styles.optionLetter}>{option.id}</span>
                  {option.image ? (
                    <img
                      className={styles.optionImage}
                      src={option.image}
                      alt={t('beta.result.option', { letter: option.id })}
                      draggable={false}
                    />
                  ) : (
                    <span className={styles.optionText}>
                      {option.text || t('beta.result.option', { letter: option.id })}
                    </span>
                  )}
                  {active && (
                    <span className={styles.optionCheck}>
                      {isSavingHere ? <span className={styles.miniSpinner} /> : <Check size={16} />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {(clientError || submitMutation.isError) && (
            <p className={styles.errorText}>{clientError || t('beta.saveError')}</p>
          )}
        </section>

        <footer className={styles.footer}>
          <Button
            style='white'
            disabled={currentIndex === 0}
            onClick={handlePrev}
            before={<ArrowLeft />}
          >
            {t('beta.prev')}
          </Button>
          <Button
            loading={finishMutation.isPending}
            disabled={submitMutation.isPending}
            onClick={handleNext}
            after={isLast ? <Flag /> : <ArrowRight />}
          >
            {isLast ? t('beta.finish') : selected ? t('beta.next') : t('beta.skip')}
          </Button>
        </footer>
      </div>
    </PageLayout>
  );
}
