import { Injectable, UnauthorizedException } from '@nestjs/common';
import { parse, validate, User } from '@tma.js/init-data-node';

const DEFAULT_INIT_DATA_TTL_SECONDS = 24 * 60 * 60;

@Injectable()
export class AuthService {
  private readonly botToken: string;

  constructor() {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      throw new Error('TELEGRAM_BOT_TOKEN is not set');
    }
    this.botToken = token;
  }

  private getInitDataTtlSeconds(): number {
    const raw = process.env.INIT_DATA_TTL_SECONDS;
    const parsed = raw ? Number(raw) : NaN;
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return DEFAULT_INIT_DATA_TTL_SECONDS;
    }
    return Math.floor(parsed);
  }

  validateInitData(initDataRaw: string): boolean {
    try {
      validate(initDataRaw, this.botToken, {
        expiresIn: this.getInitDataTtlSeconds(),
      });
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired authentication data');
    }
  }

  // Метод парсинга данных пользователя:
  parseInitData(initDataRaw: string): User | null {
    try {
      const data = parse(initDataRaw);
      return data.user || null;
    } catch {
      throw new UnauthorizedException('Invalid authentication data');
    }
  }
}
