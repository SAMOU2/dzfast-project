import { Router } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { requireAuth, requireSuperadmin } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { uploadDir } from '../config/paths.js';
import { LOW_STOCK_THRESHOLD, NEW_PRODUCT_DAYS } from '../config/constants.js';
import { UNITS_SOLD_SQL, IS_BEST_SELLER_SQL, BEST_SELLER_ORDER_SQL, RECENT_PARTS_ORDER_SQL, IS_RECENT_PART_SQL, IS_NEW_PRODUCT_SQL } from '../utils/partSales.js';
import { existingMediaUrl, filterExistingMedia } from '../utils/localMedia.js';
import { getAccessTokenSecret, ACCESS_TOKEN_TTL, REFRESH_TOKEN_TTL_SECONDS } from '../config/jwtKeys.js';
import { issueRefreshToken, consumeRefreshToken, revokeRefreshToken, revokeAllForAdmin } from '../utils/refreshTokens.js';

const router = Router();
await fs.mkdir(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname !== 'images' || !['image/jpeg','image/png','image/webp'].includes(file.mimetype)) {
      return cb(new HttpError(400, 'Ajoutez une seule photo au format JPG, PNG ou WebP.'));
    }
    cb(null, true);
  }
});
const uploadPartMedia = upload.fields([{ name: 'images', maxCount: 1 }]);
// Instance dédiée aux logos de marques personnalisées (n'altère pas le filtre des photos de pièces).
const logoUpload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname !== 'logo' || !['image/jpeg','image/png','image/webp'].includes(file.mimetype)) {
      return cb(new HttpError(400, 'Le logo doit être une image JPG, PNG ou WebP de 2 Mo maximum.'));
    }
    cb(null, true);
  }
});
// Instance dédiée aux bannières de l'accueil (champ 'image', distinct de 'images' des photos de pièces).
const bannerUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname !== 'image' || !['image/jpeg','image/png','image/webp'].includes(file.mimetype)) {
      return cb(new HttpError(400, "L'image de la bannière doit être au format JPG, PNG ou WebP (5 Mo maximum)."));
    }
    cb(null, true);
  }
});
function uploadedFiles(req) {
  return Object.values(req.files || {}).flat();
}
function filesFor(req, field) {
  return req.files?.[field] || [];
}
async function validatePartMedia(req) {
  const images = filesFor(req, 'images');
  if (images.length > 1) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(400, 'Une seule photo principale est autorisée par pièce.');
  }
  if (images.some(file => file.size > 5 * 1024 * 1024)) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(413, 'La photo doit faire 5 Mo maximum.');
  }
}

function slugify(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 180) || `element-${Date.now()}`;
}
function imageUrl(file) { return file ? `/uploads/${file.filename}` : null; }
async function isMediaStillReferenced(url) {
  const queries = [
    'SELECT 1 FROM part_images WHERE image_url = ? LIMIT 1',
    'SELECT 1 FROM part_360_images WHERE image_url = ? LIMIT 1',
    'SELECT 1 FROM parts WHERE model_3d_url = ? LIMIT 1',
    'SELECT 1 FROM banners WHERE image_url = ? LIMIT 1',
    'SELECT 1 FROM brands WHERE logo_url = ? LIMIT 1',
    'SELECT 1 FROM categories WHERE icon_url = ? LIMIT 1',
    'SELECT 1 FROM phone_models WHERE image_url = ? LIMIT 1'
  ];
  for (const sql of queries) {
    const [rows] = await pool.query(sql, [url]);
    if (rows.length) return true;
  }
  return false;
}
async function removeLocalFiles(urls = []) {
  for (const url of [...new Set(urls.filter(Boolean))]) {
    if (!String(url).startsWith('/uploads/')) continue;
    // Ne jamais effacer du disque un fichier encore utilisé ailleurs (ex. visuels demo-*.webp partagés par plusieurs pièces).
    if (await isMediaStillReferenced(url)) continue;
    const filePath = path.resolve(uploadDir, path.basename(url));
    try { await fs.unlink(filePath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}
function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = query.all === '1' ? 500 : Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

function ttlToSeconds(ttl) {
  if (typeof ttl === 'number' && Number.isFinite(ttl)) return ttl;
  const match = /^(\d+)\s*([smhd])?$/i.exec(String(ttl || '').trim());
  if (!match) return 8 * 3600;
  const amount = Number(match[1]);
  const unit = (match[2] || 's').toLowerCase();
  return amount * ({ s: 1, m: 60, h: 3600, d: 86400 }[unit] || 1);
}

function signAccessToken(admin) {
  return jwt.sign(
    { sub: String(admin.id), id: Number(admin.id), name: admin.name, email: admin.email, role: admin.role, type: 'access', jti: crypto.randomUUID() },
    getAccessTokenSecret(),
    { expiresIn: ACCESS_TOKEN_TTL }
  );
}

async function buildSession(admin) {
  const publicAdmin = { id: Number(admin.id), name: admin.name, email: admin.email, role: admin.role };
  const token = signAccessToken(publicAdmin);
  const { refreshToken, expiresAt } = await issueRefreshToken(publicAdmin);
  return {
    token,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: ttlToSeconds(ACCESS_TOKEN_TTL),
    refresh_expires_at: new Date(expiresAt).toISOString(),
    admin: publicAdmin
  };
}

router.post('/auth/login', asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) throw new HttpError(400, 'E-mail et mot de passe obligatoires.');
  const [rows] = await pool.execute('SELECT id,name,email,password_hash,role FROM admins WHERE email = ? LIMIT 1', [email]);
  if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) throw new HttpError(401, 'Identifiants incorrects.');
  res.json(await buildSession(rows[0]));
}));

