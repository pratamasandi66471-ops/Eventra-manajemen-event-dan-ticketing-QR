const { pool } = require('../config/db');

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

function getAppUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function getProviderConfig(provider) {
  const definition = PROVIDERS[provider];
  if (!definition) return null;

  return {
    provider,
    clientId: process.env[definition.clientIdEnv] || '',
    clientSecret: process.env[definition.clientSecretEnv] || '',
    callbackUrl: `${getAppUrl()}/auth/${provider}/callback`,
    authorizeUrl: definition.authorizeUrl,
    tokenUrl: definition.tokenUrl,
    scope: definition.scope
  };
}

function buildAuthUrl(provider, state) {
  const config = getProviderConfig(provider);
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

async function exchangeCodeAndFetchProfile(provider, code) {
  const config = getProviderConfig(provider);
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
  providerLabel
};
