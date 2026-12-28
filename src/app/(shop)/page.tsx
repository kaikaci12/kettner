import { CatalogView } from "@/components/CatalogView";

export default function CatalogPage() {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8 sm:pt-14 lg:px-12">
      <section
        aria-labelledby="catalog-heading"
        className="animate-hero-enter mb-10 border-b border-border pb-8 sm:mb-12 sm:pb-10"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <h1
              id="catalog-heading"
              className="font-display text-3xl font-normal leading-[1.1] tracking-[-0.025em] text-balance text-ink sm:text-4xl lg:text-[2.625rem]"
            >
              Desk hardware and pour-over gear
            </h1>
          </div>
          <div className="lg:col-span-4">
            <p className="max-w-md text-base leading-relaxed text-ink-muted lg:ml-auto">
              Small-batch tools in anodized aluminum, stoneware, and borosilicate
              glass. Free standard shipping on every order, priced in USD.
            </p>
          </div>
        </div>
      </section>

      <section aria-label="Product catalog">
        <CatalogView />
      </section>
    </div>
  );
}
