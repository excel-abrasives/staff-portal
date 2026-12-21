/**
 * Format an API money string as Indian rupees without converting to a JS float.
 * Blank, non-decimal or non-string values render "—".
 */
export function formatINR(value: string | number | null | undefined): string {
  if (typeof value !== "string") return "—";
  const trimmed = value.trim();
  if (trimmed === "") return "—";
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return "—";
  const negative = match[1] === "-";
  const wholeDigits = match[2] ?? "0";
  const fractionDigits = match[3] ?? "";
  let whole = BigInt(wholeDigits);
  let cents = BigInt((fractionDigits.slice(0, 2).padEnd(2, "0")) || "00");
  const remainder = fractionDigits.slice(2);
  if (remainder.length > 0 && remainder[0]! >= "5") {
    cents += 1n;
    if (cents >= 100n) {
      cents -= 100n;
      whole += 1n;
    }
  }
  const wholeText = whole.toString();
  const lastThree = wholeText.length > 3 ? wholeText.slice(-3) : wholeText;
  const leading = wholeText.length > 3 ? wholeText.slice(0, -3) : "";
  const groupedLeading = leading ? leading.replace(/\B(?=(\d{2})+(?!\d))/g, ",") : "";
  const grouped = groupedLeading ? `${groupedLeading},${lastThree}` : lastThree;
  const centsText = cents.toString().padStart(2, "0");
  return `${negative ? "-" : ""}₹${grouped}.${centsText}`;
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

/**
 * Exact decimal helpers for live PI previews (BigInt integer arithmetic, never floats).
 * Quantities are stored in thousandths; money and percentages in paise/hundredths.
 */
const DECIMAL_RE = /^(-?)(\d+)(?:\.(\d+))?$/;

function parseScaled(value: string, scale: number): bigint | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const match = DECIMAL_RE.exec(trimmed);
  if (!match) return null;
  const sign = match[1] === "-" ? -1n : 1n;
  const whole = match[2] ?? "0";
  const fraction = match[3] ?? "";
  if (fraction.length > scale) return null;
  const padded = fraction.padEnd(scale, "0");
  const combined = `${whole}${padded}`;
  return sign * BigInt(combined);
}

/** Parse a quantity string (up to 3 decimals) into thousandths: "1.500" → 1500n. */
export function parseQtyMilli(value: string): bigint | null {
  return parseScaled(value, 3);
}

/** Parse a money/decimal string (up to 2 decimals) into paise: "100.15" → 10015n. */
export function parseMoneyPaise(value: string): bigint | null {
  return parseScaled(value, 2);
}

/** Format paise as a 2-dp decimal string without currency: 1234n → "12.34". */
export function formatPaise(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const whole = abs / 100n;
  const fraction = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

/** Line total in paise (half-up): (qtyMilli × ratePaise + 500) / 1000. */
export function lineTotalPaise(qtyMilli: bigint, ratePaise: bigint): bigint {
  return (qtyMilli * ratePaise + 500n) / 1000n;
}

/** Tax amount in paise (half-up): (linePaise × pctHundredths + 5000) / 10000. */
export function taxPaise(linePaise: bigint, taxPctHundredths: bigint): bigint {
  return (linePaise * taxPctHundredths + 5000n) / 10000n;
}

/** Subtract two money decimal strings exactly, returning a 2-dp decimal string. */
export function subtractMoney(a: string, b: string): string | null {
  const left = parseMoneyPaise(a);
  const right = parseMoneyPaise(b);
  if (left === null || right === null) return null;
  return formatPaise(left - right);
}
