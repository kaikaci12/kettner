import type { Metadata } from "next";
import { CheckoutView } from "@/components/CheckoutView";

export const metadata: Metadata = {
  title: "Checkout",
};

export default function CheckoutPage() {
  return (
    <div className="animate-page-fade mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8 sm:pt-12 lg:px-12">
      <header className="mb-8 border-b border-border pb-6">
        <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink sm:text-4xl">
          Checkout
        </h1>
      </header>
      <CheckoutView />
    </div>
  );
}
