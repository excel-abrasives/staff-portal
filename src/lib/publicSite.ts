/**
 * Public-site URL helpers for the in-portal preview ("Open on public site" links).
 * `VITE_PUBLIC_SITE_URL` is the public-site origin (dev: http://localhost:3000;
 * production: injected by staff-portal CI from the PUBLIC_SITE_URL repo variable).
 */

function baseUrl(): string {
  return (import.meta.env.VITE_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
}

/** Absolute public-site URL for a path, or null when no public-site origin is configured. */
export function publicSiteUrl(path: string): string | null {
  const base = baseUrl();
  if (!base) return null;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Host of the configured public site (for hints), or null when unset/unparseable. */
export function publicSiteHost(): string | null {
  const base = baseUrl();
  if (!base) return null;
  try {
    return new URL(base).host;
  } catch {
    return null;
  }
}
