import { Suspense } from "react";
import type { Metadata } from "next";
import {
  OrderDetailSkeleton,
  OrderDetailView,
} from "@/components/OrderDetailView";

export const metadata: Metadata = {
  title: "Order confirmation",
};

async function OrderDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderDetailView orderId={id} />;
}

export default function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<OrderDetailSkeleton />}>
      <OrderDetailLoader params={params} />
    </Suspense>
  );
}
