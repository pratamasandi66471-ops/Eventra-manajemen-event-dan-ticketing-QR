const { pool } = require('../config/db');
const { bookTickets } = require('../services/bookingService');
const { ensureValidTicketQr, isValidQrDataUrl } = require('../services/qrService');
const { getTicketStatusLabel } = require('../utils/eventMeta');
const {
  applyMidtransStatusToTicket,
  syncMidtransStatus
} = require('../services/midtransService');

exports.myTickets = async (req, res, next) => {
  try {
    const [tickets] = await pool.query(
      `SELECT t.*, e.title AS event_title, e.event_date, e.location, e.banner_url, e.id AS event_id
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       WHERE t.user_id = ?
       ORDER BY t.purchased_at DESC`,
      [req.session.user.id]
    );

    const formatted = tickets.map((t) => ({
      ...t,
      statusLabel: getTicketStatusLabel(t.status)
    }));

    return res.render('tickets/index', {
      title: 'Tiket Saya',
      tickets: formatted
    });
  } catch (error) {
    return next(error);
  }
};

exports.book = async (req, res, next) => {
  try {
    const result = await bookTickets({
      eventId: Number(req.params.eventId),
      user: req.session.user,
      quantity: Number(req.body.quantity)
    });

    if (!result.ok) {
      req.flash('error', result.message);
      return res.redirect(result.redirect);
    }

    req.flash('success', `Pemesanan tiket berhasil. Kode tiket: ${result.ticketCode}`);
    return res.redirect(`/tickets/${result.ticketId}`);
  } catch (error) {
    return next(error);
  }
};

exports.show = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.*, e.title AS event_title, e.event_date, e.location, e.category
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       WHERE t.id = ? AND (t.user_id = ? OR ? IN ('admin', 'staff'))`,
      [Number(req.params.id), req.session.user.id, req.session.user.role]
    );

    if (!rows.length) {
      return res.status(404).render('error', {
        title: 'Tiket tidak ditemukan',
        statusCode: 404,
        message: 'Tiket tidak tersedia atau Anda tidak memiliki akses ke tiket ini.'
      });
    }

    const rawTicket = rows[0];
    if (
      rawTicket.payment_status === 'pending' &&
      rawTicket.payment_order_id
    ) {
      try {
        const statusPayload = await syncMidtransStatus(rawTicket.payment_order_id);
        await applyMidtransStatusToTicket(rawTicket.payment_order_id, statusPayload);
      } catch (error) {
        console.warn('[midtrans-sync]', {
          order_id: rawTicket.payment_order_id,
          message: error.message
        });
      }
    }

    const [syncedRows] = await pool.query(
      'SELECT t.*, e.title AS event_title, e.event_date, e.location, e.category FROM tickets t JOIN events e ON e.id = t.event_id WHERE t.id = ? LIMIT 1',
      [rawTicket.id]
    );
    const ticketRow = syncedRows[0] || rawTicket;
    const effectiveStatus =
      Number(ticketRow.total_price) > 0 && ticketRow.payment_status === 'pending'
        ? 'pending'
        : ticketRow.status;
    const ticket =
      effectiveStatus === 'paid'
        ? await ensureValidTicketQr(pool, ticketRow)
        : ticketRow;
    const isPaidTicket =
      Number(ticket.total_price) > 0 &&
      ticket.status === 'paid' &&
      ticket.payment_status === 'paid';
    const isFreeTicket =
      Number(ticket.total_price) === 0 &&
      ticket.status === 'paid' &&
      ticket.payment_status === 'free';
    const role = req.session.user.role;
    const backLink =
      role === 'participant'
        ? { href: '/tickets', label: 'Kembali ke Tiket Saya' }
        : { href: '/checkin', label: 'Kembali ke Scanner Check-in' };

    return res.render('tickets/show', {
      title: `Tiket ${ticket.ticket_code}`,
      ticket: {
        ...ticket,
        status: effectiveStatus,
        statusLabel: getTicketStatusLabel(effectiveStatus),
        hasValidQr: (isPaidTicket || isFreeTicket) && isValidQrDataUrl(ticket.qr_data)
      },
      backLink
    });
  } catch (error) {
    return next(error);
  }
};
