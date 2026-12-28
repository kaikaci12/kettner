"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ErrorBanner } from "@/components/ErrorBanner";
import { cancelOrder, fetchOrder, payOrder } from "@/lib/client/api";
import { formatCents, formatOrderDate } from "@/lib/client/format";
import { ApiError, type Order, type OrderStatus } from "@/lib/client/types";

interface OrderDetailViewProps {
  orderId: string;
}

export function OrderDetailSkeleton() {
  return (
    <div
      aria-label="Loading order"
      className="mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8 sm:pt-12 lg:px-12"
    >
      <div className="space-y-6 rounded-[var(--radius-md)] border border-border bg-surface-raised p-6 sm:p-8">
        <div className="flex justify-between gap-4">
          <div className="h-9 w-56 animate-pulse rounded bg-surface" />
          <div className="h-7 w-24 animate-pulse rounded bg-surface" />
        </div>
        <div className="h-5 w-72 animate-pulse rounded bg-surface" />
        <div className="space-y-3 border-t border-border pt-6">
          <div className="h-12 w-full animate-pulse rounded bg-surface" />
          <div className="h-12 w-full animate-pulse rounded bg-surface" />
        </div>
      </div>
    </div>
  );
}

function getStatusStyles(status: OrderStatus): string {
  switch (status) {
    case "paid":
      return "border-success-border bg-success-tint text-success";
    case "cancelled":
      return "border-danger-border bg-danger-tint text-danger";
    case "pending":
    default:
      return "border-warning-border bg-warning-tint text-warning";
  }
}

function getOrderHeading(status: OrderStatus): string {
  switch (status) {
    case "paid":
      return "Order paid";
    case "cancelled":
      return "Order cancelled";
    case "pending":
    default:
      return "Order confirmed";
  }
}

