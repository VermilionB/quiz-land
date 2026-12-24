import clsx from 'clsx';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { IUserWeeklyActivityItem } from '../../types';
import styles from './weekly-activity-chart.module.css';

const DAY_MS = 24 * 60 * 60 * 1000;

const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

export function normalizeWeeklyActivity(
  activity?: IUserWeeklyActivityItem[],
): IUserWeeklyActivityItem[] {
  if (
    Array.isArray(activity) &&
    activity.length === 7 &&
    activity.every(
      (item) =>
        item &&
        typeof item.date === 'string' &&
        Number.isFinite(Number(item.count)),
    )
  ) {
    return activity.map((item) => ({
      date: item.date,
      count: Math.max(0, Number(item.count)),
    }));
  }

  const counts = new Map(
    (activity || []).map((item) => [item.date, Math.max(0, Number(item.count) || 0)]),
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getTime() - (6 - index) * DAY_MS);
    const key = localDateKey(date);
    return { date: key, count: counts.get(key) ?? 0 };
  });
}

function formatWeekday(date: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      timeZone: 'UTC',
    }).format(new Date(`${date}T12:00:00Z`));
  } catch {
    return date.slice(8);
  }
}

interface IProps {
  activity?: IUserWeeklyActivityItem[];
  locale: string;
}

export const WeeklyActivityChart = ({ activity, locale }: IProps) => {
  const { t } = useTranslation();
  const items = useMemo(() => normalizeWeeklyActivity(activity), [activity]);
  const maxCount = Math.max(1, ...items.map((item) => item.count));
  const todayKey = localDateKey(new Date());

  return (
    <div className={styles.weeklyActivity}>
      <p className={styles.title}>{t('welcome.weekly_activity')}</p>
      <div
        className={styles.chart}
        role='img'
        aria-label={t('welcome.weekly_activity_aria')}
      >
        {items.map((item) => {
          const weekday = formatWeekday(item.date, locale);
          const label = t('welcome.activity_day', {
            day: weekday,
            count: item.count,
          });
          const barHeight =
            item.count > 0
              ? Math.max(14, Math.round((item.count / maxCount) * 100))
              : 0;
          return (
            <div
              key={item.date}
              className={clsx(
                styles.day,
                item.date === todayKey && styles.today,
              )}
              aria-label={label}
              title={label}
            >
              <span className={styles.count}>{item.count}</span>
              <span className={styles.track}>
                <span
                  className={clsx(
                    styles.bar,
                    item.count === 0 && styles.barZero,
                  )}
                  style={item.count > 0 ? { height: `${barHeight}%` } : undefined}
                />
              </span>
              <span className={styles.weekday}>{weekday}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
