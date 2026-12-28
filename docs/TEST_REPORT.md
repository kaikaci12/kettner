# Mini E-commerce Checkout — QA Test Report

**Owner:** `tester` (QA / Test Engineer)
**Date:** 2026-12-28
**Reviewed Commit Baseline:** `7d49ecc` (frontend `DEF-01` fix) / `6077783` (backend)
**Overall Verdict:** **PASS** (0 open defects; 35/35 Playwright API & E2E tests passed; 10/10 hostile-user exploratory checks passed)

---

## 1. Test Environment

| Component | Configuration |
|---|---|
| Application | Next.js `16.5.3` production server (`next start --port 3100`), `NEXT_PUBLIC_USE_MOCK=0` (live API) |
| Database | Disposable local UTF-8 PostgreSQL 19 (`initdbFlags: ["-E", "UTF8", "--locale=C"]`) accessed through `@neondatabase/serverless` `Pool` over a local WebSocket-to-TCP bridge; schema applied via `drizzle-kit migrate` and 12 products seeded via `scripts/seed.ts` |
| Browsers / Viewports | Playwright `@playwright/test 1.66.1` (`chromium` Desktop `1440×900`, `mobile` `Pixel 7`, and `api` request fixture) + `@axe-core/playwright 4.14.1` |
| Static Checks | `npm run typecheck` (`tsc --noEmit`) and `npm run lint` (`eslint`) |

> Note: Hosted Neon credentials in `.env.local` currently share a single database for `DATABASE_URL` and `TEST_DATABASE_URL`, so all stock-mutating E2E/API verification was executed against an isolated local UTF-8 PostgreSQL instance to avoid mutating the hosted database. The Playwright suite is ready to run unmodified against a deployed Cloudflare URL or dedicated Neon branch via `E2E_BASE_URL=<url> npm run test:e2e`.

---

## 2. Coverage Summary

Mapped directly to [`docs/TEST_PLAN.md`](./TEST_PLAN.md) and [`docs/CONTRACT.md`](./CONTRACT.md):

| Suite / Area | Spec File | Tests | Result | Key Scenarios Verified |
|---|---|---|---|---|
| **HTTP API Contract & Concurrency** | `tests/e2e/api.spec.ts` | 16 | **16 passed** | `GET /api/products`, `GET /api/products/[slug]` (200/404), `POST /api/cart/validate` (server pricing, effective-qty totals, stock clamping, unknown items), `POST /api/orders` price tampering (`priceCents: 1`), missing/malformed `Idempotency-Key` (422), idempotent replay (200 same order id, single stock deduction), duplicate `productId` merge, validation matrix (empty name, bad email, empty items, qty `0`/`-1`/`1.5`/`100`, merged qty > 99, invalid JSON 422, >32 KiB 413), unknown product (404), atomic rollback on 409 `INSUFFICIENT_STOCK`, **10-way parallel concurrency race** (stock `N < 10` → exact `N` 201s, `10-N` 409s, final stock `0`), order lifecycle (`pending -> cancelled` restocks, `pending -> paid`, 409 `INVALID_STATUS` on invalid transitions), 404/4xx order lookup |
| **Core Shopping Flow (Desktop)** | `tests/e2e/shopping-flow.spec.ts` | 4 | **4 passed** | Full happy path (catalog → add 2 items → increase qty → remove 1 → checkout → confirmation totals & reload persistence), `localStorage['mini-cart-v1']` persistence & no-price contract, independent integer-cent totals verification, UI cancel & stock restoration, 404 order page |
| **Core Shopping Flow (Mobile Pixel 7)** | `tests/e2e/shopping-flow.spec.ts` | 4 | **4 passed** | Full happy path, cart persistence, cancel/restock, and 404 order page on Pixel 7 viewport |
| **Stock Limits & Checkout Edge Cases** | `tests/e2e/stock-and-checkout-edge.spec.ts` | 4 | **4 passed** | UI stock ceiling (`qty-increase` disabled at stock), sold-out product disabled on catalog & detail, 409 stock depletion between cart & submit (clear `error-banner`, no order created), rapid double-click on "Place order" creates exactly 1 order & single stock deduction, checkout validation (empty name / invalid email) |
| **Accessibility & Keyboard Checkout** | `tests/e2e/a11y.spec.ts` | 2 | **2 passed** | `@axe-core/playwright` WCAG 2.1 A/AA scans across `/`, `/products/[slug]`, `/cart`, `/checkout`, `/orders/[id]` (0 serious/critical violations); full keyboard-only (`Tab`/`Enter`) checkout |
| **Hostile Inputs & Resilience** | `tests/e2e/hostile-inputs.spec.ts` | 5 | **5 passed** | Corrupt JSON & malformed `localStorage` recovery, tampered `priceCents: 1` in `localStorage` ignored, Unicode/CJK customer name (`Ångström 田中-Müller`), API rejection of 10k-char name / `1e9` qty / SQL-like `productId` (`4xx`, never `500`), offline checkout error banner & online retry recovery |
| **Exploratory Hostile-User Audit** | Interactive Chromium audit | 10 | **10 passed** | Zero console/page errors with live Unsplash images, non-UUID `localStorage` entry sanitization (does not brick `/cart`), 150-char name client-vs-server limit parity (both 120 chars), XSS payload escaping (`<img onerror>` / `<script>`), mock Pay UI & reload persistence, slow-network in-flight button disable & single POST, 360px mobile overflow check (0 overflow), one-click `adjust-stock` 409 recovery flow, control-char (`\x00`) name rejection (422), sold-out CTA disabled |

