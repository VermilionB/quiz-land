import { Check, SearchCheck, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/components/Button';
import { Drawer } from '@/shared/components/Drawer';
import { IS_DEMO } from '@/shared/constants';
import { activeQuizFilters, QUIZ_TOPICS, type QuizFilters, type QuizFormat, type QuizTopic } from '@/shared/types/quiz-filter';
import { vibrationCallback } from '@/shared/utils/vibrationCallback';
import styles from './QuizFilter.module.css';

const formats: readonly QuizFormat[] = ['all', 'trivia', 'scale', 'profile'];

type Props = {
  isOpen: boolean;
  onClose: () => void;
  draft: QuizFilters;
  onChange: (filters: QuizFilters) => void;
  onReset: () => void;
  onApply: () => void;
  count?: number;
};

export const QuizFilter = ({ isOpen, onClose, draft, onChange, onReset, onApply, count }: Props) => {
  const { t } = useTranslation();
  const toggleTopic = (topic: QuizTopic) => {
    const topics = draft.topics.includes(topic) ? draft.topics.filter(item => item !== topic) : [...draft.topics, topic];
    onChange({ ...draft, topics: QUIZ_TOPICS.filter(item => topics.includes(item)) });
    vibrationCallback();
  };
  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={t(IS_DEMO ? 'filter.demo.title' : 'filter.title')}
      headerActions={<Button size='sm' style='white' disabled={!IS_DEMO || !activeQuizFilters(draft)} onClick={onReset} after={<Trash2 />}>
        {t(IS_DEMO ? 'filter.demo.reset' : 'filter.clear')}
      </Button>}
      actions={<Button onClick={IS_DEMO ? onApply : onClose} after={<SearchCheck />}>{t(IS_DEMO ? 'filter.demo.show' : 'filter.search')}</Button>}
    >
      {!IS_DEMO ? <div className={styles.empty}><p>Приложение пока не нуждается в поиске</p></div> : (
        <div className={styles.filters}>
          <fieldset className={styles.group}>
            <legend>{t('filter.demo.topicsLabel')}</legend>
            <p className={styles.hint}>{t('filter.demo.topicsHint')}</p>
            <div className={styles.choices}>
              {QUIZ_TOPICS.map(topic => {
                const selected = draft.topics.includes(topic);
                return <button key={topic} type='button' className={styles.chip} aria-pressed={selected} onClick={() => toggleTopic(topic)}>
                  {selected && <Check aria-hidden size={15} />}
                  {t('filter.demo.topics.' + topic)}
                </button>;
              })}
            </div>
          </fieldset>
          <fieldset className={styles.group}>
            <legend>{t('filter.demo.formatLabel')}</legend>
            <div className={styles.choices}>
              {formats.map(format => (
                <label key={format} className={styles.chip}>
                  <input className={styles.radio} type='radio' name='quiz-format' value={format} checked={draft.format === format} onChange={() => {
                    onChange({ ...draft, format });
                    vibrationCallback();
                  }} />
                  {draft.format === format && <Check aria-hidden size={15} />}
                  {t('filter.demo.formats.' + format)}
                </label>
              ))}
            </div>
          </fieldset>
          <p className={styles.count} role='status' aria-live='polite'>
            {count === undefined ? t('filter.demo.counting') : t('filter.demo.match', { count })}
          </p>
        </div>
      )}
    </Drawer>
  );
};
