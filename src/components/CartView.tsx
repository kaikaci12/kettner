"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ErrorBanner } from "@/components/ErrorBanner";
import { QuantityStepper } from "@/components/QuantityStepper";
import { StockBadge } from "@/components/StockBadge";
import { validateCart } from "@/lib/client/api";
import {
  applyCartAdjustments,
  removeCartItem,
  setCartItemQuantity,
  useCart,
} from "@/lib/client/cart";
import { formatCents, IMAGE_BLUR_DATA_URL } from "@/lib/client/format";
import { ApiError, type ValidatedCart } from "@/lib/client/types";

function CartSkeleton() {
  return (
    <div
      aria-label="Loading cart"
      className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start"
    >
      <div className="space-y-4 lg:col-span-8">
        {Array.from({ length: 2 }).map((_, index) => (
          <div
            key={index}
            className="flex gap-4 rounded-[var(--radius-md)] border border-border bg-surface-raised p-4 sm:p-5"
          >
            <div className="h-20 w-24 shrink-0 animate-pulse rounded-[var(--radius-sm)] bg-surface sm:h-24 sm:w-28" />
            <div className="flex-1 space-y-3">
              <div className="h-5 w-1/2 animate-pulse rounded bg-surface" />
              <div className="h-4 w-1/4 animate-pulse rounded bg-surface" />
              <div className="h-11 w-32 animate-pulse rounded bg-surface" />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-[var(--radius-md)] border border-border bg-surface-raised p-6 lg:col-span-4">
        <div className="space-y-4">
          <div className="h-6 w-1/2 animate-pulse rounded bg-surface" />
          <div className="h-4 w-full animate-pulse rounded bg-surface" />
          <div className="h-4 w-full animate-pulse rounded bg-surface" />
          <div className="h-12 w-full animate-pulse rounded bg-surface" />
        </div>
      </div>
    </div>
  );
}

export function CartView() {
  const cartItems = useCart();
  const cartKey = useMemo(() => JSON.stringify(cartItems), [cartItems]);

  const [validated, setValidated] = useState<ValidatedCart | null>(null);
  const [validatedForKey, setValidatedForKey] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const parsedItems = JSON.parse(cartKey) as typeof cartItems;
    if (parsedItems.length === 0) {
      return;
    }

    let active = true;
    validateCart(parsedItems)
      .then((result) => {
        if (!active) return;
        setValidated(result);
        setValidatedForKey(cartKey);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not validate cart pricing with the server.",
        );
      });

    return () => {
      active = false;
    };
  }, [cartKey, reloadTick]);

  const isLoading = cartItems.length > 0 && validatedForKey !== cartKey && !error;

  if (cartItems.length === 0) {
    return (
      <div className="rounded-[var(--radius-md)] border border-border bg-surface-raised px-6 py-14 text-center">
        <h2 className="font-display text-2xl font-normal text-ink">
          Your cart is empty
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
          Add desk hardware or pour-over tools from the catalog to see live
          server-confirmed totals here.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-sm)] bg-accent px-6 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.985]"
        >
          Browse catalog
        </Link>
      </div>
    );
  }

  if (error && validated === null) {
    return (
      <ErrorBanner
        title="Unable to verify cart"
        message={error}
        onRetry={() => {
          setError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  if (validated === null) {
    return <CartSkeleton />;
  }

  const linesNeedingAdjustment = validated.lines.filter(
    (line) =>
      !line.available ||
      (typeof line.adjustedQuantity === "number" &&
        line.adjustedQuantity !== line.quantity),
  );

  const hasAvailableItems = validated.lines.some(
    (line) => line.available && line.stock > 0,
  );

  function handleSyncAdjustments() {
    if (!validated) return;
    applyCartAdjustments(
      validated.lines.map((line) => ({
        productId: line.productId,
        available: line.available ? line.stock : 0,
      })),
    );
    setStatusNote("Cart updated to match available inventory.");
  }

  return (
    <div className="space-y-6">
      {error ? (
        <ErrorBanner
          title="Could not refresh cart"
          message={error}
          onRetry={() => {
            setError(null);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : null}

      {linesNeedingAdjustment.length > 0 ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-warning-border bg-warning-tint p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-warning">
                Inventory changed since you added these items
              </p>
              <p className="text-sm text-ink">
                {linesNeedingAdjustment.length === 1
                  ? `${linesNeedingAdjustment[0].name} has limited or zero stock remaining.`
                  : `${linesNeedingAdjustment.length} items in your cart exceed current stock or are unavailable.`}
              </p>
            </div>
            <button
              type="button"
              data-testid="adjust-stock"
              onClick={handleSyncAdjustments}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-warning bg-surface-raised px-4 text-sm font-medium text-warning transition-colors hover:bg-warning hover:text-accent-ink active:scale-[0.985]"
            >
              Adjust to available stock
            </button>
          </div>
        </div>
      ) : null}

      <div aria-live="polite" role="status" className="sr-only">
        {statusNote ?? ""}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <ul className="divide-y divide-border rounded-[var(--radius-md)] border border-border bg-surface-raised lg:col-span-8">
          {validated.lines.map((line) => {
            const hasAdjustment =
              !line.available ||
              (typeof line.adjustedQuantity === "number" &&
                line.adjustedQuantity !== line.quantity);
            const effectiveMax = Math.max(1, line.stock);

            return (
              <li
                key={line.productId}
                data-testid="cart-line"
                data-product-id={line.productId}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-5"
              >
                <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-border bg-surface sm:h-24 sm:w-28">
                  {line.imageUrl ? (
                    <Image
                      src={line.imageUrl}
                      alt={line.name}
                      fill
                      sizes="128px"
                      placeholder="blur"
                      blurDataURL={IMAGE_BLUR_DATA_URL}
                      className={`object-cover ${
                        !line.available ? "opacity-60 grayscale" : ""
                      }`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-ink-muted">
                      No image
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-ink">
                        {line.slug ? (
                          <Link
                            href={`/products/${line.slug}`}
                            className="link-underline hover:text-accent"
                          >
                            {line.name}
                          </Link>
                        ) : (
                          line.name
                        )}
                      </h2>
                      <p className="text-sm tabular-nums text-ink-muted">
                        {line.available
                          ? `${formatCents(line.unitPriceCents)} each`
                          : "Item no longer available"}
                      </p>
                      {line.available && line.stock <= 3 ? (
                        <div className="pt-1">
                          <StockBadge stock={line.stock} />
                        </div>
                      ) : null}
                    </div>

                    <p className="text-base font-medium tabular-nums text-ink">
                      {formatCents(line.lineTotalCents)}
                    </p>
                  </div>

                  {hasAdjustment ? (
                    <p className="rounded-[var(--radius-sm)] bg-warning-tint px-3 py-1.5 text-xs font-medium text-warning">
                      {!line.available || line.stock === 0
                        ? "Currently sold out. Remove this item before checkout."
                        : `You selected ${line.quantity}, but only ${line.adjustedQuantity ?? line.stock} left in stock.`}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <QuantityStepper
                      value={line.quantity}
                      min={1}
                      max={effectiveMax}
                      itemName={line.name}
                      disabled={!line.available || line.stock <= 0}
                      onChange={(nextQty) => {
                        setCartItemQuantity(line.productId, nextQty, line.stock);
                        setStatusNote(`Updated ${line.name} quantity to ${nextQty}.`);
                      }}
                    />

                    <button
                      type="button"
                      data-testid="remove-line"
                      aria-label={`Remove ${line.name} from cart`}
                      onClick={() => {
                        removeCartItem(line.productId);
                        setStatusNote(`Removed ${line.name} from cart.`);
                      }}
                      className="inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-danger-tint hover:text-danger"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside
          aria-labelledby="summary-heading"
          className="rounded-[var(--radius-md)] border border-border bg-surface-raised p-6 lg:col-span-4 lg:sticky lg:top-24"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="summary-heading"
              className="font-display text-xl font-normal text-ink"
            >
              Order summary
            </h2>
            {isLoading ? (
              <span className="text-xs text-ink-muted">Updating…</span>
            ) : null}
          </div>

          <dl className="mt-5 space-y-3 border-t border-border pt-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-muted">Subtotal</dt>
              <dd
                data-testid="cart-subtotal"
                className="font-medium tabular-nums text-ink"
              >
                {formatCents(validated.subtotalCents)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-muted">Standard shipping</dt>
              <dd className="font-medium text-ink">Free</dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-border pt-3 text-base">
              <dt className="font-semibold text-ink">Total</dt>
              <dd
                data-testid="cart-total"
                className="font-semibold tabular-nums text-ink"
              >
                {formatCents(validated.totalCents)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 space-y-3">
            {hasAvailableItems ? (
              <Link
                href="/checkout"
                data-testid="checkout-link"
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-sm)] bg-accent px-5 text-base font-medium text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.985]"
              >
                Proceed to checkout
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-[var(--radius-sm)] border border-border bg-surface px-5 text-base font-medium text-ink-muted"
              >
                No available items to check out
              </button>
            )}

            <Link
              href="/"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-sm)] border border-border-strong bg-surface-raised px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
            >
              Continue shopping
            </Link>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-ink-muted">
            Prices are confirmed by the server and locked into your order when
            you complete checkout.
          </p>
        </aside>
      </div>
    </div>
  );
}
