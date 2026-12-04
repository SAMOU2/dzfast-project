import fs from 'node:fs/promises';
import path from 'node:path';
import { uploadDir } from '../config/paths.js';

// Petit cache (10 s) pour éviter de refaire fs.access sur les mêmes fichiers à chaque requête catalogue.
// Les nouveaux uploads ont un nom unique (Date.now()-aléatoire), donc jamais de faux négatif sur un nouvel upload.
const CACHE_TTL_MS = 10000;
const cache = new Map();

/**
 * Vérifie qu'un média local `/uploads/...` existe réellement sur le disque.
 * Empêche l'API de renvoyer des URL orphelines (fichier supprimé/remplacé ou non copié sur le PC) -> image cassée.
 * Les URL externes (http/https) sont conservées telles quelles.
 */
export async function localMediaExists(url) {
  if (!url) return false;
  const value = String(url);
  if (!value.startsWith('/uploads/')) return true;
  const now = Date.now();
  const cached = cache.get(value);
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.exists;
  let exists = false;
  try {
    await fs.access(path.resolve(uploadDir, path.basename(value)));
    exists = true;
  } catch {
    exists = false;
  }
  if (cache.size > 2000) cache.clear();
  cache.set(value, { exists, at: now });
  return exists;
}

/** Conserve uniquement les lignes médias dont le fichier existe encore. */
export async function filterExistingMedia(rows = []) {
  const checks = await Promise.all(rows.map(row => localMediaExists(row.image_url)));
  return rows.filter((_, index) => checks[index]);
}

/** Renvoie `url` si le fichier existe (ou URL externe / non-/uploads), sinon `null`. */
export async function existingMediaUrl(url) {
  if (!url) return null;
  return (await localMediaExists(url)) ? url : null;
}
