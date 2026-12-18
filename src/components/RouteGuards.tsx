import { useEffect, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { firstAllowedPath } from "../lib/permissions";
import { ErrorState, ForbiddenState, LoadingSkeleton } from "./States";

export function RequireAuth() {
  const { session, isLoading, isError, errorMessage, retry, refresh } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!isLoading) void refresh().catch(() => {});
  }, [location.pathname, isLoading, refresh]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <LoadingSkeleton label="Checking your session…" />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <ErrorState
          title="Couldn't verify your session"
          message={errorMessage ?? "The server could not be reached."}
          onRetry={retry}
        />
      </div>
    );
  }
  if (!session) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <Outlet />;
}

export function RequirePermission({
  permission,
  children,
}: {
  permission: string;
  children: ReactNode;
}) {
  const { hasPermission, permissions } = useAuth();
  if (!hasPermission(permission)) {
    return <ForbiddenState permission={permission} homePath={firstAllowedPath(permissions)} />;
  }
  return <>{children}</>;
}
