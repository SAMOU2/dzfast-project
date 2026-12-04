import jwt from 'jsonwebtoken';
import { HttpError } from '../utils/httpError.js';
import { getAccessTokenSecret } from '../config/jwtKeys.js';

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Connexion administrateur requise.'));
  try {
    const payload = jwt.verify(token, getAccessTokenSecret());
    // Un refresh token (7 jours) ne doit jamais être accepté comme access token (8h).
    if (payload.type && payload.type !== 'access') {
      return next(new HttpError(401, 'Type de jeton non autorisé.'));
    }
    req.admin = {
      id: Number(payload.id || payload.sub),
      name: payload.name,
      email: payload.email,
      role: payload.role
    };
    next();
  } catch {
    next(new HttpError(401, 'Session invalide ou expirée.'));
  }
}

export function requireSuperadmin(req, _res, next) {
  if (req.admin?.role !== 'superadmin') {
    return next(new HttpError(403, 'Action réservée au superadministrateur.'));
  }
  next();
}
