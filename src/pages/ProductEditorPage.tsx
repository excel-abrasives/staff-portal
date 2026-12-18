import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiFieldErrors, apiGet, apiPatch, apiPost } from "../lib/api";
import { formatIST, linesFromText, nullIfBlank, numberFromInput, textFromLines } from "../lib/format";
import type {
  AdminProductDetail,
  Category,
  Fact,
  Industry,
  Paged,
  ProductImage,
  Variant,
} from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { FormField, CheckboxField, IconInput, inputClass, selectClass, textareaClass } from "../components/FormField";
import { HashIcon, ImageIcon, LinkIcon, MinusIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { ImagePreview, ImageUploadButton } from "../components/ImageInput";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";
import { VariantDrawer } from "../components/VariantEditor";

const KNOWN_FIELDS = new Set([
  "name",
  "slug",
  "categoryId",
  "tagline",
  "summary",
  "intro",
  "highlights",
  "facts",
  "applications",
  "image",
  "imageTone",
  "altImage",
  "closeNote",
  "seoTitle",
  "seoDescription",
  "sortIndex",
  "onSite",
  "industryIds",
  "images",
]);

export function ProductEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;

  const categoriesQuery = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => apiGet<Paged<Category>>("/admin/categories"),
  });
  const industriesQuery = useQuery({
    queryKey: ["admin-industries"],
    queryFn: () => apiGet<Paged<Industry>>("/admin/industries"),
  });
  const productQuery = useQuery({
    queryKey: ["admin-product", id],
    queryFn: () => apiGet<AdminProductDetail>(`/admin/products/${id}`),
    enabled: !isNew,
  });

  if (isNew) {
    if (categoriesQuery.isLoading || industriesQuery.isLoading) {
      return (
        <div>
          <PageHeader
            title="New product"
            subtitle="Create the product basics, then add variants and specifications."
            backTo={{ to: "/products", label: "Products" }}
          />
          <LoadingSkeleton label="Loading product editor…" />
        </div>
      );
    }
  } else if (categoriesQuery.isLoading || industriesQuery.isLoading || productQuery.isLoading) {
    return (
      <div>
        <PageHeader title="Edit product" backTo={{ to: "/products", label: "Products" }} />
        <LoadingSkeleton label="Loading product…" />
      </div>
    );
  }

  const loadError = categoriesQuery.error ?? industriesQuery.error ?? (!isNew ? productQuery.error : null);
  if (loadError && !(isNew === false && !productQuery.data && productQuery.error === null)) {
    // Product 404 gets its own message below; other load errors show retry.
    const status = (loadError as { status?: number }).status;
    if (!(status === 404 && !isNew)) {
      return (
        <div>
          <PageHeader title={isNew ? "New product" : "Edit product"} backTo={{ to: "/products", label: "Products" }} />
          <QueryErrorState
            title="Couldn't load the product editor"
            error={loadError}
            permission="products.manage"
            onRetry={() => {
              void categoriesQuery.refetch();
              void industriesQuery.refetch();
              if (!isNew) void productQuery.refetch();
            }}
          />
        </div>
      );
    }
  }

  if (!isNew && !productQuery.data) {
    return (
      <div>
        <PageHeader title="Edit product" backTo={{ to: "/products", label: "Products" }} />
        <ErrorState
          title="Product not found"
          message="This product does not exist or may have been deleted. Go back to the products list to pick another."
          onRetry={() => void productQuery.refetch()}
          retryLabel="Try again"
        />
      </div>
    );
  }

  const product = isNew ? null : (productQuery.data ?? null);
  const categories = categoriesQuery.data?.items ?? [];
  const industries = industriesQuery.data?.items ?? [];

  return (
    <ProductEditor
      key={product ? `${product.id}:${product.updatedAt}` : "new"}
      product={product}
      categories={categories}
      industries={industries}
    />
  );
}

