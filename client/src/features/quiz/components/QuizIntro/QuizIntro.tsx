import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { shareURL } from '@tma.js/sdk-react';
import { LockKeyhole, Play, RotateCcw, Share, Star } from 'lucide-react';
import { useState } from 'react';

import { getPaymentsStatus } from '@/features/payments/api';
import { payWithStars } from '@/features/payments/payWithStars';
import { Button } from '@/shared/components/Button';
import { Description } from '@/shared/components/Description';
import { LazyImage } from '@/shared/components/LazyImage';
import { APP_URL } from '@/shared/constants';
import { IS_DEMO, shareDemo } from '@/shared/demo-share';
import type { TQuiz } from '@/shared/types/quiz';
import { buildUrl } from '@/shared/utils/buildUrl';

import styles from './QuizIntro.module.css';
import { QuizIntroSkeleton } from './QuizIntroSkeleton';

const handleShare = (id: string, caption: string) => {
  if (IS_DEMO) {
    void shareDemo(caption, id);
    return;
  }
  shareURL(`${APP_URL}?startapp=${id}splitstart`, caption);
};

interface IProps {
  quizData?: TQuiz;
  isLoading: boolean;
  onStartSession: (restart?: boolean) => void;
}

export const QuizIntro = ({ quizData, onStartSession, isLoading }: IProps) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [isLoadingRestart, setIsLoadingRestart] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');
  const poster = quizData?.poster ? buildUrl(quizData.poster) : undefined;

  const accessMode = quizData?.accessMode ?? 'FREE';
  const reportMode = quizData?.reportMode ?? 'FREE';
  const price =
    quizData?.priceXtr ??
    199;

  const paymentsQuery = useQuery({
    queryKey: ['paymentsStatus', 'quiz', quizData?.id],
    queryFn: () => getPaymentsStatus({ quizId: quizData!.id }),
    enabled: Boolean(quizData?.id) && !IS_DEMO && accessMode === 'PAID',
  });

  const hasAccess =
    accessMode !== 'PAID' ||
    quizData?.hasAccess !== false ||
    Boolean(paymentsQuery.data?.hasQuizAccess);

  const handleStart = (restart: boolean) => {
    setIsLoadingRestart(restart);
    onStartSession(restart);
  };

  const handleBuyAccess = async () => {
    if (!quizData || isPaying) return;
    setIsPaying(true);
    setPaymentMessage('');
    try {
      const status = await payWithStars({
        product: 'quiz_access',
        quizId: quizData.id,
      });
      if (status === 'paid') {
        setPaymentMessage(t('quizUi.paymentSuccess'));
        await queryClient.invalidateQueries({ queryKey: ['getQuiz', quizData.id] });
        await queryClient.invalidateQueries({
          queryKey: ['paymentsStatus', 'quiz', quizData.id],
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
      setIsPaying(false);
    }
  };

  return (
    <div className={styles.container}>
      <LazyImage
        image={poster}
        title={quizData?.title}
      />
      {quizData ? (
        <>
          <p className={styles.title}>{quizData?.title}</p>

          {(accessMode === 'PAID' || reportMode === 'PREMIUM') && !IS_DEMO && (
            <div className={styles.conditions}>
              <p className={styles.conditionsTitle}>
                {t('quizUi.conditionsTitle')}
              </p>
              {accessMode === 'PAID' && (
                <p className={styles.conditionLine}>
                  <Star size={15} />
                  {t('quizUi.paidAccess', { price })}
                </p>
              )}
              {reportMode === 'PREMIUM' && (
                <p className={styles.conditionLine}>
                  {t('quizUi.fullReportPrice', { price })}
                </p>
              )}
            </div>
          )}

          {quizData?.hasActiveSession && hasAccess && (
            <Button
              disabled={isLoading}
              loading={isLoading && !isLoadingRestart}
              className={styles.resumeButton}
              onClick={() => handleStart(false)}
              after={<Play />}
            >
              {t('quizUi.continue')}
            </Button>
          )}

          <div className={styles.actions}>
            {hasAccess ? (
              quizData?.hasActiveSession ? (
                <Button
                  disabled={isLoading}
                  loading={isLoading && isLoadingRestart}
                  onClick={() => handleStart(true)}
                  after={<RotateCcw />}
                >
                  {t('quizUi.restart')}
                </Button>
              ) : (
                <Button
                  disabled={isLoading}
                  loading={isLoading && !isLoadingRestart}
                  onClick={() => handleStart(false)}
                  after={<Play />}
                >
                  {t('quizUi.start')}
                </Button>
              )
            ) : (
              <Button
                loading={isPaying}
                onClick={() => void handleBuyAccess()}
                after={<LockKeyhole />}
              >
                {t('quizUi.buyAccess', { price })}
              </Button>
            )}

            <Button
              disabled={isLoading}
              onClick={() =>
                handleShare(
                  quizData.id,
                  t('quizUi.shareQuiz', { title: quizData.title }),
                )
              }
              after={<Share />}
            >
              {t('quizUi.share')}
            </Button>
          </div>

          {paymentMessage && (
            <p className={styles.paymentMessage}>{paymentMessage}</p>
          )}

          {quizData?.description && (
            <Description text={quizData?.description} />
          )}
        </>
      ) : (
        <QuizIntroSkeleton />
      )}
    </div>
  );
};
