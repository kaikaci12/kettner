import { getStockLabel, getStockState } from "@/lib/client/format";

interface StockBadgeProps {
  stock: number;
  compact?: boolean;
}

export function StockBadge({ stock, compact = false }: StockBadgeProps) {
  const state = getStockState(stock);
  const label = getStockLabel(stock);

  if (state === "in" && compact) {
    return null;
  }

  const styles =
    state === "out"
      ? "border-danger-border bg-danger-tint text-danger"
      : state === "low"
        ? "border-warning-border bg-warning-tint text-warning"
        : "border-success-border bg-success-tint text-success";

  return (
    <span
      data-testid="stock-badge"
      data-stock-state={state}
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[13px] font-medium tabular-nums ${styles}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${
          state === "out"
            ? "bg-danger"
            : state === "low"
              ? "bg-warning"
              : "bg-success"
        }`}
      />
      {label}
    </span>
  );
}
