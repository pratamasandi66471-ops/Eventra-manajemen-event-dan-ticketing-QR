const { pool } = require('../config/db');
const { getTicketStatusLabel } = require('../utils/eventMeta');
const { createNotification } = require('./notificationService');

async function validateAndCheckIn({ ticketCode, scannedBy }) {
  const code = String(ticketCode || '').trim().toUpperCase().slice(0, 40);
  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = code
      ? await connection.query(
          `SELECT t.id, t.ticket_code, t.user_id, t.attendee_name, t.quantity, t.status, t.checked_in_at, e.title AS event_title
           FROM tickets t
           JOIN events e ON e.id = t.event_id
           WHERE t.ticket_code = ?
           FOR UPDATE`,
          [code]
        )
      : [[]];

    let result = 'invalid';
    let ticket = null;
    let note = code ? 'Kode tiket tidak ditemukan atau tidak valid.' : 'Kode tiket wajib diisi.';

    if (rows.length) {
      ticket = rows[0];
      if (ticket.status === 'checked_in') {
        result = 'duplicate';
        note = 'Tiket ini sudah pernah digunakan untuk check-in.';
      } else if (ticket.status !== 'paid') {
        result = 'invalid';
        note = `Tiket berstatus "${getTicketStatusLabel(ticket.status)}" dan tidak dapat digunakan untuk check-in.`;
      } else {
        const [updateResult] = await connection.query(
          `UPDATE tickets
           SET status = 'checked_in', checked_in_at = NOW()
           WHERE id = ? AND status = 'paid'`,
          [ticket.id]
        );
        if (updateResult.affectedRows === 1) {
          result = 'success';
          note = 'Check-in berhasil. Peserta diizinkan masuk.';
        } else {
          result = 'duplicate';
          note = 'Tiket baru saja divalidasi oleh petugas lain.';
        }
      }
    }

    await connection.query(
      `INSERT INTO check_in_logs (ticket_id, scanned_by, attempted_code, result, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [ticket ? ticket.id : null, scannedBy, code || null, result, note]
    );

    await connection.commit();

    if (result === 'success' && ticket) {
      await createNotification({
        userId: ticket.user_id,
        type: 'checkin',
        title: 'Check-in berhasil',
        message: `Check-in tiket ${ticket.ticket_code} berhasil.`,
        linkUrl: `/tickets/${ticket.id}`
      });
    }

    return {
      result,
      note,
      ticket: ticket
        ? {
            code: ticket.ticket_code,
            attendee: ticket.attendee_name,
            event: ticket.event_title,
            quantity: ticket.quantity,
            statusLabel: result === 'success' ? 'Sudah Check-in' : getTicketStatusLabel(ticket.status)
          }
        : null
    };
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackErr) { console.error('[checkinService] Rollback gagal:', rollbackErr.message); }
    }
    throw error;
  } finally {
    if (connection) connection.release();
  }
}

async function getRecentLogs(limit = 10) {
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 10));
  const [rows] = await pool.query(
    `SELECT
       l.id,
       l.result,
       l.notes,
       l.scan_time,
       l.attempted_code,
       t.ticket_code,
       t.attendee_name,
       e.title AS event_title,
       u.name AS staff_name
     FROM check_in_logs l
     LEFT JOIN tickets t ON t.id = l.ticket_id
     LEFT JOIN events e ON e.id = t.event_id
     JOIN users u ON u.id = l.scanned_by
     ORDER BY l.scan_time DESC, l.id DESC
     LIMIT ?`,
    [safeLimit]
  );
  return rows;
}

module.exports = { validateAndCheckIn, getRecentLogs };
