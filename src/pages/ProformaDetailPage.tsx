import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  apiDelete,
  apiErrorMessage,
  apiGet,
  apiPost,
  isAmbiguousApiError,
  isApiErrorStatus,
  parseFieldErrors,
} from "../lib/api";
import { formatDateOnly, todayIstDate } from "../lib/date";
import { useAuth } from "../lib/auth";
import { formatIST, nullIfBlank } from "../lib/format";
import { invalidateCustomerRelated } from "../lib/invalidate";
import {
  decimalOrNull,
  formatINR,
  formatPercent,
  isZeroDecimal,
  parseMoneyPaise,
  subtractMoney,
} from "../lib/money";
import { downloadProformaPdf, proformaPdfFilename, type ProformaPdfData } from "../lib/pdf";
import {
  draftFromDetailItem,
  draftToPayload,
  validateItemDrafts,
  type ProformaItemDraft,
} from "../lib/proformaItems";
import { useConfirmAction } from "../lib/useConfirmAction";
import type {
  DispatchEntryItem,
  DispatchRule,
  PaymentCreateInput,
  PaymentMode,
  ProformaDetail,
  ProformaItem,
  ProformaPayment,
  ProformaRevision,
  ProformaReviseInput,
  ProformaShare,
  PublicSiteInfo,
} from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { buttonClass } from "../components/buttonStyles";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { DispatchDrawer } from "../components/DispatchDrawer";
import { Drawer } from "../components/Drawer";
import { ErrorBanner } from "../components/ErrorBanner";
import { FormDrawer } from "../components/FormDrawer";
import { FormField, inputClass, selectClass, textareaClass } from "../components/FormField";
import { GlassCard } from "../components/GlassCard";
import {
  ArrowUpRightIcon,
  CheckIcon,
  DownloadIcon,
  LinkIcon,
  MailIcon,
  TrashIcon,
} from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { ProformaForm } from "../components/ProformaForm";
import { ProformaItemsEditor } from "../components/ProformaItemsEditor";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";
import { useToast } from "../components/Toast";

const detailLabel = "font-mono text-[10px] font-medium tracking-[0.12em] text-muted uppercase";

const RULE_OPTIONS: DispatchRule[] = ["FULL", "ADVANCE", "CREDIT"];
const PAYMENT_MODES: PaymentMode[] = ["UPI", "NEFT", "RTGS", "CASH", "CHEQUE"];

const PROFORMA_FORM_FIELDS = new Set([
  "customerId",
  "dispatchRule",
  "requiredAdvancePct",
  "notes",
  "terms",
  "items",
  "reason",
]);

const SHARE_FIELDS = new Set(["channel", "recipient", "shareSheet"]);
const PAYMENT_FIELDS = new Set(["proformaId", "amount", "mode", "reference", "paidOn"]);

type ActiveDrawer = "whatsapp" | "email" | "revise" | "claim" | "cancel" | null;

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function invalidateAfterProformaChange(
  queryClient: QueryClient,
  detail: ProformaDetail,
  options: { dispatch?: boolean } = {},
): void {
  void queryClient.invalidateQueries({ queryKey: ["proforma", detail.id] });
  void queryClient.invalidateQueries({ queryKey: ["proformas"] });
  void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  invalidateCustomerRelated(queryClient, detail.customer.id);
  if (options.dispatch) void queryClient.invalidateQueries({ queryKey: ["dispatch"] });
}

function buildPdfData(detail: ProformaDetail, company: PublicSiteInfo["company"]): ProformaPdfData {
  return {
    company: {
      name: company.name,
      legalName: company.legalName,
      address: company.address,
      phone: company.phone,
      email: company.email,
      gstin: company.gstin,
    },
    piNo: detail.piNo,
    revisionNo: detail.revisionNo,
    issuedAt: detail.issuedAt,
    status: detail.status,
    customer: {
      name: detail.customer.name,
      contactPerson: detail.customer.contactPerson,
      mobile: detail.customer.mobile,
      email: detail.customer.email,
      billingAddress: detail.customer.billingAddress,
      gstin: detail.customer.gstin,
      stateCode: detail.customer.stateCode,
    },
    items: detail.items.map((item) => ({
      itemName: item.itemName,
      spec: item.spec ?? {},
      qty: item.qty,
      unit: item.unit,
      rate: item.rate,
      taxPct: item.taxPct,
      lineTotal: item.lineTotal,
    })),
    subtotal: detail.subtotal,
    discountTotal: detail.discountTotal,
    taxTotal: detail.taxTotal,
    total: detail.total,
    notes: detail.notes,
    terms: detail.terms,
  };
}

function specEntries(spec: unknown): [string, string][] {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return [];
  return Object.entries(spec as Record<string, unknown>).map(([key, value]) => {
    let rendered: string;
    if (typeof value === "string") rendered = value;
    else if (typeof value === "number" || typeof value === "boolean") rendered = String(value);
    else if (value === null || value === undefined) rendered = "";
    else rendered = JSON.stringify(value);
    return [key, rendered];
  });
}

