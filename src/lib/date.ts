const istDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const istPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Current date/time parts in IST (`hour` normalised from "24" to "00"). */
function istNowParts(): { year: string; month: string; day: string; hour: string; minute: string } {
  const parts = istPartsFormatter.formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const rawHour = get("hour");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: rawHour === "24" ? "00" : rawHour,
    minute: get("minute"),
  };
}

/** Today's calendar date in IST as `YYYY-MM-DD` (for date-only inputs and APIs). */
export function todayIstDate(): string {
  const { year, month, day } = istNowParts();
  return `${year}-${month}-${day}`;
}

/** Current instant as a `datetime-local` value in IST (`YYYY-MM-DDTHH:mm`). */
export function nowIstLocalInput(): string {
  const { year, month, day, hour, minute } = istNowParts();
  return `${year}-${month}-${day}T${hour}:${minute}`;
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

/**
 * Parse a strict `datetime-local` value (`YYYY-MM-DDTHH:mm` or `...:ss`) as IST,
 * returning null for malformed or invalid dates/times.
 */
export function parseIstLocalDateTime(value: string): Date | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (
    calendar.getUTCFullYear() !== year ||
    calendar.getUTCMonth() !== month - 1 ||
    calendar.getUTCDate() !== day
  ) {
    return null;
  }
  const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${String(second).padStart(2, "0")}+05:30`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