// Renouvelle l'access token (8h) à partir d'un refresh token valide 1 semaine, avec rotation à usage unique.
router.post('/auth/refresh', asyncHandler(async (req, res) => {
  const rawRefreshToken = String(req.body.refresh_token || '').trim();
  if (!rawRefreshToken) throw new HttpError(400, 'Jeton de rafraîchissement manquant.');
  const { adminId } = await consumeRefreshToken(rawRefreshToken, { rotate: true });
  const [rows] = await pool.execute('SELECT id,name,email,role FROM admins WHERE id = ? LIMIT 1', [adminId]);
  if (!rows.length) {
    await revokeAllForAdmin(adminId);
    throw new HttpError(401, 'Compte administrateur introuvable ou désactivé.');
  }
  res.json(await buildSession(rows[0]));
}));

// Révoque le refresh token dans le fichier serveur (accessible même si l'access token 8h vient d'expirer).
router.post('/auth/logout', asyncHandler(async (req, res) => {
  await revokeRefreshToken(String(req.body.refresh_token || '').trim());
  res.json({ message: 'Déconnexion effectuée.' });
}));

router.use(requireAuth);

router.get('/auth/me', (req, res) => res.json({ admin: req.admin }));
router.patch('/auth/password', asyncHandler(async (req, res) => {
  const current = String(req.body.current_password || '');
  const next = String(req.body.new_password || '');
  if (next.length < 10) throw new HttpError(400, 'Le nouveau mot de passe doit contenir au moins 10 caractères.');
  const [rows] = await pool.execute('SELECT id,name,email,password_hash,role FROM admins WHERE id = ?', [req.admin.id]);
  if (!rows.length || !(await bcrypt.compare(current, rows[0].password_hash))) throw new HttpError(400, 'Mot de passe actuel incorrect.');
  await pool.execute('UPDATE admins SET password_hash = ? WHERE id = ?', [await bcrypt.hash(next, 12), req.admin.id]);
  // Invalide toutes les sessions de rafraîchissement (autres appareils compris) et réémet une session fraîche.
  await revokeAllForAdmin(req.admin.id);
  const session = await buildSession(rows[0]);
  res.json({ message: 'Mot de passe modifié.', ...session });
}));

