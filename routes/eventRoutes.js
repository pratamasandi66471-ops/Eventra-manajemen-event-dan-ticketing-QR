const router = require('express').Router();
const controller = require('../controllers/eventController');
const { allowRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { uploadBanner } = require('../middleware/upload');
const { eventIdRule, eventBodyRules } = require('../validators/eventValidator');

router.get('/', controller.index);
router.get('/new', allowRoles('admin'), controller.newForm);
router.post('/', allowRoles('admin'), uploadBanner, eventBodyRules, validate, controller.create);
router.get('/:id/edit', allowRoles('admin'), eventIdRule, validate, controller.editForm);
router.put('/:id', allowRoles('admin'), uploadBanner, eventIdRule, eventBodyRules, validate, controller.update);
router.delete('/:id', allowRoles('admin'), eventIdRule, validate, controller.remove);
router.get('/:id', eventIdRule, validate, controller.show);

module.exports = router;
