import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { withDatabase } from "../../src/db";
import { assertTestDatabase } from "./database-guard";
import { orderItems, orders, products } from "../../src/db/schema";
import { POST as checkout } from "../../src/app/api/orders/route";
import { GET as getOrder } from "../../src/app/api/orders/[id]/route";
import { POST as cancel } from "../../src/app/api/orders/[id]/cancel/route";
import { POST as pay } from "../../src/app/api/orders/[id]/pay/route";
import { POST as validate } from "../../src/app/api/cart/validate/route";
import { GET as list } from "../../src/app/api/products/route";
import { GET as detail } from "../../src/app/api/products/[slug]/route";

// Direct handler calls run outside Next's request context.
vi.mock("next/server", () => ({ connection: async () => undefined }));

const origin = "http://localhost/api";
const request = new Request(origin);
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const productId = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
const third = "33333333-3333-4333-8333-333333333333";
const item = { productId, quantity: 1 };
const customer = { customerName: "Kai", customerEmail: "kai@example.com" };

function buy(items = [item], key = crypto.randomUUID()) {
  return checkout(new Request(origin + "/orders", {
    method: "POST", headers: { "Idempotency-Key": key },
    body: JSON.stringify({ ...customer, priceCents: 1, items: items.map(i => ({ ...i, priceCents: 1 })) }),
  }));
}

async function inventory() {
  const rows = await withDatabase(db => db.select().from(products).orderBy(products.id));
  return rows.map(row => row.stock);
}

