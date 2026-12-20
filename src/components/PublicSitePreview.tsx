import { useRef, type ReactNode } from "react";
import { useDialogFocus } from "../lib/useDialogFocus";
import { publicSiteHost, publicSiteUrl } from "../lib/publicSite";
import { ArrowUpRightIcon, CloseIcon, EyeIcon } from "./Icons";

interface PublicSitePreviewProps {
  open: boolean;
  onClose: () => void;
  /** Item name shown in the preview chrome (product / page / industry title). */
  title: string;
  /** Public-site path of the saved item (e.g. `/products/honing-tools`), or null when it has no live page yet. */
  livePath: string | null;
  /** Why there is no live link (e.g. "Save the product to open the live page."). */
  liveUnavailableNote?: string | null;
  children: ReactNode;
}

/**
 * Full-screen reader overlay that renders a facsimile of the public-site page
 * from the editor's current (possibly unsaved) form values. The body is styled
 * by the scoped `.pub-preview` rules in index.css (daylight-factory look).
 */
export function PublicSitePreview({
  open,
  onClose,
  title,
  livePath,
  liveUnavailableNote,
  children,
}: PublicSitePreviewProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, panelRef, onClose);

  if (!open) return null;

  const liveHref = livePath ? publicSiteUrl(livePath) : null;
  const host = publicSiteHost();

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-ink/60 backdrop-blur-[3px] sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Public site preview: ${title || "untitled"}`}
        tabIndex={-1}
        className="flex h-full w-full max-w-[1180px] flex-col overflow-hidden border border-white/15 bg-paper text-ink shadow-[0_30px_80px_-30px_rgba(14,15,19,0.6)] focus:outline-none sm:h-[90vh] sm:rounded-card"
      >
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-topbar px-4 py-2.5 text-chalk">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] whitespace-nowrap text-chalk/70 uppercase">
            <EyeIcon className="h-4 w-4" />
            Public site preview
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-chalk">
            {title || "Untitled"}
          </span>
          {liveHref ? (
            <a
              href={liveHref}
              target="_blank"
              rel="noopener noreferrer"
              title={host ? `Open on ${host} (saved version)` : "Open on the public site (saved version)"}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control border border-white/25 px-3 text-xs font-semibold text-chalk transition-colors hover:border-white/60 hover:bg-white/10"
            >
              Open on public site
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
          ) : liveUnavailableNote ? (
            <span className="hidden max-w-xs truncate text-xs text-chalk/65 sm:inline" title={liveUnavailableNote}>
              {liveUnavailableNote}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="-mr-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-control border border-transparent text-chalk/80 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-chalk"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="pub-preview min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