router.get('/dashboard', asyncHandler(async (_req, res) => {
  const [[ordersToday]] = await pool.query(
    `SELECT
       COUNT(*) AS count,
       COALESCE(SUM(total), 0) AS revenue
     FROM orders
     WHERE DATE(created_at) = CURDATE()
       AND status <> 'annulee'`
  );

  const [[ordersTotal]] = await pool.query(
    'SELECT COUNT(*) AS count FROM orders'
  );

  const [[revenueTotal]] = await pool.query(
    `SELECT COALESCE(SUM(total), 0) AS revenue
     FROM orders
     WHERE status <> 'annulee'`
  );

  // Vérité complète du stock : healthy + low + out_of_stock = count (total des références).
  const [[partsTotal]] = await pool.query(
    `SELECT
       COUNT(*) AS count,
       COALESCE(SUM(stock), 0) AS total_units,
       COALESCE(SUM(CASE WHEN stock > ? THEN 1 ELSE 0 END), 0) AS healthy,
       COALESCE(SUM(CASE WHEN stock > 0 AND stock <= ? THEN 1 ELSE 0 END), 0) AS low,
       COALESCE(SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock
     FROM parts`,
    [LOW_STOCK_THRESHOLD, LOW_STOCK_THRESHOLD]
  );

  const [[newOrders]] = await pool.query(
    "SELECT COUNT(*) AS count FROM orders WHERE status = 'nouvelle'"
  );

  const [[requests]] = await pool.query(
    "SELECT COUNT(*) AS count FROM product_requests WHERE status = 'nouvelle'"
  );

  // Ventes réelles des 7 derniers jours (même base CURDATE() que "aujourd'hui").
  // DATE_FORMAT renvoie 'YYYY-MM-DD' en texte : évite le décalage d'un jour lié à la sérialisation UTC d'un DATE MySQL.
  const [salesLast7Days] = await pool.query(
    `SELECT
       DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
       COUNT(*) AS orders_count,
       COALESCE(SUM(total), 0) AS revenue
     FROM orders
     WHERE created_at >= CURDATE() - INTERVAL 6 DAY
       AND created_at < CURDATE() + INTERVAL 1 DAY
       AND status <> 'annulee'
     GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
     ORDER BY day ASC`
  );

  const [latest] = await pool.query(
    `SELECT
       o.id,
       o.code_suivi,
       o.first_name,
       o.last_name,
       o.total,
       o.status,
       o.created_at,
       (
         SELECT GROUP_CONCAT(
           CONCAT(oi.part_name, ' × ', oi.quantity)
           SEPARATOR ', '
         )
         FROM order_items oi
         WHERE oi.order_id = o.id
       ) AS items
     FROM orders o
     ORDER BY o.created_at DESC
     LIMIT 6`
  );

  // Stock réel des pièces : ruptures (0) puis stocks les plus bas en premier, pour ne jamais masquer une alerte.
  const [stockParts] = await pool.query(
    `SELECT id, name, stock
     FROM parts
     ORDER BY stock ASC, name ASC
     LIMIT 6`
  );

  const [latestRequests] = await pool.query(
    `SELECT id, full_name, part_name, phone, status, created_at
     FROM product_requests
     ORDER BY created_at DESC
     LIMIT 5`
  );

  // Uniquement les pièces encore présentes au catalogue : chaque ligne cliquable retrouve bien la pièce dans Admin → Pièces.
  const [bestSellers] = await pool.query(
    `SELECT
       p.id AS id,
       p.name AS name,
       SUM(oi.quantity) AS units_sold,
       SUM(oi.line_total) AS revenue,
       (
         SELECT pi.image_url
         FROM part_images pi
         WHERE pi.part_id = p.id
         ORDER BY pi.id
         LIMIT 1
       ) AS image_url
     FROM order_items oi
     JOIN parts p ON p.id = oi.part_id
     JOIN orders o ON o.id = oi.order_id
     WHERE o.status <> 'annulee'
     GROUP BY p.id, p.name, p.is_best_seller, p.created_at
     ORDER BY units_sold DESC, p.is_best_seller DESC, p.created_at DESC, p.id DESC
     LIMIT 5`
  );

  res.json({
    orders_today: ordersToday.count,
    revenue_today: ordersToday.revenue,
    orders_total: ordersTotal.count,
    revenue_total: revenueTotal.revenue,
    parts_total: partsTotal.count,
    new_orders: newOrders.count,
    new_requests: requests.count,
    sales_last_7_days: salesLast7Days,
    latest_orders: latest,
    low_stock: stockParts.filter(part => Number(part.stock) <= LOW_STOCK_THRESHOLD),
    low_stock_total: Number(partsTotal.low) + Number(partsTotal.out_of_stock),
    low_stock_threshold: LOW_STOCK_THRESHOLD,
    stock_overview: {
      threshold: LOW_STOCK_THRESHOLD,
      total_parts: Number(partsTotal.count),
      total_units: Number(partsTotal.total_units),
      healthy: Number(partsTotal.healthy),
      low: Number(partsTotal.low),
      out_of_stock: Number(partsTotal.out_of_stock)
    },
    stock_parts: stockParts,
    latest_requests: latestRequests,
    best_sellers: bestSellers
  });
}));

// Pièces : recherche, filtres, pagination et stock faible.
router.get('/parts', asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const where = ['1=1']; const values = [];
  if (req.query.search) { const q = `%${String(req.query.search).trim()}%`; where.push('p.name LIKE ?'); values.push(q); }
  for (const [key, field] of [['brand_id','p.brand_id'],['category_id','p.category_id'],['model_id','p.model_id']]) {
    if (req.query[key]) { where.push(`${field}=?`); values.push(Number(req.query[key])); }
  }
  if (req.query.stock === 'healthy') { where.push('p.stock > ?'); values.push(LOW_STOCK_THRESHOLD); }
  if (req.query.stock === 'low') { where.push('p.stock > 0 AND p.stock <= ?'); values.push(LOW_STOCK_THRESHOLD); }
  if (req.query.stock === 'available') where.push('p.stock > 0');
  if (req.query.stock === 'out') where.push('p.stock = 0');
  const bestSellersOnly = req.query.bestSeller === '1';
  if (bestSellersOnly) where.push(IS_BEST_SELLER_SQL);
  if (req.query.new === '1') where.push(IS_NEW_PRODUCT_SQL);
  const orderSql = bestSellersOnly ? BEST_SELLER_ORDER_SQL : RECENT_PARTS_ORDER_SQL;
  const clause = where.join(' AND ');
  const [count] = await pool.query(`SELECT COUNT(*) AS total FROM parts p WHERE ${clause}`, values);
  const [[catalogCount]] = await pool.query('SELECT COUNT(*) AS total FROM parts');
  const [items] = await pool.query(
    `SELECT p.*,b.name AS brand_name,m.name AS model_name,c.name AS category_name,
      (SELECT pi.image_url FROM part_images pi WHERE pi.part_id=p.id ORDER BY pi.id LIMIT 1) AS image_url,
      (SELECT COUNT(*) FROM part_360_images p360 WHERE p360.part_id=p.id) AS images_360_count,
      ${UNITS_SOLD_SQL} AS units_sold,
      ${IS_RECENT_PART_SQL} AS is_recent
     FROM parts p JOIN brands b ON b.id=p.brand_id JOIN phone_models m ON m.id=p.model_id JOIN categories c ON c.id=p.category_id
     WHERE ${clause} ORDER BY ${orderSql} LIMIT ? OFFSET ?`, [...values, limit, offset]
  );
  const checkedItems = await Promise.all(items.map(async item => ({ ...item, image_url: await existingMediaUrl(item.image_url) })));
  res.json({
    items: checkedItems,
    total: count[0].total,
    catalog_total: catalogCount.total,
    low_stock_threshold: LOW_STOCK_THRESHOLD,
    new_product_days: NEW_PRODUCT_DAYS,
    page,
    limit
  });
}));

