import jwt from 'jsonwebtoken';
import { HttpError } from '../utils/httpError.js';

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Connexion administrateur requise.'));
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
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
