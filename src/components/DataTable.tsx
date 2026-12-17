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
  caption?: string;
  minWidthClass?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  empty,
  onRowClick,
  caption,
  minWidthClass = "min-w-[720px]",
}: DataTableProps<T>) {
  if (!loading && rows.length === 0) {
    return <div className="rounded-lg border border-border bg-surface p-6">{empty}</div>;
  }

  return (
    <div className="max-w-full overflow-hidden rounded-lg border border-border bg-surface">
      <div className="max-h-[70vh] max-w-full overflow-auto">
        <table className={`w-full border-collapse text-left text-sm ${minWidthClass}`}>
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="sticky top-0 z-10 bg-surface-2 text-xs uppercase tracking-wide text-muted">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`whitespace-nowrap border-b border-border px-3 py-2 font-semibold ${column.headerClassName ?? ""}`}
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
                      <td key={column.key} className="px-3 py-2.5">
                        <div className="h-4 w-full max-w-[12rem] animate-pulse rounded bg-surface-2" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`border-b border-border last:border-0 ${
                      onRowClick ? "cursor-pointer hover:bg-surface-2" : "hover:bg-surface-2/50"
                    }`}
                  >
                    {columns.map((column) => (
                      <td key={column.key} className={`px-3 py-2.5 align-top ${column.className ?? ""}`}>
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
