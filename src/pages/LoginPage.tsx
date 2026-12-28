import { useState, type CSSProperties, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { apiErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { firstAllowedPath } from "../lib/permissions";
import { Button } from "../components/Button";
import { BrandLockup } from "../components/BrandLockup";
import { ErrorBanner } from "../components/ErrorBanner";
import { FormField, IconInput, PasswordInput } from "../components/FormField";
import { MailIcon } from "../components/Icons";
import { LoadingSkeleton } from "../components/States";

function safeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.includes("://")) return "/";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return "/";
  }
  if (value === "/login" || value.startsWith("/login?") || value.startsWith("/login#")) return null;
  return value;
}

const bannerBackground: CSSProperties = {
  backgroundImage: 'url("/brand/login-banner.jpg")',
  backgroundSize: "cover",
  backgroundPosition: "right center",
  backgroundRepeat: "no-repeat",
};

const bannerScrim: CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, rgba(14,15,19,0.92) 0%, rgba(14,15,19,0.86) 38%, rgba(14,15,19,0.4) 78%, rgba(14,15,19,0.32) 100%), linear-gradient(to top, rgba(14,15,19,0.9) 0%, rgba(14,15,19,0.34) 34%, rgba(14,15,19,0) 62%)",
};

export function LoginPage() {
  const { session, isLoading, login, permissions } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextParam = safeNextPath(searchParams.get("next"));
  const target = nextParam ?? firstAllowedPath(permissions);

  if (isLoading) {
    return (
      <div className="grid-bg flex min-h-screen items-center justify-center bg-ink px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <BrandLockup />
          </div>
          <div className="theme-dark">
            <LoadingSkeleton label="Checking your session…" />
          </div>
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
      const authenticated = await login(email.trim(), password);
      const next = nextParam ?? firstAllowedPath(authenticated.permissions);
      navigate(next, { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-ink text-chalk lg:grid lg:grid-cols-[3fr_2fr]">
      {/* Desktop left banner — 60% */}
      <aside
        aria-label="Excel Abrasives staff portal"
        className="relative hidden min-h-screen min-w-0 flex-col justify-between overflow-hidden bg-ink px-10 py-10 lg:flex xl:px-14 xl:py-12"
        style={bannerBackground}
      >
        <div aria-hidden="true" className="absolute inset-0" style={bannerScrim} />
        <div aria-hidden="true" className="grid-bg absolute inset-0 opacity-60" />

        <div className="relative z-10">
          <BrandLockup />
        </div>

        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-px w-8 shrink-0 bg-signal" />
            <span className="mono-label text-signal">Diamond · CBN · Bonded · Coated Abrasives</span>
          </div>
          <p className="mt-4 text-[clamp(2rem,3.4vw,3.25rem)] leading-[1.05] font-bold tracking-[-0.03em] text-balance text-chalk">
            Precision abrasives, managed in one place.
          </p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-mute sm:text-base">
            Oversee the product catalogue, website enquiries and the staff sales console from one
            secure staff account.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-5 font-mono text-[10px] leading-none font-medium tracking-[0.14em] text-mute uppercase">
            <span>Faridabad, Haryana</span>
            <span aria-hidden="true" className="h-3 w-px bg-line" />
            <span>Website Admin</span>
            <span aria-hidden="true" className="h-3 w-px bg-line" />
            <span>Sales &amp; Dispatch</span>
          </div>
        </div>
      </aside>

      {/* Mobile / tablet top band */}
      <div
        className="relative h-44 shrink-0 overflow-hidden bg-ink sm:h-52 lg:hidden"
        style={bannerBackground}
      >
        <div aria-hidden="true" className="absolute inset-0" style={bannerScrim} />
        <div aria-hidden="true" className="grid-bg absolute inset-0 opacity-50" />
        <div className="relative z-10 flex h-full flex-col justify-between px-5 py-5 pr-16 sm:px-8 sm:py-6 sm:pr-24">
          <BrandLockup compact />
          <div>
            <span className="mono-label text-signal">Diamond · CBN · Bonded · Coated</span>
            <p className="mt-2 max-w-[14rem] text-lg leading-tight font-bold tracking-[-0.02em] text-balance text-chalk sm:max-w-xs sm:text-xl">
              Precision abrasives, managed in one place.
            </p>
          </div>
        </div>
      </div>

      {/* Login panel — 40% on desktop, below the band on mobile */}
      <main className="portal-canvas relative flex min-w-0 flex-1 flex-col items-center justify-center overflow-hidden px-5 py-8 text-ink sm:px-8 lg:min-h-screen lg:border-l lg:border-line lg:px-10 lg:py-12">
        <div className="relative z-10 flex w-full max-w-sm flex-col">
          <div className="relative w-full overflow-hidden rounded-[28px] border border-white/70 bg-white/45 p-6 shadow-[0_24px_60px_-24px_rgba(14,15,19,0.28),inset_0_1px_0_rgba(255,255,255,0.9),inset_0_0_0_1px_rgba(255,255,255,0.35),inset_0_-18px_30px_-24px_rgba(14,15,19,0.18)] backdrop-blur-3xl backdrop-saturate-[1.8] sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.75)_0%,rgba(255,255,255,0.22)_28%,rgba(255,255,255,0)_48%,rgba(255,255,255,0.28)_100%)]"
            />
            <div className="relative">
              <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink">
                Staff sign in
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Use your staff account to manage the website and sales.
              </p>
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
                    className="rounded-control!"
                  />
                </FormField>
                <FormField label="Password" htmlFor="login-password" required>
                  <div className="[&_button]:rounded-xs">
                    <PasswordInput
                      id="login-password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      disabled={submitting}
                      className="rounded-control!"
                    />
                  </div>
                </FormField>
                {error ? <ErrorBanner>{error}</ErrorBanner> : null}
                <Button type="submit" loading={submitting} className="w-full rounded-control!">
                  {submitting ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            </div>
          </div>

          <p className="mt-5 text-center text-xs leading-relaxed text-muted">
            Authorised staff only · Contact an administrator for access.
          </p>
        </div>
      </main>
    </div>
  );
}
