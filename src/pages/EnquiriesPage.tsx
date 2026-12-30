import { useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiGet, apiPatch } from "../lib/api";
import { formatIST } from "../lib/format";
import { useAuth } from "../lib/auth";
import type { Enquiry, EnquiryStatus, Paged } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { Drawer } from "../components/Drawer";
import { ErrorBanner } from "../components/ErrorBanner";
import { FilterTabs } from "../components/FilterTabs";
import { detailLabelClass as detailLabel } from "../components/FormField";
import { PageHeader } from "../components/PageHeader";
import { ListCount, PagedListFooter } from "../components/PagedListFooter";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

const TABS: { value: "" | EnquiryStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "NEW", label: "New" },
  { value: "READ", label: "Read" },
  { value: "CLOSED", label: "Closed" },
];

export function EnquiriesPage() {
  const [status, setStatus] = useState<"" | EnquiryStatus>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [clearOpen, setClearOpen] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const clearMutation = useMutation({
    mutationFn: () => apiDelete<{ deleted: number }>("/admin/enquiries/closed"),
    onSuccess: (data) => {
      setClearError(null);
      setClearOpen(false);
      setSelectedId(null);
      void queryClient.invalidateQueries({ queryKey: ["admin-enquiries"] });
      toast.show(
        data.deleted === 1 ? "Removed 1 closed enquiry" : `Removed ${data.deleted} closed enquiries`,
      );
    },
    onError: (err) => {
      setClearError(apiErrorMessage(err));
    },
  });

  const query = useInfiniteQuery({
    queryKey: ["admin-enquiries", status],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (status) params.set("status", status);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<Enquiry>>(`/admin/enquiries?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    refetchInterval: 60_000,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const columns: Column<Enquiry>[] = [
    {
      key: "contact",
      header: "Name / company",
      cell: (enquiry) => (
        <div className="min-w-[140px]">
          <p className="font-medium text-ink">{enquiry.name}</p>
          <p className="text-xs text-muted">{enquiry.company || "—"}</p>
        </div>
      ),
    },
    {
      key: "reach",
      header: "Phone / email",
      cell: (enquiry) => (
        <div className="min-w-[130px] text-xs">
          <p className="font-mono text-ink">{enquiry.phone}</p>
          <p className="text-muted">{enquiry.email || "—"}</p>
        </div>
      ),
    },
    {
      key: "product",
      header: "Product",
      cell: (enquiry) => <span className="text-sm">{enquiry.product ? enquiry.product.name : "—"}</span>,
    },
    {
      key: "message",
      header: "Message",
      cell: (enquiry) => (
        <p className="line-clamp-2 max-w-xs text-xs text-muted">{enquiry.message}</p>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (enquiry) => <Badge status={enquiry.status}>{enquiry.status}</Badge>,
    },
    {
      key: "createdAt",
      header: "Received",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (enquiry) => formatIST(enquiry.createdAt),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Enquiries"
        subtitle="Website enquiries, newest first. Click a row to read the full message and update its status."
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterTabs
          ariaLabel="Filter enquiries by status"
          options={TABS}
          value={status}
          onChange={setStatus}
        />
        <ListCount
          loading={query.isLoading}
          error={query.isError}
          count={items.length}
          hasNextPage={Boolean(query.hasNextPage)}
          nouns={{ one: "enquiry", many: "enquiries" }}
          verb="Loaded"
        />
        <div className="ml-auto">
          <Button
            variant="secondary"
            size="sm"
            disabled={clearMutation.isPending}
            onClick={() => {
              setClearError(null);
              setClearOpen(true);
            }}
          >
            Clear closed enquiries
          </Button>
        </div>
      </div>

      {query.isLoading ? (
        <LoadingSkeleton label="Loading enquiries…" />
      ) : query.isError && !query.isFetchNextPageError ? (
        <QueryErrorState
          title="Couldn't load enquiries"
          error={query.error}
          permission="enquiries.manage"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(enquiry) => enquiry.id}
            caption="Website enquiries"
            rowLabel={(enquiry) => `Read enquiry from ${enquiry.name}`}
            minWidthClass="min-w-[860px]"
            onRowClick={(enquiry) => setSelectedId(enquiry.id)}
            empty={
              <EmptyState
                title={status ? `No ${status.toLowerCase()} enquiries` : "No enquiries yet"}
                message={
                  status
                    ? "Try another status filter or view all enquiries."
                    : "New enquiries submitted on the public website will appear here."
                }
                action={
                  status ? (
                    <Button variant="secondary" size="sm" onClick={() => setStatus("")}>
                      View all enquiries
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
            subject="enquiries"
          />
        </>
      )}

      {selectedId ? (
        <EnquiryDrawer
          key={selectedId}
          enquiryId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}

      {clearOpen ? (
        <ConfirmDialog
          open
          title="Clear closed enquiries?"
          message="This permanently removes every closed enquiry from the list and the database. New and read enquiries are not affected. This cannot be undone."
          confirmLabel="Clear closed"
          tone="danger"
          loading={clearMutation.isPending}
          error={clearError}
          onCancel={() => {
            if (clearMutation.isPending) return;
            setClearOpen(false);
            setClearError(null);
          }}
          onConfirm={() => clearMutation.mutate()}
        />
      ) : null}
    </div>
  );
}

const detailLink = "font-medium text-ink underline decoration-border underline-offset-2 transition-colors hover:decoration-ink";

function EnquiryDrawer({ enquiryId, onClose }: { enquiryId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-enquiry", enquiryId],
    queryFn: ({ signal }) => apiGet<Enquiry>(`/admin/enquiries/${enquiryId}`, signal),
  });

  const mutation = useMutation({
    mutationFn: (nextStatus: EnquiryStatus) =>
      apiPatch<Enquiry>(`/admin/enquiries/${enquiryId}`, { status: nextStatus }),
    onSuccess: (updated) => {
      setActionError(null);
      queryClient.setQueryData(["admin-enquiry", enquiryId], updated);
      void queryClient.invalidateQueries({ queryKey: ["admin-enquiries"] });
      toast.show(`Enquiry marked ${updated.status}`);
    },
    onError: (err) => {
      setActionError(apiErrorMessage(err));
    },
  });

  const enquiry = query.data;
  const busy = mutation.isPending;

  return (
    <Drawer open onClose={onClose} title="Enquiry details" width="lg">
      {query.isLoading ? (
        <LoadingSkeleton label="Loading enquiry…" />
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load the enquiry"
          error={query.error}
          permission="enquiries.manage"
          onRetry={() => void query.refetch()}
        />
      ) : enquiry ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <Badge status={enquiry.status}>{enquiry.status}</Badge>
            <span className="font-mono text-[11px] text-muted tabular-nums">
              Received {formatIST(enquiry.createdAt)}
            </span>
          </div>

          {actionError ? <ErrorBanner>{actionError}</ErrorBanner> : null}

          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className={detailLabel}>Name</dt>
              <dd className="mt-1 text-sm text-ink">{enquiry.name}</dd>
            </div>
            <div>
              <dt className={detailLabel}>Company</dt>
              <dd className="mt-1 text-sm text-ink">{enquiry.company || "—"}</dd>
            </div>
            <div>
              <dt className={detailLabel}>Phone</dt>
              <dd className="mt-1 text-sm">
                <a href={`tel:${enquiry.phone}`} className={`font-mono ${detailLink}`}>
                  {enquiry.phone}
                </a>
              </dd>
            </div>
            <div>
              <dt className={detailLabel}>Email</dt>
              <dd className="mt-1 text-sm">
                {enquiry.email ? (
                  <a href={`mailto:${enquiry.email}`} className={detailLink}>
                    {enquiry.email}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className={detailLabel}>Product</dt>
              <dd className="mt-1 text-sm">
                {enquiry.product ? (
                  hasPermission("products.manage") && enquiry.productId ? (
                    <Link to={`/products/${enquiry.productId}`} className={detailLink}>
                      {enquiry.product.name}
                    </Link>
                  ) : (
                    enquiry.product.name
                  )
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className={detailLabel}>Source page</dt>
              <dd className="mt-1 font-mono text-xs break-all text-ink">{enquiry.sourcePage || "—"}</dd>
            </div>
          </dl>

          <div>
            <h3 className={detailLabel}>Message</h3>
            <p className="mt-1.5 rounded-control border border-border bg-bg px-3 py-3 text-sm leading-relaxed whitespace-pre-wrap text-ink">
              {enquiry.message}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              loading={busy && mutation.variables === "READ"}
              disabled={enquiry.status !== "NEW" || busy}
              disabledReason={enquiry.status !== "NEW" ? "Enquiry is already read or closed" : undefined}
              aria-describedby={enquiry.status !== "NEW" ? "enquiry-read-hint" : undefined}
              onClick={() => mutation.mutate("READ")}
            >
              Mark read
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={busy && mutation.variables === "CLOSED"}
              disabled={enquiry.status === "CLOSED" || busy}
              disabledReason={enquiry.status === "CLOSED" ? "Enquiry is already closed" : undefined}
              aria-describedby={enquiry.status === "CLOSED" ? "enquiry-close-hint" : undefined}
              onClick={() => mutation.mutate("CLOSED")}
            >
              Close
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={busy && mutation.variables === "NEW"}
              disabled={enquiry.status !== "CLOSED" || busy}
              disabledReason={enquiry.status !== "CLOSED" ? "Only closed enquiries can be reopened" : undefined}
              aria-describedby={enquiry.status !== "CLOSED" ? "enquiry-reopen-hint" : undefined}
              onClick={() => mutation.mutate("NEW")}
            >
              Reopen
            </Button>
          </div>
          {enquiry.status !== "NEW" ? (
            <p id="enquiry-read-hint" className="text-xs text-muted">
              Enquiry is already read or closed.
            </p>
          ) : null}
          {enquiry.status === "CLOSED" ? (
            <p id="enquiry-close-hint" className="text-xs text-muted">
              Enquiry is already closed.
            </p>
          ) : null}
          {enquiry.status !== "CLOSED" ? (
            <p id="enquiry-reopen-hint" className="text-xs text-muted">
              Only closed enquiries can be reopened.
            </p>
          ) : null}
          <p className="text-xs text-muted">These actions are also available in the Android app.</p>
        </div>
      ) : null}
    </Drawer>
  );
}
