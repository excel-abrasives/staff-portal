import { useId, useRef, type ReactNode } from "react";
import { useDialogFocus } from "../lib/useDialogFocus";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: "md" | "lg" | "xl";
}

const WIDTH_CLASS: Record<NonNullable<DrawerProps["width"]>, string> = {
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

export function Drawer({ open, onClose, title, children, footer, width = "lg" }: DrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const titleId = useId();
  useDialogFocus(open, panelRef, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-sidebar/55"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex h-full w-full flex-col border-l border-border bg-surface shadow-2xl focus:outline-none ${WIDTH_CLASS[width]}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <h2 id={titleId} className="truncate text-base font-semibold text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded px-1.5 py-0.5 text-muted hover:bg-surface-2 hover:text-ink"
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface-2/60 px-4 py-3 sm:px-5">
            {footer}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