export function OrderDetailView({ orderId }: OrderDetailViewProps) {
  const [order, setOrder] = useState<Order | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"pay" | "cancel" | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetchOrder(orderId)
      .then((data) => {
        if (!active) return;
        setOrder(data);
        setLoadError(null);
        setNotFound(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (
          err instanceof ApiError &&
          (err.status === 404 || err.status === 400 || err.status === 422)
        ) {
          setNotFound(true);
          setLoadError(null);
        } else if (err instanceof ApiError) {
          setLoadError(err.message);
        } else {
          setLoadError("Could not load this order.");
        }
      });

    return () => {
      active = false;
    };
  }, [orderId, reloadTick]);

  async function handlePay() {
    if (!order || busyAction) return;
    setBusyAction("pay");
    setActionError(null);
    try {
      const updated = await payOrder(order.id);
      setOrder(updated);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Could not complete mock payment.",
      );
      setReloadTick((t) => t + 1);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCancel() {
    if (!order || busyAction) return;
    setBusyAction("cancel");
    setActionError(null);
    try {
      const updated = await cancelOrder(order.id);
      setOrder(updated);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not cancel this order.",
      );
      setReloadTick((t) => t + 1);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCopyId() {
    if (!order || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(order.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  if (notFound) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-5 pt-12 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-lg rounded-[var(--radius-md)] border border-border bg-surface-raised p-8 text-center">
          <h1 className="font-display text-2xl font-normal text-ink">
            Order not found
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            No order matches reference{" "}
            <span className="break-all font-mono text-ink">{orderId}</span>.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] bg-accent px-5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover"
          >
            Return to catalog
          </Link>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8 lg:px-12">
        <ErrorBanner
          title="Unable to load order"
          message={loadError}
          onRetry={() => {
            setLoadError(null);
            setReloadTick((t) => t + 1);
          }}
        />
      </div>
    );
  }

  if (!order) {
    return <OrderDetailSkeleton />;
  }

  const isPending = order.status === "pending";

  return (
    <div className="animate-page-fade mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8 sm:pt-12 lg:px-12">
      <div className="space-y-6">
        {actionError ? (
          <ErrorBanner title="Action could not be completed" message={actionError} />
        ) : null}

        <section
          aria-labelledby="order-heading"
          className="rounded-[var(--radius-md)] border border-border bg-surface-raised p-6 sm:p-8"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-start">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h1
                  id="order-heading"
                  className="font-display text-3xl font-normal tracking-[-0.02em] text-ink"
                >
                  {getOrderHeading(order.status)}
                </h1>
                <span
                  data-testid="order-status"
                  className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2.5 py-0.5 font-mono text-xs font-medium uppercase tracking-wide ${getStatusStyles(order.status)}`}
                >
                  {order.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                <span>Order ID:</span>
                <code
                  data-testid="order-id"
                  className="break-all rounded bg-surface px-2 py-0.5 font-mono text-xs text-ink"
                >
                  {order.id}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex min-h-[36px] items-center rounded-[var(--radius-sm)] border border-border px-2.5 text-xs font-medium text-ink-muted transition-colors hover:border-ink hover:text-ink"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <p className="text-sm tabular-nums text-ink-muted">
              Placed {formatOrderDate(order.createdAt)}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 border-b border-border py-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-ink-muted">Customer</p>
              <p className="mt-1 font-medium text-ink">{order.customerName}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Email</p>
              <p className="mt-1 break-all font-medium text-ink">
                {order.customerEmail}
              </p>
            </div>
          </div>

          <div className="py-6">
            <h2 className="text-sm font-semibold text-ink">Items</h2>
            <ul className="mt-3 divide-y divide-border border-t border-border">
              {order.items.map((item) => (
                <li
                  key={`${item.productId}-${item.name}`}
                  className="flex flex-wrap items-baseline justify-between gap-4 py-3.5 text-sm"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-ink">{item.name}</p>
                    <p className="tabular-nums text-ink-muted">
                      {formatCents(item.unitPriceCents)} × {item.quantity}
                    </p>
                  </div>
                  <p className="font-medium tabular-nums text-ink">
                    {formatCents(item.lineTotalCents)}
                  </p>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink-muted">Subtotal</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {formatCents(order.subtotalCents)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink-muted">Standard shipping</dt>
                <dd className="font-medium text-ink">Free</dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-border pt-3 text-base">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-semibold tabular-nums text-ink">
                  {formatCents(order.totalCents)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="border-t border-border pt-6">
            {isPending ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-lg text-sm text-ink-muted">
                  Stock is reserved for this order. Complete mock payment or
                  cancel to return items to inventory.
                </p>
                <div className="flex shrink-0 flex-wrap gap-3">
                  <button
                    type="button"
                    data-testid="order-cancel"
                    disabled={busyAction !== null}
                    onClick={() => void handleCancel()}
                    className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[var(--radius-sm)] border border-danger-border bg-surface-raised px-4 text-sm font-medium text-danger transition-colors hover:bg-danger-tint active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "cancel" ? "Cancelling…" : "Cancel order"}
                  </button>
                  <button
                    type="button"
                    data-testid="order-pay"
                    disabled={busyAction !== null}
                    onClick={() => void handlePay()}
                    className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[var(--radius-sm)] bg-accent px-5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "pay" ? "Recording payment…" : "Pay now (mock)"}
                  </button>
                </div>
              </div>
            ) : order.status === "paid" ? (
              <p
                role="status"
                className="rounded-[var(--radius-sm)] border border-success-border bg-success-tint px-4 py-3 text-sm text-success"
              >
                Mock payment recorded. This order is finalized and can no longer
                be cancelled.
              </p>
            ) : (
              <p
                role="status"
                className="rounded-[var(--radius-sm)] border border-danger-border bg-danger-tint px-4 py-3 text-sm text-danger"
              >
                This order has been cancelled and its reserved stock has been
                returned to inventory.
              </p>
            )}
          </div>
        </section>

        <div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <span aria-hidden="true">←</span>
            <span>Continue shopping</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
