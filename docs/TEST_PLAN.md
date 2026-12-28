# Mini E-commerce Checkout — Risk-Based Test Plan

**Owner:** `tester` (QA / Test Engineer)
**Source of Truth:** [`docs/CONTRACT.md`](./CONTRACT.md)
**Selectors Reference:** `docs/TESTIDS.md` (published by `frontend`)

---

## 1. Scope & Quality Objectives

Validate the Mini E-commerce Checkout application end-to-end across HTTP API, Desktop Chromium, and Mobile (Pixel 7) viewports against the shared contract. Highest priority is protecting **financial & inventory integrity** (authoritative server pricing, no overselling under concurrency, idempotent checkout, atomic restock on cancel), followed by **core shopping flows**, **error resilience**, **accessibility**, and **hostile-input hardening**.

### Out of Scope
- Real payment gateway integration (payment is mocked via `POST /api/orders/[id]/pay`).
- Authentication / user accounts (order UUID acts as capability token).
- Tax and shipping calculations (flat free shipping per contract).

---

## 2. Risk Assessment

| Priority | Risk Area | Failure Impact | Primary Verification |
|---|---|---|---|
| **P0** | Overselling under concurrent checkout | Stock goes negative; unfulfillable orders created | Parallel `Promise.all` API concurrency test (`N < 10` stock, 10 concurrent orders) |
| **P0** | Client-side price tampering | Customers pay arbitrary amounts (e.g. $0.01) | API order creation with injected `priceCents: 1` + tampered `localStorage` cart |
| **P0** | Duplicate order on double-click / retry | Double stock deduction & duplicate orders | UI rapid double-click on "Place order" + API `Idempotency-Key` replay & missing-key checks |
| **P0** | Non-atomic checkout / partial stock failure | Stock decremented for item A when item B fails | Multi-item 409 `INSUFFICIENT_STOCK` test verifying zero stock change & no order created |
| **P0** | Invalid order state transitions | Paid order cancelled & restocked; cancelled order paid | API state-machine tests (`pending -> paid/cancelled`, 409 `INVALID_STATUS` on invalid transitions) |
| **P1** | Core browse -> cart -> checkout -> confirmation | Broken primary user journey | Full E2E happy path on Desktop & Mobile + confirmation reload persistence |
| **P1** | Totals / arithmetic bugs | Float drift or mismatch between UI & server | Independent integer-cent calculation from `/api/products` compared against UI & API |
| **P1** | Stale cart / stock changed before submit | Confusing checkout failure or stuck cart | Deplete stock via API while item is in cart -> submit -> 409 UX & recovery |
| **P1** | Cart persistence & hydration mismatch | Cart resets on reload or React hydration errors | Reload across pages, inspect `localStorage['mini-cart-v1']`, verify header count & zero console errors |
| **P2** | Validation & malformed inputs | 500 crashes, XSS, DB constraint errors | API & UI validation suite + hostile exploratory testing |
| **P2** | Accessibility & mobile usability | Unusable via keyboard/screen reader or clipped on 390px | `@axe-core/playwright` on all routes + keyboard-only checkout + Pixel 7 project |

---

## 3. Scenario Matrix (Mapped to Requirements)

### 3.1 Catalog & Product Detail
| ID | Scenario | Layer | Expected Result |
|---|---|---|---|
| **CAT-01** | Browse catalog (`/`) | E2E (Desktop + Mobile) | All seeded products render (`product-card`) with name, formatted USD price, image, and stock state (in-stock, low-stock, sold-out). |
| **CAT-02** | Product detail (`/products/[slug]`) | E2E | Displays product details, image, price, stock limit; quantity stepper bounded to `[1, stock]`. |
| **CAT-03** | Sold-out product handling | E2E + API | Sold-out product (stock `0`) cannot be added from catalog or detail page (button disabled/unavailable). Forcing via API returns `409 INSUFFICIENT_STOCK`. |
| **CAT-04** | Low-stock product handling | E2E | Low-stock product (stock `2`) shows low-stock indicator; quantity stepper caps at available stock (`2`). |
| **CAT-05** | Unknown product slug | E2E + API | `GET /api/products/nonexistent-slug` returns `404 NOT_FOUND`; `/products/nonexistent-slug` renders 404/not-found state. |

