import { Check, SearchCheck, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/Button';
import { Drawer } from '@/shared/components/Drawer';
import {
  PROD_QUIZ_ACCESS,
  PROD_QUIZ_CATEGORIES,
  PROD_QUIZ_DIFFICULTIES,
  PROD_QUIZ_DURATIONS,
  PROD_QUIZ_FORMATS,
  PROD_QUIZ_LANGUAGES,
  PROD_QUIZ_SORTS,
  PROD_QUIZ_STATUSES,
  activeProdQuizFilters,
  type TProdQuizFilters,
} from '@/shared/types/quiz-filter';
import { vibrationCallback } from '@/shared/utils/vibrationCallback';

import styles from './QuizFilter.module.css';

export interface TCatalogMeta {
  total: number;
  categories: Record<string, number>;
  difficulty: Record<string, number>;
  duration: Record<string, number>;
  languages: Record<string, number>;
  access: Record<string, number>;
  formats: Record<string, number>;
}

interface IProps {
  isOpen: boolean;
  onClose: () => void;
  draft: TProdQuizFilters;
  meta?: TCatalogMeta;
  count?: number;
  onChange: (filters: TProdQuizFilters) => void;
  onReset: () => void;
  onApply: () => void;
}

function toggleValue<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export const ProdQuizFilter = ({
  isOpen,
  onClose,
  draft,
  meta,
  count,
  onChange,
  onReset,
  onApply,
}: IProps) => {
  const { t } = useTranslation();

  const categories = PROD_QUIZ_CATEGORIES.filter(
    (category) => !meta || (meta.categories?.[category] ?? 0) > 0,
  );
  const difficulties = PROD_QUIZ_DIFFICULTIES.filter(
    (value) => !meta || (meta.difficulty?.[value] ?? 0) > 0,
  );
  const durations = PROD_QUIZ_DURATIONS.filter(
    (value) => !meta || (meta.duration?.[value] ?? 0) > 0,
  );
  const access = PROD_QUIZ_ACCESS.filter(
    (value) => !meta || (meta.access?.[value] ?? 0) > 0,
  );
  const formats = PROD_QUIZ_FORMATS.filter(
    (value) => !meta || (meta.formats?.[value] ?? 0) > 0,
  );
  const languages = PROD_QUIZ_LANGUAGES.filter(
    (value) => !meta || (meta.languages?.[value] ?? 0) > 0,
  );

  const handleToggle = <K extends keyof TProdQuizFilters>(
    key: K,
    value: TProdQuizFilters[K] extends (infer U)[] ? U : never,
  ) => {
    const current = draft[key] as unknown as string[];
    onChange({
      ...draft,
      [key]: toggleValue(current, String(value)),
    } as TProdQuizFilters);
    vibrationCallback();
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('quizzes_page.filterTitle')}
      headerActions={
        <Button
          size='sm'
          style='white'
          disabled={!activeProdQuizFilters(draft)}
          onClick={onReset}
          after={<Trash2 />}
        >
          {t('filter.resetAll')}
        </Button>
      }
      actions={
        <Button onClick={onApply} after={<SearchCheck />}>
          {count === undefined
            ? t('filter.counting')
            : t('filter.apply', { count })}
        </Button>
      }
    >
      <div className={styles.filters}>
        <fieldset className={styles.group}>
          <legend>{t('filter.groups.categories')}</legend>
          <div className={styles.choices}>
            {categories.map((category) => {
              const selected = draft.categories.includes(category);
              const categoryCount = meta?.categories?.[category];
              return (
                <button
                  key={category}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => handleToggle('categories', category)}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.categories.${category}`)}
                  {categoryCount !== undefined ? ` · ${categoryCount}` : ''}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>{t('filter.groups.difficulty')}</legend>
          <div className={styles.choices}>
            {difficulties.map((difficulty) => {
              const selected = draft.difficulty.includes(difficulty);
              const valueCount = meta?.difficulty?.[difficulty];
              return (
                <button
                  key={difficulty}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => handleToggle('difficulty', difficulty)}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.difficulty.${difficulty}`)}
                  {valueCount !== undefined ? ` · ${valueCount}` : ''}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>{t('filter.groups.duration')}</legend>
          <div className={styles.choices}>
            {durations.map((duration) => {
              const selected = draft.duration.includes(duration);
              const valueCount = meta?.duration?.[duration];
              return (
                <button
                  key={duration}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => handleToggle('duration', duration)}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.duration.${duration}`)}
                  {valueCount !== undefined ? ` · ${valueCount}` : ''}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>{t('filter.groups.access')}</legend>
          <div className={styles.choices}>
            {access.map((value) => {
              const selected = draft.access.includes(value);
              const valueCount = meta?.access?.[value];
              return (
                <button
                  key={value}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => handleToggle('access', value)}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.access.${value}`)}
                  {valueCount !== undefined ? ` · ${valueCount}` : ''}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>{t('filter.groups.format')}</legend>
          <div className={styles.choices}>
            {formats.map((value) => {
              const selected = draft.format.includes(value);
              const valueCount = meta?.formats?.[value];
              return (
                <button
                  key={value}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => handleToggle('format', value)}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.format.${value}`)}
                  {valueCount !== undefined ? ` · ${valueCount}` : ''}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>{t('filter.groups.language')}</legend>
          <div className={styles.choices}>
            {languages.map((language) => {
              const selected = draft.languages.includes(language);
              const valueCount = meta?.languages?.[language];
              return (
                <button
                  key={language}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => handleToggle('languages', language)}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.language.${language}`)}
                  {valueCount !== undefined ? ` · ${valueCount}` : ''}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>{t('filter.groups.status')}</legend>
          <div className={styles.choices}>
            {PROD_QUIZ_STATUSES.map((status) => {
              const selected = draft.status.includes(status);
              return (
                <button
                  key={status}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => handleToggle('status', status)}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.status.${status}`)}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>{t('filter.groups.sort')}</legend>
          <div className={styles.choices}>
            {PROD_QUIZ_SORTS.map((sort) => {
              const selected = draft.sort === sort;
              return (
                <button
                  key={sort}
                  type='button'
                  className={styles.chip}
                  aria-pressed={selected}
                  onClick={() => {
                    onChange({ ...draft, sort: selected ? '' : sort });
                    vibrationCallback();
                  }}
                >
                  {selected && <Check aria-hidden size={15} />}
                  {t(`filter.sort.${sort}`)}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
    </Drawer>
  );
};
