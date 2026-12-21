const istDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

/** Today's calendar date in IST as `YYYY-MM-DD` (for date-only inputs and APIs). */
export function todayIstDate(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Format a `YYYY-MM-DD` date-only value as `dd MMM yyyy` without inventing a time. */
export function formatDateOnly(date: string | null | undefined): string {
  if (!date) return "—";
  const parsed = new Date(`${date}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return date;
  return istDateFormatter.format(parsed);
}

/** Format an ISO timestamp as `dd MMM yyyy` in IST (used in the client-rendered PDF). */
export function formatIstDateOnly(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return istDateFormatter.format(parsed);
}
