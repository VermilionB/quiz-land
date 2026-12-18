import { retrieveRawInitData } from '@tma.js/sdk-react';

import { getUserData } from '@/features/user/api/getUserData';
import { setAuthHeader } from '@/shared/api';
import { IS_DEMO } from '@/shared/constants';
import { getDemoLocale } from '@/shared/config/demo-locale';
import i18n from '@/shared/config/i18n';
import { queryClient } from '@/shared/lib';

export const appLayoutLoader = () => {
  const token = retrieveRawInitData();
  if (typeof token === 'string') setAuthHeader(token);

  const userData = new Promise((resolve, reject) => {
    queryClient
      .ensureQueryData({
        queryKey: ['getUserData'],
        queryFn: getUserData,
        staleTime: 30_000,
      })
      .then(async (userData) => {
        const language = IS_DEMO ? getDemoLocale() : userData?.language;
        if (language && i18n.language !== language) {
          await i18n.changeLanguage(language);
        }
        resolve(userData);
      })
      .catch(reject);
  });

  return { userData };
};
