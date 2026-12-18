import { swipeBehavior, useLaunchParams } from '@tma.js/sdk-react';
import { useLayoutEffect } from 'react';

import { isBrowserMock } from '@/app/mockEnv';

const platforms = ['ios', 'android', 'android_x'];

export function useViewportSettings() {
  const { tgWebAppPlatform } = useLaunchParams();
  const isMobile = platforms.includes(tgWebAppPlatform);

  useLayoutEffect(() => {
    if (!isMobile || isBrowserMock || !swipeBehavior.isSupported()) return;
    try {
      swipeBehavior.mount();
      swipeBehavior.disableVertical();
    } catch {
      // A host that doesn't support changing swipe behavior can still run the app.
    }
  }, [isMobile]);

  return { isMobile };
}