router.get('/parts/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.execute('SELECT * FROM parts WHERE id=?', [req.params.id]);
  if (!rows.length) throw new HttpError(404, 'Pièce introuvable.');
  const [rawImages] = await pool.execute('SELECT id,image_url FROM part_images WHERE part_id=? ORDER BY id', [req.params.id]);
  const [rawImages360] = await pool.execute('SELECT id,image_url,frame_order FROM part_360_images WHERE part_id=? ORDER BY frame_order,id', [req.params.id]);
  const [existingImages, images360] = await Promise.all([filterExistingMedia(rawImages), filterExistingMedia(rawImages360)]);
  res.json({ ...rows[0], images: existingImages.slice(0, 1), images360 });
}));

router.post('/parts', uploadPartMedia, asyncHandler(async (req, res) => {
  await validatePartMedia(req);
  if (!filesFor(req, 'images').length) throw new HttpError(400, 'Ajoutez une photo principale JPG, PNG ou WebP.');
  const { brand_id, model_id, category_id, name, description, price, stock, is_new, is_best_seller } = req.body;
  if (!brand_id || !model_id || !category_id || !String(name || '').trim()) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(400, 'Marque, modèle, catégorie et nom sont obligatoires.');
  }
  if (!Number.isFinite(Number(price)) || Number(price) < 0 || !Number.isInteger(Number(stock)) || Number(stock) < 0) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(400, 'Prix ou stock invalide.');
  }
  const [modelRows] = await pool.execute('SELECT id FROM phone_models WHERE id=? AND brand_id=?', [Number(model_id),Number(brand_id)]);
  if (!modelRows.length) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(400, 'Le modèle choisi ne correspond pas à la marque sélectionnée.');
  }
  const slugBase = slugify(name);
  const slug = `${slugBase}-${Date.now().toString(36)}`;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'INSERT INTO parts (brand_id,model_id,category_id,name,slug,description,model_3d_url,price,stock,is_new,is_best_seller) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      [Number(brand_id),Number(model_id),Number(category_id),String(name).trim(),slug,String(description || ''),null,Number(price),Number(stock),is_new === 'true' || is_new === '1' ? 1 : 0,is_best_seller === 'true' || is_best_seller === '1' ? 1 : 0]
    );
    for (const file of filesFor(req, 'images')) {
      await connection.execute('INSERT INTO part_images (part_id,image_url) VALUES (?,?)', [result.insertId,imageUrl(file)]);
    }
    await connection.commit();
    res.status(201).json({ id: result.insertId, message: 'Pièce créée avec ses médias.' });
  } catch (error) { await connection.rollback(); await removeLocalFiles(uploadedFiles(req).map(imageUrl)); throw error; }
  finally { connection.release(); }
}));

