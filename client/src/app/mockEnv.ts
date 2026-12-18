import { emitEvent, mockTelegramEnv, request, retrieveLaunchParams } from '@tma.js/sdk-react';

const demo = import.meta.env.VITE_QUIZLAND_DEMO === '1';
const supportsBrowserFallback = demo || import.meta.env.DEV;

async function hasNativeMiniAppBridge() {
  // Some browser shells can expose a native-looking object without launch data.
  try {
    retrieveLaunchParams();
  } catch {
    return false;
  }
  const { TelegramWebviewProxy } = window as Window & {
    TelegramWebviewProxy?: { postEvent?: unknown };
  };
  if (typeof TelegramWebviewProxy?.postEvent === 'function') return true;
  if (window.self === window.top) return false;

  try {
    await request('web_app_request_theme', 'theme_changed', { timeout: 1000 });
    return true;
  } catch {
    return false;
  }
}

// The demo data adapter remains local even when the genuine Telegram bridge is used.
export const isBrowserMock = supportsBrowserFallback && !(await hasNativeMiniAppBridge());

if (isBrowserMock) {
  const themeParams = {
    accent_text_color: '#6ab2f2',
    bg_color: '#17212b',
    button_color: '#5288c1',
    button_text_color: '#ffffff',
    destructive_text_color: '#ec3942',
    header_bg_color: '#17212b',
    hint_color: '#708499',
    link_color: '#6ab3f3',
    secondary_bg_color: '#232e3c',
    section_bg_color: '#17212b',
    section_header_text_color: '#6ab3f3',
    subtitle_text_color: '#708499',
    text_color: '#f5f5f5',
  } as const;
  const noInsets = { left: 0, top: 0, bottom: 0, right: 0 } as const;

  mockTelegramEnv({
    onEvent(e) {
      // https://docs.telegram-mini-apps.com/platform/methods
      if (e.name === 'web_app_request_theme') {
        return emitEvent('theme_changed', { theme_params: themeParams });
      }
      if (e.name === 'web_app_request_viewport') {
        return emitEvent('viewport_changed', {
          height: window.innerHeight,
          width: window.innerWidth,
          is_expanded: true,
          is_state_stable: true,
        });
      }
      if (e.name === 'web_app_request_content_safe_area') {
        return emitEvent('content_safe_area_changed', noInsets);
      }
      if (e.name === 'web_app_request_safe_area') {
        return emitEvent('safe_area_changed', noInsets);
      }
    },
    launchParams: new URLSearchParams([
      // https://docs.telegram-mini-apps.com/platform/launch-parameters#parameters-list
      ['tgWebAppThemeParams', JSON.stringify(themeParams)],
      // ['tgWebAppStartParam', JSON.stringify('52ea2dba-80e9-4c31-b165-a40162461169/start')],
      // Your init data goes here. Learn more about it here:
      // https://docs.telegram-mini-apps.com/platform/init-data#parameters-list
      //
      // Note that to make sure, you are using a valid init data, you must pass it exactly as it
      // is sent from the Telegram application. The reason is in case you will sort its keys
      // (auth_date, hash, user, etc.) or values your own way, init data validation will more
      // likely to fail on your server side. So, to make sure you are working with a valid init
      // data, it is better to take a real one from your application and paste it here. It should
      // look something like this (a correctly encoded URL search params):
      // ```
      // user=%7B%22id%22%3A279058397%2C%22first_name%22%3A%22Vladislav%22%2C%22last_name%22...
      // ```
      // But in case you don't really need a valid init data, use this one:
      [
        'tgWebAppData',
        new URLSearchParams([
          ['auth_date', ((new Date().getTime() / 1000) | 0).toString()],
          ['hash', 'some-hash'],
          ['signature', 'some-signature'],
          [
            'user',
            JSON.stringify({
              id: 12345,
              first_name: demo ? 'Гость' : 'antonios',
              last_name: '',
              language_code: 'ru',
              ...(demo ? {} : { photo_url: 'https://t.me/i/userpic/320/ORtO6jjeg5kv2JcCYLDXKaA_I17Bagt_MOBM5FjM43Y.svg' }),
              username: demo ? 'quizland_demo' : 'horbachAI',
            }),
          ],
        ]).toString(),
      ],
      ['tgWebAppVersion', '8.4'],
      ['tgWebAppPlatform', 'tdesktop'],
    ]),
  });
}
