export function notFound(_req, res) {
  res.status(404).json({ message: 'Ressource introuvable.' });
}

export function errorHandler(err, _req, res, _next) {
  let status = Number(err.status || err.statusCode || 500);
  let message = err.message;
  // Les erreurs Multer (taille > limite, champ inattendu...) ne portent pas err.status : ne pas les renvoyer en 500 générique.
  if (err?.name === 'MulterError') {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE'
      ? "L'image est trop volumineuse : respectez la taille maximale autorisée (5 Mo pour une bannière ou une pièce, 2 Mo pour un logo)."
      : "Envoi de l'image refusé : un seul fichier JPG, PNG ou WebP est autorisé dans le champ prévu.";
  }
  if (status >= 500) console.error(err);
  res.status(status).json({
    message: status >= 500 ? 'Une erreur serveur est survenue.' : message,
    ...(process.env.NODE_ENV !== 'production' && status >= 500 ? { detail: err.message } : {})
  });
}
