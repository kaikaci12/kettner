# Mini E-commerce — Shared Contract (source of truth)

Orchestrator owns this file. If you need a change, message the orchestrator (herdr agent `orchestrator`, pane w3:p7) — do not silently deviate.

## Stack
- Next.js (App Router, TypeScript, `src/`), Tailwind. npm (not pnpm).
- DB: Neon Postgres. Driver `@neondatabase/serverless` (`Pool`, WebSocket — needed for real transactions) + **Drizzle ORM** + drizzle-kit migrations (SQL files committed in `drizzle/`).
- Hosting: Cloudflare Workers via `@opennextjs/cloudflare` (OpenNext). No Node-only APIs in request paths (no `pg`, no `fs`). Env via `DATABASE_URL`.
- Tests: Vitest (unit + API integration against a Neon test branch / `TEST_DATABASE_URL`), Playwright (e2e).
- Money: integer **cents** everywhere (`priceCents`), currency USD. Never floats.

## Ownership (avoid merge conflicts)
| Agent | Owns |
|---|---|
| backend | `src/db/**`, `src/server/**`, `src/app/api/**`, `drizzle/**`, `drizzle.config.ts`, `wrangler.jsonc`, `open-next.config.ts`, `.env.example`, `scripts/seed.ts`, `tests/unit/**`, `tests/api/**`, README sections "Setup / Database / Deploy / API" |
| frontend | `src/app/(shop)/**`, `src/components/**`, `src/lib/client/**`, `src/app/globals.css`, `src/app/layout.tsx`, `public/**`, README section "Design decisions" |
| tester | `tests/e2e/**`, `playwright.config.ts`, `docs/TEST_REPORT.md`; may add tests anywhere under `tests/` but reports bugs to owners instead of fixing their code |
Only touch files you own. Commit small, with prefixes `backend:`, `frontend:`, `test:`. Always `git pull`-free workflow: single shared working tree — run `git add <your paths>` only, never `git add -A`, never reset/checkout others' files.

## Domain
- `products`: id (uuid), slug (unique), name, description, priceCents int, stock int (CHECK >= 0), imageUrl, createdAt.
- `orders`: id (uuid), status enum `pending | paid | cancelled` (default `pending`), subtotalCents, totalCents, customerName, customerEmail, idempotencyKey (unique, nullable), createdAt.
- `order_items`: id, orderId FK, productId FK, nameSnapshot, unitPriceCents (snapshot at purchase), quantity (CHECK > 0), lineTotalCents.
- Totals: subtotal = sum(unitPrice*qty). Total = subtotal (+ flat shipping rule: free; keep a single `computeTotals()` function so it can change). Tax/shipping out of scope; mention in README.
- Seed: ~12 products, varied prices and stock including one low-stock (2) and one out-of-stock (0) item.

## Cart model
Cart lives **client-side** (localStorage, key `mini-cart-v1`) as `[{productId, quantity}]` only — never prices. Cart UI re-fetches product data to display prices. Server recomputes everything at checkout. (Rationale documented in README.)

## HTTP API (JSON)
Errors always: `{ "error": { "code": string, "message": string, "details"?: any } }` with proper status.

### `GET /api/products`
200 `{ "products": Product[] }` where `Product = { id, slug, name, description, priceCents, stock, imageUrl }`.

### `GET /api/products/[slug]`
200 `{ "product": Product }` | 404 `NOT_FOUND`.

### `POST /api/cart/validate`
Body `{ items: { productId: string, quantity: number }[] }`.
**Totals rule (decided): `lineTotalCents`, `subtotalCents`, `totalCents` are computed from the *effective* quantity = `adjustedQuantity ?? quantity` (clamped to stock; 0 / excluded when unavailable).** `quantity` stays the requested value.
200 `{ lines: { productId, name, imageUrl, unitPriceCents, quantity, lineTotalCents, stock, available: boolean, adjustedQuantity?: number }[], subtotalCents, totalCents }` — server-priced; quantity clamped info via `adjustedQuantity`; unknown products flagged `available:false`. Used by cart page to render authoritative prices.

### `POST /api/orders`
Headers: `Idempotency-Key: <uuid>` (required). Body `{ customerName: string, customerEmail: string, items: { productId, quantity }[] }`; zod validated (qty int 1..99, items 1..50, no duplicate productIds — merge them).
Behavior (single DB transaction): lock/decrement stock with `UPDATE products SET stock = stock - $q WHERE id=$id AND stock >= $q` (0 rows => abort whole order), price from DB, insert order + items, status `pending`.
- 201 `{ order: Order }` (`Order = { id, status, subtotalCents, totalCents, customerName, customerEmail, createdAt, items: {productId, name, unitPriceCents, quantity, lineTotalCents}[] }`)
- 200 same body if the Idempotency-Key was already used (replay, no double charge/decrement)
- 409 `INSUFFICIENT_STOCK` with `details: { productId, requested, available }[]`
- 422 `VALIDATION_ERROR`; 404 `PRODUCT_NOT_FOUND`.
Client-sent prices are ignored (and a body field `priceCents` must be rejected/ignored).

### `GET /api/orders/[id]`
200 `{ order: Order }` | 404. (uuid id acts as capability token; documented.)

### `POST /api/orders/[id]/cancel`
Allowed only from `pending`; transaction: set `cancelled`, restock items. 409 `INVALID_STATUS` otherwise.
### `POST /api/orders/[id]/pay` (mock payment)
`pending -> paid`, 409 otherwise.

## Frontend routes
`/` catalog · `/products/[slug]` detail · `/cart` · `/checkout` (name+email form, order summary) · `/orders/[id]` confirmation/status.

## Design direction (anti-slop)
Fictional brand, a small considered shop (e.g. quality desk & coffee goods) — pick a real, specific identity, not "Acme/ShopX". One typeface pairing, restrained palette (1 accent), real photography via licensed stock URLs (Unsplash source images with fixed IDs, stored in seed `imageUrl`; next/image `remotePatterns` configured), no purple gradients, no emoji icons, no glassmorphism, no generic 3-card icon feature rows, no lorem ipsum, no fake testimonials. Plain direct copy. Equal margins, strict spacing scale, visible focus states, real empty / loading / error / sold-out / low-stock states, keyboard + screen-reader friendly, mobile first. Use skills at `C:\Users\somew\.agents\skills\design-taste-frontend\SKILL.md` and `motion-design\SKILL.md`. Motion: subtle (add-to-cart feedback, cart drawer/page transitions, `prefers-reduced-motion` respected).

## Definition of done (whole project)
`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build` all green; `npm run db:migrate && npm run db:seed` works; `npm run cf:build` (OpenNext) succeeds; README has setup, env vars, scripts, API table, design/architecture decisions, concurrency explanation, tradeoffs, and deploy-to-Cloudflare steps.

## Coordination
- Message the orchestrator only when blocked or done with a milestone; keep messages short.
- Backend posts `docs/BACKEND_STATUS.md` milestones (schema+migration+seed done; API done) so others can proceed.
- Before API is ready, frontend develops against the contract with a tiny in-memory mock in `src/lib/client/mock.ts` toggled by `NEXT_PUBLIC_USE_MOCK=1`, then switches to the real API.
