import { Router } from 'express';
import crypto from 'node:crypto';
import pool from '../config/db.js';
import { LOW_STOCK_THRESHOLD, NEW_PRODUCT_DAYS } from '../config/constants.js';
import { UNITS_SOLD_SQL, IS_BEST_SELLER_SQL, BEST_SELLER_ORDER_SQL, RECENT_PARTS_ORDER_SQL, IS_RECENT_PART_SQL, IS_NEW_PRODUCT_SQL } from '../utils/partSales.js';
import { existingMediaUrl, filterExistingMedia } from '../utils/localMedia.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { notifyAdmin } from '../utils/notifyAdmin.js';

const router = Router();

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
}

// URL dédiée aux robots sociaux : ils ne dépendent pas de l'exécution de React pour lire les OG tags.
router.get('/share/parts/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.id,p.name,p.description,p.price,
      (SELECT pi.image_url FROM part_images pi WHERE pi.part_id=p.id ORDER BY pi.id LIMIT 1) AS image_url
     FROM parts p WHERE p.id=? LIMIT 1`, [req.params.id]
  );
  if (!rows.length) throw new HttpError(404, 'Pièce introuvable.');
  const part = rows[0];
  const siteUrl = String(process.env.PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const apiOrigin = `${req.protocol}://${req.get('host')}`;
  const canonical = `${siteUrl}/piece/${part.id}`;
  const validImage = await existingMediaUrl(part.image_url);
  const image = validImage ? (String(validImage).startsWith('http') ? validImage : `${apiOrigin}${validImage}`) : '';
  const title = `${part.name} | DZFAST`;
  const description = String(part.description || `Pièce détachée ${part.name} disponible chez DZFAST.`).slice(0, 300);
  res.type('html').send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><meta property="og:type" content="product"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(canonical)}"><meta property="og:image" content="${escapeHtml(image)}"><meta property="product:price:amount" content="${escapeHtml(part.price)}"><meta property="product:price:currency" content="DZD"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${escapeHtml(image)}"><meta http-equiv="refresh" content="0;url=${escapeHtml(canonical)}"></head><body><p><a href="${escapeHtml(canonical)}">Voir ${escapeHtml(part.name)} sur DZFAST</a></p></body></html>`);
}));

router.get('/brands', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT id, name, slug, logo_url FROM brands ORDER BY name');
  res.json(rows);
}));

router.get('/categories', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT id, name, slug, icon_url FROM categories ORDER BY name');
  res.json(rows);
}));

router.get('/models', asyncHandler(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.brandId) { where = 'WHERE m.brand_id = ?'; params.push(Number(req.query.brandId)); }
  const [rows] = await pool.query(
    `SELECT m.id, m.name, m.image_url, m.brand_id, b.name AS brand_name,
      (SELECT COUNT(*) FROM parts p WHERE p.model_id = m.id) AS parts_count
     FROM phone_models m JOIN brands b ON b.id = m.brand_id ${where} ORDER BY b.name, m.name`, params
  );
  res.json(rows);
}));

router.get('/banners', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT id, title, image_url, link_url FROM banners WHERE is_active = 1 ORDER BY sort_order, id');
  res.json(rows);
}));

router.get('/wilayas', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT id, code, wilaya_name AS name, home_fee, stopdesk_fee FROM delivery_rates ORDER BY code');
  res.json(rows);
}));

router.post('/cart/validate', asyncHandler(async (req, res) => {
  const entries = Array.isArray(req.body.items) ? req.body.items : [];
  if (!entries.length) throw new HttpError(400, 'Le panier est vide.');
  if (entries.length > 40) throw new HttpError(400, 'Le panier contient trop de lignes.');
  const quantities = new Map();
  for (const entry of entries) {
    const id = Number(entry.part_id);
    const quantity = Number.parseInt(entry.quantity, 10);
    if (!Number.isInteger(id) || id < 1 || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      throw new HttpError(400, 'Une quantité ou une pièce du panier est invalide.');
    }
    quantities.set(id, (quantities.get(id) || 0) + quantity);
  }
  const ids = [...quantities.keys()];
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await pool.query(
    `SELECT p.id AS part_id,p.name,p.price,p.stock,
      (SELECT pi.image_url FROM part_images pi WHERE pi.part_id=p.id ORDER BY pi.id LIMIT 1) AS image_url
     FROM parts p WHERE p.id IN (${placeholders})`, ids
  );
  const byId = new Map(rows.map(row => [Number(row.part_id), row]));
  const errors = [];
  const items = ids.map(id => {
    const requested = quantities.get(id);
    const row = byId.get(id);
    if (!row) {
      errors.push(`La pièce #${id} n'est plus disponible.`);
      return { part_id: id, requested_quantity: requested, available: false, stock: 0 };
    }
    const stock = Number(row.stock);
    if (stock < requested) errors.push(`Stock insuffisant pour ${row.name} : ${stock} unité(s) disponible(s).`);
    return { ...row, price: Number(row.price), stock, requested_quantity: requested, available: stock > 0, within_stock: stock >= requested };
  });
  res.json({ valid: errors.length === 0, items, errors });
}));

