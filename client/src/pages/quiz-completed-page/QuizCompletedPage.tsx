import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CirclePlay, LockKeyhole, RotateCcw, Share2, Star, Timer } from 'lucide-react';
import { useState } from 'react';

import { getPaymentsStatus } from '@/features/payments/api';
import { payWithStars } from '@/features/payments/payWithStars';
import { useUserQuery } from '@/features/user/services/useUserQuery';
import { PageLayout } from '@/layouts/page-layout';
import { getTotalPoints, shareResult } from '@/pages/quiz-completed-page/utils';
import { Button } from '@/shared/components/Button';
import { Description } from '@/shared/components/Description';
import { LazyImage } from '@/shared/components/LazyImage';
import { Time } from '@/shared/components/Time';
import type { JokeIqOutcome } from '@/shared/api/demo-joke-iq-model';
import type { TemperamentResult as DemoTemperamentOutcome } from '@/shared/api/demo-temperament-model';
import { ALGORITHMS_WITH_SCORE, IS_DEMO } from '@/shared/constants';
import type { TSessionCompleted } from '@/shared/types/quiz';
import { buildUrl } from '@/shared/utils/buildUrl';

import { ProgressBar } from './components/ProgressBar';
import { ResultBars } from './components/ResultBars';
import { TemperamentResult } from './components/TemperamentResult';
import { JokeIqResult } from './components/JokeIqResult';
import { ResultExports } from './components/ResultExports';
import styles from './QuizCompletedPage.module.css';

interface IProps {
  sessionData: TSessionCompleted;
}

