import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { getRefreshTokenSecret, refreshTokensFile, secretsDir, REFRESH_TOKEN_TTL_SECONDS } from '../config/jwtKeys.js';
import { HttpError } from './httpError.js';

const MAX_STORED_TOKENS = 1000;
let writeQueue = Promise.resolve();

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function hashesEqual(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function pruneStore(store) {
  const nowSec = Math.floor(Date.now() / 1000);
  const entries = Object.entries(store.tokens || {})
    .filter(([, entry]) => entry && Number(entry.exp) > nowSec && entry.hash && entry.adminId)
    .sort(([, a], [, b]) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
    .slice(0, MAX_STORED_TOKENS);
  return { version: 1, tokens: Object.fromEntries(entries) };
}

async function readStore() {
  let raw;
  try {
    raw = await fs.readFile(refreshTokensFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { version: 1, tokens: {} };
    throw error;
  }
  try {
    const parsed = JSON.parse(raw);
    return pruneStore(parsed && typeof parsed === 'object' ? parsed : {});
  } catch {
    // Ne bloque jamais l'API si le fichier a été tronqué : on le sauvegarde puis on repart à vide.
    try {
      await fs.rename(refreshTokensFile, `${refreshTokensFile}.corrupt-${Date.now()}`);
    } catch { /* fichier déjà déplacé ou inaccessible */ }
    return { version: 1, tokens: {} };
  }
}

async function writeStore(store) {
  await fs.mkdir(secretsDir, { recursive: true, mode: 0o700 });
  const tmpFile = path.join(secretsDir, `.refresh-tokens.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  await fs.writeFile(tmpFile, JSON.stringify(pruneStore(store), null, 2), { encoding: 'utf8', mode: 0o600 });
  await fs.rename(tmpFile, refreshTokensFile);
  try { await fs.chmod(refreshTokensFile, 0o600); } catch { /* Windows */ }
}

// Sérialise les écritures du processus pour éviter toute corruption du fichier JSON.
function mutateStore(mutator) {
  const operation = writeQueue.then(async () => {
    const store = await readStore();
    const result = await mutator(store);
    await writeStore(store);
    return result;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

export async function issueRefreshToken(admin) {
  const jti = crypto.randomUUID();
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + REFRESH_TOKEN_TTL_SECONDS;
  const refreshToken = jwt.sign(
    { sub: String(admin.id), id: Number(admin.id), type: 'refresh', jti },
    getRefreshTokenSecret(),
    { expiresIn: REFRESH_TOKEN_TTL_SECONDS }
  );
  const entry = {
    adminId: Number(admin.id),
    hash: hashToken(refreshToken),
    exp,
    createdAt: new Date().toISOString(),
    createdAtMs: Date.now()
  };
  await mutateStore(store => { store.tokens[jti] = entry; });
  return { refreshToken, expiresAt: exp * 1000 };
}

/**
 * Vérifie le JWT refresh (7 jours) + sa présence dans le fichier serveur.
 * Avec rotate=true, le jeton présenté est consommé (usage unique) avant émission du suivant.
 */
export async function consumeRefreshToken(rawToken, { rotate = true } = {}) {
  let payload;
  try {
    payload = jwt.verify(String(rawToken || ''), getRefreshTokenSecret());
  } catch {
    throw new HttpError(401, 'Session de rafraîchissement invalide ou expirée.');
  }
  if (payload?.type !== 'refresh' || !payload.jti || !payload.sub) {
    throw new HttpError(401, 'Jeton de rafraîchissement invalide.');
  }

  let matchedAdminId = null;
  await mutateStore(store => {
    const entry = store.tokens[payload.jti];
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !entry ||
      Number(entry.exp) <= nowSec ||
      String(entry.adminId) !== String(payload.sub) ||
      !hashesEqual(entry.hash, hashToken(rawToken))
    ) {
      throw new HttpError(401, 'Session de rafraîchissement révoquée ou expirée. Reconnectez-vous.');
    }
    matchedAdminId = Number(entry.adminId);
    if (rotate) delete store.tokens[payload.jti];
  });
  return { adminId: matchedAdminId, jti: payload.jti };
}

export async function revokeRefreshToken(rawToken) {
  if (!rawToken) return false;
  const decoded = jwt.decode(String(rawToken));
  if (!decoded?.jti) return false;
  const digest = hashToken(rawToken);
  return mutateStore(store => {
    const entry = store.tokens[decoded.jti];
    if (entry && hashesEqual(entry.hash, digest)) {
      delete store.tokens[decoded.jti];
      return true;
    }
    return false;
  });
}

export async function revokeAllForAdmin(adminId) {
  const id = Number(adminId);
  return mutateStore(store => {
    let count = 0;
    for (const [jti, entry] of Object.entries(store.tokens)) {
      if (Number(entry.adminId) === id) { delete store.tokens[jti]; count += 1; }
    }
    return count;
  });
}
