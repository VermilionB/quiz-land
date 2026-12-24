import { api } from '@/shared/api';
import { getTzOffsetMinutes } from '@/shared/utils/timezone';

import { type IUserProfile } from '../types';

export const getUserData = async (): Promise<IUserProfile> => {
  const response = await api.get(`/user`, {
    params: { tz_offset: getTzOffsetMinutes() },
  });
  return response.data;
};
