import { shareURL } from '@tma.js/sdk-react';
import { ChevronRight, Share, SquarePen } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { UserWelcome } from '@/features/user';
import { PageLayout } from '@/layouts/page-layout';
import { DemoLanguage } from '@/shared/components/DemoLanguage';
import { Button } from '@/shared/components/Button';
import { SectionHeader } from '@/shared/components/SectionHeader';
import { IS_DEMO, shareDemo } from '@/shared/demo-share';
import { APP_URL } from '@/shared/constants';

import styles from './main-page.module.css';
import { QuizSection } from './ui/QuizSection';

export default function MainPage() {
  const { t } = useTranslation();

  const handleShare = () => {
    const text = t('quizUi.shareApp');
    if (IS_DEMO) { void shareDemo(text); return; }
    shareURL(APP_URL, text);
  };

  return (
    <PageLayout back={false}>
      <div className={IS_DEMO ? `${styles.container} ${styles.demo}` : styles.container}>
        {IS_DEMO && (
          <div className={styles.demoToolbar}>
            <p className={styles.demoStatus} title={t('quizUi.demoHint')}>{t('quizUi.demoBadge')}</p>
            <DemoLanguage />
          </div>
        )}
        <div className={styles.userData}>
          <UserWelcome compact={IS_DEMO} />
        </div>
        <div className={styles.actions}>
          <Button
            to='/create'
            after={<SquarePen />}
          >
            {t('common.create')}
          </Button>
          <Button
            onClick={handleShare}
            after={<Share />}
          >
            {t('common.share')}
          </Button>
        </div>

        <SectionHeader
          title={t('main_page.popular')}
          actions={
            <Button
              style='white'
              size='sm'
              to={`/quizzes`}
              after={<ChevronRight />}
            >
              {t('main_page.more')}
            </Button>
          }
        />
        <QuizSection />
      </div>
    </PageLayout>
  );
}
