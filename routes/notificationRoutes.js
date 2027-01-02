const router = require('express').Router();
const controller = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, controller.index);
router.post('/:id/read', requireAuth, controller.markRead);
router.post('/read-all', requireAuth, controller.markAllRead);

module.exports = router;
