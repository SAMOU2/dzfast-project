import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { backendRoot } from './paths.js';

export const secretsDir = path.resolve(backendRoot, process.env.SECRETS_DIR || '.secrets');
export const refreshTokensFile = path.join(secretsDir, 'refresh-tokens.json');
export const ACCESS_TOKEN_TTL = process.env.JWT_EXPIRES_IN || '8h';
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 1 semaine

const PLACEHOLDER_SECRETS = new Set([
  'change-this-to-a-random-secret-at-least-32-characters-long',
  'change-me',
  'changeme',
  'secret',
  'jwt_secret',
  'your_jwt_secret',
  'your-secret-key'
]);

function isUsableSecret(value) {
  const secret = String(value || '').trim();
  return secret.length >= 32 && !PLACEHOLDER_SECRETS.has(secret.toLowerCase());
}

let cachedAccess = null;
let cachedRefresh = null;

function loadOrCreateSecret(envValue, fileName, label) {
  if (isUsableSecret(envValue)) {
    return { secret: String(envValue).trim(), source: 'env' };
  }

  const filePath = path.join(secretsDir, fileName);
  try {
    const existing = fs.readFileSync(filePath, 'utf8').trim();
    if (existing.length >= 43) return { secret: existing, source: 'file' };
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn(`[JWT] Lecture impossible de ${filePath} (${error.message}).`);
    }
  }

  const generated = crypto.randomBytes(48).toString('base64url');
  try {
    fs.mkdirSync(secretsDir, { recursive: true, mode: 0o700 });
    // 'wx' évite qu'un second processus (Passenger/cluster) n'écrase la clé créée entre-temps.
    fs.writeFileSync(filePath, `${generated}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    try { fs.chmodSync(filePath, 0o600); } catch { /* Windows : permissions POSIX ignorées */ }
    console.log(`[JWT] ${label} générée automatiquement et enregistrée dans ${filePath} (aucune configuration .env requise).`);
    return { secret: generated, source: 'generated' };
  } catch (error) {
    if (error.code === 'EEXIST') {
      const concurrent = fs.readFileSync(filePath, 'utf8').trim();
      if (concurrent.length >= 43) return { secret: concurrent, source: 'file' };
    }
    if (error.code === 'EROFS' || error.code === 'EACCES' || error.code === 'EPERM') {
      console.warn(`[JWT] Dossier ${secretsDir} non inscriptible : ${label} conservée en mémoire pour ce processus. Définissez une variable d'environnement persistante si vous utilisez plusieurs processus.`);
      return { secret: generated, source: 'memory' };
    }
    throw error;
  }
}

export function getAccessTokenSecret() {
  if (!cachedAccess) cachedAccess = loadOrCreateSecret(process.env.JWT_SECRET, 'jwt-secret.key', 'Clé JWT (8h)');
  return cachedAccess.secret;
}

export function getRefreshTokenSecret() {
  if (!cachedRefresh) {
    cachedRefresh = loadOrCreateSecret(
      process.env.JWT_REFRESH_SECRET,
      'jwt-refresh-secret.key',
      'Clé JWT refresh (7 jours)'
    );
  }
  return cachedRefresh.secret;
}

export function ensureJwtSecrets() {
  if (process.env.JWT_SECRET && !isUsableSecret(process.env.JWT_SECRET)) {
    console.warn('[JWT] JWT_SECRET absent, trop court (< 32 caractères) ou valeur d\'exemple : utilisation de la clé automatique persistée.');
  }
  getAccessTokenSecret();
  getRefreshTokenSecret();
}
