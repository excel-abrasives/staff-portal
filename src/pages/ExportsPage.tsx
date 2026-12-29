import { useState } from "react";
import { apiDownload, apiErrorMessage } from "../lib/api";
import { Button } from "../components/Button";
import { ErrorBanner } from "../components/ErrorBanner";
import { fieldLabelClass, inputClass } from "../components/FormField";
import { GlassCard } from "../components/GlassCard";
import { DownloadIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";

type ExportResource = "customers" | "proformas" | "payments" | "dispatch" | "visits";

const RESOURCES: { resource: ExportResource; title: string; description: string }[] = [
  {
    resource: "customers",
    title: "Customers",
    description: "Customer master with contact details, dispatch rule and credit terms.",
  },
  {
    resource: "proformas",
    title: "Proformas",
    description: "Proforma invoices with totals, paid status and current status.",
  },
  {
    resource: "payments",
    title: "Payments",
    description: "Payment claims, approvals and rejections with references and dates.",
  },
  {
    resource: "dispatch",
    title: "Dispatch",
    description: "Dispatch entries with dispatched-at time, reference and transport.",
  },
  {
    resource: "visits",
    title: "Visits",
    description: "Field visits with place, coordinates, timestamps and photo counts.",
  },
];

function exportQuerySuffix(from: string, to: string): string {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function ExportsPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async (resource: ExportResource) => {
    if (pending[resource]) return;
    setError(null);
    setPending((previous) => ({ ...previous, [resource]: true }));
    try {
      await apiDownload(
        `/exports/${resource}.csv${exportQuerySuffix(from, to)}`,
        `${resource}.csv`,
      );
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setPending((previous) => ({ ...previous, [resource]: false }));
    }
  };

  return (
    <div>
      <PageHeader
        title="Exports"
        subtitle="Download CSV exports of sales records, optionally limited to a date range."
      />

      <GlassCard as="section" padding="sm" className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-44">
            <label htmlFor="exports-from" className={fieldLabelClass}>
              From
            </label>
            <input
              id="exports-from"
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setError(null);
              }}
              className={inputClass}
            />
          </div>
          <div className="w-full sm:w-44">
            <label htmlFor="exports-to" className={fieldLabelClass}>
              To
            </label>
            <input
              id="exports-to"
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setError(null);
              }}
              className={inputClass}
            />
          </div>
          {from || to ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFrom("");
                setTo("");
                setError(null);
              }}
            >
              Clear dates
            </Button>
          ) : null}
          <p className="text-xs leading-relaxed text-muted sm:ml-auto">
            Each export is recorded in the activity log.
          </p>
        </div>
      </GlassCard>

      {error ? <ErrorBanner className="mb-4">{error}</ErrorBanner> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {RESOURCES.map((entry) => {
          const busy = Boolean(pending[entry.resource]);
          return (
            <GlassCard key={entry.resource} as="section" padding="md" className="flex flex-col gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    {entry.title}
                  </h2>
                  <code className="rounded-xs border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                    {entry.resource}.csv
                  </code>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{entry.description}</p>
              </div>
              <Button
                variant="secondary"
                icon={<DownloadIcon className="h-4 w-4 shrink-0" />}
                loading={busy}
                onClick={() => void handleDownload(entry.resource)}
                className="self-start"
              >
                {busy ? "Downloading…" : "Download CSV"}
              </Button>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
}
