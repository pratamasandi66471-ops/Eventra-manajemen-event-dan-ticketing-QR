const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { pool } = require('../config/db');
const { createNotification } = require('../services/notificationService');
const {
  getProviderConfig,
  buildAuthUrl,
  exchangeCodeAndFetchProfile,
  findOrCreateOAuthUser,
  providerLabel,
  resolveAppOrigin
} = require('../services/oauthService');

exports.loginForm = (req, res) => {
  res.render('auth/login', {
    title: 'Masuk Akun',
    showDemoHint: process.env.NODE_ENV !== 'production'
  });
};

exports.registerForm = (req, res) => {
  res.render('auth/register', { title: 'Buat Akun' });
};

exports.register = async (req, res, next) => {
  try {
    const name = req.body.name.trim();
    const email = req.body.email.trim().toLowerCase();

    const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (exists.length) {
      req.flash('error', 'Email tersebut sudah terdaftar. Silakan masuk atau gunakan email lain.');
      return res.redirect('/auth/register');
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const [result] = await pool.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'participant')",
      [name, email, passwordHash]
    );
    await createNotification({
      userId: result.insertId,
      type: 'success',
      title: 'Selamat datang di Eventra',
      message: 'Akun Anda berhasil dibuat. Mulai jelajahi event dan pesan tiket.',
      linkUrl: '/events'
    });

    req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.user = {
        id: result.insertId,
        name,
        email,
        role: 'participant'
      };
      req.flash('success', 'Akun berhasil dibuat. Selamat datang di Eventra.');
      return res.redirect('/events');
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      req.flash('error', 'Email tersebut sudah terdaftar. Silakan masuk atau gunakan email lain.');
      return res.redirect('/auth/register');
    }
    return next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const email = req.body.email.trim().toLowerCase();
    const [rows] = await pool.query(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = ?',
      [email]
    );

    if (!rows.length || !(await bcrypt.compare(req.body.password, rows[0].password_hash))) {
      req.flash('error', 'Email atau kata sandi tidak sesuai.');
      return res.redirect('/auth/login');
    }

    const user = rows[0];
    req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      };
      req.flash('success', `Selamat datang kembali, ${user.name}.`);
      return res.redirect('/events');
    });
  } catch (error) {
    return next(error);
  }
};

exports.oauthStart = (req, res) => {
  const provider = req.params.provider;
  const appOrigin = resolveAppOrigin(req);
  const config = getProviderConfig(provider, appOrigin);

  if (!config || !config.clientId || !config.clientSecret) {
    req.flash('error', `Login dengan ${providerLabel(provider)} belum dikonfigurasi pada server.`);
    return res.redirect('/auth/login');
  }

  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = {
    state,
    provider,
    redirectUri: config.callbackUrl,
    createdAt: Date.now()
  };
  return res.redirect(buildAuthUrl(provider, state, appOrigin));
};

exports.oauthCallback = async (req, res, next) => {
  const provider = req.params.provider;
  const label = providerLabel(provider);

  if (req.query.error) {
    req.flash('error', `Login dengan ${label} dibatalkan atau tidak berhasil.`);
    delete req.session.oauthState;
    return res.redirect('/auth/login');
  }

  const savedState = req.session.oauthState;
  const receivedState = typeof req.query.state === 'string' ? req.query.state : '';
  const isExpired =
    !savedState ||
    typeof savedState.createdAt !== 'number' ||
    Date.now() - savedState.createdAt > 10 * 60 * 1000;
  const validState =
    savedState &&
    savedState.provider === provider &&
    typeof savedState.state === 'string' &&
    !isExpired &&
    Buffer.from(savedState.state).length === Buffer.from(receivedState).length &&
    crypto.timingSafeEqual(Buffer.from(savedState.state), Buffer.from(receivedState));

  delete req.session.oauthState;

  if (!validState) {
    req.flash('error', 'Permintaan login OAuth tidak valid atau telah kedaluwarsa.');
    return res.redirect('/auth/login');
  }

  try {
    const profile = await exchangeCodeAndFetchProfile(
      provider,
      req.query.code,
      savedState.redirectUri
    );
    const user = await findOrCreateOAuthUser(profile);

    req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url
      };
      req.flash('success', `Berhasil masuk dengan ${label}.`);
      return res.redirect('/events');
    });
  } catch (error) {
    if (error?.message?.includes('belum dikonfigurasi pada server')) {
      req.flash('error', error.message);
      return res.redirect('/auth/login');
    }
    if (
      error?.message?.includes('tidak dapat ditautkan otomatis') ||
      error?.message?.includes('tidak menyediakan identitas')
    ) {
      req.flash('error', error.message);
      return res.redirect('/auth/login');
    }
    return next(error);
  }
};

exports.logout = (req, res, next) => {
  req.session.destroy((destroyErr) => {
    if (destroyErr) return next(destroyErr);
    res.clearCookie('eventra.sid');
    return res.redirect('/events');
  });
};
