#!/usr/bin/env node
// Flash-sale (giảm giá sốc) products on GO!/Big C. Auto headless login via .env.
// Usage:
//   node flashsale.js                    # list active flash-sale schemes
//   node flashsale.js --scheme 83        # products in a scheme
//   node flashsale.js --all [--limit 50] # items across all active schemes (deduped)
'use strict';

const { listFlashsales, flashsaleItems } = require('./lib/flashsale');
const { dedupeProducts } = require('./lib/merge');
const { printProducts } = require('./lib/format');

function parseArgs(argv) {
  const a = { scheme: null, all: false, limit: 50, json: false };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--scheme') a.scheme = argv[++i];
    else if (k === '--all') a.all = true;
    else if (k === '--limit') a.limit = parseInt(argv[++i], 10) || 50;
    else if (k === '--json') a.json = true;
  }
  return a;
}

// Pull scheme ids out of the (loosely-typed) list-flashsale payload.
function schemeIds(payload) {
  const arr = Array.isArray(payload) ? payload : (payload && (payload.list || payload.data || payload.schemes)) || [];
  return arr.map((s) => s.schemeId ?? s.id ?? s.scheme_id).filter((x) => x != null);
}

async function main() {
  const args = parseArgs(process.argv);

  if (args.scheme) {
    const items = await flashsaleItems({ schemeId: args.scheme });
    if (args.json) return console.log(JSON.stringify(items, null, 2));
    return printProducts(items.slice(0, args.limit), `flash sale scheme ${args.scheme}`);
  }

  const payload = await listFlashsales({});
  const ids = schemeIds(payload);

  if (!args.all) {
    if (args.json) return console.log(JSON.stringify(payload, null, 2));
    console.log(`Flash sale đang diễn ra: ${ids.length} đợt → schemeId ${ids.join(', ') || '(none)'}`);
    console.log('Xem sản phẩm: node flashsale.js --scheme <id>   |   gộp tất cả: --all');
    return;
  }

  let all = [];
  for (const id of ids) {
    try {
      all.push(...(await flashsaleItems({ schemeId: id })));
    } catch {}
  }
  const deduped = dedupeProducts(all).slice(0, args.limit);
  if (args.json) return console.log(JSON.stringify(deduped, null, 2));
  printProducts(deduped, `flash sale (${ids.length} đợt, đã gộp & dedupe)`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
