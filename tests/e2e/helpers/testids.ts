/**
 * Centralized data-testid selectors synchronized with docs/TESTIDS.md.
 * Update here whenever docs/TESTIDS.md adds or refines test IDs.
 */
export const TESTIDS = {
  productCard: "product-card",
  addToCart: "add-to-cart",
  cartCount: "cart-count",
  cartLine: "cart-line",
  qtyIncrease: "qty-increase",
  qtyDecrease: "qty-decrease",
  removeLine: "remove-line",
  cartSubtotal: "cart-subtotal",
  cartTotal: "cart-total",
  checkoutName: "checkout-name",
  checkoutEmail: "checkout-email",
  placeOrder: "place-order",
  orderStatus: "order-status",
  orderId: "order-id",
  errorBanner: "error-banner",
} as const;
