import { useTranslation } from 'react-i18next';
import { RotateCcw, Share2 } from 'lucide-react';

import { PageLayout } from '@/layouts/page-layout';
import type { TemperamentResult as Outcome } from '@/shared/api/demo-temperament-model';
import { Button } from '@/shared/components/Button';
import { shareDemo } from '@/shared/demo-share';
import { buildUrl } from '@/shared/utils/buildUrl';

import { ResultExports } from './ResultExports';

import styles from './TemperamentResult.module.css';

export function TemperamentResult({ outcome, quizId, quizTitle }: { outcome: Outcome; quizId: string; quizTitle: string }) {
  const { t } = useTranslation();
  const byCategory = new Map(outcome.counts.map(item => [item.id, item.title]));
  const evidence = (items: Outcome['evidence']) => (
    <ul className={styles.evidence}>
      {items.map(item => (
        <li key={item.id}>
          <strong>{item.scene} → {byCategory.get(item.category)}</strong>
          <p>{item.choice}</p>
          <p className={styles.dim}>{item.reason}</p>
        </li>
      ))}
    </ul>
  );

  return (
    <PageLayout>
      <article className={styles.root} data-testid='temperament-result'>
        <p className={styles.kicker}>{t('quizUi.qResult')}</p>
        <h1>{outcome.title}</h1>
        {!outcome.mixed && <p className={styles.dim}>{t('quizUi.classic', { classic: outcome.leaders[0].classic })}</p>}
        <img className={styles.art} src={buildUrl(outcome.art)} alt='' decoding='async' />
        <h2>{t('quizUi.temperWhy')}</h2>
        <p>{outcome.why}</p>
        <p className={styles.dim}>{t('quizUi.temperVotes')}</p>
        <dl className={styles.tally} aria-label={t('quizUi.temperTally')}>
          {outcome.counts.map(item => (
            <div key={item.id} className={styles.tallyItem} data-leading={outcome.leaders.some(it => it.id === item.id)}>
              <dt>{item.title}</dt>
              <dd><strong>{t('quizUi.outOf', { count: item.votes, total: outcome.total })}</strong></dd>
            </div>
          ))}
        </dl>
        {outcome.take && <p>{outcome.mixed ? outcome.take : t('quizUi.temperStrength', { strength: outcome.take })}</p>}
        {outcome.hint && <p className={styles.dim}>{outcome.hint}</p>}
        <h2>{t('quizUi.temperAnswers')}</h2>
        {evidence(outcome.featured)}
        <details className={styles.details}>
          <summary>{t('quizUi.temperBreakdown')}</summary>
          {evidence(outcome.evidence)}
        </details>
        <p className={styles.disclaimer}>{outcome.disclaimer}</p>
        <details className={styles.details}>
          <summary>{t('quizUi.temperSource')}</summary>
          <p className={styles.dim}>{t('quizUi.temperSourceDesc')}</p>
          <ul>
            {outcome.sources.map(source => (
              <li key={source.url}><a href={source.url} target='_blank' rel='noreferrer'>{source.title}</a></li>
            ))}
          </ul>
        </details>
        <ResultExports card={{
          quizTitle, resultTitle: outcome.title,
          stat: outcome.leaders.map(leader => leader.title + ' · ' + t('quizUi.outOf', { count: leader.votes, total: outcome.total })).join('  /  '),
          summary: outcome.mixed ? t('quizUi.temperMixed') : t('quizUi.temperSingle'),
          note: t('quizUi.temperNotice'),
          accent: 'periwinkle',
        }} />
        <div className={styles.actions}>
          <Button to={`/quiz/${quizId}`} after={<RotateCcw />}>{t('quizUi.retry')}</Button>
          <Button after={<Share2 />} onClick={() => void shareDemo(outcome.share, quizId)}>{t('quizUi.shareResult')}</Button>
        </div>
      </article>
    </PageLayout>
  );
}
