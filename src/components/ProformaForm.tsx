import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiPatch, apiPost, fetchAllPages, newIdempotencyKey, parseFieldErrors } from "../lib/api";
import { customerOptionLabel } from "../lib/customers";
import type {
  CustomerListItem,
  DispatchRule,
  ProformaDetail,
  ProformaCreateInput,
  ProformaUpdateInput,
} from "../lib/types";
import {
  blankItemDraft,
  draftFromDetailItem,
  proformaTermsPayload,
  validateProformaTerms,
  type ProformaItemDraft,
} from "../lib/proformaItems";
import { Button } from "./Button";
import { ErrorBanner } from "./ErrorBanner";
import { FormField, inputClass, selectClass, textareaClass } from "./FormField";
import { SectionCard } from "./GlassCard";
import { SaveIcon } from "./Icons";
import { ProformaItemsEditor } from "./ProformaItemsEditor";
import { InlineLoadError } from "./States";
import { useToast } from "./Toast";

const KNOWN_FIELDS = new Set([
  "customerId",
  "dispatchRule",
  "requiredAdvancePct",
  "notes",
  "terms",
  "items",
]);

const RULE_OPTIONS: DispatchRule[] = ["FULL", "ADVANCE", "CREDIT"];

interface ProformaFormProps {
  mode: "create" | "edit";
  initial?: ProformaDetail;
}

/** Dispatch rule + conditional Advance % fields shared by the PI form and Revise drawer. */
export function ProformaDispatchFields({
  idPrefix,
  dispatchRule,
  requiredAdvancePct,
  fieldErrors,
  onRuleChange,
  onAdvanceChange,
  disabled = false,
  advancePlaceholder,
}: {
  idPrefix: string;
  dispatchRule: DispatchRule;
  requiredAdvancePct: string;
  fieldErrors: Record<string, string>;
  onRuleChange: (rule: DispatchRule) => void;
  onAdvanceChange: (value: string) => void;
  disabled?: boolean;
  advancePlaceholder?: string;
}) {
  return (
    <>
      <FormField label="Dispatch rule" htmlFor={`${idPrefix}-rule`} error={fieldErrors.dispatchRule}>
        <select
          id={`${idPrefix}-rule`}
          value={dispatchRule}
          onChange={(event) => onRuleChange(event.target.value as DispatchRule)}
          disabled={disabled}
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
          htmlFor={`${idPrefix}-advance`}
          required
          error={fieldErrors.requiredAdvancePct}
          hint="Required when the rule is ADVANCE (0 < pct ≤ 100)."
        >
          <input
            id={`${idPrefix}-advance`}
            type="text"
            inputMode="decimal"
            value={requiredAdvancePct}
            onChange={(event) => onAdvanceChange(event.target.value)}
            disabled={disabled}
            className={inputClass}
            placeholder={advancePlaceholder}
          />
        </FormField>
      ) : null}
    </>
  );
}

/** Notes and Terms textareas shared by the PI form and Revise drawer. */
export function ProformaNotesTermsFields({
  idPrefix,
  notes,
  terms,
  fieldErrors,
  onNotesChange,
  onTermsChange,
  disabled = false,
}: {
  idPrefix: string;
  notes: string;
  terms: string;
  fieldErrors: Record<string, string>;
  onNotesChange: (value: string) => void;
  onTermsChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <FormField label="Notes" htmlFor={`${idPrefix}-notes`} error={fieldErrors.notes}>
        <textarea
          id={`${idPrefix}-notes`}
          value={notes}
          onChange={(event) => onNotesChange(event.target.value)}
          disabled={disabled}
          className={textareaClass}
        />
      </FormField>
      <FormField label="Terms" htmlFor={`${idPrefix}-terms`} error={fieldErrors.terms}>
        <textarea
          id={`${idPrefix}-terms`}
          value={terms}
          onChange={(event) => onTermsChange(event.target.value)}
          disabled={disabled}
          className={textareaClass}
        />
      </FormField>
    </>
  );
}

export function ProformaForm({ mode, initial }: ProformaFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [idempotencyKey] = useState(newIdempotencyKey);

  const customersQuery = useQuery({
    queryKey: ["customers", "options"],
    queryFn: ({ signal }) => fetchAllPages<CustomerListItem>("/customers", signal),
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

    const localErrors = validateProformaTerms(dispatchRule, requiredAdvancePct, items);
    if (!customerId) localErrors.customerId = "Choose a customer.";

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError("Please fix the highlighted fields.");
      return;
    }

    const shared = {
      customerId: customerId.trim(),
      ...proformaTermsPayload({ dispatchRule, requiredAdvancePct, notes, terms, items }),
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
              <InlineLoadError
                className="mt-1"
                message="Couldn't load customers."
                onRetry={() => void customersQuery.refetch()}
              />
            ) : null}
          </FormField>

          <div className="flex min-w-0 flex-col gap-3">
            <ProformaDispatchFields
              idPrefix="proforma"
              dispatchRule={dispatchRule}
              requiredAdvancePct={requiredAdvancePct}
              fieldErrors={fieldErrors}
              onRuleChange={handleRuleChange}
              onAdvanceChange={setRequiredAdvancePct}
              disabled={saving}
              advancePlaceholder="e.g. 50"
            />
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
          <ProformaNotesTermsFields
            idPrefix="proforma"
            notes={notes}
            terms={terms}
            fieldErrors={fieldErrors}
            onNotesChange={setNotes}
            onTermsChange={setTerms}
            disabled={saving}
          />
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
