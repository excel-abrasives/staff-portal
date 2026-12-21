import { useEffect, useState } from "react";
import { apiGet } from "./api";
import type { Paged, ProductListItem } from "./types";

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Fetch every page of /admin/products?limit=100 (paged helper for pickers). */
export async function fetchAllProducts(signal?: AbortSignal): Promise<ProductListItem[]> {
  const items: ProductListItem[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < 50; page += 1) {
    const params = new URLSearchParams({ limit: "100" });
    if (cursor) params.set("cursor", cursor);
    const res = await apiGet<Paged<ProductListItem>>(`/admin/products?${params.toString()}`, signal);
    items.push(...res.items);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return items;
}
