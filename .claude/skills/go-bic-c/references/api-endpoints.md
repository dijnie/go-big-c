# GO!/Big C (sieuthi-go.vn) — API notes

Reverse-engineered from browser DevTools capture. Mobile-app-style API behind the web.

## Auth / session

Sent as **headers** (not cookies primarily):

| Header | Example | Notes |
|---|---|---|
| `token` | `f3328aec...` | Session/auth token. Required. |
| `storeid` | `104` | Which store to browse/order from |
| `apiclientid` | `8818329` | Client id |
| `language` | `vi` | |

Cookie string also sent; `device_token` + `storeid` present. Heavy `device_store`/`device_profile`
cookies are **not** required for listing.

## Signing — CRACKED & VERIFIED (universal)

Reverse-engineered from the app bundle (`pages/_app-*.js`). Implemented in `scripts/lib/signing.js`.

```
SECRET      = "JI82u7&Ue932-suIbIGC-829jsPHe81=Jdu39d8#jds--"   // bundle const `e1`
sign        = MD5(token + apiclientid + SECRET)                 // session-constant, NOT body-dependent
x-signature = HMAC_SHA256(SECRET, JSON.stringify({ body }))     // per request body
x-csrf-token= same construction (body varies)
```
Source: `hashString=s=>MD5(s)`, `generateSignature=({body})=>HMAC_SHA256(e1, JSON.stringify({body}))`.
**Verified** against two independent captured (token→sign) pairs and the listing x-signature — exact match.

Enforcement: listing/pagination tolerate missing/wrong signatures; **search + auth + cart/checkout
enforce them**. The skill now always computes them, so this is solved.

## Auth model (the real blocker)

Two token tiers:
1. **Guest/device token** — short-lived. Minted by `POST /api/token-init`. Enough for listing.
2. **Logged-in user token** — from `POST /api/loyalty-auth-token` (OAuth password grant). Required for
   `search`, cart, checkout. Failing it → `{"message":"token is not available","code":"403"}`.

Login chain: `loyalty-registration-search` → `loyalty-auth-login-checker` → `loyalty-auth-token`.
Credentials (phone/username/password) are **AES-256-CBC** encrypted client-side
(`encryptAES256CBCSuffixIV`, key derived from seed `e0="#VOUCHERBIGCSTARSEED"`) before sending.
`client_secret=499D56FA-B47B-5199-BA61-B298D431C318`, `client_id=internal-client`.

### nxquid bot gate — PASSABLE headless
`__nxquid` cookie is set by the homepage via a 302-to-self. Fetching `GET /` twice with a cookie
jar (manual redirect) yields a valid `__nxquid` that passes API calls. No JS challenge needed.

## Endpoints

### POST `/api/order2_listProduct` — list products ✅ working
Query: `?platform=2&lang=vi`
Body:
```json
{"filter_by":"best_seller","page":1,"store":104,"sitecode":104,"platform":2,"hourDelivery":0,"pmh_id":null,"lang":"vi"}
```
- `filter_by`: `best_seller` (others unknown — capture more)
- `page`: pagination works
- `search`: adding a `search` field requires a valid `sign` (403 otherwise)

Response (trimmed):
```json
{"status":"success","products":[
  {"id":519660,"name":"Má đùi gà GO! VietGAP 500g - 01740","price":40000,
   "promotion_price":null,"barcode":"2601740","thumbnail":["https://cdn.go-vietnam.vn/..."]}
]}
```

### POST `/api/order2_listProduct` with `search` — search ✅ (needs logged-in token)
Body adds `search: "<keyword>"`. Signature now auto-computed. Returns 403
`token is not available` unless the `token` is a logged-in user token.

### Flash sale (giảm giá sốc) ✅ wired (`lib/flashsale.js`)
- `GET /api/flashsale-list-flashsale?storeID=5&page=1` → active schemes (⚠️ flaky, sometimes 504).
- `POST /api/flashsale-items` `{page, storeSiteCode:104, schemeId, platform:2, lang:"vi"}`
  → products under `json.list`. Each item has `id` (flash-sale line id) **and `id_product`**
  (the real product id). Expired schemes return `list: []`.
- **Dedupe:** a product can appear in best_seller + search + flash sale. Key on the real product
  id (`id` for listings, `id_product` for flash sale) — see `lib/merge.js`. Measured overlap:
  flash-sale product `11515` also in best_seller.

