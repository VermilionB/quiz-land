import i18n from 'i18next';
import Backend from 'i18next-http-backend';
import { initReactI18next } from 'react-i18next';

import { IS_DEMO } from '@/shared/constants';
import { DEMO_LOCALES, getDemoLocale } from './demo-locale';

i18n.on('languageChanged', (language: string) => { document.documentElement.lang = language; });

i18n
  .use(Backend)
  .use(initReactI18next)
  .init({
    fallbackLng: 'ru',
    lng: IS_DEMO ? getDemoLocale() : 'ru',
    ...(IS_DEMO ? { supportedLngs: [...DEMO_LOCALES] } : {}),
    backend: {
      loadPath: `${import.meta.env.BASE_URL}locales/{{lng}}.json`,
    },
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: true,
    },
  });

export default i18n;
