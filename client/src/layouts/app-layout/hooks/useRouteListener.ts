import { retrieveRawInitData, useLaunchParams } from '@tma.js/sdk-react';
import { useEffect, useState } from 'react';
import {
  type NavigateOptions,
  useLocation,
  useNavigate,
} from 'react-router';

import { CHANGE_APP_ROUTE_EVENT } from '@/shared/constants.ts';

interface CustomEvent extends Event {
  detail?: {
    pathname: string;
    options?: NavigateOptions;
  };
}

function parseStartRoute(value: string | null | undefined): string | undefined {
  if (!value) return undefined;

  const cleanValue = value.replaceAll('"', '').trim();
  if (/^beta(?:_[a-z0-9_-]{1,40})?$/i.test(cleanValue)) {
    return `/beta?campaign=${encodeURIComponent(cleanValue.toLowerCase())}`;
  }

  const [id, target] = cleanValue.split('split');
  if (!id) return undefined;

  if (target === 'start') {
    return `/quiz/${id}`;
  }

  if (target === 'completed') {
    return `/completed/${id}`;
  }

  return undefined;
}

function getInitDataStartRoute(): string | undefined {
  try {
    const rawInitData = retrieveRawInitData();
    return rawInitData
      ? parseStartRoute(new URLSearchParams(rawInitData).get('start_param'))
      : undefined;
  } catch {
    return undefined;
  }
}

export function useRouteListener() {
  const [isRedirected, setIsRedirected] = useState<boolean>(false);
  const { tgWebAppStartParam } = useLaunchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const startRoute = parseStartRoute(tgWebAppStartParam) ?? getInitDataStartRoute();

  function updateRoute({ detail }: CustomEvent) {
    if (detail?.pathname === pathname) return;
    if (detail?.pathname) {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error
      navigate(detail.pathname === 'back-navigate' ? -1 : detail.pathname);
    }
  }

  useEffect(() => {
    if (!startRoute || isRedirected) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsRedirected(true);
    navigate(startRoute);
  }, [startRoute, isRedirected, navigate]);

  useEffect(() => {
    document.addEventListener(CHANGE_APP_ROUTE_EVENT, updateRoute);

    return () => {
      document.removeEventListener(CHANGE_APP_ROUTE_EVENT, updateRoute);
    };
    // eslint-disable-next-line
  }, [pathname]);

  return { pathname };
}
