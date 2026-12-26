import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiPatch, apiPost, newIdempotencyKey, parseFieldErrors } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  blankCustomerFormValues,
  customerCreatePayload,
  customerFormValuesFrom,
  customerUpdatePayload,
  fetchAssignableExecutives,
  hasTermsFieldError,
  validateCustomerForm,
  CUSTOMER_FIELDS,
  type CustomerFormValues,
} from "../lib/customers";
import type { Customer, CustomerCreateResult } from "../lib/types";
import { ContactsFields, PreferredTransportField } from "./ContactsFields";
import { FormDisclosure } from "./Disclosure";
import { FormDrawer } from "./FormDrawer";
import {
  CheckboxField,
  FormField,
  inputClass,
  selectClass,
  textareaClass,
} from "./FormField";
import { PlusIcon, SaveIcon } from "./Icons";
import { InlineLoadError } from "./States";
import { useToast } from "./Toast";

interface CustomerFormDrawerProps {
  mode: "create" | "edit";
  /** Existing customer when `mode === "edit"`. */
  customer?: Customer;
  onClose: () => void;
  onCreated?: (created: CustomerCreateResult) => void;
  onSaved?: () => void;
}

/** Shared New-customer / Edit-customer drawer (same fields, validation and payload rules). */
export function CustomerFormDrawer({
  mode,
  customer,
  onClose,
  onCreated,
  onSaved,
}: CustomerFormDrawerProps) {
  const isEdit = mode === "edit";
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canAssign = hasPermission("customers.assign");
  const [idempotencyKey] = useState(newIdempotencyKey);
  const [values, setValues] = useState<CustomerFormValues>(() =>
    isEdit && customer ? customerFormValuesFrom(customer) : blankCustomerFormValues(),
  );
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);

  const executivesQuery = useQuery({
    queryKey: ["assignable-executives"],
    queryFn: ({ signal }) => fetchAssignableExecutives(signal),
    enabled: !isEdit && canAssign,
    staleTime: 60_000,
  });
  const executives = executivesQuery.data ?? [];

  const idPrefix = isEdit ? "customer-edit" : "customer";
  const update = <K extends keyof CustomerFormValues>(key: K, value: CustomerFormValues[K]) =>
    setValues((previous) => ({ ...previous, [key]: value }));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const { fieldErrors: localErrors, contacts } = validateCustomerForm(values);
    if (Object.keys(localErrors).length > 0) {
      if (hasTermsFieldError(localErrors)) setTermsOpen(true);
      setFieldErrors(localErrors);
      return;
    }

    if (isEdit) {
      if (!customer) return;
      const payload = customerUpdatePayload(values, contacts, customer);
      if (Object.keys(payload).length === 0) {
        toast.show("No changes to save", "info");
        onSaved?.();
        return;
      }
      setSaving(true);
      try {
        await apiPatch<Customer>(`/customers/${customer.id}`, payload);
        toast.show("Customer saved");
        onSaved?.();
      } catch (err) {
        const parsed = parseFieldErrors(err, CUSTOMER_FIELDS);
        if (hasTermsFieldError(parsed.fieldErrors)) setTermsOpen(true);
        setFieldErrors(parsed.fieldErrors);
        setFormError(parsed.formError);
      } finally {
        setSaving(false);
      }
      return;
    }

    const payload = customerCreatePayload(values, contacts, canAssign);
    setSaving(true);
    try {
      const created = await apiPost<CustomerCreateResult>("/customers", payload, {
        headers: { "Idempotency-Key": idempotencyKey },
      });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      toast.show("Customer created");
      onCreated?.(created);
    } catch (err) {
      const parsed = parseFieldErrors(err, CUSTOMER_FIELDS);
      if (hasTermsFieldError(parsed.fieldErrors)) setTermsOpen(true);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  const legacyNotice =
    isEdit && customer
      ? (customer.contacts ?? []).length === 0
        ? customer.contactPerson
          ? `The legacy contact person “${customer.contactPerson}” was not migrated to structured contacts — enter contact 1 to save.`
          : "This older customer has no structured contacts saved — enter contact 1 to save."
        : null
      : undefined;

  return (
    <FormDrawer
      title={isEdit ? "Edit customer" : "New customer"}
      onClose={onClose}
      formId={isEdit ? "customer-edit-form" : "customer-create-form"}
      drawerId={isEdit ? undefined : "customer-create-drawer"}
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel={isEdit ? "Save customer" : "Create customer"}
      submitIcon={isEdit ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />}
    >
      <FormField label="Name" htmlFor={`${idPrefix}-name`} required error={fieldErrors.name}>
        <input
          id={`${idPrefix}-name`}
          value={values.name}
          maxLength={160}
          onChange={(event) => update("name", event.target.value)}
          className={inputClass}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Mobile" htmlFor={`${idPrefix}-mobile`} required error={fieldErrors.mobile}>
          <input
            id={`${idPrefix}-mobile`}
            type="tel"
            value={values.mobile}
            maxLength={20}
            onChange={(event) => update("mobile", event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Email" htmlFor={`${idPrefix}-email`} error={fieldErrors.email}>
          <input
            id={`${idPrefix}-email`}
            type="email"
            value={values.email}
            maxLength={190}
            onChange={(event) => update("email", event.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      <ContactsFields
        idPrefix={idPrefix}
        contact1={values.contact1}
        contact2={values.contact2}
        onChange1={(next) => update("contact1", next)}
        onChange2={(next) => update("contact2", next)}
        errors={{
          contact1: fieldErrors.contact1,
          contact2: fieldErrors.contact2,
          contacts: fieldErrors.contacts,
        }}
        legacyNotice={legacyNotice}
        disabled={saving}
      />
      <PreferredTransportField
        id={`${idPrefix}-preferred-transport`}
        value={values.preferredTransportId}
        onChange={(next) => update("preferredTransportId", next)}
        current={isEdit ? customer?.preferredTransport : undefined}
        error={fieldErrors.preferredTransportId}
        disabled={saving}
      />
      <FormField
        label="Billing address"
        htmlFor={`${idPrefix}-address`}
        required
        error={fieldErrors.billingAddress}
      >
        <textarea
          id={`${idPrefix}-address`}
          value={values.billingAddress}
          maxLength={4000}
          onChange={(event) => update("billingAddress", event.target.value)}
          className={textareaClass}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="GSTIN" htmlFor={`${idPrefix}-gstin`} error={fieldErrors.gstin}>
          <input
            id={`${idPrefix}-gstin`}
            value={values.gstin}
            maxLength={20}
            onChange={(event) => update("gstin", event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="PAN" htmlFor={`${idPrefix}-pan`} error={fieldErrors.pan}>
          <input
            id={`${idPrefix}-pan`}
            value={values.pan}
            maxLength={20}
            onChange={(event) => update("pan", event.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      {!isEdit && canAssign ? (
        <div>
          <FormField
            label="Assigned executive"
            htmlFor="customer-owner"
            hint="Leave unassigned or bind the customer to an active sales executive."
            error={fieldErrors.ownerId}
          >
            <select
              id="customer-owner"
              value={values.ownerId}
              onChange={(event) => update("ownerId", event.target.value)}
              disabled={saving || executivesQuery.isLoading}
              className={selectClass}
            >
              <option value="">Unassigned</option>
              {executives.map((executive) => (
                <option key={executive.id} value={executive.id}>
                  {executive.name}
                </option>
              ))}
            </select>
          </FormField>
          {executivesQuery.isError ? (
            <InlineLoadError
              className="mt-1"
              message="Couldn't load sales executives."
              onRetry={() => void executivesQuery.refetch()}
            />
          ) : null}
        </div>
      ) : null}
      <FormDisclosure
        id={`${idPrefix}-terms-panel`}
        title="Billing terms & notes"
        hint={
          isEdit
            ? "Dispatch rule, advance %, credit limit, credit days, notes and active status"
            : "Dispatch rule, advance %, credit limit, credit days and notes"
        }
        open={termsOpen}
        onToggle={() => setTermsOpen((value) => !value)}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Dispatch rule" htmlFor={`${idPrefix}-rule`} error={fieldErrors.dispatchRule}>
            <select
              id={`${idPrefix}-rule`}
              value={values.dispatchRule}
              onChange={(event) => update("dispatchRule", event.target.value as CustomerFormValues["dispatchRule"])}
              className={selectClass}
            >
              <option value="ADVANCE">ADVANCE</option>
              <option value="FULL">FULL</option>
              <option value="CREDIT">CREDIT</option>
            </select>
          </FormField>
          {values.dispatchRule === "ADVANCE" ? (
            <FormField
              label="Advance % default"
              htmlFor={`${idPrefix}-advance`}
              hint="Optional default advance % when rule is ADVANCE"
              error={fieldErrors.advancePctDefault}
            >
              <input
                id={`${idPrefix}-advance`}
                type="text"
                inputMode="decimal"
                value={values.advancePctDefault}
                onChange={(event) => update("advancePctDefault", event.target.value)}
                className={inputClass}
                placeholder="e.g. 50"
              />
            </FormField>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Credit limit (₹)" htmlFor={`${idPrefix}-credit-limit`} error={fieldErrors.creditLimit}>
            <input
              id={`${idPrefix}-credit-limit`}
              type="text"
              inputMode="decimal"
              value={values.creditLimit}
              onChange={(event) => update("creditLimit", event.target.value)}
              className={inputClass}
              placeholder="e.g. 100000"
            />
          </FormField>
          <FormField label="Credit days" htmlFor={`${idPrefix}-credit-days`} error={fieldErrors.creditDays}>
            <input
              id={`${idPrefix}-credit-days`}
              type="number"
              min={0}
              step={1}
              value={values.creditDays}
              onChange={(event) => update("creditDays", event.target.value)}
              className={inputClass}
            />
          </FormField>
        </div>
        <FormField label="Notes" htmlFor={`${idPrefix}-notes`} error={fieldErrors.notes}>
          <textarea
            id={`${idPrefix}-notes`}
            value={values.notes}
            maxLength={4000}
            onChange={(event) => update("notes", event.target.value)}
            className={textareaClass}
          />
        </FormField>
        {isEdit ? (
          <CheckboxField
            label="Active customer"
            checked={values.isActive}
            onChange={(checked) => update("isActive", checked)}
            hint="Uncheck to make this customer inactive."
          />
        ) : null}
      </FormDisclosure>
    </FormDrawer>
  );
}
