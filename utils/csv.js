/**
 * Membersihkan sel CSV dari risiko formula injection (Excel/LibreOffice) dan kutip ganda.
 */
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  text = text.replace(/\r?\n/g, ' ');
  if (/^[\s]*[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Membersihkan nama file unduhan CSV agar bebas path traversal & karakter berbahaya.
 */
function safeCsvFilename(name) {
  const cleaned = String(name || 'laporan.csv')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-');
  return cleaned.endsWith('.csv') ? cleaned : `${cleaned}.csv`;
}

/**
 * Membangun string CSV UTF-8 BOM dengan delimiter titik koma (kompatibel Excel Indonesia).
 */
function buildCsv(headers, records) {
  const lines = [headers, ...records].map((row) => row.map(csvCell).join(';'));
  return `\uFEFF${lines.join('\r\n')}`;
}

function sendCsv(res, filename, headers, records) {
  const csv = buildCsv(headers, records);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeCsvFilename(filename)}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(csv);
}

module.exports = { csvCell, safeCsvFilename, buildCsv, sendCsv };
