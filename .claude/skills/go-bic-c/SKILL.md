---
name: go-bic-c
description: Get products on sale, search, and (planned) buy on GO!/Big C (sieuthi-go.vn) Vietnam. Use when the user wants to list/search GO! or Big C supermarket products, check prices/promotions, or shop from sieuthi-go.vn. Fully headless — logs in automatically with phone+PIN.
metadata:
  author: claudekit
  version: "1.0.0"
  maturity: beta
---

# go-bic-c

Interact with **GO!/Big C** online supermarket (`sieuthi-go.vn`) via its HTTP API.
Fully **headless** (no browser): the skill bootstraps a session and logs in with
phone + PIN automatically, computing all request signatures itself.

## Setup

Put credentials in `scripts/.env` (copy from `.env.example`):
```
PHONE_NUMBER=0900000000   # local format
PHONE_PIN=000000
GOBIC_STOREID=104         # which store (104 = GO! An Lạc)
```
Node ≥ 18 (built-in `fetch`). No `npm install`.

## Commands

```bash
cd scripts
node login.js                              # force login, show profile + cache session
node get-products.js --filter best_seller --limit 20
node get-products.js --json
node search-product.js "sữa tươi" --limit 20
node flashsale.js                          # list active flash-sale schemes
node flashsale.js --scheme 83              # products in a flash-sale scheme
node flashsale.js --all                    # all flash-sale items, merged + deduped
```
Session (access token) is cached in `.gobic-session.json` for 20 min and
auto-refreshed on expiry. No manual token copying.

**Duplicates:** the same product can appear in best_seller, search, AND flash sale.
Dedupe across sources with `lib/merge.js` (`dedupeProducts`) — it keys on the real
product id (`id` for listings, `id_product` for flash-sale items).

## How it works (headless login)

`primeNxquid` (pass the `__nxquid` bot gate via homepage) → `POST /api/init`
(guest token + real `apiclientid`) → set `device_token` cookie →
`loyalty-registration-search` (returns `userName`) → `loyalty-auth-token`
(`password` = AES-encrypted PIN) → **access_token**. All `sign` / `x-signature`
headers are computed locally. Full detail in `references/api-endpoints.md`.

## Cart ✅ (guardrailed)

```bash
node cart.js view                                        # read-only
node cart.js add --barcode 8935011861130 --count 1 --scheme 83   # dry-run
node cart.js add --barcode 8935011861130 --count 1 --scheme 83 --confirm
node cart.js remove --barcode 2623115 --confirm
```
`add`/`remove` are **dry-run by default**; mutate the real cart only with `--confirm`.

Works for both **flash-sale items** (`type:1` + `schemeId`) and **regular products**
(`type:0`, no `schemeId`) — `lib/cart.js` sets these automatically.

Two gotchas handled by `lib/cart.js`:
- ⚠️ **`loyalty-cart-save` REPLACES the whole cart** with the `listProduct` sent — it reads
  the current cart and merges so a single add preserves existing items.
- ⚠️ **The API returns `success` even when an item silently fails to add** (e.g. out of
  stock / not deliverable from the store). `cartSave` re-reads the cart and returns a
  `stuck` flag; agents should check it and fall back to another SKU.

Agentic example (real run): "dinner for 3, balanced, ≤200k" → searched catalog, planned a
menu, added 6 items with out-of-stock fallback, landed at 198.9k. See README/journal.

## Buy / place order 🚧 (planned, guardrailed)

Cart works; checkout (`cart-view-check-out`) + payment endpoints not captured yet.
**Safety:** `buy` will run **dry-run by default** and only submit a real paid order
with an explicit `--confirm` flag.

## Files

- `scripts/login.js` · `get-products.js` · `search-product.js` · `flashsale.js` · `cart.js` — CLIs
- `scripts/lib/cart.js` — cart view/add/remove (merge-safe)
- `scripts/lib/session.js` — headless bootstrap + login + session cache
- `scripts/lib/client.js` — transport: .env, cookie jar, nxquid, signed requests
- `scripts/lib/signing.js` — `sign` (MD5) + `x-signature` (HMAC-SHA256)
- `scripts/lib/crypto.js` — AES-256-CBC SuffixIV for credentials
- `scripts/lib/products.js` · `flashsale.js` · `merge.js` · `format.js` — data + dedupe + output
- `references/api-endpoints.md` — endpoints, auth, signing, crypto notes

## Notes

Personal-automation tool against the user's own account. Order placement involves
real money — always confirm the printed summary before `--confirm`.
