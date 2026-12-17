import { useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { apiErrorMessage, apiGet, apiPatch } from "../lib/api";
import { formatIST } from "../lib/format";
import { useDebouncedValue } from "../lib/hooks";
import type { AdminProductDetail, Category, Paged, ProductListItem } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable, type Column } from "../components/DataTable";
import { ImagePreview } from "../components/ImageInput";
import { selectClass } from "../components/FormField";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { PageHeader } from "../components/PageHeader";
import { useToast } from "../components/Toast";

const PAGE_SIZE = 20;

export function ProductsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [category, setCategory] = useState("");
  const [onSite, setOnSite] = useState<"" | "true" | "false">("");

  const categoriesQuery = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => apiGet<Paged<Category>>("/admin/categories"),
  });

  const productsQuery = useInfiniteQuery({
    queryKey: ["admin-products", { q: debouncedSearch, category, onSite }],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (category) params.set("category", category);
      if (onSite) params.set("onSite", onSite);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<ProductListItem>>(`/admin/products?${params.toString()}`);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, nextOnSite }: { id: string; nextOnSite: boolean }) =>
      apiPatch<AdminProductDetail>(`/admin/products/${id}`, { onSite: nextOnSite }),
    onMutate: async ({ id, nextOnSite }) => {
      await queryClient.cancelQueries({ queryKey: ["admin-products"] });
      const previous = queryClient.getQueriesData<InfiniteData<Paged<ProductListItem>>>({
        queryKey: ["admin-products"],
      });
      queryClient.setQueriesData<InfiniteData<Paged<ProductListItem>>>(
        { queryKey: ["admin-products"] },
        (old) =>
          old
            ? {
                ...old,
                pages: old.pages.map((page) => ({
                  ...page,
                  items: page.items.map((item) => (item.id === id ? { ...item, onSite: nextOnSite } : item)),
                })),
              }
            : old,
      );
      return { previous };
    },
    onError: (err, _variables, context) => {
      context?.previous?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
      toast.show(apiErrorMessage(err), "error");
    },
    onSuccess: () => {
      toast.show("Product visibility updated");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-product"] });
    },
  });

  const items = productsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const categories = categoriesQuery.data?.items ?? [];
  const hasFilters = debouncedSearch !== "" || category !== "" || onSite !== "";
  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setOnSite("");
  };

  const columns: Column<ProductListItem>[] = [
    {
      key: "product",
      header: "Product",
      cell: (product) => (
        <div className="flex min-w-[220px] items-center gap-3">
          <ImagePreview url={product.image} alt={product.name} className="h-14 w-20 shrink-0" />
          <div className="min-w-0">
            <Link
              to={`/products/${product.id}`}
              className="font-medium text-primary hover:underline"
            >
              {product.name}
            </Link>
            <p className="mt-0.5 line-clamp-1 text-xs text-muted">{product.tagline || "—"}</p>
            <p className="font-mono text-[11px] text-muted">/{product.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (product) => <span className="whitespace-nowrap">{product.category.name}</span>,
    },
    {
      key: "variants",
      header: "Variants",
      headerClassName: "text-right",
      className: "text-right tabular-nums",
      cell: (product) => product.variantCount,
    },
    {
      key: "status",
      header: "Website",
      cell: (product) => {
        const pending = toggleMutation.isPending && toggleMutation.variables?.id === product.id;
        return (
          <div className="flex flex-col items-start gap-1.5">
            <Badge tone={product.onSite ? "success" : "neutral"}>
              {product.onSite ? "On site" : "Hidden"}
            </Badge>
            <button
              type="button"
              role="switch"
              aria-checked={product.onSite}
              aria-label={`${product.onSite ? "Hide" : "Show"} ${product.name} on the public website`}
              disabled={pending}
              onClick={() => toggleMutation.mutate({ id: product.id, nextOnSite: !product.onSite })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                product.onSite
                  ? "border-primary/30 bg-primary-soft text-primary"
                  : "border-border bg-surface-2 text-muted"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${product.onSite ? "bg-primary" : "bg-muted/50"}`}
              />
              {pending ? "Saving…" : product.onSite ? "Shown — click to hide" : "Hidden — click to show"}
            </button>
          </div>
        );
      },
    },
    {
      key: "updatedAt",
      header: "Updated",
      className: "whitespace-nowrap text-muted",
      cell: (product) => formatIST(product.updatedAt),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (product) => (
        <Link
          to={`/products/${product.id}`}
          className="inline-flex items-center rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
        >
          Edit
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Products shown on the public website. Hiding a product removes it from the public site but keeps it available to sales."
        actions={
          <Link
            to="/products/new"
            className="inline-flex items-center justify-center rounded-md border border-transparent bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-hover"
          >
            New product
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-3.5">
        <div className="flex min-w-[200px] flex-1 flex-col gap-1">
          <label htmlFor="products-search" className="text-xs font-medium text-muted">
            Search
          </label>
          <input
            id="products-search"
            type="search"
            placeholder="Name, tagline or slug"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary/40"
          />
        </div>
        <div className="flex min-w-[160px] flex-col gap-1">
          <label htmlFor="products-category" className="text-xs font-medium text-muted">
            Category
          </label>
          <select
            id="products-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className={selectClass}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-[150px] flex-col gap-1">
          <label htmlFor="products-onsite" className="text-xs font-medium text-muted">
            Website status
          </label>
          <select
            id="products-onsite"
            value={onSite}
            onChange={(event) => setOnSite(event.target.value as "" | "true" | "false")}
            className={selectClass}
          >
            <option value="">All</option>
            <option value="true">Shown on site</option>
            <option value="false">Hidden from site</option>
          </select>
        </div>
        {hasFilters ? (
          <Button variant="secondary" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : null}
      </div>

      {categoriesQuery.isError ? (
        <div className="mb-4">
          <QueryErrorState
            title="Couldn't load categories"
            error={categoriesQuery.error}
            permission="products.manage"
            onRetry={() => void categoriesQuery.refetch()}
          />
        </div>
      ) : null}

      {productsQuery.isLoading ? (
        <LoadingSkeleton label="Loading products…" />
      ) : productsQuery.isError ? (
        <QueryErrorState
          title="Couldn't load products"
          error={productsQuery.error}
          permission="products.manage"
          onRetry={() => void productsQuery.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(product) => product.id}
            caption="Products"
            minWidthClass="min-w-[900px]"
            empty={
              hasFilters ? (
                <EmptyState
                  title="No products match these filters"
                  message="Try a different search term, category or website status."
                  action={
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  title="No products yet"
                  message="Create your first product to publish it on the public website."
                  action={
                    <Link
                      to="/products/new"
                      className="inline-flex items-center rounded-md border border-transparent bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-hover"
                    >
                      New product
                    </Link>
                  }
                />
              )
            }
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">
              Loaded {items.length} product{items.length === 1 ? "" : "s"}
              {!productsQuery.hasNextPage && items.length > 0 ? " — end of list" : ""}
            </p>
            {productsQuery.hasNextPage ? (
              <Button
                variant="secondary"
                size="sm"
                loading={productsQuery.isFetchingNextPage}
                onClick={() => void productsQuery.fetchNextPage()}
              >
                {productsQuery.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