### 3.2 Cart Management & Persistence
| ID | Scenario | Layer | Expected Result |
|---|---|---|---|
| **CART-01** | Add, increment, decrement, remove items | E2E | Cart lines update immediately; header `cart-count` reflects total quantity; removing last item displays empty cart state. |
| **CART-02** | Quantity bounds (min/max, stock limit) | E2E | Cannot increment past available stock in UI; decrementing at 1 either disables or removes cleanly per UI behavior; never produces qty <= 0 or NaN. |
| **CART-03** | Cart persistence across reload | E2E | Add items -> reload page -> navigate to `/cart` -> items and `cart-count` persist via `localStorage` key `mini-cart-v1` storing only `[{productId, quantity}]` (no prices). |
| **CART-04** | Authoritative subtotal & total calculation | E2E + API | Fetch authoritative `priceCents` from `GET /api/products`, compute `sum(priceCents * qty)` independently in integer cents, verify `cart-subtotal`, `cart-total`, checkout summary, and order confirmation match exact USD formatting. |
| **CART-05** | Cart validation with stale/invalid data | API + E2E | `POST /api/cart/validate` returns server-priced lines, sets `adjustedQuantity` when requested qty exceeds stock, and marks unknown `productId` as `available: false`. |

### 3.3 Checkout, Order Creation & Confirmation
| ID | Scenario | Layer | Expected Result |
|---|---|---|---|
| **ORD-01** | Full happy path & reload persistence | E2E (Desktop + Mobile) | Catalog -> add 2 distinct products -> change qty -> remove 1 item -> checkout -> submit valid name/email -> redirected to `/orders/[id]` -> `order-id`, `order-status` (`pending`), items & totals match -> reload `/orders/[id]` -> persisted order still renders identically. |
| **ORD-02** | Insufficient stock between cart & submit (409 UX) | E2E + API | User adds available product to cart -> background API call purchases remaining stock -> user submits checkout -> API returns `409 INSUFFICIENT_STOCK` -> UI shows clear `error-banner`, no order is created, user is not redirected. |
| **ORD-03** | Double-click "Place order" idempotency | E2E | Rapid double-click on `place-order` sends same `Idempotency-Key` (or blocks duplicate submit) -> exactly one order is created and stock is decremented once. |
| **ORD-04** | Order validation errors (UI & API) | E2E + API | Empty name, invalid email (`not-an-email`), empty cart, qty `0`, qty `-1`, qty `100` (>99), qty `1.5`, >50 items -> `422 VALIDATION_ERROR` with standard error envelope; UI prevents submit or displays validation error. |
| **ORD-05** | Duplicate `productId` merging | API | `POST /api/orders` with duplicate `productId` entries merges quantities before stock check and pricing; fails 409 if merged qty exceeds stock. |
| **ORD-06** | Unknown product at checkout | API | `POST /api/orders` with non-existent UUID returns `404 PRODUCT_NOT_FOUND` and makes no stock changes. |
| **ORD-07** | Unknown / malformed order ID | E2E + API | `GET /api/orders/<random-uuid>` returns `404`; malformed UUID returns `400`/`404`/`422` (never `500`); `/orders/<random-uuid>` renders clear not-found state. |

### 3.4 Financial Integrity, Concurrency & State Machine (API + E2E)
| ID | Scenario | Layer | Expected Result |
|---|---|---|---|
| **SEC-01** | Price tampering ignored / rejected | API | `POST /api/orders` including `priceCents: 1`, `unitPriceCents: 1`, `totalCents: 1` either rejects with 422 or ignores tampered fields and charges authoritative DB `priceCents`. |
| **SEC-02** | Missing `Idempotency-Key` header | API | `POST /api/orders` without `Idempotency-Key` returns `422 VALIDATION_ERROR` (or contract-defined error envelope) and creates no order. |
| **SEC-03** | Idempotent replay | API | Repeating `POST /api/orders` with identical `Idempotency-Key` returns HTTP `200` with identical `order.id`, and stock is decremented only once. |
| **CONC-01** | Concurrent last-unit purchase | API | Given a product with stock `N` (`1 <= N < 10`), fire 10 parallel `POST /api/orders` requests (distinct `Idempotency-Key`s, qty 1 each) -> exactly `N` return `201`, `10 - N` return `409 INSUFFICIENT_STOCK`, final stock is exactly `0` (never negative). |
| **CONC-02** | Concurrent identical `Idempotency-Key` race | API | Fire parallel `POST /api/orders` with the same `Idempotency-Key` -> both resolve cleanly (`201`/`200`) with the same `order.id`, stock decremented once. |
| **SM-01** | Cancel `pending` order & restock | E2E + API | `POST /api/orders/[id]/cancel` transitions `pending -> cancelled` and restores product stock atomically. |
| **SM-02** | Pay `pending` order (mock) | E2E + API | `POST /api/orders/[id]/pay` transitions `pending -> paid` without altering stock. |
| **SM-03** | Invalid state transitions | API | `paid -> cancel` returns `409 INVALID_STATUS`; `cancelled -> pay` returns `409 INVALID_STATUS`; `cancelled -> cancel` returns `409 INVALID_STATUS`; `paid -> pay` returns `409 INVALID_STATUS`. |

