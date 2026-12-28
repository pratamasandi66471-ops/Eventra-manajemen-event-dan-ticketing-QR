const DEFAULT_BANNER_PATH = '/images/event-placeholder.svg';

/**
 * Memvalidasi apakah URL aman untuk ditampilkan di atribut src/href.
 * Hanya mengizinkan protokol http/https atau path banner lokal.
 */
function isSafeBannerUrl(rawUrl) {
  if (!rawUrl) return true;
  const value = String(rawUrl).trim();
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return /^\/(?:images|uploads\/events)\/[a-zA-Z0-9/_\-.]+$/.test(value);
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Mengembalikan URL banner yang sudah tervalidasi atau placeholder lokal jika tidak valid/kosong.
 */
function safeBannerUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value || !isSafeBannerUrl(value)) return DEFAULT_BANNER_PATH;
  return value;
}

module.exports = { DEFAULT_BANNER_PATH, isSafeBannerUrl, safeBannerUrl };
