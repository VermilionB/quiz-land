export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 2560;

type TLoadedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

const loadImage = (file: File): Promise<TLoadedImage> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    if (typeof createImageBitmap === 'function') {
      createImageBitmap(file)
        .then((bitmap) => {
          URL.revokeObjectURL(url);
          resolve({
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            cleanup: () => bitmap.close(),
          });
        })
        .catch(() => {
          // Fall through to the Image fallback below for older WebViews.
          loadImageElement(url, resolve, reject);
        });
      return;
    }
    loadImageElement(url, resolve, reject);
  });

const loadImageElement = (
  url: string,
  resolve: (image: TLoadedImage) => void,
  reject: (error: unknown) => void,
) => {
  const image = new Image();
  image.onload = () => {
    resolve({
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      cleanup: () => URL.revokeObjectURL(url),
    });
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    reject(new Error('IMAGE_LOAD_FAILED'));
  };
  image.src = url;
};

const canvasToFile = (
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/png',
  quality: number | undefined,
  fileName: string,
): Promise<File> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('IMAGE_ENCODE_FAILED'));
          return;
        }
        resolve(new File([blob], fileName, { type: mimeType }));
      },
      mimeType,
      quality,
    );
  });

const renderCanvas = (
  image: TLoadedImage,
  scale: number,
): HTMLCanvasElement => {
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('IMAGE_CANVAS_UNAVAILABLE');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image.source, 0, 0, width, height);
  return canvas;
};

const baseName = (name: string) =>
  name.replace(/\.[^.]+$/, '') || 'image';

export async function prepareImageForUpload(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD_IMAGE_BYTES) return file;
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    throw new Error('IMAGE_TOO_LARGE');
  }

  const isPng = file.type === 'image/png';
  const mimeType = isPng ? 'image/png' : 'image/jpeg';
  const extension = isPng ? 'png' : 'jpg';
  const fileName = `${baseName(file.name)}.${extension}`;
  const image = await loadImage(file);

  try {
    const dimensionScale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(image.width, image.height),
    );
    const scales = [dimensionScale, dimensionScale * 0.8, dimensionScale * 0.64];
    const qualities = isPng ? [undefined] : [0.92, 0.88, 0.84, 0.8, 0.75, 0.7];

    let smallest: File | null = null;
    for (const scale of scales) {
      const canvas = renderCanvas(image, scale);
      for (const quality of qualities) {
        const candidate = await canvasToFile(
          canvas,
          mimeType,
          quality,
          fileName,
        );
        if (!smallest || candidate.size < smallest.size) smallest = candidate;
        if (candidate.size <= MAX_UPLOAD_IMAGE_BYTES) return candidate;
      }
    }
    return smallest ?? file;
  } finally {
    image.cleanup();
  }
}
