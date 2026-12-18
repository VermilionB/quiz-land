import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios';

import { IS_DEMO } from '@/shared/constants';
import { buildUrl } from '@/shared/utils/buildUrl';

import { errorInterceptor, successInterceptor } from './interceptors';

const axiosRequestConfig: AxiosRequestConfig = {
  baseURL: buildUrl('api'),
  ...(IS_DEMO ? { adapter: (await import('./demo-adapter')).demoAdapter } : {}),
  responseType: 'json',
  headers: { 'Content-Type': 'application/json' },
};

export const setAuthHeader = (token: string) => {
  if (IS_DEMO) return;
  api.defaults.headers.common['Authorization'] = `tma ${token}`;
};

const api: AxiosInstance = axios.create(axiosRequestConfig);

api.interceptors.response.use(successInterceptor, errorInterceptor);

export { api };
