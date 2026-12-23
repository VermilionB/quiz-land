import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { QuizCard } from '@/features/quiz/components/QuizCard';
import { QuizCardAuthor } from '@/features/quiz/components/QuizCard/quiz-card-author';
import { QuizList } from '@/features/quiz/components/QuizList';
import { PageLayout } from '@/layouts/page-layout';
import { Button } from '@/shared/components/Button';
import { IS_DEMO } from '@/shared/constants';
import { TabBar } from '@/shared/components/TabBar';
import { useAppStore } from '@/shared/stores/appStore';
import {
  activeQuizFilters,
  EMPTY_PROD_QUIZ_FILTERS,
  EMPTY_QUIZ_FILTERS,
  type QuizFilters,
  type TProdQuizFilters,
} from '@/shared/types/quiz-filter';
import type { TQuiz, TQuizListType } from '@/shared/types/quiz';
import { buildUrl } from '@/shared/utils/buildUrl';

import { QuizzesPageFilter } from './components/QuizzesPageFilter';
import { QuizzesPageHeader } from './components/QuizzesPageHeader';
import styles from './QuizzesPage.module.css';

const tabOptions = [
  { label: 'quizzes_page.tab.public', value: 'public' },
  { label: 'quizzes_page.tab.my', value: 'my' },
  { label: 'quizzes_page.tab.shared', value: 'shared' },
];

function accessBadge(t: (key: string, options?: Record<string, unknown>) => string, quiz: TQuiz) {
  const accessMode = quiz.accessMode ?? 'FREE';
  const reportMode = quiz.reportMode ?? 'FREE';
  if (accessMode === 'PAID') {
    return t('quizUi.paidAccess', { price: quiz.priceXtr ?? 0 });
  }
  if (reportMode === 'PREMIUM') {
    return t('quizUi.premiumReport');
  }
  return t('quizUi.free');
}

export default function QuizzesPage() {
  const { t } = useTranslation();
  const [demoFilters, setDemoFilters] = useState<QuizFilters>(EMPTY_QUIZ_FILTERS);
  const prodFilters = useAppStore((store) => store.prodQuizFilters);
  const setProdFilters = useAppStore((store) => store.setProdQuizFilters);
  const quizActiveTab = useAppStore((store) => store.quizActiveTab);
  const setQuizActiveTab = useAppStore((store) => store.setQuizActiveTab);

  const filters: QuizFilters | TProdQuizFilters = IS_DEMO ? demoFilters : prodFilters;
  const setFilters = IS_DEMO ? setDemoFilters : setProdFilters;

  return (
    <PageLayout>
      <QuizzesPageHeader
        title={t('quizzes_page.title')}
        actions={
          <QuizzesPageFilter
            type={quizActiveTab}
            active={filters}
            onApply={setFilters}
          />
        }
      />
      <div className={styles.container}>
        <div className={styles.tabBar}>
          <TabBar
            value={quizActiveTab}
            options={tabOptions}
            onChange={(v) => setQuizActiveTab(v as TQuizListType)}
          />
        </div>
        <QuizList
          listKey={JSON.stringify([quizActiveTab, filters])}
          params={{ type: quizActiveTab, filters }}
          emptyAction={
            IS_DEMO && activeQuizFilters(demoFilters) > 0 ? (
              <Button
                size='sm'
                style='white'
                onClick={() => setDemoFilters(EMPTY_QUIZ_FILTERS)}
              >
                {t('filter.demo.resetAll')}
              </Button>
            ) : !IS_DEMO && (filters as TProdQuizFilters).categories.length +
                (filters as TProdQuizFilters).difficulty.length +
                (filters as TProdQuizFilters).duration.length +
                (filters as TProdQuizFilters).access.length +
                (filters as TProdQuizFilters).format.length +
                (filters as TProdQuizFilters).languages.length +
                (filters as TProdQuizFilters).status.length > 0 ? (
              <Button
                size='sm'
                style='white'
                onClick={() => setProdFilters(EMPTY_PROD_QUIZ_FILTERS)}
              >
                {t('filter.resetAll')}
              </Button>
            ) : undefined
          }
          renderItem={({ data }) => (
            <QuizCard
              key={data.id}
              image={buildUrl(data.poster)}
              title={data.title}
              link={`quiz/${data.id}`}
              badge={accessBadge(t, data)}
              actions={
                data?.author && (
                  <QuizCardAuthor
                    avatar={data.author.avatar}
                    username={data.author.username}
                  />
                )
              }
            />
          )}
        />
      </div>
    </PageLayout>
  );
}
