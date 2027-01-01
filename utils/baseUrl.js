function getBaseUrl(req) {
  const configured = String(process.env.APP_URL || process.env.BASE_URL || '').trim();
  if (configured) return configured.replace(/\/+$/, '');

  if (req) {
    const host = req.get && req.get('host');
    if (host) return `${req.protocol || 'http'}://${host}`;
  }

  return '';
}

module.exports = { getBaseUrl };
