"use client";

import { useEffect, useState } from "react";
import { ErrorBanner } from "@/components/ErrorBanner";
import { ProductCard } from "@/components/ProductCard";
import { fetchProducts } from "@/lib/client/api";
import { ApiError, type Product } from "@/lib/client/types";

type AvailabilityFilter = "all" | "in-stock";

export function CatalogSkeleton() {
  return (
    <div
      aria-label="Loading products"
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface-raised"
        >
          <div className="aspect-[4/3] w-full animate-pulse bg-surface" />
          <div className="space-y-3 p-5">
            <div className="flex justify-between gap-4">
              <div className="h-5 w-2/3 animate-pulse rounded bg-surface" />
              <div className="h-5 w-16 animate-pulse rounded bg-surface" />
            </div>
            <div className="h-4 w-full animate-pulse rounded bg-surface" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-surface" />
            <div className="flex items-center justify-between border-t border-border pt-4">
              <div className="h-6 w-24 animate-pulse rounded bg-surface" />
              <div className="h-11 w-28 animate-pulse rounded bg-surface" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CatalogView() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AvailabilityFilter>("all");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetchProducts()
      .then((list) => {
        if (!active) return;
        setProducts(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load the product catalog.",
        );
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  if (error) {
    return (
      <ErrorBanner
        title="Unable to load catalog"
        message={error}
        onRetry={() => {
          setError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  if (products === null) {
    return <CatalogSkeleton />;
  }

  const visibleProducts =
    filter === "in-stock" ? products.filter((p) => p.stock > 0) : products;
  const inStockCount = products.filter((p) => p.stock > 0).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
        <p className="text-sm tabular-nums text-ink-muted">
          Showing <span className="font-medium text-ink">{visibleProducts.length}</span>{" "}
          of {products.length} {products.length === 1 ? "item" : "items"} ·{" "}
          {inStockCount} in stock
        </p>

        <div
          role="group"
          aria-label="Filter catalog by availability"
          className="grid w-full grid-cols-2 items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface p-1 sm:inline-flex sm:w-auto"
        >
          <button
            type="button"
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
            className={`min-h-[38px] rounded-[3px] px-3.5 text-sm font-medium transition-colors ${
              filter === "all"
                ? "bg-surface-raised text-ink shadow-[var(--shadow-xs)]"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            All items
          </button>
          <button
            type="button"
            aria-pressed={filter === "in-stock"}
            onClick={() => setFilter("in-stock")}
            className={`min-h-[38px] rounded-[3px] px-3.5 text-sm font-medium transition-colors ${
              filter === "in-stock"
                ? "bg-surface-raised text-ink shadow-[var(--shadow-xs)]"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            In stock only
          </button>
        </div>
      </div>

      {visibleProducts.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface-raised p-10 text-center">
          <p className="font-display text-xl text-ink">No matching items</p>
          <p className="mt-2 text-sm text-ink-muted">
            {filter === "in-stock"
              ? "Every item in this batch is currently sold out."
              : "The catalog is currently empty."}
          </p>
          {filter === "in-stock" ? (
            <button
              type="button"
              onClick={() => setFilter("all")}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] border border-border-strong bg-surface-raised px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
            >
              Show all items
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleProducts.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              eager={index < 3}
            />
          ))}
        </div>
      )}
    </div>
  );
}
