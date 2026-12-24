import { useTranslation } from 'react-i18next';

import { useUserMutation } from '@/features/user/services/useUserMutation.ts';
import { useUserQuery } from '@/features/user/services/useUserQuery';
import { Avatar } from '@/shared/components/Avatar';
import { DemoLanguage } from '@/shared/components/DemoLanguage';
import { Select } from '@/shared/components/Select';
import { IS_DEMO } from '@/shared/constants';

import styles from './profile-header.module.css';

const LANGUAGES = ['ru', 'en', 'vi'] as const;

export const ProfileHeader = () => {
  const { i18n, t } = useTranslation();
  const { data } = useUserQuery();
  const { mutateAsync, isPending } = useUserMutation();

  const currentLanguage =
    data?.language === 'en' || data?.language === 'vi' ? data.language : 'ru';

  const handleLanguageChange = async (language: string) => {
    if (language === currentLanguage || isPending) return;
    try {
      const result = await mutateAsync({ language });
      await i18n.changeLanguage(result.language);
    } catch {
      // Keep the current language if the update failed.
    }
  };

  const languageOptions = LANGUAGES.map((language) => ({
    value: language,
    label: t(`language.${language}`),
  }));

  return (
    <div className={styles.profileHeader}>
      <div className={styles.profileInfo}>
        <Avatar image={data?.avatar} />
        <div className={styles.profileContent}>
          <p className={styles.nick}>{IS_DEMO ? t('quizUi.guest') : data?.first_name || data?.username}</p>
          <p className={styles.line}>{t('welcome.created')}: {data?.quizzes_created || 0}</p>
          <p className={styles.line}>{t('welcome.completed')}: {data?.quizzes_completed || 0}</p>
        </div>
      </div>
      {IS_DEMO ? (
        <DemoLanguage />
      ) : (
        <Select
          className={styles.languageSelect}
          size='compact'
          variant='pill'
          value={currentLanguage}
          onChange={(value) => void handleLanguageChange(value)}
          options={languageOptions}
          disabled={isPending}
          ariaLabel={t('language.label')}
        />
      )}
    </div>
  );
};
