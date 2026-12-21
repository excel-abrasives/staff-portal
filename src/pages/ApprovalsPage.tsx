import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  apiErrorMessage,
  apiGet,
  apiPost,
  isAmbiguousApiError,
  isApiErrorStatus,
  parseFieldErrors,
} from "../lib/api";
import { formatDateOnly } from "../lib/date";
import { formatIST } from "../lib/format";
import { invalidateCustomerRelated } from "../lib/invalidate";
import { formatINR } from "../lib/money";
import type { Paged, PaymentRow } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { ErrorBanner } from "../components/ErrorBanner";
import { FormDrawer } from "../components/FormDrawer";
import { FormField, textareaClass } from "../components/FormField";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";
import { useToast } from "../components/Toast";
import type { QueryClient } from "@tanstack/react-query";

const REJECT_FIELDS = new Set(["reason"]);

function invalidateAfterDecision(queryClient: QueryClient, payment: PaymentRow): void {
  void queryClient.invalidateQueries({ queryKey: ["payments"] });
  void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  void queryClient.invalidateQueries({ queryKey: ["proforma", payment.proformaId] });
  void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
  invalidateCustomerRelated(queryClient, payment.customerId);
}

function RejectClaimDrawer({ payment, onClose }: { payment: PaymentRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFieldErrors({});
    setFormError(null);

    const trimmed = reason.trim();
    if (trimmed.length === 0) {
      setFieldErrors({ reason: "Enter a reason for rejecting this claim." });
      setFormError("Please fix the highlighted fields.");
      return;
    }
    if (trimmed.length > 1000) {
      setFieldErrors({ reason: "Reason must be 1000 characters or fewer." });
      setFormError("Please fix the highlighted fields.");
      return;
    }

    setSaving(true);
    try {
      await apiPost<PaymentRow>(`/payments/${payment.id}/reject`, { reason: trimmed });
      invalidateAfterDecision(queryClient, payment);
      toast.show(`Rejected claim from ${payment.customerName}`);
      onClose();
    } catch (err) {
      if (isApiErrorStatus(err, 409)) {
        setFormError("This claim was already decided.");
        invalidateAfterDecision(queryClient, payment);
      } else {
        if (isAmbiguousApiError(err)) invalidateAfterDecision(queryClient, payment);
        const parsed = parseFieldErrors(err, REJECT_FIELDS);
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
      title="Reject payment claim"
      onClose={onClose}
      formId="reject-claim-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Reject claim"
      width="md"
    >
      <div className="rounded-control border border-border bg-surface-2 px-3 py-2">
        <p className="text-sm font-medium text-ink">{payment.customerName}</p>
        <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
          {payment.piNo ?? "—"} · {formatINR(payment.amount)} · {payment.mode}
        </p>
      </div>
      <FormField
        label="Reason"
        htmlFor="reject-reason"
        required
        error={fieldErrors.reason}
        hint="The claim creator is notified with this reason."
      >
        <textarea
          id="reject-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className={textareaClass}
          rows={4}
          maxLength={1000}
          placeholder="e.g. UTR does not match the bank statement"
        />
      </FormField>
    </FormDrawer>
  );
}

export function ApprovalsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const query = useInfiniteQuery({
    queryKey: ["payments", { status: "CLAIMED" }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ status: "CLAIMED", limit: "20" });
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<PaymentRow>>(`/payments?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const [approveTarget, setApproveTarget] = useState<PaymentRow | null>(null);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentRow | null>(null);

  const approveMutation = useMutation({
    mutationFn: (payment: PaymentRow) => apiPost<PaymentRow>(`/payments/${payment.id}/approve`),
  });

  const closeApprove = () => {
    if (approveMutation.isPending) return;
    setApproveTarget(null);
    setApproveError(null);
  };

  const confirmApprove = async () => {
    if (!approveTarget) return;
    setApproveError(null);
    const target = approveTarget;
    try {
      const approved = await approveMutation.mutateAsync(target);
      invalidateAfterDecision(queryClient, target);
      toast.show(`Approved ${formatINR(approved.amount)} from ${approved.customerName}`);
      setApproveTarget(null);
    } catch (err) {
      if (isApiErrorStatus(err, 409)) {
        setApproveError("This claim was already decided.");
        invalidateAfterDecision(queryClient, target);
      } else {
        if (isAmbiguousApiError(err)) invalidateAfterDecision(queryClient, target);
        setApproveError(apiErrorMessage(err));
      }
    }
  };

  const columns: Column<PaymentRow>[] = [
    {
      key: "piNo",
      header: "PI No",
      className: "whitespace-nowrap",
      cell: (payment) => (
        <Link
          to={`/proformas/${payment.proformaId}`}
          onClick={(event) => event.stopPropagation()}
          className="font-mono text-xs font-medium text-ink underline decoration-border underline-offset-4 transition-colors hover:decoration-ink"
        >
          {payment.piNo ?? "—"}
        </Link>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (payment) => <span className="font-medium text-ink">{payment.customerName}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (payment) => (
        <span className="font-mono text-xs font-medium text-ink tabular-nums">
          {formatINR(payment.amount)}
        </span>
      ),
    },
    {
      key: "mode",
      header: "Mode",
      className: "whitespace-nowrap font-mono text-xs text-ink",
      cell: (payment) => payment.mode,
    },
    {
      key: "reference",
      header: "Reference",
      className: "font-mono text-xs text-ink",
      cell: (payment) => payment.reference || "—",
    },
    {
      key: "paidOn",
      header: "Paid on",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (payment) => formatDateOnly(payment.paidOn),
    },
    {
      key: "createdBy",
      header: "Raised by",
      cell: (payment) => (
        <span className="text-sm text-ink">{payment.createdBy ? payment.createdBy.name : "Customer link"}</span>
      ),
    },
    {
      key: "source",
      header: "Source",
      cell: (payment) => (
        <Badge tone={payment.source === "CUSTOMER_LINK" ? "info" : "neutral"}>
          {payment.source === "CUSTOMER_LINK"
            ? "Customer link"
            : payment.source === "EXEC"
              ? "Exec"
              : payment.source}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (payment) => formatIST(payment.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      cell: (payment) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              setApproveError(null);
              setApproveTarget(payment);
            }}
          >
            Approve
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setRejectTarget(payment)}>
            Reject
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Payment approvals"
        subtitle="Payment claims raised by execs and the customer payment link. Approving updates the ledger and dispatch gate."
      />

      {!query.isLoading && !query.isError ? (
        <p className="mb-3 font-mono text-[11px] text-muted">
          Showing <span className="tabular-nums">{items.length}</span> claim
          {items.length === 1 ? "" : "s"}
          {!query.hasNextPage && items.length > 0 ? " — end of list" : ""}
        </p>
      ) : null}

      {query.isLoading ? (
        <LoadingSkeleton label="Loading payment claims…" />
      ) : query.isError && !query.isFetchNextPageError ? (
        <QueryErrorState
          title="Couldn't load payment claims"
          error={query.error}
          permission="payments.approve"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(payment) => payment.id}
            caption="Payment claims awaiting approval"
            minWidthClass="min-w-[1180px]"
            empty={
              <EmptyState
                title="No payment claims awaiting approval"
                message="New claims raised by execs or the customer payment link will appear here."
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
                Couldn&apos;t load more claims — {apiErrorMessage(query.error)}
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

      <ConfirmDialog
        open={approveTarget !== null}
        title="Approve payment claim"
        message={
          approveTarget
            ? `Approve payment of ${formatINR(approveTarget.amount)} from ${approveTarget.customerName} against ${approveTarget.piNo ?? "—"}? This updates the ledger and dispatch gate.`
            : ""
        }
        confirmLabel="Approve"
        tone="primary"
        loading={approveMutation.isPending}
        error={approveError}
        onCancel={closeApprove}
        onConfirm={() => void confirmApprove()}
      />

      {rejectTarget ? (
        <RejectClaimDrawer payment={rejectTarget} onClose={() => setRejectTarget(null)} />
      ) : null}
    </div>
  );
}
