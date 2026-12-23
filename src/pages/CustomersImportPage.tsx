import { useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiDownloadFile,
  apiErrorMessage,
  apiRequest,
  ApiError,
  isApiErrorStatus,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { fetchAssignableExecutives } from "../lib/customers";
import { firstAllowedPath } from "../lib/permissions";
import type {
  CustomerImportCommitResult,
  CustomerImportPreview,
  CustomerImportRow,
  CustomerImportRowStatus,
} from "../lib/types";
import { Badge, type Tone } from "../components/Badge";
import { Button } from "../components/Button";
import { buttonClass } from "../components/buttonStyles";
import { DataTable, type Column } from "../components/DataTable";
import { ErrorBanner } from "../components/ErrorBanner";
import { FormField, inputClass, selectClass } from "../components/FormField";
import { GlassCard, SectionCard } from "../components/GlassCard";
import { DownloadIcon, UploadIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ForbiddenState } from "../components/States";
import { useToast } from "../components/Toast";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const TEMPLATE_FILENAME = "customers-import-template.xlsx";
const TEMPLATE_ACCEPT = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const STATUS_TONE: Record<CustomerImportRowStatus, Tone> = {
  CREATE: "success",
  UPDATE: "info",
  ERROR: "danger",
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function detailsText(value: unknown): string | null {
  if (typeof value === "string" && value.trim() !== "") return value;
  if (Array.isArray(value) && value.length > 0) {
    const parts = value.map((entry) => (typeof entry === "string" ? entry : String(entry)));
    return parts.join(", ");
  }
  return null;
}

function describeImportError(err: unknown): string {
  if (isApiErrorStatus(err, 403)) {
    return "Your account does not have permission to import customers. Ask an administrator if you need it.";
  }
  if (isApiErrorStatus(err, 413)) {
    return "The file is too large. Maximum size is 2 MB.";
  }
  if (err instanceof ApiError) {
    const columns = detailsText(err.details?.columns);
    if (columns) {
      return `Missing required columns: ${columns}. Add them to the header row and re-check the file.`;
    }
    const file = detailsText(err.details?.file);
    if (file) return file;
    const owner = detailsText(err.details?.ownerId);
    if (owner) return owner;
    return err.message;
  }
  return apiErrorMessage(err);
}

interface SummaryCard {
  label: string;
  value: number;
  danger?: boolean;
}

function SummaryCards({ cards }: { cards: SummaryCard[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map((card) => (
        <GlassCard key={card.label} as="div" tone="subtle" padding="sm">
          <p className="text-xs leading-snug font-medium text-muted">{card.label}</p>
          <p
            className={`mt-1 font-mono text-base leading-tight font-medium tabular-nums ${
              card.danger && card.value > 0 ? "text-danger" : "text-ink"
            }`}
          >
            {card.value}
          </p>
        </GlassCard>
      ))}
    </div>
  );
}

export function CustomersImportPage() {
  const { hasPermission, permissions } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const canAssign = hasPermission("customers.assign");

  const [file, setFile] = useState<File | null>(null);
  const [ownerId, setOwnerId] = useState("");
  const [preview, setPreview] = useState<CustomerImportPreview | null>(null);
  const [result, setResult] = useState<CustomerImportCommitResult | null>(null);
  const [templateBusy, setTemplateBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const executivesQuery = useQuery({
    queryKey: ["assignable-executives"],
    queryFn: ({ signal }) => fetchAssignableExecutives(signal),
    enabled: canAssign && !forbidden,
    staleTime: 60_000,
    retry: false,
  });
  const executives = executivesQuery.data ?? [];
  const execForbidden =
    executivesQuery.isError && isApiErrorStatus(executivesQuery.error, 403);
  const showOwnerSelect = canAssign && !execForbidden;

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setPreviewError(null);
    setCommitError(null);
    setOwnerId("");
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null;
    event.target.value = "";
    setFile(next);
    setPreview(null);
    setResult(null);
    setPreviewError(null);
    setCommitError(null);
  };

  const handleTemplate = async () => {
    if (templateBusy) return;
    setTemplateError(null);
    setTemplateBusy(true);
    try {
      await apiDownloadFile(
        "/admin/import/customers/template",
        TEMPLATE_FILENAME,
        TEMPLATE_ACCEPT,
      );
    } catch (err) {
      setTemplateError(describeImportError(err));
    } finally {
      setTemplateBusy(false);
    }
  };

  const handleCheck = async () => {
    if (!file || previewing || committing) return;
    setPreviewError(null);
    setPreview(null);
    setResult(null);
    setCommitError(null);
    if (!/\.(xlsx|csv)$/i.test(file.name)) {
      setPreviewError("Choose an .xlsx or .csv file.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setPreviewError("This file is larger than 2 MB. Split it into smaller files and try again.");
      return;
    }
    setPreviewing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "preview");
      const data = await apiRequest<CustomerImportPreview>("/admin/import/customers", {
        method: "POST",
        formData,
      });
      setPreview(data);
    } catch (err) {
      if (isApiErrorStatus(err, 403)) setForbidden(true);
      else setPreviewError(describeImportError(err));
    } finally {
      setPreviewing(false);
    }
  };

  const handleCommit = async () => {
    if (!file || !preview || committing) return;
    const importable = preview.createCount + preview.updateCount;
    if (importable === 0) return;
    setCommitError(null);
    setCommitting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "commit");
      if (showOwnerSelect && ownerId) formData.append("ownerId", ownerId);
      const data = await apiRequest<CustomerImportCommitResult>("/admin/import/customers", {
        method: "POST",
        formData,
      });
      setResult(data);
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer"] });
      toast.show(
        `Import complete — ${data.created} created, ${data.updated} updated, ${data.failed} failed`,
      );
    } catch (err) {
      if (isApiErrorStatus(err, 403)) setForbidden(true);
      else setCommitError(describeImportError(err));
    } finally {
      setCommitting(false);
    }
  };

  const importableCount = preview ? preview.createCount + preview.updateCount : 0;
  const noValidRowsReason = "No valid rows to import — fix the errors and re-check the file.";

  const rowColumns: Column<CustomerImportRow>[] = [
    {
      key: "row",
      header: "Row",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (row) => row.row,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <Badge tone={STATUS_TONE[row.status]}>{row.status}</Badge>,
    },
    {
      key: "errors",
      header: "Errors",
      cell: (row) => {
        const entries = Object.entries(row.errors ?? {});
        if (entries.length === 0) return <span className="text-xs text-muted">—</span>;
        return (
          <ul className="flex min-w-[180px] max-w-xs flex-col gap-0.5 text-xs text-danger">
            {entries.map(([field, message]) => (
              <li key={field}>
                <span className="font-mono">{field}</span>: {message}
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      key: "name",
      header: "Name",
      cell: (row) => <span className="font-medium text-ink">{row.name || "—"}</span>,
    },
    {
      key: "mobile",
      header: "Mobile",
      className: "whitespace-nowrap",
      cell: (row) => <span className="font-mono text-xs text-ink">{row.mobile || "—"}</span>,
    },
    {
      key: "email",
      header: "Email",
      cell: (row) => <span className="text-sm break-all text-ink">{row.email || "—"}</span>,
    },
    {
      key: "gstin",
      header: "GSTIN",
      className: "whitespace-nowrap",
      cell: (row) => <span className="font-mono text-xs text-ink">{row.gstin || "—"}</span>,
    },
    {
      key: "pan",
      header: "PAN",
      className: "whitespace-nowrap",
      cell: (row) => <span className="font-mono text-xs text-ink">{row.pan || "—"}</span>,
    },
    {
      key: "billingAddress",
      header: "Address",
      cell: (row) => (
        <span className="block min-w-[180px] max-w-xs text-sm whitespace-pre-wrap text-ink">
          {row.billingAddress || "—"}
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Import customers"
        subtitle="Upload a customer spreadsheet, preview every row, then import the valid rows. Rows are matched to existing customers by mobile."
        backTo={{ to: "/customers", label: "Customers" }}
      />

      {forbidden ? (
        <ForbiddenState permission="data.import" homePath={firstAllowedPath(permissions)} />
      ) : (
        <div className="flex flex-col gap-4">
          <SectionCard
            title="Spreadsheet file"
            description="Columns: Name, Address, GSTIN, PAN, Email, Contact (mobile). Name, Address and Contact are required on every row."
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="secondary"
                  loading={templateBusy}
                  icon={<DownloadIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => void handleTemplate()}
                >
                  {templateBusy ? "Preparing template…" : "Download template"}
                </Button>
                <p className="text-xs leading-relaxed text-muted">
                  Empty .xlsx template with the six headers (no sample rows).
                </p>
              </div>
              {templateError ? <ErrorBanner>{templateError}</ErrorBanner> : null}

              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <FormField
                  label="Spreadsheet file"
                  htmlFor="import-file"
                  hint=".xlsx or .csv · max 2000 rows / 2 MB. Existing customers are matched by mobile; non-empty cells update them without clearing empty ones."
                >
                  <input
                    id="import-file"
                    type="file"
                    accept=".xlsx,.csv"
                    onChange={handleFileChange}
                    disabled={previewing || committing}
                    className={inputClass}
                  />
                </FormField>
                <Button
                  variant="secondary"
                  loading={previewing}
                  disabled={!file || committing}
                  disabledReason={!file ? "Choose an .xlsx or .csv file first." : undefined}
                  icon={<UploadIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => void handleCheck()}
                >
                  {previewing ? "Checking…" : "Check file"}
                </Button>
              </div>
              {file ? (
                <p className="font-mono text-xs break-all text-muted">
                  Selected: {file.name} ({formatFileSize(file.size)})
                </p>
              ) : (
                <p className="text-xs leading-relaxed text-muted">
                  Choose an .xlsx or .csv file, then check it to preview every row before importing.
                </p>
              )}
              {previewError ? <ErrorBanner>{previewError}</ErrorBanner> : null}
            </div>
          </SectionCard>

          {result ? (
            <SectionCard
              title="Import result"
              description="Valid rows were imported; error rows were skipped."
            >
              <div className="flex flex-col gap-4">
                <SummaryCards
                  cards={[
                    { label: "Total rows", value: result.totalRows },
                    { label: "Created", value: result.created },
                    { label: "Updated", value: result.updated },
                    { label: "Failed", value: result.failed, danger: true },
                  ]}
                />
                {result.errors.length > 0 ? (
                  <div>
                    <h3 className="mb-2 text-sm font-medium text-ink">Skipped rows</h3>
                    <ul className="flex flex-col gap-1.5 rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-ink">
                      {result.errors.map((entry) => (
                        <li key={entry.row}>
                          <span className="font-mono text-xs font-medium">Row {entry.row}</span>:{" "}
                          {entry.messages.join("; ")}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" onClick={reset}>
                    Choose another file
                  </Button>
                  <Link to="/customers" className={buttonClass("primary", "md")}>
                    View customers
                  </Link>
                </div>
              </div>
            </SectionCard>
          ) : preview ? (
            <SectionCard
              title="Preview"
              description="Nothing has been imported yet. Review the counts and row errors, then import the valid rows."
            >
              <div className="flex flex-col gap-4">
                <SummaryCards
                  cards={[
                    { label: "Total rows", value: preview.totalRows },
                    { label: "New", value: preview.createCount },
                    { label: "Updates", value: preview.updateCount },
                    { label: "Errors", value: preview.errorCount, danger: true },
                  ]}
                />

                <DataTable
                  columns={rowColumns}
                  rows={preview.rows}
                  rowKey={(row) => String(row.row)}
                  caption="Customer import preview rows"
                  minWidthClass="min-w-[1120px]"
                  empty={
                    <EmptyState
                      title="No data rows"
                      message="The file has no non-blank data rows. Add customer rows below the header and re-check the file."
                    />
                  }
                />

                <div className="flex flex-col gap-3 border-t border-border pt-4">
                  {showOwnerSelect ? (
                    <div className="max-w-md">
                      <FormField
                        label="Assign new customers to"
                        htmlFor="import-owner"
                        hint="Applies to newly created customers only — existing customers keep their current owner."
                      >
                        <select
                          id="import-owner"
                          value={ownerId}
                          onChange={(event) => setOwnerId(event.target.value)}
                          disabled={committing || executivesQuery.isLoading}
                          className={selectClass}
                        >
                          <option value="">
                            {executivesQuery.isLoading ? "Loading sales executives…" : "Unassigned"}
                          </option>
                          {executives.map((executive) => (
                            <option key={executive.id} value={executive.id}>
                              {executive.name}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      {executivesQuery.isError ? (
                        <p className="mt-1 text-xs text-danger">
                          Couldn&apos;t load sales executives.{" "}
                          <button
                            type="button"
                            onClick={() => void executivesQuery.refetch()}
                            className="cursor-pointer underline"
                          >
                            Retry
                          </button>
                        </p>
                      ) : null}
                    </div>
                  ) : execForbidden ? (
                    <p className="text-xs text-muted">New customers will be imported unassigned.</p>
                  ) : null}

                  {commitError ? <ErrorBanner>{commitError}</ErrorBanner> : null}

                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      loading={committing}
                      disabled={importableCount === 0}
                      disabledReason={importableCount === 0 ? noValidRowsReason : undefined}
                      aria-describedby={importableCount === 0 ? "import-disabled-reason" : undefined}
                      onClick={() => void handleCommit()}
                    >
                      {committing
                        ? "Importing…"
                        : `Import ${importableCount} customer${importableCount === 1 ? "" : "s"}`}
                    </Button>
                    <Button variant="secondary" disabled={committing} onClick={reset}>
                      Choose another file
                    </Button>
                  </div>
                  {importableCount === 0 ? (
                    <p id="import-disabled-reason" className="text-xs text-muted">
                      {noValidRowsReason}
                    </p>
                  ) : null}
                </div>
              </div>
            </SectionCard>
          ) : null}
        </div>
      )}
    </div>
  );
}
