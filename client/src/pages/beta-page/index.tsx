import { lazy, Suspense } from 'react';

import { LoaderController } from '@/features/global-preloader';

const Page = lazy(() => import('./BetaPage'));

export const BetaPage = () => {
  return (
    <Suspense fallback={<LoaderController id='BetaPage' />}>
      <Page />
    </Suspense>
  );
};
