import { nullIfBlank } from "./format";
import {
  formatPaise,
  formatPercent,
  lineTotalPaise,
  parseMoneyPaise,
  taxPaise,
} from "./money";
import type { DispatchRule, ProformaItem, ProformaItemPayload } from "./types";

export interface ProformaItemDraft {
  key: string;
  productId: string;
  variantId: string;
  itemName: string;
  specText: string;
  qty: string;
  unit: string;
  rate: string;
  taxPct: string;
  /** True once the user edits the description manually; stops product/variant auto-fill. */
  nameTouched: boolean;
}

let draftKeyCounter = 0;
function nextDraftKey(): string {
  draftKeyCounter += 1;
  return `pi-item-${Date.now().toString(36)}-${draftKeyCounter}`;
}

export function blankItemDraft(): ProformaItemDraft {
  return {
    key: nextDraftKey(),
    productId: "",
    variantId: "",
    itemName: "",
    specText: "",
    qty: "1",
    unit: "PCS",
    rate: "",
    taxPct: "18.00",
    nameTouched: false,
  };
}

export const QTY_WHOLE_NUMBER_MESSAGE = "Quantity must be a whole number (1 or more).";

/** Keep only the leading whole-number digits; decimals and non-digits are rejected as typed. */
export function sanitizeQtyInput(raw: string): string {
  const match = /^\d+/.exec(raw.trim());
  return match ? match[0] : "";
}

/** Parse a whole-number quantity string (>= 1) or return null. */
export function parseQtyInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  return parsed;
}

/** Render one spec value as text (objects/arrays as JSON). */
export function specValueText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value === null || value === undefined) return "";
  return JSON.stringify(value);
}

/** Flatten a PI item spec object into ordered [key, rendered value] pairs. */
export function specEntries(spec: unknown): [string, string][] {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return [];
  return Object.entries(spec as Record<string, unknown>).map(([key, value]) => [key, specValueText(value)]);
}

export function specToText(spec: Record<string, unknown> | null | undefined): string {
  return specEntries(spec)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
}

/** Human label for a PI's dispatch rule: "ADVANCE 50.00%" / "FULL" / "CREDIT". */
export function ruleLabel(proforma: { dispatchRule: DispatchRule; requiredAdvancePct: string | null }): string {
  if (proforma.dispatchRule === "ADVANCE" && proforma.requiredAdvancePct) {
    return `ADVANCE ${formatPercent(proforma.requiredAdvancePct)}`;
  }
  return proforma.dispatchRule;
}

/** Error message for the ADVANCE rule's percentage, or null when valid / not required. */
export function validateAdvancePct(dispatchRule: DispatchRule, requiredAdvancePct: string): string | null {
  if (dispatchRule !== "ADVANCE") return null;
  if (requiredAdvancePct.trim() === "") return "Advance % is required when rule is ADVANCE.";
  const pct = parseMoneyPaise(requiredAdvancePct);
  if (pct === null || pct <= 0n || pct > 10000n) {
    return "Enter an advance % greater than 0 and at most 100.";
  }
  return null;
}

/** Local validation shared by the PI draft form and the revise drawer. */
export function validateProformaTerms(
  dispatchRule: DispatchRule,
  requiredAdvancePct: string,
  items: ProformaItemDraft[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  const advanceError = validateAdvancePct(dispatchRule, requiredAdvancePct);
  if (advanceError) errors.requiredAdvancePct = advanceError;
  const itemsError = validateItemDrafts(items);
  if (itemsError) errors.items = itemsError;
  return errors;
}

export interface ProformaTermsPayload {
  dispatchRule: DispatchRule;
  requiredAdvancePct: string | null;
  notes: string | null;
  terms: string | null;
  items: ProformaItemPayload[];
}

/** Shared dispatch rule, notes, terms and items slice of the PI create/update/revise payload. */
export function proformaTermsPayload(input: {
  dispatchRule: DispatchRule;
  requiredAdvancePct: string;
  notes: string;
  terms: string;
  items: ProformaItemDraft[];
}): ProformaTermsPayload {
  return {
    dispatchRule: input.dispatchRule,
    requiredAdvancePct: input.dispatchRule === "ADVANCE" ? nullIfBlank(input.requiredAdvancePct) : null,
    notes: nullIfBlank(input.notes),
    terms: nullIfBlank(input.terms),
    items: input.items.map(draftToPayload),
  };
}

export function parseSpecText(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) {
      result.text = line;
      continue;
    }
    const key = line.slice(0, colon).trim() || "text";
    const value = line.slice(colon + 1).trim();
    result[key] = value;
  }
  return result;
}

