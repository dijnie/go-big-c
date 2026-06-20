// Product listing & search on /api/order2_listProduct, using a logged-in session.
// Auto-relogins once if the access token has expired.
'use strict';

const { api, STOREID } = require('./client');
const { getSession } = require('./session');

function buildBody({ filter = '', search = null, page = 1 }) {
  const store = Number(STOREID);
  const body = { filter_by: filter, page, store, sitecode: store, platform: 2, hourDelivery: 0, pmh_id: null, lang: 'vi' };
  if (search != null) body.search = search;
  return body;
}

function isExpired(resp) {
  return resp.json && resp.json.status === 'error' && /token is not available/i.test(resp.json.message || '');
}

// Returns the products array. opts: { filter, search, page, limit }.
async function listProducts(opts = {}) {
  let session = await getSession();
  let resp = await call(session, opts);
  if (isExpired(resp)) {
    session = await getSession({ force: true });
    resp = await call(session, opts);
  }
  if (!resp.json || !resp.json.products) {
    throw new Error(`listProducts failed: ${JSON.stringify(resp.json).slice(0, 160)}`);
  }
  const products = resp.json.products;
  return opts.limit ? products.slice(0, opts.limit) : products;
}

function call(session, opts) {
  return api('/api/order2_listProduct', buildBody(opts), {
    token: session.token,
    apiclientid: session.apiclientid,
    query: { platform: 2, lang: 'vi' },
  });
}

module.exports = { listProducts };