router.get('/parts', asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
  const offset = (page - 1) * limit;
  const where = ['1 = 1'];
  const values = [];
  if (req.query.search) {
    where.push('(p.name LIKE ? OR p.description LIKE ? OR b.name LIKE ? OR m.name LIKE ?)');
    const q = `%${String(req.query.search).trim()}%`;
    values.push(q, q, q, q);
  }
  for (const [key, field] of [['brandId','p.brand_id'],['modelId','p.model_id'],['categoryId','p.category_id']]) {
    if (req.query[key]) { where.push(`${field} = ?`); values.push(Number(req.query[key])); }
  }
  if (req.query.new === '1') where.push(IS_NEW_PRODUCT_SQL);
  const bestSellersOnly = req.query.bestSeller === '1';
  if (bestSellersOnly) where.push(IS_BEST_SELLER_SQL);
  if (req.query.lowStock === '1') { where.push('p.stock > 0 AND p.stock <= ?'); values.push(LOW_STOCK_THRESHOLD); }
  const whereSql = where.join(' AND ');
  const orderSql = bestSellersOnly ? BEST_SELLER_ORDER_SQL : RECENT_PARTS_ORDER_SQL;
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM parts p JOIN brands b ON b.id=p.brand_id JOIN phone_models m ON m.id=p.model_id JOIN categories c ON c.id=p.category_id WHERE ${whereSql}`,
    values
  );
  const [rows] = await pool.query(
    `SELECT p.id,p.name,p.slug,p.description,p.price,p.stock,p.is_new,p.is_best_seller,
      b.id AS brand_id,b.name AS brand_name,m.id AS model_id,m.name AS model_name,
      c.id AS category_id,c.name AS category_name,
      (SELECT pi.image_url FROM part_images pi WHERE pi.part_id=p.id ORDER BY pi.id LIMIT 1) AS image_url,
      ${UNITS_SOLD_SQL} AS units_sold,
      ${IS_RECENT_PART_SQL} AS is_recent
     FROM parts p JOIN brands b ON b.id=p.brand_id JOIN phone_models m ON m.id=p.model_id JOIN categories c ON c.id=p.category_id
     WHERE ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`, [...values, limit, offset]
  );
  const items = await Promise.all(rows.map(async row => ({ ...row, image_url: await existingMediaUrl(row.image_url) })));
  res.json({ items, total: countRows[0].total, new_product_days: NEW_PRODUCT_DAYS, page, limit, pages: Math.ceil(countRows[0].total / limit) });
}));

router.get('/parts/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, b.name AS brand_name, m.name AS model_name, c.name AS category_name
     FROM parts p JOIN brands b ON b.id=p.brand_id JOIN phone_models m ON m.id=p.model_id JOIN categories c ON c.id=p.category_id
     WHERE p.id = ? OR p.slug = ? LIMIT 1`, [req.params.id, req.params.id]
  );
  if (!rows.length) throw new HttpError(404, 'Pièce introuvable.');
  const [rawImages] = await pool.query('SELECT id, image_url FROM part_images WHERE part_id = ? ORDER BY id', [rows[0].id]);
  const [rawImages360] = await pool.query('SELECT id, image_url, frame_order FROM part_360_images WHERE part_id = ? ORDER BY frame_order, id', [rows[0].id]);
  // Ne renvoie jamais une URL /uploads/... dont le fichier a disparu du disque (évite « vue 1 sur 1 » cassée).
  const [existingImages, images360, model3dUrl] = await Promise.all([
    filterExistingMedia(rawImages),
    filterExistingMedia(rawImages360),
    existingMediaUrl(rows[0].model_3d_url)
  ]);
  // Une seule photo principale par pièce (comme dans l'admin et sur les cartes catalogue) : même si d'anciennes
  // lignes supplémentaires subsistent dans part_images, la fiche produit n'affiche jamais de 2e photo / vignette.
  const images = existingImages.slice(0, 1);
  res.json({ ...rows[0], model_3d_url: model3dUrl, images, images360 });
}));

router.post('/requests', asyncHandler(async (req, res) => {
  const fullName = String(req.body.full_name || '').trim();
  const partName = String(req.body.part_name || '').trim();
  const phone = String(req.body.phone || '').trim();
  if (!fullName || !partName || !phone) throw new HttpError(400, 'Nom, pièce recherchée et téléphone sont obligatoires.');
  await pool.execute('INSERT INTO product_requests (full_name, part_name, phone) VALUES (?, ?, ?)', [fullName, partName, phone]);
  res.status(201).json({ message: 'Votre demande a bien été envoyée.' });
}));

function normalizePhone(value) {
  return String(value || '').replace(/[\s().-]/g, '');
}

