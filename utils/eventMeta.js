const { isEventEnded } = require('./date');

const EVENT_CATEGORIES = ['Teknologi', 'Seminar', 'Workshop', 'Kreatif', 'Komunitas', 'Umum'];

/**
 * Menentukan status tampilan event yang konsisten di katalog, detail, dan booking.
 * Nilai: ended | inactive | soldout | low | available
 */
function getEventStatus(event) {
  const quota = Math.max(0, Number(event?.quota) || 0);
  const available = Math.max(0, Number(event?.available_quota) || 0);
  const isActive = event?.is_active === undefined ? true : Boolean(Number(event.is_active));
  const ended = isEventEnded(event?.event_date);

  if (!isActive) {
    return { key: 'inactive', label: 'Nonaktif', canBook: false, badgeClass: 'status-neutral' };
  }
  if (ended) {
    return { key: 'ended', label: 'Berakhir', canBook: false, badgeClass: 'status-neutral' };
  }
  if (available <= 0) {
    return { key: 'soldout', label: 'Habis', canBook: false, badgeClass: 'status-danger' };
  }
  const ratio = quota > 0 ? available / quota : 0;
  if (available <= 10 || ratio <= 0.2) {
    return { key: 'low', label: 'Hampir Habis', canBook: true, badgeClass: 'status-warning' };
  }
  return { key: 'available', label: 'Tersedia', canBook: true, badgeClass: 'status-success' };
}

/**
 * Menghitung persentase kuota tersedia (0–100) aman dari pembagian nol.
 */
function getQuotaPercent(available, total) {
  const q = Number(total) || 0;
  const a = Number(available) || 0;
  if (q <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((a / q) * 100)));
}

/**
 * Label status tiket dalam Bahasa Indonesia.
 */
function getTicketStatusLabel(status) {
  const labels = {
    pending: 'Menunggu Pembayaran',
    paid: 'Aktif',
    checked_in: 'Sudah Check-in',
    cancelled: 'Dibatalkan'
  };
  return labels[status] || String(status || '-');
}

module.exports = {
  EVENT_CATEGORIES,
  getEventStatus,
  getQuotaPercent,
  getTicketStatusLabel
};
