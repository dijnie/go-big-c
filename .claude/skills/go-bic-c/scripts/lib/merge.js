// Merge/dedupe products across sources (best_seller, search, flash sale).
// Normal listings key the product on `id`; flash-sale items key it on `id_product`
// (their `id` is a flash-sale line id). Dedupe on the real product id.
'use strict';

const productId = (p) => p.id_product ?? p.id;

// Returns products with duplicate product ids removed (first occurrence wins).
function dedupeProducts(products) {
  const seen = new Set();
  const out = [];
  for (const p of products) {
    const key = productId(p);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

module.exports = { productId, dedupeProducts };
