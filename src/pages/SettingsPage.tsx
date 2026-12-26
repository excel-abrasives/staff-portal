import { useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage, apiGet, apiPatch, apiPost, parseFieldErrors } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { SettingsData, Transporter } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ErrorBanner, FieldError } from "../components/ErrorBanner";
import { SectionCard } from "../components/GlassCard";
import { FormField, IconInput, inputClass, textareaClass } from "../components/FormField";
import {
  GlobeIcon,
  HashIcon,
  LinkIcon,
  MailIcon,
  MinusIcon,
  PercentIcon,
  PhoneIcon,
  PlusIcon,
  SaveIcon,
  TagIcon,
  TruckIcon,
} from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";
import { useToast } from "../components/Toast";

interface SettingsFormState {
  company: SettingsData["company"];
  contact: SettingsData["contact"];
  socials: { instagram: string; linkedin: string; youtube: string; facebook: string };
  analyticsBase: Record<string, unknown>;
  ga4Id: string;
  enquiryRecipients: string[];
  payment: { upiVpa: string; payeeName: string; upiNoteTemplate: string };
  piNumbering: { format: string; fyStartMonth: string; seqPadding: string };
  taxDefaults: { defaultGstPct: string; stateCode: string };
}

function fromSettings(data: SettingsData): SettingsFormState {
  return {
    company: { ...data.company },
    contact: { ...data.contact },
    socials: {
      instagram: data.socials.instagram ?? "",
      linkedin: data.socials.linkedin ?? "",
      youtube: data.socials.youtube ?? "",
      facebook: data.socials.facebook ?? "",
    },
    analyticsBase: { ...data.analytics },
    ga4Id: typeof data.analytics.ga4Id === "string" ? data.analytics.ga4Id : "",
    enquiryRecipients: data.enquiryRecipients.length > 0 ? [...data.enquiryRecipients] : [""],
    payment: {
      upiVpa: data.payment.upiVpa ?? "",
      payeeName: data.payment.payeeName ?? "",
      upiNoteTemplate: data.payment.upiNoteTemplate ?? "",
    },
    piNumbering: {
      format: data.piNumbering.format ?? "",
      fyStartMonth: String(data.piNumbering.fyStartMonth ?? 4),
      seqPadding: String(data.piNumbering.seqPadding ?? 4),
    },
    taxDefaults: {
      defaultGstPct: String(data.taxDefaults.defaultGstPct ?? 0),
      stateCode: data.taxDefaults.stateCode ?? "",
    },
  };
}

const SETTINGS_SUBTITLE = "Company details, contact information, payment, PI numbering, tax defaults and transporters.";

