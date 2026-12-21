import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiPatch, apiPost, parseFieldErrors } from "../lib/api";
import { fetchAllCustomers, customerOptionLabel } from "../lib/customers";
import { nullIfBlank } from "../lib/format";
import { decimalOrNull, parseMoneyPaise } from "../lib/money";
import type {
  DispatchRule,
  ProformaDetail,
  ProformaCreateInput,
  ProformaUpdateInput,
} from "../lib/types";
import {
  blankItemDraft,
  draftFromDetailItem,
  draftToPayload,
  validateItemDrafts,
  type ProformaItemDraft,
} from "../lib/proformaItems";
import { Button } from "./Button";
import { ErrorBanner } from "./ErrorBanner";
import { FormField, inputClass, selectClass, textareaClass } from "./FormField";
import { SectionCard } from "./GlassCard";
import { SaveIcon } from "./Icons";
import { ProformaItemsEditor } from "./ProformaItemsEditor";
import { useToast } from "./Toast";

const KNOWN_FIELDS = new Set([
  "customerId",
  "dispatchRule",
  "requiredAdvancePct",
  "notes",
  "terms",
  "items",
]);

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const RULE_OPTIONS: DispatchRule[] = ["FULL", "ADVANCE", "CREDIT"];

interface ProformaFormProps {
  mode: "create" | "edit";
  initial?: ProformaDetail;
}