router.put('/parts/:id', uploadPartMedia, asyncHandler(async (req, res) => {
  await validatePartMedia(req);
  const { brand_id, model_id, category_id, name, description, price, stock, is_new, is_best_seller, remove_image_ids, remove_360_image_ids } = req.body;
  if (!brand_id || !model_id || !category_id || !String(name || '').trim()) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(400, 'Marque, modèle, catégorie et nom sont obligatoires.');
  }
  if (!Number.isFinite(Number(price)) || Number(price) < 0 || !Number.isInteger(Number(stock)) || Number(stock) < 0) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(400, 'Prix ou stock invalide.');
  }
  const [modelRows] = await pool.execute('SELECT id FROM phone_models WHERE id=? AND brand_id=?', [Number(model_id),Number(brand_id)]);
  if (!modelRows.length) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(400, 'Le modèle choisi ne correspond pas à la marque sélectionnée.');
  }
  const [existing] = await pool.execute('SELECT id,model_3d_url FROM parts WHERE id=?', [req.params.id]);
  if (!existing.length) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw new HttpError(404, 'Pièce introuvable.');
  }
  const nextModel3dUrl = existing[0].model_3d_url; // conserve les anciens modèles GLB sans imposer un nouvel upload.
  const removedUrls = [];
  try {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        'UPDATE parts SET brand_id=?,model_id=?,category_id=?,name=?,description=?,model_3d_url=?,price=?,stock=?,is_new=?,is_best_seller=? WHERE id=?',
        [Number(brand_id),Number(model_id),Number(category_id),String(name).trim(),String(description || ''),nextModel3dUrl,Number(price),Number(stock),is_new === 'true' || is_new === '1' ? 1 : 0,is_best_seller === 'true' || is_best_seller === '1' ? 1 : 0,req.params.id]
      );
      const newImages = filesFor(req, 'images');
      if (newImages.length) {
        // Remplacement de la photo principale : purge TOUTES les anciennes lignes part_images de la pièce
        // (y compris d'éventuelles lignes supplémentaires héritées d'un ancien seed/import) pour garantir 1 seule photo.
        const [old] = await connection.query('SELECT image_url FROM part_images WHERE part_id=?', [req.params.id]);
        removedUrls.push(...old.map(row => row.image_url));
        await connection.query('DELETE FROM part_images WHERE part_id=?', [req.params.id]);
      } else if (remove_image_ids) {
        const ids = String(remove_image_ids).split(',').map(Number).filter(Number.isInteger);
        if (ids.length) {
          const [old] = await connection.query(`SELECT image_url FROM part_images WHERE part_id=? AND id IN (${ids.map(() => '?').join(',')})`, [req.params.id,...ids]);
          removedUrls.push(...old.map(row => row.image_url));
          await connection.query(`DELETE FROM part_images WHERE part_id=? AND id IN (${ids.map(() => '?').join(',')})`, [req.params.id,...ids]);
        }
      }
      if (remove_360_image_ids) {
        const ids = String(remove_360_image_ids).split(',').map(Number).filter(Number.isInteger);
        if (ids.length) {
          const [old] = await connection.query(`SELECT image_url FROM part_360_images WHERE part_id=? AND id IN (${ids.map(() => '?').join(',')})`, [req.params.id,...ids]);
          removedUrls.push(...old.map(row => row.image_url));
          await connection.query(`DELETE FROM part_360_images WHERE part_id=? AND id IN (${ids.map(() => '?').join(',')})`, [req.params.id,...ids]);
        }
      }
      for (const file of newImages) {
        await connection.execute('INSERT INTO part_images (part_id,image_url) VALUES (?,?)', [req.params.id,imageUrl(file)]);
      }
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
    await removeLocalFiles(removedUrls);
    res.json({ message: 'Pièce modifiée avec ses médias.' });
  } catch (error) {
    await removeLocalFiles(uploadedFiles(req).map(imageUrl));
    throw error;
  }
}));

router.delete('/parts/:id', asyncHandler(async (req, res) => {
  const [images] = await pool.execute('SELECT image_url FROM part_images WHERE part_id=?', [req.params.id]);
  const [images360] = await pool.execute('SELECT image_url FROM part_360_images WHERE part_id=?', [req.params.id]);
  const [models3d] = await pool.execute('SELECT model_3d_url FROM parts WHERE id=?', [req.params.id]);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [orders] = await connection.execute('SELECT COUNT(*) AS total FROM order_items WHERE part_id=?', [req.params.id]);
    if (orders[0].total) throw new HttpError(409, 'Cette pièce figure dans une commande. Elle ne peut pas être supprimée ; vous pouvez mettre son stock à zéro.');
    const [result] = await connection.execute('DELETE FROM parts WHERE id=?', [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Pièce introuvable.');
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  await removeLocalFiles([
    ...images.map((row) => row.image_url),
    ...images360.map((row) => row.image_url),
    models3d[0]?.model_3d_url
  ]);
  res.json({ message: 'Pièce supprimée.' });
}));

// Marques.
router.get('/brands', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT b.*, (SELECT COUNT(*) FROM phone_models m WHERE m.brand_id=b.id) AS models_count FROM brands b ORDER BY name');
  res.json(rows);
}));
function sanitizeBrandLogoValue(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null; // null = détection automatique par nom de marque (ou monogramme).
  if (/^preset:[a-z0-9-]{1,60}$/.test(raw)) return raw.slice(0, 500);
  if (/^\/uploads\/[a-zA-Z0-9._-]{1,200}$/.test(raw)) return raw;
  if (/^https:\/\/[^\s<>"']{1,480}$/i.test(raw)) return raw;
  throw new HttpError(400, 'Référence de logo invalide.');
}

function resolveBrandLogo(req, currentLogoUrl = null) {
  if (req.file) return imageUrl(req.file);
  if (Object.prototype.hasOwnProperty.call(req.body || {}, 'logo_url')) {
    return sanitizeBrandLogoValue(req.body.logo_url);
  }
  return currentLogoUrl || null;
}

router.post('/brands', logoUpload.single('logo'), asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  try {
    if (!name) throw new HttpError(400, 'Nom de marque obligatoire.');
    const logoUrl = resolveBrandLogo(req, null);
    const [result] = await pool.execute('INSERT INTO brands (name,slug,logo_url) VALUES (?,?,?)', [name,slugify(name),logoUrl]);
    res.status(201).json({ id: result.insertId, logo_url: logoUrl, message: 'Marque ajoutée.' });
  } catch (error) {
    await removeLocalFiles([imageUrl(req.file)]);
    throw error;
  }
}));
router.put('/brands/:id', logoUpload.single('logo'), asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  try {
    if (!name) throw new HttpError(400, 'Nom de marque obligatoire.');
    const [existing] = await pool.execute('SELECT id,logo_url FROM brands WHERE id=?', [req.params.id]);
    if (!existing.length) throw new HttpError(404, 'Marque introuvable.');
    const oldLogoUrl = existing[0].logo_url;
    const nextLogoUrl = resolveBrandLogo(req, oldLogoUrl);
    await pool.execute('UPDATE brands SET name=?,slug=?,logo_url=? WHERE id=?', [name,slugify(name),nextLogoUrl,req.params.id]);
    if (oldLogoUrl && oldLogoUrl !== nextLogoUrl) await removeLocalFiles([oldLogoUrl]);
    res.json({ message: 'Marque modifiée.', logo_url: nextLogoUrl });
  } catch (error) {
    await removeLocalFiles([imageUrl(req.file)]);
    throw error;
  }
}));
router.delete('/brands/:id', asyncHandler(async (req, res) => {
  const [existing] = await pool.execute('SELECT logo_url FROM brands WHERE id=?', [req.params.id]);
  try { const [r] = await pool.execute('DELETE FROM brands WHERE id=?', [req.params.id]); if (!r.affectedRows) throw new HttpError(404,'Marque introuvable.'); }
  catch (e) { if (e.code === 'ER_ROW_IS_REFERENCED_2') throw new HttpError(409,'Cette marque est utilisée par des modèles ou des pièces.'); throw e; }
  if (existing.length) await removeLocalFiles([existing[0].logo_url]);
  res.json({ message: 'Marque supprimée.' });
}));

