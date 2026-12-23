import { lazy, Suspense } from 'react';

import { LoaderController } from '@/features/global-preloader';

const Page = lazy(() => import('./LeaderboardPage'));

export const LeaderboardPage = () => {
  return (
    <Suspense fallback={<LoaderController id='LeaderboardPage' />}>
      <Page />
    </Suspense>
  );
};
