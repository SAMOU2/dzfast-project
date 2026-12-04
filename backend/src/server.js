import dotenv from 'dotenv';
dotenv.config();
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import pool from './config/db.js';
import { uploadDir } from './config/paths.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { ensureJwtSecrets } from './config/jwtKeys.js';

// Génère et persiste automatiquement les clés JWT (8h) et refresh (7j) si .env n'en fournit pas.
ensureJwtSecrets();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
const allowedOrigins = new Set([
  ...(process.env.CLIENT_ORIGIN || '').split(',').map(value => value.trim()).filter(Boolean),
  ...(process.env.NODE_ENV === 'development' ? [
    'http://localhost:3000', 'http://127.0.0.1:3000',
    'http://localhost:5173', 'http://127.0.0.1:5173'
  ] : [])
]);
app.use(cors({ origin: (origin, callback) => {
  if (!origin || allowedOrigins.has(origin)) return callback(null, true);
  return callback(new Error('Origine non autorisée par CORS.'));
}, credentials: false }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use('/uploads', express.static(uploadDir, {
  etag: true,
  setHeaders: (res, filePath) => {
    // Les visuels demo-*.webp sont réécrits sous le MÊME nom par `npm run seed:demo` : revalidation ETag à chaque
    // chargement (304 si inchangé) pour ne jamais figer une ancienne version opaque 7 jours dans le navigateur.
    if (/^demo-.*\.webp$/i.test(path.basename(filePath))) {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    } else {
      // Les uploads admin ont un nom unique (Date.now()-aléatoire) : cache long immutable sûr.
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    }
  }
}));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Trop de tentatives. Réessayez dans 15 minutes.' } });
const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Trop de rafraîchissements de session. Réessayez plus tard.' } });
const orderLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Trop de commandes envoyées depuis cette adresse. Réessayez plus tard.' } });
const trackLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Trop de recherches de suivi. Réessayez plus tard.' } });

// Les réponses JSON du catalogue/admin ne doivent jamais être servies depuis un cache navigateur obsolète
// (ex. : une pièce tout juste ajoutée doit apparaître immédiatement dans « Nouveaux produits »).
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'connected' }); }
  catch { res.status(503).json({ status: 'error', database: 'unavailable' }); }
});
app.use('/api/public/orders/track', trackLimiter);
app.use('/api/public/orders', orderLimiter);
app.use('/api/public', publicRoutes);
app.use('/api/admin/auth/login', loginLimiter);
app.use('/api/admin/auth/refresh', refreshLimiter);
app.use('/api/admin', adminRoutes);
app.use(notFound);
app.use(errorHandler);

if (process.env.CPANEL_PASSENGER === '1') {
  // cPanel Passenger fournit le socket : ne pas imposer de port TCP fixe.
  app.listen(() => console.log('DZFAST API démarrée sous cPanel Passenger.'));
} else {
  const port = Number(process.env.PORT || 5000);
  app.listen(port, () => console.log(`DZFAST API disponible sur http://localhost:${port}`));
}
