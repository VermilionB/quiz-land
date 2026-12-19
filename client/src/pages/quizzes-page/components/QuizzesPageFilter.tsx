import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getDemoQuizCount } from '@/features/quiz/api/get-quiz-list';
import { QuizFilter } from '@/features/quiz-filter';
import { Button } from '@/shared/components/Button';
import { IS_DEMO } from '@/shared/constants';
import type { TQuizListType } from '@/shared/types/quiz';
import { activeQuizFilters, EMPTY_QUIZ_FILTERS, type QuizFilters } from '@/shared/types/quiz-filter';

type Props = { type: TQuizListType; active: QuizFilters; onApply: (filters: QuizFilters) => void };

export const QuizzesPageFilter = ({ type, active, onApply }: Props) => {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  const [draft, setDraft] = useState(active);
  const { data: count } = useQuery({
    queryKey: ['demoQuizCount', type, draft],
    queryFn: () => getDemoQuizCount(type, draft),
    enabled: IS_DEMO && isOpen,
  });
  const activeCount = activeQuizFilters(active);
  const label = t(IS_DEMO ? 'filter.demo.title' : 'quizzes_page.search');

  return <>
    <Button size='sm' after={<SlidersHorizontal />} onClick={() => { setDraft(active); setOpen(true); }}>
      {label}{IS_DEMO && activeCount > 0 ? ' · ' + activeCount : ''}
    </Button>
    <QuizFilter isOpen={isOpen} onClose={() => setOpen(false)} draft={draft} onChange={setDraft}
      onReset={() => setDraft(EMPTY_QUIZ_FILTERS)} onApply={() => { onApply(draft); setOpen(false); }} count={count}
    />
  </>;
};
