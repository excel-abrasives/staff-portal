import type { ReactNode } from "react";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  headerClassName?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  empty: ReactNode;
  onRowClick?: (row: T) => void;
  /** Accessible name for clickable rows, e.g. "Edit category Abrasives". */
  rowLabel?: (row: T) => string;
  caption?: string;
  minWidthClass?: string;
}

const INTERACTIVE_SELECTOR = "a, button, input, select, textarea, label, [role='button'], [role='switch']";

/** True when a click originated from a control inside the row (those handle their own action). */
function isInteractiveChild(row: HTMLElement, target: EventTarget | null): boolean {
  if (!(target instanceof Element) || target === row) return false;
  const interactive = target.closest(INTERACTIVE_SELECTOR);
  return interactive !== null && row.contains(interactive);
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  empty,
  onRowClick,
  rowLabel,
  caption,
  minWidthClass = "min-w-[720px]",
}: DataTableProps<T>) {
  if (!loading && rows.length === 0) {
    return <div className="rounded-none border border-border bg-surface p-6">{empty}</div>;
  }

  return (
    <div className="max-w-full overflow-hidden rounded-none border border-border bg-surface">
      <div className="max-h-[70vh] max-w-full overflow-auto">
        <table className={`w-full border-collapse text-left text-sm ${minWidthClass}`}>
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="sticky top-0 z-10 bg-surface-2 text-muted">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`whitespace-nowrap border-b border-border px-3.5 py-2.5 font-mono text-[10px] font-medium tracking-[0.12em] uppercase ${column.headerClassName ?? ""}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }).map((_, rowIndex) => (
                  <tr key={rowIndex} className="border-b border-border last:border-0">
                    {columns.map((column) => (
                      <td key={column.key} className="px-3.5 py-3">
                        <div className="h-3.5 w-full max-w-[12rem] animate-pulse bg-surface-2" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-label={onRowClick && rowLabel ? rowLabel(row) : undefined}
                    onClick={
                      onRowClick
                        ? (event) => {
                            if (!isInteractiveChild(event.currentTarget, event.target)) onRowClick(row);
                          }
                        : undefined
                    }
                    onKeyDown={
                      onRowClick
                        ? (event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              onRowClick(row);
                            }
                          }
                        : undefined
                    }
                    className={`border-b border-border transition-colors duration-150 last:border-0 focus-visible:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
                      onRowClick ? "cursor-pointer hover:bg-surface-2" : "hover:bg-surface-2/60"
                    }`}
                  >
                    {columns.map((column) => (
                      <td key={column.key} className={`px-3.5 py-3 align-top ${column.className ?? ""}`}>
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
