# Kettner

A small desk and coffee shop built with Next.js App Router, Drizzle, Neon Postgres and Cloudflare Workers.

## Setup

Use Node.js 24 or newer with npm and native WebSocket support. From the repository root run the following commands.

```sh
npm ci
cp .env.example .env.local
```

Set `DATABASE_URL` in the new file, then initialize the shop.

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

Open [localhost:3000](http://localhost:3000). Run `npm run build` and `npm start` to check the production Next.js app. Building and unit testing work without database credentials. The live catalog and checkout require a database.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string for the application, migrations and seed. Use a direct branch connection with SSL enabled. |
| `TEST_DATABASE_URL` | Optional connection to a separate, disposable Neon test branch. The API tests truncate its shop tables. |

Use the process environment or an untracked `.env.local`. Keep both values server-side. Never put them in a public environment variable or commit a populated file.

## Database and migrations

Create a Neon project and copy the branch connection string from Connect. The SQL history lives in `drizzle/`. After changing `src/db/schema.ts`, run `npm run db:generate`, review the generated SQL and snapshot, then apply with `npm run db:migrate`. Seeding upserts 12 products by slug. Reruns refresh descriptions, names, prices and images while preserving existing stock and IDs.

For integration tests create a **dedicated disposable Neon branch** with no sensitive data, then set `TEST_DATABASE_URL` to its connection string. Vitest migrates that branch in global setup and truncates orders, items and products before each case. A same-host check catches common branch mix-ups, including Neon pooler aliases. Use separate endpoints even for local development.

| Command | Coverage |
| --- | --- |
| `npm run lint` and `npm run typecheck` | ESLint and strict TypeScript |
| `npm test` | Unit tests and direct API handler integration tests. The latter skip when the test URL is absent. |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Playwright against the app. Install browsers with `npx playwright install chromium` and use a disposable seeded application database because checkout changes stock. |

## API

Responses are JSON with `Cache-Control: no-store`. Errors use `{"error":{"code":"VALIDATION_ERROR","message":"Invalid request.","details":[]}}` with optional details. Money uses integer USD cents. JSON request bodies are limited to 32 KiB. Checkout accepts 1–50 lines, each with a product UUID and an integer quantity of 1–99. Duplicate IDs merge and the same quantity limit applies after merging.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/products` | 200 products |
| GET | `/api/products/{slug}` | 200 product or 404 |
| POST | `/api/cart/validate` | 200 priced lines and totals. Requested quantities remain visible. Totals use the quantity available, zero for missing or sold-out items. No reservation. |
| POST | `/api/orders` | UUID `Idempotency-Key` required. 201 pending order, 200 replay, 404 unknown product, 409 insufficient stock with requested and available counts, 422 invalid input |
| GET | `/api/orders/{id}` | 200 order with item snapshots or 404 |
| POST | `/api/orders/{id}/pay` | 200 paid order, 404 missing, 409 unless pending |
| POST | `/api/orders/{id}/cancel` | 200 cancelled order with stock restored, 404 missing, 409 unless pending |

Run these examples in a POSIX shell against a fresh seed. Reuse the same key only when retrying the same checkout.

```sh
api=http://localhost:3000/api
curl "$api/products"
curl "$api/products/ribbed-porcelain-dripper"
items='[{"productId":"11111111-1111-4111-8111-111111111101","quantity":1}]'
curl "$api/cart/validate" -H 'Content-Type: application/json' -d "{\"items\":$items}"
key=$(node -p 'crypto.randomUUID()')
curl "$api/orders" -H "Idempotency-Key: $key" -H 'Content-Type: application/json' \
  -d "{\"customerName\":\"Kai\",\"customerEmail\":\"kai@example.com\",\"items\":$items}"
# Substitute the returned order UUID.
id=REPLACE_WITH_ORDER_ID
curl "$api/orders/$id"
curl -X POST "$api/orders/$id/cancel"
# To simulate payment on another pending order, use /pay instead of /cancel.
```

## Concurrency and transactions

Each request opens a short-lived Neon WebSocket pool and closes it after use. Checkout starts a transaction by inserting a pending order with a unique idempotency key. On conflict PostgreSQL waits for the other transaction to finish. A committed order is returned on replay, while rollback releases the key for another attempt.

Checkout locks products in UUID order and conditionally decrements each row only when stock covers the request. It collects all shortages before throwing so the transaction rolls back even earlier successful decrements. Names and prices come from the locked rows. The order snapshots and totals commit together. Payment and cancellation both require a pending row in the update predicate. Only one can win, and cancellation restores stock in the same transaction and product order.

### Tradeoffs

The browser stores only product IDs and quantities in `mini-cart-v1`, avoiding a server session for anonymous shoppers. Stock can change after validation. Checkout always recalculates prices. Shipping is free and tax is out of scope. Payment is simulated and pending orders reserve stock until cancellation. There is no authentication. Treat order UUIDs and retry keys as private capabilities because they can expose customer details. Anyone with an order UUID can act on a pending order.

## Deploy to Cloudflare Workers

Use OpenNext on Linux or WSL for best compatibility. Set a unique Worker name in `wrangler.jsonc` and update the self-reference service to match. Apply migrations to the target Neon branch before deploying. The Neon driver connects over WebSockets without Hyperdrive. The Worker uses `nodejs_compat` and a Cloudflare Images binding for optimized images.

```sh
npx wrangler login
npm run cf:build
npm run cf:preview
npx wrangler secret put DATABASE_URL
npm run cf:deploy
```

For local preview, supply the development URL through an untracked `.dev.vars` file and keep it out of Git. Enter the production connection string only at the Wrangler secret prompt. Preview and deploy each rebuild the Worker. Verify the deployed catalog with `GET /api/products` before placing a test order.

## Design decisions

### Brand and copy
**Kettner** is a small-batch desk hardware and manual coffee equipment shop. The wordmark is type-only (`Fraunces`) without decorative icons or generated marks. Copy stays direct and concrete—materials, capacities, dimensions, and shipping/pricing rules—with no placeholder filler, fabricated reviews, or promotional cliches.

### Visual system and typography
All visual tokens live in a single `@theme` system inside [`src/app/globals.css`](src/app/globals.css):
- **Palette**: Warm unbleached paper ground (`#faf8f5`), limestone surface (`#f2efe9`), warm espresso charcoal ink (`#1b1917`), muted stone secondary ink (`#5c564f`, >5.5:1 contrast), and one kiln terracotta accent (`#a63d1f`, 6.2:1 contrast with white text). Semantic pine, ochre, and crimson tones are reserved strictly for stock availability, order status, and error alerts.
- **Typography**: `Fraunces` for headings and the wordmark, `DM Sans` for interface and body copy, and `IBM Plex Mono` for order UUIDs and status badges, loaded via `next/font/google`. All monetary amounts, quantities, and stock counts use `tabular-nums` so totals align vertically without shifting on updates.
- **Layout rhythm**: Consistent `1280px` max width with equal outer edges across header, main content, and footer (`360px` mobile through desktop). Product photography uses fixed `4:3` containers, responsive `sizes`, neutral blur placeholders, and eager/high-priority loading on the first row.

### Client-side cart and server-authoritative pricing
The cart is persisted client-side under `localStorage['mini-cart-v1']` as `[{ productId, quantity }]` only—never prices or totals. [`src/lib/client/cart.ts`](src/lib/client/cart.ts) uses `useSyncExternalStore` with a stable empty server snapshot to avoid React hydration mismatches, cross-tab `storage` synchronization, and defensive sanitization against malformed JSON, non-UUID IDs, duplicate entries, or tampered `priceCents` fields. Both `/cart` and `/checkout` call `POST /api/cart/validate` to display authoritative server prices and effective totals, and `/checkout` sends a per-attempt UUID `Idempotency-Key` reused across retries (and rotated only when cart contents change).

For DB-free local UI previews before provisioning Neon credentials, set `NEXT_PUBLIC_USE_MOCK=1` to route [`src/lib/client/api.ts`](src/lib/client/api.ts) to the contract-matched in-memory store in [`src/lib/client/mock.ts`](src/lib/client/mock.ts). By default (`NEXT_PUBLIC_USE_MOCK` unset), all reads and mutations hit the live `/api/*` endpoints.

### State handling, motion, and accessibility
- **States**: Every route implements layout-matched loading skeletons, empty states, retryable error banners (`data-testid="error-banner"`), low-stock (`Only N left`) and sold-out indicators, disabled controls during in-flight actions, and one-click cart reconciliation when checkout returns `409 INSUFFICIENT_STOCK`.
- **Accessibility**: Semantic landmarks (`header`, `nav`, `main`, `aside`, `footer`), skip-to-content link, visible `<label>` associations, `aria-invalid` / `aria-describedby` inline field errors, `aria-live` status regions for cart updates, visible `:focus-visible` rings, and `>= 44px` hit targets. Verified with `@axe-core/playwright` (0 serious/critical WCAG 2.1 AA violations across all routes at `1440px` and `390px`).
- **Motion**: Restrained, tactile CSS transitions (`cubic-bezier(0.2, 0, 0, 1)`) for hero entrance, card lift/photo scale on hover, add-to-cart feedback, quantity updates, and error alerts, all disabled automatically under `prefers-reduced-motion: reduce`.

### Screenshots

| Desktop catalog (`1440px`) | Mobile catalog (`390px`) |
| --- | --- |
| ![Desktop catalog](docs/screenshots/catalog-desktop.png) | ![Mobile catalog](docs/screenshots/catalog-mobile.png) |

| Product detail (low stock) | Cart (server-priced) |
| --- | --- |
| ![Product detail](docs/screenshots/product-detail-desktop.png) | ![Cart](docs/screenshots/cart-desktop.png) |

| Checkout | Order confirmation (`pending`) |
| --- | --- |
| ![Checkout](docs/screenshots/checkout-desktop.png) | ![Order confirmation](docs/screenshots/order-confirmation-desktop.png) |
