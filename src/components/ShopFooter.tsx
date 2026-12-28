import Link from "next/link";

export function ShopFooter() {
  return (
    <footer className="mt-20 border-t border-border bg-surface/60">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-5 py-12 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
          <div className="max-w-md space-y-2">
            <p className="font-display text-lg font-medium tracking-[-0.02em] text-ink">
              Kettner
            </p>
            <p className="text-sm leading-relaxed text-ink-muted">
              Desk hardware and manual coffee equipment. Free standard shipping on
              every order; final prices and inventory are confirmed by the server
              at checkout.
            </p>
          </div>

          <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center text-ink-muted transition-colors hover:text-ink"
            >
              Catalog
            </Link>
            <Link
              href="/cart"
              className="inline-flex min-h-[44px] items-center text-ink-muted transition-colors hover:text-ink"
            >
              Cart
            </Link>
            <Link
              href="/checkout"
              className="inline-flex min-h-[44px] items-center text-ink-muted transition-colors hover:text-ink"
            >
              Checkout
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-t border-border pt-6 text-[13px] text-ink-muted sm:flex-row sm:items-center">
          <p>© 2026 Kettner. USD pricing; tax and shipping rules simplified for demo.</p>
          <p>Photographs via Unsplash.</p>
        </div>
      </div>
    </footer>
  );
}
