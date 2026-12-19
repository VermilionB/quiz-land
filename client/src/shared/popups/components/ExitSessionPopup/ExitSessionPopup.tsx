import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/components/Button';

import styles from './ExitSessionPopup.module.css';

interface IProps {
  close: () => void;
  onConfirm: () => void;
}

export const ExitSessionPopup = ({ close, onConfirm }: IProps) => {
  const { t } = useTranslation();
  return (
    <div className={styles.popup}>
      <p>{t('quizUi.exitConfirm')}</p>
      <Button onClick={close}>
        {t('quizUi.continue')}
      </Button>
      <Button
        style='white'
        size='lg'
        onClick={() => {
          close();
          onConfirm();
        }}
      >
        {t('quizUi.exit')}
      </Button>
    </div>
  );
};
