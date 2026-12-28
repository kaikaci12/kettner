import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  computeIndependentTotals,
  createOrderApi,
  fetchOrder,
  fetchProductBySlug,
  fetchProducts,
  OrderCleanup,
  pickInStockProducts,
  pickSoldOutProduct,
  type CartValidateResponse,
  type ErrorEnvelope,
  type Order,
} from "./helpers/api";

test.describe("HTTP API contract & integrity", () => {
  let cleanup: OrderCleanup;

  test.beforeEach(() => {
    cleanup = new OrderCleanup();
  });

  test.afterEach(async ({ request }) => {
    await cleanup.cancelAll(request);
  });

  test("GET /api/products returns valid catalog items with integer cents", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    expect(products.length).toBeGreaterThanOrEqual(3);

    for (const product of products) {
      expect(typeof product.id).toBe("string");
      expect(product.slug.length).toBeGreaterThan(0);
      expect(product.name.length).toBeGreaterThan(0);
      expect(Number.isInteger(product.priceCents)).toBe(true);
      expect(product.priceCents).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(product.stock)).toBe(true);
      expect(product.stock).toBeGreaterThanOrEqual(0);
      expect(typeof product.imageUrl).toBe("string");
    }
  });

  test("GET /api/products/[slug] returns 200 for existing and 404 NOT_FOUND for unknown", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const first = products[0];

    const okRes = await request.get(`/api/products/${encodeURIComponent(first.slug)}`);
    expect(okRes.status()).toBe(200);
    const okBody = (await okRes.json()) as { product: { id: string; slug: string } };
    expect(okBody.product.id).toBe(first.id);
    expect(okBody.product.slug).toBe(first.slug);

    const missingRes = await request.get("/api/products/does-not-exist-e2e-slug");
    expect(missingRes.status()).toBe(404);
    const errBody = (await missingRes.json()) as ErrorEnvelope;
    expect(errBody.error.code).toBe("NOT_FOUND");
    expect(typeof errBody.error.message).toBe("string");
  });

  test("POST /api/cart/validate computes authoritative server prices, clamps stock, and flags unknown items", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [inStock] = pickInStockProducts(products, 1, 2);
    const unknownId = randomUUID();

    const res = await request.post("/api/cart/validate", {
      data: {
        items: [
          { productId: inStock.id, quantity: inStock.stock + 5 },
          { productId: unknownId, quantity: 1 },
        ],
      },
    });
    expect(res.status()).toBe(200);

    const body = (await res.json()) as CartValidateResponse;
    const validLine = body.lines.find((l) => l.productId === inStock.id);
    const unknownLine = body.lines.find((l) => l.productId === unknownId);

    expect(validLine).toBeDefined();
    expect(validLine?.unitPriceCents).toBe(inStock.priceCents);
    expect(validLine?.quantity).toBe(inStock.stock + 5);
    expect(validLine?.available).toBe(true);
    expect(validLine?.adjustedQuantity).toBe(inStock.stock);
    expect(validLine?.lineTotalCents).toBe(inStock.priceCents * inStock.stock);

    expect(unknownLine).toBeDefined();
    expect(unknownLine?.available).toBe(false);
    expect(unknownLine?.lineTotalCents).toBe(0);

    const expected = computeIndependentTotals([
      { priceCents: inStock.priceCents, quantity: inStock.stock },
    ]);
    expect(body.subtotalCents).toBe(expected.subtotalCents);
    expect(body.totalCents).toBe(expected.totalCents);
  });

  test("POST /api/orders ignores or rejects client-sent price tampering (priceCents: 1)", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);
    expect(product.priceCents).toBeGreaterThan(1);

    const res = await createOrderApi(request, {
      customerName: "Tamper Tester",
      customerEmail: "tamper@example.com",
      priceCents: 1,
      subtotalCents: 1,
      totalCents: 1,
      items: [
        {
          productId: product.id,
          quantity: 2,
          priceCents: 1,
          unitPriceCents: 1,
          lineTotalCents: 1,
        },
      ],
    });

    // Contract: client-sent prices are rejected (422) OR ignored with DB price used (201).
    expect([201, 422]).toContain(res.status());

    if (res.status() === 201) {
      const { order } = (await res.json()) as { order: Order };
      cleanup.track(order.id);
      const expected = computeIndependentTotals([
        { priceCents: product.priceCents, quantity: 2 },
      ]);
      expect(order.subtotalCents).toBe(expected.subtotalCents);
      expect(order.totalCents).toBe(expected.totalCents);
      expect(order.items[0].unitPriceCents).toBe(product.priceCents);
      expect(order.items[0].lineTotalCents).toBe(product.priceCents * 2);
    } else {
      const err = (await res.json()) as ErrorEnvelope;
      expect(err.error.code).toBe("VALIDATION_ERROR");
    }
  });

  test("POST /api/orders without Idempotency-Key returns 422", async ({ request }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 1);

    const res = await createOrderApi(
      request,
      {
        customerName: "No Key",
        customerEmail: "nokey@example.com",
        items: [{ productId: product.id, quantity: 1 }],
      },
      { idempotencyKey: null },
    );

    expect(res.status()).toBe(422);
    const err = (await res.json()) as ErrorEnvelope;
    expect(err.error.code).toBe("VALIDATION_ERROR");
  });

  test("POST /api/orders idempotent replay returns 200 with same order id and single stock deduction", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);
    const key = randomUUID();
    const payload = {
      customerName: "Replay User",
      customerEmail: "replay@example.com",
      items: [{ productId: product.id, quantity: 1 }],
    };

    const firstRes = await createOrderApi(request, payload, { idempotencyKey: key });
    expect(firstRes.status()).toBe(201);
    const firstBody = (await firstRes.json()) as { order: Order };
    cleanup.track(firstBody.order.id);

    const secondRes = await createOrderApi(request, payload, { idempotencyKey: key });
    expect(secondRes.status()).toBe(200);
    const secondBody = (await secondRes.json()) as { order: Order };
    expect(secondBody.order.id).toBe(firstBody.order.id);
    expect(secondBody.order.totalCents).toBe(firstBody.order.totalCents);

    const after = await fetchProductBySlug(request, product.slug);
    expect(after.stock).toBe(product.stock - 1);
  });

  test("POST /api/orders merges duplicate productIds and checks combined stock", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 3);

    const res = await createOrderApi(request, {
      customerName: "Duplicate Lines",
      customerEmail: "dup@example.com",
      items: [
        { productId: product.id, quantity: 1 },
        { productId: product.id, quantity: 2 },
      ],
    });

    expect(res.status()).toBe(201);
    const { order } = (await res.json()) as { order: Order };
    cleanup.track(order.id);

    expect(order.items).toHaveLength(1);
    expect(order.items[0].quantity).toBe(3);
    expect(order.totalCents).toBe(product.priceCents * 3);

    const after = await fetchProductBySlug(request, product.slug);
    expect(after.stock).toBe(product.stock - 3);
  });

  test("POST /api/orders validates bad inputs with 422 VALIDATION_ERROR", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 1);

    const invalidPayloads = [
      {
        label: "empty name",
        body: {
          customerName: "   ",
          customerEmail: "valid@example.com",
          items: [{ productId: product.id, quantity: 1 }],
        },
      },
      {
        label: "invalid email",
        body: {
          customerName: "Jane Doe",
          customerEmail: "not-an-email",
          items: [{ productId: product.id, quantity: 1 }],
        },
      },
      {
        label: "empty items",
        body: {
          customerName: "Jane Doe",
          customerEmail: "valid@example.com",
          items: [],
        },
      },
      {
        label: "quantity 0",
        body: {
          customerName: "Jane Doe",
          customerEmail: "valid@example.com",
          items: [{ productId: product.id, quantity: 0 }],
        },
      },
      {
        label: "negative quantity",
        body: {
          customerName: "Jane Doe",
          customerEmail: "valid@example.com",
          items: [{ productId: product.id, quantity: -1 }],
        },
      },
      {
        label: "fractional quantity",
        body: {
          customerName: "Jane Doe",
          customerEmail: "valid@example.com",
          items: [{ productId: product.id, quantity: 1.5 }],
        },
      },
      {
        label: "quantity > 99",
        body: {
          customerName: "Jane Doe",
          customerEmail: "valid@example.com",
          items: [{ productId: product.id, quantity: 100 }],
        },
      },
    ];

    for (const tc of invalidPayloads) {
      const res = await createOrderApi(request, tc.body);
      expect(res.status(), `Expected 422 for ${tc.label}`).toBe(422);
      const err = (await res.json()) as ErrorEnvelope;
      expect(err.error.code, `Expected VALIDATION_ERROR for ${tc.label}`).toBe(
        "VALIDATION_ERROR",
      );
    }
  });

  test("POST /api/orders returns 404 PRODUCT_NOT_FOUND for unknown product", async ({
    request,
  }) => {
    const res = await createOrderApi(request, {
      customerName: "Missing Product",
      customerEmail: "missing@example.com",
      items: [{ productId: randomUUID(), quantity: 1 }],
    });
    expect(res.status()).toBe(404);
    const err = (await res.json()) as ErrorEnvelope;
    expect(err.error.code).toBe("PRODUCT_NOT_FOUND");
  });

  test("POST /api/orders rolls back atomically on 409 INSUFFICIENT_STOCK", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [inStock] = pickInStockProducts(products, 1, 2);
    const soldOut = pickSoldOutProduct(products);

    // If a sold-out product exists, combine it with an in-stock product to verify atomicity.
    // Otherwise request more than available stock of a second product.
    const offending = soldOut ?? pickInStockProducts(products, 2, 1)[1];
    const requestedQty = soldOut ? 1 : Math.min(99, offending.stock + 1);

    const res = await createOrderApi(request, {
      customerName: "Atomic Test",
      customerEmail: "atomic@example.com",
      items: [
        { productId: inStock.id, quantity: 1 },
        { productId: offending.id, quantity: requestedQty },
      ],
    });

    expect(res.status()).toBe(409);
    const err = (await res.json()) as ErrorEnvelope;
    expect(err.error.code).toBe("INSUFFICIENT_STOCK");
    expect(Array.isArray(err.error.details)).toBe(true);

    // Verify inStock product was NOT decremented (transaction rolled back)
    const after = await fetchProductBySlug(request, inStock.slug);
    expect(after.stock).toBe(inStock.stock);
  });

  test("concurrency: 10 parallel orders for stock N<10 yield exactly N successes, 10-N 409s, final stock 0", async ({
    request,
  }) => {
    const products = await fetchProducts(request);

    // Prefer a seeded product with 1 <= stock < 10; if none, temporarily reserve down to N=3
    let target = products
      .filter((p) => p.stock >= 1 && p.stock < 10)
      .sort((a, b) => a.stock - b.stock)[0];

    if (!target) {
      const [candidate] = pickInStockProducts(products, 1, 4);
      const reserveQty = candidate.stock - 3;
      const reserveRes = await createOrderApi(request, {
        customerName: "Concurrency Reserve",
        customerEmail: "reserve@example.com",
        items: [{ productId: candidate.id, quantity: reserveQty }],
      });
      expect(reserveRes.status()).toBe(201);
      const { order } = (await reserveRes.json()) as { order: Order };
      cleanup.track(order.id);
      target = await fetchProductBySlug(request, candidate.slug);
    }

    const availableStock = target.stock;
    expect(availableStock).toBeGreaterThanOrEqual(1);
    expect(availableStock).toBeLessThan(10);

    const totalRequests = 10;
    const responses = await Promise.all(
      Array.from({ length: totalRequests }, (_, idx) =>
        createOrderApi(request, {
          customerName: `Racer ${idx}`,
          customerEmail: `racer-${idx}@example.com`,
          items: [{ productId: target.id, quantity: 1 }],
        }),
      ),
    );

    const statuses = responses.map((r) => r.status());
    const succeeded = responses.filter((r) => r.status() === 201);
    const conflicted = responses.filter((r) => r.status() === 409);

    for (const ok of succeeded) {
      const { order } = (await ok.json()) as { order: Order };
      cleanup.track(order.id);
    }

    expect(succeeded.length, `Statuses: ${statuses.join(", ")}`).toBe(
      availableStock,
    );
    expect(conflicted.length, `Statuses: ${statuses.join(", ")}`).toBe(
      totalRequests - availableStock,
    );

    for (const conflict of conflicted) {
      const err = (await conflict.json()) as ErrorEnvelope;
      expect(err.error.code).toBe("INSUFFICIENT_STOCK");
    }

    const finalProduct = await fetchProductBySlug(request, target.slug);
    expect(finalProduct.stock).toBe(0);
  });

  test("order lifecycle: cancel restocks, pay transitions, invalid transitions return 409 INVALID_STATUS", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 3);
    const initialStock = product.stock;

    // 1) Create -> Cancel -> Restock -> Invalid transitions
    const res1 = await createOrderApi(request, {
      customerName: "Cancel Flow",
      customerEmail: "cancel@example.com",
      items: [{ productId: product.id, quantity: 2 }],
    });
    expect(res1.status()).toBe(201);
    const order1 = ((await res1.json()) as { order: Order }).order;
    cleanup.track(order1.id);
    expect(order1.status).toBe("pending");

    const afterOrder1 = await fetchProductBySlug(request, product.slug);
    expect(afterOrder1.stock).toBe(initialStock - 2);

    const cancelRes = await request.post(`/api/orders/${order1.id}/cancel`);
    expect(cancelRes.status()).toBe(200);
    const cancelledBody = (await cancelRes.json()) as { order: Order };
    expect(cancelledBody.order.status).toBe("cancelled");

    const afterCancel = await fetchProductBySlug(request, product.slug);
    expect(afterCancel.stock).toBe(initialStock);

    // Repeat cancel -> 409 INVALID_STATUS
    const repeatCancel = await request.post(`/api/orders/${order1.id}/cancel`);
    expect(repeatCancel.status()).toBe(409);
    expect(((await repeatCancel.json()) as ErrorEnvelope).error.code).toBe(
      "INVALID_STATUS",
    );

    // Pay cancelled -> 409 INVALID_STATUS
    const payCancelled = await request.post(`/api/orders/${order1.id}/pay`);
    expect(payCancelled.status()).toBe(409);
    expect(((await payCancelled.json()) as ErrorEnvelope).error.code).toBe(
      "INVALID_STATUS",
    );

    // 2) Create -> Pay -> Invalid transitions (note: paid cannot be cancelled, uses highest-stock product)
    const res2 = await createOrderApi(request, {
      customerName: "Pay Flow",
      customerEmail: "pay@example.com",
      items: [{ productId: product.id, quantity: 1 }],
    });
    expect(res2.status()).toBe(201);
    const order2 = ((await res2.json()) as { order: Order }).order;

    const payRes = await request.post(`/api/orders/${order2.id}/pay`);
    expect(payRes.status()).toBe(200);
    expect(((await payRes.json()) as { order: Order }).order.status).toBe("paid");

    // Verify persisted via GET
    const fetched = await fetchOrder(request, order2.id);
    expect(fetched.status).toBe("paid");

    // Cancel paid -> 409 INVALID_STATUS
    const cancelPaid = await request.post(`/api/orders/${order2.id}/cancel`);
    expect(cancelPaid.status()).toBe(409);
    expect(((await cancelPaid.json()) as ErrorEnvelope).error.code).toBe(
      "INVALID_STATUS",
    );

    // Repeat pay -> 409 INVALID_STATUS
    const repeatPay = await request.post(`/api/orders/${order2.id}/pay`);
    expect(repeatPay.status()).toBe(409);
    expect(((await repeatPay.json()) as ErrorEnvelope).error.code).toBe(
      "INVALID_STATUS",
    );
  });

  test("GET /api/orders/[id] returns 404 for unknown UUID and 4xx for malformed ID", async ({
    request,
  }) => {
    const notFoundRes = await request.get(`/api/orders/${randomUUID()}`);
    expect(notFoundRes.status()).toBe(404);

    const malformedRes = await request.get("/api/orders/not-a-valid-uuid");
    expect(malformedRes.status()).toBeGreaterThanOrEqual(400);
    expect(malformedRes.status()).toBeLessThan(500);
  });
});
