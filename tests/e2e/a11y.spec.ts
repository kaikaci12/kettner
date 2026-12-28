import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  fetchProducts,
  OrderCleanup,
  pickInStockProducts,
  requireLiveDb,
} from "./helpers/api";
import { TESTIDS } from "./helpers/testids";

async function expectNoSeriousViolations(
  page: Parameters<typeof test>[1] extends never ? never : import("@playwright/test").Page,
  routeLabel: string,
) {
  // Wait for CSS entry animations (e.g. animate-page-fade opacity 0->1) to settle
  // so axe measures final rendered contrast rather than mid-transition opacity.
  await page.evaluate(async () => {
    const running = document
      .getAnimations()
      .filter((a) => a.playState === "running");
    await Promise.all(running.map((a) => a.finished.catch(() => {})));
  });

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );

  expect(
    seriousOrCritical,
    `Axe serious/critical violations on ${routeLabel}:\n${JSON.stringify(
      seriousOrCritical.map((v) => ({
        id: v.id,
        impact: v.impact,
        description: v.description,
        nodes: v.nodes.map((n) => ({ target: n.target, html: n.html })),
      })),
      null,
      2,
    )}`,
  ).toEqual([]);
}

test.describe("Accessibility (axe) & keyboard-only checkout", () => {
  let cleanup: OrderCleanup;

  test.beforeEach(() => {
    cleanup = new OrderCleanup();
  });

  test.afterEach(async ({ request }) => {
    await cleanup.cancelAll(request);
  });

  test("all core routes pass axe scan with zero serious/critical violations", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();
    await expect(page.getByTestId(TESTIDS.productCard).first()).toBeVisible();
    await expectNoSeriousViolations(page, "/");

    await page.goto(`/products/${product.slug}`);
    await expect(page.getByTestId(TESTIDS.addToCart)).toBeVisible();
    await expectNoSeriousViolations(page, `/products/${product.slug}`);

    await page.getByTestId(TESTIDS.addToCart).click();
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("1");

    await page.goto("/cart");
    await expect(page.getByTestId(TESTIDS.cartLine).first()).toBeVisible();
    await expectNoSeriousViolations(page, "/cart");

    await page.goto("/checkout");
    await expect(page.getByTestId(TESTIDS.placeOrder)).toBeVisible();
    await expectNoSeriousViolations(page, "/checkout");

    await page.getByTestId(TESTIDS.checkoutName).fill("A11y User");
    await page.getByTestId(TESTIDS.checkoutEmail).fill("a11y@example.com");
    await page.getByTestId(TESTIDS.placeOrder).click();

    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/i);
    cleanup.track(page.url().split("/orders/")[1]);
    await expect(page.getByTestId(TESTIDS.orderStatus)).toBeVisible();
    await expectNoSeriousViolations(page, "/orders/[id]");
  });

  test("keyboard-only checkout completes from product page to confirmation", async ({
    page,
    request,
  }) => {
    await requireLiveDb(request);
    const products = await fetchProducts(request);
    const [product] = pickInStockProducts(products, 1, 2);

    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("mini-cart-v1"));
    await page.reload();

    // Navigate to product page and activate Add to Cart via keyboard
    await page.goto(`/products/${product.slug}`);
    const addBtn = page.getByTestId(TESTIDS.addToCart);
    await addBtn.focus();
    await expect(addBtn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId(TESTIDS.cartCount)).toHaveText("1");

    // Navigate to checkout and fill/submit strictly via keyboard
    await page.goto("/checkout");
    const nameInput = page.getByTestId(TESTIDS.checkoutName);
    await nameInput.focus();
    await expect(nameInput).toBeFocused();
    await page.keyboard.type("Keyboard Shopper");

    await page.keyboard.press("Tab");
    const emailInput = page.getByTestId(TESTIDS.checkoutEmail);
    await expect(emailInput).toBeFocused();
    await page.keyboard.type("keyboard@example.com");

    // Tab until Place Order button receives focus (bounded to avoid infinite loop)
    const placeOrderBtn = page.getByTestId(TESTIDS.placeOrder);
    let reachedSubmit = false;
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press("Tab");
      if (await placeOrderBtn.evaluate((el) => el === document.activeElement)) {
        reachedSubmit = true;
        break;
      }
    }
    expect(reachedSubmit, "Should reach Place Order button via Tab key").toBe(true);

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/i);
    cleanup.track(page.url().split("/orders/")[1]);
    await expect(page.getByTestId(TESTIDS.orderStatus)).toContainText(/pending/i);
  });
});
