const reportService = require('../services/reportService');
const { sendCsv } = require('../utils/csv');
const { getTicketStatusLabel } = require('../utils/eventMeta');

exports.index = async (req, res, next) => {
  try {
    const data = await reportService.getReportData(req.query);
    return res.render('reports/index', {
      title: 'Laporan Event',
      ...data,
      getTicketStatusLabel
    });
  } catch (error) {
    return next(error);
  }
};

exports.exportSales = async (req, res, next) => {
  try {
    const rows = await reportService.getSalesExportRows(req.query);
    const records = rows.map((row) => [
      row.ticket_code,
      row.event_title,
      row.attendee_name,
      row.attendee_email,
      row.quantity,
      row.total_price,
      getTicketStatusLabel(row.status),
      row.purchased_at
    ]);
    return sendCsv(
      res,
      'eventra-laporan-penjualan.csv',
      ['Kode Tiket', 'Event', 'Nama Peserta', 'Email', 'Jumlah', 'Total Harga (IDR)', 'Status', 'Waktu Pembelian (WIB)'],
      records
    );
  } catch (error) {
    return next(error);
  }
};

exports.exportAttendance = async (req, res, next) => {
  try {
    const rows = await reportService.getAttendanceExportRows(req.query);
    const records = rows.map((row) => [
      row.ticket_code,
      row.event_title,
      row.attendee_name,
      row.attendee_email,
      row.quantity,
      row.status === 'checked_in' ? 'Sudah Check-in' : 'Belum Hadir',
      row.purchased_at,
      row.checked_in_at || '-'
    ]);
    return sendCsv(
      res,
      'eventra-daftar-kehadiran.csv',
      ['Kode Tiket', 'Event', 'Nama Peserta', 'Email', 'Jumlah', 'Kehadiran', 'Waktu Pembelian (WIB)', 'Waktu Check-in (WIB)'],
      records
    );
  } catch (error) {
    return next(error);
  }
};
