const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function getOrCreateToken(session) {
  if (!session.csrfToken || typeof session.csrfToken !== 'string' || session.csrfToken.length < 32) {
    session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return session.csrfToken;
}

function isTokenMatch(expected, received) {
  if (typeof expected !== 'string' || typeof received !== 'string') return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(received, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Menyediakan res.locals.csrfToken untuk setiap template EJS dan memverifikasi
 * token CSRF pada seluruh request yang mengubah state (POST/PUT/PATCH/DELETE).
 */
function csrfProtection(req, res, next) {
  if (!req.session) {
    return next(new Error('Session middleware harus dimuat sebelum CSRF protection.'));
  }

  if (
    req.method === 'POST' &&
    (req.originalUrl || req.url).split('?')[0] === '/api/payments/midtrans/notification'
  ) {
    return next();
  }

  const token = getOrCreateToken(req.session);
  res.locals.csrfToken = token;

  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const submittedToken =
    (req.body && req.body._csrf) ||
    req.get('x-csrf-token') ||
    (req.query && req.query._csrf) ||
    '';

  if (isTokenMatch(token, String(submittedToken))) {
    return next();
  }

  const isJson =
    req.is('application/json') ||
    req.xhr ||
    String(req.get('accept') || '').includes('application/json');

  if (isJson) {
    return res.status(403).json({
      result: 'invalid',
      note: 'Token keamanan (CSRF) tidak valid atau sesi telah kedaluwarsa. Muat ulang halaman dan coba lagi.'
    });
  }

  req.flash('error', 'Permintaan ditolak karena token keamanan tidak valid. Silakan coba kembali.');
  return res.status(403).redirect(resolveSafeRedirect(req));
}

function resolveSafeRedirect(req) {
  const referer = String(req.get('referer') || '');
  if (!referer) return '/events';
  try {
    const parsed = new URL(referer);
    const currentHost = req.get('host');
    if (parsed.host === currentHost && parsed.pathname.startsWith('/') && !parsed.pathname.startsWith('//')) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    if (referer.startsWith('/') && !referer.startsWith('//')) {
      return referer;
    }
  }
  return '/events';
}

module.exports = { csrfProtection, isTokenMatch, resolveSafeRedirect };
