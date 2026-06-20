// Flash-sale (giảm giá sốc) listing on GO!/Big C, using a logged-in session.
//   GET  /api/flashsale-list-flashsale?storeID=&page=  → active flash-sale schemes
//   POST /api/flashsale-items  {schemeId, storeSiteCode, page}  → products in a scheme
'use strict';

const { api, STOREID } = require('./client');
const { getSession } = require('./session');

// Flash-sale "store" id differs from the shopping store; default 5 (matches capture).
const FS_STORE = process.env.GOBIC_FLASHSALE_STOREID || '5';

async function withSession(fn) {
  let session = await getSession();
  let resp = await fn(session);
  const expired = resp.json && resp.json.status === 'error' && /token is not available/i.test(resp.json.message || '');
  if (expired) {
    session = await getSession({ force: true });
    resp = await fn(session);
  }
  return resp;
}

// List active flash-sale schemes. Returns the raw `message` payload.
async function listFlashsales({ page = 1 } = {}) {
  const resp = await withSession((s) =>
    api('/api/flashsale-list-flashsale', undefined, {
      method: 'GET',
      token: s.token,
      apiclientid: s.apiclientid,
      query: { storeID: FS_STORE, page },
    }),
  );
  return resp.json && resp.json.message;
}

// Products inside a flash-sale scheme. Returns the array of items.
async function flashsaleItems({ schemeId, page = 1 } = {}) {
  if (schemeId == null) throw new Error('flashsaleItems: schemeId required');
  const resp = await withSession((s) =>
    api('/api/flashsale-items', { page, storeSiteCode: Number(STOREID), schemeId: Number(schemeId), platform: 2, lang: 'vi' }, {
      token: s.token,
      apiclientid: s.apiclientid,
      query: { platform: 2, lang: 'vi' },
    }),
  );
  // Items are returned under `list`. Each has `id` (flash-sale line id) and
  // `id_product` (the real product id — use it to dedupe against normal listings).
  if (resp.json && Array.isArray(resp.json.list)) return resp.json.list;
  throw new Error(`flashsaleItems failed: ${JSON.stringify(resp.json).slice(0, 200)}`);
}

module.exports = { listFlashsales, flashsaleItems };
