import { randomUUID } from "node:crypto";
import { test, type APIRequestContext } from "@playwright/test";

let cachedLiveDb: boolean | null = null;

/**
 * Checks whether the running server has a live database backing /api/products.
 * When E2E_BASE_URL is explicitly provided, DB tests are never silently skipped.
 */
export async function hasLiveBackendDb(
  request: APIRequestContext,
): Promise<boolean> {
  if (process.env.E2E_BASE_URL) {
    return true;
  }
  if (cachedLiveDb !== null) {
    return cachedLiveDb;
  }
  const res = await request.get("/api/products");
  cachedLiveDb = res.status() === 200;
  return cachedLiveDb;
}

/**
 * Skips the current test cleanly when no DATABASE_URL / E2E_BASE_URL is configured.
 */
export async function requireLiveDb(request: APIRequestContext): Promise<void> {
  const available = await hasLiveBackendDb(request);
  test.skip(
    !available,
    "DATABASE_URL is not configured; set DATABASE_URL or E2E_BASE_URL to run DB-backed specs.",
  );
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  imageUrl: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface Order {
  id: string;
  status: "pending" | "paid" | "cancelled";
  subtotalCents: number;
  totalCents: number;
  customerName: string;
  customerEmail: string;
  createdAt: string;
  items: OrderItem[];
}

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface CartValidateLine {
  productId: string;
  name: string;
  imageUrl: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  stock: number;
  available: boolean;
  adjustedQuantity?: number;
}

export interface CartValidateResponse {
  lines: CartValidateLine[];
  subtotalCents: number;
  totalCents: number;
}

export async function fetchProducts(
  request: APIRequestContext,
): Promise<Product[]> {
  const res = await request.get("/api/products");
  if (!res.ok()) {
    throw new Error(`GET /api/products failed: ${res.status()} ${await res.text()}`);
  }
  const body = (await res.json()) as { products: Product[] };
  return body.products;
}

export async function fetchProductBySlug(
  request: APIRequestContext,
  slug: string,
): Promise<Product> {
  const res = await request.get(`/api/products/${encodeURIComponent(slug)}`);
  if (!res.ok()) {
    throw new Error(
      `GET /api/products/${slug} failed: ${res.status()} ${await res.text()}`,
    );
  }
  const body = (await res.json()) as { product: Product };
  return body.product;
}

export async function fetchOrder(
  request: APIRequestContext,
  orderId: string,
): Promise<Order> {
  const res = await request.get(`/api/orders/${encodeURIComponent(orderId)}`);
  if (!res.ok()) {
    throw new Error(
      `GET /api/orders/${orderId} failed: ${res.status()} ${await res.text()}`,
    );
  }
  const body = (await res.json()) as { order: Order };
  return body.order;
}

export async function createOrderApi(
  request: APIRequestContext,
  payload: Record<string, unknown>,
  options?: { idempotencyKey?: string | null },
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options?.idempotencyKey !== null) {
    headers["Idempotency-Key"] = options?.idempotencyKey ?? randomUUID();
  }
  return request.post("/api/orders", {
    headers,
    data: payload,
  });
}

export async function cancelOrderSafe(
  request: APIRequestContext,
  orderId: string,
): Promise<void> {
  try {
    await request.post(`/api/orders/${encodeURIComponent(orderId)}/cancel`);
  } catch {
    // Best-effort restock cleanup
  }
}

/**
 * Tracks created pending orders so tests can cancel them in `finally`/`afterEach`
 * to restore stock deterministically without relying on destructive DB resets.
 */
export class OrderCleanup {
  private readonly orderIds = new Set<string>();

  track(orderId: string | undefined | null): void {
    if (orderId) {
      this.orderIds.add(orderId);
    }
  }

  async cancelAll(request: APIRequestContext): Promise<void> {
    const ids = Array.from(this.orderIds);
    this.orderIds.clear();
    for (const id of ids) {
      await cancelOrderSafe(request, id);
    }
  }
}

/**
 * Independent USD formatter (integer cents -> "$12.34") for verifying UI totals
 * without reusing application formatting code.
 */
export function formatUsdFromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const remainder = String(abs % 100).padStart(2, "0");
  return `${sign}$${dollars.toLocaleString("en-US")}.${remainder}`;
}

/**
 * Independent integer-cent totals computation matching contract rules
 * (free shipping, no tax).
 */
export function computeIndependentTotals(
  lines: Array<{ priceCents: number; quantity: number }>,
): { subtotalCents: number; totalCents: number } {
  const subtotalCents = lines.reduce(
    (sum, line) => sum + line.priceCents * line.quantity,
    0,
  );
  return { subtotalCents, totalCents: subtotalCents };
}

/**
 * Extracts integer cents from a displayed USD price string like "$1,234.56".
 */
export function parseUsdToCents(text: string): number {
  const match = text.replace(/,/g, "").match(/\$(-?\d+(?:\.\d{1,2})?)/);
  if (!match) {
    throw new Error(`Could not parse USD amount from: "${text}"`);
  }
  const [dollarsStr, centsStr = "00"] = match[1].split(".");
  const sign = dollarsStr.startsWith("-") ? -1 : 1;
  const dollars = Math.abs(parseInt(dollarsStr, 10));
  const cents = parseInt(centsStr.padEnd(2, "0"), 10);
  return sign * (dollars * 100 + cents);
}

export function pickInStockProducts(
  products: Product[],
  count: number,
  minStock = 2,
): Product[] {
  const eligible = products
    .filter((p) => p.stock >= minStock)
    .sort((a, b) => b.stock - a.stock);
  if (eligible.length < count) {
    throw new Error(
      `Expected at least ${count} products with stock >= ${minStock}, found ${eligible.length}`,
    );
  }
  return eligible.slice(0, count);
}

export function pickLowStockProduct(products: Product[]): Product | undefined {
  return products
    .filter((p) => p.stock > 0 && p.stock < 10)
    .sort((a, b) => a.stock - b.stock)[0];
}

export function pickSoldOutProduct(products: Product[]): Product | undefined {
  return products.find((p) => p.stock === 0);
}