describe.skipIf(!process.env.TEST_DATABASE_URL)("checkout on an isolated Postgres branch", () => {
  beforeAll(() => {
    const testUrl = process.env.TEST_DATABASE_URL;
    if (!testUrl) throw new Error("Missing TEST_DATABASE_URL");
    assertTestDatabase(testUrl, process.env.DATABASE_URL);
    vi.stubEnv("DATABASE_URL", testUrl);
  });
  afterAll(() => vi.unstubAllEnvs());
  beforeEach(async () => {
    await withDatabase(async db => {
      await db.execute(sql`TRUNCATE order_items, orders, products`);
      const base = { description: "Stoneware", priceCents: 899, imageUrl: "https://example.com/mug" };
      await db.insert(products).values([
        { ...base, id: productId, slug: "mug", name: "Mug", stock: 2 },
        { ...base, id: second, slug: "cup", name: "Cup", stock: 1 },
        { ...base, id: third, slug: "jug", name: "Jug", stock: 0 },
      ]);
    });
  });

  it("reads products and validates carts without reserving inventory", async () => {
    expect((await (await list()).json()).products).toHaveLength(3);
    const response = await detail(request, { params: Promise.resolve({ slug: "mug" }) });
    expect((await response.json()).product.id).toBe(productId);
    const result = await validate(new Request(origin + "/cart/validate", {
      method: "POST", body: JSON.stringify({ items: [{ productId, quantity: 3 },
        { productId: crypto.randomUUID(), quantity: 1 }] }),
    }));
    expect(await result.json()).toMatchObject({
      subtotalCents: 1798, totalCents: 1798,
      lines: [{ quantity: 3, adjustedQuantity: 2, lineTotalCents: 1798 }, { available: false, lineTotalCents: 0 }],
    });
    expect(await inventory()).toEqual([2, 1, 0]);
  });

  it("merges lines, ignores client prices and retains snapshots after edits", async () => {
    const result = await buy([item, item]);
    expect(result.status).toBe(201);
    const { order } = await result.json();
    expect(order).toMatchObject({ ...customer, status: "pending", totalCents: 1798, subtotalCents: 1798,
      items: [{ productId, name: "Mug", unitPriceCents: 899, quantity: 2, lineTotalCents: 1798 }] });
    expect(order).not.toHaveProperty("idempotencyKey");
    await withDatabase(db => db.update(products).set({ priceCents: 50, name: "Changed" }).where(eq(products.id, productId)));
    expect(await (await getOrder(request, context(order.id))).json()).toEqual({ order });
    expect(await inventory()).toEqual([0, 1, 0]);
  });

  it("reports all shortages and rolls back earlier decrements and the key", async () => {
    const key = crypto.randomUUID();
    const result = await buy([item, { productId: second, quantity: 2 }, { productId: third, quantity: 1 }], key);
    expect(result.status).toBe(409);
    expect((await result.json()).error).toMatchObject({ code: "INSUFFICIENT_STOCK", details: [
      { productId: second, requested: 2, available: 1 }, { productId: third, requested: 1, available: 0 },
    ] });
    expect(await inventory()).toEqual([2, 1, 0]);
    expect(await withDatabase(db => db.select().from(orders))).toEqual([]);
    expect(await withDatabase(db => db.select().from(orderItems))).toEqual([]);
    expect((await buy([item], key)).status).toBe(201);
  });

  it.each([[productId, 2], [second, 1]] as const)("sells exactly the remaining stock for %s", async (id, stock) => {
    const results = await Promise.all(Array.from({ length: 6 }, () => buy([{ productId: id, quantity: 1 }])));
    expect(results.filter(r => r.status === 201)).toHaveLength(stock);
    expect(results.filter(r => r.status === 409)).toHaveLength(6 - stock);
    expect((await inventory())[id === second ? 1 : 0]).toBe(0);
    expect(await withDatabase(db => db.select().from(orders))).toHaveLength(stock);
  });

  it("replays concurrent and later requests even after stock runs out", async () => {
    const key = crypto.randomUUID();
    const submit = () => buy([item, item], key);
    const results = await Promise.all([submit(), submit(), submit()]);
    expect(results.map(r => r.status).sort()).toEqual([200, 200, 201]);
    const bodies = await Promise.all(results.map(r => r.json()));
    expect(bodies).toEqual([bodies[0], bodies[0], bodies[0]]);
    const later = await submit();
    expect(later.status).toBe(200);
    expect(await later.json()).toEqual(bodies[0]);
    expect(await inventory()).toEqual([0, 1, 0]);
  });

  it("restocks exactly once and rejects further transitions", async () => {
    const ctx = context((await (await buy()).json()).order.id);
    expect((await (await cancel(request, ctx)).json()).order.status).toBe("cancelled");
    for (const action of [cancel, pay]) {
      const result = await action(request, ctx);
      expect(result.status).toBe(409);
      expect((await result.json()).error.code).toBe("INVALID_STATUS");
    }
    expect(await inventory()).toEqual([2, 1, 0]);
  });

  it("allows one winner when payment races cancellation", async () => {
    const ctx = context((await (await buy()).json()).order.id);
    const results = await Promise.all([pay(request, ctx), cancel(request, ctx)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    const paid = results[0].status === 200;
    expect((await (await getOrder(request, ctx)).json()).order.status).toBe(paid ? "paid" : "cancelled");
    expect((await inventory())[0]).toBe(paid ? 1 : 2);
  });

  it("keeps paid orders final", async () => {
    const ctx = context((await (await buy()).json()).order.id);
    expect((await (await pay(request, ctx)).json()).order.status).toBe("paid");
    expect((await cancel(request, ctx)).status).toBe(409);
    expect((await pay(request, ctx)).status).toBe(409);
    expect(await inventory()).toEqual([1, 1, 0]);
  });

  it("handles invalid and missing resources", async () => {
    expect((await buy([])).status).toBe(422);
    const id = crypto.randomUUID();
    const missing = await buy([{ productId: id, quantity: 1 }]);
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("PRODUCT_NOT_FOUND");
    expect((await detail(request, { params: Promise.resolve({ slug: "missing" }) })).status).toBe(404);
    for (const action of [getOrder, cancel, pay]) expect((await action(request, context(id))).status).toBe(404);
  });
});
