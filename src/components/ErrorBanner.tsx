import type { ReactNode } from "react";

interface ErrorBannerProps {
  message?: ReactNode;
  title?: string;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function ErrorBanner({ message, title, action, className = "", children }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={`border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger rounded-control ${className}`.trim()}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      {action ? (
        <div className={`flex flex-wrap items-center gap-2 ${title ? "mt-1" : ""}`.trim()}>
          <span className="min-w-0 flex-1">{children ?? message}</span>
          <div className="shrink-0">{action}</div>
        </div>
      ) : (
        <div className={title ? "mt-1 leading-relaxed" : undefined}>{children ?? message}</div>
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
