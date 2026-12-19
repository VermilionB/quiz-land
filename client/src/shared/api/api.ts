import axios, { type AxiosAdapter, type AxiosInstance, type AxiosRequestConfig } from 'axios';

import { IS_DEMO } from '@/shared/constants';
import { buildUrl } from '@/shared/utils/buildUrl';

import { errorInterceptor, successInterceptor } from './interceptors';

// Resolve the demo adapter on the first request. Awaiting the module at
// entry startup deadlocks when Rollup puts shared locale state in the entry.
const demoAdapter: AxiosAdapter = async (config) =>
  (await import('./demo-adapter')).demoAdapter(config);

const axiosRequestConfig: AxiosRequestConfig = {
  baseURL: buildUrl('api'),
  ...(IS_DEMO ? { adapter: demoAdapter } : {}),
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
