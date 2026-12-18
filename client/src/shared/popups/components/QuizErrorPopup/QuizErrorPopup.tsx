import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/components/Button';

import styles from './QuizErrorPopup.module.css';

interface IProps {
  text: string;
  close: () => void;
}

export const QuizErrorPopup = ({ close, text }: IProps) => {
  const { t } = useTranslation();
  return (
    <div className={styles.popup}>
      <p>{text}</p>
      <Button
        to='/quizzes'
        style='white'
        size='lg'
        onClick={close}
      >
        {t('quizUi.catalog')}
      </Button>
    </div>
  );
};
