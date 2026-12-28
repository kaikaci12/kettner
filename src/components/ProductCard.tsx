"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { StockBadge } from "@/components/StockBadge";
import { addToCart, useCart } from "@/lib/client/cart";
import { formatCents, IMAGE_BLUR_DATA_URL } from "@/lib/client/format";
import type { Product } from "@/lib/client/types";

interface ProductCardProps {
  product: Product;
  eager?: boolean;
}

export function ProductCard({ product, eager = false }: ProductCardProps) {
  const cartItems = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const inCartQty =
    cartItems.find((item) => item.productId === product.id)?.quantity ?? 0;
  const isSoldOut = product.stock <= 0;
  const atStockLimit = !isSoldOut && inCartQty >= product.stock;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function handleQuickAdd() {
    if (isSoldOut || atStockLimit) return;
    const result = addToCart(product.id, 1, product.stock);
    if (result.added > 0) {
      setJustAdded(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setJustAdded(false), 1400);
    }
  }

  return (
    <article
      data-testid="product-card"
      data-product-slug={product.slug}
      data-product-id={product.id}
      className="product-card-surface flex flex-col overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface-raised"
    >
      <Link
        href={`/products/${product.slug}`}
        className="group relative block aspect-[4/3] w-full overflow-hidden bg-surface focus-visible:outline-offset-[-2px]"
      >
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          placeholder="blur"
          blurDataURL={IMAGE_BLUR_DATA_URL}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          className={`product-card-image object-cover ${
            isSoldOut ? "opacity-75 grayscale-[25%]" : ""
          }`}
        />
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-semibold leading-snug tracking-[-0.01em] text-ink">
              <Link
                href={`/products/${product.slug}`}
                className="link-underline hover:text-accent"
              >
                {product.name}
              </Link>
            </h2>
            <p className="shrink-0 text-base font-medium tabular-nums text-ink">
              {formatCents(product.priceCents)}
            </p>
          </div>

          <p className="line-clamp-2 text-sm leading-relaxed text-ink-muted">
            {product.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <StockBadge stock={product.stock} />

          <button
            type="button"
            data-testid="add-to-cart"
            disabled={isSoldOut || atStockLimit}
            onClick={handleQuickAdd}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-4 text-sm font-medium transition-colors active:scale-[0.985] disabled:cursor-not-allowed ${
              isSoldOut
                ? "border border-border bg-surface text-ink-muted"
                : atStockLimit
                  ? "border border-border-strong bg-surface text-ink-muted"
                  : justAdded
                    ? "bg-success text-accent-ink"
                    : "bg-accent text-accent-ink hover:bg-accent-hover"
            }`}
          >
            {isSoldOut ? (
              "Sold out"
            ) : atStockLimit ? (
              `Max in cart (${inCartQty})`
            ) : justAdded ? (
              <>
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 16 16"
                  fill="none"
                >
                  <path
                    d="M3.25 8.5L6.5 11.75L12.75 4.75"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Added</span>
              </>
            ) : (
              "Add to cart"
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
