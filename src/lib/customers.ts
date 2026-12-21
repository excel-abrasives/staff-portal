import { apiGet } from "./api";
import type { CustomerListItem, Paged } from "./types";

/** Load customers for pickers/filters (all statuses, up to ~200 records). */
export async function fetchAllCustomers(): Promise<CustomerListItem[]> {
  const items: CustomerListItem[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < 2; page += 1) {
    const params = new URLSearchParams({ limit: "100" });
    if (cursor) params.set("cursor", cursor);
    const res = await apiGet<Paged<CustomerListItem>>(`/customers?${params.toString()}`);
    items.push(...res.items);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return items;
}

export function customerOptionLabel(customer: CustomerListItem): string {
  return `${customer.name} — ${customer.mobile}`;
}
