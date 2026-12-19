import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Avatar } from '@/shared/components/Avatar';

import { useUserQuery } from '../../services/useUserQuery';
import styles from './user-welcome.module.css';

export const UserWelcome = ({ compact = false }: { compact?: boolean }) => {
  const { t } = useTranslation();
  const { data } = useUserQuery();
  const nick = compact ? t('quizUi.guest') : data?.first_name || data?.username;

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
        <div>
          <p className={styles.userStatisticItem}>
            {t('welcome.completed')}
            <span>{data?.quizzes_completed || 0}</span>
          </p>
          <p className={styles.userStatisticItem}>
            {t('welcome.created')}
            <span>{data?.quizzes_created || 0}</span>
          </p>
        </div>
        <div className={styles.userStatisticBtn}>
          <span>{t('welcome.to_profile')}</span>
          <button
            type='button'
            title={t('welcome.to_profile')}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
    </div>
  );
};
