#!/usr/bin/env node
// List products on sale from GO!/Big C. Auto headless login via phone+PIN (.env).
// Usage: node get-products.js [--filter best_seller] [--page 1] [--limit 20] [--json]
'use strict';

const { listProducts } = require('./lib/products');
const { printProducts } = require('./lib/format');

function parseArgs(argv) {
  const a = { filter: 'best_seller', page: 1, limit: 20, json: false };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--filter') a.filter = argv[++i];
    else if (k === '--page') a.page = parseInt(argv[++i], 10) || 1;
    else if (k === '--limit') a.limit = parseInt(argv[++i], 10) || 20;
    else if (k === '--json') a.json = true;
  }
  return a;
}

async function main() {
  const args = parseArgs(process.argv);
  const products = await listProducts({ filter: args.filter, page: args.page, limit: args.limit });
  if (args.json) return console.log(JSON.stringify(products, null, 2));
  printProducts(products, `filter="${args.filter}" · page ${args.page}`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
