import { useId, useRef, type ReactNode } from "react";
import { useDialogFocus } from "../lib/useDialogFocus";
import { CloseIcon } from "./Icons";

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
      className="fixed inset-0 z-40 flex justify-end bg-ink/55 backdrop-blur-[2px]"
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
        className={`flex h-full w-full flex-col rounded-l-[24px] border-l border-white/70 bg-white/75 text-ink shadow-[-24px_0_48px_-24px_rgba(14,15,19,0.45),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-2xl backdrop-saturate-[1.4] focus:outline-none ${WIDTH_CLASS[width]}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <h2 id={titleId} className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center border border-transparent text-muted transition-colors hover:border-border hover:bg-surface-2 hover:text-ink"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface-2/50 px-4 py-3 sm:px-5">
            {footer}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
