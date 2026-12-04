/**
 * Préparation d'une photo plane pour la rotation 3D côté client (aucun appel réseau ni dépendance).
 *
 * - Si l'image possède déjà un canal alpha (PNG/WebP détouré) : on conserve la silhouette.
 * - Si l'image est opaque sur fond clair uniforme (fond blanc studio) : on supprime uniquement
 *   les pixels clairs connectés aux bords (flood-fill 4-connexes). Les zones blanches internes
 *   à la pièce ne sont jamais effacées.
 * - Sinon (fond sombre, photo d'ambiance, image presque vide…) : aucune modification destructive,
 *   la photo complète est utilisée comme face d'un volume 3D fin.
 */

const clampByte = value => Math.max(0, Math.min(255, Math.round(value)));

function cornerAverage(data, width, height, startX, startY, patch = 8) {
  let r = 0, g = 0, b = 0, count = 0;
  const maxX = Math.min(width, startX + patch);
  const maxY = Math.min(height, startY + patch);
  for (let y = startY; y < maxY; y += 1) {
    for (let x = startX; x < maxX; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 250) continue;
      r += data[i]; g += data[i + 1]; b += data[i + 2];
      count += 1;
    }
  }
  return count ? [r / count, g / count, b / count] : null;
}

function colorDistanceSq(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function computeBounds(data, width, height, alphaThreshold = 24) {
  let minX = width, minY = height, maxX = -1, maxY = -1, visible = 0;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (data[(row + x) * 4 + 3] > alphaThreshold) {
        visible += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!visible) return { x: 0, y: 0, width, height, visible: 0 };

  // Petite marge autour de la pièce pour ne pas rogner les ombres/contours adoucis.
  const padX = Math.max(2, Math.round((maxX - minX + 1) * 0.03));
  const padY = Math.max(2, Math.round((maxY - minY + 1) * 0.03));
  const x = Math.max(0, minX - padX);
  const y = Math.max(0, minY - padY);
  const right = Math.min(width - 1, maxX + padX);
  const bottom = Math.min(height - 1, maxY + padY);
  return { x, y, width: right - x + 1, height: bottom - y + 1, visible };
}

/**
 * Analyse un ImageData ({ data, width, height }) et renvoie :
 * { data, width, height, cutout, box: { x, y, width, height }, aspect }
 */
export function preparePhotoCutout(imageData, { tolerance = 32 } = {}) {
  const { data, width, height } = imageData;
  const total = width * height;
  if (!total) return { data, width, height, cutout: false, box: { x: 0, y: 0, width, height }, aspect: 1 };

  let transparentCount = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 245) transparentCount += 1;
  }

  let cutout = false;

  if (transparentCount / total > 0.005) {
    // PNG/WebP déjà détouré : nettoyage des pixels quasi transparents uniquement.
    cutout = true;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 12) data[i] = 0;
    }
  } else {
    const patch = Math.max(2, Math.min(10, Math.floor(Math.min(width, height) / 20)));
    const corners = [
      cornerAverage(data, width, height, 0, 0, patch),
      cornerAverage(data, width, height, Math.max(0, width - patch), 0, patch),
      cornerAverage(data, width, height, 0, Math.max(0, height - patch), patch),
      cornerAverage(data, width, height, Math.max(0, width - patch), Math.max(0, height - patch), patch)
    ];

    if (corners.every(Boolean)) {
      const bg = [0, 1, 2].map(c => corners.reduce((sum, corner) => sum + corner[c], 0) / 4);
      const uniform = corners.every(corner => colorDistanceSq(corner, bg) <= 22 * 22);
      const isLightBackground = bg[0] >= 214 && bg[1] >= 214 && bg[2] >= 214;

      if (uniform && isLightBackground) {
        const tolSq = tolerance * tolerance * 3;
        const visited = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        const isBackground = pixel => {
          const i = pixel * 4;
          const dr = data[i] - bg[0];
          const dg = data[i + 1] - bg[1];
          const db = data[i + 2] - bg[2];
          return dr * dr + dg * dg + db * db <= tolSq;
        };
        const push = pixel => {
          if (visited[pixel]) return;
          visited[pixel] = 1;
          if (isBackground(pixel)) queue[tail++] = pixel;
        };

        for (let x = 0; x < width; x += 1) {
          push(x);
          push((height - 1) * width + x);
        }
        for (let y = 0; y < height; y += 1) {
          push(y * width);
          push(y * width + width - 1);
        }

        while (head < tail) {
          const pixel = queue[head++];
          const x = pixel % width;
          const y = (pixel - x) / width;
          if (x > 0) push(pixel - 1);
          if (x + 1 < width) push(pixel + 1);
          if (y > 0) push(pixel - width);
          if (y + 1 < height) push(pixel + width);
        }

        const removedRatio = tail / total;
        // Garde-fous : fond réellement présent (> 1,5 % retiré) et pièce encore visible (> 6 % restant).
        if (removedRatio >= 0.015 && removedRatio <= 0.94) {
          cutout = true;
          for (let q = 0; q < tail; q += 1) {
            data[queue[q] * 4 + 3] = 0;
          }
          // Adoucissement d'1 px sur la frontière pièce/fond pour éviter les contours crénelés.
          const soften = pixel => {
            const i = pixel * 4;
            if (data[i + 3] === 0) return;
            const dr = data[i] - bg[0];
            const dg = data[i + 1] - bg[1];
            const db = data[i + 2] - bg[2];
            const dist = Math.sqrt(dr * dr + dg * dg + db * db);
            const tol = Math.sqrt(tolSq);
            if (dist < tol * 1.9) {
              data[i + 3] = clampByte(Math.max(110, ((dist - tol) / (tol * 0.9)) * 255));
            }
          };
          for (let q = 0; q < tail; q += 1) {
            const pixel = queue[q];
            const x = pixel % width;
            const y = (pixel - x) / width;
            if (x > 0) soften(pixel - 1);
            if (x + 1 < width) soften(pixel + 1);
            if (y > 0) soften(pixel - width);
            if (y + 1 < height) soften(pixel + width);
          }
        }
      }
    }
  }

  const rawBox = computeBounds(data, width, height);
  if (!rawBox.visible) {
    return { data, width, height, cutout: false, box: { x: 0, y: 0, width, height }, aspect: width / height };
  }
  const box = { x: rawBox.x, y: rawBox.y, width: rawBox.width, height: rawBox.height };
  return { data, width, height, cutout, box, aspect: box.width / box.height };
}

