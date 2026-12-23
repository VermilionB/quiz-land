import { SlidersHorizontal } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  getCatalogMeta,
  getDemoQuizCount,
  getQuizCount,
} from '@/features/quiz/api/get-quiz-list';
import { QuizFilter } from '@/features/quiz-filter';
import {
  ProdQuizFilter,
  type TCatalogMeta,
} from '@/features/quiz-filter/components/ProdQuizFilter';
import { Button } from '@/shared/components/Button';
import { IS_DEMO } from '@/shared/constants';
import type { TQuizListType } from '@/shared/types/quiz';
import {
  EMPTY_PROD_QUIZ_FILTERS,
  activeProdQuizFilters,
  activeQuizFilters,
  EMPTY_QUIZ_FILTERS,
  type QuizFilters,
  type TProdQuizFilters,
} from '@/shared/types/quiz-filter';

type Props = {
  type: TQuizListType;
  active: QuizFilters | TProdQuizFilters;
  onApply: (filters: any) => void;
};

export const QuizzesPageFilter = ({ type, active, onApply }: Props) => {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);

  const demoActive = active as QuizFilters;
  const prodActive = active as TProdQuizFilters;
  const [demoDraft, setDemoDraft] = useState<QuizFilters>(demoActive);
  const [prodDraft, setProdDraft] = useState<TProdQuizFilters>(prodActive);

  const { data: demoCount } = useQuery({
    queryKey: ['demoQuizCount', type, demoDraft],
    queryFn: () => getDemoQuizCount(type, demoDraft),
    enabled: IS_DEMO && isOpen,
  });

  const { data: meta } = useQuery<TCatalogMeta>({
    queryKey: ['catalogMeta'],
    queryFn: getCatalogMeta,
    enabled: !IS_DEMO,
  });

  const { data: prodCount } = useQuery({
    queryKey: ['quizCount', type, prodDraft],
    queryFn: () => getQuizCount({ type, filters: prodDraft }),
    enabled: !IS_DEMO && isOpen,
  });

  const activeCount = IS_DEMO
    ? activeQuizFilters(demoActive)
    : activeProdQuizFilters(prodActive);

  const label =
    activeCount > 0
      ? t('filter.activeTitle', { count: activeCount })
      : t(IS_DEMO ? 'filter.demo.title' : 'quizzes_page.filters');

  const handleOpen = () => {
    if (IS_DEMO) setDemoDraft(demoActive);
    else setProdDraft(prodActive);
    setOpen(true);
  };

  return (
    <>
      <Button size='sm' after={<SlidersHorizontal />} onClick={handleOpen}>
        {label}
      </Button>
      {IS_DEMO ? (
        <QuizFilter
          isOpen={isOpen}
          onClose={() => setOpen(false)}
          draft={demoDraft}
          onChange={setDemoDraft}
          onReset={() => setDemoDraft(EMPTY_QUIZ_FILTERS)}
          onApply={() => {
            onApply(demoDraft);
            setOpen(false);
          }}
          count={demoCount}
        />
      ) : (
        <ProdQuizFilter
          isOpen={isOpen}
          onClose={() => setOpen(false)}
          draft={prodDraft}
          meta={meta}
          count={prodCount}
          onChange={setProdDraft}
          onReset={() => setProdDraft(EMPTY_PROD_QUIZ_FILTERS)}
          onApply={() => {
            onApply(prodDraft);
            setOpen(false);
          }}
        />
      )}
    </>
  );
};
