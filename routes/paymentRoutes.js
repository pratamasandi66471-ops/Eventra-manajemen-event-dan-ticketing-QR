const router = require('express').Router();
const controller = require('../controllers/paymentController');
const { allowRoles } = require('../middleware/auth');

router.post('/midtrans/tickets/:ticketId', allowRoles('participant'), controller.createMidtransPayment);
router.post('/midtrans/notification', controller.midtransNotification);

module.exports = router;
