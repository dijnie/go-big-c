// Cart operations on GO!/Big C loyalty cart, using a logged-in session.
//   GET  /api/loyalty-cart-view?storeId=5&platform=2&lang=vi
//   POST /api/loyalty-cart-save?storeId=5&lang=vi   (add / update / remove an item)
'use strict';

const { api } = require('./client');
const { getSession } = require('./session');
const { productId } = require('./merge');

// Loyalty cart "store" id (the BU store, distinct from the shopping store).
const LOYALTY_STORE = process.env.GOBIC_LOYALTY_STOREID || '5';

async function withSession(fn) {
  let s = await getSession();
  let resp = await fn(s);
  const expired = resp.json && resp.json.status === 'error' && /token is not available/i.test(resp.json.message || '');
  if (expired) {
    s = await getSession({ force: true });
    resp = await fn(s);
  }
  return resp;
}

// View the current cart. Returns the raw `message` payload.
async function cartView() {
  const resp = await withSession((s) =>
    api('/api/loyalty-cart-view', undefined, {
      method: 'GET',
      token: s.token,
      apiclientid: s.apiclientid,
      query: { storeId: LOYALTY_STORE, platform: 2, lang: 'vi' },
    }),
  );
  return resp.json;
}

// Compact cart line from a product object (listing/search/flashsale/cart-view).
// Regular products: `id` = product id, `type` = 0, no schemeId.
// Flash-sale items: `id` = flash-sale line id, `type` = 1, `schemeId` present.
function cartLine(product, count) {
  const line = {
    id: product.id,
    barcode: product.barcode,
    count,
    gift: [],
    type: product.type || 0,
    hour_delivery: product.hour_delivery || 0,
  };
  if (product.schemeId) line.schemeId = product.schemeId;
  return line;
}

// IMPORTANT: loyalty-cart-save REPLACES the whole cart with `listProduct`. To add an
// item we must resend existing lines + the new one, else the cart is clobbered.
// `existing` is the cart-view `listProduct` array.
function buildSaveBody(product, count, { remove = false, existing = [] } = {}) {
  const item = { ...product, count };
  const lines = existing
    .filter((it) => String(it.barcode) !== String(product.barcode)) // drop the one we're (re)setting
    .map((it) => cartLine(it, it.count_old ?? it.count ?? 1));
  if (!remove) lines.push(cartLine(product, count));
  return {
    listProduct: lines,
    barcodeRemove: remove ? product.barcode : null,
    listVoucher: [], listPmh: [], listVoucherDelivery: [], listCouponGoLoyalty: [],
    listLoyaltyGoVoucher: [], listLoyaltyVoucher: [],
    isRemoveQuick: false, isConfirm: false, lisVoucherAdded: [],
    isRemove: remove, voucherRemove: null,
    platform: 2,
    message_product_add: item,
    idLevel: 0,
    countStock: count,
    newItem: item,
    isGift: false,
    lang: 'vi',
  };
}

// Add/update a product in the cart, preserving existing items. `product` is a product
// object; `count` the quantity. Pass { remove: true } to remove it.
// Returns { status, message, stuck } — `stuck` confirms the item is actually in the cart
// afterwards (the API returns success even when an item silently fails, e.g. out of stock).
async function cartSave(product, count, opts = {}) {
  const current = await cartView();
  const existing = (current && current.listProduct) || [];
  const body = buildSaveBody(product, count, { ...opts, existing });
  const resp = await withSession((s) =>
    api('/api/loyalty-cart-save', body, {
      token: s.token,
      apiclientid: s.apiclientid,
      query: { storeId: LOYALTY_STORE, lang: 'vi' },
    }),
  );
  const after = await cartView();
  const present = (after.listProduct || []).some((it) => String(it.barcode) === String(product.barcode));
  return { status: resp.json && resp.json.status, message: resp.json && resp.json.message, stuck: opts.remove ? !present : present };
}

module.exports = { cartView, cartSave, buildSaveBody, cartLine, productId, LOYALTY_STORE };
