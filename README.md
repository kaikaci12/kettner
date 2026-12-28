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
