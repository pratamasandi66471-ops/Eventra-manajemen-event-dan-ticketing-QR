const JAKARTA_TZ = 'Asia/Jakarta';

/**
 * Mengembalikan komponen tanggal & waktu saat ini dalam zona waktu Asia/Jakarta.
 */
function getJakartaNowParts() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const map = {};
  for (const part of formatter.formatToParts(new Date())) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  if (map.hour === '24') map.hour = '00';
  return map;
}

/**
 * Format saat ini dalam bentuk string SQL DATETIME (Asia/Jakarta): YYYY-MM-DD HH:mm:ss
 */
function nowJakartaSql() {
  const p = getJakartaNowParts();
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/**
 * Normalisasi input datetime-local ('YYYY-MM-DDTHH:mm') atau string MySQL ('YYYY-MM-DD HH:mm:ss')
 * menjadi string MySQL DATETIME 'YYYY-MM-DD HH:mm:ss' tanpa konversi UTC.
 */
function normalizeDateTimeInput(value) {
  if (!value) return null;
  const raw = String(value).trim().replace('T', ' ');
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const [, year, month, day, hour, minute, second = '00'] = match;
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  const hh = Number(hour);
  const mm = Number(minute);
  const ss = Number(second);
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) {
    return null;
  }
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

/**
 * Format nilai DATETIME MySQL menjadi nilai valid untuk <input type="datetime-local">
 * tanpa pergeseran zona waktu toISOString().
 */
function toDateTimeLocalValue(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    const normalized = normalizeDateTimeInput(value);
    if (normalized) return `${normalized.slice(0, 10)}T${normalized.slice(11, 16)}`;
  }
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: JAKARTA_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const map = {};
    for (const part of formatter.formatToParts(value)) {
      if (part.type !== 'literal') map[part.type] = part.value;
    }
    if (map.hour === '24') map.hour = '00';
    return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
  }
  return '';
}

/**
 * Konversi string DATETIME Jakarta menjadi Date object dengan offset eksplisit +07:00.
 */
function parseJakartaDateTime(value) {
  if (!value) return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  const normalized = normalizeDateTimeInput(String(value));
  if (!normalized) return null;
  const iso = `${normalized.slice(0, 10)}T${normalized.slice(11, 19)}+07:00`;
  const parsed = new Date(iso);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

/**
 * Format tanggal pendek bahasa Indonesia (zona Asia/Jakarta).
 */
function formatDateID(value) {
  const date = parseJakartaDateTime(value);
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(date);
}

/**
 * Format tanggal & jam lengkap bahasa Indonesia (zona Asia/Jakarta).
 */
function formatDateTimeID(value) {
  const date = parseJakartaDateTime(value);
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date) + ' WIB';
}

/**
 * Mengecek apakah waktu event sudah berlalu dibandingkan waktu saat ini di Asia/Jakarta.
 */
function isEventEnded(eventDateValue) {
  const normalized = normalizeDateTimeInput(
    eventDateValue instanceof Date ? toDateTimeLocalValue(eventDateValue) : String(eventDateValue || '')
  );
  if (!normalized) return false;
  return normalized < nowJakartaSql();
}

/**
 * Validasi string tanggal YYYY-MM-DD yang benar-benar ada di kalender.
 */
function isValidDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

module.exports = {
  JAKARTA_TZ,
  nowJakartaSql,
  normalizeDateTimeInput,
  toDateTimeLocalValue,
  parseJakartaDateTime,
  formatDateID,
  formatDateTimeID,
  isEventEnded,
  isValidDateOnly
};
