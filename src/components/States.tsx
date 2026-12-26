import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { apiErrorMessage, isApiErrorStatus } from "../lib/api";
import { permissionMessage } from "../lib/permissions";
import { Button } from "./Button";
import { buttonClass } from "./buttonStyles";
import { GlassCard } from "./GlassCard";
import { AlertIcon } from "./Icons";

export function LoadingSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="rounded-card border border-border bg-surface p-5">
      <span className="sr-only">{label}</span>
      <div className="flex flex-col gap-3">
        <div className="h-5 w-40 animate-pulse rounded-xs bg-surface-2" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded-xs bg-surface-2" />
        <div className="h-4 w-full max-w-lg animate-pulse rounded-xs bg-surface-2" />
        <div className="h-4 w-full max-w-md animate-pulse rounded-xs bg-surface-2" />
        <div className="h-32 w-full animate-pulse rounded-control bg-surface-2" />
      </div>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = "Couldn't load this data",
  message,
  onRetry,
  retryLabel = "Retry",
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-card border border-danger/30 bg-danger-soft px-4 py-4 text-sm text-ink"
    >
      <p className="font-semibold text-danger">{title}</p>
      <p className="mt-1 leading-relaxed">{message}</p>
      {onRetry ? (
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Render a clean forbidden state for API 403s, otherwise the retryable error state. */
export function QueryErrorState({
  error,
  onRetry,
  title,
  permission,
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  permission?: string;
}) {
  if (isApiErrorStatus(error, 403)) {
    return <ForbiddenState permission={permission ?? "access to this resource"} />;
  }
  return <ErrorState title={title} message={apiErrorMessage(error)} onRetry={onRetry} />;
}

/** Plain-English descriptions for the permission token(s) behind a forbidden view. */
function forbiddenNeeds(permission: string): string[] {
  const tokens = permission
    .split(/\s+(?:or|and)\s+|[,/]/i)
    .map((token) => token.trim())
    .filter(Boolean);
  const messages = tokens
    .map((token) => permissionMessage(token))
    .filter((message): message is string => Boolean(message));
  return [...new Set(messages)];
}

export function ForbiddenState({ permission, homePath }: { permission: string; homePath?: string | null }) {
  const needs = forbiddenNeeds(permission);
  return (
    <GlassCard as="div" padding="lg" className="mx-auto max-w-lg text-center">
      <div
        aria-hidden="true"
        className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-control border border-danger/30 bg-danger-soft text-danger"
      >
        <AlertIcon className="h-5 w-5" />
      </div>
      <h2 className="text-lg font-semibold text-ink">Not authorised</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Your account doesn&apos;t have access to this section. Ask an administrator if you need it.
      </p>
      {needs.length > 0 ? (
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Needs: {needs.join(" or ")}
        </p>
      ) : null}
      {homePath ? (
        <div className="mt-4">
          <Link to={homePath} className={buttonClass("secondary", "md")}>
            Go to your home section
          </Link>
        </div>
      ) : null}
    </GlassCard>
  );
}

interface EmptyStateProps {
  title: string;
  message?: string;
  action?: ReactNode;
}

/** Inline "Couldn't load … Retry" line for a secondary query inside a form/drawer. */
export function InlineLoadError({
  message,
  onRetry,
  tone = "danger",
  className = "",
  buttonLabel,
}: {
  message: ReactNode;
  onRetry: () => void;
  tone?: "danger" | "muted";
  className?: string;
  /** When set, renders a secondary Button with this label instead of the inline Retry link. */
  buttonLabel?: string;
}) {
  if (buttonLabel) {
    return (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {buttonLabel}
      </Button>
    );
  }
  return (
    <p className={`text-xs ${tone === "muted" ? "text-muted" : "text-danger"} ${className}`.trim()}>
      {message}{" "}
      <button type="button" onClick={onRetry} className="cursor-pointer underline">
        Retry
      </button>
    </p>
  );
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-2 py-6 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      {message ? <p className="max-w-md text-sm leading-relaxed text-muted">{message}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
