import { expect, test } from "@playwright/test";
import {
  computeIndependentTotals,
  createOrderApi,
  fetchProductBySlug,
  fetchProducts,
  formatUsdFromCents,
  OrderCleanup,
  parseUsdToCents,
  pickInStockProducts,
  requireLiveDb,
  type Order,
} from "./helpers/api";
import { TESTIDS } from "./helpers/testids";

test.describe("Core shopping flow, cart persistence & totals", () => {
  let cleanup: OrderCleanup;

  test.beforeEach(() => {
    cleanup = new OrderCleanup();
  });

  test.afterEach(async ({ request }) => {
    await cleanup.cancelAll(request);
  });

  test("full happy path: catalog -> add 2 items -> change qty -> remove 1 -> checkout -> reload confirmation persists", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const [productA, productB] = pickInStockProducts(products, 2, 3);

    // Start from clean cart
    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    // Catalog renders products with stable data-product-slug attributes
    const cards = page.getByTestId(TESTIDS.productCard);
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThanOrEqual(2);
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("0");

    // Add Product A via catalog card
    const cardA = page.locator(
      `[data-testid="${TESTIDS.productCard}"][data-product-slug="${productA.slug}"]`,
    );
    await expect(cardA).toBeVisible();
    await cardA.getByTestId(TESTIDS.addToCart).click();
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("1");

    // Add Product B via product detail page
    await page.goto(`/products/${productB.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("2");

    // Go to cart and verify both lines by data-product-id
    await page.goto("/cart");
    const lines = page.getByTestId(TESTIDS.cartLine);
    await expect(lines).toHaveCount(2);

    const lineA = page.locator(
      `[data-testid="${TESTIDS.cartLine}"][data-product-id="${productA.id}"]`,
    );
    const lineB = page.locator(
      `[data-testid="${TESTIDS.cartLine}"][data-product-id="${productB.id}"]`,
    );
    await expect(lineA).toBeVisible();
    await expect(lineB).toBeVisible();

    // Increase quantity of Product A to 2
    await lineA.getByTestId(TESTIDS.qtyIncrease).click();
    await expect(lineA.getByTestId(TESTIDS.qtyValue)).toHaveText("2");
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("3");

    // Verify totals independently against API product prices
    const expectedTwoItems = computeIndependentTotals([
      { priceCents: productA.priceCents, quantity: 2 },
      { priceCents: productB.priceCents, quantity: 1 },
    ]);
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartSubtotal).textContent()) ?? "",
        ),
      )
      .toBe(expectedTwoItems.subtotalCents);
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartTotal).textContent()) ?? "",
        ),
      )
      .toBe(expectedTwoItems.totalCents);

    // Remove Product B
    await lineB.getByTestId(TESTIDS.removeLine).click();
    await expect(lines).toHaveCount(1);
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("2");

    const expectedOneItem = computeIndependentTotals([
      { priceCents: productA.priceCents, quantity: 2 },
    ]);
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartSubtotal).textContent()) ?? "",
        ),
      )
      .toBe(expectedOneItem.subtotalCents);
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartTotal).textContent()) ?? "",
        ),
      )
      .toBe(expectedOneItem.totalCents);

    // Proceed to checkout via checkout-link
    await page.getByTestId(TESTIDS.checkoutLink).click();
    await expect(page).toHaveURL(/\/checkout$/);

    // Verify checkout order summary matches independent totals
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartSubtotal).textContent()) ?? "",
        ),
      )
      .toBe(expectedOneItem.subtotalCents);
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartTotal).textContent()) ?? "",
        ),
      )
      .toBe(expectedOneItem.totalCents);

    await page.getByTestId(TESTIDS.checkoutName).fill("Ada Lovelace");
    await page.getByTestId(TESTIDS.checkoutEmail).fill("ada@example.com");
    await page.getByTestId(TESTIDS.placeOrder).click();

    // Land on order confirmation
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/i);
    const urlOrderId = page.url().split("/orders/")[1];
    cleanup.track(urlOrderId);

    await expect(page.getByTestId(TESTIDS.orderId)).toHaveText(urlOrderId);
    await expect(page.getByTestId(TESTIDS.orderStatus)).toHaveText(/pending/i);
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("0");
    await expect(
      page.getByText(formatUsdFromCents(expectedOneItem.totalCents)).first(),
    ).toBeVisible();
    await expect(page.getByText(productA.name).first()).toBeVisible();

    // Reload confirmation page and verify persistence
    await page.reload();
    await expect(page.getByTestId(TESTIDS.orderId)).toHaveText(urlOrderId);
    await expect(page.getByTestId(TESTIDS.orderStatus)).toHaveText(/pending/i);
    await expect(
      page.getByText(formatUsdFromCents(expectedOneItem.totalCents)).first(),
    ).toBeVisible();
  });

  test("cart persists across reload and stores only productId + quantity in localStorage", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    await page.goto(`/products/${product.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("1");

    // Inspect localStorage contract: only [{ productId, quantity }], no prices
    const rawStorage = await page.evaluate(() =>
      localStorage.getItem("mini-cart-v1"),
    );
    expect(rawStorage).toBeTruthy();
    const parsed = JSON.parse(rawStorage as string) as Array<
      Record<string, unknown>
    >;
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({ productId: product.id, quantity: 1 });
    expect(rawStorage).not.toContain("price");

    // Reload catalog and verify header count persists
    await page.goto("/");
    await page.reload();
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("1");

    // Visit cart, reload, verify line and authoritative total persist
    await page.goto("/cart");
    await page.reload();
    await expect(page.getByTestId(TESTIDS.cartLine)).toHaveCount(1);
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartTotal).textContent()) ?? "",
        ),
      )
      .toBe(product.priceCents);
  });

  test("order confirmation supports cancel action and restocks inventory", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);
    const initialStock = product.stock;

    const createRes = await createOrderApi(request, {
      customerName: "Cancel UI User",
      customerEmail: "cancel-ui@example.com",
      items: [{ productId: product.id, quantity: 1 }],
    });
    expect(createRes.status()).toBe(201);
    const { order } = (await createRes.json()) as { order: Order };
    cleanup.track(order.id);

    await page.goto(`/orders/${order.id}`);
    await expect(page.getByTestId(TESTIDS.orderStatus)).toHaveText(/pending/i);
    await expect(page.getByTestId(TESTIDS.orderCancel)).toBeVisible();
    await expect(page.getByTestId(TESTIDS.orderPay)).toBeVisible();

    await page.getByTestId(TESTIDS.orderCancel).click();
    await expect(page.getByTestId(TESTIDS.orderStatus)).toHaveText(/cancelled/i);

    const afterCancel = await fetchProductBySlug(request, product.slug);
    expect(afterCancel.stock).toBe(initialStock);
  });

  test("unknown order id renders 404 / not-found state cleanly", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    await page.goto("/orders/00000000-0000-4000-8000-000000000000");
    await expect(
      page
        .getByText(/not found|couldn't find|could not find|doesn't exist/i)
        .first(),
    ).toBeVisible();
  });
});
