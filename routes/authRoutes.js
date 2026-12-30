const router = require('express').Router();
const controller = require('../controllers/authController');
const { redirectIfAuthenticated } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { loginRules, registerRules } = require('../validators/authValidator');

router.get('/login', redirectIfAuthenticated, controller.loginForm);
router.post('/login', redirectIfAuthenticated, loginRules, validate, controller.login);
router.get('/register', redirectIfAuthenticated, controller.registerForm);
router.post('/register', redirectIfAuthenticated, registerRules, validate, controller.register);
router.get('/:provider(google|github|discord)', controller.oauthStart);
router.get('/:provider(google|github|discord)/callback', controller.oauthCallback);
router.post('/logout', controller.logout);

module.exports = router;
