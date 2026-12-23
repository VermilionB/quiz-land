import clsx from 'clsx';
import type { ReactNode } from 'react';

import { navigateTo } from '@/shared/utils/navigateTo';

import styles from './quiz-card.module.css';
import { QuizCardImage } from './quiz-card-image.tsx';

interface IProps {
  image: string;
  title: string;
  link: string;
  view?: 'row' | 'column';
  actions?: ReactNode;
  badge?: ReactNode;
}

export const QuizCard = ({ link, title, view = 'column', image, actions, badge }: IProps) => {
  return (
    <div className={clsx(styles.container, styles.card, styles[view])}>
      <div className={styles.content}>
        <div className={styles.imageWrap}>
          <QuizCardImage
            title={title}
            image={image}
          />
          {badge && <span className={styles.badge}>{badge}</span>}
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
