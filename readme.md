# go-bic-c — Claude Code skill

Shopping skill for **GO!/Big C** online supermarket (`sieuthi-go.vn`) in Vietnam. List promotions, search products, browse flash sales, and operate the cart — **fully headless** (no browser), logging in with phone + PIN automatically and computing every request signature itself.

Built against the live `sieuthi-go.vn` HTTP API. Listing, search, flash sale, and cart work today; order placement (checkout) is planned and guardrailed.

If you find this useful, consider giving it a star. ⭐

## What you get

- **Skill**: `.claude/skills/go-bic-c/SKILL.md` — invocation guide for the agent, covering the headless login flow, dedupe rules, and cart guardrails.
- **CLIs**: `.claude/skills/go-bic-c/scripts/` — `login.js`, `get-products.js`, `search-product.js`, `flashsale.js`, `cart.js`. Plain Node, no browser, no token copying.
- **Library**: `scripts/lib/` — `session.js` (bootstrap + login + 20-min session cache), `client.js` (transport, cookie jar, `__nxquid` gate, signed requests), `signing.js` (`sign` MD5 + `x-signature` HMAC-SHA256), `crypto.js` (AES-256-CBC SuffixIV for credentials), `cart.js` (merge-safe view/add/remove), and `products.js` · `flashsale.js` · `merge.js` · `format.js`.
- **Reference**: `references/api-endpoints.md` — endpoints, auth, signing, and crypto notes captured from the real API.

## Install

Drop the `.claude/` folder into your Claude Code project, then add credentials. No build step, no `npm install`.

```bash
# Clone or copy
cp -r .claude /path/to/your-project/

# Add your GO!/Big C account credentials
cp .claude/skills/go-bic-c/scripts/.env.example .claude/skills/go-bic-c/scripts/.env
# then edit .env:
#   PHONE_NUMBER=0900000000   # local format
#   PHONE_PIN=000000
#   GOBIC_STOREID=104         # which store (104 = GO! An Lạc)
```

Node 18+ required (uses built-in `fetch` — no dependencies).

## Usage

In Claude Code, invoke the skill directly or run the CLIs:

```bash
cd .claude/skills/go-bic-c/scripts

# Log in, print profile, cache the session
node login.js

# List products (best sellers; table or JSON)
node get-products.js --filter best_seller --limit 20
node get-products.js --json

# Search by Vietnamese keyword
node search-product.js "sữa tươi" --limit 20

# Flash sale: active schemes, one scheme, or all items merged + deduped
node flashsale.js
node flashsale.js --scheme 83
node flashsale.js --all

# Cart — add/remove are DRY-RUN by default; mutate the real cart only with --confirm
node cart.js view
node cart.js add --barcode 8935011861130 --count 1 --scheme 83
node cart.js add --barcode 8935011861130 --count 1 --scheme 83 --confirm
node cart.js remove --barcode 2623115 --confirm
```

The access token is cached in `.gobic-session.json` for ~20 minutes and auto-refreshed on expiry — no manual token copying.

## How it works

Headless login chains the same calls the website makes, with all signatures computed locally:

```
primeNxquid (pass the __nxquid bot gate via homepage)
  → POST /api/init           (guest token + real apiclientid)
  → set device_token cookie
  → loyalty-registration-search   (returns userName)
  → loyalty-auth-token            (password = AES-encrypted PIN)
  → access_token
```

Two things to know when reading data and writing to the cart:

- **Duplicates**: the same product can appear in `best_seller`, search, AND flash sale — dedupe with `lib/merge.js` (`dedupeProducts`), keyed on the real product id (`id` for listings, `id_product` for flash-sale items).
- **`loyalty-cart-save` REPLACES the whole cart** with the `listProduct` you send — `lib/cart.js` reads the current cart and merges so a single add preserves existing items. The API also returns `success` even when an item silently fails to add (out of stock / not deliverable); `cartSave` re-reads the cart and returns a `stuck` flag so agents can fall back to another SKU.

## Safety

This is a personal-automation tool running against your own account. Cart operations and (later) order placement involve **real money** — `add` / `remove` / `buy` are always **dry-run by default** and only execute for real with an explicit `--confirm` flag. Always review the printed summary before confirming.

## License

Personal-use automation against your own GO!/Big C account. Skill code is MIT.
