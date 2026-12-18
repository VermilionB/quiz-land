import { isBrowserMock } from './app/mockEnv.ts';

import { miniApp, retrieveLaunchParams } from '@tma.js/sdk-react';
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

import { App } from './app';
import { EnvUnsupported } from './app/EnvUnsupported.tsx';
import { init } from './app/initTelegram.ts';

const root = ReactDOM.createRoot(document.getElementById('root')!);
// const isDev = import.meta.env.VITE_DEV;

try {
  const launchParams = retrieveLaunchParams();
  const { tgWebAppPlatform: platform } = launchParams;
  const debug =
    (launchParams.tgWebAppStartParam || '').includes('platformer_debug') ||
    import.meta.env.DEV;

  await init({
    debug,
    // eruda: isDev && ['ios', 'android'].includes(platform),
    eruda: false,
    mockForMacOS: platform === 'macos' && !isBrowserMock,
    isMobile: ['ios', 'android', 'android_x'].includes(platform),
  }).then(() => {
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
