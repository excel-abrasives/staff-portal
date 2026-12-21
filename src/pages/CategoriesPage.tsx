import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiGet, apiPatch, apiPost, parseFieldErrors } from "../lib/api";
import { numberFromInput } from "../lib/format";
import { useConfirmAction } from "../lib/useConfirmAction";
import type { Category, Paged } from "../lib/types";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { FormDrawer } from "../components/FormDrawer";
import { FormField, IconInput, inputClass, textareaClass } from "../components/FormField";
import { HashIcon, LinkIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

const KNOWN_FIELDS = new Set(["slug", "name", "short", "blurb", "sortIndex"]);

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; category: Category } | null>(null);

  const query = useQuery({
    queryKey: ["admin-categories"],
    queryFn: ({ signal }) => apiGet<Paged<Category>>("/admin/categories", signal),
  });

  const categories = query.data?.items ?? [];

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-categories"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-product"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-industries-products"] });
  };

  const deleteCategory = useConfirmAction<Category>({
    action: async (category) => {
      await apiDelete(`/admin/categories/${category.id}`);
      await invalidate();
    },
    successMessage: "Category deleted",
  });

  const columns: Column<Category>[] = [
    {
      key: "name",
      header: "Name",
      cell: (category) => <span className="font-medium text-ink">{category.name}</span>,
    },
    {
      key: "slug",
      header: "Slug",
      cell: (category) => <span className="font-mono text-xs text-muted">{category.slug}</span>,
    },
    { key: "short", header: "Short", cell: (category) => category.short },
    {
      key: "sortIndex",
      header: "Sort",
      headerClassName: "text-right",
      className: "text-right tabular-nums",
      cell: (category) => <span className="font-mono text-xs text-muted tabular-nums">{category.sortIndex}</span>,
    },
    {
      key: "productCount",
      header: "Products",
      headerClassName: "text-right",
      className: "text-right tabular-nums",
      cell: (category) => <span className="font-mono text-xs tabular-nums">{category.productCount}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      cell: (category) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={() => deleteCategory.request(category)}
        >
          Delete
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Categories"
        subtitle="Product categories shown on the public catalogue."
        actions={
          <Button icon={<PlusIcon className="h-4 w-4 shrink-0" />} onClick={() => setDrawer({ mode: "create" })}>
            New category
          </Button>
        }
      />

      {query.isLoading ? (
        <LoadingSkeleton label="Loading categories…" />
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load categories"
          error={query.error}
          permission="products.manage"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={categories}
          rowKey={(category) => category.id}
          caption="Categories"
          rowLabel={(category) => `Edit category ${category.name}`}
          onRowClick={(category) => setDrawer({ mode: "edit", category })}
          minWidthClass="min-w-[640px]"
          empty={
            <EmptyState
              title="No categories yet"
              message="Create a category before adding products."
              action={
                <Button
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => setDrawer({ mode: "create" })}
                >
                  New category
                </Button>
              }
            />
          }
        />
      )}

      {drawer ? (
        <CategoryDrawer
          key={drawer.mode === "edit" ? drawer.category.id : "create"}
          category={drawer.mode === "edit" ? drawer.category : null}
          onClose={() => setDrawer(null)}
          onSaved={() => {
            void invalidate();
            setDrawer(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleteCategory.target !== null}
        title={`Delete category "${deleteCategory.target?.name ?? ""}"?`}
        message="This permanently deletes the category. It can only be deleted when no products belong to it."
        confirmLabel="Delete category"
        confirmText="DELETE"
        loading={deleteCategory.loading}
        error={deleteCategory.error}
        onCancel={deleteCategory.cancel}
        onConfirm={() => void deleteCategory.confirm()}
      />
    </div>
  );
}

function CategoryDrawer({
  category,
  onClose,
  onSaved,
}: {
  category: Category | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [name, setName] = useState(category?.name ?? "");
  const [short, setShort] = useState(category?.short ?? "");
  const [blurb, setBlurb] = useState(category?.blurb ?? "");
  const [sortIndexText, setSortIndexText] = useState(String(category?.sortIndex ?? 0));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const slugChanged = category !== null && slug.trim() !== category.slug;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSaving(true);
    const payload = {
      slug: slug.trim(),
      name: name.trim(),
      short: short.trim(),
      blurb: blurb.trim(),
      sortIndex: numberFromInput(sortIndexText, 0),
    };
    try {
      if (category) {
        await apiPatch<Category>(`/admin/categories/${category.id}`, payload);
        toast.show("Category saved");
      } else {
        await apiPost<Category>("/admin/categories", payload);
        toast.show("Category created");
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
      title={category ? "Edit category" : "New category"}
      onClose={onClose}
      formId="category-form"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      submitLabel={category ? "Save category" : "Create category"}
      submitIcon={
        category ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />
      }
    >
      <FormField label="Name" htmlFor="category-name" required error={fieldErrors.name}>
        <input id="category-name" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
      </FormField>
      <FormField label="Slug" htmlFor="category-slug" required error={fieldErrors.slug}>
        <IconInput
          id="category-slug"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          icon={<LinkIcon className="h-4 w-4" />}
        />
        {slugChanged && category ? (
          <p className="mt-1 text-xs font-medium text-warning">
            Changing the slug creates a 301 redirect from /products?category={category.slug} to /products?category=
            {slug.trim() || "…"}.
          </p>
        ) : null}
      </FormField>
      <FormField label="Short name" htmlFor="category-short" required error={fieldErrors.short}>
        <input id="category-short" value={short} onChange={(event) => setShort(event.target.value)} className={inputClass} />
      </FormField>
      <FormField label="Blurb" htmlFor="category-blurb" required error={fieldErrors.blurb}>
        <textarea id="category-blurb" value={blurb} onChange={(event) => setBlurb(event.target.value)} className={textareaClass} />
      </FormField>
      <FormField label="Sort index" htmlFor="category-sort" error={fieldErrors.sortIndex}>
        <IconInput
          id="category-sort"
          type="number"
          value={sortIndexText}
          onChange={(event) => setSortIndexText(event.target.value)}
          icon={<HashIcon className="h-4 w-4" />}
        />
      </FormField>
    </FormDrawer>
  );
}