router.post('/orders', asyncHandler(async (req, res) => {
  const { last_name, first_name, phone, delivery_type, wilaya_id, address, items } = req.body;
  if (!String(last_name || '').trim() || !String(first_name || '').trim() || !normalizePhone(phone)) {
    throw new HttpError(400, 'Nom, prénom et numéro de téléphone sont obligatoires.');
  }
  if (!['domicile','stopdesk'].includes(delivery_type)) throw new HttpError(400, 'Type de livraison invalide.');
  if (!wilaya_id || !Number.isInteger(Number(wilaya_id))) throw new HttpError(400, 'Veuillez choisir une wilaya.');
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Le panier est vide.');
  if (delivery_type === 'domicile' && !String(address || '').trim()) throw new HttpError(400, 'L’adresse est obligatoire pour une livraison à domicile.');

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [wilayas] = await connection.execute('SELECT * FROM delivery_rates WHERE id = ? FOR UPDATE', [Number(wilaya_id)]);
    if (!wilayas.length) throw new HttpError(400, 'Wilaya inconnue ou non configurée.');
    const wilaya = wilayas[0];
    const deliveryFee = Number(delivery_type === 'domicile' ? wilaya.home_fee : wilaya.stopdesk_fee);
    if (items.length > 40) throw new HttpError(400, 'Le panier contient trop de lignes.');
    const requestedItems = new Map();
    for (const entry of items) {
      const partId = Number(entry.part_id);
      const quantity = Number.parseInt(entry.quantity, 10);
      if (!Number.isInteger(partId) || partId < 1 || !Number.isInteger(quantity) || quantity < 1) {
        throw new HttpError(400, 'Une quantité ou une pièce du panier est invalide.');
      }
      const combined = (requestedItems.get(partId) || 0) + quantity;
      if (combined > 50) throw new HttpError(400, 'La quantité maximale par pièce est de 50.');
      requestedItems.set(partId, combined);
    }
    let itemsTotal = 0;
    const normalizedItems = [];
    for (const [partId, quantity] of requestedItems) {
      const [parts] = await connection.execute('SELECT id, name, price, stock FROM parts WHERE id = ? FOR UPDATE', [partId]);
      if (!parts.length) throw new HttpError(400, 'Une pièce du panier n’existe plus.');
      const part = parts[0];
      if (part.stock < quantity) throw new HttpError(409, `Stock insuffisant pour ${part.name}.`);
      const unitPrice = Number(part.price);
      itemsTotal += unitPrice * quantity;
      normalizedItems.push({ ...part, quantity, unitPrice });
    }
    const total = itemsTotal + deliveryFee;
    const code = crypto.randomBytes(5).toString('hex').toUpperCase();
    const [orderResult] = await connection.execute(
      `INSERT INTO orders (code_suivi,last_name,first_name,phone,delivery_type,wilaya_id,wilaya_name,address,items_total,delivery_fee,total,status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'nouvelle')`,
      [code, String(last_name).trim(), String(first_name).trim(), normalizePhone(phone), delivery_type, wilaya.id, wilaya.wilaya_name,
       delivery_type === 'domicile' ? String(address).trim() : null, itemsTotal, deliveryFee, total]
    );
    for (const item of normalizedItems) {
      await connection.execute(
        'INSERT INTO order_items (order_id,part_id,part_name,quantity,unit_price,line_total) VALUES (?,?,?,?,?,?)',
        [orderResult.insertId, item.id, item.name, item.quantity, item.unitPrice, item.unitPrice * item.quantity]
      );
      await connection.execute('UPDATE parts SET stock = stock - ? WHERE id = ?', [item.quantity, item.id]);
    }
    await connection.commit();
    const responseOrder = {
      id: orderResult.insertId, code_suivi: code, first_name: String(first_name).trim(), last_name: String(last_name).trim(),
      phone: normalizePhone(phone), delivery_type, wilaya_name: wilaya.wilaya_name,
      items: normalizedItems.map(({ id, name, quantity, unitPrice }) => ({ part_id:id, part_name:name, quantity, unit_price:unitPrice, line_total:unitPrice*quantity })),
      items_total: itemsTotal, delivery_fee: deliveryFee, total, status: 'nouvelle'
    };
    await notifyAdmin(responseOrder);
    res.status(201).json({
      message: 'Commande enregistrée.',
      order: responseOrder
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get('/orders/track', asyncHandler(async (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  const phone = normalizePhone(req.query.telephone);
  if (!code || !phone) throw new HttpError(400, 'Code de suivi et téléphone obligatoires.');
  const [orders] = await pool.execute(
    `SELECT id,code_suivi,first_name,last_name,delivery_type,wilaya_name,address,items_total,delivery_fee,total,status,created_at
     FROM orders WHERE code_suivi = ? AND phone = ? LIMIT 1`, [code, phone]
  );
  if (!orders.length) throw new HttpError(404, 'Aucune commande ne correspond à ces informations.');
  const [items] = await pool.execute('SELECT part_name,quantity,unit_price,line_total FROM order_items WHERE order_id = ?', [orders[0].id]);
  res.json({ ...orders[0], items });
}));

export default router;
