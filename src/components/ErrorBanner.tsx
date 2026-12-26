import type { ReactNode } from "react";

interface ErrorBannerProps {
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function ErrorBanner({ action, className = "", children }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={`border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger rounded-control ${className}`.trim()}
    >
      {action ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">{children}</span>
          <div className="shrink-0">{action}</div>
        </div>
      ) : (
        <div>{children}</div>
      )}
    </div>
  );
}

export function FieldError({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <p id={id} role="alert" className={`text-xs font-medium text-danger ${className}`.trim()}>
      {children}
    </p>
  );
}
