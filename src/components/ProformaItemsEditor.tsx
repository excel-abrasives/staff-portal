import { useState, type ChangeEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";
import { formatINR } from "../lib/money";
import { useDebouncedValue } from "../lib/hooks";
import { blankItemDraft, computePreviewTotals, type ProformaItemDraft } from "../lib/proformaItems";
import type { Paged, ProductCardSales, SalesProductDetail } from "../lib/types";
import { Button } from "./Button";
import { FieldError } from "./ErrorBanner";
import { inputClass, selectClass, textareaClass } from "./FormField";
import { MinusIcon, PlusIcon, SearchIcon } from "./Icons";

interface ProformaItemsEditorProps {
  items: ProformaItemDraft[];
  onChange: (next: ProformaItemDraft[]) => void;
  error?: string;
  disabled?: boolean;
}

export function ProformaItemsEditor({ items, onChange, error, disabled = false }: ProformaItemsEditorProps) {
  const updateItem = (key: string, patch: Partial<ProformaItemDraft>) => {
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };
  const removeItem = (key: string) => {
    if (items.length <= 1) return;
    onChange(items.filter((item) => item.key !== key));
  };
  const addItem = () => {
    onChange([...items, blankItemDraft()]);
  };

  const totals = computePreviewTotals(items);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <datalist id="pi-unit-options">
        <option value="PCS" />
        <option value="KG" />
        <option value="SET" />
        <option value="MTR" />
        <option value="BOX" />
      </datalist>

      {error ? <FieldError>{error}</FieldError> : null}

      <div className="flex flex-col gap-3">
        {items.map((item, index) => (
          <ItemRow
            key={item.key}
            item={item}
            index={index}
            canRemove={items.length > 1}
            disabled={disabled}
            onChange={(patch) => updateItem(item.key, patch)}
            onRemove={() => removeItem(item.key)}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<PlusIcon className="h-4 w-4 shrink-0" />}
          onClick={addItem}
          disabled={disabled}
        >
          Add item
        </Button>
        {items.length === 0 ? (
          <p className="text-xs text-danger">Add at least one item before saving.</p>
        ) : items.length === 1 ? (
          <p id="pi-items-min-hint" className="text-xs text-muted">
            At least one item is required.
          </p>
        ) : null}
      </div>

      <div className="rounded-control border border-border bg-surface-2/60 px-3 py-2.5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <p className="font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
            Preview — the server recalculates
          </p>
          {!totals.valid ? (
            <p className="text-xs text-muted">
              Complete qty, rate and tax on every row to see the preview.
            </p>
          ) : null}
        </div>
        <dl className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Subtotal</dt>
          <dd className="text-right font-mono text-ink tabular-nums">
            {totals.valid ? formatINR(totals.subtotal) : "—"}
          </dd>
          <dt className="text-muted">Tax</dt>
          <dd className="text-right font-mono text-ink tabular-nums">
            {totals.valid ? formatINR(totals.taxTotal) : "—"}
          </dd>
          <dt className="font-semibold text-ink">Total</dt>
          <dd className="text-right font-mono font-semibold text-ink tabular-nums">
            {totals.valid ? formatINR(totals.total) : "—"}
          </dd>
        </dl>
      </div>
    </div>
  );
}

const fieldLabel = "mb-1 block text-[11px] font-medium text-muted";

function ItemRow({
  item,
  index,
  canRemove,
  disabled,
  onChange,
  onRemove,
}: {
  item: ProformaItemDraft;
  index: number;
  canRemove: boolean;
  disabled: boolean;
  onChange: (patch: Partial<ProformaItemDraft>) => void;
  onRemove: () => void;
}) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  const productsQuery = useQuery({
    queryKey: ["sales-products", { q: debouncedSearch }],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (debouncedSearch) params.set("q", debouncedSearch);
      return apiGet<Paged<ProductCardSales>>(`/products?${params.toString()}`, signal);
    },
    staleTime: 60_000,
  });

  const detailQuery = useQuery({
    queryKey: ["sales-product", item.productId],
    queryFn: ({ signal }) => apiGet<SalesProductDetail>(`/products/${item.productId}`, signal),
    enabled: item.productId !== "",
    staleTime: 60_000,
  });

  const products = productsQuery.data?.items ?? [];
  const detail = detailQuery.data;
  const selectedInList = products.some((product) => product.id === item.productId);

  const options: { id: string; label: string }[] = products.map((product) => ({
    id: product.id,
    label: `${product.name} — ${product.category.name}${product.onSite === false ? " (hidden)" : ""}`,
  }));
  if (item.productId && !selectedInList) {
    const fallbackLabel = detail
      ? `${detail.name}${detail.category ? ` — ${detail.category.name}` : ""}${
          detail.onSite === false ? " (hidden)" : ""
        }`
      : item.itemName || "Selected product";
    options.unshift({ id: item.productId, label: fallbackLabel });
  }

  const handleProductChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const productId = event.target.value;
    const picked = products.find((product) => product.id === productId);
    onChange({
      productId,
      variantId: "",
      specText: "",
      itemName: picked ? picked.name : "",
      nameTouched: false,
    });
    if (productId !== item.productId) setSearch("");
  };

  const handleVariantChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const variantId = event.target.value;
    let nextName = item.itemName;
    if (!item.nameTouched) {
      const productName = detail?.name ?? products.find((p) => p.id === item.productId)?.name ?? "";
      if (productName) {
        const variant = detail?.variants.find((entry) => entry.id === variantId);
        nextName = variantId && variant ? `${productName} — ${variant.name}` : productName;
      }
    }
    onChange({ variantId, itemName: nextName });
  };

  const fieldIdBase = `pi-item-${item.key}`;
  const variants = detail?.variants ?? [];
  const variantDisabled = disabled || !item.productId || detailQuery.isLoading || detailQuery.isError;
  const productSelectDisabled = disabled;

  return (
    <div className="min-w-0 rounded-control border border-border bg-surface p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
          Item {index + 1}
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon={<MinusIcon className="h-3.5 w-3.5 shrink-0" />}
          onClick={onRemove}
          disabled={disabled || !canRemove}
          disabledReason={!canRemove ? "At least one item is required" : undefined}
          aria-describedby={!canRemove ? "pi-items-min-hint" : undefined}
        >
          Remove
        </Button>
      </div>

      <div className="grid min-w-0 gap-3">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-search`} className={fieldLabel}>
              Search products
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 flex w-9 items-center justify-center text-muted"
              >
                <SearchIcon className="h-4 w-4" />
              </span>
              <input
                id={`${fieldIdBase}-search`}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name"
                disabled={disabled}
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-product`} className={fieldLabel}>
              Product <span className="text-danger">*</span>
            </label>
            <select
              id={`${fieldIdBase}-product`}
              value={item.productId}
              onChange={handleProductChange}
              disabled={productSelectDisabled}
              className={selectClass}
            >
              <option value="">Select product</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            {productsQuery.isLoading ? (
              <p className="mt-1 text-xs text-muted">Loading products…</p>
            ) : productsQuery.isError ? (
              <p className="mt-1 text-xs text-danger">
                Couldn&apos;t load products.{" "}
                <button
                  type="button"
                  onClick={() => void productsQuery.refetch()}
                  className="cursor-pointer underline"
                >
                  Retry
                </button>
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-variant`} className={fieldLabel}>
              Variant
            </label>
            <select
              id={`${fieldIdBase}-variant`}
              value={item.variantId}
              onChange={handleVariantChange}
              disabled={variantDisabled}
              className={selectClass}
            >
              <option value="">
                {!item.productId
                  ? "Select a product first"
                  : detailQuery.isLoading
                    ? "Loading variants…"
                    : detailQuery.isError
                      ? "Variants unavailable"
                      : "No variant"}
              </option>
              {variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variant.name}
                </option>
              ))}
            </select>
            {detailQuery.isError ? (
              <p className="mt-1 text-xs text-danger">
                Couldn&apos;t load variants.{" "}
                <button
                  type="button"
                  onClick={() => void detailQuery.refetch()}
                  className="cursor-pointer underline"
                >
                  Retry
                </button>
              </p>
            ) : null}
          </div>
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-name`} className={fieldLabel}>
              Description <span className="text-danger">*</span>
            </label>
            <input
              id={`${fieldIdBase}-name`}
              type="text"
              value={item.itemName}
              onChange={(event) => onChange({ itemName: event.target.value, nameTouched: true })}
              disabled={disabled}
              className={inputClass}
              placeholder="Item description"
            />
          </div>
        </div>

        <div className="min-w-0">
          <label htmlFor={`${fieldIdBase}-spec`} className={fieldLabel}>
            Spec (one key: value per line)
          </label>
          <textarea
            id={`${fieldIdBase}-spec`}
            value={item.specText}
            onChange={(event) => onChange({ specText: event.target.value })}
            disabled={disabled}
            className={`${textareaClass} min-h-16 font-mono text-xs`}
            rows={2}
            placeholder={"size: 200x25\ngrade: A24RBF"}
          />
        </div>

        <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-qty`} className={fieldLabel}>
              Qty <span className="text-danger">*</span>
            </label>
            <input
              id={`${fieldIdBase}-qty`}
              type="text"
              inputMode="decimal"
              value={item.qty}
              onChange={(event) => onChange({ qty: event.target.value })}
              disabled={disabled}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-unit`} className={fieldLabel}>
              Unit <span className="text-danger">*</span>
            </label>
            <input
              id={`${fieldIdBase}-unit`}
              type="text"
              list="pi-unit-options"
              value={item.unit}
              onChange={(event) => onChange({ unit: event.target.value })}
              disabled={disabled}
              className={inputClass}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-rate`} className={fieldLabel}>
              Rate (₹) <span className="text-danger">*</span>
            </label>
            <input
              id={`${fieldIdBase}-rate`}
              type="text"
              inputMode="decimal"
              value={item.rate}
              onChange={(event) => onChange({ rate: event.target.value })}
              disabled={disabled}
              className={`${inputClass} text-right font-mono tabular-nums`}
              placeholder="0.00"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${fieldIdBase}-tax`} className={fieldLabel}>
              Tax % <span className="text-danger">*</span>
            </label>
            <input
              id={`${fieldIdBase}-tax`}
              type="text"
              inputMode="decimal"
              value={item.taxPct}
              onChange={(event) => onChange({ taxPct: event.target.value })}
              disabled={disabled}
              className={`${inputClass} text-right font-mono tabular-nums`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
