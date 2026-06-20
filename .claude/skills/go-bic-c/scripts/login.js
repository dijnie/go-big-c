#!/usr/bin/env node
// Force a fresh headless login (phone+PIN from .env) and print the account profile.
// Usage: node login.js
'use strict';

const { login } = require('./lib/session');

async function main() {
  const s = await login(process.env.PHONE_NUMBER, process.env.PHONE_PIN);
  const p = s.profile || {};
  console.log('Login OK');
  console.log('  access_token:', s.token);
  console.log('  apiclientid :', s.apiclientid);
  console.log('  user id     :', p.id ?? '-');
  console.log('  card        :', p.virtual_card_id ?? '-');
  console.log('  cached      : .gobic-session.json (20 min)');
}

main().catch((e) => {
  console.error('LOGIN FAILED:', e.message);
  process.exit(1);
});
