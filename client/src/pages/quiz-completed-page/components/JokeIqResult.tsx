import { useTranslation } from 'react-i18next';
import { RotateCcw, Share2 } from 'lucide-react';

import { PageLayout } from '@/layouts/page-layout';
import type { JokeIqOutcome } from '@/shared/api/demo-joke-iq-model';
import { Button } from '@/shared/components/Button';
import { shareDemo } from '@/shared/demo-share';
import { buildUrl } from '@/shared/utils/buildUrl';

import { ResultExports } from './ResultExports';

import styles from './TemperamentResult.module.css';

export function JokeIqResult({ outcome, quizId, quizTitle }: { outcome: JokeIqOutcome; quizId: string; quizTitle: string }) {
  const { t } = useTranslation();
  return (
    <PageLayout>
      <article className={styles.root} data-testid='joke-iq-result'>
        <p className={styles.kicker}>{quizTitle}</p>
        <h1>{outcome.title}</h1>
        <p data-testid='joke-iq-score'><strong>{t('quizUi.absurdScore', { points: outcome.points })}</strong></p>
        <p className={styles.disclaimer}>{outcome.disclaimer}</p>
        <img className={styles.art} src={buildUrl(outcome.art)} alt='' decoding='async' />
        <p>{outcome.description}</p>
        <h2>{t('quizUi.scoreWhy')}</h2>
        <p>{t('quizUi.iqFormula', outcome)}</p>
        <details className={styles.details}>
          <summary>{t('quizUi.iqBreakdown')}</summary>
          <ol className={styles.evidence}>
            {outcome.breakdown.map(item => (
              <li key={item.id}>
                <strong>{item.scene}</strong>
                <p>{t('quizUi.yourAnswer', { answer: item.choice })} {item.wasCorrect ? '✓' : ''}</p>
                {!item.wasCorrect && <p>{t('quizUi.correctAnswer', { answer: item.correctAnswer })}</p>}
                <p className={styles.dim}>{item.rationale}</p>
              </li>
            ))}
          </ol>
        </details>
        <ResultExports card={{
          quizTitle, resultTitle: outcome.title,
          stat: t('quizUi.playPoints', outcome),
          summary: t('quizUi.correctOf', outcome),
          note: t('quizUi.iqNotice'),
          accent: 'gold',
        }} />
        <div className={styles.actions}>
          <Button to={`/quiz/${quizId}`} after={<RotateCcw />}>{t('quizUi.retry')}</Button>
          <Button after={<Share2 />} onClick={() => void shareDemo(outcome.share, quizId)}>{t('quizUi.shareResult')}</Button>
        </div>
      </article>
    </PageLayout>
  );
}
