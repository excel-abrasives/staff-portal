import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiErrorMessage,
  apiGet,
  apiPost,
  parseFieldErrors,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  blankContactDraft,
  fetchAssignableExecutives,
  validateContactDrafts,
  type ContactDraft,
} from "../lib/customers";
import { formatIST, nullIfBlank } from "../lib/format";
import { useDebouncedValue } from "../lib/hooks";
import { decimalOrNull, formatPercent } from "../lib/money";
import type {
  CustomerCreateInput,
  CustomerCreateResult,
  CustomerListItem,
  DispatchRule,
  Paged,
} from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ContactsFields, PreferredTransportField } from "../components/ContactsFields";
import { DataTable, type Column } from "../components/DataTable";
import { FormDisclosure } from "../components/Disclosure";
import { ErrorBanner } from "../components/ErrorBanner";
import { FormDrawer } from "../components/FormDrawer";
import {
  FormField,
  IconInput,
  inputClass,
  selectClass,
  textareaClass,
} from "../components/FormField";
import { PlusIcon, SearchIcon, UploadIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";
import { useToast } from "../components/Toast";

const TERMS_FIELDS = [
  "dispatchRule",
  "advancePctDefault",
  "creditLimit",
  "creditDays",
  "notes",
];

function hasTermsFieldError(errors: Record<string, string>): boolean {
  return TERMS_FIELDS.some((key) => Boolean(errors[key]));
}

const ACTIVE_FILTERS: { value: "" | "true" | "false"; label: string }[] = [
  { value: "", label: "All" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

const CUSTOMER_FIELDS = new Set([
  "name",
  "contacts",
  "mobile",
  "email",
  "billingAddress",
  "gstin",
  "pan",
  "stateCode",
  "dispatchRule",
  "advancePctDefault",
  "creditLimit",
  "creditDays",
  "notes",
  "preferredTransportId",
  "isActive",
  "ownerId",
]);

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function CustomersPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canAssign = hasPermission("customers.assign");
  const canImport = hasPermission("data.import");
  const canWrite = hasPermission("sales.work");
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const newParam = searchParams.get("new") === "1";
  const drawerOpen = canWrite && (createOpen || newParam);

  const executivesQuery = useQuery({
    queryKey: ["assignable-executives"],
    queryFn: ({ signal }) => fetchAssignableExecutives(signal),
    enabled: canAssign,
    staleTime: 60_000,
  });
  const executives = executivesQuery.data ?? [];

  const closeCreate = () => {
    setCreateOpen(false);
    if (searchParams.has("new")) {
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  };

  const query = useInfiniteQuery({
    queryKey: ["customers", { q: debouncedSearch, active: activeFilter, ownerId: ownerFilter }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (activeFilter) params.set("active", activeFilter);
      if (canAssign && ownerFilter) params.set("ownerId", ownerFilter);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<CustomerListItem>>(`/customers?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const hasFilters =
    debouncedSearch !== "" || activeFilter !== "" || (canAssign && ownerFilter !== "");

  const columns: Column<CustomerListItem>[] = [
    {
      key: "name",
      header: "Name",
      cell: (customer) => <span className="font-medium text-ink">{customer.name}</span>,
    },
    {
      key: "contacts",
      header: "Contacts",
      cell: (customer) => {
        const contacts = customer.contacts ?? [];
        if (contacts.length === 0) {
          return <span className="text-sm text-ink">{customer.contactPerson || "—"}</span>;
        }
        return (
          <ul className="flex min-w-[200px] flex-col gap-1.5">
            {contacts.map((contact, index) => (
              <li key={`${contact.name}-${contact.mobile}-${index}`} className="text-xs leading-snug">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-ink">{contact.name}</span>
                  {index === 0 ? (
                    <span className="font-mono text-[9px] tracking-[0.08em] text-muted uppercase">
                      Primary
                    </span>
                  ) : null}
                </div>
                <div className="font-mono text-[11px] text-muted">
                  {contact.mobile}
                  {contact.email ? ` · ${contact.email}` : ""}
                </div>
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      key: "preferredTransport",
      header: "Preferred transport",
      cell: (customer) =>
        customer.preferredTransport ? (
          <span className="text-sm text-ink">{customer.preferredTransport.name}</span>
        ) : (
          <span className="text-sm text-muted">—</span>
        ),
    },
    {
      key: "owner",
      header: "Owner",
      cell: (customer) =>
        customer.owner ? (
          <span className="text-sm whitespace-nowrap text-ink">{customer.owner.name}</span>
        ) : (
          <span className="text-sm text-muted">Unassigned</span>
        ),
    },
    {
      key: "mobile",
      header: "Mobile",
      className: "whitespace-nowrap",
      cell: (customer) => <span className="font-mono text-xs text-ink">{customer.mobile}</span>,
    },
    {
      key: "dispatchRule",
      header: "Dispatch rule",
      cell: (customer) => <Badge tone="neutral">{customer.dispatchRule}</Badge>,
    },
    {
      key: "advancePctDefault",
      header: "Advance %",
      headerClassName: "text-right",
      className: "text-right",
      cell: (customer) => (
        <span className="font-mono text-xs text-ink tabular-nums">
          {formatPercent(customer.advancePctDefault)}
        </span>
      ),
    },
    {
      key: "isActive",
      header: "Active",
      className: "whitespace-nowrap",
      cell: (customer) => (
        <Badge tone={customer.isActive ? "success" : "neutral"}>
          {customer.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (customer) => formatIST(customer.createdAt),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Customers within your scope. Click a row to view the ledger, PIs and visits."
        actions={
          canImport || canWrite ? (
            <>
              {canImport ? (
                <Button
                  variant="secondary"
                  icon={<UploadIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => navigate("/customers/import")}
                >
                  Import
                </Button>
              ) : null}
              {canWrite ? (
                <Button
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  aria-haspopup="dialog"
                  aria-expanded={drawerOpen}
                  aria-controls="customer-create-drawer"
                  onClick={() => setCreateOpen(true)}
                >
                  New customer
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-64">
          <label htmlFor="customers-search" className="sr-only">
            Search customers
          </label>
          <IconInput
            id="customers-search"
            type="search"
            value={search}
            maxLength={100}
            onChange={(event) => setSearch(event.target.value.slice(0, 100))}
            placeholder="Search name or mobile"
            icon={<SearchIcon className="h-4 w-4" />}
          />
        </div>
        <div
          role="group"
          aria-label="Filter customers by status"
          className="flex flex-wrap gap-1 rounded-control border border-border bg-surface p-1"
        >
          {ACTIVE_FILTERS.map((filter) => {
            const active = activeFilter === filter.value;
            return (
              <button
                key={filter.value || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveFilter(filter.value)}
                className={`h-8 cursor-pointer rounded-control px-3 font-mono text-[10px] font-medium tracking-[0.08em] uppercase transition-colors duration-150 ${
                  active
                    ? "bg-primary text-on-primary"
                    : "text-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
        {canAssign ? (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <label htmlFor="customers-owner-filter" className="sr-only">
              Filter customers by owner
            </label>
            <select
              id="customers-owner-filter"
              value={ownerFilter}
              onChange={(event) => setOwnerFilter(event.target.value)}
              disabled={executivesQuery.isLoading}
              title={executivesQuery.isLoading ? "Loading sales executives…" : undefined}
              className={`${selectClass} sm:w-56`}
            >
              <option value="">{executivesQuery.isLoading ? "Loading owners…" : "All owners"}</option>
              {executives.map((executive) => (
                <option key={executive.id} value={executive.id}>
                  {executive.name}
                </option>
              ))}
            </select>
            {executivesQuery.isError ? (
              <Button variant="secondary" size="sm" onClick={() => void executivesQuery.refetch()}>
                Retry owners
              </Button>
            ) : null}
          </div>
        ) : null}
        {!query.isLoading && !query.isError ? (
          <p className="font-mono text-[11px] text-muted">
            Showing <span className="tabular-nums">{items.length}</span> customer
            {items.length === 1 ? "" : "s"}
            {!query.hasNextPage && items.length > 0 ? " — end of list" : ""}
          </p>
        ) : null}
      </div>

      {query.isLoading ? (
        <LoadingSkeleton label="Loading customers…" />
      ) : query.isError && !query.isFetchNextPageError ? (
        <QueryErrorState
          title="Couldn't load customers"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(customer) => customer.id}
            caption="Customers"
            rowLabel={(customer) => `View customer ${customer.name}`}
            onRowClick={(customer) => navigate(`/customers/${customer.id}`)}
            minWidthClass="min-w-[1120px]"
            empty={
              <EmptyState
                title={hasFilters ? "No matching customers" : "No customers yet"}
                message={
                  hasFilters
                    ? "Try another search, status or owner filter."
                    : canWrite
                      ? "Create a customer to start raising PIs and tracking their ledger."
                      : "Customers shared with you will appear here."
                }
                action={
                  hasFilters ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSearch("");
                        setActiveFilter("");
                        setOwnerFilter("");
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : canWrite ? (
                    <Button
                      size="sm"
                      icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                      aria-haspopup="dialog"
                      aria-expanded={drawerOpen}
                      aria-controls="customer-create-drawer"
                      onClick={() => setCreateOpen(true)}
                    >
                      New customer
                    </Button>
                  ) : undefined
                }
              />
            }
          />
          {query.isFetchNextPageError ? (
            <div className="mt-3">
              <ErrorBanner
                action={
                  <Button variant="secondary" size="sm" onClick={() => void query.fetchNextPage()}>
                    Retry
                  </Button>
                }
              >
                Couldn't load more customers — {apiErrorMessage(query.error)}
              </ErrorBanner>
            </div>
          ) : query.hasNextPage ? (
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                loading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      )}

      {drawerOpen ? (
        <CustomerCreateDrawer
          onClose={closeCreate}
          onCreated={(created) => {
            setCreateOpen(false);
            navigate(`/customers/${created.id}`, {
              state:
                created.duplicateWarning && created.duplicates.length > 0
                  ? { duplicates: created.duplicates }
                  : undefined,
            });
          }}
        />
      ) : null}
    </div>
  );
}

function CustomerCreateDrawer({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (created: CustomerCreateResult) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canAssign = hasPermission("customers.assign");
  const [idempotencyKey] = useState(newIdempotencyKey);
  const [name, setName] = useState("");
  const [contact1, setContact1] = useState<ContactDraft>(blankContactDraft);
  const [contact2, setContact2] = useState<ContactDraft>(blankContactDraft);
  const [preferredTransportId, setPreferredTransportId] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [billingAddress, setBillingAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [pan, setPan] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [dispatchRule, setDispatchRule] = useState<DispatchRule>("ADVANCE");
  const [advancePctDefault, setAdvancePctDefault] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [creditDays, setCreditDays] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);

  const executivesQuery = useQuery({
    queryKey: ["assignable-executives"],
    queryFn: ({ signal }) => fetchAssignableExecutives(signal),
    enabled: canAssign,
    staleTime: 60_000,
  });
  const executives = executivesQuery.data ?? [];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const localErrors: Record<string, string> = {};
    if (!name.trim()) localErrors.name = "Name is required";
    if (!mobile.trim()) localErrors.mobile = "Mobile is required";
    if (!billingAddress.trim()) localErrors.billingAddress = "Billing address is required";
    if (creditDays.trim() !== "") {
      const parsedDays = Number(creditDays);
      if (!Number.isInteger(parsedDays) || parsedDays < 0) {
        localErrors.creditDays = "Enter a whole number of days (0 or more)";
      }
    }
    const contactsResult = validateContactDrafts(contact1, contact2);
    if (contactsResult.contactsError) localErrors.contacts = contactsResult.contactsError;
    if (contactsResult.contact1Error) localErrors.contact1 = contactsResult.contact1Error;
    if (contactsResult.contact2Error) localErrors.contact2 = contactsResult.contact2Error;
    if (Object.keys(localErrors).length > 0) {
      if (hasTermsFieldError(localErrors)) setTermsOpen(true);
      setFieldErrors(localErrors);
      return;
    }

    const payload: CustomerCreateInput = {
      name: name.trim(),
      contacts: contactsResult.contacts ?? [],
      mobile: mobile.trim(),
      email: nullIfBlank(email),
      billingAddress: billingAddress.trim(),
      gstin: nullIfBlank(gstin),
      pan: nullIfBlank(pan),
      dispatchRule,
      advancePctDefault: dispatchRule === "ADVANCE" ? decimalOrNull(advancePctDefault) : null,
      creditLimit: decimalOrNull(creditLimit),
      creditDays: creditDays.trim() === "" ? null : Number(creditDays),
      notes: nullIfBlank(notes),
      preferredTransportId: preferredTransportId === "" ? null : preferredTransportId,
      ...(canAssign ? { ownerId: ownerId === "" ? null : ownerId } : {}),
    };

    setSaving(true);
    try {
      const created = await apiPost<CustomerCreateResult>("/customers", payload, {
        headers: { "Idempotency-Key": idempotencyKey },
      });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      toast.show("Customer created");
      onCreated(created);
    } catch (err) {
      const parsed = parseFieldErrors(err, CUSTOMER_FIELDS);
      if (hasTermsFieldError(parsed.fieldErrors)) setTermsOpen(true);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title="New customer"
      onClose={onClose}
      formId="customer-create-form"
      drawerId="customer-create-drawer"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Create customer"
      submitIcon={<PlusIcon className="h-4 w-4 shrink-0" />}
    >
      <FormField label="Name" htmlFor="customer-name" required error={fieldErrors.name}>
        <input
          id="customer-name"
          value={name}
          maxLength={160}
          onChange={(event) => setName(event.target.value)}
          className={inputClass}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Mobile" htmlFor="customer-mobile" required error={fieldErrors.mobile}>
          <input
            id="customer-mobile"
            type="tel"
            value={mobile}
            maxLength={20}
            onChange={(event) => setMobile(event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Email" htmlFor="customer-email" error={fieldErrors.email}>
          <input
            id="customer-email"
            type="email"
            value={email}
            maxLength={190}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      <ContactsFields
        idPrefix="customer"
        contact1={contact1}
        contact2={contact2}
        onChange1={setContact1}
        onChange2={setContact2}
        errors={{
          contact1: fieldErrors.contact1,
          contact2: fieldErrors.contact2,
          contacts: fieldErrors.contacts,
        }}
        disabled={saving}
      />
      <PreferredTransportField
        id="customer-preferred-transport"
        value={preferredTransportId}
        onChange={setPreferredTransportId}
        error={fieldErrors.preferredTransportId}
        disabled={saving}
      />
      <FormField
        label="Billing address"
        htmlFor="customer-address"
        required
        error={fieldErrors.billingAddress}
      >
        <textarea
          id="customer-address"
          value={billingAddress}
          maxLength={4000}
          onChange={(event) => setBillingAddress(event.target.value)}
          className={textareaClass}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="GSTIN" htmlFor="customer-gstin" error={fieldErrors.gstin}>
          <input
            id="customer-gstin"
            value={gstin}
            maxLength={20}
            onChange={(event) => setGstin(event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="PAN" htmlFor="customer-pan" error={fieldErrors.pan}>
          <input
            id="customer-pan"
            value={pan}
            maxLength={20}
            onChange={(event) => setPan(event.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      {canAssign ? (
        <div>
          <FormField
            label="Assigned executive"
            htmlFor="customer-owner"
            hint="Leave unassigned or bind the customer to an active sales executive."
            error={fieldErrors.ownerId}
          >
            <select
              id="customer-owner"
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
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
            <p className="mt-1 text-xs text-danger">
              Couldn&apos;t load sales executives.{" "}
              <button
                type="button"
                onClick={() => void executivesQuery.refetch()}
                className="cursor-pointer underline"
              >
                Retry
              </button>
            </p>
          ) : null}
        </div>
      ) : null}
      <FormDisclosure
        id="customer-terms-panel"
        title="Billing terms & notes"
        hint="Dispatch rule, advance %, credit limit, credit days and notes"
        open={termsOpen}
        onToggle={() => setTermsOpen((value) => !value)}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Dispatch rule" htmlFor="customer-rule" error={fieldErrors.dispatchRule}>
            <select
              id="customer-rule"
              value={dispatchRule}
              onChange={(event) => setDispatchRule(event.target.value as DispatchRule)}
              className={selectClass}
            >
              <option value="ADVANCE">ADVANCE</option>
              <option value="FULL">FULL</option>
              <option value="CREDIT">CREDIT</option>
            </select>
          </FormField>
          {dispatchRule === "ADVANCE" ? (
            <FormField
              label="Advance % default"
              htmlFor="customer-advance"
              hint="Optional default advance % when rule is ADVANCE"
              error={fieldErrors.advancePctDefault}
            >
              <input
                id="customer-advance"
                type="text"
                inputMode="decimal"
                value={advancePctDefault}
                onChange={(event) => setAdvancePctDefault(event.target.value)}
                className={inputClass}
                placeholder="e.g. 50"
              />
            </FormField>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Credit limit (₹)" htmlFor="customer-credit-limit" error={fieldErrors.creditLimit}>
            <input
              id="customer-credit-limit"
              type="text"
              inputMode="decimal"
              value={creditLimit}
              onChange={(event) => setCreditLimit(event.target.value)}
              className={inputClass}
              placeholder="e.g. 100000"
            />
          </FormField>
          <FormField label="Credit days" htmlFor="customer-credit-days" error={fieldErrors.creditDays}>
            <input
              id="customer-credit-days"
              type="number"
              min={0}
              step={1}
              value={creditDays}
              onChange={(event) => setCreditDays(event.target.value)}
              className={inputClass}
            />
          </FormField>
        </div>
        <FormField label="Notes" htmlFor="customer-notes" error={fieldErrors.notes}>
          <textarea
            id="customer-notes"
            value={notes}
            maxLength={4000}
            onChange={(event) => setNotes(event.target.value)}
            className={textareaClass}
          />
        </FormField>
      </FormDisclosure>
    </FormDrawer>
  );
}
