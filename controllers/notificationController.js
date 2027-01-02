const {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead
} = require('../services/notificationService');

function wantsJson(req) {
  return req.is('application/json') || req.xhr || String(req.get('accept') || '').includes('application/json');
}

exports.index = async (req, res, next) => {
  try {
    const notifications = await getUserNotifications(req.session.user.id, {
      filter: req.query.filter === 'unread' ? 'unread' : 'all',
      limit: 50
    });
    const unreadCount = await getUnreadCount(req.session.user.id);
    return res.render('notifications/index', {
      title: 'Notifikasi',
      notifications,
      filter: req.query.filter === 'unread' ? 'unread' : 'all',
      unreadCount
    });
  } catch (error) {
    return next(error);
  }
};

exports.markRead = async (req, res, next) => {
  try {
    const changed = await markAsRead(Number(req.params.id), req.session.user.id);
    if (wantsJson(req)) {
      return res.json({ result: changed ? 'ok' : 'invalid' });
    }
    return res.redirect(req.get('referer') || '/notifications');
  } catch (error) {
    return next(error);
  }
};

exports.markAllRead = async (req, res, next) => {
  try {
    const changed = await markAllAsRead(req.session.user.id);
    if (wantsJson(req)) {
      return res.json({ result: 'ok', changed });
    }
    return res.redirect(req.get('referer') || '/notifications');
  } catch (error) {
    return next(error);
  }
};
