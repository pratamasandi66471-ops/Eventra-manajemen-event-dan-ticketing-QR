const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeDateTimeInput,
  toDateTimeLocalValue,
  isValidDateOnly,
  formatDateID,
  formatDateTimeID,
  nowJakartaSql
} = require('../utils/date');
const { isSafeBannerUrl, safeBannerUrl, DEFAULT_BANNER_PATH } = require('../utils/url');
const { csvCell, safeCsvFilename, buildCsv } = require('../utils/csv');
const { getEventStatus, getQuotaPercent, getTicketStatusLabel } = require('../utils/eventMeta');
const { isTokenMatch, resolveSafeRedirect } = require('../middleware/csrf');

// Pure regex check matching qrService.isValidQrDataUrl without loading external qrcode package
const QR_DATA_URL_REGEX = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]{100,}$/;

test('Date/Timezone (Asia/Jakarta): normalizeDateTimeInput preserves local wall time', () => {
  assert.equal(normalizeDateTimeInput('2027-02-20T09:00'), '2027-02-20 09:00:00');
  assert.equal(normalizeDateTimeInput('2027-02-20 09:30:45'), '2027-02-20 09:30:45');
  assert.equal(normalizeDateTimeInput('2027-02-30T09:00'), null);
  assert.equal(normalizeDateTimeInput('invalid'), null);
});

test('Date/Timezone (Asia/Jakarta): toDateTimeLocalValue avoids UTC -7h shift', () => {
  assert.equal(toDateTimeLocalValue('2027-02-20 09:00:00'), '2027-02-20T09:00');
  assert.equal(toDateTimeLocalValue('2027-12-31 23:45:00'), '2027-12-31T23:45');
  // 2027-02-20T02:00:00Z === 2027-02-20T09:00 WIB
  assert.equal(toDateTimeLocalValue(new Date('2027-02-20T02:00:00.000Z')), '2027-02-20T09:00');
});

test('Date/Timezone (Asia/Jakarta): formatDateTimeID renders WIB and valid date-only check', () => {
  assert.equal(isValidDateOnly('2027-02-20'), true);
  assert.equal(isValidDateOnly('2027-02-29'), false);
  assert.equal(isValidDateOnly('20-02-2027'), false);
  assert.match(formatDateID('2027-02-20 09:00:00'), /2027/);
  assert.match(formatDateTimeID('2027-02-20 09:00:00'), /WIB$/);
  assert.match(nowJakartaSql(), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
});

test('URL Sanitization: blocks javascript:, data:, protocol-relative, and quotes', () => {
  assert.equal(isSafeBannerUrl('https://images.unsplash.com/photo-123?w=800'), true);
  assert.equal(isSafeBannerUrl('http://localhost:3000/images/a.png'), true);
  assert.equal(isSafeBannerUrl('/images/event-placeholder.svg'), true);
  assert.equal(isSafeBannerUrl('/uploads/events/banner-abc123.png'), true);
  assert.equal(isSafeBannerUrl('javascript:alert(1)'), false);
  assert.equal(isSafeBannerUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeBannerUrl('//evil.com/x.png'), false);
  assert.equal(safeBannerUrl('javascript:alert(1)'), DEFAULT_BANNER_PATH);
  assert.equal(safeBannerUrl(''), DEFAULT_BANNER_PATH);
});

test('CSV Security: mitigates formula injection, quotes, and adds UTF-8 BOM', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(csvCell('+cmd|calc'), `"'+cmd|calc"`);
  assert.equal(csvCell('Halo "Eventra"'), `"Halo ""Eventra"""`);
  assert.equal(csvCell(null), '""');
  assert.equal(safeCsvFilename('../evil/report?.csv'), '..-evil-report-.csv');
  const csv = buildCsv(['Kode', 'Nama'], [['EVT-1', '=1+1']]);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.ok(csv.includes(`"'=1+1"`));
});

test('Event Status & Quota Helpers: accurate labels and zero-division safe', () => {
  assert.equal(getQuotaPercent(50, 100), 50);
  assert.equal(getQuotaPercent(0, 0), 0);
  assert.equal(getTicketStatusLabel('paid'), 'Aktif');
  assert.equal(getTicketStatusLabel('checked_in'), 'Sudah Check-in');

  const futureDate = '2099-12-31 10:00:00';
  assert.equal(getEventStatus({ event_date: futureDate, quota: 100, available_quota: 80, is_active: 1 }).key, 'available');
  assert.equal(getEventStatus({ event_date: futureDate, quota: 100, available_quota: 5, is_active: 1 }).key, 'low');
  assert.equal(getEventStatus({ event_date: futureDate, quota: 100, available_quota: 0, is_active: 1 }).key, 'soldout');
  assert.equal(getEventStatus({ event_date: '2020-01-01 09:00:00', quota: 100, available_quota: 50, is_active: 1 }).key, 'ended');
  assert.equal(getEventStatus({ event_date: futureDate, quota: 100, available_quota: 50, is_active: 0 }).key, 'inactive');
});

test('CSRF Helpers: timing-safe match & safe same-origin referer redirect', () => {
  const token = 'a'.repeat(64);
  assert.equal(isTokenMatch(token, token), true);
  assert.equal(isTokenMatch(token, 'b'.repeat(64)), false);
  assert.equal(isTokenMatch(token, 'short'), false);

  const sameOriginReq = {
    get: (h) => (h.toLowerCase() === 'referer' ? 'http://localhost:3000/events/new?draft=1' : 'localhost:3000')
  };
  assert.equal(resolveSafeRedirect(sameOriginReq), '/events/new?draft=1');

  const crossOriginReq = {
    get: (h) => (h.toLowerCase() === 'referer' ? 'https://evil.example/phish' : 'localhost:3000')
  };
  assert.equal(resolveSafeRedirect(crossOriginReq), '/events');
});

test('QR Data URL Validation: rejects plain ticket_code strings', () => {
  assert.equal(QR_DATA_URL_REGEX.test('EVT-DEMO-0001'), false);
  assert.equal(QR_DATA_URL_REGEX.test(''), false);
  assert.equal(QR_DATA_URL_REGEX.test(`data:image/png;base64,${'A'.repeat(150)}`), true);
});
