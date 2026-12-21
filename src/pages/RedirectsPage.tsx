import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiGet, apiPatch, apiPost, parseFieldErrors } from "../lib/api";
import { formatIST, nullIfBlank } from "../lib/format";
import { useConfirmAction } from "../lib/useConfirmAction";
import type { Paged, RedirectRow } from "../lib/types";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { FormDrawer } from "../components/FormDrawer";
import { FormField, IconInput, inputClass, selectClass } from "../components/FormField";
import { LinkIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

const KNOWN_FIELDS = new Set(["fromPath", "toPath", "statusCode", "note"]);
const STATUS_CODES = [301, 302, 307, 308];

export function RedirectsPage() {
  const queryClient = useQueryClient();
  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; redirect: RedirectRow } | null>(null);

  const query = useQuery({
    queryKey: ["admin-redirects"],
    queryFn: ({ signal }) => apiGet<Paged<RedirectRow>>("/admin/redirects", signal),
  });

  const redirects = query.data?.items ?? [];

  const deleteRedirect = useConfirmAction<RedirectRow>({
    action: async (redirect) => {
      await apiDelete(`/admin/redirects/${redirect.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-redirects"] });
    },
    successMessage: "Redirect deleted",
  });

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
          onClick={() => deleteRedirect.request(redirect)}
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
        open={deleteRedirect.target !== null}
        title={`Delete redirect "${deleteRedirect.target?.fromPath ?? ""}"?`}
        message="Visitors requesting this path will no longer be redirected."
        confirmLabel="Delete redirect"
        confirmText="DELETE"
        loading={deleteRedirect.loading}
        error={deleteRedirect.error}
        onCancel={deleteRedirect.cancel}
        onConfirm={() => void deleteRedirect.confirm()}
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
      const parsed = parseFieldErrors(err, KNOWN_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title={redirect ? "Edit redirect" : "New redirect"}
      onClose={onClose}
      formId="redirect-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel={redirect ? "Save redirect" : "Create redirect"}
      submitIcon={redirect ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />}
    >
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
    </FormDrawer>
  );
}