// Modèles de téléphones.
router.get('/models', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT m.*,b.name AS brand_name,(SELECT COUNT(*) FROM parts p WHERE p.model_id=m.id) AS parts_count FROM phone_models m JOIN brands b ON b.id=m.brand_id ORDER BY b.name,m.name');
  res.json(rows);
}));
router.post('/models', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim(); if (!name || !req.body.brand_id) throw new HttpError(400,'Marque et modèle obligatoires.');
  const [r] = await pool.execute('INSERT INTO phone_models (brand_id,name,image_url) VALUES (?,?,?)',[Number(req.body.brand_id),name,req.body.image_url || null]);
  res.status(201).json({ id:r.insertId,message:'Modèle ajouté.' });
}));
router.put('/models/:id', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim(); if (!name || !req.body.brand_id) throw new HttpError(400,'Marque et modèle obligatoires.');
  await pool.execute('UPDATE phone_models SET brand_id=?,name=?,image_url=? WHERE id=?',[Number(req.body.brand_id),name,req.body.image_url || null,req.params.id]);
  res.json({ message:'Modèle modifié.' });
}));
router.delete('/models/:id', asyncHandler(async (req, res) => {
  try { const [r] = await pool.execute('DELETE FROM phone_models WHERE id=?',[req.params.id]); if(!r.affectedRows) throw new HttpError(404,'Modèle introuvable.'); }
  catch(e) { if(e.code==='ER_ROW_IS_REFERENCED_2') throw new HttpError(409,'Ce modèle est utilisé par des pièces.'); throw e; }
  res.json({ message:'Modèle supprimé.' });
}));

// Catégories.
router.get('/categories', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT c.*, (SELECT COUNT(*) FROM parts p WHERE p.category_id=c.id) AS parts_count FROM categories c ORDER BY name'); res.json(rows);
}));
function sanitizeCategoryIconValue(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null; // null = détection automatique par nom de catégorie.
  if (/^preset:[a-z0-9-]{1,60}$/.test(raw)) return raw;
  if (/^\/uploads\/[a-zA-Z0-9._-]{1,200}$/.test(raw)) return raw;
  if (/^https:\/\/[^\s<>"']{1,480}$/i.test(raw)) return raw;
  throw new HttpError(400, 'Référence d’icône de catégorie invalide.');
}

router.post('/categories', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim(); if(!name) throw new HttpError(400,'Nom de catégorie obligatoire.');
  const iconUrl = sanitizeCategoryIconValue(req.body.icon_url);
  const [r] = await pool.execute('INSERT INTO categories (name,slug,icon_url) VALUES (?,?,?)',[name,slugify(name),iconUrl]);
  res.status(201).json({ id:r.insertId, icon_url: iconUrl, message:'Catégorie ajoutée.' });
}));
router.put('/categories/:id', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim(); if(!name) throw new HttpError(400,'Nom de catégorie obligatoire.');
  const iconUrl = sanitizeCategoryIconValue(req.body.icon_url);
  await pool.execute('UPDATE categories SET name=?,slug=?,icon_url=? WHERE id=?',[name,slugify(name),iconUrl,req.params.id]); res.json({message:'Catégorie modifiée.', icon_url: iconUrl});
}));
router.delete('/categories/:id', asyncHandler(async (req, res) => {
  try { const [r] = await pool.execute('DELETE FROM categories WHERE id=?',[req.params.id]); if(!r.affectedRows) throw new HttpError(404,'Catégorie introuvable.'); }
  catch(e) { if(e.code==='ER_ROW_IS_REFERENCED_2') throw new HttpError(409,'Cette catégorie est utilisée par des pièces.'); throw e; }
  res.json({message:'Catégorie supprimée.'});
}));