export function ProformaDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission("sales.work");
  const canDispatch = hasPermission("dispatch.mark");

  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueLoading, setIssueLoading] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>(null);

  const detailQuery = useQuery({
    queryKey: ["proforma", id],
    queryFn: ({ signal }) => apiGet<ProformaDetail>(`/proformas/${id}`, signal),
    enabled: Boolean(id),
  });

  const detail = detailQuery.data;
  const revisionsQuery = useQuery({
    queryKey: ["proforma-revisions", id],
    queryFn: ({ signal }) => apiGet<{ items: ProformaRevision[] }>(`/proformas/${id}/revisions`, signal),
    enabled: Boolean(id) && Boolean(detail) && detail?.status !== "DRAFT",
  });

  const discardDraft = useConfirmAction<ProformaDetail>({
    action: async (target) => {
      await apiDelete(`/proformas/${target.id}`);
      queryClient.removeQueries({ queryKey: ["proforma", target.id] });
      await queryClient.invalidateQueries({ queryKey: ["proformas"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    successMessage: "Draft discarded",
    onSuccess: () => navigate("/proformas", { replace: true }),
  });

  const downloadPdfFor = async (target: ProformaDetail) => {
    const site = await queryClient.fetchQuery({
      queryKey: ["public-site-company"],
      queryFn: ({ signal }) => apiGet<PublicSiteInfo>("/public/site", signal),
      staleTime: 5 * 60_000,
    });
    await downloadProformaPdf(buildPdfData(target, site.company), proformaPdfFilename(target.piNo));
  };

  const handleDownloadPdf = async () => {
    if (!detail || pdfLoading) return;
    setPdfError(null);
    setPdfLoading(true);
    try {
      await downloadPdfFor(detail);
    } catch (err) {
      setPdfError(apiErrorMessage(err));
    } finally {
      setPdfLoading(false);
    }
  };

  const handleIssue = async () => {
    if (!detail || issueLoading) return;
    setIssueError(null);
    setIssueLoading(true);
    try {
      const issued = await apiPost<ProformaDetail>(`/proformas/${detail.id}/issue`);
      queryClient.setQueryData(["proforma", detail.id], issued);
      invalidateAfterProformaChange(queryClient, issued, { dispatch: true });
      toast.show(issued.piNo ? `PI issued — ${issued.piNo}` : "PI issued");
      setIssueOpen(false);
    } catch (err) {
      if (isAmbiguousApiError(err)) {
        invalidateAfterProformaChange(queryClient, detail, { dispatch: true });
      }
      setIssueError(apiErrorMessage(err));
    } finally {
      setIssueLoading(false);
    }
  };

  const copyPayLink = async (url: string) => {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url);
      toast.show("Pay link copied");
    } catch {
      toast.show("Could not copy the pay link — select and copy it manually.", "error");
    }
  };

  if (detailQuery.isLoading) {
    return (
      <div>
        <PageHeader title="PI" backTo={{ to: "/proformas", label: "PIs" }} />
        <LoadingSkeleton label="Loading proforma…" />
      </div>
    );
  }

  if (detailQuery.isError && isApiErrorStatus(detailQuery.error, 404)) {
    return (
      <div>
        <PageHeader title="Proforma not found" backTo={{ to: "/proformas", label: "PIs" }} />
        <GlassCard as="div" padding="lg" className="mx-auto max-w-lg text-center">
          <h2 className="text-lg font-semibold text-ink">Proforma not found</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            This PI does not exist or is outside your scope. Go back to the PIs list to pick another.
          </p>
          <div className="mt-4">
            <Link to="/proformas" className={buttonClass("secondary", "md")}>
              Back to PIs
            </Link>
          </div>
        </GlassCard>
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <div>
        <PageHeader title="PI" backTo={{ to: "/proformas", label: "PIs" }} />
        <QueryErrorState
          title="Couldn't load this PI"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const dispatchState = detail.dispatchState ?? (detail.dispatch ? "FULL" : "NONE");
  const dispatches = detail.dispatches ?? [];
  const hasDispatches = dispatchState !== "NONE" || dispatches.length > 0;

  const itemColumns: Column<ProformaItem>[] = [
    {
      key: "description",
      header: "Description",
      cell: (item) => {
        const specs = specEntries(item.spec);
        return (
          <div className="min-w-0">
            <p className="font-medium text-ink">{item.itemName}</p>
            {specs.length > 0 ? (
              <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted">
                {specs.map(([key, value]) => (
                  <li key={key} className="break-words">
                    <span className="font-mono">{key}:</span> {value}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "qty",
      header: "Qty",
      className: "whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (item) => `${item.qty} ${item.unit}`,
    },
    ...(dispatchState !== "NONE"
      ? ([
          {
            key: "dispatchedQty",
            header: "Dispatched",
            className: "whitespace-nowrap font-mono text-xs text-ink tabular-nums",
            cell: (item) => `${item.dispatchedQty ?? "0.000"} ${item.unit}`,
          },
          {
            key: "remainingQty",
            header: "Remaining",
            className: "whitespace-nowrap font-mono text-xs text-ink tabular-nums",
            cell: (item) => `${item.remainingQty ?? item.qty} ${item.unit}`,
          },
        ] satisfies Column<ProformaItem>[])
      : []),
    {
      key: "rate",
      header: "Rate",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (item) => formatINR(item.rate),
    },
    {
      key: "taxPct",
      header: "Tax %",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (item) => formatPercent(item.taxPct),
    },
    {
      key: "lineTotal",
      header: "Amount",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs font-medium text-ink tabular-nums",
      cell: (item) => formatINR(item.lineTotal),
    },
  ];

  if (detail.status === "DRAFT") {
    if (!canWrite) {
      return (
        <div>
          <PageHeader
            title="Draft PI"
            subtitle={`Draft for ${detail.customer.name} · ${formatINR(detail.total)}`}
            backTo={{ to: "/proformas", label: "PIs" }}
          />
          <div
            role="status"
            className="mb-4 rounded-control border border-border bg-surface px-4 py-3 text-sm text-ink"
          >
            Editing or issuing draft PIs isn&apos;t included in your access — ask an administrator if you need it.
          </div>
          <GlassCard as="section" padding="md" className="mb-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                {detail.customer.name}
              </h2>
              <Badge status={detail.status}>{detail.status}</Badge>
              <Badge tone="neutral">{detail.dispatchRule}</Badge>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className={detailLabel}>Customer</dt>
                <dd className="mt-1 text-sm font-medium text-ink">{detail.customer.name}</dd>
              </div>
              <div>
                <dt className={detailLabel}>Mobile</dt>
                <dd className="mt-1 font-mono text-xs text-ink">{detail.customer.mobile}</dd>
              </div>
              <div>
                <dt className={detailLabel}>Email</dt>
                <dd className="mt-1 text-sm break-words text-ink">{detail.customer.email || "—"}</dd>
              </div>
              <div>
                <dt className={detailLabel}>Created by</dt>
                <dd className="mt-1 text-sm text-ink">{detail.createdBy.name}</dd>
              </div>
              <div>
                <dt className={detailLabel}>Created</dt>
                <dd className="mt-1 font-mono text-xs text-muted tabular-nums">
                  {formatIST(detail.createdAt)}
                </dd>
              </div>
              <div>
                <dt className={detailLabel}>Updated</dt>
                <dd className="mt-1 font-mono text-xs text-muted tabular-nums">
                  {formatIST(detail.updatedAt)}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className={detailLabel}>Billing address</dt>
                <dd className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                  {detail.customer.billingAddress || "—"}
                </dd>
              </div>
            </dl>
          </GlassCard>

          <section className="mb-6">
            <h2 className="mb-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">Items</h2>
            <DataTable
              columns={itemColumns}
              rows={detail.items}
              rowKey={(item) => item.id}
              caption="PI items"
              minWidthClass={dispatchState !== "NONE" ? "min-w-[920px]" : "min-w-[760px]"}
              empty={<EmptyState title="No items on this PI" />}
            />
            <dl className="mt-3 ml-auto grid w-full max-w-xs grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">Subtotal</dt>
              <dd className="text-right font-mono text-ink tabular-nums">{formatINR(detail.subtotal)}</dd>
              {!isZeroDecimal(detail.discountTotal) ? (
                <>
                  <dt className="text-muted">Discount</dt>
                  <dd className="text-right font-mono text-ink tabular-nums">
                    {formatINR(detail.discountTotal)}
                  </dd>
                </>
              ) : null}
              <dt className="text-muted">Tax</dt>
              <dd className="text-right font-mono text-ink tabular-nums">{formatINR(detail.taxTotal)}</dd>
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="text-right font-mono text-base font-semibold text-ink tabular-nums">
                {formatINR(detail.total)}
              </dd>
            </dl>
          </section>

          <GlassCard as="section" padding="md" className="mb-4">
            <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">Notes &amp; terms</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className={detailLabel}>Notes</h3>
                <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                  {detail.notes || "—"}
                </p>
              </div>
              <div>
                <h3 className={detailLabel}>Terms</h3>
                <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                  {detail.terms || "—"}
                </p>
              </div>
            </div>
          </GlassCard>
        </div>
      );
    }

    return (
      <div>
        <PageHeader
          title="Draft PI"
          subtitle={`Draft for ${detail.customer.name} · ${formatINR(detail.total)}`}
          backTo={{ to: "/proformas", label: "PIs" }}
          actions={
            <>
              <Button
                variant="secondary"
                icon={<TrashIcon className="h-4 w-4 shrink-0" />}
                onClick={() => discardDraft.request(detail)}
              >
                Discard draft
              </Button>
              <Button
                icon={<CheckIcon className="h-4 w-4 shrink-0" />}
                onClick={() => {
                  setIssueError(null);
                  setIssueOpen(true);
                }}
              >
                Issue PI
              </Button>
            </>
          }
        />

        <ProformaForm key={detail.id} mode="edit" initial={detail} />

        <ConfirmDialog
          open={issueOpen}
          title="Issue PI?"
          message="A PI number will be assigned; later changes need a revision. Issue this PI now?"
          confirmLabel="Issue PI"
          tone="primary"
          confirmIcon={<CheckIcon className="h-4 w-4 shrink-0" />}
          loading={issueLoading}
          error={issueError}
          onCancel={() => {
            if (!issueLoading) setIssueOpen(false);
          }}
          onConfirm={() => void handleIssue()}
        />

        <ConfirmDialog
          open={discardDraft.target !== null}
          title="Discard draft?"
          message={
            discardDraft.target
              ? `Discard the draft PI for ${discardDraft.target.customer.name} (${formatINR(discardDraft.target.total)})? This cannot be undone.`
              : ""
          }
          confirmLabel="Discard draft"
          confirmText="DELETE"
          loading={discardDraft.loading}
          error={discardDraft.error}
          onCancel={discardDraft.cancel}
          onConfirm={() => void discardDraft.confirm()}
        />
      </div>
    );
  }

  const isCancelled = detail.status === "CANCELLED";
  const isIssued = detail.status === "ISSUED";
  const approvedIsZero =
    parseMoneyPaise(detail.paid.approvedTotal) === 0n ||
    parseMoneyPaise(detail.paid.approvedTotal) === null;
  const reviseBlockedReason =
    isIssued && hasDispatches ? "Dispatched proformas cannot be revised" : null;
  const cancelBlockedReason =
    isIssued && hasDispatches
      ? "Dispatched proformas cannot be cancelled"
      : isIssued && !approvedIsZero
        ? "Cannot cancel: an approved payment exists"
        : null;
  const showDispatchAction = isIssued && dispatchState !== "FULL" && canDispatch;
  const dispatchGateBlocked = !(detail.paid.gateMet || detail.dispatchRule === "CREDIT");
  const dispatchBlockedReason = dispatchGateBlocked
    ? `Dispatch blocked: ${detail.paid.gateReason || "payment gate not met"}`
    : null;

  const paymentColumns: Column<ProformaPayment>[] = [
    {
      key: "amount",
      header: "Amount",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (payment) => formatINR(payment.amount),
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
      key: "source",
      header: "Source",
      cell: (payment) => (
        <Badge tone={payment.source === "CUSTOMER_LINK" ? "info" : "neutral"}>{payment.source}</Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (payment) => <Badge status={payment.status}>{payment.status}</Badge>,
    },
    {
      key: "createdBy",
      header: "Raised by",
      cell: (payment) => (
        <span className="text-sm text-ink">{payment.createdBy ? payment.createdBy.name : "Customer link"}</span>
      ),
    },
    {
      key: "approvedBy",
      header: "Approved by",
      cell: (payment) => (
        <span className="text-sm text-ink">{payment.approvedBy ? payment.approvedBy.name : "—"}</span>
      ),
    },
    {
      key: "decidedAt",
      header: "Decided",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (payment) => formatIST(payment.decidedAt),
    },
    {
      key: "rejectionReason",
      header: "Rejection reason",
      className: "max-w-[220px] text-sm text-ink",
      cell: (payment) => payment.rejectionReason || "—",
    },
  ];

  const shareColumns: Column<ProformaShare>[] = [
    {
      key: "channel",
      header: "Channel",
      cell: (share) => (
        <Badge tone={share.channel === "EMAIL" ? "info" : "neutral"}>{share.channel}</Badge>
      ),
    },
    {
      key: "recipient",
      header: "Recipient",
      className: "break-words text-sm text-ink",
      cell: (share) => share.recipient,
    },
    {
      key: "sentAt",
      header: "Sent at",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (share) => formatIST(share.sentAt),
    },
    {
      key: "sentBy",
      header: "Sent by",
      cell: (share) => <span className="text-sm text-ink">{share.sentBy.name}</span>,
    },
    {
      key: "result",
      header: "Result",
      cell: (share) => {
        if (share.channel === "EMAIL") {
          const emailSent = share.meta?.emailSent === true;
          return (
            <Badge tone={emailSent ? "success" : "danger"}>
              {emailSent ? "Email sent" : "Email not sent"}
            </Badge>
          );
        }
        return (
          <Badge tone="neutral">
            {share.meta?.shareSheet === true ? "Share sheet" : "Recorded"}
          </Badge>
        );
      },
    },
  ];

  const dispatchItemColumns: Column<DispatchEntryItem>[] = [
    {
      key: "itemName",
      header: "Item",
      cell: (entryItem) => <span className="text-sm text-ink">{entryItem.itemName}</span>,
    },
    {
      key: "qty",
      header: "Qty",
      className: "whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (entryItem) => `${entryItem.qty} ${entryItem.unit}`,
    },
  ];

  const revisions = revisionsQuery.data?.items ?? [];
  const revisionColumns: Column<ProformaRevision>[] = [
    {
      key: "revisionNo",
      header: "Revision",
      className: "whitespace-nowrap font-mono text-xs font-medium text-ink",
      cell: (revision) => `Rev ${revision.revisionNo}`,
    },
    {
      key: "reason",
      header: "Reason",
      className: "text-sm text-ink",
      cell: (revision) => revision.reason || "—",
    },
    {
      key: "createdBy",
      header: "Created by",
      cell: (revision) => <span className="text-sm text-ink">{revision.createdBy.name}</span>,
    },
    {
      key: "createdAt",
      header: "Created at",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (revision) => formatIST(revision.createdAt),
    },
    {
      key: "snapshotTotal",
      header: "Previous total",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (revision) =>
        typeof revision.snapshot?.total === "string" ? formatINR(revision.snapshot.total) : "—",
    },
    {
      key: "snapshotItems",
      header: "Items",
      headerClassName: "text-right",
      className: "text-right font-mono text-xs text-ink tabular-nums",
      cell: (revision) =>
        Array.isArray(revision.snapshot?.items) ? String(revision.snapshot.items.length) : "—",
    },
  ];

  return (
    <div>
      <PageHeader
        title={detail.piNo ? `PI ${detail.piNo}` : "PI"}
        subtitle={`${detail.customer.name} · ${formatINR(detail.total)}`}
        backTo={{ to: "/proformas", label: "PIs" }}
      />

      <GlassCard as="section" padding="md" className="mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-base font-semibold break-all text-ink">
                {detail.piNo ?? "—"}
              </h2>
              <Badge status={detail.status}>{detail.status}</Badge>
              {dispatchState === "PARTIAL" ? (
                <Badge tone="warning">Partially dispatched</Badge>
              ) : null}
              {dispatchState === "FULL" ? <Badge tone="success">Dispatched</Badge> : null}
              {detail.revisionNo > 0 ? <Badge tone="neutral">Rev {detail.revisionNo}</Badge> : null}
            </div>
            <p className="mt-1 text-xs text-muted">
              Created by {detail.createdBy.name} · {formatIST(detail.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<DownloadIcon className="h-4 w-4 shrink-0" />}
              loading={pdfLoading}
              onClick={() => void handleDownloadPdf()}
            >
              Download PDF
            </Button>
            {showDispatchAction ? (
              <Button
                size="sm"
                disabled={Boolean(dispatchBlockedReason)}
                disabledReason={dispatchBlockedReason ?? undefined}
                aria-describedby={dispatchBlockedReason ? "pi-dispatch-blocked-hint" : undefined}
                onClick={() => setDispatchOpen(true)}
              >
                {dispatchState === "PARTIAL" ? "Dispatch remaining" : "Dispatch"}
              </Button>
            ) : null}
            {canWrite && isIssued ? (
              <>
                <Button variant="secondary" size="sm" icon={<MailIcon className="h-4 w-4 shrink-0" />} onClick={() => setActiveDrawer("email")}>
                  Send email
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<ArrowUpRightIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => setActiveDrawer("whatsapp")}
                >
                  Share on WhatsApp
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveDrawer("revise")}
                  disabled={Boolean(reviseBlockedReason)}
                  disabledReason={reviseBlockedReason ?? undefined}
                  aria-describedby={reviseBlockedReason ? "pi-revise-blocked-hint" : undefined}
                >
                  Revise
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setActiveDrawer("claim")}>
                  Record payment claim
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setActiveDrawer("cancel")}
                  disabled={Boolean(cancelBlockedReason)}
                  disabledReason={cancelBlockedReason ?? undefined}
                  aria-describedby={cancelBlockedReason ? "pi-cancel-blocked-hint" : undefined}
                >
                  Cancel PI
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {isIssued &&
        ((canWrite && (reviseBlockedReason || cancelBlockedReason)) ||
          (showDispatchAction && dispatchBlockedReason)) ? (
          <div className="mt-3 flex flex-col gap-1 rounded-control border border-border bg-surface-2/60 px-3 py-2 text-xs text-muted">
            {showDispatchAction && dispatchBlockedReason ? (
              <p id="pi-dispatch-blocked-hint">{dispatchBlockedReason}.</p>
            ) : null}
            {canWrite && reviseBlockedReason ? (
              <p id="pi-revise-blocked-hint">Revise: {reviseBlockedReason}.</p>
            ) : null}
            {canWrite && cancelBlockedReason ? (
              <p id="pi-cancel-blocked-hint">Cancel: {cancelBlockedReason}.</p>
            ) : null}
          </div>
        ) : null}

        {isIssued && detail.shareUrl ? (
          <div className="mt-3 border-t border-border pt-3">
            <p className={detailLabel}>Pay link</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <input
                  readOnly
                  aria-label="Pay link"
                  value={detail.shareUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={<LinkIcon className="h-3.5 w-3.5 shrink-0" />}
                onClick={() => void copyPayLink(detail.shareUrl!)}
              >
                Copy pay link
              </Button>
            </div>
          </div>
        ) : null}

        {pdfError ? (
          <ErrorBanner
            className="mt-3"
            action={
              <Button variant="secondary" size="sm" onClick={() => void handleDownloadPdf()}>
                Retry
              </Button>
            }
          >
            Couldn&apos;t download the PDF — {pdfError}
          </ErrorBanner>
        ) : null}
      </GlassCard>

      {isCancelled ? (
        <div
          role="status"
          className="mb-4 rounded-card border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-ink"
        >
          <p className="font-semibold text-danger">
            Cancelled{detail.cancelledAt ? ` on ${formatIST(detail.cancelledAt)}` : ""}
          </p>
          <p className="mt-1 leading-relaxed">Reason: {detail.cancelReason || "No reason recorded."}</p>
        </div>
      ) : null}

      <GlassCard as="section" padding="md" className="mb-4">
        <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">Customer</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className={detailLabel}>Name</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{detail.customer.name}</dd>
          </div>
          <div>
            <dt className={detailLabel}>Contact person</dt>
            <dd className="mt-1 text-sm text-ink">{detail.customer.contactPerson || "—"}</dd>
          </div>
          <div>
            <dt className={detailLabel}>Mobile</dt>
            <dd className="mt-1 font-mono text-xs text-ink">{detail.customer.mobile}</dd>
          </div>
          <div>
            <dt className={detailLabel}>Email</dt>
            <dd className="mt-1 text-sm break-words text-ink">{detail.customer.email || "—"}</dd>
          </div>
          <div>
            <dt className={detailLabel}>GSTIN</dt>
            <dd className="mt-1 font-mono text-xs text-ink">{detail.customer.gstin || "—"}</dd>
          </div>
          <div>
            <dt className={detailLabel}>State code</dt>
            <dd className="mt-1 font-mono text-xs text-ink">{detail.customer.stateCode || "—"}</dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className={detailLabel}>Billing address</dt>
            <dd className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-ink">
              {detail.customer.billingAddress || "—"}
            </dd>
          </div>
          <div>
            <dt className={detailLabel}>Dispatch rule</dt>
            <dd className="mt-1 font-mono text-xs text-ink">
              {detail.dispatchRule}
              {detail.dispatchRule === "ADVANCE" && detail.requiredAdvancePct
                ? ` (${detail.requiredAdvancePct}%)`
                : ""}
            </dd>
          </div>
          <div>
            <dt className={detailLabel}>Issued</dt>
            <dd className="mt-1 font-mono text-xs text-muted tabular-nums">
              {formatIST(detail.issuedAt)}
            </dd>
          </div>
          <div>
            <dt className={detailLabel}>Updated</dt>
            <dd className="mt-1 font-mono text-xs text-muted tabular-nums">
              {formatIST(detail.updatedAt)}
            </dd>
          </div>
        </dl>
      </GlassCard>

      <section className="mb-6">
        <h2 className="mb-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">Items</h2>
        <DataTable
          columns={itemColumns}
          rows={detail.items}
          rowKey={(item) => item.id}
          caption="PI items"
          minWidthClass={dispatchState !== "NONE" ? "min-w-[920px]" : "min-w-[760px]"}
          empty={<EmptyState title="No items on this PI" />}
        />
        <dl className="mt-3 ml-auto grid w-full max-w-xs grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Subtotal</dt>
          <dd className="text-right font-mono text-ink tabular-nums">{formatINR(detail.subtotal)}</dd>
          {!isZeroDecimal(detail.discountTotal) ? (
            <>
              <dt className="text-muted">Discount</dt>
              <dd className="text-right font-mono text-ink tabular-nums">
                {formatINR(detail.discountTotal)}
              </dd>
            </>
          ) : null}
          <dt className="text-muted">Tax</dt>
          <dd className="text-right font-mono text-ink tabular-nums">{formatINR(detail.taxTotal)}</dd>
          <dt className="font-semibold text-ink">Total</dt>
          <dd className="text-right font-mono text-base font-semibold text-ink tabular-nums">
            {formatINR(detail.total)}
          </dd>
        </dl>
      </section>

      <GlassCard as="section" padding="md" className="mb-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Payment status</h2>
          <Badge status={detail.paid.paidStatus}>{detail.paid.paidStatus}</Badge>
          <Badge tone={detail.paid.gateMet ? "success" : "neutral"}>
            {detail.paid.gateMet ? "Ready to dispatch" : "Waiting for payment"}
          </Badge>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className={detailLabel}>Approved paid</dt>
            <dd className="mt-1 font-mono text-sm font-medium text-ink tabular-nums">
              {formatINR(detail.paid.approvedTotal)}
            </dd>
          </div>
          <div>
            <dt className={detailLabel}>Claimed (awaiting approval)</dt>
            <dd className="mt-1 font-mono text-sm text-ink tabular-nums">
              {formatINR(detail.paid.claimedTotal)}
            </dd>
          </div>
          <div>
            <dt className={detailLabel}>Required for dispatch</dt>
            <dd className="mt-1 font-mono text-sm text-ink tabular-nums">
              {formatINR(detail.paid.requiredAmount)}
            </dd>
          </div>
          <div>
            <dt className={detailLabel}>Gate</dt>
            <dd className="mt-1">
              <Badge tone={detail.paid.gateMet ? "success" : "neutral"}>
                {detail.paid.gateMet ? "Ready" : "Waiting"}
              </Badge>
            </dd>
          </div>
        </dl>
        <p className="mt-3 rounded-control border border-border bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
          {detail.paid.gateReason}
        </p>
      </GlassCard>

      {dispatches.length > 0 ? (
        <GlassCard as="section" padding="md" className="mb-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Dispatches</h2>
            <Badge tone="neutral">{dispatches.length}</Badge>
          </div>
          <ol className="flex flex-col gap-3">
            {dispatches.map((entry, index) => (
              <li
                key={entry.id}
                className="rounded-control border border-border bg-surface p-3 sm:p-4"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h3 className="font-mono text-xs font-semibold text-ink">
                    Dispatch {index + 1}
                  </h3>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    {formatIST(entry.dispatchedAt)}
                  </span>
                </div>
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <dt className={detailLabel}>Dispatched at</dt>
                    <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                      {formatIST(entry.dispatchedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className={detailLabel}>Dispatch ref</dt>
                    <dd className="mt-1 font-mono text-xs break-words text-ink">
                      {entry.dispatchRef}
                    </dd>
                  </div>
                  <div>
                    <dt className={detailLabel}>Transport</dt>
                    <dd className="mt-1 text-sm text-ink">{entry.transport || "—"}</dd>
                  </div>
                  <div>
                    <dt className={detailLabel}>Marked by</dt>
                    <dd className="mt-1 text-sm text-ink">{entry.markedBy.name}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className={detailLabel}>Notes</dt>
                    <dd className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                      {entry.notes || "—"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3">
                  <DataTable
                    columns={dispatchItemColumns}
                    rows={entry.items ?? []}
                    rowKey={(line) => `${entry.id}-${line.proformaItemId}`}
                    caption={`Items in dispatch ${entry.dispatchRef}`}
                    minWidthClass="min-w-[320px]"
                    empty={<EmptyState title="No line items recorded" />}
                  />
                </div>
              </li>
            ))}
          </ol>
        </GlassCard>
      ) : detail.dispatch ? (
        <GlassCard as="section" padding="md" className="mb-4">
          <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">Dispatch</h2>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className={detailLabel}>Dispatched at</dt>
              <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                {formatIST(detail.dispatch.dispatchedAt)}
              </dd>
            </div>
            <div>
              <dt className={detailLabel}>Dispatch ref</dt>
              <dd className="mt-1 font-mono text-xs text-ink">{detail.dispatch.dispatchRef}</dd>
            </div>
            <div>
              <dt className={detailLabel}>Transport</dt>
              <dd className="mt-1 text-sm text-ink">{detail.dispatch.transport || "—"}</dd>
            </div>
            <div>
              <dt className={detailLabel}>Marked by</dt>
              <dd className="mt-1 text-sm text-ink">{detail.dispatch.markedBy.name}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className={detailLabel}>Notes</dt>
              <dd className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                {detail.dispatch.notes || "—"}
              </dd>
            </div>
          </dl>
        </GlassCard>
      ) : null}

      <GlassCard as="section" padding="md" className="mb-4">
        <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">Notes &amp; terms</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className={detailLabel}>Notes</h3>
            <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-ink">
              {detail.notes || "—"}
            </p>
          </div>
          <div>
            <h3 className={detailLabel}>Terms</h3>
            <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-ink">
              {detail.terms || "—"}
            </p>
          </div>
        </div>
      </GlassCard>

      <section className="mb-6">
        <h2 className="mb-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">Payments</h2>
        <DataTable
          columns={paymentColumns}
          rows={detail.payments}
          rowKey={(payment) => payment.id}
          caption="PI payments"
          minWidthClass="min-w-[1120px]"
          empty={
            <EmptyState
              title="No payment claims yet"
              message={
                canWrite
                  ? "Record a payment claim or share the pay link so the customer can report a payment."
                  : "Payment claims for this PI will appear here."
              }
            />
          }
        />
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">Shares</h2>
        <DataTable
          columns={shareColumns}
          rows={detail.shares}
          rowKey={(share) => share.id}
          caption="PI shares"
          minWidthClass="min-w-[720px]"
          empty={
            <EmptyState
              title="Not shared yet"
              message={
                canWrite
                  ? "Email and WhatsApp handoff records will appear here."
                  : "Share records for this PI will appear here."
              }
            />
          }
        />
      </section>

      <section className="mb-2">
        <h2 className="mb-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">Revisions</h2>
        {revisionsQuery.isLoading ? (
          <LoadingSkeleton label="Loading revisions…" />
        ) : revisionsQuery.isError ? (
          <QueryErrorState
            title="Couldn't load revisions"
            error={revisionsQuery.error}
            onRetry={() => void revisionsQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={revisionColumns}
            rows={revisions}
            rowKey={(revision) => `${revision.revisionNo}-${revision.createdAt}`}
            caption="PI revisions"
            minWidthClass="min-w-[760px]"
            empty={
              <EmptyState
                title="No revisions"
                message="Snapshots appear here when this PI is revised."
              />
            }
          />
        )}
      </section>

      {canWrite && activeDrawer === "whatsapp" ? (
        <WhatsAppShareDrawer
          detail={detail}
          onClose={() => setActiveDrawer(null)}
          downloadPdf={downloadPdfFor}
        />
      ) : null}
      {canWrite && activeDrawer === "email" ? (
        <EmailShareDrawer detail={detail} onClose={() => setActiveDrawer(null)} />
      ) : null}
      {canWrite && activeDrawer === "revise" ? (
        <ReviseDrawer detail={detail} onClose={() => setActiveDrawer(null)} />
      ) : null}
      {canWrite && activeDrawer === "claim" ? (
        <RecordClaimDrawer detail={detail} onClose={() => setActiveDrawer(null)} />
      ) : null}
      {canWrite && activeDrawer === "cancel" ? (
        <CancelPiDrawer detail={detail} onClose={() => setActiveDrawer(null)} />
      ) : null}
      {showDispatchAction && dispatchOpen ? (
        <DispatchDrawer
          proforma={detail}
          customer={{
            id: detail.customer.id,
            name: detail.customer.name,
            mobile: detail.customer.mobile,
          }}
          paid={detail.paid}
          onClose={() => setDispatchOpen(false)}
        />
      ) : null}
    </div>
  );
}

function WhatsAppShareDrawer({
  detail,
  onClose,
  downloadPdf,
}: {
  detail: ProformaDetail;
  onClose: () => void;
  downloadPdf: (detail: ProformaDetail) => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [recipient, setRecipient] = useState(detail.customer.mobile ?? "");
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordedShare, setRecordedShare] = useState<ProformaShare | null>(null);

  const caption = `PI ${detail.piNo ?? ""} — ${formatINR(detail.total)}.${
    detail.shareUrl ? ` Pay: ${detail.shareUrl}` : ""
  }`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(caption)}`;

  const handleDownload = async () => {
    if (downloadLoading) return;
    setDownloadError(null);
    setDownloadLoading(true);
    try {
      await downloadPdf(detail);
    } catch (err) {
      setDownloadError(apiErrorMessage(err));
    } finally {
      setDownloadLoading(false);
    }
  };

  const handleRecord = async () => {
    if (recording) return;
    setRecordError(null);
    const trimmed = recipient.trim();
    if (!trimmed) {
      setRecordError("Enter the recipient to record this share.");
      return;
    }
    setRecording(true);
    try {
      const share = await apiPost<ProformaShare>(`/proformas/${detail.id}/shares`, {
        channel: "WHATSAPP",
        recipient: trimmed,
      });
      setRecordedShare(share);
      void queryClient.invalidateQueries({ queryKey: ["proforma", detail.id] });
      toast.show("WhatsApp share recorded");
    } catch (err) {
      if (isAmbiguousApiError(err)) {
        void queryClient.invalidateQueries({ queryKey: ["proforma", detail.id] });
      }
      const parsed = parseFieldErrors(err, SHARE_FIELDS);
      setRecordError(
        parsed.formError ??
          parsed.fieldErrors.recipient ??
          Object.values(parsed.fieldErrors)[0] ??
          apiErrorMessage(err),
      );
    } finally {
      setRecording(false);
    }
  };

  return (
    <Drawer open onClose={onClose} title="Share on WhatsApp" width="md">
      <div className="flex flex-col gap-3">
        <div>
          <p className="mb-1 text-[11px] font-medium text-muted">Caption</p>
          <div className="rounded-control border border-border bg-surface-2/60 px-3 py-2 text-sm break-words whitespace-pre-wrap text-ink">
            {caption}
          </div>
        </div>

        <FormField
          label="Recipient phone or name"
          htmlFor="whatsapp-recipient"
          hint="Used when recording this share in the PI history."
        >
          <input
            id="whatsapp-recipient"
            type="text"
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
            className={inputClass}
            placeholder="Customer name or phone"
          />
        </FormField>

        {downloadError ? <ErrorBanner>{downloadError}</ErrorBanner> : null}
        {recordError ? <ErrorBanner>{recordError}</ErrorBanner> : null}
        {recordedShare ? (
          <div role="status" className="rounded-control border border-success/30 bg-success-soft px-3 py-2.5 text-sm text-ink">
            Share recorded for <span className="font-medium">{recordedShare.recipient}</span> by{" "}
            {recordedShare.sentBy.name} · {formatIST(recordedShare.sentAt)}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={<DownloadIcon className="h-4 w-4 shrink-0" />}
            loading={downloadLoading}
            onClick={() => void handleDownload()}
          >
            Download PDF
          </Button>
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md")}>
            <ArrowUpRightIcon className="h-4 w-4 shrink-0" />
            Open WhatsApp
          </a>
          <Button
            loading={recording}
            onClick={() => void handleRecord()}
            disabled={!recipient.trim() || recording}
            disabledReason={!recipient.trim() ? "Enter the recipient to record this share" : undefined}
            aria-describedby={!recipient.trim() ? "whatsapp-recipient-hint" : undefined}
          >
            Record share
          </Button>
        </div>
        {!recipient.trim() ? (
          <p id="whatsapp-recipient-hint" className="text-xs text-muted">
            Enter the recipient to record this share.
          </p>
        ) : null}
        <p className="text-xs leading-relaxed text-muted">
          Open WhatsApp and attach the downloaded PDF, or record the handoff after sending. The portal only
          records the share — it does not send WhatsApp messages.
        </p>
      </div>
    </Drawer>
  );
}

function EmailShareDrawer({ detail, onClose }: { detail: ProformaDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [recipient, setRecipient] = useState(detail.customer.email ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ emailSent: boolean; recipient: string } | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    setError(null);
    setFieldErrors({});
    const trimmed = recipient.trim();
    if (!trimmed) {
      setFieldErrors({ recipient: "Recipient email is required." });
      return;
    }
    setSending(true);
    try {
      const share = await apiPost<ProformaShare>(`/proformas/${detail.id}/shares`, {
        channel: "EMAIL",
        recipient: trimmed,
      });
      setResult({ emailSent: share.meta?.emailSent === true, recipient: share.recipient });
      void queryClient.invalidateQueries({ queryKey: ["proforma", detail.id] });
    } catch (err) {
      if (isAmbiguousApiError(err)) {
        void queryClient.invalidateQueries({ queryKey: ["proforma", detail.id] });
      }
      const parsed = parseFieldErrors(err, SHARE_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      const fieldMessages = Object.values(parsed.fieldErrors);
      let message: string | null = parsed.formError;
      if (!message && fieldMessages.length > 0) {
        message = fieldMessages.join("; ");
      }
      if (!message) message = apiErrorMessage(err);
      setError(message);
    } finally {
      setSending(false);
    }
  };

  return (
    <FormDrawer
      title="Send email"
      onClose={onClose}
      formId="email-share-form"
      onSubmit={handleSubmit}
      saving={sending}
      formError={error}
      submitLabel="Send email"
      cancelLabel="Close"
      width="md"
    >
      {result ? (
        <div
          role="status"
          className={`rounded-control border px-3 py-2.5 text-sm leading-relaxed text-ink ${
            result.emailSent ? "border-success/30 bg-success-soft" : "border-warning/30 bg-warning-soft"
          }`}
        >
          {result.emailSent
            ? `Email sent to ${result.recipient}`
            : "Share recorded, but the email was not sent (email service not configured or failed)"}
        </div>
      ) : null}
      <FormField
        label="Recipient email"
        htmlFor="email-share-recipient"
        required
        error={fieldErrors.recipient}
        hint="The email includes the pay link and UPI QR image. The PDF is not attached."
      >
        <input
          id="email-share-recipient"
          type="email"
          value={recipient}
          onChange={(event) => setRecipient(event.target.value)}
          className={inputClass}
          placeholder="customer@example.com"
        />
      </FormField>
    </FormDrawer>
  );
}

function ReviseDrawer({ detail, onClose }: { detail: ProformaDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [dispatchRule, setDispatchRule] = useState<DispatchRule>(detail.dispatchRule);
  const [requiredAdvancePct, setRequiredAdvancePct] = useState(detail.requiredAdvancePct ?? "");
  const [notes, setNotes] = useState(detail.notes ?? "");
  const [terms, setTerms] = useState(detail.terms ?? "");
  const [items, setItems] = useState<ProformaItemDraft[]>(() => detail.items.map(draftFromDetailItem));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFieldErrors({});
    setFormError(null);

    const localErrors: Record<string, string> = {};
    if (dispatchRule === "ADVANCE") {
      if (requiredAdvancePct.trim() === "") {
        localErrors.requiredAdvancePct = "Advance % is required when rule is ADVANCE.";
      } else {
        const pct = parseMoneyPaise(requiredAdvancePct);
        if (pct === null || pct <= 0n || pct > 10000n) {
          localErrors.requiredAdvancePct = "Enter an advance % greater than 0 and at most 100.";
        }
      }
    }
    const itemsError = validateItemDrafts(items);
    if (itemsError) localErrors.items = itemsError;
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError("Please fix the highlighted fields.");
      return;
    }

    const payload: ProformaReviseInput = {
      reason: nullIfBlank(reason),
      dispatchRule,
      requiredAdvancePct: dispatchRule === "ADVANCE" ? decimalOrNull(requiredAdvancePct) : null,
      notes: nullIfBlank(notes),
      terms: nullIfBlank(terms),
      items: items.map(draftToPayload),
    };

    setSaving(true);
    try {
      const updated = await apiPost<ProformaDetail>(`/proformas/${detail.id}/revise`, payload);
      queryClient.setQueryData(["proforma", detail.id], updated);
      invalidateAfterProformaChange(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: ["proforma-revisions", detail.id] });
      toast.show(`PI revised — revision ${updated.revisionNo}`);
      onClose();
    } catch (err) {
      if (isAmbiguousApiError(err)) {
        invalidateAfterProformaChange(queryClient, detail);
        void queryClient.invalidateQueries({ queryKey: ["proforma-revisions", detail.id] });
      }
      const parsed = parseFieldErrors(err, PROFORMA_FORM_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title="Revise PI"
      onClose={onClose}
      formId="revise-pi-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Save revision"
      width="xl"
    >
      <p className="text-xs leading-relaxed text-muted">
        This saves revision {detail.revisionNo + 1} and keeps the current version as a snapshot. The PI number
        stays the same.
      </p>
      <FormField label="Reason for revision" htmlFor="revise-reason" error={fieldErrors.reason}>
        <input
          id="revise-reason"
          type="text"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className={inputClass}
          placeholder="e.g. Customer changed quantity"
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Dispatch rule" htmlFor="revise-rule" error={fieldErrors.dispatchRule}>
          <select
            id="revise-rule"
            value={dispatchRule}
            onChange={(event) => setDispatchRule(event.target.value as DispatchRule)}
            className={selectClass}
          >
            {RULE_OPTIONS.map((rule) => (
              <option key={rule} value={rule}>
                {rule}
              </option>
            ))}
          </select>
        </FormField>
        {dispatchRule === "ADVANCE" ? (
          <FormField
            label="Advance %"
            htmlFor="revise-advance"
            required
            error={fieldErrors.requiredAdvancePct}
            hint="Required when the rule is ADVANCE (0 < pct ≤ 100)."
          >
            <input
              id="revise-advance"
              type="text"
              inputMode="decimal"
              value={requiredAdvancePct}
              onChange={(event) => setRequiredAdvancePct(event.target.value)}
              className={inputClass}
            />
          </FormField>
        ) : null}
      </div>
      <ProformaItemsEditor items={items} onChange={setItems} error={fieldErrors.items} disabled={saving} />
      <FormField label="Notes" htmlFor="revise-notes" error={fieldErrors.notes}>
        <textarea
          id="revise-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className={textareaClass}
        />
      </FormField>
      <FormField label="Terms" htmlFor="revise-terms" error={fieldErrors.terms}>
        <textarea
          id="revise-terms"
          value={terms}
          onChange={(event) => setTerms(event.target.value)}
          className={textareaClass}
        />
      </FormField>
    </FormDrawer>
  );
}

function RecordClaimDrawer({ detail, onClose }: { detail: ProformaDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [idempotencyKey] = useState(newIdempotencyKey);
  const due = subtractMoney(detail.total, detail.paid.approvedTotal);
  const initialAmount = due !== null && (parseMoneyPaise(due) ?? 0n) > 0n ? due : "";
  const [amount, setAmount] = useState(initialAmount);
  const [mode, setMode] = useState<PaymentMode>("UPI");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(todayIstDate);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFieldErrors({});
    setFormError(null);

    const localErrors: Record<string, string> = {};
    const parsedAmount = parseMoneyPaise(amount);
    if (amount.trim() === "" || parsedAmount === null || parsedAmount <= 0n) {
      localErrors.amount = "Enter an amount greater than 0.";
    }
    if (paidOn.trim() === "") localErrors.paidOn = "Choose the paid-on date.";
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError("Please fix the highlighted fields.");
      return;
    }

    const payload: PaymentCreateInput = {
      proformaId: detail.id,
      amount: amount.trim(),
      mode,
      reference: nullIfBlank(reference),
      paidOn: paidOn.trim(),
    };

    setSaving(true);
    try {
      await apiPost("/payments", payload, { headers: { "Idempotency-Key": idempotencyKey } });
      void queryClient.invalidateQueries({ queryKey: ["proforma", detail.id] });
      void queryClient.invalidateQueries({ queryKey: ["payments"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["proformas"] });
      toast.show("Payment claim recorded");
      onClose();
    } catch (err) {
      if (isAmbiguousApiError(err)) {
        void queryClient.invalidateQueries({ queryKey: ["proforma", detail.id] });
        void queryClient.invalidateQueries({ queryKey: ["payments"] });
        void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        void queryClient.invalidateQueries({ queryKey: ["proformas"] });
      }
      const parsed = parseFieldErrors(err, PAYMENT_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      setFormError(
        parsed.formError ??
          parsed.fieldErrors.proformaId ??
          (Object.keys(parsed.fieldErrors).length === 0 ? apiErrorMessage(err) : null),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title="Record payment claim"
      onClose={onClose}
      formId="record-claim-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel="Record claim"
      width="md"
    >
      <FormField
        label="Amount (₹)"
        htmlFor="claim-amount"
        required
        error={fieldErrors.amount}
        hint={`Total ${formatINR(detail.total)} · approved ${formatINR(detail.paid.approvedTotal)}`}
      >
        <input
          id="claim-amount"
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className={`${inputClass} text-right font-mono tabular-nums`}
          placeholder="0.00"
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Mode" htmlFor="claim-mode" required error={fieldErrors.mode}>
          <select
            id="claim-mode"
            value={mode}
            onChange={(event) => setMode(event.target.value as PaymentMode)}
            className={selectClass}
          >
            {PAYMENT_MODES.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Paid on" htmlFor="claim-paid-on" required error={fieldErrors.paidOn}>
          <input
            id="claim-paid-on"
            type="date"
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      <FormField label="Reference" htmlFor="claim-reference" error={fieldErrors.reference}>
        <input
          id="claim-reference"
          type="text"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          className={inputClass}
          placeholder="UTR / cheque / transaction reference"
        />
      </FormField>
      <p className="text-xs leading-relaxed text-muted">
        The claim is recorded as CLAIMED and counts toward the dispatch gate only after an approver confirms
        it.
      </p>
    </FormDrawer>
  );
}

function CancelPiDrawer({ detail, onClose }: { detail: ProformaDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCancel = async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await apiPost<ProformaDetail>(`/proformas/${detail.id}/cancel`, {
        reason: nullIfBlank(reason),
      });
      queryClient.setQueryData(["proforma", detail.id], updated);
      invalidateAfterProformaChange(queryClient, updated, { dispatch: true });
      toast.show("PI cancelled");
      onClose();
    } catch (err) {
      if (isAmbiguousApiError(err)) {
        invalidateAfterProformaChange(queryClient, detail, { dispatch: true });
      }
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Cancel PI"
      width="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Keep PI
          </Button>
          <Button variant="danger" loading={saving} onClick={() => void handleCancel()}>
            Cancel PI
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
        <p className="text-sm leading-relaxed text-ink">
          Cancel <span className="font-mono font-medium">{detail.piNo ?? "this PI"}</span> for{" "}
          <span className="font-medium">{detail.customer.name}</span>? The PI number stays used and the
          customer pay link will show the invoice as cancelled. This cannot be undone.
        </p>
        <FormField label="Reason (optional)" htmlFor="cancel-reason">
          <input
            id="cancel-reason"
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={inputClass}
            placeholder="e.g. Customer cancelled the order"
          />
        </FormField>
      </div>
    </Drawer>
  );
}
