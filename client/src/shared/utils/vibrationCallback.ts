import { hapticFeedback } from '@tma.js/sdk-react';

import { isBrowserMock } from '@/app/mockEnv';

export const vibrationCallback = () => {
  if (isBrowserMock) return;
  try {
    hapticFeedback.impactOccurred.ifAvailable('light');
  } catch {
    // Haptics are optional and must never interrupt an answer or navigation.
  }
};
