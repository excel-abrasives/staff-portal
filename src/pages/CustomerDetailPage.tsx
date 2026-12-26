import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiErrorMessage,
  apiGet,
  apiPatch,
  isApiErrorStatus,
  parseFieldErrors,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  contactDraftFrom,
  contactsEqual,
  fetchAssignableExecutives,
  validateContactDrafts,
  type ContactDraft,
} from "../lib/customers";
import { formatIST, nullIfBlank } from "../lib/format";
import { invalidateCustomerRelated } from "../lib/invalidate";
import { decimalOrNull, formatINR, formatPercent, isZeroDecimal } from "../lib/money";
import type {
  Customer,
  CustomerDetail,
  CustomerDuplicate,
  CustomerLedger,
  CustomerUpdateInput,
  DispatchRule,
  LedgerEntry,
  Paged,
  ProformaListItem,
  VisitListItem,
} from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { buttonClass } from "../components/buttonStyles";
import { ContactsFields, PreferredTransportField } from "../components/ContactsFields";
import { DataTable, type Column } from "../components/DataTable";
import { FormDisclosure } from "../components/Disclosure";
import { ErrorBanner } from "../components/ErrorBanner";
import { FormDrawer } from "../components/FormDrawer";
import {
  CheckboxField,
  FormField,
  inputClass,
  selectClass,
  textareaClass,
} from "../components/FormField";
import { GlassCard } from "../components/GlassCard";
import { SaveIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";
import { useToast } from "../components/Toast";

const detailLabel = "font-mono text-[10px] font-medium tracking-[0.12em] text-muted uppercase";

const TERMS_FIELDS = [
  "dispatchRule",
  "advancePctDefault",
  "creditLimit",
  "creditDays",
  "notes",
  "isActive",
];

function hasTermsFieldError(errors: Record<string, string>): boolean {
  return TERMS_FIELDS.some((key) => Boolean(errors[key]));
}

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

const ledgerDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

/** Ledger dates are plain `YYYY-MM-DD` calendar dates; format them without inventing a time. */
function formatLedgerDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return date;
  return ledgerDateFormatter.format(parsed);
}

interface CustomerLocationState {
  duplicates?: CustomerDuplicate[];
}