/** Construit une variante éclairée/assombrie en conservant exactement le même canal alpha. */
export function shadeRgba(source, factor, tint = [0, 0, 0]) {
  const out = new Uint8ClampedArray(source.length);
  for (let i = 0; i < source.length; i += 4) {
    out[i] = clampByte(source[i] * factor + tint[0]);
    out[i + 1] = clampByte(source[i + 1] * factor + tint[1]);
    out[i + 2] = clampByte(source[i + 2] * factor + tint[2]);
    out[i + 3] = source[i + 3];
  }
  return out;
}

const MAX_PROCESS_SIZE = 900;
const cache = new Map();
const CACHE_LIMIT = 8;

function canvasFromPixels(width, height, pixels) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const imageData = ctx.createImageData(width, height);
  imageData.data.set(pixels);
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function loadImage(url, withCors) {
  return new Promise((resolve, reject) => {
    if (typeof Image !== 'function') return reject(new Error('Image indisponible'));
    const image = new Image();
    if (withCors) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Chargement impossible : ${url}`));
    image.src = url;
    return undefined;
  });
}

/**
 * Prépare les textures (face avant, face arrière, tranche) + ratio d'affichage pour le volume 3D.
 * Ne lève jamais d'erreur : si le canvas ou CORS bloque, retourne l'URL d'origine en volume carte.
 */
export async function buildPhoto3dAsset(rawUrl) {
  if (!rawUrl) throw new Error('URL image manquante');
  if (cache.has(rawUrl)) return cache.get(rawUrl);

  const baseImage = await loadImage(rawUrl, false);
  const naturalWidth = baseImage.naturalWidth || baseImage.width || 1;
  const naturalHeight = baseImage.naturalHeight || baseImage.height || 1;

  const fallback = {
    faceUrl: rawUrl,
    backUrl: rawUrl,
    edgeUrl: rawUrl,
    maskUrl: null,
    aspect: naturalWidth / naturalHeight,
    cutout: false,
    depthRatio: 0.045
  };

  let asset = fallback;
  try {
    if (typeof document === 'undefined') return fallback;
    const isSameOrigin = typeof window !== 'undefined' && new URL(rawUrl, window.location.href).origin === window.location.origin;
    const readableImage = isSameOrigin ? baseImage : await loadImage(rawUrl, true);
    const srcW = readableImage.naturalWidth || readableImage.width;
    const srcH = readableImage.naturalHeight || readableImage.height;
    const scale = Math.min(1, MAX_PROCESS_SIZE / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = width;
    sourceCanvas.height = height;
    const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    if (!sourceCtx) return fallback;
    sourceCtx.drawImage(readableImage, 0, 0, width, height);
    const rawImageData = sourceCtx.getImageData(0, 0, width, height);

    const { data, box, cutout, aspect } = preparePhotoCutout({
      data: new Uint8ClampedArray(rawImageData.data),
      width,
      height
    });

    // Extraire uniquement la zone recadrée (plus léger en mémoire et centré sur la vraie pièce).
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = box.width;
    faceCanvas.height = box.height;
    const faceCtx = faceCanvas.getContext('2d');
    if (!faceCtx) return fallback;
    const cropped = faceCtx.createImageData(box.width, box.height);
    for (let row = 0; row < box.height; row += 1) {
      const srcStart = ((box.y + row) * width + box.x) * 4;
      cropped.data.set(data.subarray(srcStart, srcStart + box.width * 4), row * box.width * 4);
    }

    const backCanvas = canvasFromPixels(box.width, box.height, shadeRgba(cropped.data, 0.8, [4, 6, 12]));
    const edgeCanvas = canvasFromPixels(box.width, box.height, shadeRgba(cropped.data, 0.34, [8, 10, 16]));
    if (!backCanvas || !edgeCanvas) return fallback;

    const faceDataUrl = faceCanvas.toDataURL('image/png');
    asset = {
      faceUrl: faceDataUrl,
      backUrl: backCanvas.toDataURL('image/png'),
      edgeUrl: edgeCanvas.toDataURL('image/png'),
      maskUrl: faceDataUrl,
      aspect,
      cutout,
      // Pièce détourée : tranche visible (~5 % du plus petit côté) ; photo pleine : carte fine (~3,5 %).
      depthRatio: cutout ? 0.06 : 0.035
    };
  } catch {
    asset = fallback;
  }

  cache.set(rawUrl, asset);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return asset;
}

/** Réinitialise le cache mémoire (utile pour les tests). */
export function clearPhoto3dCache() {
  cache.clear();
}
