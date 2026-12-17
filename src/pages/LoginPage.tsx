import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { apiErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { firstAllowedPath } from "../lib/permissions";
import { Button } from "../components/Button";
import { FormField, IconInput, PasswordInput } from "../components/FormField";
import { MailIcon } from "../components/Icons";
import { LoadingSkeleton } from "../components/States";

function safeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  if (raw === "/login" || raw.startsWith("/login?")) return null;
  return raw;
}

export function LoginPage() {
  const { session, isLoading, login, permissions } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextParam = safeNextPath(searchParams.get("next"));
  const target = nextParam ?? firstAllowedPath(permissions) ?? "/";

  if (isLoading) {
    return (
      <div className="grid-bg flex min-h-screen items-center justify-center bg-ink px-4 py-10">
        <div className="theme-dark w-full max-w-sm">
          <LoadingSkeleton label="Checking your session…" />
        </div>
      </div>
    );
  }

  if (session) {
    return <Navigate to={target} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      const next = nextParam ?? firstAllowedPath(permissions) ?? "/";
      navigate(next, { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid-bg flex min-h-screen items-center justify-center bg-ink px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <img
            src="/brand/logo-chip.png"
            alt=""
            width={320}
            height={320}
            className="h-11 w-11 shrink-0"
          />
          <div className="flex min-w-0 flex-col">
            <span className="text-[15px] leading-none font-semibold tracking-[0.02em] text-chalk">
              EXCEL ABRASIVES
            </span>
            <span className="mt-1.5 font-mono text-[8px] leading-none tracking-[0.24em] text-mute uppercase">
              Staff Portal · Faridabad
            </span>
          </div>
        </div>

        <div className="theme-dark border border-line bg-panel p-6 sm:p-7">
          <h1 className="text-[22px] leading-tight font-bold tracking-[-0.02em] text-ink">
            Staff portal sign in
          </h1>
          <p className="mt-1.5 text-sm text-muted">Use your staff account to manage the website.</p>
          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
            <FormField label="Email" htmlFor="login-email" required>
              <IconInput
                id="login-email"
                type="email"
                autoComplete="username"
                icon={<MailIcon className="h-4 w-4" />}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={submitting}
              />
            </FormField>
            <FormField label="Password" htmlFor="login-password" required>
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={submitting}
              />
            </FormField>
            {error ? (
              <p role="alert" className="border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                {error}
              </p>
            ) : null}
            <Button type="submit" loading={submitting} className="w-full">
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
