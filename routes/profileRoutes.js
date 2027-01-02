const router = require('express').Router();
const controller = require('../controllers/profileController');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { updateProfileRules, updatePasswordRules } = require('../validators/profileValidator');

router.get('/', requireAuth, controller.index);
router.post('/update', requireAuth, updateProfileRules, validate, controller.updateProfile);
router.post('/password', requireAuth, updatePasswordRules, validate, controller.updatePassword);

module.exports = router;
