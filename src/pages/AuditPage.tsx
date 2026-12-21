import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { apiErrorMessage, apiGet } from "../lib/api";
import { formatIST } from "../lib/format";
import { useDebouncedValue } from "../lib/hooks";
import type { AuditLogItem, Paged } from "../lib/types";
import { Button } from "../components/Button";
import { DataTable, type Column } from "../components/DataTable";
import { Drawer } from "../components/Drawer";
import { ErrorBanner } from "../components/ErrorBanner";
import { fieldLabelClass, inputClass } from "../components/FormField";
import { GlassCard } from "../components/GlassCard";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";

export function AuditPage() {
  const [actionText, setActionText] = useState("");
  const [entityTypeText, setEntityTypeText] = useState("");
  const [entityIdText, setEntityIdText] = useState("");
  const [actorIdText, setActorIdText] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [metaTarget, setMetaTarget] = useState<AuditLogItem | null>(null);

  const action = useDebouncedValue(actionText.trim(), 300);
  const entityType = useDebouncedValue(entityTypeText.trim(), 300);
  const entityId = useDebouncedValue(entityIdText.trim(), 300);
  const actorId = useDebouncedValue(actorIdText.trim(), 300);

  const query = useInfiniteQuery({
    queryKey: ["audit-log", { action, entityType, entityId, actorId, from, to }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (action) params.set("action", action);
      if (entityType) params.set("entityType", entityType);
      if (entityId) params.set("entityId", entityId);
      if (actorId) params.set("actorId", actorId);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<AuditLogItem>>(`/audit-log?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const hasFilters =
    actionText.trim() !== "" ||
    entityTypeText.trim() !== "" ||
    entityIdText.trim() !== "" ||
    actorIdText.trim() !== "" ||
    from !== "" ||
    to !== "";

  const clearFilters = () => {
    setActionText("");
    setEntityTypeText("");
    setEntityIdText("");
    setActorIdText("");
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
              <span className="font-mono text-[10px] tracking-[0.08em] text-muted uppercase">
                {entry.actorRole}
              </span>
            ) : null}
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: "action",
      header: "Action",
      className: "whitespace-nowrap font-mono text-xs text-ink",
      cell: (entry) => entry.action,
    },
    {
      key: "entity",
      header: "Entity",
      cell: (entry) => {
        if (!entry.entityType && !entry.entityId) return <span className="text-muted">—</span>;
        return (
          <span className="font-mono text-xs text-ink">
            {entry.entityType ? <span className="text-muted">{entry.entityType}</span> : null}
            {entry.entityType && entry.entityId ? " " : ""}
            {entry.entityId ? <span title={entry.entityId}>{entry.entityId.slice(0, 8)}</span> : null}
          </span>
        );
      },
    },
    {
      key: "ip",
      header: "IP",
      className: "whitespace-nowrap font-mono text-[11px] text-muted",
      cell: (entry) => entry.ip || "—",
    },
    {
      key: "meta",
      header: "Meta",
      className: "whitespace-nowrap",
      cell: (entry) =>
        entry.meta === null || entry.meta === undefined ? (
          <span className="text-muted">—</span>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setMetaTarget(entry)}>
            View meta
          </Button>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Audit log"
        subtitle="Every recorded action, newest first. Filter by action, entity, actor or date range."
      />

      <GlassCard as="section" padding="sm" className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="min-w-0">
            <label htmlFor="audit-action" className={fieldLabelClass}>
              Action
            </label>
            <input
              id="audit-action"
              type="text"
              value={actionText}
              onChange={(event) => setActionText(event.target.value)}
              className={inputClass}
              placeholder="payment.approved"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="audit-entity-type" className={fieldLabelClass}>
              Entity type
            </label>
            <input
              id="audit-entity-type"
              type="text"
              value={entityTypeText}
              onChange={(event) => setEntityTypeText(event.target.value)}
              className={inputClass}
              placeholder="proforma"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="audit-entity-id" className={fieldLabelClass}>
              Entity ID
            </label>
            <input
              id="audit-entity-id"
              type="text"
              value={entityIdText}
              onChange={(event) => setEntityIdText(event.target.value)}
              className={inputClass}
              placeholder="01J…"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="audit-actor-id" className={fieldLabelClass}>
              Actor ID
            </label>
            <input
              id="audit-actor-id"
              type="text"
              value={actorIdText}
              onChange={(event) => setActorIdText(event.target.value)}
              className={inputClass}
              placeholder="01J…"
            />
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
          {!query.isLoading && !query.isError ? (
            <p className="font-mono text-[11px] text-muted">
              Showing <span className="tabular-nums">{items.length}</span>{" "}
              {items.length === 1 ? "entry" : "entries"}
              {!query.hasNextPage && items.length > 0 ? " — end of list" : ""}
            </p>
          ) : null}
        </div>
      </GlassCard>

      {query.isLoading ? (
        <LoadingSkeleton label="Loading audit log…" />
      ) : query.isError && !query.isFetchNextPageError ? (
        <QueryErrorState
          title="Couldn't load the audit log"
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
            caption="Audit log entries"
            minWidthClass="min-w-[920px]"
            empty={
              <EmptyState
                title="No audit entries match these filters"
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
          {query.isFetchNextPageError ? (
            <div className="mt-3">
              <ErrorBanner
                action={
                  <Button variant="secondary" size="sm" onClick={() => void query.fetchNextPage()}>
                    Retry
                  </Button>
                }
              >
                Couldn&apos;t load more audit entries — {apiErrorMessage(query.error)}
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

      {metaTarget ? (
        <Drawer open onClose={() => setMetaTarget(null)} title="Audit entry meta" width="lg">
          <div className="flex flex-col gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-medium text-ink">{metaTarget.action}</p>
              <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
                {formatIST(metaTarget.createdAt)}
              </p>
            </div>
            <pre className="overflow-x-auto rounded-control border border-border bg-surface-2 p-3 font-mono text-xs leading-relaxed text-ink">
              {JSON.stringify(metaTarget.meta, null, 2)}
            </pre>
          </div>
        </Drawer>
      ) : null}
    </div>
  );
}
