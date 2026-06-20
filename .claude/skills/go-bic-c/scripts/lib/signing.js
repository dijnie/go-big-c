// Request signing for sieuthi-go.vn, reverse-engineered from the frontend bundle.
//
//   sign        = MD5(token + apiclientid + SECRET)         -- session-constant, body-independent
//   x-signature = HMAC_SHA256(SECRET, JSON.stringify({body})) -- per request body
//   x-csrf-token = same construction as x-signature (body varies per call)
//
// SECRET is the hard-coded `e1` constant from the app bundle (CryptoJS HMAC key
// and the salt appended for `sign`). Update SIGNING_SECRET if the site rotates it.
'use strict';

const crypto = require('crypto');

const SIGNING_SECRET =
  process.env.GOBIC_SECRET || 'JI82u7&Ue932-suIbIGC-829jsPHe81=Jdu39d8#jds--';

// sign header: MD5(token + apiclientid + secret)
function makeSign(token, apiclientid) {
  return crypto.createHash('md5').update(token + apiclientid + SIGNING_SECRET, 'utf8').digest('hex');
}

// x-signature / x-csrf-token: HMAC-SHA256(secret, JSON.stringify({body}))
function makeBodySignature(body) {
  return crypto.createHmac('sha256', SIGNING_SECRET).update(JSON.stringify({ body })).digest('hex');
}

module.exports = { makeSign, makeBodySignature, SIGNING_SECRET };
