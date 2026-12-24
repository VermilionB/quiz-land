import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { navigateTo } from '@/shared/utils/navigateTo';

import type { TQuizAccessBadge } from './quiz-access-badges';
import styles from './quiz-card.module.css';
import { QuizCardImage } from './quiz-card-image.tsx';

interface IProps {
  image: string;
  title: string;
  link: string;
  view?: 'row' | 'column';
  actions?: ReactNode;
  badges?: TQuizAccessBadge[];
}

export const QuizCard = ({
  link,
  title,
  view = 'column',
  image,
  actions,
  badges = [],
}: IProps) => {
  const { t } = useTranslation();

  return (
    <div className={clsx(styles.container, styles.card, styles[view])}>
      <div className={styles.content}>
        <div className={styles.imageWrap}>
          <QuizCardImage
            title={title}
            image={image}
          />
          {badges.length > 0 && (
            <span className={styles.badges}>
              {badges.map((badge) => {
                const label =
                  badge === 'paid'
                    ? t('quizUi.badgePaid')
                    : t('quizUi.badgePremium');
                return (
                  <span
                    key={badge}
                    className={clsx(
                      styles.badge,
                      badge === 'paid' ? styles.badgePaid : styles.badgePremium,
                    )}
                    aria-label={label}
                    title={label}
                  >
                    {badge === 'paid' ? '$' : '👑'}
                  </span>
                );
              })}
            </span>
          )}
        </div>
        <p className={styles.title}>{title}</p>
        <div
          className={styles.linkOverlay}
          onClick={() => navigateTo(link)}
        />
      </div>
      {actions}
    </div>
  );
};
