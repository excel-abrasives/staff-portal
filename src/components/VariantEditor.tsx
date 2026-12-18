import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage, apiFieldErrors, apiPatch, apiPost, apiDelete } from "../lib/api";
import { linesFromText, nullIfBlank, numberFromInput, textFromLines } from "../lib/format";
import type { ProductVariantInput, SpecGroup, SpecTable, Variant } from "../lib/types";
import { Button } from "./Button";
import { ConfirmDialog } from "./ConfirmDialog";
import { Drawer } from "./Drawer";
import { FormField, IconInput, inputClass, textareaClass } from "./FormField";
import { HashIcon, ImageIcon, LinkIcon, MinusIcon, PlusIcon, SaveIcon, TrashIcon } from "./Icons";
import { ImagePreview, ImageUploadButton } from "./ImageInput";
import { useToast } from "./Toast";

function parseColumns(text: string): string[] {
  return text
    .split(",")
    .map((column) => column.trim())
    .filter((column) => column.length > 0);
}

function useProductMutation(productId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const run = async (
    action: () => Promise<unknown>,
    successMessage: string,
    onError?: (message: string) => void,
  ): Promise<boolean> => {
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["admin-product", productId] });
      toast.show(successMessage);
      return true;
    } catch (err) {
      const message = apiErrorMessage(err);
      if (onError) onError(message);
      else toast.show(message, "error");
      return false;
    }
  };
  return run;
}

// ---------------------------------------------------------------- builder types (new variant)

interface BuilderRow {
  key: number;
  label: string;
  value: string;
  sortIndex: string;
}

interface BuilderGroup {
  key: number;
  title: string;
  sortIndex: string;
  rows: BuilderRow[];
}

interface BuilderTable {
  key: number;
  title: string;
  columnsText: string;
  note: string;
  sortIndex: string;
  rows: string[][];
}

// ---------------------------------------------------------------- existing spec group card

