import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiFieldErrors, apiGet, apiPatch, apiPost } from "../lib/api";
import { formatIST, nullIfBlank } from "../lib/format";
import type { PageRow, Paged } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { Drawer } from "../components/Drawer";
import { CheckboxField, FormField, IconInput, inputClass, textareaClass } from "../components/FormField";
import { LinkIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

const KNOWN_FIELDS = new Set(["slug", "title", "body", "seoTitle", "seoDescription", "isPublished"]);

export function PagesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; page: PageRow } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PageRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const query = useQuery({
    queryKey: ["admin-pages"],
    queryFn: () => apiGet<Paged<PageRow>>("/admin/pages"),
  });

  const pages = query.data?.items ?? [];

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiDelete(`/admin/pages/${deleteTarget.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-pages"] });
      toast.show("Page deleted");
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(apiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<PageRow>[] = [
    {
      key: "title",
      header: "Title",
      cell: (page) => <span className="font-medium text-ink">{page.title}</span>,
    },
    {
      key: "slug",
      header: "Slug",
      cell: (page) => <span className="font-mono text-xs text-muted">/{page.slug}</span>,
    },
    {
      key: "isPublished",
      header: "Status",
      cell: (page) => (
        <Badge tone={page.isPublished ? "success" : "neutral"}>
          {page.isPublished ? "Published" : "Draft"}
        </Badge>
      ),
    },
    {
      key: "updatedAt",
      header: "Updated",
      className: "whitespace-nowrap text-muted",
      cell: (page) => <span className="whitespace-nowrap font-mono text-xs text-muted tabular-nums">{formatIST(page.updatedAt)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      cell: (page) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={() => {
            setDeleteError(null);
            setDeleteTarget(page);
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
        title="Pages"
        subtitle="Static content pages for the public website."
        actions={
          <Button icon={<PlusIcon className="h-4 w-4 shrink-0" />} onClick={() => setDrawer({ mode: "create" })}>
            New page
          </Button>
        }
      />

      {query.isLoading ? (
        <LoadingSkeleton label="Loading pages…" />
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load pages"
          error={query.error}
          permission="products.manage"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={pages}
          rowKey={(page) => page.id}
          caption="Pages"
          rowLabel={(page) => `Edit page ${page.title}`}
          onRowClick={(page) => setDrawer({ mode: "edit", page })}
          minWidthClass="min-w-[620px]"
          empty={
            <EmptyState
              title="No pages yet"
              message="Create a page such as About or Terms and publish it to the website."
              action={
                <Button
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => setDrawer({ mode: "create" })}
                >
                  New page
                </Button>
              }
            />
          }
        />
      )}

      {drawer ? (
        <PageDrawer
          key={drawer.mode === "edit" ? drawer.page.id : "create"}
          page={drawer.mode === "edit" ? drawer.page : null}
          onClose={() => setDrawer(null)}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["admin-pages"] });
            setDrawer(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete page "${deleteTarget?.title ?? ""}"?`}
        message="This permanently deletes the page from the website. Existing redirects pointing to it are not changed."
        confirmLabel="Delete page"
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

function PageDrawer({
  page,
  onClose,
  onSaved,
}: {
  page: PageRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [slug, setSlug] = useState(page?.slug ?? "");
  const [title, setTitle] = useState(page?.title ?? "");
  const [body, setBody] = useState(page?.body ?? "");
  const [seoTitle, setSeoTitle] = useState(page?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(page?.seoDescription ?? "");
  const [isPublished, setIsPublished] = useState(page?.isPublished ?? false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const slugChanged = page !== null && slug.trim() !== page.slug;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSaving(true);
    const payload = {
      slug: slug.trim(),
      title: title.trim(),
      body,
      seoTitle: nullIfBlank(seoTitle),
      seoDescription: nullIfBlank(seoDescription),
      isPublished,
    };
    try {
      if (page) {
        await apiPatch<PageRow>(`/admin/pages/${page.id}`, payload);
        toast.show("Page saved");
      } else {
        await apiPost<PageRow>("/admin/pages", payload);
        toast.show("Page created");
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
      width="xl"
      title={page ? "Edit page" : "New page"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="page-form"
            loading={saving}
            icon={page ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />}
          >
            {page ? "Save page" : "Create page"}
          </Button>
        </>
      }
    >
      <form id="page-form" onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        {formError ? (
          <p role="alert" className="border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Title" htmlFor="page-title" required error={fieldErrors.title}>
            <input id="page-title" value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
          </FormField>
          <FormField label="Slug" htmlFor="page-slug" required error={fieldErrors.slug}>
            <IconInput
              id="page-slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              icon={<LinkIcon className="h-4 w-4" />}
            />
            {slugChanged && page ? (
              <p className="mt-1 text-xs font-medium text-warning">
                Changing the slug creates a 301 redirect from /pages/{page.slug} to /pages/{slug.trim() || "…"}.
              </p>
            ) : null}
          </FormField>
        </div>
        <FormField label="Body" htmlFor="page-body" required hint="Markdown/plain text content." error={fieldErrors.body}>
          <textarea
            id="page-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className={`${textareaClass} min-h-56 font-mono text-xs`}
          />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="SEO title" htmlFor="page-seo-title" error={fieldErrors.seoTitle}>
            <input
              id="page-seo-title"
              value={seoTitle}
              onChange={(event) => setSeoTitle(event.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label="SEO description" htmlFor="page-seo-description" error={fieldErrors.seoDescription}>
            <textarea
              id="page-seo-description"
              value={seoDescription}
              onChange={(event) => setSeoDescription(event.target.value)}
              className={textareaClass}
            />
          </FormField>
        </div>
        <CheckboxField
          label="Published"
          hint="Published pages are available on the public website."
          checked={isPublished}
          onChange={setIsPublished}
        />
      </form>
    </Drawer>
  );
}
