import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiErrorMessage,
  apiGet,
  apiPost,
  ApiError,
  isApiErrorStatus,
  parseFieldErrors,
} from "../lib/api";
import { fetchTransporters } from "../lib/customers";
import { parseIstLocalDateTime } from "../lib/date";
import { nullIfBlank } from "../lib/format";
import { invalidateCustomerRelated } from "../lib/invalidate";
import { formatINR, formatPercent, parseQtyMilli } from "../lib/money";
import type {
  Customer,
  DispatchItem,
  DispatchMarkInput,
  ProformaDetail,
  ProformaItem,
} from "../lib/types";
import { FieldError } from "./ErrorBanner";
import { FormDrawer } from "./FormDrawer";
import { FormField, inputClass, selectClass, textareaClass } from "./FormField";
import { useToast } from "./Toast";

const DISPATCH_FIELDS = new Set([
  "dispatchedAt",
  "dispatchRef",
  "transporterId",
  "transport",
  "notes",
  "items",
]);

/** Current instant as a `datetime-local` value in IST (`YYYY-MM-DDTHH:mm`). */
function nowIstLocalInput(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const rawHour = get("hour");
  const hour = rawHour === "24" ? "00" : rawHour;
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

function ruleLabel(proforma: ProformaDetail): string {
  if (proforma.dispatchRule === "ADVANCE" && proforma.requiredAdvancePct) {
    return `ADVANCE ${formatPercent(proforma.requiredAdvancePct)}`;
  }
  return proforma.dispatchRule;
}

function specValueText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value === null || value === undefined) return "";
  return JSON.stringify(value);
}

function specSummary(spec: unknown): string {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return "";
  return Object.entries(spec as Record<string, unknown>)
    .map(([key, value]) => `${key}: ${specValueText(value)}`.trim())
    .filter((entry) => entry !== "")
    .join(" · ");
}

function removedOf(item: ProformaItem): string {
  return item.remainingQty ?? item.qty;
}

function dispatchedOf(item: ProformaItem): string {
  return item.dispatchedQty ?? "0.000";
}

interface LineState {
  checked: boolean;
  qty: string;
}

export interface DispatchDrawerProps {
  proforma: ProformaDetail;
  customer: DispatchItem["customer"];
  paid: Pick<DispatchItem["paid"], "approvedTotal" | "requiredAmount">;
  onClose: () => void;
  onDispatched?: (updated: ProformaDetail) => void;
}