// Commandes et gestion atomique du retour en stock en cas d'annulation.
router.get('/orders', asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const where = ['1=1']; const values=[];
  if (req.query.status && req.query.status !== 'toutes') { where.push('o.status=?'); values.push(req.query.status); }
  if (req.query.search) { const q=`%${String(req.query.search).trim()}%`; where.push('(o.code_suivi LIKE ? OR o.first_name LIKE ? OR o.last_name LIKE ? OR o.phone LIKE ?)'); values.push(q,q,q,q); }
  const clause=where.join(' AND ');
  const [cnt]=await pool.query(`SELECT COUNT(*) AS total FROM orders o WHERE ${clause}`,values);
  const [items]=await pool.query(
    `SELECT o.id,o.code_suivi,o.first_name,o.last_name,o.phone,o.delivery_type,o.wilaya_name,o.total,o.status,o.created_at,
      (SELECT GROUP_CONCAT(CONCAT(oi.part_name,' × ',oi.quantity) SEPARATOR ', ') FROM order_items oi WHERE oi.order_id=o.id) AS items_summary
     FROM orders o WHERE ${clause} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,[...values,limit,offset]
  );
  res.json({items,total:cnt[0].total,page,limit});
}));
router.get('/orders/:id', asyncHandler(async (req,res)=>{
  const [orders]=await pool.execute('SELECT * FROM orders WHERE id=?',[req.params.id]); if(!orders.length) throw new HttpError(404,'Commande introuvable.');
  const [items]=await pool.execute('SELECT part_id,part_name,quantity,unit_price,line_total FROM order_items WHERE order_id=?',[req.params.id]);
  res.json({...orders[0],items});
}));
router.patch('/orders/:id/status', asyncHandler(async (req,res)=>{
  const status=String(req.body.status || ''); const allowed=['nouvelle','confirmee','expediee','livree','annulee'];
  if(!allowed.includes(status)) throw new HttpError(400,'Statut invalide.');
  const connection=await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [orders]=await connection.execute('SELECT id,status,stock_restored FROM orders WHERE id=? FOR UPDATE',[req.params.id]);
    if(!orders.length) throw new HttpError(404,'Commande introuvable.');
    const order=orders[0];
    if(order.status==='annulee' && status!=='annulee') throw new HttpError(409,'Une commande annulée ne peut pas être réactivée.');
    if(status==='annulee' && order.status!=='annulee' && !order.stock_restored) {
      const [items]=await connection.execute('SELECT part_id,quantity FROM order_items WHERE order_id=?',[req.params.id]);
      for(const item of items) if(item.part_id) await connection.execute('UPDATE parts SET stock=stock+? WHERE id=?',[item.quantity,item.part_id]);
      await connection.execute('UPDATE orders SET stock_restored=1 WHERE id=?',[req.params.id]);
    }
    await connection.execute('UPDATE orders SET status=? WHERE id=?',[status,req.params.id]);
    await connection.commit();
    res.json({message:'Statut de la commande mis à jour.'});
  } catch(e) { await connection.rollback(); throw e; }
  finally { connection.release(); }
}));

// Demandes « produit n'existe pas ».
router.get('/requests', asyncHandler(async (req,res)=>{
  const {page,limit,offset}=parsePagination(req.query); const where=[]; const values=[];
  if(req.query.status && req.query.status!=='toutes'){where.push('status=?');values.push(req.query.status);}
  const clause=where.length?`WHERE ${where.join(' AND ')}`:'';
  const [cnt]=await pool.query(`SELECT COUNT(*) AS total FROM product_requests ${clause}`,values);
  const [items]=await pool.query(`SELECT * FROM product_requests ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,[...values,limit,offset]);
  res.json({items,total:cnt[0].total,page,limit});
}));
router.patch('/requests/:id/status', asyncHandler(async (req,res)=>{
  const status=req.body.status==='traitee'?'traitee':'nouvelle'; await pool.execute('UPDATE product_requests SET status=? WHERE id=?',[status,req.params.id]); res.json({message:'Demande mise à jour.'});
}));

// Réglages et tarifs de livraison.
router.get('/settings/delivery-rates', asyncHandler(async (_req,res)=>{
  const [rows]=await pool.query('SELECT id,code,wilaya_name,home_fee,stopdesk_fee FROM delivery_rates ORDER BY code'); res.json(rows);
}));
router.put('/settings/delivery-rates', asyncHandler(async (req,res)=>{
  if(!Array.isArray(req.body.rates)) throw new HttpError(400,'Liste de tarifs invalide.');
  const connection=await pool.getConnection();
  try { await connection.beginTransaction(); for(const rate of req.body.rates){
    const home=Number(rate.home_fee); const stop=Number(rate.stopdesk_fee);
    if(!Number.isFinite(home)||home<0||!Number.isFinite(stop)||stop<0) throw new HttpError(400,'Un tarif de livraison est invalide.');
    await connection.execute('UPDATE delivery_rates SET home_fee=?,stopdesk_fee=? WHERE id=?',[home,stop,Number(rate.id)]);
  } await connection.commit(); } catch(e){await connection.rollback();throw e;} finally{connection.release();}
  res.json({message:'Tarifs de livraison enregistrés.'});
}));

