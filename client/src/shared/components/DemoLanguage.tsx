import { useState } from 'react';
import { useRevalidator } from 'react-router';
import { useTranslation } from 'react-i18next';

import { getDemoLocale, isDemoLocale, setDemoLocale } from '@/shared/config/demo-locale';
import { queryClient } from '@/shared/lib';
import { Select } from '@/shared/components/Select';

import styles from './DemoLanguage.module.css';

const LANGUAGES = ['ru', 'en', 'vi'] as const;

export function DemoLanguage() {
  const { i18n, t } = useTranslation();
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const change = async (value: string) => {
    if (!isDemoLocale(value) || value === getDemoLocale() || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await i18n.loadLanguages(value);
      if (!i18n.hasResourceBundle(value, 'translation')) throw new Error('Locale file unavailable');
      setDemoLocale(value);
      const profile = queryClient.getQueryData<Record<string, unknown>>(['getUserData']);
      if (profile) queryClient.setQueryData(['getUserData'], { ...profile, language: value });
      await i18n.changeLanguage(value);
      await Promise.all([
        queryClient.invalidateQueries({ predicate: query => query.queryKey[0] !== 'getUserData' }),
        revalidate(),
      ]);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const options = LANGUAGES.map((language) => ({
    value: language,
    label: t(`language.${language}`),
  }));

  return (
    <div className={styles.picker}>
      <Select
        size='compact'
        variant='pill'
        value={getDemoLocale()}
        onChange={(value) => void change(value)}
        options={options}
        disabled={busy}
        ariaLabel={t('language.label')}
      />
      {failed && <span role='status'>{t('language.failed')}</span>}
    </div>
  );
}
