import { downloadFile } from '@tma.js/sdk-react';

import { api } from '@/shared/api';
import { buildUrl } from '@/shared/utils/buildUrl';

function triggerUrlDownload(url: string, fileName: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
}

export async function uploadExportFile(
  file: File,
): Promise<{ url: string; fileName: string }> {
  const formData = new FormData();
  formData.append('file', file, file.name);
  formData.append('name', file.name);
  const authorization = api.defaults.headers.common['Authorization'];
  const response = await fetch(`${buildUrl('api')}/files/export`, {
    method: 'POST',
    headers: authorization ? { Authorization: String(authorization) } : {},
    body: formData,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success || !payload?.data?.url) {
    throw new Error(payload?.message || 'Не удалось подготовить файл');
  }
  return {
    url: payload.data.url as string,
    fileName: (payload.data.fileName as string) || file.name,
  };
}

export async function saveGeneratedFile(
  file: File,
): Promise<'telegram' | 'downloaded'> {
  try {
    const uploaded = await uploadExportFile(file);
    if (downloadFile.isAvailable()) {
      try {
        await downloadFile(uploaded.url, uploaded.fileName);
        return 'telegram';
      } catch {
        // If the native download dialog was unavailable or closed, fall through.
      }
    }
    triggerUrlDownload(uploaded.url, uploaded.fileName);
    return 'downloaded';
  } catch {
    const blobUrl = URL.createObjectURL(file);
    triggerUrlDownload(blobUrl, file.name);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
    return 'downloaded';
  }
}
