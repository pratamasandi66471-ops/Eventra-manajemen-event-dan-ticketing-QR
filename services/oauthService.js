const { pool } = require('../config/db');
const { getBaseUrl } = require('../utils/baseUrl');
const { createNotification } = require('./notificationService');

const PROVIDERS = {
  google: {
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile'
  },
  github: {
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email'
  },
  discord: {
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    authorizeUrl: 'https://discord.com/api/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    scope: 'identify email'
  }
};

function normalizeAllowedOrigin(raw) {
  try {
    const origin = new URL(String(raw || '').trim()).origin;
    const parsed = new URL(origin);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

    if (parsed.protocol !== 'https:' && !isLocalHttp) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function getAllowedOrigins() {
  const configured = [
    process.env.APP_URL,
    ...(process.env.ALLOWED_APP_ORIGINS || '').split(',')
  ];
  const origins = configured
    .map(normalizeAllowedOrigin)
    .filter(Boolean);
  return new Set(origins);
}

function resolveAppOrigin(req) {
  const allowedOrigins = getAllowedOrigins();
  let candidate = '';

  try {
    candidate = new URL(`${req.protocol}://${req.get('host')}`).origin;
  } catch {
    candidate = '';
  }

  if (candidate && allowedOrigins.has(candidate)) return candidate;
  return normalizeAllowedOrigin(process.env.APP_URL || getBaseUrl()) || 'http://localhost:3000';
}

function getCallbackUrl(provider, appOrigin) {
  if (provider === 'github') {
    return process.env.GITHUB_CALLBACK_URL || `${getBaseUrl()}/auth/github/callback`;
  }
  return `${appOrigin}/auth/${provider}/callback`;
}

function getProviderConfig(provider, appOrigin = getBaseUrl()) {
  const definition = PROVIDERS[provider];
  if (!definition) return null;

  return {
    provider,
    clientId: process.env[definition.clientIdEnv] || '',
    clientSecret: process.env[definition.clientSecretEnv] || '',
    callbackUrl: getCallbackUrl(provider, appOrigin),
    authorizeUrl: definition.authorizeUrl,
    tokenUrl: definition.tokenUrl,
    scope: definition.scope
  };
}

function buildAuthUrl(provider, state, appOrigin = resolveAppOrigin()) {
  const config = getProviderConfig(provider, appOrigin);
  if (!config) throw new Error(`Provider OAuth "${provider}" tidak didukung.`);

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callbackUrl,
    response_type: 'code',
    scope: config.scope,
    state
  });

  if (provider === 'google') {
    params.set('access_type', 'offline');
  }

  return `${config.authorizeUrl}?${params.toString()}`;
}

async function parseJsonResponse(response, provider) {
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(`Respons ${provider} tidak valid.`);
  }

  if (!response.ok) {
    throw new Error(body.error_description || body.message || `Gagal berkomunikasi dengan ${provider}.`);
  }
  return body;
}

async function exchangeCodeAndFetchProfile(provider, code, redirectUri) {
  const config = getProviderConfig(provider);
  if (config && redirectUri) config.callbackUrl = redirectUri;
  if (!config || !config.clientId || !config.clientSecret) {
    throw new Error(`Login dengan ${providerLabel(provider)} belum dikonfigurasi pada server.`);
  }

  const tokenBody = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: config.callbackUrl,
    grant_type: 'authorization_code'
  });

  const tokenResponse = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: tokenBody
  });
  const tokenData = await parseJsonResponse(tokenResponse, provider);
  if (!tokenData.access_token) {
    throw new Error(`Token akses ${providerLabel(provider)} tidak diterima.`);
  }

  const headers = {
    Authorization: `Bearer ${tokenData.access_token}`,
    'User-Agent': 'Eventra'
  };

  if (provider === 'google') {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers });
    const profile = await parseJsonResponse(response, provider);
    return {
      provider,
      providerId: String(profile.sub || ''),
      name: profile.name || profile.email || 'Pengguna Eventra',
      email: profile.email ? String(profile.email).trim().toLowerCase() : '',
      avatarUrl: profile.picture || null
    };
  }

  if (provider === 'github') {
    const userResponse = await fetch('https://api.github.com/user', { headers });
    const user = await parseJsonResponse(userResponse, provider);
    let email = user.email ? String(user.email).trim().toLowerCase() : '';

    if (!email) {
      const emailResponse = await fetch('https://api.github.com/user/emails', { headers });
      const emails = await parseJsonResponse(emailResponse, provider);
      const primaryVerified = emails.find((item) => item.primary && item.verified);
      email = primaryVerified ? String(primaryVerified.email).trim().toLowerCase() : '';
    }

    return {
      provider,
      providerId: String(user.id || ''),
      name: user.name || user.login || 'Pengguna Eventra',
      email,
      avatarUrl: user.avatar_url || null
    };
  }

  const response = await fetch('https://discord.com/api/users/@me', { headers });
  const profile = await parseJsonResponse(response, provider);
  const avatarUrl = profile.avatar
    ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
    : null;

  return {
    provider,
    providerId: String(profile.id || ''),
    name: profile.global_name || profile.username || 'Pengguna Eventra',
    email: profile.email ? String(profile.email).trim().toLowerCase() : '',
    avatarUrl
  };
}

async function findOrCreateOAuthUser(profile) {
  if (!profile.providerId || !profile.email) {
    throw new Error('Akun OAuth tidak menyediakan identitas atau email yang diperlukan.');
  }

  const [providerUsers] = await pool.query(
    'SELECT * FROM users WHERE auth_provider = ? AND provider_id = ? LIMIT 1',
    [profile.provider, profile.providerId]
  );
  if (providerUsers.length) return providerUsers[0];

  const [emailUsers] = await pool.query(
    'SELECT * FROM users WHERE email = ? LIMIT 1',
    [profile.email]
  );

  if (emailUsers.length) {
    const existing = emailUsers[0];
    if (existing.role === 'admin' || existing.role === 'staff') {
      throw new Error('Email akun tersebut sudah terdaftar sebagai akun admin/staff dan tidak dapat ditautkan otomatis.');
    }

    await pool.query(
      'UPDATE users SET auth_provider = ?, provider_id = ?, avatar_url = COALESCE(avatar_url, ?) WHERE id = ?',
      [profile.provider, profile.providerId, profile.avatarUrl, existing.id]
    );
    const [updated] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [existing.id]);
    return updated[0];
  }

  const [result] = await pool.query(
    `INSERT INTO users
      (name, email, password_hash, role, auth_provider, provider_id, avatar_url)
     VALUES (?, ?, NULL, 'participant', ?, ?, ?)`,
    [profile.name, profile.email, profile.provider, profile.providerId, profile.avatarUrl]
  );
  const [created] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [result.insertId]);
  await createNotification({
    userId: created[0].id,
    type: 'success',
    title: 'Selamat datang di Eventra',
    message: 'Akun OAuth Anda berhasil dibuat dan siap digunakan.',
    linkUrl: '/events'
  });
  return created[0];
}

function providerLabel(provider) {
  return provider === 'github' ? 'GitHub' : provider === 'discord' ? 'Discord' : 'Google';
}

module.exports = {
  getProviderConfig,
  buildAuthUrl,
  exchangeCodeAndFetchProfile,
  findOrCreateOAuthUser,
  providerLabel,
  resolveAppOrigin,
  normalizeAllowedOrigin
};
