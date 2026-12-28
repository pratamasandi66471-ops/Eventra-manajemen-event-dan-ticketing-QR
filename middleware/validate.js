const { validationResult } = require('express-validator');
const { resolveSafeRedirect } = require('./csrf');

module.exports = function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }

  const message = errors
    .array({ onlyFirstError: true })
    .map((item) => item.msg)
    .join(' ');

  const isJson =
    req.is('application/json') ||
    req.xhr ||
    String(req.get('accept') || '').includes('application/json');

  if (isJson) {
    return res.status(422).json({
      result: 'invalid',
      note: message || 'Data yang dikirim tidak valid.'
    });
  }

  req.flash('error', message || 'Data yang dikirim tidak valid.');
  return res.redirect(resolveSafeRedirect(req));
};
