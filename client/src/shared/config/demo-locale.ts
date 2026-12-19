export const DEMO_LOCALES = ['ru', 'en', 'vi'] as const;
export type DemoLocale = typeof DEMO_LOCALES[number];
const key = 'quizland.demo.locale';

export function isDemoLocale(value: unknown): value is DemoLocale {
  return DEMO_LOCALES.some(locale => locale === value);
}

let activeLocale: DemoLocale = 'ru';
let hasPreference = false;
try {
  const saved = localStorage.getItem(key);
  if (isDemoLocale(saved)) { activeLocale = saved; hasPreference = true; }
} catch { /* WebViews may restrict storage. */ }

export const getDemoLocale = () => activeLocale;
export function setInitialDemoLocale(telegramLanguage: unknown) {
  if (hasPreference || typeof telegramLanguage !== 'string') return;
  const base = telegramLanguage.toLowerCase().split(/[-_]/)[0];
  if (isDemoLocale(base)) activeLocale = base;
}
export const setDemoLocale = (locale: DemoLocale) => {
  activeLocale = locale;
  hasPreference = true;
  try { localStorage.setItem(key, locale); } catch { /* Keep the choice in memory. */ }
};
