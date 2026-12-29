const { pool } = require('../config/db');
const { normalizeDateTimeInput, nowJakartaSql } = require('../utils/date');
const { safeBannerUrl } = require('../utils/url');
const { getEventStatus, getQuotaPercent, EVENT_CATEGORIES } = require('../utils/eventMeta');

const PAGE_SIZE = 6;

function decorateEvent(event) {
  const status = getEventStatus(event);
  return {
    ...event,
    safe_banner: safeBannerUrl(event.banner_url),
    statusInfo: status,
    quotaPercent: getQuotaPercent(event.available_quota, event.quota),
    soldCount: Math.max(0, Number(event.quota) - Number(event.available_quota))
  };
}

async function listEvents({ search = '', category = '', status = 'all', page = 1 }) {
  const cleanSearch = String(search || '').trim().slice(0, 100);
  const cleanCategory = EVENT_CATEGORIES.includes(category) ? category : '';
  const cleanStatus = ['all', 'available', 'low', 'soldout', 'ended'].includes(status) ? status : 'all';
  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const nowSql = nowJakartaSql();

  const conditions = [];
  const params = [];

  if (cleanSearch) {
    conditions.push('(e.title LIKE ? OR e.location LIKE ?)');
    params.push(`%${cleanSearch}%`, `%${cleanSearch}%`);
  }
  if (cleanCategory) {
    conditions.push('e.category = ?');
    params.push(cleanCategory);
  }
  if (cleanStatus === 'available') {
    conditions.push('e.is_active = 1 AND e.event_date >= ? AND e.available_quota > 0');
    params.push(nowSql);
  } else if (cleanStatus === 'low') {
    conditions.push('e.is_active = 1 AND e.event_date >= ? AND e.available_quota > 0 AND (e.available_quota <= 10 OR (e.available_quota / GREATEST(e.quota, 1)) <= 0.2)');
    params.push(nowSql);
  } else if (cleanStatus === 'soldout') {
    conditions.push('e.is_active = 1 AND e.event_date >= ? AND e.available_quota = 0');
    params.push(nowSql);
  } else if (cleanStatus === 'ended') {
    conditions.push('e.event_date < ?');
    params.push(nowSql);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[countRow]] = await pool.query(
    `SELECT COUNT(*) AS total FROM events e ${where}`,
    params
  );
  const totalItems = Number(countRow.total) || 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const offset = (safePage - 1) * PAGE_SIZE;

  const [rows] = await pool.query(
    `SELECT e.*, u.name AS creator_name
     FROM events e
     JOIN users u ON u.id = e.created_by
     ${where}
     ORDER BY e.is_featured DESC, (e.event_date >= ?) DESC, e.event_date ASC
     LIMIT ? OFFSET ?`,
    [...params, nowSql, PAGE_SIZE, offset]
  );

  // Statistik nyata langsung dari database untuk hero editorial
  const [[stats]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM events WHERE is_active = 1 AND event_date >= ?) AS upcoming_events,
       (SELECT COUNT(*) FROM events WHERE is_active = 1) AS total_events,
       (SELECT COALESCE(SUM(quantity), 0) FROM tickets WHERE status IN ('paid', 'checked_in')) AS tickets_issued`,
    [nowSql]
  );

  const [showcaseRows] = await pool.query(
    `SELECT e.*
     FROM events e
     WHERE e.is_active = 1 AND e.event_date >= ?
     ORDER BY e.is_featured DESC, e.event_date ASC
     LIMIT 6`,
    [nowSql]
  );

  const showcaseEvents = showcaseRows.map(decorateEvent);

  return {
    events: rows.map(decorateEvent),
    showcaseEvents,
    featuredEvent: showcaseEvents[0] || null,
    stats: {
      upcomingEvents: Number(stats.upcoming_events) || 0,
      totalEvents: Number(stats.total_events) || 0,
      ticketsIssued: Number(stats.tickets_issued) || 0
    },
    pagination: {
      page: safePage,
      pageSize: PAGE_SIZE,
      totalItems,
      totalPages
    },
    filters: {
      search: cleanSearch,
      category: cleanCategory,
      status: cleanStatus
    }
  };
}

async function getEventById(id) {
  const [rows] = await pool.query(
    `SELECT e.*, u.name AS creator_name
     FROM events e
     JOIN users u ON u.id = e.created_by
     WHERE e.id = ?`,
    [id]
  );
  if (!rows.length) return null;
  return decorateEvent(rows[0]);
}

async function createEvent(payload, createdBy) {
  const eventDate = normalizeDateTimeInput(payload.event_date);
  if (!eventDate) {
    const err = new Error('Format tanggal dan waktu event tidak valid.');
    err.statusCode = 400;
    err.expose = true;
    throw err;
  }
  const quota = Number(payload.quota);
  const price = Number(payload.price);
  const isFeatured = payload.is_featured === '1' || payload.is_featured === 'on' || payload.is_featured === true ? 1 : 0;
  const isActive = payload.is_active === '0' || payload.is_active === false ? 0 : 1;
  const category = EVENT_CATEGORIES.includes(payload.category) ? payload.category : 'Umum';
  const bannerUrl = payload.banner_url ? String(payload.banner_url).trim() : null;

  const [result] = await pool.query(
    `INSERT INTO events
       (title, description, category, event_date, location, price, quota, available_quota, banner_url, is_featured, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.title.trim(),
      String(payload.description || '').trim(),
      category,
      eventDate,
      payload.location.trim(),
      price,
      quota,
      quota,
      bannerUrl,
      isFeatured,
      isActive,
      createdBy
    ]
  );

  return result.insertId;
}

