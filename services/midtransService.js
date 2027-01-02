const crypto = require('crypto');
const { getBaseUrl } = require('../utils/baseUrl');
const { pool } = require('../config/db');
const { generateQrAssets } = require('./qrService');
const { sendTicketConfirmation } = require('../utils/mailer');
const { createNotification } = require('./notificationService');

function isProduction() {
  return String(process.env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true';
}

function getSnapUrl() {
  return isProduction()
    ? 'https://app.midtrans.com/snap/v1/transactions'
    : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
}

function getMidtransConfig() {
  return {
    isProduction: isProduction(),
    merchantId: process.env.MIDTRANS_MERCHANT_ID || '',
    clientKey: process.env.MIDTRANS_CLIENT_KEY || '',
    serverKey: process.env.MIDTRANS_SERVER_KEY || ''
  };
}

function createOrderId(ticketCode) {
  const suffix = crypto.randomBytes(6).toString('hex').toUpperCase();
  const normalizedCode = String(ticketCode || '').replace(/^EVT-/, '');
  return `EVT-${normalizedCode}-${suffix}`.slice(0, 100);
}

function verifySignature(notification, serverKey = process.env.MIDTRANS_SERVER_KEY) {
  const orderId = String(notification?.order_id || '');
  const statusCode = String(notification?.status_code || '');
  const grossAmount = String(notification?.gross_amount || '');
  const receivedSignature = String(notification?.signature_key || '');

  if (!serverKey || !orderId || !statusCode || !grossAmount || !receivedSignature) {
    return false;
  }

  const expectedSignature = crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex');
  const expectedBuffer = Buffer.from(expectedSignature);
  const receivedBuffer = Buffer.from(receivedSignature);

  if (expectedBuffer.length !== receivedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

async function createSnapTransaction({ ticket, event, user, appUrl = getBaseUrl() }) {
  const config = getMidtransConfig();
  if (!config.serverKey || !config.clientKey || !config.merchantId) {
    const error = new Error('Midtrans belum dikonfigurasi pada server.');
    error.statusCode = 503;
    throw error;
  }

  const callbackUrl = appUrl ? `${appUrl}/tickets/${ticket.id}` : '';
  const amount = Number(ticket.total_price);
  if (!Number.isFinite(amount) || amount <= 0) {
    const error = new Error('Nominal pembayaran tiket tidak valid.');
    error.statusCode = 400;
    throw error;
  }

  const orderId = createOrderId(ticket.ticket_code);
  const payload = {
    transaction_details: {
      order_id: orderId,
      gross_amount: Math.round(amount)
    },
    customer_details: {
      first_name: user.name,
      email: user.email
    },
    item_details: [
      {
        id: `EVENT-${event.id}`,
        price: Math.round(amount),
        quantity: 1,
        name: event.title.slice(0, 50)
      }
    ],
    metadata: {
      merchant_id: config.merchantId
    },
    callbacks: {
      finish: callbackUrl
    }
  };

  const response = await fetch(getSnapUrl(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${Buffer.from(`${config.serverKey}:`).toString('base64')}`
    },
    body: JSON.stringify(payload)
  });

  let result;
  try {
    result = await response.json();
  } catch {
    const error = new Error('Respons Midtrans tidak valid.');
    error.statusCode = 502;
    throw error;
  }

  if (!response.ok || !result.token) {
    const error = new Error(result.error_messages?.join(', ') || result.message || 'Gagal membuat transaksi Midtrans.');
    error.statusCode = response.status === 401 || response.status === 403 ? 502 : response.status;
    throw error;
  }

  return {
    orderId,
    snapToken: result.token,
    redirectUrl: result.redirect_url || null
  };
}

async function applyMidtransStatusToTicket(orderId, payload) {
  const normalizedOrderId = String(orderId || '').trim();
  if (!normalizedOrderId) {
    return { updated: false, reason: 'missing-order-id' };
  }

  const transactionStatus = String(payload?.transaction_status || '').trim();
  const fraudStatus = String(payload?.fraud_status || '').trim();
  const paymentType = payload?.payment_type ? String(payload.payment_type) : null;
  let paymentStatus = null;
  let ticketStatus = null;

  if (transactionStatus === 'settlement' || (transactionStatus === 'capture' && fraudStatus === 'accept')) {
    paymentStatus = 'paid';
    ticketStatus = 'paid';
  } else if (transactionStatus === 'expire') {
    paymentStatus = 'expired';
    ticketStatus = 'cancelled';
  } else if (transactionStatus === 'cancel' || transactionStatus === 'deny') {
    paymentStatus = 'failed';
    ticketStatus = 'cancelled';
  } else if (transactionStatus === 'pending') {
    paymentStatus = 'pending';
    ticketStatus = 'pending';
  } else {
    return { updated: false, reason: 'unsupported-status' };
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT t.*, e.title AS event_title
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       WHERE t.payment_order_id = ?
       LIMIT 1
       FOR UPDATE`,
      [normalizedOrderId]
    );

    if (!rows.length) {
      await connection.rollback();
      return { updated: false, reason: 'ticket-not-found' };
    }

    const ticket = rows[0];
    const shouldGenerateQr =
      paymentStatus === 'paid' &&
      (!ticket.qr_data || !String(ticket.qr_data).trim());
    const assets = shouldGenerateQr ? await generateQrAssets(ticket.ticket_code) : null;

    await connection.query(
      `UPDATE tickets
       SET status = ?,
           payment_status = ?,
           payment_method = COALESCE(?, payment_method),
           paid_at = CASE
             WHEN ? = 'paid' THEN COALESCE(paid_at, NOW())
             ELSE paid_at
           END,
           qr_data = CASE
             WHEN ? IS NOT NULL THEN ?
             ELSE qr_data
           END
       WHERE payment_order_id = ?`,
      [
        ticketStatus,
        paymentStatus,
        paymentType,
        paymentStatus,
        assets ? assets.qrData : null,
        assets ? assets.qrData : null,
        normalizedOrderId
      ]
    );

    await connection.commit();

    if (paymentStatus === 'paid' && ticket.status !== 'paid' && assets) {
      await sendTicketConfirmation({
        to: ticket.attendee_email,
        attendeeName: ticket.attendee_name,
        eventTitle: ticket.event_title,
        ticketCode: ticket.ticket_code,
        qrBuffer: assets.qrBuffer
      });
      await createNotification({
        userId: ticket.user_id,
        type: 'payment',
        title: 'Pembayaran berhasil',
        message: 'Pembayaran berhasil! QR tiket sudah aktif.',
        linkUrl: `/tickets/${ticket.id}`
      });
    }

    if (
      ticket.status !== 'cancelled' &&
      (paymentStatus === 'expired' || paymentStatus === 'failed')
    ) {
      await createNotification({
        userId: ticket.user_id,
        type: 'warning',
        title: paymentStatus === 'expired' ? 'Pembayaran kedaluwarsa' : 'Pembayaran gagal',
        message: paymentStatus === 'expired'
          ? 'Pembayaran tiket telah kedaluwarsa.'
          : 'Pembayaran tiket gagal atau dibatalkan.',
        linkUrl: `/tickets/${ticket.id}`
      });
    }

    return { updated: true, paymentStatus, ticketStatus };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function syncMidtransStatus(orderId) {
  const config = getMidtransConfig();
  if (!config.serverKey || !orderId) return null;

  const baseUrl = config.isProduction
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
  const response = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Basic ${Buffer.from(`${config.serverKey}:`).toString('base64')}`
    }
  });

  if (!response.ok) {
    const error = new Error(`Midtrans status API gagal: ${response.status}`);
    error.statusCode = response.status;
    throw error;
  }
  return response.json();
}

module.exports = {
  createSnapTransaction,
  verifySignature,
  createOrderId,
  getMidtransConfig,
  applyMidtransStatusToTicket,
  syncMidtransStatus
};
