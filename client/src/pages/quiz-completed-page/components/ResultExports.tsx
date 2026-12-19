import { FileText, ImageDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/Button';

import { publishResultCard, type ExportFormat, type ResultCard } from './result-export';
import styles from './ResultExports.module.css';

export function ResultExports({ card }: { card: ResultCard }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const save = (format: ExportFormat) => {
    setStatus('');
    void publishResultCard(card, format).catch(() => setStatus(t('resultExport.failed')));
  };
  return (
    <section className={styles.section} aria-label={t('resultExport.title')}>
      <h2>{t('resultExport.title')}</h2>
      <p>{t('resultExport.caption')}</p>
      <div className={styles.buttons}>
        <Button size='sm' style='white' after={<ImageDown aria-hidden />} onClick={() => save('png')}>{t('resultExport.png')}</Button>
        <Button size='sm' style='white' after={<FileText aria-hidden />} onClick={() => save('pdf')}>{t('resultExport.pdf')}</Button>
      </div>
      {status && <p role='status'>{status}</p>}
    </section>
  );
}
