import { useQuery } from "@tanstack/react-query";
import { fetchTransporters, type ContactDraft } from "../lib/customers";
import type { TransporterRef } from "../lib/types";
import { FieldError } from "./ErrorBanner";
import { FormField, inputClass, selectClass } from "./FormField";

interface ContactsFieldsProps {
  idPrefix: string;
  contact1: ContactDraft;
  contact2: ContactDraft;
  onChange1: (next: ContactDraft) => void;
  onChange2: (next: ContactDraft) => void;
  errors: { contact1?: string; contact2?: string; contacts?: string };
  legacyNotice?: string | null;
  disabled?: boolean;
}

function ContactRow({
  idPrefix,
  index,
  draft,
  onChange,
  required,
  disabled,
}: {
  idPrefix: string;
  index: 1 | 2;
  draft: ContactDraft;
  onChange: (next: ContactDraft) => void;
  required: boolean;
  disabled?: boolean;
}) {
  const base = `${idPrefix}-contact${index}`;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField
        label={`Contact ${index} name`}
        htmlFor={`${base}-name`}
        required={required}
      >
        <input
          id={`${base}-name`}
          value={draft.name}
          maxLength={120}
          disabled={disabled}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          className={inputClass}
        />
      </FormField>
      <FormField
        label={`Contact ${index} mobile`}
        htmlFor={`${base}-mobile`}
        required={required}
      >
        <input
          id={`${base}-mobile`}
          type="tel"
          value={draft.mobile}
          maxLength={24}
          disabled={disabled}
          onChange={(event) => onChange({ ...draft, mobile: event.target.value })}
          className={inputClass}
        />
      </FormField>
      <FormField
        label={`Contact ${index} email`}
        htmlFor={`${base}-email`}
        className="sm:col-span-2"
      >
        <input
          id={`${base}-email`}
          type="email"
          value={draft.email}
          maxLength={190}
          disabled={disabled}
          onChange={(event) => onChange({ ...draft, email: event.target.value })}
          className={inputClass}
        />
      </FormField>
    </div>
  );
}

/** Two contact-person slots (contact 1 primary, contact 2 optional). */
export function ContactsFields({
  idPrefix,
  contact1,
  contact2,
  onChange1,
  onChange2,
  errors,
  legacyNotice,
  disabled,
}: ContactsFieldsProps) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-control border border-border bg-surface-2/50 p-3">
      <legend className="px-1 font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
        Contact persons
      </legend>
      {legacyNotice ? (
        <p
          role="note"
          className="rounded-control border border-warning/40 bg-warning-soft px-3 py-2 text-xs leading-relaxed text-ink"
        >
          {legacyNotice}
        </p>
      ) : null}
      {errors.contacts ? <FieldError>{errors.contacts}</FieldError> : null}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-medium text-ink">Contact 1</p>
          <span className="font-mono text-[10px] tracking-[0.08em] text-muted uppercase">Primary</span>
        </div>
        <ContactRow
          idPrefix={idPrefix}
          index={1}
          draft={contact1}
          onChange={onChange1}
          required
          disabled={disabled}
        />
        {errors.contact1 ? <FieldError>{errors.contact1}</FieldError> : null}
      </div>
      <div className="flex flex-col gap-1 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-medium text-ink">Contact 2</p>
          <span className="font-mono text-[10px] tracking-[0.08em] text-muted uppercase">Optional</span>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          Leave blank if not needed. If any field is filled, name and mobile are required.
        </p>
        <ContactRow
          idPrefix={idPrefix}
          index={2}
          draft={contact2}
          onChange={onChange2}
          required={false}
          disabled={disabled}
        />
        {errors.contact2 ? <FieldError>{errors.contact2}</FieldError> : null}
      </div>
    </fieldset>
  );
}

interface PreferredTransportFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Existing preferred transport when editing (may be inactive). */
  current?: TransporterRef | null;
  error?: string;
  disabled?: boolean;
}

/** Preferred-transport picker fed by active transporters, keeping an inactive current value selectable. */
export function PreferredTransportField({
  id,
  value,
  onChange,
  current,
  error,
  disabled,
}: PreferredTransportFieldProps) {
  const query = useQuery({
    queryKey: ["transporters", "active"],
    queryFn: ({ signal }) => fetchTransporters({ activeOnly: true }, signal),
    staleTime: 60_000,
  });
  const active = query.data ?? [];
  const currentListed = current ? active.some((transporter) => transporter.id === current.id) : true;
  const showCurrent = Boolean(current && !currentListed);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <FormField
        label="Preferred transport"
        htmlFor={id}
        hint="Prefills the transporter when dispatching this customer's PIs."
        error={error}
      >
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled || query.isLoading}
          className={selectClass}
        >
          <option value="">{query.isLoading ? "Loading transporters…" : "None"}</option>
          {showCurrent && current ? (
            <option value={current.id}>
              {current.name}
              {query.isLoading ? "" : " (inactive)"}
            </option>
          ) : null}
          {active.map((transporter) => (
            <option key={transporter.id} value={transporter.id}>
              {transporter.name}
            </option>
          ))}
        </select>
      </FormField>
      {query.isError ? (
        <p className="text-xs text-danger">
          Couldn&apos;t load transporters.{" "}
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="cursor-pointer underline"
          >
            Retry
          </button>
        </p>
      ) : null}
    </div>
  );
}
