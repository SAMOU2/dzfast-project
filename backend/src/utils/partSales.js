import { NEW_PRODUCT_DAYS } from '../config/constants.js';

// Définition unique des « meilleures ventes », partagée par l'accueil, le catalogue et l'admin :
// une pièce est une meilleure vente si elle a été commandée au moins une fois (hors commandes annulées)
// OU si l'administrateur l'a mise en avant manuellement (« Meilleure vente »).
// Sous-requête corrélée sur l'alias `p` (parts) : utilisable en SELECT, WHERE et ORDER BY sans GROUP BY.
export const UNITS_SOLD_SQL = `(
  SELECT COALESCE(SUM(oi.quantity), 0)
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  WHERE oi.part_id = p.id AND o.status <> 'annulee'
)`;

export const IS_BEST_SELLER_SQL = `(p.is_best_seller = 1 OR ${UNITS_SOLD_SQL} > 0)`;

export const BEST_SELLER_ORDER_SQL = 'units_sold DESC, p.is_best_seller DESC, p.created_at DESC, p.id DESC';
export const RECENT_PARTS_ORDER_SQL = 'p.created_at DESC, p.id DESC';

// Définition unique des « nouveautés » : ajoutée depuis moins de NEW_PRODUCT_DAYS jours (automatique)
// OU épinglée manuellement (`is_new = 1`, conservée au-delà de la fenêtre).
// NEW_PRODUCT_DAYS est un entier validé côté serveur (0..3650) : aucun paramètre utilisateur interpolé.
export const IS_RECENT_PART_SQL = `(p.created_at >= DATE_SUB(NOW(), INTERVAL ${NEW_PRODUCT_DAYS} DAY))`;
export const IS_NEW_PRODUCT_SQL = `(p.is_new = 1 OR ${IS_RECENT_PART_SQL})`;
