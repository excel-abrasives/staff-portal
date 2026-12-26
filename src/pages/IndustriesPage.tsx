import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiGet, apiPatch, apiPost, fetchAllPages, parseFieldErrors } from "../lib/api";
import { nullIfBlank, numberFromInput } from "../lib/format";
import { useConfirmAction } from "../lib/useConfirmAction";
import type { Industry, Paged, ProductListItem } from "../lib/types";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { ErrorBanner, FieldError } from "../components/ErrorBanner";
import { FormDrawer } from "../components/FormDrawer";
import { GlassCard } from "../components/GlassCard";
import { CheckboxField, FormField, IconInput, inputClass, textareaClass } from "../components/FormField";
import { EyeIcon, HashIcon, ImageIcon, PlusIcon, SaveIcon, SearchIcon, TrashIcon } from "../components/Icons";
import { ImagePreview, ImageUploadButton } from "../components/ImageInput";
import { PageHeader } from "../components/PageHeader";
import { PublicSitePreview } from "../components/PublicSitePreview";
import { IndustryPreview } from "../components/PublicPreviews";
import { usePreviewChrome } from "../lib/usePreviewChrome";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

const KNOWN_FIELDS = new Set(["slug", "name", "description", "image", "sortIndex", "productIds"]);

export function IndustriesPage() {
  const queryClient = useQueryClient();
  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; industry: Industry } | null>(null);

  const query = useQuery({
    queryKey: ["admin-industries"],
    queryFn: ({ signal }) => apiGet<Paged<Industry>>("/admin/industries", signal),
  });
  const productsQuery = useQuery({
    queryKey: ["admin-industries-products"],
    queryFn: ({ signal }) => fetchAllPages<ProductListItem>("/admin/products", signal),
  });

  const industries = query.data?.items ?? [];
  const products = productsQuery.data ?? [];

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-industries"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-product"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-industries-products"] });
  };

  const deleteIndustry = useConfirmAction<Industry>({
    action: async (industry) => {
      await apiDelete(`/admin/industries/${industry.id}`);
      await invalidate();
    },
    successMessage: "Industry deleted",
  });

  const productName = (id: string) => products.find((product) => product.id === id)?.name ?? id;

  const columns: Column<Industry>[] = [
    {
      key: "name",
      header: "Name",
      cell: (industry) => <span className="font-medium text-ink">{industry.name}</span>,
    },
    {
      key: "slug",
      header: "Slug",
      cell: (industry) => <span className="font-mono text-xs text-muted">{industry.slug}</span>,
    },
    {
      key: "products",
      header: "Linked products",
      cell: (industry) => (
        <span>
          <span className="font-medium">{industry.productIds.length}</span>
          {industry.productIds.length > 0 ? (
            <span className="block max-w-xs truncate text-xs text-muted">
              {industry.productIds.map(productName).join(", ")}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "sortIndex",
      header: "Sort",
      headerClassName: "text-right",
      className: "text-right tabular-nums",
      cell: (industry) => <span className="font-mono text-xs text-muted tabular-nums">{industry.sortIndex}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      cell: (industry) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={() => deleteIndustry.request(industry)}
        >
          Delete
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Industries"
        subtitle="Industries shown on the public site and linked to products."
        actions={
          <Button icon={<PlusIcon className="h-4 w-4 shrink-0" />} onClick={() => setDrawer({ mode: "create" })}>
            New industry
          </Button>
        }
      />

      {query.isLoading ? (
        <LoadingSkeleton label="Loading industries…" />
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load industries"
          error={query.error}
          permission="products.manage"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={industries}
          rowKey={(industry) => industry.id}
          caption="Industries"
          rowLabel={(industry) => `Edit industry ${industry.name}`}
          onRowClick={(industry) => setDrawer({ mode: "edit", industry })}
          minWidthClass="min-w-[640px]"
          empty={
            <EmptyState
              title="No industries yet"
              message="Create an industry and link the products that belong to it."
              action={
                <Button
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => setDrawer({ mode: "create" })}
                >
                  New industry
                </Button>
              }
            />
          }
        />
      )}

      {drawer ? (
        <IndustryDrawer
          key={drawer.mode === "edit" ? drawer.industry.id : "create"}
          industry={drawer.mode === "edit" ? drawer.industry : null}
          industriesCount={industries.length}
          products={products}
          productsLoading={productsQuery.isLoading}
          productsError={productsQuery.isError ? apiErrorMessage(productsQuery.error) : null}
          onRetryProducts={() => void productsQuery.refetch()}
          onClose={() => setDrawer(null)}
          onSaved={() => {
            void invalidate();
            setDrawer(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleteIndustry.target !== null}
        title={`Delete industry "${deleteIndustry.target?.name ?? ""}"?`}
        message="This removes the industry and its links to products. Products themselves are not deleted."
        confirmLabel="Delete industry"
        confirmText="DELETE"
        loading={deleteIndustry.loading}
        error={deleteIndustry.error}
        onCancel={deleteIndustry.cancel}
        onConfirm={() => void deleteIndustry.confirm()}
      />
    </div>
  );
}

function IndustryDrawer({
  industry,
  industriesCount,
  products,
  productsLoading,
  productsError,
  onRetryProducts,
  onClose,
  onSaved,
}: {
  industry: Industry | null;
  industriesCount: number;
  products: ProductListItem[];
  productsLoading: boolean;
  productsError: string | null;
  onRetryProducts: () => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const chrome = usePreviewChrome();
  const [name, setName] = useState(industry?.name ?? "");
  const [description, setDescription] = useState(industry?.description ?? "");
  const [image, setImage] = useState(industry?.image ?? "");
  const [imageMeta, setImageMeta] = useState<string | null>(null);
  const [sortIndexText, setSortIndexText] = useState(String(industry?.sortIndex ?? 0));
  const [productIds, setProductIds] = useState<string[]>(industry?.productIds ?? []);
  const [productFilter, setProductFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const filteredProducts = products.filter((product) => {
    const query = productFilter.trim().toLowerCase();
    if (!query) return true;
    return product.name.toLowerCase().includes(query) || product.slug.toLowerCase().includes(query);
  });

  const toggleProduct = (id: string, checked: boolean) => {
    setProductIds((previous) =>
      checked ? [...new Set([...previous, id])] : previous.filter((value) => value !== id),
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSaving(true);
    const payload = {
      name: name.trim(),
      description: description.trim(),
      image: nullIfBlank(image),
      sortIndex: numberFromInput(sortIndexText, 0),
      productIds,
    };
    try {
      if (industry) {
        await apiPatch<Industry>(`/admin/industries/${industry.id}`, payload);
        toast.show("Industry saved");
      } else {
        await apiPost<Industry>("/admin/industries", payload);
        toast.show("Industry created");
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

  const previewProductNames = productIds
    .map((id) => products.find((product) => product.id === id)?.name)
    .filter((value): value is string => Boolean(value));

  return (
    <>
      <FormDrawer
        title={industry ? "Edit industry" : "New industry"}
        onClose={onClose}
        formId="industry-form"
        onSubmit={handleSubmit}
        saving={saving}
        formError={formError}
        width="lg"
        submitLabel={industry ? "Save industry" : "Create industry"}
        submitIcon={
          industry ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />
        }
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
      <FormField label="Name" htmlFor="industry-name" required error={fieldErrors.name}>
        <input id="industry-name" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
      </FormField>
      {industry ? (
        <FormField
          label="URL slug"
          hint="Generated automatically from the name; stays unchanged when you rename."
        >
          <p className="rounded-control border border-border bg-surface-2 px-3 py-2 font-mono text-xs break-all text-muted">
            /industries#{industry.slug}
          </p>
        </FormField>
      ) : (
        <p className="text-xs leading-relaxed text-muted">
          The URL slug is created automatically from the name.
        </p>
      )}
      <FormField label="Description" htmlFor="industry-description" required error={fieldErrors.description}>
        <textarea
          id="industry-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className={textareaClass}
        />
      </FormField>
      <FormField label="Image" htmlFor="industry-image" error={fieldErrors.image}>
        <div className="flex flex-wrap items-start gap-3">
          <ImagePreview url={image} alt={name} className="h-20 w-28" />
          <div className="flex min-w-[200px] flex-1 flex-col gap-2">
            <IconInput
              id="industry-image"
              value={image}
              onChange={(event) => setImage(event.target.value)}
              placeholder="/media/products/… or /images/…"
              icon={<ImageIcon className="h-4 w-4" />}
            />
            <div className="flex flex-wrap items-start gap-3">
              <ImageUploadButton
                onUploaded={(result) => {
                  setImage(result.url);
                  setImageMeta(`${result.width}×${result.height} · ${result.key}`);
                }}
              />
              {imageMeta ? <p className="text-xs text-muted">Uploaded {imageMeta}</p> : null}
            </div>
          </div>
        </div>
      </FormField>
      <FormField label="Sort index" htmlFor="industry-sort" error={fieldErrors.sortIndex}>
        <IconInput
          id="industry-sort"
          type="number"
          value={sortIndexText}
          onChange={(event) => setSortIndexText(event.target.value)}
          icon={<HashIcon className="h-4 w-4" />}
        />
      </FormField>

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">Linked products</span>
          <span className="text-xs text-muted">{productIds.length} selected</span>
        </div>
        {fieldErrors.productIds ? (
          <FieldError className="mb-1">{fieldErrors.productIds}</FieldError>
        ) : null}
        <label htmlFor="industry-product-filter" className="sr-only">
          Filter products
        </label>
        <IconInput
          id="industry-product-filter"
          type="search"
          placeholder="Filter products by name or slug"
          value={productFilter}
          onChange={(event) => setProductFilter(event.target.value)}
          icon={<SearchIcon className="h-4 w-4" />}
          containerClassName="mb-2"
        />
        {productsLoading ? (
          <p className="text-xs text-muted">Loading products…</p>
        ) : productsError ? (
          <ErrorBanner
            className="text-xs"
            action={
              <Button variant="secondary" size="sm" onClick={onRetryProducts}>
                Retry
              </Button>
            }
          >
            Couldn&apos;t load products: {productsError}
          </ErrorBanner>
        ) : products.length === 0 ? (
          <p className="text-xs text-muted">No products exist yet.</p>
        ) : filteredProducts.length === 0 ? (
          <p className="text-xs text-muted">No products match “{productFilter}”.</p>
        ) : (
          <GlassCard as="div" tone="subtle" padding="sm" className="flex max-h-60 flex-col gap-2 overflow-y-auto">
            {filteredProducts.map((product) => (
              <CheckboxField
                key={product.id}
                label={product.name}
                hint={`/${product.slug}`}
                checked={productIds.includes(product.id)}
                onChange={(checked) => toggleProduct(product.id, checked)}
              />
            ))}
          </GlassCard>
        )}
      </div>
      </FormDrawer>

      {previewOpen ? (
        <PublicSitePreview
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={name.trim() || "New industry"}
          livePath={industry ? `/industries#${industry.slug}` : null}
          liveUnavailableNote={industry ? null : "Save the industry to open the live page."}
        >
          <IndustryPreview
            data={{ name, description, image, productNames: previewProductNames }}
            chrome={chrome}
            industriesCount={industriesCount}
          />
        </PublicSitePreview>
      ) : null}
    </>
  );
}
