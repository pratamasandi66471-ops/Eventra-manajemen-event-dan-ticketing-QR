const crypto = require('crypto');
const { pool } = require('../config/db');
const { isEventEnded } = require('../utils/date');
const { generateQrAssets } = require('./qrService');
const { sendTicketConfirmation } = require('../utils/mailer');
const { createNotification } = require('./notificationService');

const MAX_CODE_RETRIES = 5;

function createTicketCode() {
  return `EVT-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

async function bookTickets({ eventId, user, quantity }) {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
    return { ok: false, message: 'Jumlah tiket harus berupa bilangan bulat antara 1 sampai 10.', redirect: `/events/${eventId}` };
  }

  let connection;
  let committed = false;
  let bookedData = null;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [events] = await connection.query(
      'SELECT * FROM events WHERE id = ? FOR UPDATE',
      [eventId]
    );
    if (!events.length) {
      await connection.rollback();
      return { ok: false, message: 'Event tidak ditemukan.', redirect: '/events' };
    }

    const event = events[0];
    if (!event.is_active) {
      await connection.rollback();
      return { ok: false, message: 'Event ini sedang nonaktif dan pemesanan ditutup.', redirect: `/events/${event.id}` };
    }
    if (isEventEnded(event.event_date)) {
      await connection.rollback();
      return { ok: false, message: 'Pemesanan untuk event yang sudah berakhir telah ditutup.', redirect: `/events/${event.id}` };
    }

    // Decrement kondisional untuk mencegah overselling pada request paralel
    const [quotaUpdate] = await connection.query(
      'UPDATE events SET available_quota = available_quota - ? WHERE id = ? AND available_quota >= ?',
      [qty, event.id, qty]
    );
    if (quotaUpdate.affectedRows !== 1) {
      await connection.rollback();
      return { ok: false, message: 'Kuota tiket tidak mencukupi. Silakan pilih jumlah lain.', redirect: `/events/${event.id}` };
    }

    const totalPrice = Number(event.price) * qty;
    const isFreeTicket = totalPrice === 0;
    let insertId = null;
    let ticketCode = null;
    let qrBuffer = null;

    // Retry jika terjadi collision ticket_code unik (ER_DUP_ENTRY)
    for (let attempt = 1; attempt <= MAX_CODE_RETRIES; attempt += 1) {
      const candidateCode = createTicketCode();
      const assets = isFreeTicket ? await generateQrAssets(candidateCode) : null;
      try {
        const [insertResult] = await connection.query(
          `INSERT INTO tickets
             (ticket_code, event_id, user_id, attendee_name, attendee_email, quantity, total_price,
              status, payment_status, amount, qr_data)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            candidateCode,
            event.id,
            user.id,
            user.name,
            user.email,
            qty,
            totalPrice,
            isFreeTicket ? 'paid' : 'pending',
            isFreeTicket ? 'free' : 'pending',
            isFreeTicket ? 0 : totalPrice,
            isFreeTicket ? assets.qrData : null
          ]
        );
        insertId = insertResult.insertId;
        ticketCode = candidateCode;
        qrBuffer = assets ? assets.qrBuffer : null;
        break;
      } catch (insertError) {
        if (insertError?.code === 'ER_DUP_ENTRY' && attempt < MAX_CODE_RETRIES) {
          continue;
        }
        throw insertError;
      }
    }

    await connection.commit();
    committed = true;

    bookedData = {
      ticketId: insertId,
      ticketCode,
      eventTitle: event.title,
      qrBuffer,
      isFreeTicket
    };
  } catch (error) {
    if (connection && !committed) {
      try { await connection.rollback(); } catch (rollbackErr) { console.error('[bookingService] Rollback gagal:', rollbackErr.message); }
    }
    throw error;
  } finally {
    if (connection) connection.release();
  }

  // Tiket berbayar menunggu webhook Midtrans; email QR hanya dikirim untuk tiket gratis.
  if (bookedData && bookedData.qrBuffer) {
    await sendTicketConfirmation({
      to: user.email,
      attendeeName: user.name,
      eventTitle: bookedData.eventTitle,
      ticketCode: bookedData.ticketCode,
      qrBuffer: bookedData.qrBuffer
    });
  }

  await createNotification({
    userId: user.id,
    type: bookedData.isFreeTicket ? 'success' : 'payment',
    title: bookedData.isFreeTicket ? 'Tiket berhasil diterbitkan' : 'Menunggu pembayaran',
    message: bookedData.isFreeTicket
      ? `Tiket ${bookedData.ticketCode} berhasil diterbitkan.`
      : `Tiket ${bookedData.ticketCode} menunggu pembayaran Midtrans.`,
    linkUrl: `/tickets/${bookedData.ticketId}`
  });

  return {
    ok: true,
    ticketId: bookedData.ticketId,
    ticketCode: bookedData.ticketCode
  };
}

module.exports = { bookTickets, createTicketCode };
