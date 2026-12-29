import { useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage, apiGet, apiPatch, parseFieldErrors } from "../lib/api";
import type { SettingsData } from "../lib/types";
import { Button } from "../components/Button";
import { ErrorBanner } from "../components/ErrorBanner";
import { SectionCard } from "../components/GlassCard";
import { FormField, IconInput, inputClass } from "../components/FormField";
import { HashIcon, SaveIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { LoadingSkeleton, QueryErrorState } from "../components/States";
import { useToast } from "../components/Toast";

const PAYMENTS_SUBTITLE =
  "UPI and bank-transfer configuration for invoices and the payment page.";

type BankField = "bankName" | "accountName" | "accountNumber" | "ifsc" | "branch";

interface PaymentsFormState {
  payment: { upiVpa: string; payeeName: string; upiNoteTemplate: string };
  company: SettingsData["company"];
}

function fromSettings(data: SettingsData): PaymentsFormState {
  return {
    payment: {
      upiVpa: data.payment.upiVpa ?? "",
      payeeName: data.payment.payeeName ?? "",
      upiNoteTemplate: data.payment.upiNoteTemplate ?? "",
    },
    company: { ...data.company },
  };
}

export function PaymentsSettingsPage() {
  const query = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => apiGet<SettingsData>("/settings", signal),
  });

  if (query.isLoading) {
    return (
      <div>
        <PageHeader title="Payments" subtitle={PAYMENTS_SUBTITLE} />
        <LoadingSkeleton label="Loading payment settings…" />
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div>
        <PageHeader title="Payments" subtitle={PAYMENTS_SUBTITLE} />
        {query.isError ? (
          <QueryErrorState
            title="Couldn't load payment settings"
            error={query.error}
            permission="settings.manage"
            onRetry={() => void query.refetch()}
          />
        ) : (
          <p className="text-sm text-muted">No settings were returned.</p>
        )}
      </div>
    );
  }

  return <PaymentsForm initial={query.data} />;
}

function PaymentsForm({ initial }: { initial: SettingsData }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<PaymentsFormState>(() => fromSettings(initial));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const setPayment = (key: keyof PaymentsFormState["payment"], value: string) =>
    setForm((previous) => ({ ...previous, payment: { ...previous.payment, [key]: value } }));
  const setBank = (key: BankField, value: string) =>
    setForm((previous) => ({ ...previous, company: { ...previous.company, [key]: value } }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const company = { ...form.company };
    for (const key of Object.keys(company) as (keyof typeof company)[]) company[key] = company[key].trim();

    const payment: { upiVpa: string; payeeName: string; upiNoteTemplate?: string } = {
      upiVpa: form.payment.upiVpa.trim(),
      payeeName: form.payment.payeeName.trim(),
    };
    const noteTemplate = form.payment.upiNoteTemplate.trim();
    if (noteTemplate) payment.upiNoteTemplate = noteTemplate;

    setSaving(true);
    try {
      // The settings API replaces whole groups, so send the full company object
      // (loaded above, bank fields edited) alongside the payment group.
      const saved = await apiPatch<SettingsData>("/settings", { company, payment });
      queryClient.setQueryData(["settings"], saved);
      setForm(fromSettings(saved));
      setFieldErrors({});
      toast.show("Payment settings saved");
    } catch (err) {
      const parsed = parseFieldErrors(err, undefined, {
        fixHint: (error) => `${apiErrorMessage(error)} — fix the highlighted fields.`,
      });
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  }

  const input = (
    id: string,
    label: string,
    path: string,
    value: string,
    onChange: (value: string) => void,
    options?: { hint?: string; icon?: ReactNode },
  ) => {
    const common = {
      id,
      type: "text",
      value,
      onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
    };
    return (
      <FormField label={label} htmlFor={id} hint={options?.hint} error={fieldErrors[path]}>
        {options?.icon ? (
          <IconInput {...common} icon={options.icon} />
        ) : (
          <input {...common} className={inputClass} />
        )}
      </FormField>
    );
  };

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle={PAYMENTS_SUBTITLE}
        actions={
          <Button
            type="submit"
            form="payments-form"
            loading={saving}
            icon={<SaveIcon className="h-4 w-4 shrink-0" />}
          >
            Save payment settings
          </Button>
        }
      />

      {formError ? <ErrorBanner className="mb-4 px-3.5 py-2.5">{formError}</ErrorBanner> : null}

      <form id="payments-form" onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        <Section
          title="Payments"
          description="UPI and bank-transfer details shown on proforma invoices and the payment page. Leave bank fields blank to hide them."
        >
          {input("settings-payment-vpa", "UPI VPA", "payment.upiVpa", form.payment.upiVpa, (v) => setPayment("upiVpa", v))}
          {input("settings-payment-payee", "Payee name", "payment.payeeName", form.payment.payeeName, (v) => setPayment("payeeName", v))}
          {input(
            "settings-payment-note",
            "UPI note template",
            "payment.upiNoteTemplate",
            form.payment.upiNoteTemplate,
            (v) => setPayment("upiNoteTemplate", v),
            { hint: "Optional transaction note for UPI payments." },
          )}
          <p className="text-sm font-semibold text-ink sm:col-span-2">Bank transfer (RTGS/NEFT)</p>
          {input("settings-company-account-name", "Account name", "company.accountName", form.company.accountName, (v) => setBank("accountName", v), {
            hint: "Name on the bank account",
          })}
          {input("settings-company-bank-name", "Bank name", "company.bankName", form.company.bankName, (v) => setBank("bankName", v))}
          {input("settings-company-account-number", "Account number", "company.accountNumber", form.company.accountNumber, (v) => setBank("accountNumber", v), {
            hint: "9–18 digits",
            icon: <HashIcon className="h-4 w-4" />,
          })}
          {input("settings-company-ifsc", "IFSC", "company.ifsc", form.company.ifsc, (v) => setBank("ifsc", v.toUpperCase()), {
            hint: "e.g. SBIN0123456",
            icon: <HashIcon className="h-4 w-4" />,
          })}
          {input("settings-company-branch", "Branch", "company.branch", form.company.branch, (v) => setBank("branch", v))}
        </Section>
      </form>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <SectionCard title={title} description={description} headerBorder={false}>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </SectionCard>
  );
}