### 3.5 Accessibility & Responsive Layout
| ID | Scenario | Layer | Expected Result |
|---|---|---|---|
| **A11Y-01** | Axe automated scan on every route | E2E | Zero `serious` or `critical` WCAG 2.1 AA violations on `/`, `/products/[slug]`, `/cart`, `/checkout`, and `/orders/[id]`. |
| **A11Y-02** | Keyboard-only checkout | E2E | Navigate catalog -> product -> add to cart -> cart -> checkout -> fill form -> place order using keyboard (`Tab`, `Enter`, `Space`) with visible focus indicators. |
| **MOB-01** | Mobile viewport (Pixel 7) | E2E (Mobile) | Core browsing, cart management, and checkout complete cleanly with no horizontal overflow or obscured primary CTAs. |

---

## 4. Exploratory Testing Charter (Hostile User)

Run manually/interactively against the live app in Chromium after API + UI integration:
1. **Hostile form inputs**: Unicode/RTL/emoji customer names (`Ångström 田中 مرحبا`), 10,000-character name, HTML/script tags (`<script>alert(1)</script>`), whitespace-only name, leading/trailing spaces on email, international email formats.
2. **Hostile numeric/API payloads**: `quantity: 0`, `-1`, `1e9`, `1.5`, `"2"`, `null`, `NaN`; malformed UUIDs (`not-a-uuid`, SQL-like strings `' OR 1=1--`, empty path segments); oversized JSON bodies; invalid JSON syntax.
3. **Tampered `localStorage`**: Corrupt JSON in `mini-cart-v1`, injected `priceCents: 1`, negative/huge quantities, unknown `productId`, non-array payload (`{}` or `"oops"`). App must recover gracefully without crashing or trusting client prices.
4. **Network resilience**: Offline checkout attempt (clear error + retry works once back online with same `Idempotency-Key`), throttled/slow network (loading states shown, button disabled during in-flight submit).

---

## 5. Test Architecture, Independence & Environment

- **Tooling**: `@playwright/test`, `@axe-core/playwright`.
- **Projects**: `chromium` (Desktop Chrome, 1440×900) and `mobile` (`Pixel 7`).
- **Base URL**: `process.env.E2E_BASE_URL ?? 'http://localhost:3100'`. When `E2E_BASE_URL` is unset, `playwright.config.ts` starts Next.js on port `3100` via `webServer`.
- **Artifacts**: Traces (`retain-on-failure`) and screenshots (`only-on-failure`).
- **Test Independence & Stock Cleanup**:
  - Every test that creates `pending` orders tracks their IDs and cancels them in `finally` / `afterEach` via `POST /api/orders/[id]/cancel` so stock is automatically restored — this works both locally and against a deployed `E2E_BASE_URL` without requiring a destructive reset endpoint.
  - Tests that verify `pay` (irreversible transition) use a non-low-stock product (highest available stock) or reset via seed/test-reset helper when running locally.
  - Tests never hardcode product UUIDs or rely on test execution order; they discover eligible products dynamically from `GET /api/products`.
- **Selectors**: Exclusively `data-testid` from `docs/TESTIDS.md` and accessible ARIA roles (`getByRole`, `getByLabel`). Zero brittle CSS class selectors and zero fixed `waitForTimeout` sleeps.

---

## 6. Exit Criteria

- All E2E + API Playwright tests pass on both `chromium` and `mobile` projects (`npm run test:e2e`).
- Zero serious/critical axe accessibility violations on all routes.
- All P0/P1 defects found during automated or exploratory testing are reported to owners, fixed, and re-verified.
- `docs/TEST_REPORT.md` is updated with coverage summary, final test run output, defect log, and residual risks.
