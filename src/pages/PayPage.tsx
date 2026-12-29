import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ApiError,
  apiErrorMessage,
  apiFieldErrors,
  apiGet,
  apiPost,
  isApiErrorStatus,
} from "../lib/api";
import { formatINR } from "../lib/money";
import { downloadProformaPdf, proformaPdfFilename } from "../lib/pdf";
import type { PayPageData, PayPiData, PublicSiteInfo } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { buttonClass } from "../components/buttonStyles";
import { ErrorBanner } from "../components/ErrorBanner";
import { FormField, inputClass } from "../components/FormField";
import { DownloadIcon } from "../components/Icons";
import { ErrorState, LoadingSkeleton } from "../components/States";
import { TurnstileWidget } from "../components/TurnstileWidget";

function extractUpiQuery(uri: string): string {
  const index = uri.indexOf("?");
  return index >= 0 ? uri.slice(index + 1) : "";
}

export function PayPage() {
  const params = useParams<{ token: string }>();
  const token = params.token ?? "";

  const query = useQuery({
    queryKey: ["public-pay", token],
    queryFn: ({ signal }) =>
      apiGet<PayPageData>(`/public/pay/${encodeURIComponent(token)}`, signal, {
        skipAuthRedirect: true,
      }),
    enabled: Boolean(token),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const data = query.data;
  const companyName = data?.companyName ?? "";
  const piNo = data?.piNo ?? "";

  useEffect(() => {
    const previousTitle = document.title;
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    if (companyName) document.title = `Payment — ${companyName}`;
    else if (piNo) document.title = `Payment — PI ${piNo}`;
    else document.title = "Payment — Excel Abrasives";
  }, [companyName, piNo]);

  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [reference, setReference] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);

  const handleTurnstileToken = useCallback((value: string | undefined) => {
    setTurnstileToken(value);
  }, []);

  const handleDownloadPdf = async () => {
    if (!token || pdfLoading) return;
    setPdfError(null);
    setPdfLoading(true);
    try {
      const [pi, site] = await Promise.all([
        apiGet<PayPiData>(`/public/pay/${encodeURIComponent(token)}/pi`, undefined, {
          skipAuthRedirect: true,
        }),
        // The pay-PI response has no company website; the public site endpoint supplies it
        // for the PDF footer. A failure here still produces the invoice without the URL.
        apiGet<PublicSiteInfo>("/public/site", undefined, { skipAuthRedirect: true }).catch(
          () => null,
        ),
      ]);
      const pdfData = site?.company.url
        ? { ...pi, company: { ...pi.company, website: site.company.url } }
        : pi;
      await downloadProformaPdf(pdfData, proformaPdfFilename(pi.piNo));
    } catch (err) {
      setPdfError(apiErrorMessage(err));
    } finally {
      setPdfLoading(false);
    }
  };

  const handleClaim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setClaimError(null);
    setSubmitting(true);
    try {
      const body: { name?: string; reference?: string; turnstileToken?: string } = {};
      if (name.trim()) body.name = name.trim();
      if (reference.trim()) body.reference = reference.trim();
      if (turnstileToken) body.turnstileToken = turnstileToken;

      const result = await apiPost<{ message: string }>(
        `/public/pay/${encodeURIComponent(token)}/claims`,
        body,
        { skipAuthRedirect: true },
      );
      setClaimMessage(result.message || "Payment reported — awaiting confirmation from Excel Abrasives");
      setTurnstileToken(undefined);
      await query.refetch();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400 && err.details) {
          const fieldMessages = apiFieldErrors(err);
          const knownLabels: Record<string, string> = {
            name: "Name",
            reference: "Reference",
          };
          const parts: string[] = [];
          if (fieldMessages._root) parts.push(fieldMessages._root);
          if (fieldMessages.turnstileToken) parts.push("Verification failed — please retry");
          for (const [key, message] of Object.entries(fieldMessages)) {
            if (key === "_root" || key === "turnstileToken") continue;
            parts.push(knownLabels[key] ? `${knownLabels[key]}: ${message}` : `${key}: ${message}`);
          }
          setClaimError(parts.length > 0 ? parts.join("; ") : err.message);
        } else {
          setClaimError(err.message);
        }
        if (err.status === 0 || err.status === 409 || err.status >= 500) void query.refetch();
      } else {
        setClaimError(apiErrorMessage(err));
        void query.refetch();
      }
      setTurnstileToken(undefined);
      setTurnstileReset((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (query.isLoading) {
    return (
      <div className="portal-canvas min-h-screen text-ink">
        <main className="mx-auto w-full max-w-[480px] px-4 py-8 sm:py-10">
          <LoadingSkeleton label="Loading payment details…" />
        </main>
      </div>
    );
  }

  if (query.isError && isApiErrorStatus(query.error, 404)) {
    return (
      <div className="portal-canvas min-h-screen text-ink">
        <main className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col justify-center px-4 py-10">
          <div className="rounded-card border border-border bg-surface p-6 text-center">
            <h1 className="text-lg font-semibold tracking-[-0.01em] text-ink">
              This payment link is invalid or has expired
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Check the link in your message or contact Excel Abrasives for a new payment link.
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (query.isError || !data) {
    return (
      <div className="portal-canvas min-h-screen text-ink">
        <main className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col justify-center px-4 py-10">
          <ErrorState
            title="Couldn't load this payment link"
            message={apiErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </main>
      </div>
    );
  }

  const isCancelled = data.status === "CANCELLED";
  const isPaidFull = data.paidStatus === "FULLY_PAID" || data.amountDue === "0.00";
  const upiUri = data.upiUri && data.upiUri.startsWith("upi://pay?") ? data.upiUri : null;
  const qrDataUrl =
    data.qrDataUrl && data.qrDataUrl.startsWith("data:image/png;base64,") ? data.qrDataUrl : null;
  const queryString = upiUri ? extractUpiQuery(upiUri) : "";
  const appLinks = upiUri
    ? [
        { label: "GPay", href: `gpay://upi/pay?${queryString}` },
        { label: "PhonePe", href: `phonepe://pay?${queryString}` },
        { label: "Paytm", href: `paytmmp://pay?${queryString}` },
      ]
    : [];
  const showClaimSection = !isCancelled && !isPaidFull && (data.canClaim || data.claimPending || claimMessage !== null);

  return (
    <div className="portal-canvas min-h-screen text-ink">
      <main className="mx-auto w-full max-w-[480px] px-4 py-8 sm:py-10">
        <header className="mb-4">
          <p className="font-mono text-[10px] font-medium tracking-[0.14em] text-muted uppercase">
            Payment request
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-[-0.02em] text-ink">
            {data.companyName || "Excel Abrasives"}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-medium text-ink">{data.piNo}</span>
            <Badge status={data.status}>{data.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">{data.customerName}</p>
        </header>

        {isCancelled ? (
          <section
            role="status"
            className="rounded-card border border-danger/30 bg-danger-soft p-5 text-sm leading-relaxed text-ink"
          >
            <h2 className="text-[15px] font-semibold text-danger">Invoice cancelled</h2>
            <p className="mt-1">
              This proforma invoice has been cancelled and cannot be paid online. Contact Excel Abrasives
              if you have any questions.
            </p>
          </section>
        ) : (
          <>
            <section
              aria-labelledby="pay-summary-heading"
              className="rounded-card border border-border bg-surface p-5"
            >
              <h2 id="pay-summary-heading" className="sr-only">
                Payment summary
              </h2>
              {isPaidFull ? (
                <div
                  role="status"
                  className="rounded-control border border-success/30 bg-success-soft px-3 py-2.5 text-ink"
                >
                  <p className="text-[15px] font-semibold text-success">Paid in full</p>
                  <p className="mt-0.5 text-sm leading-relaxed">
                    This proforma invoice has been paid in full. Thank you.
                  </p>
                </div>
              ) : (
                <>
                  <p className="font-mono text-[10px] font-medium tracking-[0.12em] text-muted uppercase">
                    Amount due
                  </p>
                  <p className="mt-1 font-mono text-4xl leading-none font-bold tracking-[-0.02em] text-ink tabular-nums">
                    {formatINR(data.amountDue)}
                  </p>
                </>
              )}
              <dl className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 border-t border-border pt-3 text-sm">
                <dt className="text-muted">Total</dt>
                <dd className="text-right font-mono text-ink tabular-nums">{formatINR(data.total)}</dd>
                <dt className="text-muted">Paid</dt>
                <dd className="text-right font-mono text-ink tabular-nums">
                  {formatINR(data.approvedPaid)}
                </dd>
                <dt className="self-center text-muted">Paid status</dt>
                <dd className="flex justify-end">
                  <Badge status={data.paidStatus}>{data.paidStatus}</Badge>
                </dd>
              </dl>
            </section>

            {!isPaidFull && upiUri ? (
              <section
                aria-labelledby="pay-upi-heading"
                className="mt-4 rounded-card border border-border bg-surface p-5"
              >
                <h2 id="pay-upi-heading" className="text-[15px] font-semibold text-ink">
                  Pay with UPI
                </h2>
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`UPI QR code to pay ${formatINR(data.amountDue)} to ${data.companyName || "Excel Abrasives"}`}
                    className="mx-auto mt-4 h-auto w-full max-w-[220px] rounded-control border border-border bg-white p-2"
                  />
                ) : null}
                <div className="mt-4 flex flex-col gap-2">
                  <a href={upiUri} className={buttonClass("primary", "md", "w-full")}>
                    Pay with UPI app
                  </a>
                  <div className="grid grid-cols-3 gap-2">
                    {appLinks.map((link) => (
                      <a key={link.label} href={link.href} className={buttonClass("secondary", "sm", "w-full")}>
                        {link.label}
                      </a>
                    ))}
                  </div>
                </div>
              </section>
            ) : null}

            {!isPaidFull && !upiUri ? (
              <section className="mt-4 rounded-card border border-border bg-surface p-5">
                <p className="rounded-control border border-border bg-surface-2 px-3 py-2.5 text-sm leading-relaxed text-muted">
                  Online UPI payment is not configured for this company — contact Excel Abrasives.
                </p>
              </section>
            ) : null}

            {data.status === "ISSUED" ? (
              <section className="mt-4 rounded-card border border-border bg-surface p-5">
                {pdfError ? <ErrorBanner className="mb-3">{pdfError}</ErrorBanner> : null}
                <Button
                  variant="secondary"
                  className="w-full"
                  loading={pdfLoading}
                  icon={<DownloadIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => void handleDownloadPdf()}
                >
                  Download invoice PDF
                </Button>
              </section>
            ) : null}

            {showClaimSection ? (
              <section
                aria-labelledby="pay-claim-heading"
                className="mt-4 rounded-card border border-border bg-surface p-5"
              >
                <h2 id="pay-claim-heading" className="text-[15px] font-semibold text-ink">
                  I&apos;ve paid
                </h2>
                {claimError ? <ErrorBanner className="mt-3">{claimError}</ErrorBanner> : null}
                {claimMessage || data.claimPending ? (
                  <>
                    <div
                      role="status"
                      className={`mt-3 rounded-control border px-3 py-2.5 text-sm leading-relaxed text-ink ${
                        claimMessage ? "border-success/30 bg-success-soft" : "border-info/30 bg-info-soft"
                      }`}
                    >
                      {claimMessage ?? "Payment reported — awaiting confirmation from Excel Abrasives"}
                    </div>
                    <div className="mt-3 flex flex-col gap-1.5">
                      <Button
                        className="w-full"
                        disabled
                        disabledReason="Awaiting confirmation from Excel Abrasives"
                        aria-describedby="pay-awaiting-hint"
                      >
                        I&apos;ve paid
                      </Button>
                      <p id="pay-awaiting-hint" className="text-xs text-muted">
                        Awaiting confirmation from Excel Abrasives
                      </p>
                    </div>
                  </>
                ) : data.canClaim ? (
                  <form onSubmit={handleClaim} noValidate className="mt-3 flex flex-col gap-3">
                    <p className="text-sm leading-relaxed text-muted">
                      Already paid? Tell us so Excel Abrasives can confirm your payment. No payment is taken
                      on this page.
                    </p>
                    <FormField label="Your name" htmlFor="pay-claim-name">
                      <input
                        id="pay-claim-name"
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="name"
                        placeholder="Your name"
                        maxLength={160}
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="UPI / bank reference (UTR)" htmlFor="pay-claim-reference">
                      <input
                        id="pay-claim-reference"
                        type="text"
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                        placeholder="UPI / bank reference (UTR)"
                        maxLength={120}
                        className={inputClass}
                      />
                    </FormField>
                    <TurnstileWidget onToken={handleTurnstileToken} resetKey={turnstileReset} />
                    <Button type="submit" loading={submitting} disabled={submitting} className="w-full">
                      I&apos;ve paid
                    </Button>
                  </form>
                ) : null}
              </section>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
