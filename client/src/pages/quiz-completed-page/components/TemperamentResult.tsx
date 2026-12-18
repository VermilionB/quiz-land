import { RotateCcw, Share2 } from 'lucide-react';

import { PageLayout } from '@/layouts/page-layout';
import type { TemperamentResult as Outcome } from '@/shared/api/demo-temperament-model';
import { Button } from '@/shared/components/Button';
import { shareDemo } from '@/shared/demo-share';
import { buildUrl } from '@/shared/utils/buildUrl';

import { ResultExports } from './ResultExports';

import styles from './TemperamentResult.module.css';

export function TemperamentResult({ outcome, quizId, quizTitle }: { outcome: Outcome; quizId: string; quizTitle: string }) {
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
        <p className={styles.kicker}>Результат Q-теста</p>
        <h1>{outcome.title}</h1>
        {!outcome.mixed && <p className={styles.dim}>Игровой образ: {outcome.leaders[0].classic} темперамент</p>}
        <img className={styles.art} src={buildUrl(outcome.art)} alt='' decoding='async' />
        <h2>Почему такой результат</h2>
        <p>{outcome.why}</p>
        <p className={styles.dim}>Один выбранный ответ = один голос за режим. Выше не значит лучше.</p>
        <dl className={styles.tally} aria-label='Голоса по четырём режимам'>
          {outcome.counts.map(item => (
            <div key={item.id} className={styles.tallyItem} data-leading={outcome.leaders.some(it => it.id === item.id)}>
              <dt>{item.title}</dt>
              <dd><strong>{item.votes}</strong> из {outcome.total}</dd>
            </div>
          ))}
        </dl>
        {outcome.take && <p>{outcome.mixed ? outcome.take : `В этих ситуациях тебе помогает ${outcome.take}.`}</p>}
        {outcome.hint && <p className={styles.dim}>{outcome.hint}</p>}
        <h2>Какие ответы повлияли</h2>
        {evidence(outcome.featured)}
        <details className={styles.details}>
          <summary>Разобрать все восемь ответов</summary>
          {evidence(outcome.evidence)}
        </details>
        <p className={styles.disclaimer}>{outcome.disclaimer}</p>
        <details className={styles.details}>
          <summary>Откуда четыре темперамента?</summary>
          <p className={styles.dim}>Источники об исторической модели и её отличии от научной оценки. Вопросы теста авторские.</p>
          <ul>
            {outcome.sources.map(source => (
              <li key={source.url}><a href={source.url} target='_blank' rel='noreferrer'>{source.title}</a></li>
            ))}
          </ul>
        </details>
        <ResultExports card={{
          quizTitle, resultTitle: outcome.title,
          stat: outcome.leaders.map(leader => leader.title + ' · ' + leader.votes + ' из ' + outcome.total).join('  /  '),
          summary: outcome.mixed ? 'Несколько режимов набрали поровну. Профиль зависит от ситуации.' : 'Этот игровой режим чаще встречался в выбранных ситуациях.',
          note: 'Развлекательный Q-тест. Не психологическая диагностика.',
          accent: 'periwinkle',
        }} />
        <div className={styles.actions}>
          <Button to={`/quiz/${quizId}`} after={<RotateCcw />}>Повторить</Button>
          <Button after={<Share2 />} onClick={() => void shareDemo(outcome.share, quizId)}>Поделиться результатом</Button>
        </div>
      </article>
    </PageLayout>
  );
}
