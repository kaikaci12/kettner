import { expect, test } from "@playwright/test";
import {
  createOrderApi,
  fetchProductBySlug,
  fetchProducts,
  OrderCleanup,
  pickInStockProducts,
  pickLowStockProduct,
  pickSoldOutProduct,
  requireLiveDb,
  type Order,
} from "./helpers/api";
import { TESTIDS } from "./helpers/testids";

test.describe("Stock limits, checkout failure (409) & double-submit protection", () => {
  let cleanup: OrderCleanup;

  test.beforeEach(() => {
    cleanup = new OrderCleanup();
  });

  test.afterEach(async ({ request }) => {
    await cleanup.cancelAll(request);
  });

  test("UI enforces available stock ceiling and blocks adding sold-out products", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const soldOut = pickSoldOutProduct(products);
    const lowStock =
      pickLowStockProduct(products) ?? pickInStockProducts(products, 1, 1)[0];

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    // 1) Sold-out product cannot be added in catalog or detail UI
    if (soldOut) {
      const soldOutCard = page.locator(
        `[data-testid="${TESTIDS.productCard}"][data-product-slug="${soldOut.slug}"]`,
      );
      await expect(soldOutCard).toBeVisible();
      await expect(soldOutCard.getByTestId(TESTIDS.addToCart)).toBeDisabled();
      await expect(soldOutCard.getByTestId(TESTIDS.stockBadge)).toHaveAttribute(
        "data-stock-state",
        "out",
      );

      await page.goto(`/products/${soldOut.slug}`);
      await expect(page.getByTestId(TESTIDS.addToCart)).toBeDisabled();
    }

    // 2) Cannot exceed available stock in cart UI
    await page.goto(`/products/${lowStock.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("1");

    await page.goto("/cart");
    const line = page.locator(
      `[data-testid="${TESTIDS.cartLine}"][data-product-id="${lowStock.id}"]`,
    );
    await expect(line).toBeVisible();

    const increaseBtn = line.getByTestId(TESTIDS.qtyIncrease);
    const decreaseBtn = line.getByTestId(TESTIDS.qtyDecrease);
    await expect(decreaseBtn).toBeDisabled();

    const targetStock = Math.min(lowStock.stock, 10);
    for (let q = 1; q < targetStock; q++) {
      await increaseBtn.click();
    }

    if (lowStock.stock <= 10) {
      await expect(line.getByTestId(TESTIDS.qtyValue)).toHaveText(
        String(lowStock.stock),
      );
      await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText(
        String(lowStock.stock),
      );
      await expect(increaseBtn).toBeDisabled();
    }
  });

  test("checkout 409 UX: stock depleted between cart and submit shows error banner and creates no order", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const target =
      pickLowStockProduct(products) ?? pickInStockProducts(products, 1, 1)[0];

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    await page.goto(`/products/${target.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await page.goto("/checkout");

    await page.getByTestId(TESTIDS.checkoutName).fill("Unlucky Buyer");
    await page.getByTestId(TESTIDS.checkoutEmail).fill("unlucky@example.com");

    // Another customer buys ALL remaining stock via API before submit
    const depleteRes = await createOrderApi(request, {
      customerName: "Fast Buyer",
      customerEmail: "fast@example.com",
      items: [{ productId: target.id, quantity: target.stock }],
    });
    expect(depleteRes.status()).toBe(201);
    const { order: fastOrder } = (await depleteRes.json()) as { order: Order };
    cleanup.track(fastOrder.id);

    const stockBeforeSubmit = (await fetchProductBySlug(request, target.slug))
      .stock;
    expect(stockBeforeSubmit).toBe(0);

    // Submit -> expects 409 and clear UI error banner without redirect
    const orderResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/orders") && res.request().method() === "POST",
    );
    await page.getByTestId(TESTIDS.placeOrder).click();
    const orderRes = await orderResponsePromise;
    expect(orderRes.status()).toBe(409);

    await expect(page.getByTestId(TESTIDS.errorBanner)).toBeVisible();
    await expect(page).toHaveURL(/\/checkout$/);

    const stockAfterSubmit = (await fetchProductBySlug(request, target.slug))
      .stock;
    expect(stockAfterSubmit).toBe(0);
  });

  test("double click on Place order creates exactly one order", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 3);
    const stockBefore = product.stock;

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    await page.goto(`/products/${product.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await page.goto("/checkout");

    await page.getByTestId(TESTIDS.checkoutName).fill("Double Clicker");
    await page.getByTestId(TESTIDS.checkoutEmail).fill("double@example.com");

    const orderIds = new Set<string>();
    const postResponses: number[] = [];
    page.on("response", async (res) => {
      if (
        res.url().includes("/api/orders") &&
        res.request().method() === "POST" &&
        !res.url().includes("/cancel") &&
        !res.url().includes("/pay")
      ) {
        postResponses.push(res.status());
        try {
          const body = (await res.json()) as { order?: Order };
          if (body.order?.id) {
            orderIds.add(body.order.id);
            cleanup.track(body.order.id);
          }
        } catch {
          // ignore non-json
        }
      }
    });

    await page.getByTestId(TESTIDS.placeOrder).dblclick();

    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/i);
    const finalOrderId = page.url().split("/orders/")[1];
    cleanup.track(finalOrderId);
    orderIds.add(finalOrderId);

    expect(orderIds.size).toBe(1);
    expect(postResponses.length).toBeGreaterThanOrEqual(1);

    const stockAfter = (await fetchProductBySlug(request, product.slug)).stock;
    expect(stockAfter).toBe(stockBefore - 1);
  });

  test("checkout validation rejects empty name and invalid email", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 1);

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    await page.goto(`/products/${product.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await page.goto("/checkout");

    await page.getByTestId(TESTIDS.checkoutName).fill("");
    await page.getByTestId(TESTIDS.checkoutEmail).fill("invalid-email");
    await page.getByTestId(TESTIDS.placeOrder).click();

    await expect(page).toHaveURL(/\/checkout$/);
  });
});