router.get('/settings/banners', asyncHandler(async (_req,res)=>{const [rows]=await pool.query('SELECT * FROM banners ORDER BY sort_order,id');res.json(rows);}));
function sanitizeBannerLink(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null; // null = /catalog par défaut côté boutique.
  if (raw.length > 500) throw new HttpError(400, 'Le lien de la bannière est trop long (500 caractères maximum).');
  // Lien interne (/catalog?new=1, /demande...) ou URL externe https:// uniquement : bloque javascript:, data: et //hote.
  if ((raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') && !/[\s<>"']/.test(raw)) || /^https:\/\/[^\s<>"']+$/i.test(raw)) {
    return raw;
  }
  throw new HttpError(400, 'Lien invalide : utilisez un chemin commençant par / (ex. /catalog?new=1) ou une URL https://.');
}

function parseBannerPayload(body = {}) {
  const title = String(body.title || '').trim();
  if (!title) throw new HttpError(400, 'Titre de bannière obligatoire.');
  if (title.length > 180) throw new HttpError(400, 'Le titre de la bannière est trop long (180 caractères maximum).');
  const linkUrl = sanitizeBannerLink(body.link_url);
  const isActive = body.is_active === 'false' || body.is_active === '0' || body.is_active === false ? 0 : 1;
  const sortOrder = Number.isFinite(Number(body.sort_order)) ? Math.trunc(Number(body.sort_order)) : 0;
  return { title, linkUrl, isActive, sortOrder };
}

router.post('/settings/banners', bannerUpload.single('image'), asyncHandler(async (req, res) => {
  try {
    const { title, linkUrl, isActive, sortOrder } = parseBannerPayload(req.body);
    const image = imageUrl(req.file);
    const [r] = await pool.execute(
      'INSERT INTO banners (title,image_url,link_url,is_active,sort_order) VALUES (?,?,?,?,?)',
      [title, image, linkUrl, isActive, sortOrder]
    );
    res.status(201).json({ id: r.insertId, image_url: image, message: 'Bannière ajoutée.' });
  } catch (error) {
    await removeLocalFiles([imageUrl(req.file)]);
    throw error;
  }
}));
router.put('/settings/banners/:id', bannerUpload.single('image'), asyncHandler(async (req, res) => {
  try {
    const { title, linkUrl, isActive, sortOrder } = parseBannerPayload(req.body);
    const [old] = await pool.execute('SELECT image_url FROM banners WHERE id=?', [req.params.id]);
    if (!old.length) throw new HttpError(404, 'Bannière introuvable.');
    const nextImage = req.file ? imageUrl(req.file) : old[0].image_url;
    await pool.execute(
      'UPDATE banners SET title=?,image_url=?,link_url=?,is_active=?,sort_order=? WHERE id=?',
      [title, nextImage, linkUrl, isActive, sortOrder, req.params.id]
    );
    if (req.file && old[0].image_url && old[0].image_url !== nextImage) await removeLocalFiles([old[0].image_url]);
    res.json({ message: 'Bannière modifiée.', image_url: nextImage });
  } catch (error) {
    await removeLocalFiles([imageUrl(req.file)]);
    throw error;
  }
}));
router.delete('/settings/banners/:id', asyncHandler(async (req,res)=>{
  const [rows]=await pool.execute('SELECT image_url FROM banners WHERE id=?',[req.params.id]); if(!rows.length) throw new HttpError(404,'Bannière introuvable.');
  await pool.execute('DELETE FROM banners WHERE id=?',[req.params.id]); await removeLocalFiles([rows[0].image_url]); res.json({message:'Bannière supprimée.'});
}));

router.get('/admins', requireSuperadmin, asyncHandler(async (_req,res)=>{const [rows]=await pool.query('SELECT id,name,email,role,created_at FROM admins ORDER BY role DESC,name');res.json(rows);}));
router.post('/admins', requireSuperadmin, asyncHandler(async (req,res)=>{
  const name=String(req.body.name||'').trim(); const email=String(req.body.email||'').trim().toLowerCase(); const password=String(req.body.password||'');
  if(!name||!email||password.length<10) throw new HttpError(400,'Nom, e-mail et mot de passe de 10 caractères minimum obligatoires.');
  const [r]=await pool.execute('INSERT INTO admins (name,email,password_hash,role) VALUES (?,?,?,\'admin\')',[name,email,await bcrypt.hash(password,12)]);
  res.status(201).json({id:r.insertId,message:'Compte administrateur créé.'});
}));
router.delete('/admins/:id', requireSuperadmin, asyncHandler(async (req,res)=>{
  if(Number(req.params.id)===Number(req.admin.id)) throw new HttpError(400,'Vous ne pouvez pas supprimer votre propre compte.');
  const [target]=await pool.execute('SELECT role FROM admins WHERE id=?',[req.params.id]); if(!target.length) throw new HttpError(404,'Compte introuvable.');
  if(target[0].role==='superadmin') throw new HttpError(403,'Le compte superadmin principal ne peut pas être supprimé ici.');
  await pool.execute('DELETE FROM admins WHERE id=?',[req.params.id]);
  await revokeAllForAdmin(Number(req.params.id));
  res.json({message:'Compte supprimé.'});
}));

export default router;
