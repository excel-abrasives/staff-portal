import type { QueryClient } from "@tanstack/react-query";

/**
 * Invalidate every query that depends on a customer record: the list, the
 * customer detail (`["customer", id]` also covers `["customer", id, "ledger"]`),
 * customer-scoped PIs (`["proformas", ...]`) and customer-scoped visits.
 */
export function invalidateCustomerRelated(queryClient: QueryClient, customerId: string): void {
  void queryClient.invalidateQueries({ queryKey: ["customers"] });
  void queryClient.invalidateQueries({ queryKey: ["customer", customerId] });
  void queryClient.invalidateQueries({ queryKey: ["proformas"] });
  void queryClient.invalidateQueries({ queryKey: ["visits", "customer", customerId] });
}
