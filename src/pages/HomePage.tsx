import { useState } from "react";
import { Navigate, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { firstAllowedPath } from "../lib/permissions";
import { Button } from "../components/Button";
import { buttonClass } from "../components/buttonStyles";
import { PageHeader } from "../components/PageHeader";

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
    <>
      <PageHeader title="Home" />
      <div className="mx-auto max-w-lg border border-border bg-surface p-6 text-center">
        <h2 className="text-lg font-semibold text-ink">No sections available for your account</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          You are signed in as {user?.name} ({user?.role}), but your account does not have permission to use any
          website admin section yet. Ask an administrator to grant the permissions you need.
        </p>
        <div className="mt-4">
          <Button variant="secondary" loading={loggingOut} onClick={handleLogout}>
            Log out
          </Button>
        </div>
      </div>
    </>
  );
}

export function NotFoundPage() {
  const { session } = useAuth();
  return (
    <div className="grid-bg flex min-h-screen items-center justify-center bg-ink px-4 py-10">
      <div className="theme-dark w-full max-w-md border border-line bg-panel p-6 text-center">
        <img
          src="/brand/logo-chip.png"
          alt=""
          width={320}
          height={320}
          className="mx-auto h-10 w-10"
        />
        <h1 className="mt-4 text-xl font-bold tracking-[-0.02em] text-ink">Page not found</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The page you requested does not exist in the staff portal. Check the address or head back to the home
          section.
        </p>
        <div className="mt-5">
          <Link to="/" className={buttonClass("primary", "md")}>
            {session ? "Go to home" : "Sign in"}
          </Link>
        </div>
      </div>
    </div>
  );
}
