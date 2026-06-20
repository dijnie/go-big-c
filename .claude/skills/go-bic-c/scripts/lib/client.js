// Low-level transport for sieuthi-go.vn: .env loading, cookie jar, nxquid bootstrap,
// and signed JSON requests. Higher-level login/session lives in session.js.
'use strict';

const fs = require('fs');
const path = require('path');
const { makeSign, makeBodySignature } = require('./signing');

// --- .env loader (zero-dep) ---
(function loadDotenv() {
  let raw;
  try {
    raw = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const val = m[2].replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
    if (process.env[m[1]] === undefined) process.env[m[1]] = val;
  }
})();

const BASE_URL = process.env.GOBIC_BASE_URL || 'https://sieuthi-go.vn';
const STOREID = process.env.GOBIC_STOREID || '104';
const LANG = process.env.GOBIC_LANG || 'vi';
const PLATFORM = process.env.GOBIC_PLATFORM || '2';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36';

// --- cookie jar ---
const jar = {};
function absorb(res) {
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const line of list) {
    const kv = line.split(';')[0];
    const i = kv.indexOf('=');
    if (i > 0) jar[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
  }
}
const cookieStr = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
const setCookie = (k, v) => { jar[k] = v; };

// --- signed JSON request ---
// opts: { token, apiclientid, query, method }
async function api(pathname, body, opts = {}) {
  const { token = '', apiclientid = '', query = {}, method = 'POST' } = opts;
  const url = new URL(pathname, BASE_URL);
  url.search = new URLSearchParams({ platform: PLATFORM, lang: LANG, ...query }).toString();

  const headers = {
    accept: 'application/json, text/plain, */*',
    'content-type': 'application/json;charset=UTF-8',
    apiclientid: String(apiclientid),
    bucode: 'goh',
    clientapplication: 'goweb',
    clientid: String(apiclientid),
    language: LANG,
    origin: BASE_URL,
    referer: BASE_URL + '/',
    osclient: 'IOS 18.0',
    platform: 'web',
    storebuid: '1',
    storeid: String(STOREID),
    devicename: 'Unknown Device',
    sign: makeSign(token, String(apiclientid)),
    'user-agent': UA,
    cookie: cookieStr(),
  };
  if (token) headers.token = token;
  if (body !== undefined) {
    const sig = makeBodySignature(body);
    headers['x-signature'] = sig;
    headers['x-csrf-token'] = sig;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  absorb(res);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response (HTTP ${res.status}) from ${pathname}: ${text.slice(0, 120)}`);
  }
  return { status: res.status, json };
}

// --- nxquid bot-gate: homepage 302-to-self sets the cookie; fetch twice ---
async function primeNxquid() {
  for (let i = 0; i < 2; i++) {
    const res = await fetch(BASE_URL + '/', {
      headers: { 'user-agent': UA, cookie: cookieStr() },
      redirect: 'manual',
    });
    absorb(res);
    await res.text();
  }
  return Boolean(jar.__nxquid);
}

module.exports = { api, primeNxquid, cookieStr, setCookie, BASE_URL, STOREID, LANG, PLATFORM };
