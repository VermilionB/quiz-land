import {
  backButton,
  emitEvent,
  init as initSDK,
  initData,
  miniApp,
  mockTelegramEnv,
  postEvent,
  retrieveLaunchParams,
  setDebug,
  swipeBehavior,
  themeParams,
  viewport,
} from '@tma.js/sdk-react';

import { isBrowserMock } from './mockEnv';

/**
 * Initializes the application and configures its dependencies.
 */
export async function init(options: {
  debug: boolean;
  eruda: boolean;
  mockForMacOS: boolean;
  isMobile: boolean;
}): Promise<void> {
  setDebug(options.debug);
  initSDK();

  if (options.eruda) {
    void import('eruda').then(({ default: eruda }) => {
      eruda.init();
      eruda.position({ x: window.innerWidth / 50 - 25, y: 50 });
    });
  }

  // Telegram for macOS has a ton of bugs, including cases, when the client doesn't
  // even response to the "web_app_request_theme" method. It also generates an incorrect
  // event for the "web_app_request_safe_area" method.
  if (options.mockForMacOS) {
    let firstThemeSent = false;
    mockTelegramEnv({
      onEvent(event, next) {
        if (event.name === 'web_app_request_theme') {
          let tp: any = {};
          if (firstThemeSent) {
            tp = themeParams.state();
          } else {
            firstThemeSent = true;
            tp ||= retrieveLaunchParams().tgWebAppThemeParams;
          }
          return emitEvent('theme_changed', { theme_params: tp });
        }

        if (event.name === 'web_app_request_safe_area') {
          return emitEvent('safe_area_changed', {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
          });
        }

        next();
      },
    });
  }

  // Mount all components used in the project.
  backButton.mount.ifAvailable();
  initData.restore();

  if (miniApp.mount.isAvailable()) {
    themeParams.mount();
    miniApp.mount();
    themeParams.bindCssVars();
  }

  // Don't hold first paint waiting for Telegram. Wait for its safe-area state
  // before requesting fullscreen, and fall back to an expanded sheet if needed.
  const nativeMobile = options.isMobile && !isBrowserMock;
  const protectVerticalSwipes = nativeMobile ? setupVerticalSwipeGuard() : undefined;
  void setupViewport(nativeMobile).then(() => protectVerticalSwipes?.());
}

// This only changes Telegram's gesture over app content; native header
// gestures and the Close button remain Telegram-controlled.
function setupVerticalSwipeGuard() {
  try {
    if (!swipeBehavior.mount.isAvailable()) return;
    swipeBehavior.mount();
  } catch {
    return;
  }

  let active = true;
  const protect = () => {
    if (!active || !swipeBehavior.disableVertical.isAvailable()) return;
    try {
      if (swipeBehavior.isVerticalEnabled()) {
        swipeBehavior.disableVertical();
      } else {
        // The SDK restores its last state on reload. Reapply it to the host
        // even when disableVertical() would skip the no-op.
        postEvent('web_app_setup_swipe_behavior', { allow_vertical_swipe: false });
      }
    } catch {
      // A host that rejects this optional feature can still scroll and exit.
    }
  };

  protect();
  window.addEventListener('pagehide', () => {
    active = false;
    try { swipeBehavior.enableVertical.ifAvailable(); } catch { /* host may have left */ }
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    active = true;
    protect();
  });
  return protect;
}

async function setupViewport(preferFullscreen: boolean) {
  try {
    if (viewport.mount.isAvailable()) {
      await viewport.mount({ timeout: 1500 });
      viewport.bindCssVars.ifAvailable();
    }
  } catch {
    // A missing viewport response should not prevent the catalog from rendering.
  }

  if (!preferFullscreen) return;
  try {
    if (viewport.requestFullscreen.isAvailable()) {
      await viewport.requestFullscreen({ timeout: 1800 });
      return;
    }
  } catch {
    // Telegram can deny fullscreen or an older WebView can fail to acknowledge it.
  }

  try {
    viewport.expand.ifAvailable();
  } catch {
    // Ordinary browser/demo interaction remains usable.
  }
}
