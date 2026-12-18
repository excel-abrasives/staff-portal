import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiFieldErrors, apiGet, apiPatch, apiPost } from "../lib/api";
import { formatIST, nullIfBlank } from "../lib/format";
import type { Paged, RedirectRow } from "../lib/types";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { Drawer } from "../components/Drawer";
import { FormField, IconInput, inputClass, selectClass } from "../components/FormField";
import { LinkIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

const KNOWN_FIELDS = new Set(["fromPath", "toPath", "statusCode", "note"]);
const STATUS_CODES = [301, 302, 307, 308];

export function RedirectsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; redirect: RedirectRow } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RedirectRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const query = useQuery({
    queryKey: ["admin-redirects"],
    queryFn: () => apiGet<Paged<RedirectRow>>("/admin/redirects"),
  });

  const redirects = query.data?.items ?? [];

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiDelete(`/admin/redirects/${deleteTarget.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-redirects"] });
      toast.show("Redirect deleted");
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(apiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<RedirectRow>[] = [
    {
      key: "fromPath",
      header: "From path",
      cell: (redirect) => <span className="font-mono text-xs text-ink">{redirect.fromPath}</span>,
    },
    {
      key: "toPath",
      header: "To path",
      cell: (redirect) => <span className="font-mono text-xs text-ink">{redirect.toPath}</span>,
    },
    {
      key: "statusCode",
      header: "Code",
      cell: (redirect) => <span className="font-mono text-xs">{redirect.statusCode}</span>,
    },
    { key: "note", header: "Note", cell: (redirect) => <span className="text-muted">{redirect.note || "—"}</span> },
    {
      key: "createdAt",
      header: "Created",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (redirect) => formatIST(redirect.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      cell: (redirect) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={() => {
            setDeleteError(null);
            setDeleteTarget(redirect);
          }}
        >
          Delete
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Redirects"
        subtitle="URL redirects checked by the public site when a page would otherwise be missing. Product, page and category slug changes add redirects automatically."
        actions={
          <Button icon={<PlusIcon className="h-4 w-4 shrink-0" />} onClick={() => setDrawer({ mode: "create" })}>
            New redirect
          </Button>
        }
      />

      {query.isLoading ? (
        <LoadingSkeleton label="Loading redirects…" />
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load redirects"
          error={query.error}
          permission="products.manage"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={redirects}
          rowKey={(redirect) => redirect.id}
          caption="Redirects"
          rowLabel={(redirect) => `Edit redirect ${redirect.fromPath}`}
          onRowClick={(redirect) => setDrawer({ mode: "edit", redirect })}
          minWidthClass="min-w-[780px]"
          empty={
            <EmptyState
              title="No redirects yet"
              message="Create a redirect when an old URL should send visitors to a new page."
              action={
                <Button
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => setDrawer({ mode: "create" })}
                >
                  New redirect
                </Button>
              }
            />
          }
        />
      )}

      {drawer ? (
        <RedirectDrawer
          key={drawer.mode === "edit" ? drawer.redirect.id : "create"}
          redirect={drawer.mode === "edit" ? drawer.redirect : null}
          onClose={() => setDrawer(null)}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["admin-redirects"] });
            setDrawer(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete redirect "${deleteTarget?.fromPath ?? ""}"?`}
        message="Visitors requesting this path will no longer be redirected."
        confirmLabel="Delete redirect"
        confirmText="DELETE"
        loading={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

function RedirectDrawer({
  redirect,
  onClose,
  onSaved,
}: {
  redirect: RedirectRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [fromPath, setFromPath] = useState(redirect?.fromPath ?? "");
  const [toPath, setToPath] = useState(redirect?.toPath ?? "");
  const [statusCode, setStatusCode] = useState(String(redirect?.statusCode ?? 301));
  const [note, setNote] = useState(redirect?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    const localErrors: Record<string, string> = {};
    if (!fromPath.trim().startsWith("/")) localErrors.fromPath = "From path must start with /";
    if (!toPath.trim()) localErrors.toPath = "To path is required";
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }
    setSaving(true);
    const payload = {
      fromPath: fromPath.trim(),
      toPath: toPath.trim(),
      statusCode: Number(statusCode),
      note: nullIfBlank(note),
    };
    try {
      if (redirect) {
        await apiPatch<RedirectRow>(`/admin/redirects/${redirect.id}`, payload);
        toast.show("Redirect saved");
      } else {
        await apiPost<RedirectRow>("/admin/redirects", payload);
        toast.show("Redirect created");
      }
      onSaved();
    } catch (err) {
      const details = apiFieldErrors(err);
      const mapped: Record<string, string> = {};
      const other: string[] = [];
      for (const [key, message] of Object.entries(details)) {
        const root = key.split(".")[0] ?? key;
        if (KNOWN_FIELDS.has(root)) mapped[root] = message;
        else other.push(`${key}: ${message}`);
      }
      setFieldErrors(mapped);
      if (other.length > 0 || Object.keys(mapped).length === 0) {
        setFormError(other.length > 0 ? `${apiErrorMessage(err)} — ${other.join("; ")}` : apiErrorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={redirect ? "Edit redirect" : "New redirect"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="redirect-form"
            loading={saving}
            icon={redirect ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />}
          >
            {redirect ? "Save redirect" : "Create redirect"}
          </Button>
        </>
      }
    >
      <form id="redirect-form" onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        {formError ? (
          <p role="alert" className="border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <FormField label="From path" htmlFor="redirect-from" required hint="Must start with /, e.g. /old-page." error={fieldErrors.fromPath}>
          <IconInput
            id="redirect-from"
            value={fromPath}
            onChange={(event) => setFromPath(event.target.value)}
            placeholder="/old-page"
            icon={<LinkIcon className="h-4 w-4" />}
          />
        </FormField>
        <FormField label="To path" htmlFor="redirect-to" required hint="e.g. /new-page or https://…" error={fieldErrors.toPath}>
          <IconInput
            id="redirect-to"
            value={toPath}
            onChange={(event) => setToPath(event.target.value)}
            placeholder="/new-page"
            icon={<LinkIcon className="h-4 w-4" />}
          />
        </FormField>
        <FormField label="Status code" htmlFor="redirect-status" required error={fieldErrors.statusCode}>
          <select
            id="redirect-status"
            value={statusCode}
            onChange={(event) => setStatusCode(event.target.value)}
            className={selectClass}
          >
            {STATUS_CODES.map((code) => (
              <option key={code} value={String(code)}>
                {code} {code === 301 ? "Moved permanently" : code === 302 ? "Found (temporary)" : code === 307 ? "Temporary redirect" : "Permanent redirect"}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Note" htmlFor="redirect-note" error={fieldErrors.note}>
          <input id="redirect-note" value={note} onChange={(event) => setNote(event.target.value)} className={inputClass} />
        </FormField>
      </form>
    </Drawer>
  );
}
