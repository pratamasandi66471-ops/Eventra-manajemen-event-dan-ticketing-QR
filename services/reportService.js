const { pool } = require('../config/db');
const { isValidDateOnly } = require('../utils/date');

function buildFilter(query) {
  const eventId = String(query.event_id || '').trim();
  const from = String(query.from || '').trim();
  const to = String(query.to || '').trim();
  const conditions = ["t.status IN ('paid', 'checked_in')"];
  const params = [];

  if (eventId && /^\d+$/.test(eventId)) {
    conditions.push('t.event_id = ?');
    params.push(Number(eventId));
  }
  if (isValidDateOnly(from)) {
    conditions.push('DATE(t.purchased_at) >= ?');
    params.push(from);
  }
  if (isValidDateOnly(to)) {
    conditions.push('DATE(t.purchased_at) <= ?');
    params.push(to);
  }

  return {
    where: `WHERE ${conditions.join(' AND ')}`,
    params,
    filters: {
      eventId: eventId && /^\d+$/.test(eventId) ? eventId : '',
      from: isValidDateOnly(from) ? from : '',
      to: isValidDateOnly(to) ? to : ''
    }
  };
}

/**
 * Menghitung tingkat kehadiran: (Total Checked-in / Total Tiket Valid) * 100%
 */
function calculateAttendanceRate(checkedInUnits, totalValidUnits) {
  const checked = Math.max(0, Number(checkedInUnits) || 0);
  const total = Math.max(0, Number(totalValidUnits) || 0);
  if (total === 0) return 0;
  return Number(((checked / total) * 100).toFixed(1));
}

async function getReportData(query) {
  const filter = buildFilter(query);

  const [events] = await pool.query(
    'SELECT id, title FROM events ORDER BY event_date DESC'
  );

  const [summaryRows] = await pool.query(
    `SELECT
       COALESCE(SUM(t.quantity), 0) AS tickets_sold,
       COALESCE(SUM(t.total_price), 0) AS revenue,
       COALESCE(SUM(CASE WHEN t.status = 'checked_in' THEN t.quantity ELSE 0 END), 0) AS checked_in,
       COALESCE(SUM(CASE WHEN t.status = 'paid' THEN t.quantity ELSE 0 END), 0) AS not_attended
     FROM tickets t
     ${filter.where}`,
    filter.params
  );

  const [rows] = await pool.query(
    `SELECT
       t.ticket_code, t.attendee_name, t.attendee_email, t.quantity, t.total_price,
       t.status, t.purchased_at, t.checked_in_at, e.title AS event_title
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     ${filter.where}
     ORDER BY t.purchased_at DESC`,
    filter.params
  );

  const [revenueByEvent] = await pool.query(
    `SELECT e.title, COALESCE(SUM(t.total_price), 0) AS revenue
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     ${filter.where}
     GROUP BY e.id, e.title
     ORDER BY revenue DESC, e.title ASC`,
    filter.params
  );

  const raw = summaryRows[0];
  const ticketsSold = Number(raw.tickets_sold) || 0;
  const checkedIn = Number(raw.checked_in) || 0;
  const notAttended = Number(raw.not_attended) || 0;
  const revenue = Number(raw.revenue) || 0;

  return {
    events,
    rows,
    summary: {
      tickets_sold: ticketsSold,
      revenue,
      checked_in: checkedIn,
      not_attended: notAttended,
      attendance_rate: calculateAttendanceRate(checkedIn, ticketsSold)
    },
    filters: filter.filters,
    chartPayload: {
      revenueLabels: revenueByEvent.map((item) => item.title),
      revenueValues: revenueByEvent.map((item) => Number(item.revenue) || 0),
      attendanceValues: [checkedIn, notAttended]
    }
  };
}

async function getSalesExportRows(query) {
  const filter = buildFilter(query);
  const [rows] = await pool.query(
    `SELECT
       t.ticket_code, e.title AS event_title, t.attendee_name, t.attendee_email,
       t.quantity, t.total_price, t.status, t.purchased_at
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     ${filter.where}
     ORDER BY t.purchased_at DESC`,
    filter.params
  );
  return rows;
}

async function getAttendanceExportRows(query) {
  const filter = buildFilter(query);
  const [rows] = await pool.query(
    `SELECT
       t.ticket_code, e.title AS event_title, t.attendee_name, t.attendee_email,
       t.quantity, t.status, t.purchased_at, t.checked_in_at
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     ${filter.where}
     ORDER BY e.title ASC, t.attendee_name ASC`,
    filter.params
  );
  return rows;
}

module.exports = {
  buildFilter,
  calculateAttendanceRate,
  getReportData,
  getSalesExportRows,
  getAttendanceExportRows
};
