import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiGet, apiPatch, apiPost, parseFieldErrors } from "../lib/api";
import { formatIST, nullIfBlank } from "../lib/format";
import { useConfirmAction } from "../lib/useConfirmAction";
import type { PageRow, Paged } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { FormDrawer } from "../components/FormDrawer";
import { CheckboxField, FormField, IconInput, inputClass, textareaClass } from "../components/FormField";
import { EyeIcon, LinkIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { PublicSitePreview } from "../components/PublicSitePreview";
import { PagePreview } from "../components/PublicPreviews";
import { usePreviewChrome } from "../lib/usePreviewChrome";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

const KNOWN_FIELDS = new Set(["slug", "title", "body", "seoTitle", "seoDescription", "isPublished"]);

export function PagesPage() {
  const queryClient = useQueryClient();
  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; page: PageRow } | null>(null);

  const query = useQuery({
    queryKey: ["admin-pages"],
    queryFn: ({ signal }) => apiGet<Paged<PageRow>>("/admin/pages", signal),
  });

  const pages = query.data?.items ?? [];

  const deletePage = useConfirmAction<PageRow>({
    action: async (page) => {
      await apiDelete(`/admin/pages/${page.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-pages"] });
    },
    successMessage: "Page deleted",
  });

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
          onClick={() => deletePage.request(page)}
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
        open={deletePage.target !== null}
        title={`Delete page "${deletePage.target?.title ?? ""}"?`}
        message="This permanently deletes the page from the website. Existing redirects pointing to it are not changed."
        confirmLabel="Delete page"
        confirmText="DELETE"
        loading={deletePage.loading}
        error={deletePage.error}
        onCancel={deletePage.cancel}
        onConfirm={() => void deletePage.confirm()}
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
  const [previewOpen, setPreviewOpen] = useState(false);
  const chrome = usePreviewChrome();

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
      const parsed = parseFieldErrors(err, KNOWN_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <FormDrawer
        title={page ? "Edit page" : "New page"}
        onClose={onClose}
        formId="page-form"
        onSubmit={handleSubmit}
        saving={saving}
        formError={formError}
        width="xl"
        submitLabel={page ? "Save page" : "Create page"}
        submitIcon={page ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />}
        footerExtra={
          <Button
            variant="secondary"
            icon={<EyeIcon className="h-4 w-4 shrink-0" />}
            onClick={() => setPreviewOpen(true)}
          >
            Preview
          </Button>
        }
      >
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
      </FormDrawer>

      {previewOpen ? (
        <PublicSitePreview
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={title.trim() || "New page"}
          livePath={page && page.isPublished ? `/pages/${page.slug}` : null}
          liveUnavailableNote={
            page
              ? page.isPublished
                ? null
                : "Draft — turn on “Published” and save to get a live page."
              : "Save the page to open the live page."
          }
        >
          <PagePreview data={{ title, body, isPublished }} chrome={chrome} />
        </PublicSitePreview>
      ) : null}
    </>
  );
}
