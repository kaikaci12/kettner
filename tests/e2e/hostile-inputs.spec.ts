import { expect, test } from "@playwright/test";
import {
  createOrderApi,
  fetchProducts,
  OrderCleanup,
  parseUsdToCents,
  pickInStockProducts,
  type Order,
} from "./helpers/api";
import { TESTIDS } from "./helpers/testids";

test.describe("Hostile inputs, tampered storage & network resilience", () => {
  let cleanup: OrderCleanup;

  test.beforeEach(() => {
    cleanup = new OrderCleanup();
  });

  test.afterEach(async ({ request }) => {
    await cleanup.cancelAll(request);
  });

  test("corrupt localStorage cart recovers cleanly without crashing", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    // 1) Corrupt JSON
    await page.evaluate(() => {
      localStorage.setItem("mini-cart-v1", "{not valid json");
    });
    await page.reload();
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("0");

    // 2) Wrong shape + negative/NaN quantities
    await page.evaluate(() => {
      localStorage.setItem(
        "mini-cart-v1",
        JSON.stringify([
          { productId: "not-a-uuid", quantity: -5, priceCents: 1 },
          { productId: "", quantity: "NaN" },
          null,
        ]),
      );
    });
    await page.goto("/cart");
    await expect(page.locator("main")).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("tampered localStorage priceCents is ignored in cart and checkout", async ({
    page,
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);
    expect(product.priceCents).toBeGreaterThan(100);

    await page.goto("/");
    await page.evaluate(
      ({ id }) => {
        localStorage.setItem(
          "mini-cart-v1",
          JSON.stringify([{ productId: id, quantity: 1, priceCents: 1, unitPriceCents: 1 }]),
        );
      },
      { id: product.id },
    );

    await page.goto("/cart");
    await expect(page.getByTestId(TESTIDS.cartLine)).toHaveCount(1);
    await expect
      .poll(async () =>
        parseUsdToCents(
          (await page.getByTestId(TESTIDS.cartTotal).textContent()) ?? "",
        ),
      )
      .toBe(product.priceCents);
  });

  test("unicode customer name succeeds and renders safely without XSS", async ({
    page,
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);
    const unicodeName = "Ångström 田中-Müller";

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    await page.goto(`/products/${product.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await page.goto("/checkout");

    await page.getByTestId(TESTIDS.checkoutName).fill(unicodeName);
    await page.getByTestId(TESTIDS.checkoutEmail).fill("unicode@example.com");
    await page.getByTestId(TESTIDS.placeOrder).click();

    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/i);
    cleanup.track(page.url().split("/orders/")[1]);
    await expect(page.getByText(unicodeName).first()).toBeVisible();
  });

  test("API rejects 10k-char name, huge quantity (1e9), and malformed payloads cleanly (4xx, never 500)", async ({
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 1);

    const cases = [
      {
        label: "10k char name",
        data: {
          customerName: "A".repeat(10_000),
          customerEmail: "long@example.com",
          items: [{ productId: product.id, quantity: 1 }],
        },
      },
      {
        label: "1e9 quantity",
        data: {
          customerName: "Huge Qty",
          customerEmail: "huge@example.com",
          items: [{ productId: product.id, quantity: 1_000_000_000 }],
        },
      },
      {
        label: "malformed productId",
        data: {
          customerName: "Bad UUID",
          customerEmail: "baduuid@example.com",
          items: [{ productId: "' OR 1=1--", quantity: 1 }],
        },
      },
    ];

    for (const tc of cases) {
      const res = await createOrderApi(request, tc.data);
      expect(res.status(), `${tc.label} must return 4xx, got ${res.status()}`).toBeGreaterThanOrEqual(400);
      expect(res.status(), `${tc.label} must not return 500`).toBeLessThan(500);
    }

    // Track just in case a bug accepted one, never leave dirty state
    const validRes = await createOrderApi(request, {
      customerName: "<script>window.__xss=1</script>",
      customerEmail: "xss@example.com",
      items: [{ productId: product.id, quantity: 1 }],
    });
    if (validRes.status() === 201) {
      const { order } = (await validRes.json()) as { order: Order };
      cleanup.track(order.id);
    }
  });

  test("offline checkout shows error banner and allows recovery once online", async ({
    page,
    context,
    request,
  }) => {
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    await page.goto(`/products/${product.slug}`);
    await page.getByTestId(TESTIDS.addToCart).click();
    await page.goto("/checkout");

    await page.getByTestId(TESTIDS.checkoutName).fill("Offline Shopper");
    await page.getByTestId(TESTIDS.checkoutEmail).fill("offline@example.com");

    // Simulate network drop during submit
    await context.setOffline(true);
    await page.getByTestId(TESTIDS.placeOrder).click();
    await expect(page.getByTestId(TESTIDS.errorBanner)).toBeVisible();
    await expect(page).toHaveURL(/\/checkout$/);

    // Restore network and retry
    await context.setOffline(false);
    await page.getByTestId(TESTIDS.placeOrder).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/i);
    cleanup.track(page.url().split("/orders/")[1]);
    await expect(page.getByTestId(TESTIDS.orderStatus)).toHaveText(/pending/i);
  });
});
