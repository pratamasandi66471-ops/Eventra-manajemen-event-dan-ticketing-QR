const router = require('express').Router();
const controller = require('../controllers/ticketController');
const { allowRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { bookTicketRules, ticketIdRule } = require('../validators/ticketValidator');

router.get('/', allowRoles('participant'), controller.myTickets);
router.post('/book/:eventId', allowRoles('participant'), bookTicketRules, validate, controller.book);
router.get('/:id', allowRoles('participant', 'admin', 'staff'), ticketIdRule, validate, controller.show);

module.exports = router;
