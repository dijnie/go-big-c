#!/usr/bin/env node
// Search products by keyword on GO!/Big C. Auto headless login via phone+PIN (.env).
// Usage: node search-product.js "sữa tươi" [--page 1] [--limit 20] [--json]
'use strict';

const { listProducts } = require('./lib/products');
const { printProducts } = require('./lib/format');

function parseArgs(argv) {
  const a = { keyword: '', page: 1, limit: 20, json: false };
  const rest = [];
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--page') a.page = parseInt(argv[++i], 10) || 1;
    else if (k === '--limit') a.limit = parseInt(argv[++i], 10) || 20;
    else if (k === '--json') a.json = true;
    else rest.push(k);
  }
  a.keyword = rest.join(' ').trim();
  return a;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.keyword) {
    console.error('Usage: node search-product.js "keyword" [--page N] [--limit N] [--json]');
    process.exit(1);
  }
  const products = await listProducts({ filter: '', search: args.keyword, page: args.page, limit: args.limit });
  if (args.json) return console.log(JSON.stringify(products, null, 2));
  printProducts(products, `tìm "${args.keyword}"`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
