import { apiGet } from "./api";
import type { CustomerListItem, Paged } from "./types";

/** Load every page of /customers?limit=100 (paged helper for pickers/filters). */
export async function fetchAllCustomers(signal?: AbortSignal): Promise<CustomerListItem[]> {
  const items: CustomerListItem[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < 50; page += 1) {
    const params = new URLSearchParams({ limit: "100" });
    if (cursor) params.set("cursor", cursor);
    const res = await apiGet<Paged<CustomerListItem>>(`/customers?${params.toString()}`, signal);
    items.push(...res.items);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return items;
}

export interface AssignableExecutive {
  id: string;
  name: string;
}

/** Active SALES_EXEC users assignable as a customer owner (needs `customers.assign`). */
export async function fetchAssignableExecutives(
  signal?: AbortSignal,
): Promise<AssignableExecutive[]> {
  const res = await apiGet<{ items: AssignableExecutive[] }>("/customers/assignable-executives", signal);
  return res.items;
}

export function customerOptionLabel(customer: CustomerListItem): string {
  return `${customer.name} — ${customer.mobile}`;
}
