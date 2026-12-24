import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deleteQuizImage } from '@/features/create-quiz/api/delete-quiz-image';
import { uploadQuizImage } from '@/features/create-quiz/api/upload-quiz-image';
import { UploadImageInput } from '@/shared/components/UploadImageInput';
import {
  MAX_SOURCE_IMAGE_BYTES,
  MAX_UPLOAD_IMAGE_BYTES,
  prepareImageForUpload,
} from '@/shared/utils/prepareImage';

import styles from './upload-image.module.css';

const ACCEPTED_FILES = ['image/png', 'image/jpeg', 'image/jpg'];

const checkValidate = (file: File, t) => {
  if (!ACCEPTED_FILES.includes(file.type)) return t('errors.image.format');
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    return t('errors.image.max_source', {
      value: Math.round(MAX_SOURCE_IMAGE_BYTES / (1024 * 1024)),
    });
  }
  return false;
};

interface IProps {
  id: string;
  type: string;
  loadedImg?: string | null;
  onChange: (value: string | null) => void;
  clearError: () => void;
  setError: (error: string) => void;
}

export const UploadImage = ({
  id,
  type = 'poster',
  onChange,
  loadedImg = null,
  clearError,
  setError,
}: IProps) => {
  const { t } = useTranslation();
  const abortController = useRef<AbortController | null>(null);
  const [loadedImage, setLoadedImage] = useState<string | null>(loadedImg);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const resetInput = () => setResetKey((value) => value + 1);

  const handleUploadImage = async (file: File, { onLoaded, onProgress }) => {
    clearError();

    const validationFailed = checkValidate(file, t);
    if (validationFailed) {
      setError(validationFailed);
      resetInput();
      onLoaded();
      return;
    }

    onProgress(0);

    let preparedFile: File;
    try {
      preparedFile = await prepareImageForUpload(file);
    } catch (error) {
      setError(
        error instanceof Error && error.message === 'IMAGE_TOO_LARGE'
          ? t('errors.image.max_source', {
              value: Math.round(MAX_SOURCE_IMAGE_BYTES / (1024 * 1024)),
            })
          : t('errors.image.compress_failed'),
      );
      resetInput();
      onLoaded();
      return;
    }

    if (preparedFile.size > MAX_UPLOAD_IMAGE_BYTES) {
      setError(
        t('errors.image.size', {
          value: Math.round(MAX_UPLOAD_IMAGE_BYTES / (1024 * 1024)),
        }),
      );
      resetInput();
      onLoaded();
      return;
    }

    const formData = new FormData();
    formData.append('file', preparedFile, preparedFile.name);
    formData.append('type', type);

    abortController.current = new AbortController();
    const signal = abortController.current.signal;

    uploadQuizImage(formData, { signal, onProgress })
      .then((result) => {
        setUploadedFileName(result.fileName);
        onChange(result.fileName);
        setLoadedImage(result.tempPath);
      })
      .catch((err) => {
        if (err.response?.data?.message) {
          setError(err.response?.data?.message);
        } else {
          setError(t('errors.image.load'));
        }
        resetInput();
      })
      .finally(() => {
        onLoaded();
        abortController.current = null;
      });
  };

  const handleDeleteImage = () => {
    onChange(null);
    setLoadedImage(null);
    resetInput();

    if (abortController.current) {
      abortController.current.abort();
      return;
    }

    if (uploadedFileName) {
      void deleteQuizImage(uploadedFileName).catch(() => undefined);
      setUploadedFileName(null);
    }
  };

  return (
    <div className={styles.content}>
      <UploadImageInput
        id={id}
        loadedImage={loadedImage}
        resetKey={resetKey}
        onDelete={handleDeleteImage}
        onChange={handleUploadImage}
      />
    </div>
  );
};
