/**
 * Resolve a stored image path to a browser-loadable URL.
 * - absolute URLs / data URLs: as-is
 * - /media/... and /api/...: same origin, as-is
 * - /images/...: prefix with VITE_PUBLIC_SITE_URL (public site origin)
 */
export function imageSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return trimmed;
  }
  if (trimmed.startsWith("/media/") || trimmed.startsWith("/api/")) return trimmed;
  if (trimmed.startsWith("/images/")) {
    const base = (import.meta.env.VITE_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
    return base ? `${base}${trimmed}` : trimmed;
  }
  return trimmed;
}
