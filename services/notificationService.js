const { pool } = require('../config/db');

async function createNotification({ userId, type = 'info', title, message, linkUrl = null }) {
  try {
    if (!userId || !title || !message) return null;
    const [result] = await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, link_url)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, type, title, message, linkUrl]
    );
    return result.insertId;
  } catch (error) {
    console.warn('[notification] Gagal membuat notifikasi:', error.message);
    return null;
  }
}

async function getUserNotifications(userId, { filter = 'all', limit = 20 } = {}) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const where = filter === 'unread'
    ? 'WHERE user_id = ? AND is_read = 0'
    : 'WHERE user_id = ?';
  const [rows] = await pool.query(
    `SELECT id, user_id, type, title, message, link_url, is_read, created_at
     FROM notifications
     ${where}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [userId, safeLimit]
  );
  return rows;
}

async function getUnreadCount(userId) {
  const [rows] = await pool.query(
    'SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND is_read = 0',
    [userId]
  );
  return Number(rows[0]?.total) || 0;
}

async function markAsRead(notificationId, userId) {
  const [result] = await pool.query(
    'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
    [notificationId, userId]
  );
  return result.affectedRows === 1;
}

async function markAllAsRead(userId) {
  const [result] = await pool.query(
    'UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0',
    [userId]
  );
  return result.affectedRows;
}

module.exports = {
  createNotification,
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead
};
