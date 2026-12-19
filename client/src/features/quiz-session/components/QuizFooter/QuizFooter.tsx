import { useTranslation } from 'react-i18next';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { createPortal } from 'react-dom';

import { Button } from '@/shared/components/Button';

import styles from './QuizFooter.module.css';

const portalContainer = document.getElementById('footer')!;

interface IProps {
  prevDisabled: boolean;
  onPrevClick: () => void;
  onNextClick: () => void;
  isNext: boolean;
}

export const QuizFooter = ({ prevDisabled, isNext, onPrevClick, onNextClick }: IProps) => {
  const { t } = useTranslation();
  return createPortal(
    <div className={styles.container}>
      <div className={styles.content}>
        <Button
          onClick={onPrevClick}
          disabled={prevDisabled}
          before={<ChevronsLeft />}
        >
          {t('quizUi.previous')}
        </Button>
        {isNext && (
          <Button
            onClick={onNextClick}
            after={<ChevronsRight />}
          >
            {t('quizUi.next')}
          </Button>
        )}
      </div>
    </div>,
    portalContainer,
  );
};
