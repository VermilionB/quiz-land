import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Home,
  ImageDown,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import {
  getBetaReport,
  reportBetaClientError,
  sendBetaEvent,
} from '@/features/beta/api';
import { publishBetaReportPdf } from '@/features/beta/report-pdf';
import type { TBetaReport } from '@/features/beta/types';
import { PageLayout } from '@/layouts/page-layout';
import { Button } from '@/shared/components/Button';
import { Loader } from '@/shared/components/Loader';
import { getTelegramMiniAppUrl } from '@/shared/telegramLinks';
import {
  downloadResultCard,
  isMobileDevice,
  publishResultCard,
  type ResultCard,
} from '@/pages/quiz-completed-page/components/result-export';

import styles from './BetaResultPage.module.css';

function normalizeLocale(language: string | undefined): 'ru' | 'en' | 'vi' {
  if (language === 'en' || language === 'vi') return language;
  return 'ru';
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatDate(value: string | null, locale: string): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString(locale);
  } catch {
    return value;
  }
}

export default function BetaResultPage() {
  const { t, i18n } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage || i18n.language);
  const navigate = useNavigate();
  const goBackToBeta = () => navigate('/beta', { replace: true });
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const autoPdf = searchParams.get('autopdf') === '1';
  const autoPdfStarted = useRef(false);
  const reportedReportError = useRef<unknown>(null);
  const [showReview, setShowReview] = useState(false);
  const [nickname, setNickname] = useState('');
  const [pdfStatus, setPdfStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [shareStatus, setShareStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [feedback, setFeedback] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const reportQuery = useQuery<TBetaReport>({
    queryKey: ['betaReport', id, locale],
    queryFn: () => getBetaReport(id!, locale),
    enabled: Boolean(id),
    retry: false,
  });

  const feedbackMutation = useMutation({
    mutationFn: () =>
      sendBetaEvent({
        eventName: 'voluntary_feedback',
        reportId: id,
        locale,
        payload: { message: feedback.trim() },
      }),
    onSuccess: () => {
      setFeedback('');
      setFeedbackSent(true);
    },
    onError: (error) => {
      reportBetaClientError('feedback_send', error, locale);
    },
  });

  const report = reportQuery.data;

  useEffect(() => {
    if (
      reportQuery.isError &&
      reportQuery.error !== reportedReportError.current
    ) {
      reportedReportError.current = reportQuery.error;
      reportBetaClientError('report_load', reportQuery.error, locale);
    }
  }, [reportQuery.isError, reportQuery.error, locale]);

  const handlePdf = useCallback(async () => {
    if (!report || pdfStatus === 'loading') return;
    setPdfStatus('loading');
    try {
      await publishBetaReportPdf(report, nickname);
      void sendBetaEvent({
        eventName: 'downloaded',
        reportId: report.id,
        locale,
        payload: { format: 'pdf' },
      }).catch(() => undefined);
      setPdfStatus('idle');
    } catch (error) {
      reportBetaClientError('pdf_download', error, locale);
      setPdfStatus('error');
    }
  }, [report, nickname, pdfStatus, locale]);

  useEffect(() => {
    if (!autoPdf || !report || autoPdfStarted.current) return;
    autoPdfStarted.current = true;
    void handlePdf();
    navigate(`/beta/result/${report.id}`, { replace: true });
  }, [autoPdf, report, handlePdf, navigate]);

  if (reportQuery.isLoading) {
    return (
      <PageLayout backCallback={goBackToBeta}>
        <div className={styles.center}>
          <Loader />
          <p>{t('beta.result.loading')}</p>
        </div>
      </PageLayout>
    );
  }

  if (reportQuery.isError || !report) {
    return (
      <PageLayout backCallback={goBackToBeta}>
        <div className={styles.center}>
          <h2>{t('beta.result.error')}</h2>
          <p>
            {reportQuery.error instanceof Error
              ? reportQuery.error.message
              : t('beta.result.error')}
          </p>
          <div className={styles.actions}>
            <Button
              style='white'
              onClick={() => void reportQuery.refetch()}
            >
              {t('beta.retry')}
            </Button>
            <Button
              onClick={goBackToBeta}
              after={<ArrowLeft />}
            >
              {t('beta.goHome')}
            </Button>
          </div>
        </div>
      </PageLayout>
    );
  }

  const buildCard = (): ResultCard => ({
    quizTitle: report.title,
    resultTitle: report.interpretation?.title || t('beta.result.eyebrow'),
    stat: t('beta.result.score', {
      score: report.score,
      max: report.maxScore,
    }),
    summary: report.interpretation?.text || report.description,
    note: report.disclaimer,
    accent: 'mint',
    guestName: nickname.trim() || t('beta.result.guest'),
  });

  const handleDownloadCard = () => {
    void downloadResultCard(buildCard(), 'png').catch((error) =>
      reportBetaClientError('card_download', error, locale),
    );
    void sendBetaEvent({
      eventName: 'downloaded',
      reportId: report.id,
      locale,
      payload: { format: 'png_card' },
    }).catch(() => undefined);
  };

  const handleShare = async () => {
    if (shareStatus === 'loading') return;
    setShareStatus('loading');
    try {
      await publishResultCard(
        buildCard(),
        'png',
        t('beta.result.shareText', {
          score: report.score,
          max: report.maxScore,
          link: getTelegramMiniAppUrl('beta'),
        }),
      );
      void sendBetaEvent({
        eventName: 'share_clicked',
        reportId: report.id,
        locale,
      }).catch(() => undefined);
      setShareStatus('idle');
    } catch (error) {
      reportBetaClientError('card_share', error, locale);
      setShareStatus('error');
    }
  };

  const canShareCard =
    isMobileDevice() &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  const handleFeedback = () => {
    if (!feedback.trim() || feedbackMutation.isPending) return;
    feedbackMutation.mutate();
  };

  const lettersOfOption = (question: TBetaReport['questions'][number], optionId: string | null) => {
    if (!optionId) return t('beta.result.noAnswer');
    const option = question.options.find((item) => item.id === optionId);
    if (!option) return t('beta.result.option', { letter: optionId });
    const text = option.text?.trim();
    return text
      ? `${t('beta.result.option', { letter: optionId })}: ${text}`
      : t('beta.result.option', { letter: optionId });
  };

  return (
    <PageLayout backCallback={goBackToBeta}>
      <div className={styles.container}>
        <section className={styles.hero}>
          <p className={styles.eyebrow}>{t('beta.result.eyebrow')}</p>
          <h1>{report.title}</h1>
          <div className={styles.scoreRow}>
            <div className={styles.scoreCircle}>
              <strong>{report.score}</strong>
              <span>/ {report.maxScore}</span>
            </div>
            <div className={styles.scoreMeta}>
              <p className={styles.percent}>
                {t('beta.result.percent', { percent: report.percentage })}
              </p>
              <p>{t('beta.result.timeSpent', { time: formatTime(report.timeSpentSeconds) })}</p>
              <p>{t('beta.result.date', { date: formatDate(report.completedAt, locale) })}</p>
            </div>
          </div>
          {report.interpretation && (
            <div className={styles.interpretation}>
              <h2>{report.interpretation.title}</h2>
              <p>{report.interpretation.text}</p>
              {report.interpretation.recommendations.length > 0 && (
                <>
                  <h3>{t('beta.result.recommendations')}</h3>
                  <ul>
                    {report.interpretation.recommendations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
          <p className={styles.disclaimer}>{report.disclaimer}</p>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.result.categories')}</h2>
          <div className={styles.categories}>
            {report.categories.map((category) => {
              const ratio =
                category.total > 0 ? category.correct / category.total : 0;
              return (
                <div key={category.key} className={styles.categoryRow}>
                  <div className={styles.categoryHead}>
                    <span>
                      {t(`beta.category.${category.key}`, {
                        defaultValue: category.key,
                      })}
                    </span>
                    <strong>
                      {category.correct}/{category.total}
                    </strong>
                  </div>
                  <div className={styles.bar}>
                    <span style={{ width: `${Math.round(ratio * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.result.recommendations')}</h2>
          <div className={styles.shareRow}>
            <label className={styles.field}>
              <span>{t('beta.result.nicknameLabel')}</span>
              <input
                type='text'
                maxLength={30}
                value={nickname}
                placeholder={t('beta.result.nicknamePlaceholder')}
                onChange={(event) => setNickname(event.target.value)}
              />
            </label>
          </div>
          <div className={styles.actions}>
            <Button
              loading={pdfStatus === 'loading'}
              onClick={() => void handlePdf()}
              after={<Download />}
            >
              {pdfStatus === 'loading'
                ? t('beta.result.pdfPreparing')
                : t('beta.result.downloadPdf')}
            </Button>
            <Button
              style='white'
              onClick={handleDownloadCard}
              after={<ImageDown />}
            >
              {t('beta.result.downloadCard')}
            </Button>
            {canShareCard && (
              <Button
                style='white'
                loading={shareStatus === 'loading'}
                onClick={() => void handleShare()}
                after={<Share2 />}
              >
                {t('beta.result.shareCard')}
              </Button>
            )}
          </div>
          {pdfStatus === 'error' && (
            <p className={styles.errorText}>{t('beta.result.pdfError')}</p>
          )}
          {shareStatus === 'error' && (
            <p className={styles.errorText}>{t('beta.result.pdfError')}</p>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.reviewHeader}>
            <div>
              <h2>{t('beta.result.review')}</h2>
              <p className={styles.muted}>{t('beta.result.reviewNote')}</p>
            </div>
            <Button
              size='sm'
              style='white'
              onClick={() => setShowReview((value) => !value)}
              after={showReview ? <ChevronUp /> : <ChevronDown />}
            >
              {showReview
                ? t('beta.result.hideReview')
                : t('beta.result.showReview')}
            </Button>
          </div>
          {showReview && (
            <div className={styles.reviewList}>
              {report.questions.map((question) => {
                const correctOption = question.options.find(
                  (option) => option.id === question.correctOptionId,
                );
                const selectedOption = question.options.find(
                  (option) => option.id === question.selectedOptionId,
                );
                return (
                  <details key={question.id} className={styles.questionCard}>
                    <summary>
                      <span className={styles.questionNumber}>#{question.order}</span>
                      <span className={styles.questionPrompt}>{question.prompt}</span>
                      <span
                        className={
                          question.isCorrect
                            ? styles.statusCorrect
                            : styles.statusWrong
                        }
                      >
                        {question.isCorrect ? (
                          <Check size={15} />
                        ) : (
                          <X size={15} />
                        )}
                        {question.isCorrect
                          ? t('beta.result.correct')
                          : t('beta.result.wrong')}
                      </span>
                    </summary>
                    <div className={styles.questionBody}>
                      {question.image && (
                        <img
                          className={styles.questionImage}
                          src={question.image}
                          alt={question.prompt}
                        />
                      )}
                      <p className={styles.prompt}>{question.prompt}</p>
                      <div className={styles.answerRow}>
                        <div>
                          <span>{t('beta.result.yourAnswer')}</span>
                          <strong
                            className={
                              question.isCorrect
                                ? styles.answerCorrect
                                : styles.answerWrong
                            }
                          >
                            {lettersOfOption(question, question.selectedOptionId)}
                          </strong>
                        </div>
                        {!question.isCorrect && (
                          <div>
                            <span>{t('beta.result.correctAnswer')}</span>
                            <strong className={styles.answerCorrect}>
                              {lettersOfOption(
                                question,
                                question.correctOptionId,
                              )}
                            </strong>
                          </div>
                        )}
                      </div>
                      {selectedOption?.image && question.selectedOptionId !== question.correctOptionId && (
                        <p className={styles.muted}>
                          {t('beta.result.yourAnswer')}: {question.selectedOptionId}
                        </p>
                      )}
                      {correctOption && (
                        <p className={styles.explanation}>
                          {question.explanation}
                        </p>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <h2>{t('beta.result.feedbackTitle')}</h2>
          <p className={styles.muted}>{t('beta.result.feedbackText')}</p>
          {feedbackSent ? (
            <p className={styles.successText}>{t('beta.result.feedbackThanks')}</p>
          ) : (
            <>
              <textarea
                className={styles.textarea}
                rows={3}
                value={feedback}
                placeholder={t('beta.result.feedbackPlaceholder')}
                onChange={(event) => setFeedback(event.target.value)}
              />
              <div className={styles.actions}>
                <Button
                  size='sm'
                  style='white'
                  loading={feedbackMutation.isPending}
                  disabled={!feedback.trim()}
                  onClick={handleFeedback}
                  after={<Sparkles />}
                >
                  {t('beta.result.feedbackSend')}
                </Button>
              </div>
            </>
          )}
        </section>

        <div className={styles.bottomActions}>
          <Button style='white' to='/' after={<Home />}>
            {t('beta.result.backHome')}
          </Button>
          <Button
            onClick={goBackToBeta}
            after={<FileText />}
          >
            {t('beta.result.aboutTest')}
          </Button>
        </div>
      </div>
    </PageLayout>
  );
}
