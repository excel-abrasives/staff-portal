import { useNavigate, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { apiErrorMessage, apiGet } from "../lib/api";
import { useAuth } from "../lib/auth";
import { customerOptionLabel, fetchAllCustomers } from "../lib/customers";
import { formatIST } from "../lib/format";
import { formatINR } from "../lib/money";
import type { Paged, ProformaListItem } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable, type Column } from "../components/DataTable";
import { ErrorBanner } from "../components/ErrorBanner";
import { inputClass, selectClass } from "../components/FormField";
import { PlusIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";

const STATUS_FILTERS: { value: "" | "DRAFT" | "ISSUED" | "CANCELLED"; label: string }[] = [
  { value: "", label: "All" },
  { value: "DRAFT", label: "DRAFT" },
  { value: "ISSUED", label: "ISSUED" },
  { value: "CANCELLED", label: "CANCELLED" },
];

function isStatusFilter(value: string): value is "" | "DRAFT" | "ISSUED" | "CANCELLED" {
  return value === "" || value === "DRAFT" || value === "ISSUED" || value === "CANCELLED";
}

export function ProformasPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission("sales.work");
  const [searchParams, setSearchParams] = useSearchParams();

  const rawStatus = searchParams.get("status") ?? "";
  const status = isStatusFilter(rawStatus) ? rawStatus : "";
  const customerId = searchParams.get("customerId") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("status");
    next.delete("customerId");
    next.delete("from");
    next.delete("to");
    setSearchParams(next, { replace: true });
  };

  const customersQuery = useQuery({
    queryKey: ["customers", "options"],
    queryFn: ({ signal }) => fetchAllCustomers(signal),
    staleTime: 60_000,
  });
  const customers = customersQuery.data ?? [];

  const query = useInfiniteQuery({
    queryKey: ["proformas", { status, customerId, from, to }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (status) params.set("status", status);
      if (customerId) params.set("customerId", customerId);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<ProformaListItem>>(`/proformas?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const hasFilters = status !== "" || customerId !== "" || from !== "" || to !== "";

  const columns: Column<ProformaListItem>[] = [
    {
      key: "piNo",
      header: "PI No",
      className: "whitespace-nowrap",
      cell: (proforma) => (
        <span className="font-mono text-xs font-medium text-ink">{proforma.piNo ?? "—"}</span>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (proforma) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-ink">{proforma.customer.name}</span>
          <span className="font-mono text-[11px] text-muted">{proforma.customer.mobile}</span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (proforma) => <Badge status={proforma.status}>{proforma.status}</Badge>,
    },
    {
      key: "revisionNo",
      header: "Rev",
      cell: (proforma) => (
        <span className="font-mono text-xs text-ink tabular-nums">{proforma.revisionNo}</span>
      ),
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
      cell: (proforma) => <Badge status={proforma.paid.paidStatus}>{proforma.paid.paidStatus}</Badge>,
    },
    {
      key: "gate",
      header: "Gate",
      cell: (proforma) => (
        <Badge tone={proforma.paid.gateMet ? "success" : "neutral"}>
          {proforma.paid.gateMet ? "Ready" : "Waiting"}
        </Badge>
      ),
    },
    {
      key: "issuedAt",
      header: "Issued",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (proforma) => formatIST(proforma.issuedAt),
    },
    {
      key: "createdAt",
      header: "Created",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (proforma) => formatIST(proforma.createdAt),
    },
  ];

  return (
    <div>
      <PageHeader
        title="PIs"
        subtitle="Proforma invoices within your scope. Click a row to open a draft or issued PI."
        actions={
          canWrite ? (
            <Button icon={<PlusIcon className="h-4 w-4 shrink-0" />} onClick={() => navigate("/proformas/new")}>
              New PI
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div
          role="group"
          aria-label="Filter PIs by status"
          className="flex flex-wrap gap-1 rounded-control border border-border bg-surface p-1"
        >
          {STATUS_FILTERS.map((filter) => {
            const active = status === filter.value;
            return (
              <button
                key={filter.value || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => updateParam("status", filter.value)}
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

        <div className="w-full sm:w-64">
          <label htmlFor="proformas-customer" className="sr-only">
            Filter by customer
          </label>
          <select
            id="proformas-customer"
            value={customerId}
            onChange={(event) => updateParam("customerId", event.target.value)}
            className={selectClass}
          >
            <option value="">All customers</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customerOptionLabel(customer)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="proformas-from" className="text-[11px] font-medium text-muted">
            From
          </label>
          <div className="w-36">
            <input
              id="proformas-from"
              type="date"
              value={from}
              onChange={(event) => updateParam("from", event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="proformas-to" className="text-[11px] font-medium text-muted">
            To
          </label>
          <div className="w-36">
            <input
              id="proformas-to"
              type="date"
              value={to}
              onChange={(event) => updateParam("to", event.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {hasFilters ? (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : null}

        {!query.isLoading && !query.isError ? (
          <p className="font-mono text-[11px] text-muted">
            Showing <span className="tabular-nums">{items.length}</span> PI{items.length === 1 ? "" : "s"}
            {!query.hasNextPage && items.length > 0 ? " — end of list" : ""}
          </p>
        ) : null}
      </div>

      {customersQuery.isError ? (
        <div className="mb-4">
          <ErrorBanner
            action={
              <Button variant="secondary" size="sm" onClick={() => void customersQuery.refetch()}>
                Retry
              </Button>
            }
          >
            Couldn&apos;t load the customer filter list — {apiErrorMessage(customersQuery.error)}
          </ErrorBanner>
        </div>
      ) : null}

      {query.isLoading ? (
        <LoadingSkeleton label="Loading PIs…" />
      ) : query.isError && !query.isFetchNextPageError ? (
        <QueryErrorState
          title="Couldn't load PIs"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(proforma) => proforma.id}
            caption="Proforma invoices"
            rowLabel={(proforma) => `View PI ${proforma.piNo ?? "draft"}`}
            onRowClick={(proforma) => navigate(`/proformas/${proforma.id}`)}
            minWidthClass="min-w-[1040px]"
            empty={
              <EmptyState
                title={hasFilters ? "No matching PIs" : "No PIs yet"}
                message={
                  hasFilters
                    ? "Try another status, customer or date range."
                    : canWrite
                      ? "Create a new PI to draft a proforma invoice and issue it."
                      : "Proforma invoices shared with you will appear here."
                }
                action={
                  hasFilters ? (
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : canWrite ? (
                    <Button
                      size="sm"
                      icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                      onClick={() => navigate("/proformas/new")}
                    >
                      New PI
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
                Couldn&apos;t load more PIs — {apiErrorMessage(query.error)}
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
    </div>
  );
}
