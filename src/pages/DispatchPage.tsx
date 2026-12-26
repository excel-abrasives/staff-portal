import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, isApiErrorStatus } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatIST } from "../lib/format";
import { formatINR, formatPercent, parseQtyMilli } from "../lib/money";
import { firstAllowedPath } from "../lib/permissions";
import type {
  DispatchItem,
  DispatchWaitingItem,
  ProformaDetail,
} from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable, type Column } from "../components/DataTable";
import { DispatchDrawer } from "../components/DispatchDrawer";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/GlassCard";
import {
  EmptyState,
  ForbiddenState,
  LoadingSkeleton,
  QueryErrorState,
} from "../components/States";

const DISPATCH_PERMISSION_LABEL = "dispatch.mark or proformas.view_all";

function ruleLabel(proforma: ProformaDetail): string {
  if (proforma.dispatchRule === "ADVANCE" && proforma.requiredAdvancePct) {
    return `ADVANCE ${formatPercent(proforma.requiredAdvancePct)}`;
  }
  return proforma.dispatchRule;
}

function DispatchStateCell({ proforma }: { proforma: ProformaDetail }) {
  if (proforma.dispatchState !== "PARTIAL") {
    return <span className="text-sm text-muted">Not dispatched</span>;
  }
  const remainingLines = proforma.items.filter((item) => {
    const remainingMilli = parseQtyMilli(item.remainingQty ?? item.qty);
    return remainingMilli !== null && remainingMilli > 0n;
  });
  return (
    <div className="flex min-w-[190px] flex-col gap-1">
      <Badge tone="warning">Partially dispatched</Badge>
      <span className="text-xs text-muted">
        {remainingLines.length} of {proforma.items.length} line
        {proforma.items.length === 1 ? "" : "s"} remaining
      </span>
      {remainingLines.length > 0 ? (
        <ul className="flex flex-col gap-0.5">
          {remainingLines.map((item) => (
            <li key={item.id} className="font-mono text-[11px] text-ink tabular-nums">
              {item.itemName}: {item.remainingQty ?? item.qty} {item.unit} left
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface DispatchNotice {
  tone: "success" | "warning";
  message: string;
  proformaId: string;
  piNo: string | null;
}

export function DispatchPage() {
  const { hasPermission, permissions } = useAuth();
  const queryClient = useQueryClient();
  const canDispatch = hasPermission("dispatch.mark");
  const [target, setTarget] = useState<DispatchItem | null>(null);
  const [notice, setNotice] = useState<DispatchNotice | null>(null);

  const queueQuery = useQuery({
    queryKey: ["dispatch", "queue"],
    queryFn: ({ signal }) => apiGet<{ items: DispatchItem[] }>("/dispatch/queue", signal),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const waitingQuery = useQuery({
    queryKey: ["dispatch", "waiting"],
    queryFn: ({ signal }) => apiGet<{ items: DispatchWaitingItem[] }>("/dispatch/waiting", signal),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const queue = queueQuery.data?.items ?? [];
  const waiting = waitingQuery.data?.items ?? [];

  const forbidden =
    isApiErrorStatus(queueQuery.error, 403) || isApiErrorStatus(waitingQuery.error, 403);

  if (forbidden) {
    return (
      <div>
        <PageHeader
          title="Dispatch"
          subtitle="Ready-to-dispatch queue and PIs waiting on the payment gate."
        />
        <ForbiddenState
          permission={DISPATCH_PERMISSION_LABEL}
          homePath={firstAllowedPath(permissions)}
        />
      </div>
    );
  }

  const piLink = (proforma: ProformaDetail) => (
    <Link
      to={`/proformas/${proforma.id}`}
      onClick={(event) => event.stopPropagation()}
      className="font-mono text-xs font-medium text-ink underline decoration-border underline-offset-4 transition-colors hover:decoration-ink"
    >
      {proforma.piNo ?? "—"}
    </Link>
  );

  const customerCell = (item: DispatchItem) => (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="font-medium text-ink">{item.customer.name}</span>
      <span className="font-mono text-[11px] text-muted">{item.customer.mobile}</span>
    </div>
  );

  const totalCell = (item: DispatchItem) => (
    <span className="font-mono text-xs text-ink tabular-nums">
      {formatINR(item.proforma.total)}
    </span>
  );

  const approvedCell = (item: DispatchItem) => (
    <span className="font-mono text-xs text-ink tabular-nums">
      {formatINR(item.paid.approvedTotal)}
    </span>
  );

  const requiredCell = (item: DispatchItem) => (
    <span className="font-mono text-xs text-ink tabular-nums">
      {formatINR(item.paid.requiredAmount)}
    </span>
  );

  const issuedCell = (item: DispatchItem) => formatIST(item.proforma.issuedAt);

  const queueColumns: Column<DispatchItem>[] = [
    { key: "piNo", header: "PI No", className: "whitespace-nowrap", cell: (item) => piLink(item.proforma) },
    { key: "customer", header: "Customer", cell: customerCell },
    {
      key: "dispatchState",
      header: "Dispatch state",
      cell: (item) => <DispatchStateCell proforma={item.proforma} />,
    },
    {
      key: "total",
      header: "Total",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: totalCell,
    },
    {
      key: "approved",
      header: "Approved",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: approvedCell,
    },
    {
      key: "required",
      header: "Required",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: requiredCell,
    },
    {
      key: "rule",
      header: "Rule",
      className: "whitespace-nowrap font-mono text-xs text-ink",
      cell: (item) => ruleLabel(item.proforma),
    },
    {
      key: "issuedAt",
      header: "Issued",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: issuedCell,
    },
    {
      key: "actions",
      header: "Action",
      className: "whitespace-nowrap",
      cell: (item) => (
        <Button
          size="sm"
          disabled={!canDispatch}
          disabledReason={!canDispatch ? "Marking PIs dispatched needs dispatch access — ask an administrator if you need it." : undefined}
          aria-describedby={!canDispatch ? "dispatch-permission-hint" : undefined}
          onClick={() => setTarget(item)}
        >
          Dispatch
        </Button>
      ),
    },
  ];

  const waitingColumns: Column<DispatchWaitingItem>[] = [
    { key: "piNo", header: "PI No", className: "whitespace-nowrap", cell: (item) => piLink(item.proforma) },
    { key: "customer", header: "Customer", cell: customerCell },
    {
      key: "dispatchState",
      header: "Dispatch state",
      cell: (item) => <DispatchStateCell proforma={item.proforma} />,
    },
    {
      key: "total",
      header: "Total",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: totalCell,
    },
    {
      key: "approved",
      header: "Approved",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: approvedCell,
    },
    {
      key: "required",
      header: "Required",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: requiredCell,
    },
    {
      key: "gateReason",
      header: "Gate reason",
      className: "min-w-[220px] max-w-[340px] whitespace-normal break-words text-sm text-ink",
      cell: (item) => item.gateReason,
    },
    {
      key: "issuedAt",
      header: "Issued",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: issuedCell,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dispatch"
        subtitle="Ready-to-dispatch queue and PIs waiting on the payment gate. Updates automatically every 45 seconds."
      />

      {notice ? (
        <div
          role="status"
          className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-control border px-4 py-3 text-sm text-ink ${
            notice.tone === "success"
              ? "border-success/30 bg-success-soft"
              : "border-warning/40 bg-warning-soft"
          }`}
        >
          <p className="min-w-0 flex-1 leading-relaxed">{notice.message}</p>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={`/proformas/${notice.proformaId}`}
              className="font-medium text-ink underline decoration-border underline-offset-2 transition-colors hover:decoration-ink"
            >
              View {notice.piNo ?? "PI"}
            </Link>
            <Button variant="ghost" size="sm" onClick={() => setNotice(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      <SectionCard
        title="Ready to dispatch"
        description="Issued PIs whose payment gate is met, waiting to be dispatched (partially or fully)."
        action={
          <span className="font-mono text-[11px] text-muted tabular-nums">
            {queueQuery.isLoading ? "…" : `${queue.length} ready`}
          </span>
        }
        className="mb-4"
      >
        {!canDispatch ? (
          <p id="dispatch-permission-hint" className="mb-3 text-xs leading-relaxed text-muted">
            Marking PIs dispatched needs dispatch access — ask an administrator if you need it.
          </p>
        ) : null}
        {queueQuery.isLoading ? (
          <LoadingSkeleton label="Loading dispatch queue…" />
        ) : queueQuery.isError ? (
          <QueryErrorState
            title="Couldn't load the dispatch queue"
            error={queueQuery.error}
            permission={DISPATCH_PERMISSION_LABEL}
            onRetry={() => void queueQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={queueColumns}
            rows={queue}
            rowKey={(item) => item.proforma.id}
            caption="PIs ready to dispatch"
            minWidthClass="min-w-[1180px]"
            empty={
              <EmptyState
                title="Nothing ready to dispatch"
                message="Issued PIs appear here once approved payments meet the dispatch gate."
              />
            }
          />
        )}
      </SectionCard>

      <SectionCard
        title="Waiting for payment"
        description="Issued PIs whose payment gate is not met yet, with the computed reason."
        action={
          <span className="font-mono text-[11px] text-muted tabular-nums">
            {waitingQuery.isLoading ? "…" : `${waiting.length} waiting`}
          </span>
        }
      >
        {waitingQuery.isLoading ? (
          <LoadingSkeleton label="Loading waiting list…" />
        ) : waitingQuery.isError ? (
          <QueryErrorState
            title="Couldn't load the waiting list"
            error={waitingQuery.error}
            permission={DISPATCH_PERMISSION_LABEL}
            onRetry={() => void waitingQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={waitingColumns}
            rows={waiting}
            rowKey={(item) => item.proforma.id}
            caption="PIs waiting on the payment gate"
            minWidthClass="min-w-[1140px]"
            empty={
              <EmptyState
                title="Nothing waiting"
                message="Every issued PI either meets its gate or has already been dispatched."
              />
            }
          />
        )}
      </SectionCard>

      {target ? (
        <DispatchDrawer
          proforma={target.proforma}
          customer={target.customer}
          paid={target.paid}
          onClose={() => setTarget(null)}
          onDispatched={(updated) => {
            const label = `PI ${updated.piNo ?? target.proforma.piNo ?? "—"}`;
            if (updated.dispatchState === "FULL") {
              setNotice({
                tone: "success",
                message: `${label} fully dispatched.`,
                proformaId: updated.id,
                piNo: updated.piNo ?? target.proforma.piNo,
              });
            } else if (updated.dispatchState === "PARTIAL") {
              setNotice({
                tone: "warning",
                message: `${label} partially dispatched — remaining lines stay in the queue.`,
                proformaId: updated.id,
                piNo: updated.piNo ?? target.proforma.piNo,
              });
            } else {
              setNotice({
                tone: "success",
                message: `${label} dispatch recorded.`,
                proformaId: updated.id,
                piNo: updated.piNo ?? target.proforma.piNo,
              });
            }
            void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
          }}
        />
      ) : null}
    </div>
  );
}
