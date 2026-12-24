import { BrainCircuit, ChevronRight, SquarePen } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

import { useTranslation } from 'react-i18next';
import { getBetaReports } from '@/features/beta/api';
import { getQuizAccessBadges, QuizCard } from '@/features/quiz/components/QuizCard';
import { QuizList } from '@/features/quiz/components/QuizList';
import { PageLayout } from '@/layouts/page-layout';
import { Button } from '@/shared/components/Button';
import { SectionHeader } from '@/shared/components/SectionHeader';
import { TabBar } from '@/shared/components/TabBar';
import { IS_DEMO } from '@/shared/constants';
import { useAppStore } from '@/shared/stores/appStore.ts';
import type { TQuizListType } from '@/shared/types/quiz';
import { buildUrl } from '@/shared/utils/buildUrl';
import { navigateTo } from '@/shared/utils/navigateTo';

import styles from './profile-page.module.css';
import { CardActions } from './ui/card-actions';
import { ProfileHeader } from './ui/profile-header';

const options = [
  { label: 'quizUi.profileCompleted', value: 'completed' },
  { label: 'quizUi.profileProgress', value: 'progress' },
  { label: 'quizUi.profileMy', value: 'my' },
];

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const locale =
    i18n.resolvedLanguage === 'en' || i18n.resolvedLanguage === 'vi'
      ? i18n.resolvedLanguage
      : 'ru';

  const profileActiveTab = useAppStore((store) => store.profileActiveTab);
  const setProfileActiveTab = useAppStore((store) => store.setProfileActiveTab);
  const betaReportsQuery = useQuery({
    queryKey: ['betaReports', locale],
    queryFn: () => getBetaReports(locale),
    enabled: !IS_DEMO && profileActiveTab === 'completed',
  });
  const betaReports = betaReportsQuery.data || [];

  return (
    <PageLayout>
      <div className={styles.container}>
        <ProfileHeader />
        <SectionHeader
          title={t('quizUi.profileTitle')}
          actions={
            <Button
              size='sm'
              to='/create'
              after={<SquarePen />}
            >
              {t('quizUi.createNew')}
            </Button>
          }
        />
        <TabBar
          className={styles.bar}
          value={profileActiveTab}
          options={options}
          onChange={(v) => setProfileActiveTab(v as TQuizListType)}
        />
        {!IS_DEMO && profileActiveTab === 'completed' && betaReports.length > 0 && (
          <div className={styles.betaReports}>
            {betaReports.map((report) => (
              <button
                key={report.id}
                type='button'
                className={styles.betaReportCard}
                onClick={() => navigateTo(`/beta/result/${report.id}`)}
              >
                <span className={styles.betaIcon}>
                  <BrainCircuit size={22} />
                </span>
                <span className={styles.betaInfo}>
                  <span className={styles.betaTitle}>{report.title}</span>
                  <span className={styles.betaMeta}>
                    {report.score} / {report.maxScore} · {report.percentage}% ·{' '}
                    {new Date(report.completedAt).toLocaleDateString(locale)}
                  </span>
                </span>
                <span className={styles.betaArrow}>
                  <ChevronRight size={20} />
                </span>
              </button>
            ))}
          </div>
        )}
        <QuizList
          listKey='profile-page'
          params={{ type: profileActiveTab }}
          renderItem={({ data }) => (
            <QuizCard
              key={data.id}
              image={buildUrl(data.poster)}
              title={data.title}
              link={
                profileActiveTab === 'completed'
                  ? `completed/${data?.sessions?.[0]?.id}`
                  : `quiz/${data.id}`
              }
              badges={getQuizAccessBadges(data)}
              actions={profileActiveTab === 'my' && <CardActions item={data} />}
            />
          )}
        />
      </div>
    </PageLayout>
  );
}
