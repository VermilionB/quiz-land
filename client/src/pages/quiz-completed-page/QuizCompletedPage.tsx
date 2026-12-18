import { CirclePlay, RotateCcw, Share2, Timer } from 'lucide-react';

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
  const { data: userData } = useUserQuery();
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

  return (
    <PageLayout>
      <div className={styles.container}>
        <p className={styles.title}>{quizTitle}</p>
        <div className={styles.resultHeader}>
          {poster && (
            <LazyImage
              className={styles.poster}
              image={buildUrl(poster)}
              title={quizTitle}
            />
          )}
          <div className={styles.resultInfo}>
            <p className={styles.resultTitle}>Результат</p>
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
        </div>

        {!!categoryStatistic?.length && <ResultBars categoryStatistic={categoryStatistic} />}

        {feedbackNotice && <p className={styles.feedbackNotice}>{feedbackNotice}</p>}
        {feedback && <Description text={feedback} />}

        {IS_DEMO && (
          <ResultExports card={{
            quizTitle,
            resultTitle: scoringAlgorithm === 'STRICT_MATCH' ? 'Результат викторины' :
              scoringAlgorithm === 'WEIGHTED_SCALE' ? 'Результат Q-теста' : (finalCategory || 'Результат теста'),
            stat: isScoreAlgorithm ? (score || 0) + ' из ' + totalPoints + ' баллов' : '',
            summary: scoringAlgorithm === 'STRICT_MATCH' ? 'Тест пройден. Сравни результаты с друзьями!' :
              'Игровая шкала отражает ответы в этом тесте.',
            note: 'Результат из демоверсии Quizland.',
            accent: scoringAlgorithm === 'STRICT_MATCH' ? 'mint' : 'rose',
          }} />
        )}
        {isCurrentUser ? (
          <div className={styles.actions}>
            <Button
              to={`/quiz/${quizId}`}
              after={<RotateCcw />}
            >
              Повторить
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
              Поделиться результатом
            </Button>
          </div>
        ) : (
          <Button
            to={`/quiz/${quizId}`}
            after={<CirclePlay />}
          >
            Пройти тест
          </Button>
        )}
      </div>
    </PageLayout>
  );
}