export function SettingsPage() {
  const query = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => apiGet<SettingsData>("/settings", signal),
  });

  if (query.isLoading) {
    return (
      <div>
        <PageHeader title="Settings" subtitle={SETTINGS_SUBTITLE} />
        <LoadingSkeleton label="Loading settings…" />
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div>
        <PageHeader title="Settings" subtitle={SETTINGS_SUBTITLE} />
        {query.isError ? (
          <QueryErrorState
            title="Couldn't load settings"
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

  return <SettingsForm initial={query.data} />;
}

function SettingsForm({ initial }: { initial: SettingsData }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<SettingsFormState>(() => fromSettings(initial));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const setCompany = (key: keyof SettingsFormState["company"], value: string) =>
    setForm((previous) => ({ ...previous, company: { ...previous.company, [key]: value } }));
  const setContact = (key: keyof SettingsFormState["contact"], value: string) =>
    setForm((previous) => ({ ...previous, contact: { ...previous.contact, [key]: value } }));
  const setSocial = (key: keyof SettingsFormState["socials"], value: string) =>
    setForm((previous) => ({ ...previous, socials: { ...previous.socials, [key]: value } }));
  const setPayment = (key: keyof SettingsFormState["payment"], value: string) =>
    setForm((previous) => ({ ...previous, payment: { ...previous.payment, [key]: value } }));
  const setPiNumbering = (key: keyof SettingsFormState["piNumbering"], value: string) =>
    setForm((previous) => ({ ...previous, piNumbering: { ...previous.piNumbering, [key]: value } }));
  const setTaxDefaults = (key: keyof SettingsFormState["taxDefaults"], value: string) =>
    setForm((previous) => ({ ...previous, taxDefaults: { ...previous.taxDefaults, [key]: value } }));

  const recipientErrors = Object.entries(fieldErrors)
    .filter(([key]) => key === "enquiryRecipients" || key.startsWith("enquiryRecipients."))
    .map(([, message]) => message);
  const recipientError = recipientErrors.length > 0 ? [...new Set(recipientErrors)].join("; ") : undefined;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const errors: Record<string, string> = {};

    const fyStartMonth = Number(form.piNumbering.fyStartMonth);
    if (!Number.isInteger(fyStartMonth) || fyStartMonth < 1 || fyStartMonth > 12) {
      errors["piNumbering.fyStartMonth"] = "Enter a whole number from 1 to 12";
    }
    const seqPadding = Number(form.piNumbering.seqPadding);
    if (!Number.isInteger(seqPadding) || seqPadding < 1 || seqPadding > 6) {
      errors["piNumbering.seqPadding"] = "Enter a whole number from 1 to 6";
    }
    const defaultGstPct = Number(form.taxDefaults.defaultGstPct);
    if (!Number.isFinite(defaultGstPct) || defaultGstPct < 0 || defaultGstPct > 100) {
      errors["taxDefaults.defaultGstPct"] = "Enter a percentage from 0 to 100";
    }
    const recipients = form.enquiryRecipients.map((value) => value.trim());
    if (recipients.length === 0) {
      errors["enquiryRecipients"] = "At least one recipient is required";
    } else if (recipients.some((value) => value === "")) {
      errors["enquiryRecipients"] = "Enter an email address or remove the blank recipient";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError("Please fix the highlighted fields.");
      return;
    }

    const company = { ...form.company };
    for (const key of Object.keys(company) as (keyof typeof company)[]) company[key] = company[key].trim();
    const contact = { ...form.contact };
    for (const key of Object.keys(contact) as (keyof typeof contact)[]) contact[key] = contact[key].trim();

    const socials: Record<string, string> = {};
    for (const key of ["instagram", "linkedin", "youtube", "facebook"] as const) {
      const value = form.socials[key].trim();
      if (value) socials[key] = value;
    }

    const analytics: Record<string, unknown> = { ...form.analyticsBase };
    const ga4Id = form.ga4Id.trim();
    if (ga4Id) analytics.ga4Id = ga4Id;
    else delete analytics.ga4Id;

    const payment: { upiVpa: string; payeeName: string; upiNoteTemplate?: string } = {
      upiVpa: form.payment.upiVpa.trim(),
      payeeName: form.payment.payeeName.trim(),
    };
    const noteTemplate = form.payment.upiNoteTemplate.trim();
    if (noteTemplate) payment.upiNoteTemplate = noteTemplate;

    const payload = {
      company,
      contact,
      socials,
      analytics,
      enquiryRecipients: recipients,
      payment,
      piNumbering: {
        format: form.piNumbering.format.trim(),
        fyStartMonth,
        seqPadding,
      },
      taxDefaults: {
        defaultGstPct,
        stateCode: form.taxDefaults.stateCode.trim(),
      },
    };

    setSaving(true);
    try {
      const saved = await apiPatch<SettingsData>("/settings", payload);
      queryClient.setQueryData(["settings"], saved);
      setForm(fromSettings(saved));
      setFieldErrors({});
      toast.show("Settings saved");
    } catch (err) {
      const parsed = parseFieldErrors(err, undefined, {
        fixHint: (error) => `${apiErrorMessage(error)} — fix the highlighted fields.`,
      });
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  const input = (
    id: string,
    label: string,
    path: string,
    value: string,
    onChange: (value: string) => void,
    options?: {
      type?: string;
      hint?: string;
      required?: boolean;
      min?: number;
      max?: number;
      step?: string;
      icon?: ReactNode;
    },
  ) => {
    const common = {
      id,
      type: options?.type ?? "text",
      value,
      min: options?.min,
      max: options?.max,
      step: options?.step,
      onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
    };
    return (
      <FormField label={label} htmlFor={id} hint={options?.hint} required={options?.required} error={fieldErrors[path]}>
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
        title="Settings"
        subtitle={SETTINGS_SUBTITLE}
        actions={
          <Button
            type="submit"
            form="settings-form"
            loading={saving}
            icon={<SaveIcon className="h-4 w-4 shrink-0" />}
          >
            Save settings
          </Button>
        }
      />

      {formError ? <ErrorBanner className="mb-4 px-3.5 py-2.5">{formError}</ErrorBanner> : null}

      <form id="settings-form" onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        <Section title="Company">
          {input("settings-company-name", "Company name", "company.name", form.company.name, (v) => setCompany("name", v))}
          {input("settings-company-legal", "Legal name", "company.legalName", form.company.legalName, (v) => setCompany("legalName", v))}
          {input("settings-company-tagline", "Tagline", "company.tagline", form.company.tagline, (v) => setCompany("tagline", v), { required: true })}
          <FormField label="Description" htmlFor="settings-company-description" error={fieldErrors["company.description"]} className="sm:col-span-2">
            <textarea
              id="settings-company-description"
              value={form.company.description}
              onChange={(event) => setCompany("description", event.target.value)}
              className={textareaClass}
            />
          </FormField>
          {input("settings-company-address", "Address", "company.address", form.company.address, (v) => setCompany("address", v))}
          {input("settings-company-phone", "Phone", "company.phone", form.company.phone, (v) => setCompany("phone", v), {
            icon: <PhoneIcon className="h-4 w-4" />,
          })}
          {input("settings-company-email", "Email", "company.email", form.company.email, (v) => setCompany("email", v), {
            icon: <MailIcon className="h-4 w-4" />,
          })}
          {input("settings-company-gstin", "GSTIN", "company.gstin", form.company.gstin, (v) => setCompany("gstin", v), {
            icon: <TagIcon className="h-4 w-4" />,
          })}
          {input("settings-company-website", "Website", "company.website", form.company.website, (v) => setCompany("website", v), {
            icon: <GlobeIcon className="h-4 w-4" />,
          })}
        </Section>

        <Section title="Contact">
          {input("settings-contact-phone", "Phone", "contact.phone", form.contact.phone, (v) => setContact("phone", v), {
            icon: <PhoneIcon className="h-4 w-4" />,
          })}
          {input(
            "settings-contact-whatsapp",
            "WhatsApp URL",
            "contact.whatsapp",
            form.contact.whatsapp,
            (v) => setContact("whatsapp", v),
            { hint: "Full URL, e.g. https://wa.me/919990345695", icon: <GlobeIcon className="h-4 w-4" /> },
          )}
          {input("settings-contact-email", "Email", "contact.email", form.contact.email, (v) => setContact("email", v), {
            icon: <MailIcon className="h-4 w-4" />,
          })}
          {input("settings-contact-hours", "Hours", "contact.hours", form.contact.hours, (v) => setContact("hours", v))}
          {input("settings-contact-line1", "Address line 1", "contact.addressLine1", form.contact.addressLine1, (v) => setContact("addressLine1", v))}
          {input("settings-contact-line2", "Address line 2", "contact.addressLine2", form.contact.addressLine2, (v) => setContact("addressLine2", v))}
          {input("settings-contact-region", "Region", "contact.region", form.contact.region, (v) => setContact("region", v))}
          {input("settings-contact-map", "Map query", "contact.mapQuery", form.contact.mapQuery, (v) => setContact("mapQuery", v))}
        </Section>

        <Section title="Socials" description="Optional profile URLs. Leave blank to omit a network.">
          {input("settings-social-instagram", "Instagram", "socials.instagram", form.socials.instagram, (v) => setSocial("instagram", v), {
            icon: <LinkIcon className="h-4 w-4" />,
          })}
          {input("settings-social-linkedin", "LinkedIn", "socials.linkedin", form.socials.linkedin, (v) => setSocial("linkedin", v), {
            icon: <LinkIcon className="h-4 w-4" />,
          })}
          {input("settings-social-youtube", "YouTube", "socials.youtube", form.socials.youtube, (v) => setSocial("youtube", v), {
            icon: <LinkIcon className="h-4 w-4" />,
          })}
          {input("settings-social-facebook", "Facebook", "socials.facebook", form.socials.facebook, (v) => setSocial("facebook", v), {
            icon: <LinkIcon className="h-4 w-4" />,
          })}
        </Section>

        <Section title="Analytics">
          {input(
            "settings-analytics-ga4",
            "GA4 measurement ID",
            "analytics.ga4Id",
            form.ga4Id,
            (v) => setForm((previous) => ({ ...previous, ga4Id: v })),
            { hint: "e.g. G-XXXXXXXXXX" },
          )}
        </Section>

        <SectionCard
          title="Enquiry recipients"
          description="New website enquiries are emailed to these addresses. At least one is required."
          headerBorder={false}
        >
          <div className="mt-4 flex flex-col gap-2">
            {form.enquiryRecipients.map((recipient, index) => (
              <div key={index} className="flex flex-wrap items-end gap-2">
                <div className="min-w-[220px] flex-1">
                  <FormField label={`Recipient ${index + 1}`} htmlFor={`settings-recipient-${index}`}>
                    <IconInput
                      id={`settings-recipient-${index}`}
                      type="email"
                      value={recipient}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          enquiryRecipients: previous.enquiryRecipients.map((value, itemIndex) =>
                            itemIndex === index ? event.target.value : value,
                          ),
                        }))
                      }
                      icon={<MailIcon className="h-4 w-4" />}
                    />
                  </FormField>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
                  disabled={form.enquiryRecipients.length <= 1}
                  disabledReason={
                    form.enquiryRecipients.length <= 1 ? "At least one recipient is required" : undefined
                  }
                  aria-describedby={
                    form.enquiryRecipients.length <= 1 ? "settings-recipient-min-hint" : undefined
                  }
                  onClick={() =>
                    setForm((previous) => ({
                      ...previous,
                      enquiryRecipients: previous.enquiryRecipients.filter((_, itemIndex) => itemIndex !== index),
                    }))
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
            {form.enquiryRecipients.length <= 1 ? (
              <p id="settings-recipient-min-hint" className="text-xs text-muted">
                At least one recipient is required.
              </p>
            ) : null}
            {recipientError ? <FieldError>{recipientError}</FieldError> : null}
            <div>
              <Button
                variant="secondary"
                size="sm"
                icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                onClick={() =>
                  setForm((previous) => ({
                    ...previous,
                    enquiryRecipients: [...previous.enquiryRecipients, ""],
                  }))
                }
              >
                Add recipient
              </Button>
            </div>
          </div>
        </SectionCard>

        <Section title="Payment">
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
        </Section>

        <Section title="PI numbering">
          {input(
            "settings-pi-format",
            "Format",
            "piNumbering.format",
            form.piNumbering.format,
            (v) => setPiNumbering("format", v),
            { required: true, hint: "e.g. EA/PI/{FY}/{SEQ}" },
          )}
          {input(
            "settings-pi-fy-month",
            "FY start month",
            "piNumbering.fyStartMonth",
            form.piNumbering.fyStartMonth,
            (v) => setPiNumbering("fyStartMonth", v),
            {
              type: "number",
              min: 1,
              max: 12,
              required: true,
              hint: "1–12 (April = 4).",
              icon: <HashIcon className="h-4 w-4" />,
            },
          )}
          {input(
            "settings-pi-padding",
            "Sequence padding",
            "piNumbering.seqPadding",
            form.piNumbering.seqPadding,
            (v) => setPiNumbering("seqPadding", v),
            {
              type: "number",
              min: 1,
              max: 6,
              required: true,
              hint: "1–6 digits.",
              icon: <HashIcon className="h-4 w-4" />,
            },
          )}
        </Section>

        <Section title="Tax defaults">
          {input(
            "settings-tax-gst",
            "Default GST %",
            "taxDefaults.defaultGstPct",
            form.taxDefaults.defaultGstPct,
            (v) => setTaxDefaults("defaultGstPct", v),
            { type: "number", min: 0, max: 100, step: "0.01", icon: <PercentIcon className="h-4 w-4" /> },
          )}
          {input("settings-tax-state", "State code", "taxDefaults.stateCode", form.taxDefaults.stateCode, (v) => setTaxDefaults("stateCode", v), {
            hint: "e.g. 06 for Haryana.",
            icon: <HashIcon className="h-4 w-4" />,
          })}
        </Section>

        <div className="flex justify-end">
          <Button
            type="submit"
            loading={saving}
            icon={<SaveIcon className="h-4 w-4 shrink-0" />}
          >
            Save settings
          </Button>
        </div>
      </form>

      <TransportersSection />
    </div>
  );
}

function transporterErrorMessage(err: unknown): string {
  const parsed = parseFieldErrors(err);
  return parsed.fieldErrors.name ?? parsed.formError ?? apiErrorMessage(err);
}

function TransportersSection() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission("settings.manage");
  const queryClient = useQueryClient();
  const toast = useToast();
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [toggleId, setToggleId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  const query = useQuery({
    queryKey: ["transporters", "all"],
    queryFn: ({ signal }) => apiGet<{ items: Transporter[] }>("/transporters", signal),
  });

  const transporters = [...(query.data?.items ?? [])].sort((left, right) =>
    left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
  );

  const permissionReason =
    "Managing transporters needs settings access — ask an administrator if you need it.";

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (adding || !canManage) return;
    const trimmed = newName.trim();
    setAddError(null);
    if (!trimmed) {
      setAddError("Enter a transporter name.");
      return;
    }
    setAdding(true);
    try {
      await apiPost<Transporter>("/transporters", { name: trimmed });
      await queryClient.invalidateQueries({ queryKey: ["transporters"] });
      setNewName("");
      toast.show("Transporter added");
    } catch (err) {
      setAddError(transporterErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (transporter: Transporter) => {
    setEditingId(transporter.id);
    setEditName(transporter.name);
    setEditError(null);
    setRowError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName("");
    setEditError(null);
  };

  const saveEdit = async (transporter: Transporter) => {
    if (editSaving || !canManage) return;
    const trimmed = editName.trim();
    setEditError(null);
    if (!trimmed) {
      setEditError("Enter a transporter name.");
      return;
    }
    if (trimmed === transporter.name) {
      cancelEdit();
      return;
    }
    setEditSaving(true);
    try {
      await apiPatch<Transporter>(`/transporters/${transporter.id}`, { name: trimmed });
      await queryClient.invalidateQueries({ queryKey: ["transporters"] });
      toast.show("Transporter renamed");
      cancelEdit();
    } catch (err) {
      setEditError(transporterErrorMessage(err));
    } finally {
      setEditSaving(false);
    }
  };

  const toggleActive = async (transporter: Transporter) => {
    if (toggleId || !canManage) return;
    setToggleId(transporter.id);
    setRowError(null);
    try {
      const nextActive = !transporter.isActive;
      await apiPatch<Transporter>(`/transporters/${transporter.id}`, { isActive: nextActive });
      await queryClient.invalidateQueries({ queryKey: ["transporters"] });
      toast.show(nextActive ? "Transporter activated" : "Transporter deactivated");
    } catch (err) {
      setRowError({ id: transporter.id, message: transporterErrorMessage(err) });
    } finally {
      setToggleId(null);
    }
  };

  return (
    <SectionCard
      title="Transporters"
      description="Transporters offered when marking dispatches. Deactivate instead of deleting — past dispatch records keep their transport name."
      className="mt-5"
    >
      {!canManage ? (
        <p id="transporters-permission-hint" className="mb-3 text-xs leading-relaxed text-muted">
          {permissionReason}
        </p>
      ) : null}

      <form onSubmit={handleAdd} className="mb-4 flex flex-wrap items-end gap-2" noValidate>
        <div className="min-w-[220px] flex-1">
          <FormField label="Add transporter" htmlFor="transporter-new-name" error={addError ?? undefined}>
            <IconInput
              id="transporter-new-name"
              type="text"
              value={newName}
              maxLength={120}
              disabled={adding || !canManage}
              onChange={(event) => setNewName(event.target.value)}
              icon={<TruckIcon className="h-4 w-4" />}
              placeholder="Transporter name"
            />
          </FormField>
        </div>
        <Button
          type="submit"
          icon={<PlusIcon className="h-4 w-4 shrink-0" />}
          loading={adding}
          disabled={!canManage}
          disabledReason={!canManage ? permissionReason : undefined}
          aria-describedby={!canManage ? "transporters-permission-hint" : undefined}
        >
          Add transporter
        </Button>
      </form>

      {query.isLoading ? (
        <LoadingSkeleton label="Loading transporters…" />
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load transporters"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : transporters.length === 0 ? (
        <EmptyState
          title="No transporters yet"
          message={
            canManage
              ? "Add a transporter above to offer it when recording dispatches."
              : "Transporters added by an administrator will appear here."
          }
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-control border border-border bg-surface">
          {transporters.map((transporter) => {
            const editing = editingId === transporter.id;
            const busy = toggleId === transporter.id;
            return (
              <li key={transporter.id} className="flex flex-col gap-2 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {editing ? (
                    <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
                      <label htmlFor={`transporter-edit-${transporter.id}`} className="sr-only">
                        Transporter name
                      </label>
                      <input
                        id={`transporter-edit-${transporter.id}`}
                        type="text"
                        value={editName}
                        maxLength={120}
                        disabled={editSaving}
                        onChange={(event) => setEditName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveEdit(transporter);
                          } else if (event.key === "Escape") {
                            cancelEdit();
                          }
                        }}
                        className={`${inputClass} max-w-xs`}
                      />
                      <Button
                        size="sm"
                        loading={editSaving}
                        disabled={!canManage}
                        disabledReason={!canManage ? permissionReason : undefined}
                        onClick={() => void saveEdit(transporter)}
                      >
                        Save name
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={editSaving}
                        onClick={cancelEdit}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 text-sm font-medium break-words text-ink">
                        {transporter.name}
                      </span>
                      <Badge tone={transporter.isActive ? "success" : "neutral"}>
                        {transporter.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!canManage}
                          disabledReason={!canManage ? permissionReason : undefined}
                          aria-describedby={!canManage ? "transporters-permission-hint" : undefined}
                          onClick={() => startEdit(transporter)}
                        >
                          Rename
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={busy}
                          disabled={!canManage}
                          disabledReason={!canManage ? permissionReason : undefined}
                          aria-describedby={!canManage ? "transporters-permission-hint" : undefined}
                          onClick={() => void toggleActive(transporter)}
                        >
                          {transporter.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
                {editing && editError ? <FieldError>{editError}</FieldError> : null}
                {rowError?.id === transporter.id ? <FieldError>{rowError.message}</FieldError> : null}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <SectionCard title={title} description={description} headerBorder={false}>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </SectionCard>
  );
}
