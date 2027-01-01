const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.info('[mailer] SMTP belum dikonfigurasi; email konfirmasi dilewati.');
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS }
    });
  }
  return transporter;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

exports.sendTicketConfirmation = async ({ to, attendeeName, eventTitle, ticketCode, qrBuffer }) => {
  const mailer = getTransporter();
  if (!mailer) return { skipped: true };
  if (!qrBuffer) return { skipped: true };
  try {
    await mailer.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `E-ticket ${eventTitle} — ${ticketCode}`,
      text: `Halo ${attendeeName}, pemesanan tiket untuk ${eventTitle} berhasil. Kode tiket: ${ticketCode}. Tunjukkan QR Code terlampir saat check-in.`,
      html: `
        <div style="font-family:Arial,sans-serif;color:#0a0a0a;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:10px;padding:24px">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.2px;color:#047857;text-transform:uppercase">Eventra · E-Ticket</p>
          <h2 style="margin:0 0 12px;font-size:20px;color:#0a0a0a">Pemesanan Tiket Berhasil</h2>
          <p style="margin:0 0 12px;color:#374151;line-height:1.5">Halo ${escapeHtml(attendeeName)}, tiket Anda untuk <strong>${escapeHtml(eventTitle)}</strong> sudah aktif.</p>
          <p style="margin:0 0 16px;padding:10px 14px;background:#f5f5f5;border-radius:6px;font-family:monospace;font-size:14px"><strong>Kode Tiket:</strong> ${escapeHtml(ticketCode)}</p>
          <p style="margin:0 0 16px"><img src="cid:eventra-ticket-qr" alt="QR Code tiket" width="220" height="220" style="display:block;border:1px solid #e5e7eb;padding:12px;border-radius:10px"></p>
          <p style="margin:0;color:#6b7280;font-size:12px">Tunjukkan QR Code ini kepada petugas saat tiba di lokasi acara.</p>
        </div>
      `,
      attachments: [{
        filename: `${ticketCode}.png`,
        content: qrBuffer,
        contentType: 'image/png',
        cid: 'eventra-ticket-qr'
      }]
    });
    console.info(`[mailer] Email e-ticket terkirim ke ${to}.`);
    return { sent: true };
  } catch (error) {
    console.error('[mailer] Gagal mengirim email konfirmasi:', error.message);
    return { failed: true };
  }
};
