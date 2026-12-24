import { api } from '@/shared/api';
import { getTzOffsetMinutes } from '@/shared/utils/timezone';

import { type IUserProfile } from '../types';

type TParams = {
  language?: string;
  username?: string;
  avatar?: string;
};

export const updateUser = async (data: TParams): Promise<IUserProfile> => {
  const response = await api.patch('/user', data, {
    params: { tz_offset: getTzOffsetMinutes() },
  });
  return response.data;
};
