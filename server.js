require('dotenv').config();
process.env.TZ = process.env.TZ || 'Asia/Jakarta';

const express = require('express');
const path = require('path');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const methodOverride = require('method-override');
const flash = require('connect-flash');

const { pool, testConnection } = require('./config/db');
const { csrfProtection } = require('./middleware/csrf');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { formatDateID, formatDateTimeID } = require('./utils/date');

const authRoutes = require('./routes/authRoutes');
const eventRoutes = require('./routes/eventRoutes');
const ticketRoutes = require('./routes/ticketRoutes');
const checkinRoutes = require('./routes/checkinRoutes');
const reportRoutes = require('./routes/reportRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const profileRoutes = require('./routes/profileRoutes');
const notificationService = require('./services/notificationService');

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('SESSION_SECRET minimal 32 karakter wajib diatur pada environment production.');
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(), microphone=()');
  next();
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Content Security Policy ketat tanpa 'unsafe-inline' untuk script maupun style
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          'https://cdn.jsdelivr.net',
          'https://unpkg.com',
          'https://app.sandbox.midtrans.com',
          'https://app.midtrans.com'
        ],
        frameSrc: [
          'https://app.sandbox.midtrans.com',
          'https://app.midtrans.com'
        ],
        workerSrc: ["'self'", 'blob:'],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        connectSrc: [
          "'self'",
          'https://cdn.jsdelivr.net',
          'https://unpkg.com',
          'https://app.sandbox.midtrans.com',
          'https://app.midtrans.com',
          'https://api.sandbox.midtrans.com',
          'https://api.midtrans.com'
        ],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: isProduction ? [] : null
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

app.use(express.urlencoded({ extended: true, limit: '20kb' }));
app.use(express.json({ limit: '20kb' }));
app.use(methodOverride('_method'));
app.use(
  express.static(path.join(__dirname, 'public'), {
    maxAge: isProduction ? '1d' : 0
  })
);

// Session store persisten MySQL sebagai default; MemoryStore hanya jika disetel eksplisit pada development
const useMemoryStore = !isProduction && process.env.SESSION_STORE === 'memory';
const sessionStore = useMemoryStore
  ? undefined
  : new MySQLStore(
      {
        createDatabaseTable: true,
        clearExpired: true,
        checkExpirationInterval: 15 * 60 * 1000,
        expiration: 8 * 60 * 60 * 1000,
        schema: {
          tableName: 'sessions',
          columnNames: {
            session_id: 'session_id',
            expires: 'expires',
            data: 'data'
          }
        }
      },
      pool
    );

app.use(
  session({
    name: 'eventra.sid',
    secret: process.env.SESSION_SECRET || 'development-only-eventra-secret-change-in-production',
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: 'auto',
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);

app.use(flash());

app.use(csrfProtection);

app.use(async (req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.currentPath = req.path;
  res.locals.midtransClientKey = process.env.MIDTRANS_CLIENT_KEY || '';
  res.locals.midtransSnapUrl =
    String(process.env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true'
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js';
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  res.locals.money = (amount) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(Number(amount) || 0);
  res.locals.formatDateID = formatDateID;
  res.locals.formatDateTimeID = formatDateTimeID;
  res.locals.unreadNotificationsCount = 0;
  res.locals.recentNotifications = [];

  const isApiRequest = req.path.startsWith('/api/');
  const isHtmlPage = req.method === 'GET' && req.accepts(['html', 'json']) === 'html';
  if (req.session.user && isHtmlPage && !isApiRequest) {
    try {
      const [count, notifications] = await Promise.all([
        notificationService.getUnreadCount(req.session.user.id),
        notificationService.getUserNotifications(req.session.user.id, { filter: 'all', limit: 5 })
      ]);
      res.locals.unreadNotificationsCount = count;
      res.locals.recentNotifications = notifications;
    } catch (error) {
      console.warn('[notifications] Gagal memuat notifikasi:', error.message);
    }
  }
  next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Terlalu banyak percobaan masuk atau daftar. Coba lagi dalam 15 menit.'
});

const checkinLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).json({
      result: 'invalid',
      note: 'Terlalu banyak permintaan validasi. Tunggu sebentar lalu coba kembali.'
    })
});

app.get('/', (req, res) => res.redirect('/events'));
app.use('/auth/login', authLimiter);
app.use('/auth/register', authLimiter);
app.use('/checkin/scan', checkinLimiter);

app.use('/auth', authRoutes);
app.use('/events', eventRoutes);
app.use('/tickets', ticketRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/checkin', checkinRoutes);
app.use('/reports', reportRoutes);
app.use('/notifications', notificationRoutes);
app.use('/profile', profileRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const port = Number(process.env.PORT) || 3000;

if (require.main === module) {
  testConnection()
    .then(() => {
      app.listen(port, () => {
        console.log(`Eventra berjalan di http://localhost:${port} (TZ: ${process.env.TZ}, Store: ${useMemoryStore ? 'Memory' : 'MySQL'})`);
      });
    })
    .catch((error) => {
      console.error('Koneksi MySQL gagal:', error.message);
      process.exit(1);
    });
}

module.exports = app;
