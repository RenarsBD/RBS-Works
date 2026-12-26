export const MAX_IMAGE_DATA_LENGTH = 620000;

export async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is not available in this browser.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.82, 0.72, 0.6, 0.48];
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_IMAGE_DATA_LENGTH) {
        return dataUrl;
      }
    }

    throw new Error(
      'Image is still too large after compression. Please use a smaller photo or an HTTPS image URL.'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function isValidImageUrlInput(url: string): boolean {
  if (/^https:\/\/[^\s]+$/.test(url)) return true;
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) &&
    url.length <= MAX_IMAGE_DATA_LENGTH
  ) {
    return true;
  }
  if (!url.includes('..') && /^\/(src\/)?assets\/[a-zA-Z0-9_\-./]+$/.test(url)) {
    return true;
  }
  return false;
}
