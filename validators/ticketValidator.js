const { body, param } = require('express-validator');

const bookTicketRules = [
  param('eventId')
    .isInt({ min: 1 })
    .withMessage('Event tidak valid.'),
  body('quantity')
    .isInt({ min: 1, max: 10 })
    .withMessage('Jumlah tiket harus berupa bilangan bulat antara 1 hingga 10.')
];

const ticketIdRule = param('id')
  .isInt({ min: 1 })
  .withMessage('ID tiket tidak valid.');

module.exports = { bookTicketRules, ticketIdRule };
