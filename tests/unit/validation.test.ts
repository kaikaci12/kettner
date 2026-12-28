import { expect, it } from "vitest";
import { orderSchema } from "../../src/server/validation";
import { priceCart } from "../../src/server/products";
import { POST } from "../../src/app/api/orders/route";

const productId = crypto.randomUUID();
const item = { productId, quantity: 1 };
const order = { customerName: "Kai", customerEmail: "kai@example.com", items: [item] };

it("prices only effective quantities while retaining what the shopper requested", () => {
  const product = { id: productId, name: "Pen", imageUrl: "", stock: 2, priceCents: 199 };
  const cart = priceCart([
    { productId, quantity: 5 },
    { productId: "sold", quantity: 2 },
    { productId: "unknown", quantity: 1 },
    { productId: "regular", quantity: 1 },
  ], [product, { ...product, id: "sold", stock: 0 }, { ...product, id: "regular" }]);
  expect(cart.lines).toMatchObject([
    { quantity: 5, adjustedQuantity: 2, lineTotalCents: 398, available: true },
    { quantity: 2, adjustedQuantity: 0, lineTotalCents: 0, available: false },
    { quantity: 1, adjustedQuantity: 0, lineTotalCents: 0, available: false },
    { quantity: 1, lineTotalCents: 199, available: true },
  ]);
  expect(cart.lines[3]).not.toHaveProperty("adjustedQuantity");
  expect(cart).toMatchObject({ subtotalCents: 597, totalCents: 597 });
});

it("strips price fields and merges equivalent UUIDs", () => {
  expect(orderSchema.parse({ ...order, priceCents: 5, items: [
    { ...item, priceCents: 1 }, { ...item, productId: productId.toUpperCase() },
  ] })).toEqual({ ...order, items: [{ productId, quantity: 2 }] });
});

it.each([0, -1, 100, 1.1, "2", null])("rejects quantity %j", quantity => {
  expect(orderSchema.safeParse({ ...order, items: [{ ...item, quantity }] }).success).toBe(false);
});

it.each([
  { items: [] }, { items: Array(51).fill(item) },
  { items: [item, { ...item, quantity: 99 }] },
  { customerEmail: "invalid" }, { customerName: "  " },
  { items: [{ productId: "bad", quantity: 1 }] },
])("rejects malformed checkout %j", fields => {
  expect(orderSchema.safeParse({ ...order, ...fields }).success).toBe(false);
});

it.each([
  ["{", crypto.randomUUID(), 422], [JSON.stringify(order), "", 422],
  [" ".repeat(32769), crypto.randomUUID(), 413],
] as const)("returns a JSON error for invalid input ($2)", async (body, key, status) => {
  const response = await POST(new Request("http://localhost/api/orders", {
    method: "POST", body, headers: { "Idempotency-Key": key },
  }));
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect((await response.json()).error.code).toBe(status === 422 ? "VALIDATION_ERROR" : "PAYLOAD_TOO_LARGE");
});
