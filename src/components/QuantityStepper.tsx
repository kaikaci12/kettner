"use client";

interface QuantityStepperProps {
  value: number;
  min?: number;
  max: number;
  itemName: string;
  disabled?: boolean;
  onChange: (nextValue: number) => void;
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  itemName,
  disabled = false,
  onChange,
}: QuantityStepperProps) {
  const safeMax = Math.max(min, max);
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < safeMax;

  return (
    <div
      className="inline-flex items-center rounded-[var(--radius-sm)] border border-border-strong bg-surface-raised"
      role="group"
      aria-label={`Quantity for ${itemName}`}
    >
      <button
        type="button"
        data-testid="qty-decrease"
        aria-label={`Decrease quantity for ${itemName}`}
        disabled={!canDecrease}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="inline-flex h-11 w-11 items-center justify-center text-lg font-medium text-ink transition-colors hover:bg-surface active:scale-95 disabled:cursor-not-allowed disabled:text-ink-subtle/45 disabled:hover:bg-transparent"
      >
        <span aria-hidden="true">−</span>
      </button>

      <span
        key={value}
        data-testid="qty-value"
        aria-live="polite"
        className="animate-qty-bump inline-flex min-w-[2.5rem] items-center justify-center px-2 font-mono text-sm font-medium tabular-nums text-ink"
      >
        {value}
      </span>

      <button
        type="button"
        data-testid="qty-increase"
        aria-label={`Increase quantity for ${itemName}`}
        disabled={!canIncrease}
        onClick={() => onChange(Math.min(safeMax, value + 1))}
        className="inline-flex h-11 w-11 items-center justify-center text-lg font-medium text-ink transition-colors hover:bg-surface active:scale-95 disabled:cursor-not-allowed disabled:text-ink-subtle/45 disabled:hover:bg-transparent"
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
