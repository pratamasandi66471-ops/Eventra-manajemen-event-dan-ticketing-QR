const { body } = require('express-validator');

const loginRules = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Format email tidak valid.')
    .normalizeEmail(),
  body('password')
    .isString()
    .isLength({ min: 1, max: 128 })
    .withMessage('Kata sandi wajib diisi.')
];

const registerRules = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Nama lengkap harus terdiri dari 2–120 karakter.'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Format email tidak valid.')
    .isLength({ max: 160 })
    .withMessage('Email maksimal 160 karakter.')
    .normalizeEmail(),
  body('password')
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('Kata sandi harus terdiri dari 8–72 karakter.')
];

module.exports = { loginRules, registerRules };
