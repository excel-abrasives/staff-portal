import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiErrorMessage,
  apiGet,
  apiPost,
  ApiError,
  isAmbiguousApiError,
  isApiErrorStatus,
  parseFieldErrors,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { parseIstLocalDateTime } from "../lib/date";
import { formatIST, nullIfBlank } from "../lib/format";
import { invalidateCustomerRelated } from "../lib/invalidate";
import { formatINR, formatPercent } from "../lib/money";
import { firstAllowedPath } from "../lib/permissions";
import type {
  DispatchItem,
  DispatchWaitingItem,
  ProformaDetail,
} from "../lib/types";
import { Button } from "../components/Button";
import { DataTable, type Column } from "../components/DataTable";
import { FormDrawer } from "../components/FormDrawer";
import {
  FormField,
  inputClass,
  textareaClass,
} from "../components/FormField";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/GlassCard";
import {
  EmptyState,
  ForbiddenState,
  LoadingSkeleton,
  QueryErrorState,
} from "../components/States";
import { useToast } from "../components/Toast";

const DISPATCH_FIELDS = new Set(["dispatchedAt", "dispatchRef", "transport", "notes"]);
const DISPATCH_PERMISSION_LABEL = "dispatch.mark or proformas.view_all";

function ruleLabel(proforma: ProformaDetail): string {
  if (proforma.dispatchRule === "ADVANCE" && proforma.requiredAdvancePct) {
    return `ADVANCE ${formatPercent(proforma.requiredAdvancePct)}`;
  }
  return proforma.dispatchRule;
}

/** Current instant as a `datetime-local` value in IST (`YYYY-MM-DDTHH:mm`). */
function nowIstLocalInput(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const rawHour = get("hour");
  const hour = rawHour === "24" ? "00" : rawHour;
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

function MarkDispatchDrawer({ item, onClose }: { item: DispatchItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const proforma = item.proforma;
  const [dispatchedAt, setDispatchedAt] = useState(nowIstLocalInput);
  const [dispatchRef, setDispatchRef] = useState("");
  const [transport, setTransport] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFieldErrors({});
    setFormError(null);

    const localErrors: Record<string, string> = {};
    const parsedDate = dispatchedAt.trim() === "" ? null : parseIstLocalDateTime(dispatchedAt);
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      localErrors.dispatchedAt = "Choose the dispatch date and time.";
    }
    if (dispatchRef.trim() === "") {
      localErrors.dispatchRef = "Enter the dispatch reference.";
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError("Please fix the highlighted fields.");
      return;
    }

    setSaving(true);
    try {
      await apiPost<ProformaDetail>(`/proformas/${proforma.id}/dispatch`, {
        dispatchedAt: parsedDate!.toISOString(),
        dispatchRef: dispatchRef.trim(),
        transport: nullIfBlank(transport),
        notes: nullIfBlank(notes),
      });
      void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
      void queryClient.invalidateQueries({ queryKey: ["proformas"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["proforma", proforma.id] });
      invalidateCustomerRelated(queryClient, item.customer.id);
      toast.show(`PI ${proforma.piNo ?? "—"} marked dispatched`);
      onClose();
    } catch (err) {
      if (isApiErrorStatus(err, 422)) {
        const gateReason =
          err instanceof ApiError && typeof err.details?.gateReason === "string"
            ? err.details.gateReason
            : null;
        const message = apiErrorMessage(err);
        setFormError(
          gateReason && !message.includes(gateReason) ? `${message} — ${gateReason}` : message,
        );
        void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
      } else if (isApiErrorStatus(err, 409)) {
        setFormError("This PI was already dispatched.");
        void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
        void queryClient.invalidateQueries({ queryKey: ["proformas"] });
        void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        void queryClient.invalidateQueries({ queryKey: ["proforma", proforma.id] });
        invalidateCustomerRelated(queryClient, item.customer.id);
      } else {
        if (isAmbiguousApiError(err)) {
          void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
          void queryClient.invalidateQueries({ queryKey: ["proformas"] });
          void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          void queryClient.invalidateQueries({ queryKey: ["proforma", proforma.id] });
          invalidateCustomerRelated(queryClient, item.customer.id);
        }
        const parsed = parseFieldErrors(err, DISPATCH_FIELDS);
        setFieldErrors(parsed.fieldErrors);
        setFormError(
          parsed.formError ??
            (Object.keys(parsed.fieldErrors).length > 0
              ? "Please fix the highlighted fields."
              : apiErrorMessage(err)),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title="Mark dispatched"
      onClose={onClose}
      formId="mark-dispatch-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Mark dispatched"
      width="md"
    >
      <div className="rounded-control border border-border bg-surface-2 px-3 py-2">
        <p className="text-sm font-medium text-ink">
          {proforma.piNo ?? "—"} · {item.customer.name}
        </p>
        <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
          Total {formatINR(proforma.total)} · approved {formatINR(item.paid.approvedTotal)}
        </p>
      </div>
      <FormField
        label="Dispatched at (IST)"
        htmlFor="dispatch-at"
        required
        error={fieldErrors.dispatchedAt}
        hint="Prefilled with the current IST time."
      >
        <input
          id="dispatch-at"
          type="datetime-local"
          value={dispatchedAt}
          onChange={(event) => setDispatchedAt(event.target.value)}
          className={inputClass}
        />
      </FormField>
      <FormField
        label="Dispatch reference"
        htmlFor="dispatch-ref"
        required
        error={fieldErrors.dispatchRef}
      >
        <input
          id="dispatch-ref"
          type="text"
          value={dispatchRef}
          onChange={(event) => setDispatchRef(event.target.value)}
          className={inputClass}
          maxLength={120}
          placeholder="LR / docket / courier reference"
        />
      </FormField>
      <FormField label="Transport" htmlFor="dispatch-transport" error={fieldErrors.transport}>
        <input
          id="dispatch-transport"
          type="text"
          value={transport}
          onChange={(event) => setTransport(event.target.value)}
          className={inputClass}
          maxLength={120}
          placeholder="Transporter / road courier"
        />
      </FormField>
      <FormField label="Notes" htmlFor="dispatch-notes" error={fieldErrors.notes}>
        <textarea
          id="dispatch-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className={textareaClass}
          rows={3}
          placeholder="Optional dispatch notes"
        />
      </FormField>
      <p className="text-xs leading-relaxed text-muted">
        Dispatch closes this PI for revisions and cancellation.
      </p>
    </FormDrawer>
  );
}

export function DispatchPage() {
  const { hasPermission, permissions } = useAuth();
  const canDispatch = hasPermission("dispatch.mark");
  const [target, setTarget] = useState<DispatchItem | null>(null);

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
          Mark dispatched
        </Button>
      ),
    },
  ];

  const waitingColumns: Column<DispatchWaitingItem>[] = [
    { key: "piNo", header: "PI No", className: "whitespace-nowrap", cell: (item) => piLink(item.proforma) },
    { key: "customer", header: "Customer", cell: customerCell },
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

      <SectionCard
        title="Ready to dispatch"
        description="Issued PIs whose payment gate is met, waiting to be marked dispatched."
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
            minWidthClass="min-w-[980px]"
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
            minWidthClass="min-w-[960px]"
            empty={
              <EmptyState
                title="Nothing waiting"
                message="Every issued PI either meets its gate or has already been dispatched."
              />
            }
          />
        )}
      </SectionCard>

      {target ? <MarkDispatchDrawer item={target} onClose={() => setTarget(null)} /> : null}
    </div>
  );
}
