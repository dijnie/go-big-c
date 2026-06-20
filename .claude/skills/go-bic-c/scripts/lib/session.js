// Headless session for sieuthi-go.vn: bootstrap a guest token, log in with phone+PIN,
// cache the resulting access token, and auto-relogin on expiry.
//
// Flow (all pure HTTP, no browser):
//   primeNxquid → POST /api/init (guest token, real apiclientid)
//   → set device_token cookie → loyalty-registration-search (returns userName)
//   → loyalty-auth-token (username, password=enc(PIN)) → access_token
'use strict';

const fs = require('fs');
const path = require('path');
const { api, primeNxquid, cookieStr, setCookie } = require('./client');
const { encryptSuffixIV } = require('./crypto');

const INIT_ACI = process.env.GOBIC_INIT_APICLIENTID || '8818329'; // apiclientid for /api/init
const CLIENT_SECRET = '499D56FA-B47B-5199-BA61-B298D431C318';
const CACHE_FILE = path.join(__dirname, '..', '.gobic-session.json');
const CACHE_TTL_MS = 20 * 60 * 1000; // re-login after 20 min (tokens are short-lived)

// device_token cookie the loyalty API routes decrypt to extract the session token.
function deviceTokenCookie(apiclientid, token) {
  const payload = { apiclientid, token, session: { user: { apiclientid, token } } };
  return encodeURIComponent(JSON.stringify({ encode: encryptSuffixIV(JSON.stringify(payload)) }));
}

// Bootstrap a guest token. Returns { guest, apiclientid }.
async function bootstrap() {
  await primeNxquid();
  setCookie('NEXT_LOCALE', 'vi');
  const { json } = await api(
    '/api/init',
    { api_version: '1.0.0', name: 'go_website', platform_version: '13', uid: null, platform_name: 'web', notificationToken: '' },
    { apiclientid: INIT_ACI },
  );
  const guest = json && json.token;
  if (!guest) throw new Error('bootstrap: no guest token from /api/init');
  const apiclientid = String(json.apiclientid || INIT_ACI); // init returns the real client id
  setCookie('device_token', deviceTokenCookie(apiclientid, guest));
  return { guest, apiclientid };
}

// Full login with phone + PIN. Returns the cached session object.
async function login(phone, pin) {
  if (!phone || !pin) throw new Error('login: PHONE_NUMBER and PHONE_PIN required (.env)');
  const { guest, apiclientid } = await bootstrap();
  const ctx = { token: guest, apiclientid };

  const rs = await api('/api/loyalty-registration-search', { identifier: encryptSuffixIV(phone), storeID: 5 }, { ...ctx, query: { sitecode: 104 } });
  const data = rs.json && rs.json.message && rs.json.message.data;
  if (!data || !data.userName) throw new Error(`login: registration-search failed: ${JSON.stringify(rs.json).slice(0, 160)}`);
  if (data.loginWithPin === false) throw new Error('login: account requires OTP, not PIN');

  const at = await api('/api/loyalty-auth-token', {
    username: data.userName, password: encryptSuffixIV(pin),
    grant_type: 'password', client_id: 'internal-client', client_secret: CLIENT_SECRET,
  }, ctx);
  const msg = at.json && at.json.message;
  if (!msg || !msg.access_token) throw new Error(`login: auth-token failed: ${JSON.stringify(at.json).slice(0, 200)}`);

  const session = {
    token: msg.access_token,
    apiclientid,
    cookie: cookieStr(),
    profile: msg.user_profile || null,
    ts: Date.now(),
  };
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(session), { mode: 0o600 });
  } catch {}
  return session;
}

function loadCache() {
  try {
    const s = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (s && s.token && Date.now() - s.ts < CACHE_TTL_MS) return s;
  } catch {}
  return null;
}

// Restore cached cookies into the jar so authenticated calls carry nxquid/device_token.
function restoreCookies(cookie) {
  for (const part of (cookie || '').split('; ')) {
    const i = part.indexOf('=');
    if (i > 0) setCookie(part.slice(0, i), part.slice(i + 1));
  }
}

// Get a usable session (cached or fresh login). `force` ignores the cache.
async function getSession({ force = false } = {}) {
  if (!force) {
    const cached = loadCache();
    if (cached) {
      restoreCookies(cached.cookie);
      return cached;
    }
  }
  return login(process.env.PHONE_NUMBER, process.env.PHONE_PIN);
}

module.exports = { getSession, login, bootstrap };
