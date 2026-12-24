import { CircleCheckBig } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { getQuizAccessBadges, QuizCard } from '@/features/quiz/components/QuizCard';
import { QuizList } from '@/features/quiz/components/QuizList';
import { Button } from '@/shared/components/Button';
import { buildUrl } from '@/shared/utils/buildUrl';

import styles from './QuizSection.module.css';

export const QuizSection = () => {
  const { t } = useTranslation();
  return (
    <div className={styles.quizSection}>
      <div className={styles.quizList}>
        <QuizList
          listKey='main-page'
          params={{ type: 'popular' }}
          renderItem={({ data }) => (
            <QuizCard
              key={data.id}
              image={buildUrl(data.poster)}
              title={data.title}
              link={`quiz/${data.id}`}
              badges={getQuizAccessBadges(data)}
            />
          )}
        />
      </div>
      <div className={styles.quizAll}>
        <Button
          to='/quizzes'
          after={<CircleCheckBig />}
        >
          {t('common.all_quizzes')}
        </Button>
      </div>
    </div>
  );
};