function SpecGroupCard({ productId, group }: { productId: string; group: SpecGroup }) {
  const run = useProductMutation(productId);
  const groupId = group.id ?? "";
  const [title, setTitle] = useState(group.title ?? "");
  const [sortIndex, setSortIndex] = useState(String(group.sortIndex));
  const [rows, setRows] = useState(() =>
    (group.rows ?? []).map((row) => ({
      id: row.id ?? "",
      label: row.label,
      value: row.value,
      sortIndex: String(row.sortIndex),
    })),
  );
  const [newRow, setNewRow] = useState({ label: "", value: "", sortIndex: "" });
  const [addRowError, setAddRowError] = useState<string | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [addingRow, setAddingRow] = useState(false);
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [deleteGroupOpen, setDeleteGroupOpen] = useState(false);
  const [deleteGroupError, setDeleteGroupError] = useState<string | null>(null);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [rowToDelete, setRowToDelete] = useState<{ id: string; label: string } | null>(null);
  const [deleteRowError, setDeleteRowError] = useState<string | null>(null);
  const [deletingRow, setDeletingRow] = useState(false);

  const groupLabel = group.title?.trim() || "Untitled group";

  const handleSaveGroup = async () => {
    setSavingGroup(true);
    await run(
      () =>
        apiPatch(`/admin/spec-groups/${groupId}`, {
          title: nullIfBlank(title),
          sortIndex: numberFromInput(sortIndex, group.sortIndex),
        }),
      "Spec group saved",
    );
    setSavingGroup(false);
  };

  const handleAddRow = async () => {
    if (!newRow.label.trim()) {
      setAddRowError("Row label is required");
      return;
    }
    setAddRowError(null);
    setAddingRow(true);
    const ok = await run(
      () =>
        apiPost(`/admin/spec-groups/${groupId}/rows`, {
          label: newRow.label.trim(),
          value: newRow.value,
          sortIndex: numberFromInput(newRow.sortIndex, rows.length),
        }),
      "Spec row added",
      setAddRowError,
    );
    if (ok) setNewRow({ label: "", value: "", sortIndex: String(rows.length + 1) });
    setAddingRow(false);
  };

  const handleSaveRow = async (row: (typeof rows)[number]) => {
    setSavingRowId(row.id);
    await run(
      () =>
        apiPatch(`/admin/spec-rows/${row.id}`, {
          label: row.label.trim(),
          value: row.value,
          sortIndex: numberFromInput(row.sortIndex, 0),
        }),
      "Spec row saved",
    );
    setSavingRowId(null);
  };

  const confirmDeleteGroup = async () => {
    setDeletingGroup(true);
    setDeleteGroupError(null);
    const ok = await run(
      () => apiDelete(`/admin/spec-groups/${groupId}`),
      "Spec group deleted",
      setDeleteGroupError,
    );
    setDeletingGroup(false);
    if (ok) setDeleteGroupOpen(false);
  };

  const confirmDeleteRow = async () => {
    if (!rowToDelete) return;
    setDeletingRow(true);
    setDeleteRowError(null);
    const ok = await run(
      () => apiDelete(`/admin/spec-rows/${rowToDelete.id}`),
      "Spec row deleted",
      setDeleteRowError,
    );
    setDeletingRow(false);
    if (ok) setRowToDelete(null);
  };

  return (
    <div className="border border-border bg-bg p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[160px] flex-1">
          <label htmlFor={`group-title-${groupId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Group title
          </label>
          <input
            id={`group-title-${groupId}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Dimensions"
            className={inputClass}
          />
        </div>
        <div className="w-24">
          <label htmlFor={`group-sort-${groupId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Sort index
          </label>
          <IconInput
            id={`group-sort-${groupId}`}
            type="number"
            value={sortIndex}
            onChange={(event) => setSortIndex(event.target.value)}
            icon={<HashIcon className="h-4 w-4" />}
          />
        </div>
        <Button
          variant="secondary"
          size="sm"
          loading={savingGroup}
          icon={<SaveIcon className="h-4 w-4 shrink-0" />}
          onClick={() => void handleSaveGroup()}
        >
          Save group
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={() => {
            setDeleteGroupError(null);
            setDeleteGroupOpen(true);
          }}
        >
          Delete group
        </Button>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {rows.length === 0 ? (
          <p className="text-xs text-muted">No rows yet.</p>
        ) : (
          rows.map((row, index) => (
            <div key={row.id} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_5rem_auto_auto] sm:items-end">
              <div>
                <label htmlFor={`row-label-${row.id}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                  Label
                </label>
                <input
                  id={`row-label-${row.id}`}
                  value={row.label}
                  onChange={(event) =>
                    setRows((previous) =>
                      previous.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, label: event.target.value } : item,
                      ),
                    )
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`row-value-${row.id}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                  Value
                </label>
                <input
                  id={`row-value-${row.id}`}
                  value={row.value}
                  onChange={(event) =>
                    setRows((previous) =>
                      previous.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, value: event.target.value } : item,
                      ),
                    )
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`row-sort-${row.id}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                  Sort
                </label>
                <IconInput
                  id={`row-sort-${row.id}`}
                  type="number"
                  value={row.sortIndex}
                  onChange={(event) =>
                    setRows((previous) =>
                      previous.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, sortIndex: event.target.value } : item,
                      ),
                    )
                  }
                  icon={<HashIcon className="h-4 w-4" />}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={savingRowId === row.id}
                icon={<SaveIcon className="h-4 w-4 shrink-0" />}
                onClick={() => void handleSaveRow(row)}
              >
                Save
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
                onClick={() => {
                  setDeleteRowError(null);
                  setRowToDelete({ id: row.id, label: row.label || "Untitled row" });
                }}
              >
                Remove
              </Button>
            </div>
          ))
        )}
      </div>

      <div className="mt-3 grid gap-2 border-t border-border pt-3 sm:grid-cols-[1fr_1.4fr_5rem_auto] sm:items-end">
        <div>
          <label htmlFor={`new-row-label-${groupId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            New row label
          </label>
          <input
            id={`new-row-label-${groupId}`}
            value={newRow.label}
            onChange={(event) => setNewRow({ ...newRow, label: event.target.value })}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`new-row-value-${groupId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            New row value
          </label>
          <input
            id={`new-row-value-${groupId}`}
            value={newRow.value}
            onChange={(event) => setNewRow({ ...newRow, value: event.target.value })}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`new-row-sort-${groupId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Sort
          </label>
          <IconInput
            id={`new-row-sort-${groupId}`}
            type="number"
            value={newRow.sortIndex}
            placeholder={String(rows.length)}
            onChange={(event) => setNewRow({ ...newRow, sortIndex: event.target.value })}
            icon={<HashIcon className="h-4 w-4" />}
          />
        </div>
        <Button
          variant="secondary"
          size="sm"
          loading={addingRow}
          icon={<PlusIcon className="h-4 w-4 shrink-0" />}
          onClick={() => void handleAddRow()}
        >
          Add row
        </Button>
      </div>
      {addRowError ? (
        <p role="alert" className="mt-1 text-xs font-medium text-danger">
          {addRowError}
        </p>
      ) : null}

      <ConfirmDialog
        open={deleteGroupOpen}
        title={`Delete spec group "${groupLabel}"?`}
        message="The group and all of its rows will be removed from this variant."
        confirmLabel="Delete group"
        confirmText="DELETE"
        loading={deletingGroup}
        error={deleteGroupError}
        onCancel={() => setDeleteGroupOpen(false)}
        onConfirm={() => void confirmDeleteGroup()}
      />
      <ConfirmDialog
        open={rowToDelete !== null}
        title={`Delete spec row "${rowToDelete?.label ?? ""}"?`}
        message="This row will be removed from the spec group."
        confirmLabel="Delete row"
        confirmText="DELETE"
        loading={deletingRow}
        error={deleteRowError}
        onCancel={() => setRowToDelete(null)}
        onConfirm={() => void confirmDeleteRow()}
      />
    </div>
  );
}

// ---------------------------------------------------------------- existing spec table card

function SpecTableCard({ productId, table }: { productId: string; table: SpecTable }) {
  const run = useProductMutation(productId);
  const tableId = table.id ?? "";
  const [title, setTitle] = useState(table.title ?? "");
  const [columnsText, setColumnsText] = useState((table.columns ?? []).join(", "));
  const [note, setNote] = useState(table.note ?? "");
  const [sortIndex, setSortIndex] = useState(String(table.sortIndex));
  const [rows, setRows] = useState<string[][]>(() => (table.rows ?? []).map((row) => [...row]));
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const columns = parseColumns(columnsText);
  const tableLabel = table.title?.trim() || "Untitled table";

  const updateCell = (rowIndex: number, columnIndex: number, value: string) => {
    setRows((previous) =>
      previous.map((row, ri) =>
        ri === rowIndex ? columns.map((_, ci) => (ci === columnIndex ? value : (row[ci] ?? ""))) : row,
      ),
    );
  };

  const handleSave = async () => {
    setSaving(true);
    const normalizedRows = rows.map((row) => columns.map((_, index) => (row[index] ?? "").trim()));
    await run(
      () =>
        apiPatch(`/admin/spec-tables/${tableId}`, {
          title: nullIfBlank(title),
          columns,
          rows: normalizedRows,
          note: nullIfBlank(note),
          sortIndex: numberFromInput(sortIndex, table.sortIndex),
        }),
      "Spec table saved",
    );
    setSaving(false);
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    const ok = await run(() => apiDelete(`/admin/spec-tables/${tableId}`), "Spec table deleted", setDeleteError);
    setDeleting(false);
    if (ok) setDeleteOpen(false);
  };

  return (
    <div className="border border-border bg-bg p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_8rem] sm:items-end">
        <div>
          <label htmlFor={`table-title-${tableId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Table title
          </label>
          <input
            id={`table-title-${tableId}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Grades"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`table-sort-${tableId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Sort index
          </label>
          <IconInput
            id={`table-sort-${tableId}`}
            type="number"
            value={sortIndex}
            onChange={(event) => setSortIndex(event.target.value)}
            icon={<HashIcon className="h-4 w-4" />}
          />
        </div>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor={`table-columns-${tableId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Columns (comma-separated)
          </label>
          <input
            id={`table-columns-${tableId}`}
            value={columnsText}
            onChange={(event) => setColumnsText(event.target.value)}
            placeholder="Grade, Application"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`table-note-${tableId}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Note
          </label>
          <input
            id={`table-note-${tableId}`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="mt-3">
        {columns.length === 0 ? (
          <p className="text-xs text-muted">Add column names to edit table rows.</p>
        ) : rows.length === 0 ? (
          <p className="text-xs text-muted">No rows yet.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {rows.map((row, rowIndex) => (
              <div key={rowIndex} className="flex flex-wrap items-end gap-2">
                <div className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(7rem, 1fr))` }}>
                  {columns.map((column, columnIndex) => (
                    <label key={columnIndex} className="flex min-w-0 flex-col gap-0.5 font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                      <span className="truncate">{column}</span>
                      <input
                        value={row[columnIndex] ?? ""}
                        onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                        className={inputClass}
                      />
                    </label>
                  ))}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
                  onClick={() => setRows((previous) => previous.filter((_, index) => index !== rowIndex))}
                >
                  Remove row
                </Button>
              </div>
            ))}
          </div>
        )}
        {columns.length > 0 ? (
          <div className="mt-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<PlusIcon className="h-4 w-4 shrink-0" />}
              onClick={() => setRows((previous) => [...previous, columns.map(() => "")])}
            >
              Add row
            </Button>
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-border pt-3">
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={() => {
            setDeleteError(null);
            setDeleteOpen(true);
          }}
        >
          Delete table
        </Button>
        <Button
          variant="secondary"
          size="sm"
          loading={saving}
          icon={<SaveIcon className="h-4 w-4 shrink-0" />}
          onClick={() => void handleSave()}
        >
          Save table
        </Button>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete spec table "${tableLabel}"?`}
        message="This table and all of its rows will be removed from this variant."
        confirmLabel="Delete table"
        confirmText="DELETE"
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

// ---------------------------------------------------------------- builder editors (new variant)

function BuilderTableEditor({
  table,
  onChange,
  onRemove,
}: {
  table: BuilderTable;
  onChange: (next: BuilderTable) => void;
  onRemove: () => void;
}) {
  const columns = parseColumns(table.columnsText);
  const updateCell = (rowIndex: number, columnIndex: number, value: string) => {
    onChange({
      ...table,
      rows: table.rows.map((row, ri) =>
        ri === rowIndex ? columns.map((_, ci) => (ci === columnIndex ? value : (row[ci] ?? ""))) : row,
      ),
    });
  };
  return (
    <div className="border border-border bg-bg p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_7rem]">
        <input
          aria-label="Table title"
          placeholder="Table title (e.g. Grades)"
          value={table.title}
          onChange={(event) => onChange({ ...table, title: event.target.value })}
          className={inputClass}
        />
        <IconInput
          aria-label="Table sort index"
          type="number"
          placeholder="Sort"
          value={table.sortIndex}
          onChange={(event) => onChange({ ...table, sortIndex: event.target.value })}
          icon={<HashIcon className="h-4 w-4" />}
        />
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <input
          aria-label="Table columns, comma-separated"
          placeholder="Columns (comma-separated)"
          value={table.columnsText}
          onChange={(event) => onChange({ ...table, columnsText: event.target.value })}
          className={inputClass}
        />
        <input
          aria-label="Table note"
          placeholder="Note (optional)"
          value={table.note}
          onChange={(event) => onChange({ ...table, note: event.target.value })}
          className={inputClass}
        />
      </div>
      <div className="mt-2 flex flex-col gap-2">
        {columns.length === 0 ? (
          <p className="text-xs text-muted">Add column names to build the table grid.</p>
        ) : table.rows.length === 0 ? (
          <p className="text-xs text-muted">No rows yet.</p>
        ) : (
          table.rows.map((row, rowIndex) => (
            <div key={rowIndex} className="flex flex-wrap items-end gap-2">
              <div className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(6rem, 1fr))` }}>
                {columns.map((column, columnIndex) => (
                  <input
                    key={columnIndex}
                    aria-label={`${column} row ${rowIndex + 1}`}
                    placeholder={column}
                    value={row[columnIndex] ?? ""}
                    onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                    className={inputClass}
                  />
                ))}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
                onClick={() => onChange({ ...table, rows: table.rows.filter((_, index) => index !== rowIndex) })}
              >
                Remove row
              </Button>
            </div>
          ))
        )}
        {columns.length > 0 ? (
          <div>
            <Button
              variant="secondary"
              size="sm"
              icon={<PlusIcon className="h-4 w-4 shrink-0" />}
              onClick={() => onChange({ ...table, rows: [...table.rows, columns.map(() => "")] })}
            >
              Add row
            </Button>
          </div>
        ) : null}
      </div>
      <div className="mt-2 flex justify-end">
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={onRemove}
        >
          Remove table
        </Button>
      </div>
    </div>
  );
}

function BuilderGroupEditor({
  group,
  onChange,
  onRemove,
  nextKey,
}: {
  group: BuilderGroup;
  onChange: (next: BuilderGroup) => void;
  onRemove: () => void;
  nextKey: () => number;
}) {
  return (
    <div className="border border-border bg-bg p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_7rem]">
        <input
          aria-label="Spec group title"
          placeholder="Group title (e.g. Dimensions)"
          value={group.title}
          onChange={(event) => onChange({ ...group, title: event.target.value })}
          className={inputClass}
        />
        <IconInput
          aria-label="Spec group sort index"
          type="number"
          placeholder="Sort"
          value={group.sortIndex}
          onChange={(event) => onChange({ ...group, sortIndex: event.target.value })}
          icon={<HashIcon className="h-4 w-4" />}
        />
      </div>
      <div className="mt-2 flex flex-col gap-2">
        {group.rows.length === 0 ? <p className="text-xs text-muted">No rows yet.</p> : null}
        {group.rows.map((row) => (
          <div key={row.key} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_5rem_auto] sm:items-end">
            <input
              aria-label="Row label"
              placeholder="Label"
              value={row.label}
              onChange={(event) =>
                onChange({
                  ...group,
                  rows: group.rows.map((item) =>
                    item.key === row.key ? { ...item, label: event.target.value } : item,
                  ),
                })
              }
              className={inputClass}
            />
            <input
              aria-label="Row value"
              placeholder="Value"
              value={row.value}
              onChange={(event) =>
                onChange({
                  ...group,
                  rows: group.rows.map((item) =>
                    item.key === row.key ? { ...item, value: event.target.value } : item,
                  ),
                })
              }
              className={inputClass}
            />
            <IconInput
              aria-label="Row sort index"
              type="number"
              placeholder="Sort"
              value={row.sortIndex}
              onChange={(event) =>
                onChange({
                  ...group,
                  rows: group.rows.map((item) =>
                    item.key === row.key ? { ...item, sortIndex: event.target.value } : item,
                  ),
                })
              }
              icon={<HashIcon className="h-4 w-4" />}
            />
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
              onClick={() => onChange({ ...group, rows: group.rows.filter((item) => item.key !== row.key) })}
            >
              Remove row
            </Button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<PlusIcon className="h-4 w-4 shrink-0" />}
          onClick={() =>
            onChange({
              ...group,
              rows: [
                ...group.rows,
                { key: nextKey(), label: "", value: "", sortIndex: String(group.rows.length) },
              ],
            })
          }
        >
          Add row
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={onRemove}
        >
          Remove group
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- variant drawer

interface VariantDrawerProps {
  productId: string;
  variant: Variant | null;
  defaultSortIndex: number;
  onClose: () => void;
}

export function VariantDrawer({ productId, variant, defaultSortIndex, onClose }: VariantDrawerProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const run = useProductMutation(productId);
  const isNew = variant === null;

  const [variantKey, setVariantKey] = useState(variant?.variantKey ?? "");
  const [name, setName] = useState(variant?.name ?? "");
  const [group, setGroup] = useState(variant?.group ?? "");
  const [description, setDescription] = useState(variant?.description ?? "");
  const [featuresText, setFeaturesText] = useState(textFromLines(variant?.features));
  const [image, setImage] = useState(variant?.image ?? "");
  const [note, setNote] = useState(variant?.note ?? "");
  const [sortIndexText, setSortIndexText] = useState(String(variant?.sortIndex ?? defaultSortIndex));
  const [uploadMeta, setUploadMeta] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // new-variant spec builders
  const keyRef = useRef(1);
  const nextKey = () => {
    keyRef.current += 1;
    return keyRef.current;
  };
  const [buildGroups, setBuildGroups] = useState<BuilderGroup[]>([]);
  const [buildTables, setBuildTables] = useState<BuilderTable[]>([]);

  // add-group / add-table forms for existing variants
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroup, setNewGroup] = useState({ title: "", sortIndex: "0" });
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [addingTable, setAddingTable] = useState(false);
  const [newTable, setNewTable] = useState({ title: "", columnsText: "", note: "", sortIndex: "0" });
  const [creatingTable, setCreatingTable] = useState(false);

  const handleSaveVariant = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSaving(true);
    try {
      if (isNew) {
        const payload: ProductVariantInput = {
          variantKey: variantKey.trim(),
          name: name.trim(),
          group: nullIfBlank(group),
          description: description.trim(),
          features: linesFromText(featuresText),
          image: nullIfBlank(image),
          note: nullIfBlank(note),
          sortIndex: numberFromInput(sortIndexText, defaultSortIndex),
          specGroups: buildGroups.map((item) => ({
            title: nullIfBlank(item.title),
            sortIndex: numberFromInput(item.sortIndex, 0),
            rows: item.rows
              .filter((row) => row.label.trim() !== "")
              .map((row) => ({
                label: row.label.trim(),
                value: row.value.trim(),
                sortIndex: numberFromInput(row.sortIndex, 0),
              })),
          })),
          specTables: buildTables.map((item) => {
            const columns = parseColumns(item.columnsText);
            return {
              title: nullIfBlank(item.title),
              columns,
              rows: item.rows.map((row) => columns.map((_, index) => (row[index] ?? "").trim())),
              note: nullIfBlank(item.note),
              sortIndex: numberFromInput(item.sortIndex, 0),
            };
          }),
        };
        await apiPost<Variant>(`/admin/products/${productId}/variants`, payload);
        toast.show("Variant added");
        await queryClient.invalidateQueries({ queryKey: ["admin-product", productId] });
        onClose();
      } else {
        await apiPatch<Variant>(`/admin/variants/${variant.id}`, {
          variantKey: variantKey.trim(),
          name: name.trim(),
          group: nullIfBlank(group),
          description: description.trim(),
          features: linesFromText(featuresText),
          image: nullIfBlank(image),
          note: nullIfBlank(note),
          sortIndex: numberFromInput(sortIndexText, variant.sortIndex),
        });
        toast.show("Variant saved");
        await queryClient.invalidateQueries({ queryKey: ["admin-product", productId] });
      }
    } catch (err) {
      const details = apiFieldErrors(err);
      const known = new Set(["variantKey", "name", "group", "description", "features", "image", "note", "sortIndex"]);
      const mapped: Record<string, string> = {};
      const other: string[] = [];
      for (const [key, message] of Object.entries(details)) {
        if (known.has(key)) mapped[key] = message;
        else other.push(`${key}: ${message}`);
      }
      setFieldErrors(mapped);
      const base = apiErrorMessage(err);
      if (other.length > 0 || Object.keys(mapped).length === 0) {
        setFormError(other.length > 0 ? `${base} — ${other.join("; ")}` : base);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!variant) return;
    setCreatingGroup(true);
    const ok = await run(
      () =>
        apiPost(`/admin/variants/${variant.id}/spec-groups`, {
          title: nullIfBlank(newGroup.title),
          sortIndex: numberFromInput(newGroup.sortIndex, 0),
          rows: [],
        }),
      "Spec group added",
    );
    setCreatingGroup(false);
    if (ok) {
      setAddingGroup(false);
      setNewGroup({ title: "", sortIndex: "0" });
    }
  };

  const handleCreateTable = async () => {
    if (!variant) return;
    setCreatingTable(true);
    const ok = await run(
      () =>
        apiPost(`/admin/variants/${variant.id}/spec-tables`, {
          title: nullIfBlank(newTable.title),
          columns: parseColumns(newTable.columnsText),
          rows: [],
          note: nullIfBlank(newTable.note),
          sortIndex: numberFromInput(newTable.sortIndex, 0),
        }),
      "Spec table added",
    );
    setCreatingTable(false);
    if (ok) {
      setAddingTable(false);
      setNewTable({ title: "", columnsText: "", note: "", sortIndex: "0" });
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      width="xl"
      title={isNew ? "Add variant" : `Edit variant: ${variant.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Close
          </Button>
          <Button
            type="submit"
            form="variant-form"
            loading={saving}
            icon={
              isNew ? (
                <PlusIcon className="h-4 w-4 shrink-0" />
              ) : (
                <SaveIcon className="h-4 w-4 shrink-0" />
              )
            }
          >
            {isNew ? "Add variant" : "Save variant"}
          </Button>
        </>
      }
    >
      <form id="variant-form" onSubmit={handleSaveVariant} className="grid gap-3 sm:grid-cols-2" noValidate>
        <FormField label="Name" htmlFor="variant-name" required error={fieldErrors.name}>
          <input
            id="variant-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Variant key" htmlFor="variant-key" required hint="URL-safe key, e.g. diamond-plated." error={fieldErrors.variantKey}>
          <IconInput
            id="variant-key"
            value={variantKey}
            onChange={(event) => setVariantKey(event.target.value)}
            icon={<LinkIcon className="h-4 w-4" />}
          />
        </FormField>
        <FormField label="Group" htmlFor="variant-group" hint="Optional grouping label." error={fieldErrors.group}>
          <input
            id="variant-group"
            value={group}
            onChange={(event) => setGroup(event.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Sort index" htmlFor="variant-sort" error={fieldErrors.sortIndex}>
          <IconInput
            id="variant-sort"
            type="number"
            value={sortIndexText}
            onChange={(event) => setSortIndexText(event.target.value)}
            icon={<HashIcon className="h-4 w-4" />}
          />
        </FormField>
        <FormField label="Description" htmlFor="variant-description" className="sm:col-span-2" error={fieldErrors.description}>
          <textarea
            id="variant-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={textareaClass}
          />
        </FormField>
        <FormField label="Features" htmlFor="variant-features" hint="One feature per line." className="sm:col-span-2" error={fieldErrors.features}>
          <textarea
            id="variant-features"
            value={featuresText}
            onChange={(event) => setFeaturesText(event.target.value)}
            className={textareaClass}
          />
        </FormField>
        <FormField label="Image" htmlFor="variant-image" className="sm:col-span-2" error={fieldErrors.image}>
          <div className="flex flex-wrap items-start gap-3">
            <ImagePreview url={image} className="h-20 w-28" />
            <div className="flex min-w-[200px] flex-1 flex-col gap-2">
              <IconInput
                id="variant-image"
                value={image}
                onChange={(event) => setImage(event.target.value)}
                placeholder="/media/products/… or /images/products/…"
                icon={<ImageIcon className="h-4 w-4" />}
              />
              <div className="flex flex-wrap items-start gap-3">
                <ImageUploadButton
                  onUploaded={(result) => {
                    setImage(result.url);
                    setUploadMeta(`${result.width}×${result.height} · ${result.key}`);
                  }}
                />
                {uploadMeta ? <p className="text-xs text-muted">Uploaded {uploadMeta}</p> : null}
              </div>
            </div>
          </div>
        </FormField>
        <FormField label="Note" htmlFor="variant-note" className="sm:col-span-2" error={fieldErrors.note}>
          <textarea
            id="variant-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={textareaClass}
          />
        </FormField>
        {formError ? (
          <p role="alert" className="border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger sm:col-span-2">
            {formError}
          </p>
        ) : null}

        {isNew ? (
          <div className="flex flex-col gap-4 border-t border-border pt-4 sm:col-span-2">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">Spec groups</h3>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() =>
                    setBuildGroups((previous) => [
                      ...previous,
                      { key: nextKey(), title: "", sortIndex: String(previous.length), rows: [] },
                    ])
                  }
                >
                  Add spec group
                </Button>
              </div>
              {buildGroups.length === 0 ? (
                <p className="text-xs text-muted">No spec groups yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {buildGroups.map((item) => (
                    <BuilderGroupEditor
                      key={item.key}
                      group={item}
                      nextKey={nextKey}
                      onChange={(next) =>
                        setBuildGroups((previous) => previous.map((entry) => (entry.key === item.key ? next : entry)))
                      }
                      onRemove={() => setBuildGroups((previous) => previous.filter((entry) => entry.key !== item.key))}
                    />
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">Spec tables</h3>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() =>
                    setBuildTables((previous) => [
                      ...previous,
                      {
                        key: nextKey(),
                        title: "",
                        columnsText: "",
                        note: "",
                        sortIndex: String(previous.length),
                        rows: [],
                      },
                    ])
                  }
                >
                  Add spec table
                </Button>
              </div>
              {buildTables.length === 0 ? (
                <p className="text-xs text-muted">No spec tables yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {buildTables.map((item) => (
                    <BuilderTableEditor
                      key={item.key}
                      table={item}
                      onChange={(next) =>
                        setBuildTables((previous) => previous.map((entry) => (entry.key === item.key ? next : entry)))
                      }
                      onRemove={() => setBuildTables((previous) => previous.filter((entry) => entry.key !== item.key))}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </form>

      {variant ? (
        <div className="mt-6 flex flex-col gap-6 border-t border-border pt-5">
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Spec groups</h3>
              <Button
                variant="secondary"
                size="sm"
                icon={addingGroup ? undefined : <PlusIcon className="h-4 w-4 shrink-0" />}
                onClick={() => setAddingGroup((open) => !open)}
              >
                {addingGroup ? "Cancel" : "Add spec group"}
              </Button>
            </div>
            {addingGroup ? (
              <div className="mb-3 flex flex-wrap items-end gap-2 border border-border bg-bg p-3">
                <div className="min-w-[160px] flex-1">
                  <label htmlFor="new-group-title" className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                    Title
                  </label>
                  <input
                    id="new-group-title"
                    value={newGroup.title}
                    onChange={(event) => setNewGroup({ ...newGroup, title: event.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="w-24">
                  <label htmlFor="new-group-sort" className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                    Sort index
                  </label>
                  <IconInput
                    id="new-group-sort"
                    type="number"
                    value={newGroup.sortIndex}
                    onChange={(event) => setNewGroup({ ...newGroup, sortIndex: event.target.value })}
                    icon={<HashIcon className="h-4 w-4" />}
                  />
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  loading={creatingGroup}
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => void handleCreateGroup()}
                >
                  Create group
                </Button>
              </div>
            ) : null}
            {(variant.specGroups ?? []).length === 0 ? (
              <p className="text-xs text-muted">No spec groups yet.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {(variant.specGroups ?? []).map((item) => (
                  <SpecGroupCard
                    key={`${item.id}:${JSON.stringify(item)}`}
                    productId={productId}
                    group={item}
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Spec tables</h3>
              <Button
                variant="secondary"
                size="sm"
                icon={addingTable ? undefined : <PlusIcon className="h-4 w-4 shrink-0" />}
                onClick={() => setAddingTable((open) => !open)}
              >
                {addingTable ? "Cancel" : "Add spec table"}
              </Button>
            </div>
            {addingTable ? (
              <div className="mb-3 flex flex-col gap-2 border border-border bg-bg p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_7rem]">
                  <input
                    aria-label="New table title"
                    placeholder="Title"
                    value={newTable.title}
                    onChange={(event) => setNewTable({ ...newTable, title: event.target.value })}
                    className={inputClass}
                  />
                  <IconInput
                    aria-label="New table sort index"
                    type="number"
                    placeholder="Sort"
                    value={newTable.sortIndex}
                    onChange={(event) => setNewTable({ ...newTable, sortIndex: event.target.value })}
                    icon={<HashIcon className="h-4 w-4" />}
                  />
                </div>
                <input
                  aria-label="New table columns, comma-separated"
                  placeholder="Columns (comma-separated)"
                  value={newTable.columnsText}
                  onChange={(event) => setNewTable({ ...newTable, columnsText: event.target.value })}
                  className={inputClass}
                />
                <input
                  aria-label="New table note"
                  placeholder="Note (optional)"
                  value={newTable.note}
                  onChange={(event) => setNewTable({ ...newTable, note: event.target.value })}
                  className={inputClass}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted">Create the table, then add rows and edit cells.</p>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={creatingTable}
                    icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                    onClick={() => void handleCreateTable()}
                  >
                    Create table
                  </Button>
                </div>
              </div>
            ) : null}
            {(variant.specTables ?? []).length === 0 ? (
              <p className="text-xs text-muted">No spec tables yet.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {(variant.specTables ?? []).map((item) => (
                  <SpecTableCard
                    key={`${item.id}:${JSON.stringify(item)}`}
                    productId={productId}
                    table={item}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}
