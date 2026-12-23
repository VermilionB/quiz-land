import { TELEGRAM_BOT_USERNAME } from '@/shared/constants';

export function getTelegramMiniAppUrl(startapp?: string): string {
  const base = `https://t.me/${TELEGRAM_BOT_USERNAME}/app`;
  return startapp ? `${base}?startapp=${encodeURIComponent(startapp)}` : base;
}
