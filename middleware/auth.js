function requireAuth(req, res, next) {
  if (!req.session?.user) {
    if (req.is('application/json') || req.xhr || String(req.get('accept') || '').includes('application/json')) {
      return res.status(401).json({ result: 'invalid', note: 'Sesi berakhir. Silakan masuk kembali.' });
    }
    req.flash('error', 'Silakan masuk terlebih dahulu.');
    return res.redirect('/auth/login');
  }
  return next();
}

function allowRoles(...roles) {
  return (req, res, next) => {
    const isJson = req.is('application/json') || req.xhr || String(req.get('accept') || '').includes('application/json');
    if (!req.session?.user) {
      if (isJson) {
        return res.status(401).json({ result: 'invalid', note: 'Sesi berakhir. Silakan masuk kembali.' });
      }
      req.flash('error', 'Silakan masuk terlebih dahulu.');
      return res.redirect('/auth/login');
    }
    if (!roles.includes(req.session.user.role)) {
      if (isJson) {
        return res.status(403).json({ result: 'invalid', note: 'Anda tidak memiliki izin untuk aksi ini.' });
      }
      req.flash('error', 'Anda tidak memiliki akses ke halaman tersebut.');
      return res.redirect('/events');
    }
    return next();
  };
}

function redirectIfAuthenticated(req, res, next) {
  if (req.session?.user) {
    return res.redirect('/events');
  }
  return next();
}

module.exports = { requireAuth, allowRoles, redirectIfAuthenticated };
