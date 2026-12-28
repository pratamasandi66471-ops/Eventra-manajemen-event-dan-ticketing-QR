const { body, param } = require('express-validator');
const { normalizeDateTimeInput } = require('../utils/date');
const { isSafeBannerUrl } = require('../utils/url');
const { EVENT_CATEGORIES } = require('../utils/eventMeta');

const eventIdRule = param('id')
  .isInt({ min: 1 })
  .withMessage('ID event tidak valid.');

const eventBodyRules = [
  body('title')
    .trim()
    .isLength({ min: 3, max: 180 })
    .withMessage('Nama event harus terdiri dari 3–180 karakter.'),
  body('description')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 10000 })
    .withMessage('Deskripsi maksimal 10.000 karakter.'),
  body('category')
    .optional({ values: 'falsy' })
    .trim()
    .isIn(EVENT_CATEGORIES)
    .withMessage('Kategori event tidak valid.'),
  body('event_date')
    .trim()
    .custom((value) => {
      if (!normalizeDateTimeInput(value)) {
        throw new Error('Format tanggal dan waktu event tidak valid.');
      }
      return true;
    }),
  body('location')
    .trim()
    .isLength({ min: 2, max: 180 })
    .withMessage('Lokasi harus terdiri dari 2–180 karakter.'),
  body('price')
    .isFloat({ min: 0, max: 9999999999 })
    .withMessage('Harga tiket harus berupa angka nol atau positif.'),
  body('quota')
    .isInt({ min: 1, max: 1000000 })
    .withMessage('Kuota harus berupa bilangan bulat antara 1 hingga 1.000.000.'),
  body('banner_url')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 500 })
    .withMessage('URL banner maksimal 500 karakter.')
    .custom((value) => {
      if (value && !isSafeBannerUrl(value)) {
        throw new Error('URL banner hanya boleh menggunakan HTTP/HTTPS atau path lokal yang valid.');
      }
      return true;
    })
];

module.exports = { eventIdRule, eventBodyRules };
