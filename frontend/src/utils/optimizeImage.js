/** Resize/compress user-selected images in the browser before upload. */
export async function optimizeImage(file, { maxDimension = 1440, quality = 0.82, alpha = false } = {}) {
  if (!file || !file.type?.startsWith('image/')) return file;
  if (typeof createImageBitmap !== 'function') return file;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha });
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]/gi, '-');
    return new File([blob], `${base || 'image'}.webp`, { type: 'image/webp', lastModified: Date.now() });
  } finally {
    bitmap?.close?.();
  }
}

export async function optimizeImages(files, options) {
  return Promise.all(Array.from(files || []).map(file => optimizeImage(file, options)));
}
