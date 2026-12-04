export function notFound(_req, res) {
  res.status(404).json({ message: 'Ressource introuvable.' });
}

export function errorHandler(err, _req, res, _next) {
  const status = Number(err.status || err.statusCode || 500);
  if (status >= 500) console.error(err);
  res.status(status).json({
    message: status >= 500 ? 'Une erreur serveur est survenue.' : err.message,
    ...(process.env.NODE_ENV !== 'production' && status >= 500 ? { detail: err.message } : {})
  });
}
