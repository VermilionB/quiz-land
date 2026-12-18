import { useLaunchParams } from '@tma.js/sdk-react';

const platforms = ['ios', 'android', 'android_x'];

export function useViewportSettings() {
  const { tgWebAppPlatform } = useLaunchParams();
  return { isMobile: platforms.includes(tgWebAppPlatform) };
}
