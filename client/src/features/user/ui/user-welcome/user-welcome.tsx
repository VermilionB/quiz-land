import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Avatar } from '@/shared/components/Avatar';
import { navigateTo } from '@/shared/utils/navigateTo';

import { useUserQuery } from '../../services/useUserQuery';
import styles from './user-welcome.module.css';
import { WeeklyActivityChart } from './weekly-activity-chart';

export const UserWelcome = ({ compact = false }: { compact?: boolean }) => {
  const { t, i18n } = useTranslation();
  const { data } = useUserQuery();
  const nick = compact ? t('quizUi.guest') : data?.first_name || data?.username;
  const locale =
    i18n.resolvedLanguage === 'en' || i18n.resolvedLanguage === 'vi'
      ? i18n.resolvedLanguage
      : i18n.language === 'en' || i18n.language === 'vi'
        ? i18n.language
        : 'ru';

  return (
    <div className={compact ? `${styles.userWelcome} ${styles.compact}` : styles.userWelcome}>
      <div className={styles.userInfo}>
        <Avatar image={data?.avatar} />
        <p className={styles.welcome}>
          {t('welcome.hello')} {nick && <span>{nick}!</span>}
        </p>
        <p className={styles.welcomeDesc}>{t('welcome.description')}</p>
      </div>
      <div className={styles.userStatistic}>
        <WeeklyActivityChart
          activity={data?.weekly_activity}
          locale={locale}
        />
        <button
          type='button'
          className={styles.userStatisticBtn}
          onClick={() => navigateTo('/profile')}
          aria-label={t('welcome.to_profile')}
        >
          <span>{t('welcome.to_profile')}</span>
          <span className={styles.userStatisticArrow} aria-hidden>
            <ChevronRight />
          </span>
        </button>
      </div>
    </div>
  );
};
