import type { ReactNode } from "react";
import { ShopFooter } from "@/components/ShopFooter";
import { ShopHeader } from "@/components/ShopHeader";

export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-ground text-ink">
      <ShopHeader />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <ShopFooter />
    </div>
  );
}
