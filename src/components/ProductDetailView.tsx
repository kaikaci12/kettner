"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ErrorBanner } from "@/components/ErrorBanner";
import { QuantityStepper } from "@/components/QuantityStepper";
import { StockBadge } from "@/components/StockBadge";
import { fetchProductBySlug } from "@/lib/client/api";
import { addToCart, MAX_ITEM_QUANTITY, useCart } from "@/lib/client/cart";
import { formatCents, IMAGE_BLUR_DATA_URL } from "@/lib/client/format";
import { ApiError, type Product } from "@/lib/client/types";

interface ProductDetailViewProps {
  slug: string;
}

export function ProductDetailSkeleton() {
  return (
    <div
      aria-label="Loading product details"
      className="mx-auto w-full max-w-[1280px] px-5 pt-8 sm:px-8 sm:pt-12 lg:px-12"
    >
      <div className="mb-8 h-6 w-32 animate-pulse rounded bg-surface" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-14">
        <div className="aspect-[4/3] w-full animate-pulse rounded-[var(--radius-md)] bg-surface lg:col-span-7" />
        <div className="space-y-5 lg:col-span-5">
          <div className="h-10 w-4/5 animate-pulse rounded bg-surface" />
          <div className="h-7 w-1/3 animate-pulse rounded bg-surface" />
          <div className="space-y-2 pt-2">
            <div className="h-4 w-full animate-pulse rounded bg-surface" />
            <div className="h-4 w-full animate-pulse rounded bg-surface" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-surface" />
          </div>
          <div className="flex gap-3 pt-4">
            <div className="h-12 w-32 animate-pulse rounded bg-surface" />
            <div className="h-12 flex-1 animate-pulse rounded bg-surface" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProductDetailView({ slug }: ProductDetailViewProps) {
  const cartItems = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetchProductBySlug(slug)
      .then((data) => {
        if (!active) return;
        setProduct(data);
        setQuantity(1);
        setError(null);
        setNotFound(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setError(null);
        } else if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("Could not load this product.");
        }
      });
    return () => {
      active = false;
    };
  }, [slug, reloadTick]);

  if (notFound) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-5 pt-12 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-lg rounded-[var(--radius-md)] border border-border bg-surface-raised p-8 text-center">
          <h1 className="font-display text-2xl font-normal text-ink">
            Product not found
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            We could not find an item at <span className="font-mono text-ink">/products/{slug}</span>.
            It may have been removed or the link may be mistyped.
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

  if (error) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8 lg:px-12">
        <ErrorBanner
          title="Unable to load product"
          message={error}
          onRetry={() => {
            setError(null);
            setReloadTick((t) => t + 1);
          }}
        />
      </div>
    );
  }

  if (!product) {
    return <ProductDetailSkeleton />;
  }

  const inCartQty =
    cartItems.find((item) => item.productId === product.id)?.quantity ?? 0;
  const maxSelectable = Math.min(MAX_ITEM_QUANTITY, Math.max(0, product.stock));
  const remainingAddable = Math.max(0, product.stock - inCartQty);
  const isSoldOut = product.stock <= 0;
  const isAtCartLimit = !isSoldOut && remainingAddable <= 0;
  const clampedQuantity = isSoldOut
    ? 0
    : Math.max(1, Math.min(quantity, maxSelectable));

  function handleAddToCart() {
    if (!product || isSoldOut || isAtCartLimit) return;
    const result = addToCart(product.id, clampedQuantity, product.stock);
    if (result.added > 0) {
      setFeedback(
        result.clamped
          ? `Added ${result.added} to cart (capped at ${product.stock} available).`
          : `Added ${result.added} ${result.added === 1 ? "unit" : "units"} to your cart.`,
      );
    } else {
      setFeedback(`All ${product.stock} available units are already in your cart.`);
    }
  }

  return (
    <div className="animate-page-fade mx-auto w-full max-w-[1280px] px-5 pt-8 sm:px-8 sm:pt-12 lg:px-12">
      <nav aria-label="Breadcrumb" className="mb-6 sm:mb-8">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <span aria-hidden="true">←</span>
          <span>Back to catalog</span>
        </Link>
      </nav>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-14">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface lg:col-span-7">
          <Image
            src={product.imageUrl}
            alt={product.name}
            fill
            preload
            fetchPriority="high"
            sizes="(max-width: 1024px) 100vw, 58vw"
            placeholder="blur"
            blurDataURL={IMAGE_BLUR_DATA_URL}
            className={`object-cover ${
              isSoldOut ? "opacity-75 grayscale-[25%]" : ""
            }`}
          />
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-3">
            <h1 className="font-display text-3xl font-normal leading-[1.15] tracking-[-0.02em] text-ink sm:text-[2.25rem]">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              <p className="text-2xl font-medium tabular-nums text-ink">
                {formatCents(product.priceCents)}
              </p>
              <StockBadge stock={product.stock} />
            </div>
          </div>

          <p className="text-base leading-relaxed text-ink-muted">
            {product.description}
          </p>

          <div className="space-y-4 border-t border-border pt-6">
            {!isSoldOut ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <QuantityStepper
                  value={clampedQuantity}
                  min={1}
                  max={maxSelectable}
                  itemName={product.name}
                  disabled={isAtCartLimit}
                  onChange={(next) => {
                    setQuantity(next);
                    setFeedback(null);
                  }}
                />

                <button
                  type="button"
                  data-testid="add-to-cart"
                  disabled={isAtCartLimit}
                  onClick={handleAddToCart}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-[var(--radius-sm)] bg-accent px-6 text-base font-medium text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.985] disabled:cursor-not-allowed disabled:bg-surface disabled:text-ink-muted disabled:border disabled:border-border-strong"
                >
                  {isAtCartLimit
                    ? `All ${product.stock} in cart`
                    : `Add to cart — ${formatCents(product.priceCents * clampedQuantity)}`}
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="add-to-cart"
                disabled
                className="inline-flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-[var(--radius-sm)] border border-border bg-surface px-6 text-base font-medium text-ink-muted"
              >
                Sold out
              </button>
            )}

            {inCartQty > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-surface px-3.5 py-2.5 text-sm">
                <span className="tabular-nums text-ink-muted">
                  Currently <strong className="font-medium text-ink">{inCartQty}</strong>{" "}
                  in your cart
                </span>
                <Link
                  href="/cart"
                  className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
                >
                  View cart
                </Link>
              </div>
            ) : null}

            <div aria-live="polite" role="status">
              {feedback ? (
                <p className="rounded-[var(--radius-sm)] border border-success-border bg-success-tint px-3.5 py-2.5 text-sm font-medium text-success">
                  {feedback}
                </p>
              ) : null}
            </div>
          </div>

          <dl className="divide-y divide-border border-t border-border text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-ink-muted">Availability</dt>
              <dd className="font-medium tabular-nums text-ink">
                {product.stock > 0
                  ? `${product.stock} ready to ship`
                  : "Out of stock"}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-ink-muted">Shipping</dt>
              <dd className="font-medium text-ink">Free standard shipping</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-ink-muted">Pricing</dt>
              <dd className="font-medium text-ink">Confirmed in USD at checkout</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
