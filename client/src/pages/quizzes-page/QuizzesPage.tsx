import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { QuizCard } from '@/features/quiz/components/QuizCard';
import { QuizCardAuthor } from '@/features/quiz/components/QuizCard/quiz-card-author';
import { QuizList } from '@/features/quiz/components/QuizList';
import { PageLayout } from '@/layouts/page-layout';
import { DemoLanguage } from '@/shared/components/DemoLanguage';
import { Button } from '@/shared/components/Button';
import { IS_DEMO } from '@/shared/constants';
import { activeQuizFilters, EMPTY_QUIZ_FILTERS, type QuizFilters } from '@/shared/types/quiz-filter';
import { TabBar } from '@/shared/components/TabBar';
import { useAppStore } from '@/shared/stores/appStore';
import { buildUrl } from '@/shared/utils/buildUrl';

import { QuizzesPageFilter } from './components/QuizzesPageFilter';
import { QuizzesPageHeader } from './components/QuizzesPageHeader';
import styles from './QuizzesPage.module.css';
import type { TQuizListType } from '@/shared/types/quiz';

const tabOptions = [
  { label: 'quizzes_page.tab.public', value: 'public' },
  { label: 'quizzes_page.tab.my', value: 'my' },
  { label: 'quizzes_page.tab.shared', value: 'shared' },
];

export default function QuizzesPage() {
  const { t } = useTranslation();
  const [filters, setFilters] = useState<QuizFilters>(EMPTY_QUIZ_FILTERS);
  const quizActiveTab = useAppStore((store) => store.quizActiveTab);
  const setQuizActiveTab = useAppStore((store) => store.setQuizActiveTab);

  return (
    <PageLayout>
      <QuizzesPageHeader
        title={t('quizzes_page.title')}
        actions={<QuizzesPageFilter type={quizActiveTab} active={filters} onApply={setFilters} />}
      />
      <div className={styles.container}>
        {IS_DEMO && <div style={{ display: 'flex', justifyContent: 'flex-end', paddingBlock: 4 }}><DemoLanguage /></div>}
        <div className={styles.tabBar}>
          <TabBar
            value={quizActiveTab}
            options={tabOptions}
            onChange={(v) => setQuizActiveTab(v as TQuizListType)}
          />
        </div>
        <QuizList
          listKey={IS_DEMO ? JSON.stringify([quizActiveTab, filters]) : quizActiveTab}
          params={{ type: quizActiveTab, ...(IS_DEMO ? { filters } : {}) }}
          emptyAction={IS_DEMO && activeQuizFilters(filters) > 0 ? (
            <Button size='sm' style='white' onClick={() => setFilters(EMPTY_QUIZ_FILTERS)}>{t('filter.demo.resetAll')}</Button>
          ) : undefined}
          renderItem={({ data }) => (
            <QuizCard
              key={data.id}
              image={buildUrl(data.poster)}
              title={data.title}
              link={`quiz/${data.id}`}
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
