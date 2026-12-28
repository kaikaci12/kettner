"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErrorBanner } from "@/components/ErrorBanner";
import { createOrder, validateCart } from "@/lib/client/api";
import { applyCartAdjustments, clearCart, useCart } from "@/lib/client/cart";
import { createIdempotencyKey, formatCents } from "@/lib/client/format";
import {
  ApiError,
  isInsufficientStockDetails,
  type InsufficientStockDetail,
  type ValidatedCart,
} from "@/lib/client/types";

interface FieldErrors {
  customerName?: string;
  customerEmail?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateCheckoutFields(name: string, email: string): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  if (!trimmedName) {
    errors.customerName = "Enter your full name.";
  } else if (trimmedName.length > 120) {
    errors.customerName = "Name must be 120 characters or fewer.";
  }

  if (!trimmedEmail) {
    errors.customerEmail = "Enter your email address.";
  } else if (trimmedEmail.length > 254 || !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.customerEmail = "Enter a valid email address with an @ and domain.";
  }

  return errors;
}

export function CheckoutView() {
  const router = useRouter();
  const cartItems = useCart();
  const cartKey = useMemo(() => JSON.stringify(cartItems), [cartItems]);

  const [validated, setValidated] = useState<ValidatedCart | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryTick, setSummaryTick] = useState(0);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [stockConflicts, setStockConflicts] = useState<
    InsufficientStockDetail[]
  >([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  // Reuse the same Idempotency-Key across retries for an unchanged cart attempt;
  // lazily generated on submit (never during prerender) and rotated when cart changes.
  const idempotencyRef = useRef<{ cartKey: string; key: string } | null>(null);

  useEffect(() => {
    if (idempotencyRef.current && idempotencyRef.current.cartKey !== cartKey) {
      idempotencyRef.current = null;
    }
  }, [cartKey]);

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
        setSummaryError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setSummaryError(
          err instanceof ApiError
            ? err.message
            : "Could not load order totals from the server.",
        );
      });

    return () => {
      active = false;
    };
  }, [cartKey, summaryTick]);

  if (orderPlaced) {
    return (
      <div className="rounded-[var(--radius-md)] border border-border bg-surface-raised p-10 text-center">
        <p className="font-display text-2xl text-ink">Opening your order…</p>
        <p className="mt-2 text-sm text-ink-muted">
          Your order has been recorded. Redirecting to the confirmation page.
        </p>
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="rounded-[var(--radius-md)] border border-border bg-surface-raised px-6 py-14 text-center">
        <h2 className="font-display text-2xl font-normal text-ink">
          Your cart is empty
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
          Add at least one item before checking out.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-sm)] bg-accent px-6 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover"
        >
          Browse catalog
        </Link>
      </div>
    );
  }

  function handleAdjustStock() {
    if (stockConflicts.length === 0) return;
    applyCartAdjustments(
      stockConflicts.map((conflict) => ({
        productId: conflict.productId,
        available: conflict.available,
      })),
    );
    setStockConflicts([]);
    setSubmitError(null);
    idempotencyRef.current = null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const errors = validateCheckoutFields(customerName, customerEmail);
    setFieldErrors(errors);

    if (errors.customerName || errors.customerEmail) {
      setSubmitError("Check the highlighted fields below and try again.");
      if (errors.customerName) {
        nameInputRef.current?.focus();
      } else if (errors.customerEmail) {
        emailInputRef.current?.focus();
      }
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setStockConflicts([]);

    if (!idempotencyRef.current || idempotencyRef.current.cartKey !== cartKey) {
      idempotencyRef.current = {
        cartKey,
        key: createIdempotencyKey(),
      };
    }

    try {
      const { order } = await createOrder({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        items: cartItems,
        idempotencyKey: idempotencyRef.current.key,
      });

      setOrderPlaced(true);
      clearCart();
      router.push(`/orders/${order.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === "INSUFFICIENT_STOCK") {
          const details = isInsufficientStockDetails(err.details)
            ? err.details
            : [];
          setStockConflicts(details);
          setSubmitError(
            "Some items in your cart no longer have enough stock to complete this order.",
          );
          setSummaryTick((t) => t + 1);
        } else {
          setSubmitError(err.message);
        }
      } else {
        setSubmitError("Something went wrong while placing your order. Please try again.");
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  const lineNameById = new Map(
    (validated?.lines ?? []).map((line) => [line.productId, line.name]),
  );

  return (
    <div className="space-y-6">
      {summaryError ? (
        <ErrorBanner
          title="Unable to verify order totals"
          message={summaryError}
          onRetry={() => {
            setSummaryError(null);
            setSummaryTick((t) => t + 1);
          }}
        />
      ) : null}

      {submitError ? (
        <ErrorBanner
          title={
            stockConflicts.length > 0
              ? "Insufficient stock"
              : "Could not place order"
          }
          message={submitError}
        >
          {stockConflicts.length > 0 ? (
            <div className="mt-3 space-y-3">
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
                {stockConflicts.map((conflict) => {
                  const name =
                    lineNameById.get(conflict.productId) ??
                    `Item ${conflict.productId.slice(0, 8)}`;
                  return (
                    <li key={conflict.productId} className="tabular-nums">
                      <span className="font-medium">{name}</span>:{" "}
                      {conflict.available === 0
                        ? `requested ${conflict.requested}, now sold out`
                        : `requested ${conflict.requested}, only ${conflict.available} left`}
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  data-testid="adjust-stock"
                  onClick={handleAdjustStock}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.985]"
                >
                  Adjust cart to available stock
                </button>
                <Link
                  href="/cart"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-border-strong bg-surface-raised px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
                >
                  Edit cart
                </Link>
              </div>
            </div>
          ) : null}
        </ErrorBanner>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <form
          noValidate
          onSubmit={handleSubmit}
          aria-labelledby="customer-details-heading"
          className="space-y-6 rounded-[var(--radius-md)] border border-border bg-surface-raised p-6 sm:p-8 lg:col-span-7"
        >
          <div className="space-y-1">
            <h2
              id="customer-details-heading"
              className="font-display text-2xl font-normal text-ink"
            >
              Contact details
            </h2>
            <p className="text-sm text-ink-muted">
              No payment card is collected here. Your order will be created in{" "}
              <span className="font-mono text-xs text-ink">pending</span> status
              and can be paid or cancelled on the confirmation page.
            </p>
          </div>

          <div className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="checkout-name"
                className="block text-sm font-medium text-ink"
              >
                Full name
              </label>
              <input
                ref={nameInputRef}
                id="checkout-name"
                name="customerName"
                type="text"
                autoComplete="name"
                required
                data-testid="checkout-name"
                value={customerName}
                onChange={(event) => {
                  setCustomerName(event.target.value);
                  if (fieldErrors.customerName) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      customerName: undefined,
                    }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.customerName)}
                aria-describedby={
                  fieldErrors.customerName ? "checkout-name-error" : undefined
                }
                placeholder="Hannah Lindqvist"
                className={`block min-h-[48px] w-full rounded-[var(--radius-sm)] border bg-ground px-3.5 text-base text-ink placeholder:text-ink-subtle/70 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 ${
                  fieldErrors.customerName
                    ? "border-danger bg-danger-tint/40"
                    : "border-border-strong"
                }`}
              />
              {fieldErrors.customerName ? (
                <p
                  id="checkout-name-error"
                  role="alert"
                  className="text-sm font-medium text-danger"
                >
                  {fieldErrors.customerName}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="checkout-email"
                className="block text-sm font-medium text-ink"
              >
                Email address
              </label>
              <input
                ref={emailInputRef}
                id="checkout-email"
                name="customerEmail"
                type="email"
                autoComplete="email"
                required
                data-testid="checkout-email"
                value={customerEmail}
                onChange={(event) => {
                  setCustomerEmail(event.target.value);
                  if (fieldErrors.customerEmail) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      customerEmail: undefined,
                    }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.customerEmail)}
                aria-describedby={
                  fieldErrors.customerEmail ? "checkout-email-error" : undefined
                }
                placeholder="hannah@example.com"
                className={`block min-h-[48px] w-full rounded-[var(--radius-sm)] border bg-ground px-3.5 text-base text-ink placeholder:text-ink-subtle/70 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 ${
                  fieldErrors.customerEmail
                    ? "border-danger bg-danger-tint/40"
                    : "border-border-strong"
                }`}
              />
              {fieldErrors.customerEmail ? (
                <p
                  id="checkout-email-error"
                  role="alert"
                  className="text-sm font-medium text-danger"
                >
                  {fieldErrors.customerEmail}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/cart"
              className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-sm)] border border-border-strong px-5 text-sm font-medium text-ink transition-colors hover:border-ink"
            >
              Back to cart
            </Link>

            <button
              type="submit"
              data-testid="place-order"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-accent px-7 text-base font-medium text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.985] disabled:cursor-wait disabled:opacity-70"
            >
              {isSubmitting ? "Placing order…" : "Place order"}
            </button>
          </div>
        </form>

        <aside
          aria-labelledby="checkout-summary-heading"
          className="rounded-[var(--radius-md)] border border-border bg-surface-raised p-6 lg:col-span-5 lg:sticky lg:top-24"
        >
          <h2
            id="checkout-summary-heading"
            className="font-display text-xl font-normal text-ink"
          >
            Order summary
          </h2>

          {validated === null ? (
            <div className="mt-5 space-y-3">
              <div className="h-5 w-full animate-pulse rounded bg-surface" />
              <div className="h-5 w-4/5 animate-pulse rounded bg-surface" />
              <div className="h-5 w-2/3 animate-pulse rounded bg-surface" />
            </div>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-border border-t border-border">
                {validated.lines.map((line) => (
                  <li
                    key={line.productId}
                    className="flex items-start justify-between gap-4 py-3 text-sm"
                  >
                    <div className="space-y-0.5">
                      <p className="font-medium text-ink">{line.name}</p>
                      <p className="tabular-nums text-ink-muted">
                        Qty {line.quantity} × {formatCents(line.unitPriceCents)}
                      </p>
                    </div>
                    <p className="shrink-0 font-medium tabular-nums text-ink">
                      {formatCents(line.lineTotalCents)}
                    </p>
                  </li>
                ))}
              </ul>

              <dl className="mt-3 space-y-2.5 border-t border-border pt-4 text-sm">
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
            </>
          )}

          <p className="mt-4 text-xs leading-relaxed text-ink-muted">
            Final line totals and inventory reservation are computed atomically
            on the server when you submit.
          </p>
        </aside>
      </div>
    </div>
  );
}
