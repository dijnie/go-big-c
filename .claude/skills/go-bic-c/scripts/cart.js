#!/usr/bin/env node
// View / add to the GO!/Big C cart. Headless login via .env.
//
// Usage:
//   node cart.js view
//   node cart.js add --barcode 2623115 --count 2 [--scheme 130]   # dry-run (prints only)
//   node cart.js add --barcode 2623115 --count 2 --scheme 130 --confirm   # really add
//
// Safety: `add` is DRY-RUN by default and only mutates the real cart with --confirm.
'use strict';

const { cartView, cartSave } = require('./lib/cart');
const { flashsaleItems } = require('./lib/flashsale');
const { listProducts } = require('./lib/products');
const { fmtVnd } = require('./lib/format');

function parseArgs(argv) {
  const a = { cmd: argv[2], barcode: null, keyword: null, count: 1, scheme: null, confirm: false, json: false };
  for (let i = 3; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--barcode') a.barcode = argv[++i];
    else if (k === '--keyword') a.keyword = argv[++i];
    else if (k === '--count') a.count = parseInt(argv[++i], 10) || 1;
    else if (k === '--scheme') a.scheme = argv[++i];
    else if (k === '--confirm') a.confirm = true;
    else if (k === '--json') a.json = true;
  }
  return a;
}

async function resolveProduct({ barcode, keyword, scheme }) {
  let candidates;
  if (scheme) candidates = await flashsaleItems({ schemeId: scheme });
  else candidates = await listProducts({ search: keyword || barcode, limit: 50 });
  if (barcode) return candidates.find((p) => String(p.barcode) === String(barcode)) || null;
  return candidates[0] || null;
}

function printCart(view) {
  const items = (view && view.listProduct) || [];
  console.log(`Giỏ hàng: ${items.length} mục`);
  let total = 0;
  for (const p of items) {
    const unit = p.price ?? p.promotion_price ?? 0;
    const qty = p.count_old ?? p.count ?? 0;
    total += unit * qty;
    console.log(`  [${p.id_product ?? p.id}] ${p.name}  ·  x${qty}  ·  ${fmtVnd(unit)}`);
  }
  console.log(`Tạm tính: ${fmtVnd(total)}`);
}

async function main() {
  const a = parseArgs(process.argv);

  if (a.cmd === 'view' || !a.cmd) {
    const v = await cartView();
    if (a.json) return console.log(JSON.stringify(v, null, 2));
    return printCart(v);
  }

  if (a.cmd === 'add') {
    if (!a.barcode && !a.keyword) {
      console.error('add: cần --barcode <bc> hoặc --keyword <từ khóa>');
      process.exit(1);
    }
    const product = await resolveProduct(a);
    if (!product) {
      console.error('add: không tìm thấy sản phẩm');
      process.exit(1);
    }
    const unit = product.price ?? product.promotion_price ?? 0;
    console.log('Sẽ thêm vào giỏ:');
    console.log(`  ${product.name}`);
    console.log(`  barcode ${product.barcode} · x${a.count} · ${fmtVnd(unit)}/sp · tổng ${fmtVnd(unit * a.count)}`);
    if (product.schemeId) console.log(`  (flash sale scheme ${product.schemeId})`);

    if (!a.confirm) {
      console.log('\n[DRY-RUN] chưa thêm thật. Thêm --confirm để thực sự thêm vào giỏ.');
      return;
    }
    const res = await cartSave(product, a.count);
    console.log('\nĐã gửi:', res.status, res.message || '', res.stuck ? '→ đã vào giỏ ✅' : '→ KHÔNG vào giỏ (hết hàng?) ❌');
    printCart(await cartView());
    return;
  }

  if (a.cmd === 'remove') {
    if (!a.barcode) {
      console.error('remove: cần --barcode <bc>');
      process.exit(1);
    }
    const view = await cartView();
    const item = (view.listProduct || []).find((p) => String(p.barcode) === String(a.barcode));
    if (!item) {
      console.error('remove: không thấy món này trong giỏ');
      process.exit(1);
    }
    console.log(`Sẽ bỏ khỏi giỏ: ${item.name}`);
    if (!a.confirm) {
      console.log('[DRY-RUN] thêm --confirm để bỏ thật.');
      return;
    }
    const res = await cartSave(item, 0, { remove: true });
    console.log('Kết quả:', res.status, res.message || '');
    printCart(await cartView());
    return;
  }

  console.error('Lệnh không hợp lệ. Dùng: view | add | remove');
  process.exit(1);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