async function updateEvent(id, payload) {
  const eventDate = normalizeDateTimeInput(payload.event_date);
  if (!eventDate) {
    return { ok: false, status: 400, message: 'Format tanggal dan waktu event tidak valid.' };
  }
  const newQuota = Number(payload.quota);
  const newPrice = Number(payload.price);
  const isFeatured = payload.is_featured === '1' || payload.is_featured === 'on' || payload.is_featured === true ? 1 : 0;
  const isActive = payload.is_active === '0' || payload.is_active === false ? 0 : 1;
  const category = EVENT_CATEGORIES.includes(payload.category) ? payload.category : 'Umum';

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [eventRows] = await connection.query(
      'SELECT id, quota, available_quota, banner_url FROM events WHERE id = ? FOR UPDATE',
      [id]
    );
    if (!eventRows.length) {
      await connection.rollback();
      return { ok: false, status: 404, message: 'Event tidak ditemukan.' };
    }

    // Hitung tiket terjual aktual langsung dari tabel tickets (sumber kebenaran utama)
    const [[soldRow]] = await connection.query(
      `SELECT COALESCE(SUM(quantity), 0) AS sold_units
       FROM tickets
       WHERE event_id = ? AND status IN ('pending', 'paid', 'checked_in')`,
      [id]
    );
    const sold = Math.max(0, Number(soldRow.sold_units) || 0);

    if (newQuota < sold) {
      await connection.rollback();
      return {
        ok: false,
        status: 409,
        message: `Kuota baru (${newQuota}) tidak boleh lebih kecil dari total tiket terjual (${sold} unit).`
      };
    }

    const newAvailableQuota = Math.max(0, newQuota - sold);
    const bannerUrl = payload.banner_url
      ? String(payload.banner_url).trim()
      : eventRows[0].banner_url;

    await connection.query(
      `UPDATE events
       SET title = ?, description = ?, category = ?, event_date = ?, location = ?,
           price = ?, quota = ?, available_quota = ?, banner_url = ?, is_featured = ?, is_active = ?
       WHERE id = ?`,
      [
        payload.title.trim(),
        String(payload.description || '').trim(),
        category,
        eventDate,
        payload.location.trim(),
        newPrice,
        newQuota,
        newAvailableQuota,
        bannerUrl,
        isFeatured,
        isActive,
        id
      ]
    );

    await connection.commit();
    return { ok: true };
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackErr) { console.error('[eventService] Rollback gagal:', rollbackErr.message); }
    }
    throw error;
  } finally {
    if (connection) connection.release();
  }
}

async function deleteEvent(id) {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [eventRows] = await connection.query(
      'SELECT id, title FROM events WHERE id = ? FOR UPDATE',
      [id]
    );
    if (!eventRows.length) {
      await connection.rollback();
      return { ok: false, status: 404, message: 'Event tidak ditemukan.' };
    }

    const [[ticketCount]] = await connection.query(
      'SELECT COUNT(*) AS total FROM tickets WHERE event_id = ?',
      [id]
    );
    if (Number(ticketCount.total) > 0) {
      await connection.rollback();
      return {
        ok: false,
        status: 409,
        message: 'Event tidak dapat dihapus karena sudah memiliki data tiket peserta. Nonaktifkan event sebagai alternatif.'
      };
    }

    await connection.query('DELETE FROM events WHERE id = ?', [id]);
    await connection.commit();
    return { ok: true, title: eventRows[0].title };
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackErr) { console.error('[eventService] Rollback gagal:', rollbackErr.message); }
    }
    throw error;
  } finally {
    if (connection) connection.release();
  }
}

module.exports = {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  decorateEvent
};