### Cart ✅ wired (`lib/cart.js`) — needs logged-in token
- `GET /api/loyalty-cart-view?storeId=5&platform=2&lang=vi` → cart under `json.listProduct`
  (items have `count_old`, `price`, `promotion_price`, `barcode`, `schemeId`, `type`).
- `POST /api/loyalty-cart-save?storeId=5&lang=vi`. ⚠️ **REPLACES the whole cart** with the
  `listProduct` array sent — to add one item you must resend existing lines + the new one,
  else the cart is wiped. `lib/cart.js` reads the cart and merges automatically.
  Body shape: `{listProduct:[{id, barcode, count, schemeId, gift:[], type, hour_delivery}],
  message_product_add:<full product>, newItem:<full product>, countStock, isRemove, barcodeRemove,
  many empty voucher arrays, platform:2, lang:"vi"}`. `storeId=5` is the loyalty BU store.
  Works for BOTH flash-sale items (`type:1`, `schemeId` present, `id`=flash-sale line id) and
  regular products (`type:0`, NO `schemeId`, `id`=product id). Earlier "plain products fail" was a
  bug (defaulted `type:1`) — fixed.
  ⚠️ **Silent-fail:** the API returns `status:"success"` even when an item is NOT added (out of
  stock / not deliverable from the store — observed with several egg SKUs). Always re-read the cart
  to verify; `cartSave` returns a `stuck` flag for this.

### Other discovered endpoints (from bundle, not yet wired)
`token-init` (mint guest token), `loyalty-auth-token` (login), `cart-view-check-out`,
`get-user-profile`, `get-last-order`, `flashsale-items`, `fresh-listProduct`,
`get-categories`, `catalog-get-catalog-by-store`, `booking-time`, `calculate-lead-time`,
`distance-fee`. Buy flow ≈ add-to-cart → `cart-view-check-out` → place order → payment.

## Headless auto-login — SOLVED ✅ (`scripts/lib/session.js`)

Full PIN login works purely over HTTP, no browser. Verified end-to-end (login → access_token →
authenticated search returns results).

### AES credential crypto (`scripts/lib/crypto.js`)
```
encrypt(s) = base64( AES-256-CBC(s, KEY, randomIV, Pkcs7).ciphertext ‖ IV )   // IV suffixed
KEY        = "xWCSL7c7C526TIQKimhiBNjqd3buwx5r"   // bundle e3 (prod; e4 is dev key)
```
Verified: decrypts captured `identifier` → `0900000000`, `password` → `000000`.

### The chain
1. **nxquid** — `GET /` ×2 (manual redirect, cookie jar).
2. **`POST /api/init`** (apiclientid `8818329`) → guest `token` + **real `apiclientid` `8709296`**
   in the response. Body `{api_version:"1.0.0",name:"go_website",platform_version:"13",uid:null,
   platform_name:"web",notificationToken:""}`.
   ⚠️ **All calls after init must use apiclientid `8709296`** (header + `sign`), else 403
   `token is not available`. This was the key unlock.
3. **device_token cookie** = `{encode: AES_e3(JSON.stringify({apiclientid, token,
   session:{user:{apiclientid, token}}}))}`. Loyalty API routes decrypt this to read the session.
4. **`POST /api/loyalty-registration-search?sitecode=104`** `{identifier: enc(phone), storeID: 5}`
   → returns `message.data.userName` (the encrypted username — pass through, don't compute it).
5. (optional) **`/api/loyalty-auth-login-checker`** `{phone: enc(phone), channel:null}`.
6. **`POST /api/loyalty-auth-token`** `{username: <userName from step 4>, password: enc(PIN),
   grant_type:"password", client_id:"internal-client",
   client_secret:"499D56FA-B47B-5199-BA61-B298D431C318"}` → `message.access_token` + `user_profile`.
7. Use `access_token` as the `token` header for search/cart/checkout.

Phone format = local `0900000000` (NOT +84). PIN login (`signin_submit_pin`).

## Open questions
- Buy: capture add-to-cart + `cart-view-check-out` + place-order + payment cURLs (deferred).
- Token TTL not measured precisely; session cache set to 20 min with auto-relogin on 403.
- `filter_by` values beyond `best_seller`; category endpoints (`get-categories`,
  `catalog-get-catalog-by-store`) not yet wired.
