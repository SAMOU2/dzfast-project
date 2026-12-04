// Seuil unique de « stock faible » partagé par le tableau de bord, le filtre admin Pièces et l'API publique.
// Configurable via LOW_STOCK_THRESHOLD dans .env (5 unités par défaut).
const parsedLowStockThreshold = Number(process.env.LOW_STOCK_THRESHOLD);
export const LOW_STOCK_THRESHOLD = Number.isFinite(parsedLowStockThreshold) && parsedLowStockThreshold >= 0
  ? Math.floor(parsedLowStockThreshold)
  : 5;