---

## 3. Final Test Run Output

### Static Analysis (`npm run typecheck && npm run lint`)
```text
> tsc --noEmit   (exit 0, 0 errors)
> eslint         (exit 0, 0 errors, 0 warnings)
```

### Playwright Full Suite (`E2E_BASE_URL=http://localhost:3100`, UTF-8 PostgreSQL + Neon WS Bridge)
```text
Running 35 tests using 1 worker

  ok  1 [api]      POST /api/orders without Idempotency-Key or with malformed key returns 422 (53ms)
  ok  2 [api]      POST /api/orders validates bad inputs with 422 VALIDATION_ERROR (65ms)
  ok  3 [api]      POST /api/orders rejects invalid JSON (422) and oversized body (413) (16ms)
  ok  4 [api]      POST /api/cart/validate handles empty cart (200) and rejects invalid items (422) (15ms)
  ok  5 [api]      order endpoints return 4xx (never 500) for malformed order IDs (32ms)
  ok  6 [api]      GET /api/products returns valid catalog items with integer cents (62ms)
  ok  7 [api]      GET /api/products/[slug] returns 200 for existing and 404 NOT_FOUND for unknown (134ms)
  ok  8 [api]      POST /api/cart/validate computes authoritative server prices, clamps stock, and flags unknown items (86ms)
  ok  9 [api]      POST /api/orders ignores or rejects client-sent price tampering (priceCents: 1) (234ms)
  ok 10 [api]      POST /api/orders idempotent replay returns 200 with same order id and single stock deduction (309ms)
  ok 11 [api]      POST /api/orders merges duplicate productIds and checks combined stock (378ms)
  ok 12 [api]      POST /api/orders returns 404 PRODUCT_NOT_FOUND for unknown product (77ms)
  ok 13 [api]      POST /api/orders rolls back atomically on 409 INSUFFICIENT_STOCK (170ms)
  ok 14 [api]      concurrency: 10 parallel orders for stock N<10 yield exactly N successes, 10-N 409s, final stock 0 (416ms)
  ok 15 [api]      order lifecycle: cancel restocks, pay transitions, invalid transitions return 409 INVALID_STATUS (1.0s)
  ok 16 [api]      GET /api/orders/[id] returns 404 for unknown UUID (152ms)
  ok 17 [chromium] all core routes pass axe scan with zero serious/critical violations (4.8s)
  ok 18 [chromium] keyboard-only checkout completes from product page to confirmation (1.7s)
  ok 19 [chromium] corrupt localStorage cart recovers cleanly without crashing (369ms)
  ok 20 [chromium] tampered localStorage priceCents is ignored in cart and checkout (555ms)
  ok 21 [chromium] unicode customer name succeeds and renders safely without XSS (2.4s)
  ok 22 [chromium] API rejects 10k-char name, huge quantity (1e9), and malformed payloads cleanly (4xx, never 500) (16ms)
  ok 23 [chromium] offline checkout shows error banner and allows recovery once online (2.3s)
  ok 24 [chromium] full happy path: catalog -> add 2 items -> change qty -> remove 1 -> checkout -> reload confirmation persists (3.6s)
  ok 25 [chromium] cart persists across reload and stores only productId + quantity in localStorage (1.5s)
  ok 26 [chromium] order confirmation supports cancel action and restocks inventory (1.1s)
  ok 27 [chromium] unknown order id renders 404 / not-found state cleanly (286ms)
  ok 28 [chromium] UI enforces available stock ceiling and blocks adding sold-out products (1.5s)
  ok 29 [chromium] checkout 409 UX: stock depleted between cart and submit shows error banner and creates no order (1.8s)
  ok 30 [chromium] double click on Place order creates exactly one order (1.9s)
  ok 31 [chromium] checkout validation rejects empty name and invalid email (1.6s)
  ok 32 [mobile]   full happy path: catalog -> add 2 items -> change qty -> remove 1 -> checkout -> reload confirmation persists (5.4s)
  ok 33 [mobile]   cart persists across reload and stores only productId + quantity in localStorage (1.1s)
  ok 34 [mobile]   order confirmation supports cancel action and restocks inventory (1.1s)
  ok 35 [mobile]   unknown order id renders 404 / not-found state cleanly (396ms)

  35 passed (38.1s)
```

