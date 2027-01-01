import { useEffect, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ErrorState, LoadingSkeleton } from "./States";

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
    // No return-to-page after login: signing in always lands on the dashboard.
    return <Navigate to="/login" replace />;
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
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) {
    // Inaccessible pages bounce to the dashboard — never render a privileged
    // screen (the server enforces the same rule on every API call).
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

/** Guard for routes open to users holding any one of the listed permissions. */
export function RequireAnyPermission({
  permissions: required,
  children,
}: {
  permissions: readonly string[];
  children: ReactNode;
}) {
  const { hasPermission } = useAuth();
  if (!required.some((flag) => hasPermission(flag))) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