export default function QuizCompletedPage({ sessionData }: IProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: userData } = useUserQuery();
  const [isPayingReport, setIsPayingReport] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');
  const reportMode = sessionData.quiz.reportMode ?? 'FREE';
  const reportPrice =
    sessionData.quiz.priceXtr ?? 199;
  const paymentsQuery = useQuery({
    queryKey: ['paymentsStatus', 'quiz', sessionData.quizId],
    queryFn: () => getPaymentsStatus({ quizId: sessionData.quizId }),
    enabled: !IS_DEMO && reportMode === 'PREMIUM',
  });
  if (IS_DEMO) {
    const { demoTemperament, demoJokeIq } = sessionData as TSessionCompleted & {
      demoTemperament?: DemoTemperamentOutcome;
      demoJokeIq?: JokeIqOutcome;
    };
    if (demoJokeIq) return <JokeIqResult outcome={demoJokeIq} quizId={sessionData.quizId} quizTitle={sessionData.quiz.title} />;
    if (demoTemperament) return <TemperamentResult outcome={demoTemperament} quizId={sessionData.quizId} quizTitle={sessionData.quiz.title} />;
  }

  const {
    id,
    userId,
    quizId,
    score,
    feedback,
    finalCategory,
    scoringAlgorithm,
    feedbackNotice,
    categoryStatistic,
    quiz: { title: quizTitle, questions, poster },
  } = sessionData;

  const isCurrentUser = userId === userData?.id;
  const totalPoints = getTotalPoints(scoringAlgorithm, questions);
  const percentage = ((score || 0) / totalPoints) * 100;

  const isScoreAlgorithm = ALGORITHMS_WITH_SCORE.includes(scoringAlgorithm);
  const hasReportAccess =
    reportMode !== 'PREMIUM' ||
    Boolean(paymentsQuery.data?.hasReportAccess);

  const reportCard = {
    quizTitle,
    resultTitle:
      scoringAlgorithm === 'STRICT_MATCH'
        ? t('quizUi.triviaResult')
        : scoringAlgorithm === 'WEIGHTED_SCALE'
          ? t('quizUi.qResult')
          : finalCategory || t('quizUi.testResult'),
    stat: isScoreAlgorithm
      ? t('quizUi.pointsOf', { score: score || 0, total: totalPoints })
      : '',
    summary:
      scoringAlgorithm === 'STRICT_MATCH'
        ? t('quizUi.triviaSummary')
        : t('quizUi.qSummary'),
    note: t('quizUi.demoResult'),
    accent: (scoringAlgorithm === 'STRICT_MATCH' ? 'mint' : 'rose') as
      | 'mint'
      | 'rose',
  };

  const handleBuyReport = async () => {
    if (isPayingReport) return;
    setIsPayingReport(true);
    setPaymentMessage('');
    try {
      const status = await payWithStars({
        product: 'quiz_report',
        quizId: sessionData.quizId,
      });
      if (status === 'paid') {
        setPaymentMessage(t('quizUi.paymentSuccess'));
        await queryClient.invalidateQueries({
          queryKey: ['paymentsStatus', 'quiz', sessionData.quizId],
        });
      } else if (status === 'cancelled') {
        setPaymentMessage(t('quizUi.paymentCancelled'));
      } else {
        setPaymentMessage(t('quizUi.paymentFailed'));
      }
    } catch (error) {
      setPaymentMessage(
        error instanceof Error ? error.message : t('quizUi.paymentFailed'),
      );
    } finally {
      setIsPayingReport(false);
    }
  };

  return (
    <PageLayout>
      <div className={styles.container}>
        {poster && (
          <div className={styles.posterWrap}>
            <LazyImage
              className={styles.poster}
              image={buildUrl(poster)}
              title={quizTitle}
            />
          </div>
        )}
        <section className={styles.resultCard}>
          <p className={styles.title}>{quizTitle}</p>
          <div className={styles.resultInfo}>
            <p className={styles.resultTitle}>{t('quizUi.result')}</p>
            {isScoreAlgorithm ? (
              <div className={styles.resultProgress}>
                <ProgressBar
                  isPositive={sessionData.quiz.resultPositive}
                  percentage={percentage}
                />
                <p className={styles.resultProgressText}>
                  <span className={styles.resultTextResult}>{sessionData.score}</span>
                  {' / '}
                  <span className={styles.resultTextCount}>{totalPoints}</span>
                </p>
              </div>
            ) : (
              <p className={styles.resultCategory}>{finalCategory}</p>
            )}
            <div className={styles.resultTime}>
              <Timer className={styles.resultTimeIcon} />
              <Time seconds={sessionData.timeSpentSeconds} />
            </div>
          </div>

          {!!categoryStatistic?.length && (
            <div className={styles.barsWrap}>
              <ResultBars categoryStatistic={categoryStatistic} />
            </div>
          )}

          {feedbackNotice && <p className={styles.feedbackNotice}>{feedbackNotice}</p>}
          {feedback && <Description text={feedback} />}
        </section>

        {IS_DEMO && <ResultExports card={reportCard} />}
        {!IS_DEMO && reportMode === 'PREMIUM' && (
          <section className={styles.premiumSection}>
            <h2>{t('quizUi.premiumReportTitle')}</h2>
            {hasReportAccess ? (
              <ResultExports card={reportCard} />
            ) : (
              <div className={styles.lockedReport}>
                <p>
                  <LockKeyhole size={16} />
                  {t('quizUi.premiumReportLocked')}
                </p>
                <Button
                  loading={isPayingReport}
                  onClick={() => void handleBuyReport()}
                  after={<Star />}
                >
                  {t('quizUi.buyReport', { price: reportPrice })}
                </Button>
                {paymentMessage && (
                  <p className={styles.paymentMessage}>{paymentMessage}</p>
                )}
              </div>
            )}
          </section>
        )}
        {isCurrentUser ? (
          <div className={styles.actions}>
            <Button
              to={`/quiz/${quizId}`}
              after={<RotateCcw />}
            >
              {t('quizUi.retry')}
            </Button>
            <Button
              after={<Share2 />}
              onClick={() =>
                shareResult({
                  sessionId: id,
                  quizId,
                  quizTitle,
                  score: sessionData.score,
                  totalPoints,
                })
              }
            >
              {t('quizUi.shareResult')}
            </Button>
          </div>
        ) : (
          <Button
            to={`/quiz/${quizId}`}
            after={<CirclePlay />}
          >
            {t('quizUi.takeQuiz')}
          </Button>
        )}
      </div>
    </PageLayout>
  );
}