### Exploratory Hostile-User Audit (Live Chromium + Unsplash Images)
```text
[PASS] EXP-CONSOLE: Zero console errors or pageerrors across /, /products/[slug], /cart, /checkout
[PASS] EXP-TAMPER-NON-UUID: Handled non-UUID localStorage safely (emptyState=true, hasCartLine=false, hasRemove=false)
[PASS] EXP-NAME-LENGTH-MISMATCH: apiStatus=null, fieldError="Name must be 120 characters or fewer."
[PASS] EXP-XSS: HTML/script tags safely escaped and rendered as literal text
[PASS] EXP-PAY-UI: Order transitioned to paid, persisted after reload, and hid pending action buttons
[PASS] EXP-SLOW-NET: Place order disabled during slow in-flight POST and sent exactly 1 request
[PASS] EXP-MOBILE-360: Zero horizontal overflow at 360px across /, /products/[slug], /cart, /checkout
[PASS] EXP-409-ADJUST: One-click adjust-stock reduced cart to 1 and subsequent checkout succeeded
[PASS] EXP-CTRL-CHAR: Control characters in customerName cleanly rejected with 422
[PASS] EXP-SOLDOUT-UI: Sold-out product add-to-cart disabled=true

=== EXPLORATORY SUMMARY: 10 checks, 0 defect(s) ===
```

### DB-Unconfigured Behavior Verification
- When neither `DATABASE_URL` nor `E2E_BASE_URL` is configured, all 7 DB-free API validation & client resilience specs execute and pass while the 28 DB-backed specs skip cleanly via `requireLiveDb`.

---

## 4. Defect Log

### Closed / Verified Fixes

#### `DEF-01` — WCAG 2.1 A `label-content-name-mismatch` on Header Cart Link
- **Severity:** Serious (Accessibility / WCAG 2.1 SC 2.5.3)
- **Owner:** `frontend`
- **Status:** **Fixed & Re-verified** (commit `7d49ecc`)
- **Location:** `src/components/ShopHeader.tsx`
- **Repro Steps:**
  1. Load `/` (or any shop route).
  2. Run `@axe-core/playwright` with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`.
- **Expected:** Zero `serious` or `critical` violations; accessible name of the `/cart` link contains its visible text (`Cart 0`).
- **Actual (before fix):** `<a href="/cart" aria-label="Cart, 0 items">` had a comma between `"Cart"` and `"0"`, causing `label-content-name-mismatch` (`serious`) because visible text `"Cart 0"` was not a substring of `"Cart, 0 items"`.
- **Fix & Verification:** `frontend` removed the conflicting `aria-label` and rendered `<span className="sr-only">item(s)</span>` after `cart-count` with explicit spacing (`Cart 0 items`). Re-ran `tests/e2e/a11y.spec.ts` across all 5 routes — **0 serious/critical violations**.

### Open Defects
- None (`0` open).

---

## 5. Residual Risks & Operational Notes

1. **Hosted Neon & Cloudflare Workers E2E Verification Pending:** Full E2E/API execution was verified against local UTF-8 PostgreSQL 19 through the exact `@neondatabase/serverless` WebSocket driver and production Next.js server, because hosted Neon `DATABASE_URL` and `TEST_DATABASE_URL` currently point to the same database and Cloudflare deployment is not yet live. Once a dedicated Neon test branch and Cloudflare Worker URL are provisioned, run:
   ```sh
   E2E_BASE_URL=https://<your-worker-domain> npm run test:e2e
   ```
2. **Irreversible `pay` Transition in Lifecycle Test:** All tests that create `pending` orders cancel them automatically in `afterEach` to restore inventory. The single `pending -> paid` lifecycle test in `tests/e2e/api.spec.ts` cannot be cancelled (by contract) and therefore permanently consumes `1` unit of the highest-stock product per run; run the suite against a disposable/staging database rather than production inventory.
3. **Contract-Scoped Limitations:** No authentication (order UUIDs act as bearer capabilities), mock payment only, and free flat shipping with tax out of scope (all documented in `README.md` and `docs/CONTRACT.md`).
