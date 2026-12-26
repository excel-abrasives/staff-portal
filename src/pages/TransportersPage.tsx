import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage, apiGet, apiPatch, apiPost, parseFieldErrors } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Transporter } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { FieldError } from "../components/ErrorBanner";
import { FormField, IconInput, inputClass } from "../components/FormField";
import { GlassCard } from "../components/GlassCard";
import { PlusIcon, TruckIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, LoadingSkeleton, QueryErrorState } from "../components/States";
import { useToast } from "../components/Toast";

const TRANSPORTERS_SUBTITLE =
  "Transporters offered when marking dispatches. Deactivate instead of deleting — past dispatch records keep their transport name.";

function transporterErrorMessage(err: unknown): string {
  const parsed = parseFieldErrors(err);
  return parsed.fieldErrors.name ?? parsed.formError ?? apiErrorMessage(err);
}

export function TransportersPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission("settings.manage");
  const queryClient = useQueryClient();
  const toast = useToast();
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [toggleId, setToggleId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  const query = useQuery({
    queryKey: ["transporters", "all"],
    queryFn: ({ signal }) => apiGet<{ items: Transporter[] }>("/transporters", signal),
  });

  const transporters = [...(query.data?.items ?? [])].sort((left, right) =>
    left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
  );

  const permissionReason =
    "Managing transporters needs settings access — ask an administrator if you need it.";

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (adding || !canManage) return;
    const trimmed = newName.trim();
    setAddError(null);
    if (!trimmed) {
      setAddError("Enter a transporter name.");
      return;
    }
    setAdding(true);
    try {
      await apiPost<Transporter>("/transporters", { name: trimmed });
      await queryClient.invalidateQueries({ queryKey: ["transporters"] });
      setNewName("");
      toast.show("Transporter added");
    } catch (err) {
      setAddError(transporterErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (transporter: Transporter) => {
    setEditingId(transporter.id);
    setEditName(transporter.name);
    setEditError(null);
    setRowError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName("");
    setEditError(null);
  };

  const saveEdit = async (transporter: Transporter) => {
    if (editSaving || !canManage) return;
    const trimmed = editName.trim();
    setEditError(null);
    if (!trimmed) {
      setEditError("Enter a transporter name.");
      return;
    }
    if (trimmed === transporter.name) {
      cancelEdit();
      return;
    }
    setEditSaving(true);
    try {
      await apiPatch<Transporter>(`/transporters/${transporter.id}`, { name: trimmed });
      await queryClient.invalidateQueries({ queryKey: ["transporters"] });
      toast.show("Transporter renamed");
      cancelEdit();
    } catch (err) {
      setEditError(transporterErrorMessage(err));
    } finally {
      setEditSaving(false);
    }
  };

  const toggleActive = async (transporter: Transporter) => {
    if (toggleId || !canManage) return;
    setToggleId(transporter.id);
    setRowError(null);
    try {
      const nextActive = !transporter.isActive;
      await apiPatch<Transporter>(`/transporters/${transporter.id}`, { isActive: nextActive });
      await queryClient.invalidateQueries({ queryKey: ["transporters"] });
      toast.show(nextActive ? "Transporter activated" : "Transporter deactivated");
    } catch (err) {
      setRowError({ id: transporter.id, message: transporterErrorMessage(err) });
    } finally {
      setToggleId(null);
    }
  };

  return (
    <div>
      <PageHeader title="Transporters" subtitle={TRANSPORTERS_SUBTITLE} />

      <GlassCard as="section" padding="md">
        {!canManage ? (
          <p id="transporters-permission-hint" className="mb-3 text-xs leading-relaxed text-muted">
            {permissionReason}
          </p>
        ) : null}

        <form onSubmit={handleAdd} className="mb-4 flex flex-wrap items-end gap-2" noValidate>
          <div className="min-w-[220px] flex-1">
            <FormField label="Add transporter" htmlFor="transporter-new-name" error={addError ?? undefined}>
              <IconInput
                id="transporter-new-name"
                type="text"
                value={newName}
                maxLength={120}
                disabled={adding || !canManage}
                onChange={(event) => setNewName(event.target.value)}
                icon={<TruckIcon className="h-4 w-4" />}
                placeholder="Transporter name"
              />
            </FormField>
          </div>
          <Button
            type="submit"
            icon={<PlusIcon className="h-4 w-4 shrink-0" />}
            loading={adding}
            disabled={!canManage}
            disabledReason={!canManage ? permissionReason : undefined}
            aria-describedby={!canManage ? "transporters-permission-hint" : undefined}
          >
            Add transporter
          </Button>
        </form>

        {query.isLoading ? (
          <LoadingSkeleton label="Loading transporters…" />
        ) : query.isError ? (
          <QueryErrorState
            title="Couldn't load transporters"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        ) : transporters.length === 0 ? (
          <EmptyState
            title="No transporters yet"
            message={
              canManage
                ? "Add a transporter above to offer it when recording dispatches."
                : "Transporters added by an administrator will appear here."
            }
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-control border border-border bg-surface">
            {transporters.map((transporter) => {
              const editing = editingId === transporter.id;
              const busy = toggleId === transporter.id;
              return (
                <li key={transporter.id} className="flex flex-col gap-2 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {editing ? (
                      <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
                        <label htmlFor={`transporter-edit-${transporter.id}`} className="sr-only">
                          Transporter name
                        </label>
                        <input
                          id={`transporter-edit-${transporter.id}`}
                          type="text"
                          value={editName}
                          maxLength={120}
                          disabled={editSaving}
                          onChange={(event) => setEditName(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void saveEdit(transporter);
                            } else if (event.key === "Escape") {
                              cancelEdit();
                            }
                          }}
                          className={`${inputClass} max-w-xs`}
                        />
                        <Button
                          size="sm"
                          loading={editSaving}
                          disabled={!canManage}
                          disabledReason={!canManage ? permissionReason : undefined}
                          onClick={() => void saveEdit(transporter)}
                        >
                          Save name
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={editSaving}
                          onClick={cancelEdit}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 text-sm font-medium break-words text-ink">
                          {transporter.name}
                        </span>
                        <Badge tone={transporter.isActive ? "success" : "neutral"}>
                          {transporter.isActive ? "Active" : "Inactive"}
                        </Badge>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!canManage}
                            disabledReason={!canManage ? permissionReason : undefined}
                            aria-describedby={!canManage ? "transporters-permission-hint" : undefined}
                            onClick={() => startEdit(transporter)}
                          >
                            Rename
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={busy}
                            disabled={!canManage}
                            disabledReason={!canManage ? permissionReason : undefined}
                            aria-describedby={!canManage ? "transporters-permission-hint" : undefined}
                            onClick={() => void toggleActive(transporter)}
                          >
                            {transporter.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                  {editing && editError ? <FieldError>{editError}</FieldError> : null}
                  {rowError?.id === transporter.id ? <FieldError>{rowError.message}</FieldError> : null}
                </li>
              );
            })}
          </ul>
        )}
      </GlassCard>
    </div>
  );
}
