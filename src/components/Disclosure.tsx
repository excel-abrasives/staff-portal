import type { ReactNode } from "react";

interface FormDisclosureProps {
  id: string;
  title: string;
  hint: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** Compact collapsible form section (button + aria-expanded + chevron). */
export function FormDisclosure({ id, title, hint, open, onToggle, children }: FormDisclosureProps) {
  return (
    <div className="rounded-control border border-border bg-surface-2/50">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-control px-3 py-2.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span className="min-w-0">
          <span className="block text-[13px] font-medium text-ink">{title}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted">{hint}</span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open ? (
        <div id={id} className="flex flex-col gap-3 border-t border-border px-3 py-3">
          {children}
        </div>
      ) : null}
    </div>
  );
}
