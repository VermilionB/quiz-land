import { ForbiddenException } from '@nestjs/common';

export function getAdminTelegramIds(): Set<string> {
  return new Set(
    (process.env.ADMIN_TELEGRAM_IDS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function isAdminTelegramId(telegramId: number | string): boolean {
  return getAdminTelegramIds().has(String(telegramId));
}

export function assertAdminTelegramId(telegramId: number | string): void {
  if (!isAdminTelegramId(telegramId)) {
    throw new ForbiddenException('Недостаточно прав для административного действия');
  }
}
