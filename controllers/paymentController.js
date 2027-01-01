const { pool } = require('../config/db');
const {
  createSnapTransaction,
  verifySignature,
  applyMidtransStatusToTicket
} = require('../services/midtransService');
const { getBaseUrl } = require('../utils/baseUrl');

exports.createMidtransPayment = async (req, res, next) => {
  try {
    const ticketId = Number(req.params.ticketId);
    const [rows] = await pool.query(
      `SELECT t.*, e.title AS event_title, e.price AS event_price, e.id AS event_id
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       WHERE t.id = ? AND t.user_id = ?
       LIMIT 1`,
      [ticketId, req.session.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ result: 'invalid', note: 'Tiket tidak ditemukan.' });
    }

    const ticket = rows[0];
    const amount = Number(ticket.event_price) * Number(ticket.quantity);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ result: 'invalid', note: 'Event ini bukan tiket berbayar.' });
    }

    const event = {
      id: ticket.event_id,
      title: ticket.event_title
    };
    const transaction = await createSnapTransaction({
      ticket: { ...ticket, total_price: amount },
      event,
      user: req.session.user,
      appUrl: getBaseUrl(req)
    });

    await pool.query(
      `UPDATE tickets
       SET payment_status = 'pending',
           amount = ?,
           payment_order_id = ?,
           snap_token = ?,
           status = 'pending'
       WHERE id = ?`,
      [amount, transaction.orderId, transaction.snapToken, ticket.id]
    );

    return res.json({
      result: 'ok',
      order_id: transaction.orderId,
      snap_token: transaction.snapToken,
      redirect_url: transaction.redirectUrl
    });
  } catch (error) {
    return next(error);
  }
};

exports.midtransNotification = async (req, res, next) => {
  try {
    const notification = req.body;
    const signatureValid = verifySignature(notification);
    console.log('[midtrans-webhook]', {
      order_id: notification?.order_id,
      transaction_status: notification?.transaction_status,
      signature_valid: signatureValid
    });
    if (!signatureValid) {
      return res.status(401).json({ result: 'invalid', note: 'Signature key tidak valid.' });
    }

    const orderId = String(notification.order_id || '');
    const result = await applyMidtransStatusToTicket(orderId, notification);
    console.log('[midtrans-webhook]', { order_id: orderId, result });
    return res.json({ result: 'ok', order_id: orderId, update: result });
  } catch (error) {
    return next(error);
  }
};
