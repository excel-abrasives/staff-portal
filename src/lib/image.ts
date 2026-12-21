/**
 * Resolve a stored image path to a browser-loadable URL.
 * - http/https URLs (validated via URL parse), data:image/* URLs and blob: URLs: as-is
 * - /media/...: same origin, as-is
 * - /images/...: prefix with VITE_PUBLIC_SITE_URL (public site origin)
 * Anything else returns null so no arbitrary scheme reaches `<img src>`.
 */
export function imageSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return trimmed;
    } catch {
      return null;
    }
    return null;
  }
  if (/^data:image\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("blob:")) return trimmed;
  if (trimmed.startsWith("/media/")) return trimmed;
  if (trimmed.startsWith("/images/")) {
    const base = (import.meta.env.VITE_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
    return base ? `${base}${trimmed}` : trimmed;
  }
  return null;
}
