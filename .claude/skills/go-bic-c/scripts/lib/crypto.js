// AES-256-CBC "SuffixIV" crypto for sieuthi-go.vn, reverse-engineered from the bundle.
//
//   encrypt(plaintext) = base64( AES-256-CBC(plaintext, key, randomIV, Pkcs7).ciphertext ‖ IV )
//   decrypt(b64)       = AES-256-CBC.decrypt( bytes[:-16], key, iv=bytes[-16:] )
//
// Key is the bundle const `e6 = isDev() ? e4 : e3`; production (`e2="real"`) → e3.
// Verified: decrypts captured `identifier` → phone "0900000000" and `password` → PIN.
'use strict';

const crypto = require('crypto');

const PROD_KEY = 'xWCSL7c7C526TIQKimhiBNjqd3buwx5r'; // e3
const DEV_KEY = 'qFkenrTwgVNvdsDgXWAOlhYO5Hud6PJk'; // e4
const KEY = Buffer.from(process.env.GOBIC_AES_KEY || PROD_KEY, 'utf8');

// Encrypt a string → base64(ciphertext ‖ iv). Random 16-byte IV appended as suffix.
function encryptSuffixIV(plaintext) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', KEY, iv);
  const ct = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  return Buffer.concat([ct, iv]).toString('base64');
}

// Decrypt base64(ciphertext ‖ iv) → string. `asJson` parses the result.
function decryptSuffixIV(b64, asJson = false) {
  const raw = Buffer.from(b64, 'base64');
  const ct = raw.subarray(0, raw.length - 16);
  const iv = raw.subarray(raw.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-cbc', KEY, iv);
  const out = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  return asJson ? JSON.parse(out) : out;
}

module.exports = { encryptSuffixIV, decryptSuffixIV, PROD_KEY, DEV_KEY };
