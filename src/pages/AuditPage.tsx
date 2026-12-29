import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";
import { formatIST } from "../lib/format";
import { roleLabel } from "../lib/permissions";
import type { AuditLogItem, Paged } from "../lib/types";
import { Button } from "../components/Button";
import { DataTable, type Column } from "../components/DataTable";
import { fieldLabelClass, inputClass, selectClass } from "../components/FormField";
import { GlassCard } from "../components/GlassCard";
import { PageHeader } from "../components/PageHeader";
import { ListCount, PagedListFooter } from "../components/PagedListFooter";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";

const ENTITY_LABELS: Record<string, string> = {
  proforma: "PI",
  variant: "Product variant",
  user: "User",
  payment: "Payment",
  customer: "Customer",
  visit: "Visit",
  visit_photo: "Visit photo",
  redirect: "Redirect",
  product: "Product",
  page: "Page",
  industry: "Industry",
  cron: "Scheduled job",
  category: "Category",
  transporter: "Transporter",
  settings: "Settings",
  export: "Export",
  enquiry: "Enquiry",
};

const ACTION_LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Sign-in failed",
  "auth.password_changed": "Password changed",
  "pi.issued": "PI issued",
  "pi.created": "PI created",
  "pi.revised": "PI revised",
  "pi.cancelled": "PI cancelled",
  "pi.shared": "PI shared",
  "pi.updated": "PI updated",
  "pi.deleted": "PI deleted",
  "payment.claimed": "Payment reported",
  "payment.approved": "Payment approved",
  "payment.rejected": "Payment rejected",
  "visit.photo_uploaded": "Visit photo uploaded",
  "cron.overdue": "Scheduled job: overdue reminders",
  "cron.cleanup": "Scheduled job: cleanup",
  "cron.digest": "Scheduled job: daily digest",
  "user.permission_changed": "User permissions changed",
  "customer.owner_changed": "Customer owner changed",
  "enquiry.status_changed": "Enquiry status changed",
  "settings.changed": "Settings changed",
};

function entityLabel(entityType: string | null): string | null {
  if (!entityType) return null;
  return ENTITY_LABELS[entityType] ?? entityType;
}

function actionLabel(action: string): string {
  const known = ACTION_LABELS[action];
  if (known) return known;
  const text = action.replace(/\./g, " ").replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function AuditPage() {
  const [entityType, setEntityType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const query = useInfiniteQuery({
    queryKey: ["audit-log", { entityType, from, to }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (entityType) params.set("entityType", entityType);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<AuditLogItem>>(`/audit-log?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const hasFilters = entityType !== "" || from !== "" || to !== "";

  const clearFilters = () => {
    setEntityType("");
    setFrom("");
    setTo("");
  };

  const columns: Column<AuditLogItem>[] = [
    {
      key: "time",
      header: "Time",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (entry) => formatIST(entry.createdAt),
    },
    {
      key: "actor",
      header: "Actor",
      cell: (entry) =>
        entry.actorName ? (
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium text-ink">{entry.actorName}</span>
            {entry.actorRole ? (
              <span className="text-[11px] text-muted">{roleLabel(entry.actorRole)}</span>
            ) : null}
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: "action",
      header: "Action",
      cell: (entry) => <span className="text-sm text-ink">{actionLabel(entry.action)}</span>,
    },
    {
      key: "entity",
      header: "Entity",
      cell: (entry) => {
        const label = entityLabel(entry.entityType);
        return label ? <span className="text-sm text-ink">{label}</span> : <span className="text-muted">—</span>;
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Activity log"
        subtitle="A record of who did what and when. Filter by entity or date range."
      />

      <GlassCard as="section" padding="sm" className="mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="min-w-0">
            <label htmlFor="audit-entity-type" className={fieldLabelClass}>
              Entity
            </label>
            <select
              id="audit-entity-type"
              value={entityType}
              onChange={(event) => setEntityType(event.target.value)}
              className={selectClass}
            >
              <option value="">All entities</option>
              {Object.entries(ENTITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="audit-from" className={fieldLabelClass}>
              From
            </label>
            <input
              id="audit-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className={inputClass}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="audit-to" className={fieldLabelClass}>
              To
            </label>
            <input
              id="audit-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : null}
          <ListCount
            loading={query.isLoading}
            error={query.isError}
            count={items.length}
            hasNextPage={Boolean(query.hasNextPage)}
            nouns={{ one: "entry", many: "entries" }}
          />
        </div>
      </GlassCard>

      {query.isLoading ? (
        <LoadingSkeleton label="Loading activity…" />
      ) : query.isError && !query.isFetchNextPageError ? (
        <QueryErrorState
          title="Couldn't load the activity log"
          error={query.error}
          permission="reports.export"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(entry) => entry.id}
            caption="Activity entries"
            minWidthClass="min-w-[720px]"
            empty={
              <EmptyState
                title="No activity entries match these filters"
                message="Try clearing a filter or widening the date range."
                action={
                  hasFilters ? (
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            }
          />
          <PagedListFooter
            isFetchNextPageError={query.isFetchNextPageError}
            error={query.error}
            hasNextPage={Boolean(query.hasNextPage)}
            isFetchingNextPage={query.isFetchingNextPage}
            fetchNextPage={() => void query.fetchNextPage()}
            subject="activity entries"
          />
        </>
      )}
    </div>
  );
}
