const router = require('express').Router();
const controller = require('../controllers/reportController');
const { allowRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { reportFilterRules } = require('../validators/reportValidator');

router.get('/', allowRoles('admin'), reportFilterRules, validate, controller.index);
router.get('/export/sales.csv', allowRoles('admin'), reportFilterRules, validate, controller.exportSales);
router.get('/export/attendance.csv', allowRoles('admin'), reportFilterRules, validate, controller.exportAttendance);

module.exports = router;
