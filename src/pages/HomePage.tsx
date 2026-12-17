import { useState } from "react";
import { Navigate, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { firstAllowedPath } from "../lib/permissions";
import { Button } from "../components/Button";

export function HomePage() {
  const { permissions, user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const first = firstAllowedPath(permissions);

  if (first) return <Navigate to={first} replace />;

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Local state is cleared even if the request fails.
    } finally {
      setLoggingOut(false);
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="mx-auto max-w-lg rounded-lg border border-border bg-surface p-6 text-center">
      <h1 className="text-lg font-semibold text-ink">No sections available for your account</h1>
      <p className="mt-2 text-sm text-muted">
        You are signed in as {user?.name} ({user?.role}), but your account does not have permission to use any
        website admin section yet. Ask an administrator to grant the permissions you need.
      </p>
      <div className="mt-4">
        <Button variant="secondary" loading={loggingOut} onClick={handleLogout}>
          Log out
        </Button>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const { session } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Excel Abrasives</p>
        <h1 className="mt-2 text-xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-muted">
          The page you requested does not exist in the staff portal. Check the address or head back to the home
          section.
        </p>
        <div className="mt-4">
          <Link
            to="/"
            className="inline-flex items-center rounded-md border border-transparent bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-hover"
          >
            {session ? "Go to home" : "Sign in"}
          </Link>
        </div>
      </div>
    </div>
  );
}
