const { pool } = require('../config/db');
const { bookTickets } = require('../services/bookingService');
const { ensureValidTicketQr, isValidQrDataUrl } = require('../services/qrService');
const { getTicketStatusLabel } = require('../utils/eventMeta');

exports.myTickets = async (req, res, next) => {
  try {
    const [tickets] = await pool.query(
      `SELECT t.*, e.title AS event_title, e.event_date, e.location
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

    const ticket = await ensureValidTicketQr(pool, rows[0]);
    const role = req.session.user.role;
    const backLink =
      role === 'participant'
        ? { href: '/tickets', label: 'Kembali ke Tiket Saya' }
        : { href: '/checkin', label: 'Kembali ke Scanner Check-in' };

    return res.render('tickets/show', {
      title: `Tiket ${ticket.ticket_code}`,
      ticket: {
        ...ticket,
        statusLabel: getTicketStatusLabel(ticket.status),
        hasValidQr: ticket.status === 'paid' && isValidQrDataUrl(ticket.qr_data)
      },
      backLink
    });
  } catch (error) {
    return next(error);
  }
};