export function draftFromProformaItem(item: {
  productId: string;
  variantId: string | null;
  itemName: string;
  spec: Record<string, unknown>;
  qty: number;
  unit: string;
  rate: string;
  taxPct: string;
}): ProformaItemDraft {
  return {
    key: nextDraftKey(),
    productId: item.productId,
    variantId: item.variantId ?? "",
    itemName: item.itemName,
    specText: specToText(item.spec),
    qty: String(item.qty),
    unit: item.unit,
    rate: item.rate,
    taxPct: item.taxPct,
    nameTouched: false,
  };
}

export function draftFromDetailItem(item: ProformaItem): ProformaItemDraft {
  return draftFromProformaItem(item);
}

export function draftToPayload(item: ProformaItemDraft): ProformaItemPayload {
  return {
    productId: item.productId.trim(),
    variantId: item.variantId.trim() === "" ? null : item.variantId.trim(),
    itemName: item.itemName.trim(),
    spec: parseSpecText(item.specText),
    qty: parseQtyInt(item.qty) ?? 0,
    unit: item.unit.trim(),
    rate: item.rate.trim(),
    taxPct: item.taxPct.trim(),
  };
}

export interface PreviewTotals {
  subtotal: string;
  taxTotal: string;
  total: string;
  valid: boolean;
}

export function computePreviewTotals(items: ProformaItemDraft[]): PreviewTotals {
  let subtotalPaise = 0n;
  let taxTotalPaise = 0n;
  let valid = items.length > 0;
  for (const item of items) {
    const qty = parseQtyInt(item.qty);
    const rate = parseMoneyPaise(item.rate);
    const pct = parseMoneyPaise(item.taxPct);
    if (
      qty === null ||
      rate === null ||
      pct === null ||
      rate < 0n ||
      pct < 0n ||
      pct > 10000n
    ) {
      valid = false;
      continue;
    }
    const line = lineTotalPaise(BigInt(qty), rate);
    subtotalPaise += line;
    taxTotalPaise += taxPaise(line, pct);
  }
  return {
    subtotal: formatPaise(subtotalPaise),
    taxTotal: formatPaise(taxTotalPaise),
    total: formatPaise(subtotalPaise + taxTotalPaise),
    valid,
  };
}

/** Validate draft rows locally; returns an error message for the items section or null. */
export function validateItemDrafts(items: ProformaItemDraft[]): string | null {
  if (items.length === 0) return "Add at least one item.";
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]!;
    const label = `Item ${index + 1}`;
    if (!item.productId.trim()) return `${label}: choose a product.`;
    if (!item.itemName.trim()) return `${label}: enter a description.`;
    if (parseQtyInt(item.qty) === null) return `${label}: ${QTY_WHOLE_NUMBER_MESSAGE}`;
    if (!item.unit.trim()) return `${label}: enter a unit.`;
    const rate = parseMoneyPaise(item.rate);
    if (rate === null || rate < 0n) return `${label}: enter a valid rate.`;
    const pct = parseMoneyPaise(item.taxPct);
    if (pct === null || pct < 0n || pct > 10000n) return `${label}: enter a tax % between 0 and 100.`;
  }
  return null;
}
