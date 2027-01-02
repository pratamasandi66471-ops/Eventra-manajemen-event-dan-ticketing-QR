const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { getUnreadCount } = require('../services/notificationService');

exports.index = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, email, role, auth_provider, avatar_url,
              password_hash IS NOT NULL AS has_password
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [req.session.user.id]
    );
    if (!rows.length) {
      req.flash('error', 'Profil tidak ditemukan.');
      return res.redirect('/events');
    }

    const [ticketRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM tickets
       WHERE user_id = ? AND status IN ('paid', 'pending')`,
      [req.session.user.id]
    );
    const unreadCount = await getUnreadCount(req.session.user.id);
    const user = rows[0];

    return res.render('profile/index', {
      title: 'Profil Saya',
      profile: user,
      activeTicketCount: Number(ticketRows[0]?.total) || 0,
      unreadCount
    });
  } catch (error) {
    return next(error);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const name = req.body.name.trim();
    await pool.query('UPDATE users SET name = ? WHERE id = ?', [name, req.session.user.id]);
    req.session.user.name = name;
    req.flash('success', 'Profil berhasil diperbarui.');
    return res.redirect('/profile');
  } catch (error) {
    return next(error);
  }
};

exports.updatePassword = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT auth_provider, password_hash FROM users WHERE id = ? LIMIT 1',
      [req.session.user.id]
    );
    const user = rows[0];
    if (!user || user.auth_provider !== 'local' || !user.password_hash) {
      req.flash('error', 'Kata sandi dikelola oleh provider OAuth akun Anda.');
      return res.redirect('/profile');
    }

    const valid = await bcrypt.compare(req.body.current_password, user.password_hash);
    if (!valid) {
      req.flash('error', 'Kata sandi saat ini tidak sesuai.');
      return res.redirect('/profile');
    }

    const passwordHash = await bcrypt.hash(req.body.new_password, 12);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, req.session.user.id]);
    req.flash('success', 'Kata sandi berhasil diperbarui.');
    return res.redirect('/profile');
  } catch (error) {
    return next(error);
  }
};
