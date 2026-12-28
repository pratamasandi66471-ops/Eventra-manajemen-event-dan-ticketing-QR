const { query } = require('express-validator');
const { isValidDateOnly } = require('../utils/date');

const reportFilterRules = [
  query('event_id')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('Filter event tidak valid.'),
  query('from')
    .optional({ values: 'falsy' })
    .custom((value) => {
      if (!isValidDateOnly(value)) {
        throw new Error('Format tanggal awal tidak valid.');
      }
      return true;
    }),
  query('to')
    .optional({ values: 'falsy' })
    .custom((value) => {
      if (!isValidDateOnly(value)) {
        throw new Error('Format tanggal akhir tidak valid.');
      }
      return true;
    })
];

module.exports = { reportFilterRules };
