const QRCode = require('qrcode');

const QR_DATA_URL_REGEX = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]{100,}$/;

/**
 * Memvalidasi bahwa nilai qr_data adalah Data URL gambar base64 yang sah,
 * bukan sekadar string teks biasa (seperti bug data demo sebelumnya).
 */
function isValidQrDataUrl(value) {
  if (typeof value !== 'string') return false;
  return QR_DATA_URL_REGEX.test(value.trim());
}

/**
 * Membuat QR Code dalam format Data URL PNG dan Buffer PNG dari ticket_code.
 */
async function generateQrAssets(ticketCode) {
  const code = String(ticketCode || '').trim().toUpperCase();
  if (!code) {
    throw new Error('Kode tiket kosong; QR Code tidak dapat dibuat.');
  }

  const qrData = await QRCode.toDataURL(code, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 360,
    color: { dark: '#0A0A0A', light: '#FFFFFF' }
  });

  if (!isValidQrDataUrl(qrData)) {
    throw new Error('Hasil generasi QR Code bukan data URL gambar yang valid.');
  }

  const qrBuffer = await QRCode.toBuffer(code, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 480,
    color: { dark: '#0A0A0A', light: '#FFFFFF' }
  });

  return { qrData, qrBuffer };
}

/**
 * Memastikan tiket memiliki qr_data yang valid; jika tidak, regenerasi & simpan ke DB.
 */
async function ensureValidTicketQr(pool, ticket) {
  if (!ticket || ticket.status !== 'paid') return ticket;
  if (isValidQrDataUrl(ticket.qr_data)) return ticket;

  const { qrData } = await generateQrAssets(ticket.ticket_code);
  await pool.query('UPDATE tickets SET qr_data = ? WHERE id = ?', [qrData, ticket.id]);
  return { ...ticket, qr_data: qrData };
}

module.exports = {
  isValidQrDataUrl,
  generateQrAssets,
  ensureValidTicketQr
};
