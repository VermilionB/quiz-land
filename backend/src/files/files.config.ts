import { memoryStorage } from 'multer';
import { MulterModuleOptions } from '@nestjs/platform-express';

export const MAX_IMAGE_SIZE_BYTES = 1 * 1024 * 1024;

export const storageConfig: MulterModuleOptions = {
  storage: memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: 1 },
};

export const MAX_EXPORT_SIZE_BYTES = 25 * 1024 * 1024;

export const exportStorageConfig: MulterModuleOptions = {
  storage: memoryStorage(),
  limits: { fileSize: MAX_EXPORT_SIZE_BYTES, files: 1 },
};