/** Partial or full dispatch drawer: pick lines/quantities, transport from active transporters. */
export function DispatchDrawer({
  proforma,
  customer,
  paid,
  onClose,
  onDispatched,
}: DispatchDrawerProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [dispatchedAt, setDispatchedAt] = useState(nowIstLocalInput);
  const [dispatchRef, setDispatchRef] = useState("");
  const [transporterChoice, setTransporterChoice] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [lines, setLines] = useState<Record<string, LineState>>(() => {
    const initial: Record<string, LineState> = {};
    for (const item of proforma.items) {
      const remainingMilli = parseQtyMilli(removedOf(item));
      const available = remainingMilli !== null && remainingMilli > 0n;
      initial[item.id] = {
        checked: available,
        qty: available ? removedOf(item) : "0.000",
      };
    }
    return initial;
  });

  const transportersQuery = useQuery({
    queryKey: ["transporters", "active"],
    queryFn: ({ signal }) => fetchTransporters({ activeOnly: true }, signal),
    staleTime: 60_000,
  });
  const activeTransporters = transportersQuery.data ?? [];

  const customerQuery = useQuery({
    queryKey: ["customer", customer.id],
    queryFn: ({ signal }) => apiGet<Customer>(`/customers/${customer.id}`, signal),
    retry: false,
  });
  const preferredTransport = customerQuery.data?.preferredTransport ?? null;
  const preferredIsActive = Boolean(
    preferredTransport &&
      activeTransporters.some((transporter) => transporter.id === preferredTransport.id),
  );
  const transporterId =
    transporterChoice !== null
      ? transporterChoice
      : preferredIsActive && preferredTransport
        ? preferredTransport.id
        : "";
  const preferredInactive =
    preferredTransport !== null &&
    transportersQuery.isSuccess &&
    !preferredIsActive;

  const updateLine = (id: string, patch: Partial<LineState>) => {
    setLines((previous) => ({
      ...previous,
      [id]: { ...(previous[id] ?? { checked: false, qty: "" }), ...patch },
    }));
  };

  const lineErrors: Record<string, string> = {};
  const included = proforma.items.filter((item) => {
    const state = lines[item.id];
    const remainingMilli = parseQtyMilli(removedOf(item));
    return Boolean(state?.checked) && remainingMilli !== null && remainingMilli > 0n;
  });
  for (const item of included) {
    const state = lines[item.id];
    const remaining = removedOf(item);
    const remainingMilli = parseQtyMilli(remaining);
    const qtyMilli = parseQtyMilli(state?.qty ?? "");
    if (qtyMilli === null || qtyMilli <= 0n) {
      lineErrors[item.id] = "Enter a quantity greater than 0 (up to 3 decimals).";
    } else if (remainingMilli === null || qtyMilli > remainingMilli) {
      lineErrors[item.id] = `Quantity exceeds remaining (${remaining} ${item.unit}).`;
    }
  }

  const parsedDate = dispatchedAt.trim() === "" ? null : parseIstLocalDateTime(dispatchedAt);
  const dateValid = Boolean(parsedDate && !Number.isNaN(parsedDate.getTime()));
  const itemsBlockReason =
    included.length === 0
      ? "Select at least one item to dispatch"
      : Object.keys(lineErrors).length > 0
        ? "Fix the highlighted item quantities"
        : null;
  const submitBlockReason = !dateValid
    ? "Choose the dispatch date and time"
    : dispatchRef.trim() === ""
      ? "Enter the dispatch reference"
      : itemsBlockReason;

  const refreshAfterDispatch = () => {
    void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
    void queryClient.invalidateQueries({ queryKey: ["proformas"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["proforma", proforma.id] });
    invalidateCustomerRelated(queryClient, customer.id);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFieldErrors({});
    setFormError(null);

    if (submitBlockReason) {
      const localErrors: Record<string, string> = {};
      if (!dateValid) localErrors.dispatchedAt = "Choose the dispatch date and time.";
      if (dispatchRef.trim() === "") localErrors.dispatchRef = "Enter the dispatch reference.";
      if (included.length === 0) {
        localErrors.items = "Select at least one item to dispatch.";
      } else if (Object.keys(lineErrors).length > 0) {
        localErrors.items = Object.values(lineErrors)[0] ?? "Check the item quantities.";
      }
      setFieldErrors(localErrors);
      setFormError(submitBlockReason);
      return;
    }

    const payload: DispatchMarkInput = {
      dispatchedAt: parsedDate!.toISOString(),
      dispatchRef: dispatchRef.trim(),
      ...(transporterId ? { transporterId } : {}),
      notes: nullIfBlank(notes),
      items: included.map((item) => ({
        proformaItemId: item.id,
        qty: (lines[item.id]?.qty ?? "").trim(),
      })),
    };

    setSaving(true);
    try {
      const updated = await apiPost<ProformaDetail>(`/proformas/${proforma.id}/dispatch`, payload);
      queryClient.setQueryData(["proforma", updated.id], updated);
      refreshAfterDispatch();
      const label = `PI ${updated.piNo ?? proforma.piNo ?? "—"}`;
      const nextState = updated.dispatchState ?? (updated.dispatch !== null ? "FULL" : "NONE");
      if (nextState === "PARTIAL") {
        toast.show(`${label} partially dispatched — remaining lines pending`);
      } else if (nextState === "FULL") {
        toast.show(`${label} fully dispatched`);
      } else {
        toast.show(`${label} dispatched`);
      }
      onDispatched?.(updated);
      onClose();
    } catch (err) {
      if (isApiErrorStatus(err, 422)) {
        const gateReason =
          err instanceof ApiError && typeof err.details?.gateReason === "string"
            ? err.details.gateReason
            : null;
        const message = apiErrorMessage(err);
        setFormError(
          gateReason && !message.includes(gateReason) ? `${message} — ${gateReason}` : message,
        );
        refreshAfterDispatch();
      } else if (isApiErrorStatus(err, 409)) {
        setFormError(apiErrorMessage(err));
        refreshAfterDispatch();
      } else {
        refreshAfterDispatch();
        const parsed = parseFieldErrors(err, DISPATCH_FIELDS);
        setFieldErrors(parsed.fieldErrors);
        setFormError(
          parsed.formError ??
            (Object.keys(parsed.fieldErrors).length > 0
              ? "Please fix the highlighted fields."
              : apiErrorMessage(err)),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title="Mark dispatched"
      onClose={onClose}
      formId="mark-dispatch-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Mark dispatched"
      submitDisabled={Boolean(submitBlockReason)}
      submitDisabledReason={submitBlockReason ?? undefined}
      width="lg"
      footerExtra={
        submitBlockReason ? (
          <p id="dispatch-submit-hint" className="text-xs leading-snug text-muted">
            {submitBlockReason}.
          </p>
        ) : null
      }
    >
      <div className="rounded-control border border-border bg-surface-2 px-3 py-2">
        <p className="text-sm font-medium text-ink">
          {proforma.piNo ?? "—"} · {customer.name}
        </p>
        <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
          Total {formatINR(proforma.total)} · approved {formatINR(paid.approvedTotal)} · required{" "}
          {formatINR(paid.requiredAmount)} · {ruleLabel(proforma)}
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
          Items to dispatch
        </legend>
        {fieldErrors.items ? <FieldError>{fieldErrors.items}</FieldError> : null}
        <ul className="flex flex-col gap-2">
          {proforma.items.map((item) => {
            const state = lines[item.id] ?? { checked: false, qty: "" };
            const remaining = removedOf(item);
            const remainingMilli = parseQtyMilli(remaining);
            const available = remainingMilli !== null && remainingMilli > 0n;
            const lineError = state.checked ? lineErrors[item.id] : undefined;
            const spec = specSummary(item.spec);
            const checkboxId = `dispatch-item-${item.id}`;
            const qtyId = `dispatch-qty-${item.id}`;
            return (
              <li
                key={item.id}
                className={`rounded-control border px-3 py-2.5 ${
                  lineError ? "border-danger/50 bg-danger-soft/40" : "border-border bg-surface"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={available && state.checked}
                    disabled={!available || saving}
                    onChange={(event) =>
                      updateLine(item.id, {
                        checked: event.target.checked,
                        ...(event.target.checked && !state.qty.trim()
                          ? { qty: remaining }
                          : {}),
                      })
                    }
                    className="mt-1 h-4 w-4 shrink-0 rounded-xs accent-ink"
                  />
                  <label
                    htmlFor={checkboxId}
                    className={`min-w-0 flex-1 ${available ? "cursor-pointer" : "cursor-not-allowed"}`}
                  >
                    <span className="block text-sm font-medium text-ink">{item.itemName}</span>
                    {spec ? (
                      <span className="mt-0.5 block text-xs break-words text-muted">{spec}</span>
                    ) : null}
                    <span className="mt-1 block font-mono text-[11px] text-muted tabular-nums">
                      Ordered {item.qty} {item.unit} · dispatched {dispatchedOf(item)} · remaining{" "}
                      <span className="font-medium text-ink">
                        {remaining} {item.unit}
                      </span>
                    </span>
                  </label>
                </div>
                <div className="mt-2 pl-6">
                  {available ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-[140px]">
                        <label
                          htmlFor={qtyId}
                          className="mb-1 block font-mono text-[10px] font-medium tracking-[0.08em] text-muted uppercase"
                        >
                          Qty to dispatch ({item.unit})
                        </label>
                        <input
                          id={qtyId}
                          type="number"
                          min="0.001"
                          max={remaining}
                          step="0.001"
                          value={state.qty}
                          disabled={!state.checked || saving}
                          onChange={(event) => updateLine(item.id, { qty: event.target.value })}
                          className={`${inputClass} font-mono tabular-nums`}
                        />
                      </div>
                      <p className="pb-2 font-mono text-[11px] text-muted tabular-nums">
                        Max {remaining} {item.unit}
                      </p>
                    </div>
                  ) : (
                    <span className="font-mono text-[11px] text-muted">Fully dispatched</span>
                  )}
                  {lineError ? <FieldError className="mt-1">{lineError}</FieldError> : null}
                </div>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <FormField
        label="Dispatched at (IST)"
        htmlFor="dispatch-at"
        required
        error={fieldErrors.dispatchedAt}
        hint="Prefilled with the current IST time."
      >
        <input
          id="dispatch-at"
          type="datetime-local"
          value={dispatchedAt}
          onChange={(event) => setDispatchedAt(event.target.value)}
          className={inputClass}
        />
      </FormField>
      <FormField
        label="Dispatch reference"
        htmlFor="dispatch-ref"
        required
        error={fieldErrors.dispatchRef}
      >
        <input
          id="dispatch-ref"
          type="text"
          value={dispatchRef}
          onChange={(event) => setDispatchRef(event.target.value)}
          className={inputClass}
          maxLength={120}
          placeholder="LR / docket / courier reference"
        />
      </FormField>
      <div className="flex min-w-0 flex-col gap-1">
        <FormField
          label="Transporter"
          htmlFor="dispatch-transporter"
          error={fieldErrors.transporterId}
          hint="Optional. Active transporters only; prefilled from the customer's preferred transport."
        >
          <select
            id="dispatch-transporter"
            value={transporterId}
            onChange={(event) => setTransporterChoice(event.target.value)}
            disabled={saving || transportersQuery.isLoading}
            className={selectClass}
          >
            <option value="">
              {transportersQuery.isLoading ? "Loading transporters…" : "None"}
            </option>
            {activeTransporters.map((transporter) => (
              <option key={transporter.id} value={transporter.id}>
                {transporter.name}
              </option>
            ))}
          </select>
        </FormField>
        {transportersQuery.isError ? (
          <p className="text-xs text-danger">
            Couldn&apos;t load transporters.{" "}
            <button
              type="button"
              onClick={() => void transportersQuery.refetch()}
              className="cursor-pointer underline"
            >
              Retry
            </button>
          </p>
        ) : null}
        {customerQuery.isError ? (
          <p className="text-xs text-muted">
            Couldn&apos;t load the customer&apos;s preferred transport — choose one manually.{" "}
            <button
              type="button"
              onClick={() => void customerQuery.refetch()}
              className="cursor-pointer underline"
            >
              Retry
            </button>
          </p>
        ) : null}
        {preferredInactive && preferredTransport ? (
          <p className="text-xs text-muted">
            Preferred transport “{preferredTransport.name}” is inactive — choose an active transporter.
          </p>
        ) : null}
      </div>
      <FormField label="Notes" htmlFor="dispatch-notes" error={fieldErrors.notes}>
        <textarea
          id="dispatch-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className={textareaClass}
          rows={3}
          placeholder="Optional dispatch notes"
        />
      </FormField>
      <p className="text-xs leading-relaxed text-muted">
        Partial dispatches leave the remaining lines in the queue. Once every line is dispatched the PI is
        closed for revisions and cancellation.
      </p>
    </FormDrawer>
  );
}
