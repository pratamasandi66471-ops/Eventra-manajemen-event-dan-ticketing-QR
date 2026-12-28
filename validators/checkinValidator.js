const { body } = require('express-validator');

const scanRules = [
  body('ticket_code')
    .trim()
    .isLength({ min: 1, max: 40 })
    .withMessage('Kode tiket wajib diisi dan maksimal 40 karakter.')
    .matches(/^[A-Za-z0-9\-_]+$/)
    .withMessage('Format kode tiket hanya boleh berisi huruf, angka, atau tanda hubung.')
];

module.exports = { scanRules };
