const eventService = require('../services/eventService');
const { EVENT_CATEGORIES } = require('../utils/eventMeta');
const { toDateTimeLocalValue } = require('../utils/date');

exports.index = async (req, res, next) => {
  try {
    const data = await eventService.listEvents({
      search: req.query.search,
      category: req.query.category,
      status: req.query.status || req.query.availability || 'all',
      page: req.query.page
    });

    res.render('events/index', {
      title: 'Jelajahi Event',
      categories: EVENT_CATEGORIES,
      ...data
    });
  } catch (error) {
    return next(error);
  }
};

exports.show = async (req, res, next) => {
  try {
    const event = await eventService.getEventById(Number(req.params.id));
    if (!event) {
      return res.status(404).render('error', {
        title: 'Event tidak ditemukan',
        statusCode: 404,
        message: 'Event yang Anda cari tidak tersedia atau telah dihapus.'
      });
    }
    return res.render('events/show', {
      title: event.title,
      event
    });
  } catch (error) {
    return next(error);
  }
};

exports.newForm = (req, res) => {
  res.render('events/form', {
    title: 'Buat Event Baru',
    event: null,
    eventDateLocal: '',
    categories: EVENT_CATEGORIES
  });
};

exports.editForm = async (req, res, next) => {
  try {
    const event = await eventService.getEventById(Number(req.params.id));
    if (!event) {
      req.flash('error', 'Event tidak ditemukan.');
      return res.redirect('/events');
    }
    return res.render('events/form', {
      title: 'Edit Event',
      event,
      eventDateLocal: toDateTimeLocalValue(event.event_date),
      categories: EVENT_CATEGORIES
    });
  } catch (error) {
    return next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const id = await eventService.createEvent(req.body, req.session.user.id);
    req.flash('success', 'Event berhasil dibuat.');
    return res.redirect(`/events/${id}`);
  } catch (error) {
    return next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    const result = await eventService.updateEvent(Number(req.params.id), req.body);
    if (!result.ok) {
      req.flash('error', result.message);
      return res.redirect(result.status === 404 ? '/events' : `/events/${req.params.id}/edit`);
    }
    req.flash('success', 'Perubahan event berhasil disimpan.');
    return res.redirect(`/events/${req.params.id}`);
  } catch (error) {
    return next(error);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const result = await eventService.deleteEvent(Number(req.params.id));
    if (!result.ok) {
      req.flash('error', result.message);
      return res.redirect(result.status === 409 ? `/events/${req.params.id}` : '/events');
    }
    req.flash('success', `Event "${result.title}" berhasil dihapus.`);
    return res.redirect('/events');
  } catch (error) {
    return next(error);
  }
};
