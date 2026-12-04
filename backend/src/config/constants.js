// Seuil unique de « stock faible » partagé par le tableau de bord, le filtre admin Pièces et l'API publique.
// Configurable via LOW_STOCK_THRESHOLD dans .env (5 unités par défaut).
const parsedLowStockThreshold = Number(process.env.LOW_STOCK_THRESHOLD);
export const LOW_STOCK_THRESHOLD = Number.isFinite(parsedLowStockThreshold) && parsedLowStockThreshold >= 0
  ? Math.floor(parsedLowStockThreshold)
  : 5;

// Durée pendant laquelle une pièce ajoutée est automatiquement une « nouveauté » (en jours, défaut : 30).
// Au-delà, elle reste dans « Nouveaux produits » uniquement si `is_new = 1` (épinglée manuellement).
const parsedNewProductDays = Number(process.env.NEW_PRODUCT_DAYS);
export const NEW_PRODUCT_DAYS = Number.isFinite(parsedNewProductDays) && parsedNewProductDays >= 0
  ? Math.min(3650, Math.floor(parsedNewProductDays))
  : 30;
