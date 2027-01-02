const { body } = require('express-validator');

const updateProfileRules = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Nama harus terdiri dari 2–100 karakter.')
];

const updatePasswordRules = [
  body('current_password')
    .isString()
    .isLength({ min: 1, max: 72 })
    .withMessage('Kata sandi saat ini wajib diisi.'),
  body('new_password')
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('Kata sandi baru harus terdiri dari 8–72 karakter.')
    .custom((value, { req }) => {
      if (value !== req.body.confirm_password) {
        throw new Error('Konfirmasi kata sandi baru tidak cocok.');
      }
      return true;
    })
];

module.exports = { updateProfileRules, updatePasswordRules };
