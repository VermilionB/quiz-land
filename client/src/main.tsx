import { isBrowserMock } from './app/mockEnv.ts';

import { miniApp, retrieveLaunchParams, retrieveRawInitData } from '@tma.js/sdk-react';
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

import { setInitialDemoLocale } from '@/shared/config/demo-locale';
import { IS_DEMO } from '@/shared/constants';
import { demoRouteFromStart } from '@/shared/demo-links';

import { App } from './app';
import { EnvUnsupported } from './app/EnvUnsupported.tsx';
import { init } from './app/initTelegram.ts';
import { router } from './app/Router';

const root = ReactDOM.createRoot(document.getElementById('root')!);
// const isDev = import.meta.env.VITE_DEV;

try {
  const launchParams = retrieveLaunchParams();
  const { tgWebAppPlatform: platform } = launchParams;
  const debug =
    (launchParams.tgWebAppStartParam || '').includes('platformer_debug') ||
    import.meta.env.DEV;

  // Read Telegram's launch hash before the hash router replaces it.
  const officialQuery = new URLSearchParams(window.location.search).get('tgWebAppStartParam');
  const explicitHashRoute = window.location.hash.startsWith('#/');
  let start = officialQuery;
  if (!isBrowserMock) {
    let initStart: string | null = null;
    try {
      const initParams = new URLSearchParams(retrieveRawInitData());
      initStart = initParams.get('start_param');
      if (IS_DEMO) setInitialDemoLocale(JSON.parse(initParams.get('user') || '{}')?.language_code);
    } catch { /* Optional host metadata is not necessary for routing. */ }
    start = initStart ?? launchParams.tgWebAppStartParam ?? officialQuery;
  }
  // The query fallback can open public data in a browser only. It grants no
  // Telegram capabilities and cannot override a normal browser hash route.
  const route = IS_DEMO && !explicitHashRoute ? demoRouteFromStart(start) : undefined;

  await init({
    debug,
    // eruda: isDev && ['ios', 'android'].includes(platform),
    eruda: false,
    mockForMacOS: platform === 'macos' && !isBrowserMock,
    isMobile: ['ios', 'android', 'android_x'].includes(platform),
  }).then(() => {
    if (route) void router.navigate(route, { replace: true });
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    if (!isBrowserMock) {
      try { miniApp.ready.ifAvailable(); } catch { /* optional host call */ }
    }
  });
} catch (_: any) {
  root.render(<EnvUnsupported />);
}