export function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? "";
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canAssign = hasPermission("customers.assign");
  const canWriteSales = hasPermission("sales.work");
  const canEdit = canWriteSales || canAssign;
  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);

  const locationState = location.state as CustomerLocationState | null;
  const duplicates = locationState?.duplicates?.length ? locationState.duplicates : [];

  const customerQuery = useQuery({
    queryKey: ["customer", id],
    queryFn: ({ signal }) => apiGet<CustomerDetail>(`/customers/${id}`, signal),
    enabled: Boolean(id),
  });

  const customer = customerQuery.data;
  const customerLoaded = customerQuery.isSuccess && Boolean(customer);

  const ledgerQuery = useQuery({
    queryKey: ["customer", id, "ledger"],
    queryFn: ({ signal }) => apiGet<CustomerLedger>(`/customers/${id}/ledger`, signal),
    enabled: customerLoaded,
  });

  const proformasQuery = useInfiniteQuery({
    queryKey: ["proformas", "customer", id],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ customerId: id, limit: "20" });
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<ProformaListItem>>(`/proformas?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: customerLoaded,
  });

  const visitsQuery = useInfiniteQuery({
    queryKey: ["visits", "customer", id],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ customerId: id, limit: "20" });
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<VisitListItem>>(`/visits?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: customerLoaded,
  });

  const proformas = proformasQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const visits = visitsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  const ledgerColumns: Column<LedgerEntry>[] = [
    {
      key: "date",
      header: "Date",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (entry) => formatLedgerDate(entry.date),
    },
    {
      key: "type",
      header: "Type",
      cell: (entry) => (
        <Badge
          tone={entry.type === "PI" ? "info" : entry.type === "PAYMENT" ? "success" : "warning"}
        >
          {entry.type}
        </Badge>
      ),
    },
    {
      key: "ref",
      header: "Reference",
      cell: (entry) => <span className="font-mono text-xs text-ink">{entry.ref}</span>,
    },
    {
      key: "debit",
      header: "Debit",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (entry) => (isZeroDecimal(entry.debit) ? "—" : formatINR(entry.debit)),
    },
    {
      key: "credit",
      header: "Credit",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (entry) => (isZeroDecimal(entry.credit) ? "—" : formatINR(entry.credit)),
    },
    {
      key: "balance",
      header: "Balance",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (entry) => formatINR(entry.balance),
    },
  ];

  const proformaColumns: Column<ProformaListItem>[] = [
    {
      key: "piNo",
      header: "PI No",
      className: "whitespace-nowrap",
      cell: (proforma) => (
        <span className="font-mono text-xs font-medium text-ink">{proforma.piNo ?? "—"}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (proforma) => <Badge status={proforma.status}>{proforma.status}</Badge>,
    },
    {
      key: "total",
      header: "Total",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (proforma) => (
        <span className="font-mono text-xs text-ink tabular-nums">{formatINR(proforma.total)}</span>
      ),
    },
    {
      key: "paidStatus",
      header: "Paid",
      cell: (proforma) => (
        <Badge status={proforma.paid.paidStatus}>{proforma.paid.paidStatus}</Badge>
      ),
    },
    {
      key: "issuedAt",
      header: "Issued",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (proforma) => formatIST(proforma.issuedAt),
    },
  ];

  const visitColumns: Column<VisitListItem>[] = [
    {
      key: "placeName",
      header: "Place",
      cell: (visit) => <span className="font-medium text-ink">{visit.placeName}</span>,
    },
    {
      key: "exec",
      header: "Executive",
      cell: (visit) => <span className="text-sm text-ink">{visit.exec.name}</span>,
    },
    {
      key: "checkedInAt",
      header: "Checked in",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (visit) => formatIST(visit.checkedInAt),
    },
    {
      key: "photoCount",
      header: "Photos",
      headerClassName: "text-right",
      className: "text-right",
      cell: (visit) => (
        <span className="font-mono text-xs text-ink tabular-nums">{visit.photoCount}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={customer?.name ?? "Customer"}
        subtitle={customer ? `${customer.mobile}${customer.email ? ` · ${customer.email}` : ""}` : undefined}
        backTo={{ to: "/customers", label: "Customers" }}
        actions={
          customer && canEdit ? (
            <Button onClick={() => setEditOpen(true)}>Edit customer</Button>
          ) : undefined
        }
      />

      {duplicates.length > 0 ? (
        <div
          role="status"
          className="mb-4 rounded-control border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-ink"
        >
          <p className="font-semibold">Similar customer already exists — this one was still created.</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {duplicates.map((duplicate) => (
              <li key={duplicate.id}>
                <Link
                  to={`/customers/${duplicate.id}`}
                  className="font-medium text-ink underline decoration-warning underline-offset-2 transition-colors hover:decoration-ink"
                >
                  {duplicate.name} — <span className="font-mono">{duplicate.mobile}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {customerQuery.isLoading ? (
        <LoadingSkeleton label="Loading customer…" />
      ) : !id || isApiErrorStatus(customerQuery.error, 404) ? (
        <GlassCard as="div" padding="lg" className="mx-auto max-w-lg text-center">
          <h2 className="text-lg font-semibold text-ink">Customer not found</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            This customer does not exist or is outside your access scope.
          </p>
          <div className="mt-4">
            <Link to="/customers" className={buttonClass("secondary", "md")}>
              Back to customers
            </Link>
          </div>
        </GlassCard>
      ) : customerQuery.isError || !customer ? (
        <QueryErrorState
          title="Couldn't load this customer"
          error={customerQuery.error}
          onRetry={() => void customerQuery.refetch()}
        />
      ) : (
        <>
          <GlassCard as="section" padding="md" className="mb-4">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                Customer details
              </h2>
              <Badge tone={customer.isActive ? "success" : "neutral"}>
                {customer.isActive ? "Active" : "Inactive"}
              </Badge>
              <Badge tone="neutral">{customer.dispatchRule}</Badge>
            </div>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className={detailLabel}>Contact persons</dt>
                <dd className="mt-1.5 text-sm">
                  {(customer.contacts ?? []).length > 0 ? (
                    <ul className="flex flex-col gap-2">
                      {(customer.contacts ?? []).map((contact, index) => (
                        <li key={`${contact.name}-${contact.mobile}-${index}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <span className="font-medium text-ink">{contact.name}</span>
                          {index === 0 ? (
                            <span className="font-mono text-[10px] tracking-[0.08em] text-muted uppercase">
                              Primary
                            </span>
                          ) : null}
                          <a
                            href={`tel:${contact.mobile}`}
                            className="font-mono text-xs text-ink underline decoration-border underline-offset-2 transition-colors hover:decoration-ink"
                          >
                            {contact.mobile}
                          </a>
                          {contact.email ? (
                            <a
                              href={`mailto:${contact.email}`}
                              className="text-xs break-all text-ink underline decoration-border underline-offset-2 transition-colors hover:decoration-ink"
                            >
                              {contact.email}
                            </a>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-ink">{customer.contactPerson || "—"}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Preferred transport</dt>
                <dd className="mt-1 text-sm text-ink">{customer.preferredTransport?.name || "—"}</dd>
              </div>
              <div>
                <dt className={detailLabel}>Mobile</dt>
                <dd className="mt-1 text-sm">
                  <a
                    href={`tel:${customer.mobile}`}
                    className="font-mono text-ink underline decoration-border underline-offset-2 transition-colors hover:decoration-ink"
                  >
                    {customer.mobile}
                  </a>
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Email</dt>
                <dd className="mt-1 text-sm">
                  {customer.email ? (
                    <a
                      href={`mailto:${customer.email}`}
                      className="break-all text-ink underline decoration-border underline-offset-2 transition-colors hover:decoration-ink"
                    >
                      {customer.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Assigned executive</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  {customer.owner ? (
                    <span className="text-ink">{customer.owner.name}</span>
                  ) : (
                    <span className="text-muted">Unassigned</span>
                  )}
                  {canAssign ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setAssignOpen(true)}
                    >
                      {customer.owner ? "Reassign" : "Assign"}
                    </Button>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>GSTIN</dt>
                <dd className="mt-1 font-mono text-xs text-ink">{customer.gstin || "—"}</dd>
              </div>
              <div>
                <dt className={detailLabel}>PAN</dt>
                <dd className="mt-1 font-mono text-xs text-ink">{customer.pan || "—"}</dd>
              </div>
              <div>
                <dt className={detailLabel}>Advance % default</dt>
                <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                  {formatPercent(customer.advancePctDefault)}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Credit limit</dt>
                <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                  {formatINR(customer.creditLimit)}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Credit days</dt>
                <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                  {customer.creditDays === null ? "—" : `${customer.creditDays} days`}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Created</dt>
                <dd className="mt-1 font-mono text-xs text-muted tabular-nums">
                  {formatIST(customer.createdAt)}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Updated</dt>
                <dd className="mt-1 font-mono text-xs text-muted tabular-nums">
                  {formatIST(customer.updatedAt)}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className={detailLabel}>Billing address</dt>
                <dd className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                  {customer.billingAddress}
                </dd>
              </div>
            </dl>
            {customer.notes ? (
              <div className="mt-4 border-t border-border pt-4">
                <h3 className={detailLabel}>Notes</h3>
                <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                  {customer.notes}
                </p>
              </div>
            ) : null}
          </GlassCard>

          <LedgerSummaryCards customer={customer} />

          <section className="mt-6">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Ledger entries</h2>
              {ledgerQuery.data ? (
                <span className="font-mono text-[11px] text-muted tabular-nums">
                  Balance {formatINR(ledgerQuery.data.balance)}
                </span>
              ) : null}
            </div>
            {ledgerQuery.isLoading ? (
              <LoadingSkeleton label="Loading ledger entries…" />
            ) : ledgerQuery.isError ? (
              <QueryErrorState
                title="Couldn't load ledger entries"
                error={ledgerQuery.error}
                onRetry={() => void ledgerQuery.refetch()}
              />
            ) : (
              <DataTable
                columns={ledgerColumns}
                rows={ledgerQuery.data?.entries ?? []}
                rowKey={(entry) => `${entry.date}-${entry.type}-${entry.ref}-${entry.balance}`}
                caption="Customer ledger entries"
                minWidthClass="min-w-[720px]"
                empty={
                  <EmptyState
                    title="No ledger entries yet"
                    message="Issued PIs, approved payments and ledger adjustments for this customer will appear here."
                  />
                }
              />
            )}
          </section>

          <section className="mt-6">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">PIs</h2>
              {!proformasQuery.isLoading && !proformasQuery.isError && proformas.length > 0 ? (
                <span className="font-mono text-[11px] text-muted tabular-nums">
                  Loaded {proformas.length}
                  {!proformasQuery.hasNextPage ? " — end of list" : ""}
                </span>
              ) : null}
            </div>
            {proformasQuery.isLoading ? (
              <LoadingSkeleton label="Loading proformas…" />
            ) : proformasQuery.isError && !proformasQuery.isFetchNextPageError ? (
              <QueryErrorState
                title="Couldn't load proformas"
                error={proformasQuery.error}
                onRetry={() => void proformasQuery.refetch()}
              />
            ) : (
              <>
                <DataTable
                  columns={proformaColumns}
                  rows={proformas}
                  rowKey={(proforma) => proforma.id}
                  caption="Customer proformas"
                  rowLabel={(proforma) => `View PI ${proforma.piNo ?? "draft"}`}
                  onRowClick={(proforma) => navigate(`/proformas/${proforma.id}`)}
                  minWidthClass="min-w-[720px]"
                  empty={
                    <EmptyState
                      title="No PIs yet"
                      message="Proformas created for this customer will appear here."
                    />
                  }
                />
                {proformasQuery.isFetchNextPageError ? (
                  <div className="mt-3">
                    <ErrorBanner
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void proformasQuery.fetchNextPage()}
                        >
                          Retry
                        </Button>
                      }
                    >
                      Couldn't load more PIs — {apiErrorMessage(proformasQuery.error)}
                    </ErrorBanner>
                  </div>
                ) : proformasQuery.hasNextPage ? (
                  <div className="mt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={proformasQuery.isFetchingNextPage}
                      onClick={() => void proformasQuery.fetchNextPage()}
                    >
                      {proformasQuery.isFetchingNextPage ? "Loading…" : "Load more"}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </section>

          <section className="mt-6">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Visits</h2>
              {!visitsQuery.isLoading && !visitsQuery.isError && visits.length > 0 ? (
                <span className="font-mono text-[11px] text-muted tabular-nums">
                  Loaded {visits.length}
                  {!visitsQuery.hasNextPage ? " — end of list" : ""}
                </span>
              ) : null}
            </div>
            {visitsQuery.isLoading ? (
              <LoadingSkeleton label="Loading visits…" />
            ) : visitsQuery.isError && !visitsQuery.isFetchNextPageError ? (
              <QueryErrorState
                title="Couldn't load visits"
                error={visitsQuery.error}
                onRetry={() => void visitsQuery.refetch()}
              />
            ) : (
              <>
                <DataTable
                  columns={visitColumns}
                  rows={visits}
                  rowKey={(visit) => visit.id}
                  caption="Customer visits"
                  minWidthClass="min-w-[560px]"
                  empty={
                    <EmptyState
                      title="No visits yet"
                      message="Field visits checked in for this customer will appear here."
                    />
                  }
                />
                {visitsQuery.isFetchNextPageError ? (
                  <div className="mt-3">
                    <ErrorBanner
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void visitsQuery.fetchNextPage()}
                        >
                          Retry
                        </Button>
                      }
                    >
                      Couldn't load more visits — {apiErrorMessage(visitsQuery.error)}
                    </ErrorBanner>
                  </div>
                ) : visitsQuery.hasNextPage ? (
                  <div className="mt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={visitsQuery.isFetchingNextPage}
                      onClick={() => void visitsQuery.fetchNextPage()}
                    >
                      {visitsQuery.isFetchingNextPage ? "Loading…" : "Load more"}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </section>

          {canEdit && editOpen ? (
            <CustomerEditDrawer
              customer={customer}
              onClose={() => setEditOpen(false)}
              onSaved={() => {
                setEditOpen(false);
                void queryClient.invalidateQueries({ queryKey: ["customer", id] });
                void queryClient.invalidateQueries({ queryKey: ["customers"] });
              }}
            />
          ) : null}

          {canAssign && assignOpen ? (
            <CustomerOwnerDrawer
              customer={customer}
              onClose={() => setAssignOpen(false)}
              onSaved={() => {
                setAssignOpen(false);
                invalidateCustomerRelated(queryClient, id);
                void queryClient.invalidateQueries({ queryKey: ["visits"] });
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

function LedgerSummaryCards({ customer }: { customer: CustomerDetail }) {
  const summary = customer.ledgerSummary;
  const balanceNegative = Number(summary.balance) < 0;
  const overdueActive = summary.overdueCount > 0 || !isZeroDecimal(summary.overdueAmount);

  const cards: { label: string; value: string; note?: string; highlight?: boolean }[] = [
    { label: "Billed", value: formatINR(summary.billed) },
    { label: "Received", value: formatINR(summary.received) },
    { label: "Adjustments", value: formatINR(summary.adjustments) },
    {
      label: "Balance",
      value: formatINR(summary.balance),
      note: balanceNegative ? "(credit)" : undefined,
    },
    {
      label: "Overdue PIs",
      value: String(summary.overdueCount),
      highlight: overdueActive,
    },
    {
      label: "Overdue amount",
      value: formatINR(summary.overdueAmount),
      highlight: overdueActive,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {cards.map((card) => (
        <GlassCard
          key={card.label}
          as="div"
          padding="sm"
          className={card.highlight ? "ring-1 ring-danger/40" : ""}
        >
          <p className="text-xs leading-snug font-medium text-muted">{card.label}</p>
          <p
            className={`mt-1.5 font-mono text-[13px] leading-tight font-medium tabular-nums sm:text-base ${
              card.highlight ? "text-danger" : "text-ink"
            }`}
          >
            {card.value}
          </p>
          {card.note ? (
            <p className="mt-1 font-mono text-[10px] tracking-[0.06em] text-muted uppercase">
              {card.note}
            </p>
          ) : null}
        </GlassCard>
      ))}
    </div>
  );
}

function CustomerOwnerDrawer({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [ownerId, setOwnerId] = useState(customer.owner?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const executivesQuery = useQuery({
    queryKey: ["assignable-executives"],
    queryFn: ({ signal }) => fetchAssignableExecutives(signal),
    staleTime: 60_000,
  });
  const executives = executivesQuery.data ?? [];
  const currentOwnerMissing =
    customer.owner !== null && !executives.some((executive) => executive.id === customer.owner?.id);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSaving(true);
    try {
      await apiPatch<Customer>(`/customers/${customer.id}`, {
        ownerId: ownerId === "" ? null : ownerId,
      });
      toast.show(ownerId === "" ? "Customer unassigned" : "Customer owner updated");
      onSaved();
    } catch (err) {
      const parsed = parseFieldErrors(err, CUSTOMER_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  const currentOwnerLabel = customer.owner?.name ?? "";

  return (
    <FormDrawer
      title={customer.owner ? "Reassign executive" : "Assign executive"}
      onClose={onClose}
      formId="customer-owner-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Save owner"
      submitIcon={<SaveIcon className="h-4 w-4 shrink-0" />}
    >
      {executivesQuery.isError ? (
        <ErrorBanner
          action={
            <Button variant="secondary" size="sm" onClick={() => void executivesQuery.refetch()}>
              Retry
            </Button>
          }
        >
          Couldn&apos;t load sales executives — {apiErrorMessage(executivesQuery.error)}
        </ErrorBanner>
      ) : null}
      <FormField
        label="Assigned executive"
        htmlFor="customer-owner-select"
        hint="Only active sales executives can own a customer. Reassignment changes which staff can see this customer's records."
        error={fieldErrors.ownerId}
      >
        <select
          id="customer-owner-select"
          value={ownerId}
          onChange={(event) => setOwnerId(event.target.value)}
          disabled={saving || executivesQuery.isLoading}
          className={selectClass}
        >
          <option value="">Unassigned</option>
          {currentOwnerMissing ? (
            <option value={customer.owner?.id ?? ""}>{currentOwnerLabel}</option>
          ) : null}
          {executives.map((executive) => (
            <option key={executive.id} value={executive.id}>
              {executive.name}
            </option>
          ))}
        </select>
      </FormField>
    </FormDrawer>
  );
}

function CustomerEditDrawer({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(customer.name);
  const [contact1, setContact1] = useState<ContactDraft>(() =>
    contactDraftFrom(customer.contacts?.[0]),
  );
  const [contact2, setContact2] = useState<ContactDraft>(() =>
    contactDraftFrom(customer.contacts?.[1]),
  );
  const [preferredTransportId, setPreferredTransportId] = useState(
    customer.preferredTransport?.id ?? "",
  );
  const [mobile, setMobile] = useState(customer.mobile);
  const [email, setEmail] = useState(customer.email ?? "");
  const [billingAddress, setBillingAddress] = useState(customer.billingAddress);
  const [gstin, setGstin] = useState(customer.gstin ?? "");
  const [pan, setPan] = useState(customer.pan ?? "");
  const [dispatchRule, setDispatchRule] = useState<DispatchRule>(customer.dispatchRule);
  const [advancePctDefault, setAdvancePctDefault] = useState(customer.advancePctDefault ?? "");
  const [creditLimit, setCreditLimit] = useState(customer.creditLimit ?? "");
  const [creditDays, setCreditDays] = useState(
    customer.creditDays === null ? "" : String(customer.creditDays),
  );
  const [notes, setNotes] = useState(customer.notes ?? "");
  const [isActive, setIsActive] = useState(customer.isActive);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedMobile = mobile.trim();
    const trimmedAddress = billingAddress.trim();

    const localErrors: Record<string, string> = {};
    if (!trimmedName) localErrors.name = "Name is required";
    if (!trimmedMobile) localErrors.mobile = "Mobile is required";
    if (!trimmedAddress) localErrors.billingAddress = "Billing address is required";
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

    const payload: CustomerUpdateInput = {};
    if (trimmedName !== customer.name) payload.name = trimmedName;
    const nextContacts = contactsResult.contacts ?? [];
    if (!contactsEqual(nextContacts, customer.contacts ?? [])) payload.contacts = nextContacts;
    const nextPreferredTransportId = preferredTransportId === "" ? null : preferredTransportId;
    if (nextPreferredTransportId !== (customer.preferredTransport?.id ?? null)) {
      payload.preferredTransportId = nextPreferredTransportId;
    }
    if (trimmedMobile !== customer.mobile) payload.mobile = trimmedMobile;
    const nextEmail = nullIfBlank(email);
    if (nextEmail !== (customer.email ?? null)) payload.email = nextEmail;
    if (trimmedAddress !== customer.billingAddress) payload.billingAddress = trimmedAddress;
    const nextGstin = nullIfBlank(gstin);
    if (nextGstin !== (customer.gstin ?? null)) payload.gstin = nextGstin;
    const nextPan = nullIfBlank(pan);
    if (nextPan !== (customer.pan ?? null)) payload.pan = nextPan;
    if (dispatchRule !== customer.dispatchRule) payload.dispatchRule = dispatchRule;
    const nextAdvance = dispatchRule === "ADVANCE" ? decimalOrNull(advancePctDefault) : null;
    if (nextAdvance !== (customer.advancePctDefault ?? null)) {
      payload.advancePctDefault = nextAdvance;
    }
    const nextCreditLimit = decimalOrNull(creditLimit);
    if (nextCreditLimit !== (customer.creditLimit ?? null)) payload.creditLimit = nextCreditLimit;
    const nextCreditDays = creditDays.trim() === "" ? null : Number(creditDays);
    if (nextCreditDays !== (customer.creditDays ?? null)) payload.creditDays = nextCreditDays;
    const nextNotes = nullIfBlank(notes);
    if (nextNotes !== (customer.notes ?? null)) payload.notes = nextNotes;
    if (isActive !== customer.isActive) payload.isActive = isActive;

    if (Object.keys(payload).length === 0) {
      toast.show("No changes to save", "info");
      onSaved();
      return;
    }

    setSaving(true);
    try {
      await apiPatch<Customer>(`/customers/${customer.id}`, payload);
      toast.show("Customer saved");
      onSaved();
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
      title="Edit customer"
      onClose={onClose}
      formId="customer-edit-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Save customer"
      submitIcon={<SaveIcon className="h-4 w-4 shrink-0" />}
    >
      <FormField label="Name" htmlFor="customer-edit-name" required error={fieldErrors.name}>
        <input
          id="customer-edit-name"
          value={name}
          maxLength={160}
          onChange={(event) => setName(event.target.value)}
          className={inputClass}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Mobile" htmlFor="customer-edit-mobile" required error={fieldErrors.mobile}>
          <input
            id="customer-edit-mobile"
            type="tel"
            value={mobile}
            maxLength={20}
            onChange={(event) => setMobile(event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Email" htmlFor="customer-edit-email" error={fieldErrors.email}>
          <input
            id="customer-edit-email"
            type="email"
            value={email}
            maxLength={190}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      <ContactsFields
        idPrefix="customer-edit"
        contact1={contact1}
        contact2={contact2}
        onChange1={setContact1}
        onChange2={setContact2}
        errors={{
          contact1: fieldErrors.contact1,
          contact2: fieldErrors.contact2,
          contacts: fieldErrors.contacts,
        }}
        legacyNotice={
          (customer.contacts ?? []).length === 0
            ? customer.contactPerson
              ? `The legacy contact person “${customer.contactPerson}” was not migrated to structured contacts — enter contact 1 to save.`
              : "This older customer has no structured contacts saved — enter contact 1 to save."
            : null
        }
        disabled={saving}
      />
      <PreferredTransportField
        id="customer-edit-preferred-transport"
        value={preferredTransportId}
        onChange={setPreferredTransportId}
        current={customer.preferredTransport}
        error={fieldErrors.preferredTransportId}
        disabled={saving}
      />
      <FormField
        label="Billing address"
        htmlFor="customer-edit-address"
        required
        error={fieldErrors.billingAddress}
      >
        <textarea
          id="customer-edit-address"
          value={billingAddress}
          maxLength={4000}
          onChange={(event) => setBillingAddress(event.target.value)}
          className={textareaClass}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="GSTIN" htmlFor="customer-edit-gstin" error={fieldErrors.gstin}>
          <input
            id="customer-edit-gstin"
            value={gstin}
            maxLength={20}
            onChange={(event) => setGstin(event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="PAN" htmlFor="customer-edit-pan" error={fieldErrors.pan}>
          <input
            id="customer-edit-pan"
            value={pan}
            maxLength={20}
            onChange={(event) => setPan(event.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      <FormDisclosure
        id="customer-edit-terms-panel"
        title="Billing terms & notes"
        hint="Dispatch rule, advance %, credit limit, credit days, notes and active status"
        open={termsOpen}
        onToggle={() => setTermsOpen((value) => !value)}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Dispatch rule" htmlFor="customer-edit-rule" error={fieldErrors.dispatchRule}>
            <select
              id="customer-edit-rule"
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
              htmlFor="customer-edit-advance"
              hint="Optional default advance % when rule is ADVANCE"
              error={fieldErrors.advancePctDefault}
            >
              <input
                id="customer-edit-advance"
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
          <FormField
            label="Credit limit (₹)"
            htmlFor="customer-edit-credit-limit"
            error={fieldErrors.creditLimit}
          >
            <input
              id="customer-edit-credit-limit"
              type="text"
              inputMode="decimal"
              value={creditLimit}
              onChange={(event) => setCreditLimit(event.target.value)}
              className={inputClass}
              placeholder="e.g. 100000"
            />
          </FormField>
          <FormField
            label="Credit days"
            htmlFor="customer-edit-credit-days"
            error={fieldErrors.creditDays}
          >
            <input
              id="customer-edit-credit-days"
              type="number"
              min={0}
              step={1}
              value={creditDays}
              onChange={(event) => setCreditDays(event.target.value)}
              className={inputClass}
            />
          </FormField>
        </div>
        <FormField label="Notes" htmlFor="customer-edit-notes" error={fieldErrors.notes}>
          <textarea
            id="customer-edit-notes"
            value={notes}
            maxLength={4000}
            onChange={(event) => setNotes(event.target.value)}
            className={textareaClass}
          />
        </FormField>
        <CheckboxField
          label="Active customer"
          checked={isActive}
          onChange={setIsActive}
          hint="Uncheck to make this customer inactive."
        />
      </FormDisclosure>
    </FormDrawer>
  );
}
