// Shared CLI formatting for product lists.
'use strict';

const { STOREID } = require('./client');
const { productId } = require('./merge');

const fmtVnd = (n) => (n == null ? '-' : Number(n).toLocaleString('vi-VN') + 'đ');

function printProducts(products, subtitle) {
  console.log(`Store ${STOREID} · ${subtitle} · ${products.length} sản phẩm\n`);
  for (const p of products) {
    // promotion_price (normal listing) or price vs price_normal (flash sale)
    const promo = p.promotion_price != null ? p.promotion_price : (p.price_normal ? p.price : null);
    const base = p.price_normal ? p.price_normal : p.price;
    const price = promo != null ? `${fmtVnd(promo)} (gốc ${fmtVnd(base)})` : fmtVnd(base);
    console.log(`[${productId(p)}] ${p.name}`);
    console.log(`    ${price}  ·  barcode ${p.barcode || '-'}`);
  }
}

module.exports = { printProducts, fmtVnd };
