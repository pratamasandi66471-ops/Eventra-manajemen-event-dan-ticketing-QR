const checkinService = require('../services/checkinService');

exports.index = async (req, res, next) => {
  try {
    const recentLogs = await checkinService.getRecentLogs(10);
    return res.render('checkin/index', {
      title: 'Validasi Check-in',
      recentLogs
    });
  } catch (error) {
    return next(error);
  }
};

exports.scan = async (req, res, next) => {
  try {
    const outcome = await checkinService.validateAndCheckIn({
      ticketCode: req.body?.ticket_code,
      scannedBy: req.session.user.id
    });
    const recentLogs = await checkinService.getRecentLogs(10);
    return res.json({
      ...outcome,
      recentLogs
    });
  } catch (error) {
    return next(error);
  }
};
