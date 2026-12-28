/**
 * Centralized data-testid selectors synchronized with docs/TESTIDS.md.
 */
export const TESTIDS = {
  // Required selectors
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
  // Supplementary selectors from docs/TESTIDS.md
  stockBadge: "stock-badge",
  qtyValue: "qty-value",
  checkoutLink: "checkout-link",
  adjustStock: "adjust-stock",
  orderPay: "order-pay",
  orderCancel: "order-cancel",
} as const;