function ProductEditor({
  product,
  categories,
  industries,
}: {
  product: AdminProductDetail | null;
  categories: Category[];
  industries: Industry[];
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [categoryId, setCategoryId] = useState(product?.category.id ?? categories[0]?.id ?? "");
  const [tagline, setTagline] = useState(product?.tagline ?? "");
  const [summary, setSummary] = useState(product?.summary ?? "");
  const [introText, setIntroText] = useState(textFromLines(product?.intro));
  const [highlightsText, setHighlightsText] = useState(textFromLines(product?.highlights));
  const [applicationsText, setApplicationsText] = useState(textFromLines(product?.applications));
  const [facts, setFacts] = useState<Fact[]>(() => (product?.facts ?? []).map((fact) => ({ ...fact })));
  const [image, setImage] = useState(product?.image ?? "");
  const [imageTone, setImageTone] = useState(product?.imageTone ?? "");
  const [altImage, setAltImage] = useState(product?.altImage ?? "");
  const [closeNote, setCloseNote] = useState(product?.closeNote ?? "");
  const [seoTitle, setSeoTitle] = useState(product?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(product?.seoDescription ?? "");
  const [sortIndexText, setSortIndexText] = useState(String(product?.sortIndex ?? 0));
  const [onSite, setOnSite] = useState(product?.onSite ?? true);
  const [industryIds, setIndustryIds] = useState<string[]>(() =>
    product
      ? product.industries
          .map((entry) => industries.find((candidate) => candidate.slug === entry.slug)?.id)
          .filter((value): value is string => Boolean(value))
      : [],
  );
  const [images, setImages] = useState<{ url: string; alt: string; sortIndex: string }[]>(() =>
    (product?.images ?? []).map((item) => ({
      url: item.url,
      alt: item.alt ?? "",
      sortIndex: String(item.sortIndex),
    })),
  );
  const [uploadMeta, setUploadMeta] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [variantDrawer, setVariantDrawer] = useState<
    { mode: "new" } | { mode: "edit"; variantId: string } | null
  >(null);
  const [variantToDelete, setVariantToDelete] = useState<Variant | null>(null);
  const [variantDeleteError, setVariantDeleteError] = useState<string | null>(null);
  const [deletingVariant, setDeletingVariant] = useState(false);

  const slugChanged = product !== null && slug.trim() !== product.slug;
  const noCategories = categories.length === 0;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSummaryError(null);
    if (!categoryId) {
      setFieldErrors({ categoryId: "Choose a category" });
      setSummaryError("Please fix the highlighted fields.");
      return;
    }
    const cleanFacts = facts
      .map((fact) => ({ label: fact.label.trim(), value: fact.value.trim() }))
      .filter((fact) => fact.label !== "" || fact.value !== "");
    const cleanImages: ProductImage[] = images
      .filter((item) => item.url.trim() !== "")
      .map((item, index) => ({
        url: item.url.trim(),
        alt: nullIfBlank(item.alt),
        sortIndex: numberFromInput(item.sortIndex, index),
      }));
    const payload = {
      slug: slug.trim(),
      categoryId,
      name: name.trim(),
      tagline: tagline.trim(),
      summary: summary.trim(),
      intro: linesFromText(introText),
      highlights: linesFromText(highlightsText),
      facts: cleanFacts,
      applications: linesFromText(applicationsText),
      image: image.trim(),
      imageTone: imageTone === "" ? null : imageTone,
      altImage: nullIfBlank(altImage),
      closeNote: nullIfBlank(closeNote),
      seoTitle: nullIfBlank(seoTitle),
      seoDescription: nullIfBlank(seoDescription),
      sortIndex: numberFromInput(sortIndexText, 0),
      onSite,
      industryIds,
      images: cleanImages,
    };

    setSaving(true);
    try {
      if (product) {
        const updated = await apiPatch<AdminProductDetail>(`/admin/products/${product.id}`, payload);
        queryClient.setQueryData(["admin-product", product.id], updated);
        await queryClient.invalidateQueries({ queryKey: ["admin-products"] });
        await queryClient.invalidateQueries({ queryKey: ["admin-industries"] });
        await queryClient.invalidateQueries({ queryKey: ["admin-product", product.id] });
        toast.show("Product saved");
      } else {
        const created = await apiPost<AdminProductDetail>("/admin/products", { ...payload, variants: [] });
        queryClient.setQueryData(["admin-product", created.id], created);
        await queryClient.invalidateQueries({ queryKey: ["admin-products"] });
        await queryClient.invalidateQueries({ queryKey: ["admin-industries"] });
        toast.show("Product created — add variants below");
        navigate(`/products/${created.id}`, { replace: true });
      }
    } catch (err) {
      const details = apiFieldErrors(err);
      const mapped: Record<string, string> = {};
      const other: string[] = [];
      for (const [key, message] of Object.entries(details)) {
        const root = key.split(".")[0] ?? key;
        if (KNOWN_FIELDS.has(root)) mapped[root] = key === root ? message : `${key}: ${message}`;
        else other.push(`${key === "_root" ? "" : `${key}: `}${message}`);
      }
      setFieldErrors(mapped);
      if (other.length > 0 || Object.keys(mapped).length === 0) {
        const base = apiErrorMessage(err);
        setSummaryError(other.length > 0 ? `${base} — ${other.join("; ")}` : base);
      } else {
        setSummaryError("Please fix the highlighted fields.");
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteProduct = async () => {
    if (!product) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiDelete(`/admin/products/${product.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-industries"] });
      toast.show("Product deleted");
      navigate("/products", { replace: true });
    } catch (err) {
      setDeleteError(apiErrorMessage(err));
      setDeleting(false);
    }
  };

  const confirmDeleteVariant = async () => {
    if (!product || !variantToDelete) return;
    setDeletingVariant(true);
    setVariantDeleteError(null);
    try {
      await apiDelete(`/admin/variants/${variantToDelete.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-product", product.id] });
      toast.show("Variant deleted");
      setVariantToDelete(null);
    } catch (err) {
      setVariantDeleteError(apiErrorMessage(err));
    } finally {
      setDeletingVariant(false);
    }
  };

  const editingVariant =
    variantDrawer?.mode === "edit" && product
      ? product.variants.find((variant) => variant.id === variantDrawer.variantId) ?? null
      : null;

  const toggleIndustry = (industryId: string, checked: boolean) => {
    setIndustryIds((previous) =>
      checked ? [...new Set([...previous, industryId])] : previous.filter((value) => value !== industryId),
    );
  };

  return (
    <div>
      <PageHeader
        title={product ? `Edit: ${product.name}` : "New product"}
        subtitle={
          product
            ? `Slug /${product.slug} · Last updated ${formatIST(product.updatedAt)}`
            : "Create the product basics, then add variants and specifications."
        }
        backTo={{ to: "/products", label: "Products" }}
        actions={
          <>
            {product ? (
              <Button
                variant="secondary"
                className="border-danger/30 text-danger"
                icon={<TrashIcon className="h-4 w-4 shrink-0" />}
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
              >
                Delete product
              </Button>
            ) : null}
            <Button
              type="submit"
              form="product-form"
              loading={saving}
              icon={<SaveIcon className="h-4 w-4 shrink-0" />}
              disabled={noCategories}
              disabledReason={noCategories ? "Create a category before saving a product" : undefined}
            >
              {product ? "Save changes" : "Create product"}
            </Button>
          </>
        }
      />

      {noCategories ? (
        <div className="mb-4 border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-sm text-ink">
          No categories exist yet.{" "}
          <Link to="/categories" className="font-semibold text-ink underline decoration-signal-ink decoration-2 underline-offset-2 hover:decoration-ink">
            Create a category
          </Link>{" "}
          before adding a product.
        </div>
      ) : null}

      {summaryError ? (
        <div role="alert" className="mb-4 border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {summaryError}
        </div>
      ) : null}

      <form id="product-form" onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        <section className="border border-border bg-surface p-4 sm:p-5">
          <h2 className="mb-4 border-b border-border pb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">Basics</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Name" htmlFor="product-name" required error={fieldErrors.name}>
              <input
                id="product-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
              />
            </FormField>
            <FormField label="Slug" htmlFor="product-slug" required error={fieldErrors.slug}>
              <IconInput
                id="product-slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                placeholder="single-pass-honing-tools"
                icon={<LinkIcon className="h-4 w-4" />}
              />
              {slugChanged && product ? (
                <p className="mt-1 text-xs font-medium text-warning">
                  Changing the slug creates a 301 redirect from /products/{product.slug} to /products/
                  {slug.trim() || "…"}.
                </p>
              ) : null}
            </FormField>
            <FormField label="Category" htmlFor="product-category" required error={fieldErrors.categoryId}>
              <select
                id="product-category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className={selectClass}
                disabled={noCategories}
              >
                {noCategories ? <option value="">No categories available</option> : null}
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Sort index" htmlFor="product-sort" error={fieldErrors.sortIndex}>
              <IconInput
                id="product-sort"
                type="number"
                value={sortIndexText}
                onChange={(event) => setSortIndexText(event.target.value)}
                icon={<HashIcon className="h-4 w-4" />}
              />
            </FormField>
            <FormField label="Tagline" htmlFor="product-tagline" required className="sm:col-span-2" error={fieldErrors.tagline}>
              <input
                id="product-tagline"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                className={inputClass}
              />
            </FormField>
            <FormField label="Summary" htmlFor="product-summary" required className="sm:col-span-2" error={fieldErrors.summary}>
              <textarea
                id="product-summary"
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                className={textareaClass}
              />
            </FormField>
            <div className="sm:col-span-2">
              <CheckboxField
                label="Show on public website (onSite)"
                hint="Unchecked hides the product from the public site; it stays available to sales."
                checked={onSite}
                onChange={setOnSite}
              />
            </div>
          </div>
        </section>

        <section className="border border-border bg-surface p-4 sm:p-5">
          <h2 className="mb-4 border-b border-border pb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">Content</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Intro"
              htmlFor="product-intro"
              hint="One paragraph per line."
              className="sm:col-span-2"
              error={fieldErrors.intro}
            >
              <textarea
                id="product-intro"
                value={introText}
                onChange={(event) => setIntroText(event.target.value)}
                className={`${textareaClass} min-h-32`}
              />
            </FormField>
            <FormField
              label="Highlights"
              htmlFor="product-highlights"
              hint="One highlight per line."
              error={fieldErrors.highlights}
            >
              <textarea
                id="product-highlights"
                value={highlightsText}
                onChange={(event) => setHighlightsText(event.target.value)}
                className={textareaClass}
              />
            </FormField>
            <FormField
              label="Applications"
              htmlFor="product-applications"
              hint="One application per line."
              error={fieldErrors.applications}
            >
              <textarea
                id="product-applications"
                value={applicationsText}
                onChange={(event) => setApplicationsText(event.target.value)}
                className={textareaClass}
              />
            </FormField>
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Facts</span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => setFacts((previous) => [...previous, { label: "", value: "" }])}
                >
                  Add fact
                </Button>
              </div>
              {fieldErrors.facts ? (
                <p role="alert" className="mb-1 text-xs font-medium text-danger">
                  {fieldErrors.facts}
                </p>
              ) : null}
              {facts.length === 0 ? (
                <p className="text-xs text-muted">No facts yet. Facts appear as short label/value pairs.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {facts.map((fact, index) => (
                    <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
                      <div>
                        <label htmlFor={`fact-label-${index}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                          Label
                        </label>
                        <input
                          id={`fact-label-${index}`}
                          value={fact.label}
                          onChange={(event) =>
                            setFacts((previous) =>
                              previous.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, label: event.target.value } : item,
                              ),
                            )
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`fact-value-${index}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                          Value
                        </label>
                        <input
                          id={`fact-value-${index}`}
                          value={fact.value}
                          onChange={(event) =>
                            setFacts((previous) =>
                              previous.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, value: event.target.value } : item,
                              ),
                            )
                          }
                          className={inputClass}
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-danger"
                        icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
                        onClick={() => setFacts((previous) => previous.filter((_, itemIndex) => itemIndex !== index))}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <FormField label="Close note" htmlFor="product-close-note" className="sm:col-span-2" error={fieldErrors.closeNote}>
              <textarea
                id="product-close-note"
                value={closeNote}
                onChange={(event) => setCloseNote(event.target.value)}
                className={textareaClass}
              />
            </FormField>
          </div>
        </section>

        <section className="border border-border bg-surface p-4 sm:p-5">
          <h2 className="mb-4 border-b border-border pb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">Images</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Main image" htmlFor="product-image" required className="sm:col-span-2" error={fieldErrors.image}>
              <div className="flex flex-wrap items-start gap-3">
                <ImagePreview url={image} alt={name} className="h-24 w-36" />
                <div className="flex min-w-[220px] flex-1 flex-col gap-2">
                  <IconInput
                    id="product-image"
                    value={image}
                    onChange={(event) => setImage(event.target.value)}
                    placeholder="/images/products/… or /media/products/…"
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
            <FormField label="Image tone" htmlFor="product-image-tone" error={fieldErrors.imageTone}>
              <select
                id="product-image-tone"
                value={imageTone}
                onChange={(event) => setImageTone(event.target.value)}
                className={selectClass}
              >
                <option value="">None</option>
                <option value="dark">Dark</option>
              </select>
            </FormField>
            <FormField label="Image alt text" htmlFor="product-alt-image" error={fieldErrors.altImage}>
              <input
                id="product-alt-image"
                value={altImage}
                onChange={(event) => setAltImage(event.target.value)}
                className={inputClass}
              />
            </FormField>
          </div>

          <div className="mt-5 border-t border-border pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Gallery images</h3>
              <Button
                variant="secondary"
                size="sm"
                icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                onClick={() =>
                  setImages((previous) => [...previous, { url: "", alt: "", sortIndex: String(previous.length) }])
                }
              >
                Add gallery image
              </Button>
            </div>
            {fieldErrors.images ? (
              <p role="alert" className="mb-2 text-xs font-medium text-danger">
                {fieldErrors.images}
              </p>
            ) : null}
            {images.length === 0 ? (
              <p className="text-xs text-muted">No gallery images yet.</p>
            ) : (
              <div className="flex flex-col divide-y divide-border">
                {images.map((item, index) => (
                  <div key={index} className="grid gap-2 py-3 sm:grid-cols-[auto_1fr_1fr_5rem_auto] sm:items-start">
                    <ImagePreview url={item.url} alt={item.alt} className="h-16 w-24" />
                    <div>
                      <label htmlFor={`gallery-url-${index}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                        Image URL
                      </label>
                      <IconInput
                        id={`gallery-url-${index}`}
                        value={item.url}
                        onChange={(event) =>
                          setImages((previous) =>
                            previous.map((entry, entryIndex) =>
                              entryIndex === index ? { ...entry, url: event.target.value } : entry,
                            ),
                          )
                        }
                        icon={<ImageIcon className="h-4 w-4" />}
                      />
                      <div className="mt-1.5">
                        <ImageUploadButton
                          label="Upload"
                          onUploaded={(result) =>
                            setImages((previous) =>
                              previous.map((entry, entryIndex) =>
                                entryIndex === index ? { ...entry, url: result.url } : entry,
                              ),
                            )
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor={`gallery-alt-${index}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                        Alt text
                      </label>
                      <input
                        id={`gallery-alt-${index}`}
                        value={item.alt}
                        onChange={(event) =>
                          setImages((previous) =>
                            previous.map((entry, entryIndex) =>
                              entryIndex === index ? { ...entry, alt: event.target.value } : entry,
                            ),
                          )
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor={`gallery-sort-${index}`} className="mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                        Sort
                      </label>
                      <IconInput
                        id={`gallery-sort-${index}`}
                        type="number"
                        value={item.sortIndex}
                        onChange={(event) =>
                          setImages((previous) =>
                            previous.map((entry, entryIndex) =>
                              entryIndex === index ? { ...entry, sortIndex: event.target.value } : entry,
                            ),
                          )
                        }
                        icon={<HashIcon className="h-4 w-4" />}
                      />
                    </div>
                    <div className="pt-5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-danger"
                        icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
                        onClick={() => setImages((previous) => previous.filter((_, entryIndex) => entryIndex !== index))}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="border border-border bg-surface p-4 sm:p-5">
          <h2 className="mb-4 border-b border-border pb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink">SEO</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="SEO title" htmlFor="product-seo-title" error={fieldErrors.seoTitle}>
              <input
                id="product-seo-title"
                value={seoTitle}
                onChange={(event) => setSeoTitle(event.target.value)}
                className={inputClass}
              />
            </FormField>
            <FormField label="SEO description" htmlFor="product-seo-description" error={fieldErrors.seoDescription}>
              <textarea
                id="product-seo-description"
                value={seoDescription}
                onChange={(event) => setSeoDescription(event.target.value)}
                className={textareaClass}
              />
            </FormField>
          </div>
        </section>

        <section className="border border-border bg-surface p-4 sm:p-5">
          <h2 className="mb-1 text-[15px] font-semibold tracking-[-0.01em] text-ink">Industries</h2>
          <p className="mb-3 text-xs text-muted">Choose the industries this product is linked to.</p>
          {fieldErrors.industryIds ? (
            <p role="alert" className="mb-2 text-xs font-medium text-danger">
              {fieldErrors.industryIds}
            </p>
          ) : null}
          {industries.length === 0 ? (
            <p className="text-xs text-muted">No industries defined yet.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {industries.map((industry) => (
                <CheckboxField
                  key={industry.id}
                  label={industry.name}
                  hint={`/${industry.slug}`}
                  checked={industryIds.includes(industry.id)}
                  onChange={(checked) => toggleIndustry(industry.id, checked)}
                />
              ))}
            </div>
          )}
        </section>
      </form>

      <section className="mt-5 border border-border bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Variants</h2>
            <p className="text-xs text-muted">Each variant can carry its own features, image, spec groups and spec tables.</p>
          </div>
          {product ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<PlusIcon className="h-4 w-4 shrink-0" />}
              onClick={() => setVariantDrawer({ mode: "new" })}
            >
              Add variant
            </Button>
          ) : null}
        </div>

        {!product ? (
          <p className="text-sm text-muted">Save the product first to add variants.</p>
        ) : product.variants.length === 0 ? (
          <p className="text-sm text-muted">No variants yet. Add a variant to describe sizes, grades or configurations.</p>
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {product.variants.map((variant) => (
              <div key={variant.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-1 gap-3">
                  {variant.image ? (
                    <ImagePreview url={variant.image} alt={variant.name} className="h-14 w-20 shrink-0" />
                  ) : null}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink">{variant.name}</p>
                      <Badge tone="neutral">{variant.variantKey}</Badge>
                      {variant.group ? <Badge tone="info">{variant.group}</Badge> : null}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">{variant.description || "No description"}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted tabular-nums">
                      {(variant.features ?? []).length} feature{(variant.features ?? []).length === 1 ? "" : "s"} ·{" "}
                      {(variant.specGroups ?? []).length} spec group{(variant.specGroups ?? []).length === 1 ? "" : "s"} ·{" "}
                      {(variant.specTables ?? []).length} spec table{(variant.specTables ?? []).length === 1 ? "" : "s"} ·
                      sort {variant.sortIndex}
                    </p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setVariantDrawer({ mode: "edit", variantId: variant.id })}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-danger"
                    icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
                    onClick={() => {
                      setVariantDeleteError(null);
                      setVariantToDelete(variant);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {product && variantDrawer ? (
        variantDrawer.mode === "new" ? (
          <VariantDrawer
            key="new"
            productId={product.id}
            variant={null}
            defaultSortIndex={product.variants.length}
            onClose={() => setVariantDrawer(null)}
          />
        ) : editingVariant ? (
          <VariantDrawer
            key={editingVariant.id}
            productId={product.id}
            variant={editingVariant}
            defaultSortIndex={editingVariant.sortIndex}
            onClose={() => setVariantDrawer(null)}
          />
        ) : null
      ) : null}

      {product ? (
        <ConfirmDialog
          open={deleteOpen}
          title={`Delete product "${product.name}"?`}
          message="This permanently deletes the product, its variants, specs and gallery images. It cannot be deleted if proforma items reference it — hide it from the website instead."
          confirmLabel="Delete product"
          confirmText="DELETE"
          loading={deleting}
          error={deleteError}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={() => void confirmDeleteProduct()}
        />
      ) : null}

      <ConfirmDialog
        open={variantToDelete !== null}
        title={`Delete variant "${variantToDelete?.name ?? ""}"?`}
        message="This removes the variant and its spec groups and tables. It cannot be deleted if proforma items reference it."
        confirmLabel="Delete variant"
        confirmText="DELETE"
        loading={deletingVariant}
        error={variantDeleteError}
        onCancel={() => {
          setVariantToDelete(null);
          setVariantDeleteError(null);
        }}
        onConfirm={() => void confirmDeleteVariant()}
      />
    </div>
  );
}
