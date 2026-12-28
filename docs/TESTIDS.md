# Stable Test IDs (`data-testid`)

Published by `frontend` for `tester` E2E specs. All contract-required test IDs are stable across desktop and mobile viewports.

## Required Selectors

| `data-testid` | Route(s) | Element / Purpose | Notes |
|---|---|---|---|
| `product-card` | `/` | `<article>` wrapping each product in the catalog grid | Also exposes `data-product-slug` and `data-product-id` |
| `add-to-cart` | `/`, `/products/[slug]` | `<button>` that adds the product to the cart | Scoped inside each `product-card` on `/`; single primary button on `/products/[slug]`. Disabled when sold out (`stock === 0`) or cart already holds full stock |
| `cart-count` | All routes (header) | `<span>` displaying total item quantity in the cart | Numeric integer (`0`, `1`, `2`, ...) synced to `localStorage['mini-cart-v1']` |
| `cart-line` | `/cart` | `<li>` wrapping each validated cart line | Also exposes `data-product-id` |
| `qty-increase` | `/products/[slug]`, `/cart` | `<button>` incrementing quantity by 1 | Disabled at available stock limit (or 99) |
| `qty-decrease` | `/products/[slug]`, `/cart` | `<button>` decrementing quantity by 1 | Disabled at quantity `1` (use `remove-line` to delete an item) |
| `remove-line` | `/cart` | `<button>` removing that product from the cart | Scoped inside each `cart-line` |
| `cart-subtotal` | `/cart`, `/checkout` | `<dd>` showing server-computed subtotal formatted as USD | Tabular numerals, e.g. `$132.00` |
| `cart-total` | `/cart`, `/checkout` | `<dd>` showing server-computed total formatted as USD | Tabular numerals, e.g. `$132.00` |
| `checkout-name` | `/checkout` | `<input type="text">` for customer full name | Associated with visible `<label for="checkout-name">` |
| `checkout-email` | `/checkout` | `<input type="email">` for customer email address | Associated with visible `<label for="checkout-email">` |
| `place-order` | `/checkout` | `<button type="submit">` submitting the order | Disabled while request is in flight; sends stable `Idempotency-Key` |
| `order-status` | `/orders/[id]` | `<span>` badge showing current order status | Text is `pending`, `paid`, or `cancelled` (styled uppercase via CSS) |
| `order-id` | `/orders/[id]` | `<code>` displaying the persisted order UUID | Exact UUID returned by `/api/orders` |
| `error-banner` | All routes | `<div role="alert">` error banner | Shown on API failures, checkout validation errors, 409 `INSUFFICIENT_STOCK`, and network errors |

## Supplementary Selectors

| `data-testid` | Route(s) | Element / Purpose |
|---|---|---|
| `stock-badge` | `/`, `/products/[slug]`, `/cart` | Stock availability badge (`data-stock-state="in" \| "low" \| "out"`) |
| `qty-value` | `/products/[slug]`, `/cart` | Current numeric quantity readout inside `QuantityStepper` |
| `checkout-link` | `/cart` | Primary link navigating to `/checkout` |
| `adjust-stock` | `/cart`, `/checkout` | One-click button reconciling cart quantities to server-reported available stock |
| `order-pay` | `/orders/[id]` | Button triggering `POST /api/orders/[id]/pay` (shown when `pending`) |
| `order-cancel` | `/orders/[id]` | Button triggering `POST /api/orders/[id]/cancel` (shown when `pending`) |
