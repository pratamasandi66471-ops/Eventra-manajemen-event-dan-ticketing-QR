function notFoundHandler(req, res) {
  const isJson =
    req.is('application/json') ||
    req.xhr ||
    String(req.get('accept') || '').includes('application/json');

  if (isJson) {
    return res.status(404).json({ result: 'invalid', note: 'Endpoint tidak ditemukan.' });
  }

  return res.status(404).render('error', {
    title: 'Halaman tidak ditemukan',
    statusCode: 404,
    message: 'Halaman yang Anda cari tidak tersedia atau telah dipindahkan.'
  });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = Number(error?.statusCode || error?.status) || 500;
  const isProduction = process.env.NODE_ENV === 'production';

  console.error('[error]', {
    method: req.method,
    path: req.originalUrl,
    status: statusCode,
    code: error?.code || null,
    message: error?.message || String(error)
  });

  const isJson =
    req.is('application/json') ||
    req.xhr ||
    String(req.get('accept') || '').includes('application/json');

  const safeMessage =
    statusCode < 500 && error?.expose
      ? error.message
      : isProduction
        ? 'Permintaan tidak dapat diproses saat ini. Silakan coba kembali.'
        : 'Terjadi kesalahan pada server. Periksa log terminal untuk detail teknis.';

  if (isJson) {
    return res.status(statusCode).json({ result: 'invalid', note: safeMessage });
  }

  return res.status(statusCode).render('error', {
    title: statusCode === 404 ? 'Halaman tidak ditemukan' : 'Terjadi kesalahan',
    statusCode,
    message: safeMessage
  });
}

module.exports = { notFoundHandler, errorHandler };
