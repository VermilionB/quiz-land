export const CHANGE_APP_ROUTE_EVENT = 'change_app_route';
export const APP_URL = 'https://t.me/simple_quizz_bot';
export const DEMO_APP_URL = 'https://t.me/simple_quizz_bot/app';
export const IS_DEMO = import.meta.env.VITE_QUIZLAND_DEMO === '1';
export const BASE_URL = IS_DEMO
  ? new URL(import.meta.env.BASE_URL, window.location.origin).toString()
  : import.meta.env.VITE_API_END_POINT;

export const ALGORITHMS_WITH_SCORE = ['STRICT_MATCH', 'WEIGHTED_SCALE'];
