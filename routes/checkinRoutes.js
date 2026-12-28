const router = require('express').Router();
const controller = require('../controllers/checkinController');
const { allowRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { scanRules } = require('../validators/checkinValidator');

router.get('/', allowRoles('admin', 'staff'), controller.index);
router.post('/scan', allowRoles('admin', 'staff'), scanRules, validate, controller.scan);

module.exports = router;
