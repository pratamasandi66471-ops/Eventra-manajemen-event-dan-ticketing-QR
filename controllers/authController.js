const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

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

exports.logout = (req, res, next) => {
  req.session.destroy((destroyErr) => {
    if (destroyErr) return next(destroyErr);
    res.clearCookie('eventra.sid');
    return res.redirect('/events');
  });
};
