import { useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage, apiGet, apiPatch } from "../lib/api";
import { formatIST } from "../lib/format";
import { useAuth } from "../lib/auth";
import type { Enquiry, EnquiryStatus, Paged } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable, type Column } from "../components/DataTable";
import { Drawer } from "../components/Drawer";
import { PageHeader } from "../components/PageHeader";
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

  const query = useInfiniteQuery({
    queryKey: ["admin-enquiries", status],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (status) params.set("status", status);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<Enquiry>>(`/admin/enquiries?${params.toString()}`);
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
          <p className="text-ink">{enquiry.phone}</p>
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
      className: "whitespace-nowrap text-xs text-muted",
      cell: (enquiry) => formatIST(enquiry.createdAt),
    },
    {
      key: "open",
      header: "",
      cell: (enquiry) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setSelectedId(enquiry.id);
          }}
          className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-primary hover:bg-surface-2"
        >
          Open
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Enquiries"
        subtitle="Website enquiries, newest first. Click a row to read the full message and update its status."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter enquiries by status" className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1">
          {TABS.map((tab) => {
            const active = status === tab.value;
            return (
              <button
                key={tab.value || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setStatus(tab.value)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  active ? "bg-primary text-white" : "text-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted">
          Loaded {items.length} enquir{items.length === 1 ? "y" : "ies"}
          {!query.hasNextPage && items.length > 0 ? " — end of list" : ""}
        </p>
      </div>

      {query.isLoading ? (
        <LoadingSkeleton label="Loading enquiries…" />
      ) : query.isError ? (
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
            minWidthClass="min-w-[980px]"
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
          {query.hasNextPage ? (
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

      {selectedId ? (
        <EnquiryDrawer
          key={selectedId}
          enquiryId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </div>
  );
}

function EnquiryDrawer({ enquiryId, onClose }: { enquiryId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-enquiry", enquiryId],
    queryFn: () => apiGet<Enquiry>(`/admin/enquiries/${enquiryId}`),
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge status={enquiry.status}>{enquiry.status}</Badge>
            <span className="text-xs text-muted">Received {formatIST(enquiry.createdAt)}</span>
          </div>

          {actionError ? (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              {actionError}
            </p>
          ) : null}

          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Name</dt>
              <dd className="mt-0.5 text-sm text-ink">{enquiry.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Company</dt>
              <dd className="mt-0.5 text-sm text-ink">{enquiry.company || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Phone</dt>
              <dd className="mt-0.5 text-sm">
                <a href={`tel:${enquiry.phone}`} className="font-medium text-primary hover:underline">
                  {enquiry.phone}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Email</dt>
              <dd className="mt-0.5 text-sm">
                {enquiry.email ? (
                  <a href={`mailto:${enquiry.email}`} className="font-medium text-primary hover:underline">
                    {enquiry.email}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Product</dt>
              <dd className="mt-0.5 text-sm">
                {enquiry.product ? (
                  hasPermission("products.manage") && enquiry.productId ? (
                    <Link to={`/products/${enquiry.productId}`} className="font-medium text-primary hover:underline">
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
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Source page</dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-ink">{enquiry.sourcePage || "—"}</dd>
            </div>
          </dl>

          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Message</h3>
            <p className="mt-1 whitespace-pre-wrap rounded-md border border-border bg-surface-2/50 p-3 text-sm text-ink">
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
              onClick={() => mutation.mutate("NEW")}
            >
              Reopen
            </Button>
          </div>
          <p className="text-xs text-muted">These actions are also available in the Android app.</p>
        </div>
      ) : null}
    </Drawer>
  );
}
