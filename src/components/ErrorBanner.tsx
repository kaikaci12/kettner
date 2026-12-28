import type { ReactNode } from "react";

interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  children?: ReactNode;
}

export function ErrorBanner({
  title,
  message,
  onRetry,
  retryLabel = "Try again",
  children,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      data-testid="error-banner"
      className="animate-error-shake rounded-[var(--radius-md)] border border-danger-border bg-danger-tint p-4 text-ink sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          {title ? (
            <p className="text-sm font-semibold text-danger">{title}</p>
          ) : null}
          <p className="text-sm leading-relaxed text-ink">{message}</p>
          {children}
        </div>

        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-danger bg-surface-raised px-4 text-sm font-medium text-danger transition-colors hover:bg-danger hover:text-accent-ink active:scale-[0.985]"
          >
            {retryLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