export function ProformaForm({ mode, initial }: ProformaFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [idempotencyKey] = useState(newIdempotencyKey);

  const customersQuery = useQuery({
    queryKey: ["customers", "options"],
    queryFn: ({ signal }) => fetchAllCustomers(signal),
    staleTime: 60_000,
  });

  const [customerId, setCustomerId] = useState(initial?.customer.id ?? "");
  const [dispatchRule, setDispatchRule] = useState<DispatchRule>(initial?.dispatchRule ?? "ADVANCE");
  const [ruleTouched, setRuleTouched] = useState(false);
  const [requiredAdvancePct, setRequiredAdvancePct] = useState(initial?.requiredAdvancePct ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [terms, setTerms] = useState(initial?.terms ?? "");
  const [items, setItems] = useState<ProformaItemDraft[]>(() =>
    initial && initial.items.length > 0
      ? initial.items.map(draftFromDetailItem)
      : [blankItemDraft()],
  );
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const customers = customersQuery.data ?? [];
  const selectedCustomer = customers.find((customer) => customer.id === customerId) ?? null;
  const customerOptions: { id: string; label: string }[] = customers.map((customer) => ({
    id: customer.id,
    label: customerOptionLabel(customer),
  }));
  if (customerId && !customers.some((customer) => customer.id === customerId) && initial) {
    customerOptions.unshift({
      id: customerId,
      label: `${initial.customer.name} — ${initial.customer.mobile}`,
    });
  }

  const handleCustomerChange = (value: string) => {
    setCustomerId(value);
    const customer = customers.find((entry) => entry.id === value) ?? null;
    if (customer && !ruleTouched) {
      setDispatchRule(customer.dispatchRule);
      setRequiredAdvancePct(
        customer.dispatchRule === "ADVANCE" ? (customer.advancePctDefault ?? "") : "",
      );
    }
  };

  const handleRuleChange = (value: DispatchRule) => {
    setDispatchRule(value);
    setRuleTouched(true);
  };

  const missingHint =
    !customerId && items.length === 0
      ? "Select a customer and add at least one item to save this draft."
      : !customerId
        ? "Select a customer to save this draft."
        : items.length === 0
          ? "Add at least one item to save this draft."
          : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const localErrors: Record<string, string> = {};
    if (!customerId) localErrors.customerId = "Choose a customer.";
    if (dispatchRule === "ADVANCE") {
      if (requiredAdvancePct.trim() === "") {
        localErrors.requiredAdvancePct = "Advance % is required when rule is ADVANCE.";
      } else {
        const pct = parseMoneyPaise(requiredAdvancePct);
        if (pct === null || pct <= 0n || pct > 10000n) {
          localErrors.requiredAdvancePct = "Enter an advance % greater than 0 and at most 100.";
        }
      }
    }
    const itemsError = validateItemDrafts(items);
    if (itemsError) localErrors.items = itemsError;

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError("Please fix the highlighted fields.");
      return;
    }

    const shared = {
      customerId: customerId.trim(),
      dispatchRule,
      requiredAdvancePct: dispatchRule === "ADVANCE" ? decimalOrNull(requiredAdvancePct) : null,
      notes: nullIfBlank(notes),
      terms: nullIfBlank(terms),
      items: items.map(draftToPayload),
    };

    setSaving(true);
    try {
      if (mode === "create") {
        const payload: ProformaCreateInput = shared;
        const created = await apiPost<ProformaDetail>("/proformas", payload, {
          headers: { "Idempotency-Key": idempotencyKey },
        });
        queryClient.setQueryData(["proforma", created.id], created);
        void queryClient.invalidateQueries({ queryKey: ["proformas"] });
        void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        toast.show("Draft created");
        navigate(`/proformas/${created.id}`);
      } else if (initial) {
        const payload: ProformaUpdateInput = shared;
        const updated = await apiPatch<ProformaDetail>(`/proformas/${initial.id}`, payload);
        queryClient.setQueryData(["proforma", initial.id], updated);
        void queryClient.invalidateQueries({ queryKey: ["proforma", initial.id] });
        void queryClient.invalidateQueries({ queryKey: ["proformas"] });
        toast.show("Draft saved");
      }
    } catch (err) {
      const parsed = parseFieldErrors(err, KNOWN_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {formError ? <ErrorBanner>{formError}</ErrorBanner> : null}

      <SectionCard
        title="Customer & dispatch"
        description="The dispatch gate is resolved from the rule stored on this PI."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            label="Customer"
            htmlFor="proforma-customer"
            required
            error={fieldErrors.customerId}
            hint={
              selectedCustomer
                ? `Customer default: ${selectedCustomer.dispatchRule}${
                    selectedCustomer.dispatchRule === "ADVANCE" && selectedCustomer.advancePctDefault
                      ? ` (${selectedCustomer.advancePctDefault}%)`
                      : ""
                  }`
                : "Choose the customer this PI is for."
            }
          >
            <select
              id="proforma-customer"
              value={customerId}
              onChange={(event) => handleCustomerChange(event.target.value)}
              disabled={saving || customersQuery.isLoading}
              className={selectClass}
            >
              <option value="">
                {customersQuery.isLoading ? "Loading customers…" : "Select customer"}
              </option>
              {customerOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            {customersQuery.isError ? (
              <p className="mt-1 text-xs text-danger">
                Couldn&apos;t load customers.{" "}
                <button
                  type="button"
                  onClick={() => void customersQuery.refetch()}
                  className="cursor-pointer underline"
                >
                  Retry
                </button>
              </p>
            ) : null}
          </FormField>

          <div className="flex min-w-0 flex-col gap-3">
            <FormField label="Dispatch rule" htmlFor="proforma-rule" error={fieldErrors.dispatchRule}>
              <select
                id="proforma-rule"
                value={dispatchRule}
                onChange={(event) => handleRuleChange(event.target.value as DispatchRule)}
                disabled={saving}
                className={selectClass}
              >
                {RULE_OPTIONS.map((rule) => (
                  <option key={rule} value={rule}>
                    {rule}
                  </option>
                ))}
              </select>
            </FormField>
            {dispatchRule === "ADVANCE" ? (
              <FormField
                label="Advance %"
                htmlFor="proforma-advance"
                required
                error={fieldErrors.requiredAdvancePct}
                hint="Required when the rule is ADVANCE (0 < pct ≤ 100)."
              >
                <input
                  id="proforma-advance"
                  type="text"
                  inputMode="decimal"
                  value={requiredAdvancePct}
                  onChange={(event) => setRequiredAdvancePct(event.target.value)}
                  disabled={saving}
                  className={inputClass}
                  placeholder="e.g. 50"
                />
              </FormField>
            ) : null}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Items"
        description="Pick products from the sales catalogue (including hidden products), set quantity, rate and tax."
      >
        <ProformaItemsEditor
          items={items}
          onChange={setItems}
          error={fieldErrors.items}
          disabled={saving}
        />
      </SectionCard>

      <SectionCard title="Notes & terms">
        <div className="grid gap-3 md:grid-cols-2">
          <FormField label="Notes" htmlFor="proforma-notes" error={fieldErrors.notes}>
            <textarea
              id="proforma-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={saving}
              className={textareaClass}
            />
          </FormField>
          <FormField label="Terms" htmlFor="proforma-terms" error={fieldErrors.terms}>
            <textarea
              id="proforma-terms"
              value={terms}
              onChange={(event) => setTerms(event.target.value)}
              disabled={saving}
              className={textareaClass}
            />
          </FormField>
        </div>
      </SectionCard>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {missingHint ? (
          <p id="proforma-save-hint" className="text-xs text-muted">
            {missingHint}
          </p>
        ) : null}
        <Button
          type="submit"
          loading={saving}
          disabled={!customerId || items.length === 0}
          disabledReason={missingHint ?? undefined}
          aria-describedby={missingHint ? "proforma-save-hint" : undefined}
          icon={<SaveIcon className="h-4 w-4 shrink-0" />}
        >
          {mode === "create" ? "Create draft" : "Save draft"}
        </Button>
      </div>
    </form>
  );
}
