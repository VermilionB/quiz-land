import { useMutation, useQueryClient } from '@tanstack/react-query';

import { completeSession } from '../api/complete-session';

export function useCompleteSessionMutation(quizId: string) {
  const queryClient = useQueryClient();
  const { mutateAsync, isPending, isSuccess } = useMutation({
    mutationFn: completeSession,
    onSuccess: (data) => {
      queryClient.setQueryData(['getCompletedSession', quizId], data);
      queryClient.invalidateQueries({ queryKey: ['getQuiz', quizId] });
      queryClient.invalidateQueries({ queryKey: ['getUserData'] });
      queryClient.invalidateQueries({ queryKey: ['getQuizList'] });
    },
  });

  return {
    completeSession: mutateAsync,
    isPending,
    isSuccess,
  };
}
