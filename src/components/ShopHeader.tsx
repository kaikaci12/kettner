"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCartCount } from "@/lib/client/cart";

function HeaderNav() {
  const pathname = usePathname();
  const cartCount = useCartCount();

  const isCatalog = pathname === "/" || pathname.startsWith("/products");
  const isCart = pathname === "/cart";

  return (
    <>
      <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-5">
        <Link
          href="/"
          aria-current={isCatalog ? "page" : undefined}
          className={`inline-flex min-h-[44px] items-center px-2.5 text-[15px] font-medium transition-colors ${
            isCatalog
              ? "text-ink underline decoration-2 underline-offset-8"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          Catalog
        </Link>

        <Link
          href="/cart"
          aria-current={isCart ? "page" : undefined}
          className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-sm)] border px-3.5 text-[15px] font-medium transition-colors active:scale-[0.985] ${
            isCart
              ? "border-ink bg-ink text-ground"
              : "border-border-strong bg-surface-raised text-ink hover:border-ink"
          }`}
        >
          <span>Cart</span>{" "}
          <span
            key={cartCount}
            data-testid="cart-count"
            className={`animate-badge-pop inline-flex min-w-[22px] items-center justify-center rounded-[var(--radius-sm)] px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums ${
              isCart
                ? "bg-ground/15 text-ground"
                : cartCount > 0
                  ? "bg-accent text-accent-ink"
                  : "bg-surface text-ink-muted"
            }`}
          >
            {cartCount}
          </span>{" "}
          <span className="sr-only">
            {cartCount === 1 ? "item" : "items"}
          </span>
        </Link>
      </nav>

      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {cartCount === 0
          ? "Cart is empty"
          : `Cart has ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
      </span>
    </>
  );
}

function HeaderNavFallback() {
  return (
    <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-5">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center px-2.5 text-[15px] font-medium text-ink-muted"
      >
        Catalog
      </Link>
      <Link
        href="/cart"
        className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface-raised px-3.5 text-[15px] font-medium text-ink"
      >
        <span>Cart</span>{" "}
        <span
          data-testid="cart-count"
          className="inline-flex min-w-[22px] items-center justify-center rounded-[var(--radius-sm)] bg-surface px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums text-ink-muted"
        >
          0
        </span>{" "}
        <span className="sr-only">items</span>
      </Link>
    </nav>
  );
}

export function ShopHeader() {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-border bg-ground">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="mx-auto flex h-full w-full max-w-[1280px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center font-display text-xl font-medium tracking-[-0.02em] text-ink transition-colors hover:text-accent"
        >
          Kettner
        </Link>

        <Suspense fallback={<HeaderNavFallback />}>
          <HeaderNav />
        </Suspense>
      </div>
    </header>
  );
}
