import { RotateCcw, Share2 } from 'lucide-react';

import { PageLayout } from '@/layouts/page-layout';
import type { JokeIqOutcome } from '@/shared/api/demo-joke-iq-model';
import { Button } from '@/shared/components/Button';
import { shareDemo } from '@/shared/demo-share';
import { buildUrl } from '@/shared/utils/buildUrl';

import { ResultExports } from './ResultExports';

import styles from './TemperamentResult.module.css';

export function JokeIqResult({ outcome, quizId, quizTitle }: { outcome: JokeIqOutcome; quizId: string; quizTitle: string }) {
  return (
    <PageLayout>
      <article className={styles.root} data-testid='joke-iq-result'>
        <p className={styles.kicker}>Лаборатория нелепой логики</p>
        <h1>{outcome.title}</h1>
        <p data-testid='joke-iq-score'><strong>Абсурдометр: {outcome.points} игровых баллов</strong></p>
        <p className={styles.disclaimer}>{outcome.disclaimer}</p>
        <img className={styles.art} src={buildUrl(outcome.art)} alt='' decoding='async' />
        <p>{outcome.description}</p>
        <h2>Откуда взялись баллы</h2>
        <p>Верных ответов: {outcome.correct} из {outcome.total}. 60 стартовых + {outcome.correct} × 15 = {outcome.points}.</p>
        <details className={styles.details}>
          <summary>Разобрать все восемь задач</summary>
          <ol className={styles.evidence}>
            {outcome.breakdown.map(item => (
              <li key={item.id}>
                <strong>{item.scene}</strong>
                <p>Твой ответ: {item.choice} {item.wasCorrect ? '✓' : ''}</p>
                {!item.wasCorrect && <p>Верный ответ: {item.correctAnswer}</p>}
                <p className={styles.dim}>{item.rationale}</p>
              </li>
            ))}
          </ol>
        </details>
        <ResultExports card={{
          quizTitle, resultTitle: outcome.title,
          stat: outcome.points + ' игровых баллов',
          summary: 'Верных ответов: ' + outcome.correct + ' из ' + outcome.total + '.',
          note: 'Шуточная викторина. Не измеряет IQ.',
          accent: 'gold',
        }} />
        <div className={styles.actions}>
          <Button to={`/quiz/${quizId}`} after={<RotateCcw />}>Повторить</Button>
          <Button after={<Share2 />} onClick={() => void shareDemo(outcome.share, quizId)}>Поделиться результатом</Button>
        </div>
      </article>
    </PageLayout>
  );
}
