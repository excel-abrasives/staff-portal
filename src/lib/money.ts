const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format an API money string as Indian rupees; blank or unparseable values render "—". */
export function formatINR(value: string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const trimmed = value.trim();
  if (trimmed === "") return "—";
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return "—";
  return inrFormatter.format(parsed);
}

/** Format an API percentage string (e.g. "50.00") as "50.00%" or "—". */
export function formatPercent(value: string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const trimmed = value.trim();
  if (trimmed === "") return "—";
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return "—";
  return `${parsed.toFixed(2)}%`;
}

/** True when a money/decimal string is blank, invalid, or numerically zero. */
export function isZeroDecimal(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return true;
  const trimmed = value.trim();
  if (trimmed === "") return true;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed === 0;
}

/** Trimmed decimal input string, or null when the input is blank. */
export function decimalOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
