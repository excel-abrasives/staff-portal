import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { buttonClass } from "../components/buttonStyles";

export function NotFoundPage() {
  const { session } = useAuth();
  return (
    <div className="grid-bg flex min-h-screen items-center justify-center bg-ink px-4 py-10">
      <div className="theme-dark w-full max-w-md rounded-card border border-line bg-panel p-6 text-center">
        <img
          src="/brand/logo-chip.png"
          alt=""
          width={320}
          height={320}
          className="mx-auto h-10 w-10 rounded-full"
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
