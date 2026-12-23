/** The 12 permission flags from docs/api-contract.md#permission-flags. */
export const ALL_PERMISSIONS = [
  "products.manage",
  "enquiries.manage",
  "settings.manage",
  "users.manage",
  "payments.approve",
  "dispatch.mark",
  "reports.export",
  "proformas.view_all",
  "visits.view_all",
  "customers.assign",
  "data.import",
  "sales.work",
] as const;

export const PERMISSION_LABELS: Record<string, string> = {
  "products.manage": "Manage website catalogue (products, categories, industries, pages, redirects)",
  "enquiries.manage": "Manage enquiries",
  "settings.manage": "Manage settings",
  "users.manage": "Manage users & permissions",
  "payments.approve": "Approve payment claims",
  "dispatch.mark": "Mark PIs dispatched",
  "reports.export": "Export reports & view audit log",
  "proformas.view_all": "View all proformas & customers",
  "visits.view_all": "View all field visits",
  "customers.assign": "Assign or reassign customers to sales executives",
  "data.import": "Import customer data from spreadsheets",
  "sales.work": "Work the sales desk (create/edit customers, PIs, payment claims, visits)",
};

export const ROLES = ["ADMIN", "EDITOR", "SALES_EXEC", "DISPATCH", "MANAGER"] as const;

/** Ordered sections a user can land on if permitted. Every staff user can open `/` (dashboard). */
export const HOME_SECTIONS: { to: string; permission: string }[] = [
  { to: "/", permission: "" },
  { to: "/products", permission: "products.manage" },
  { to: "/enquiries", permission: "enquiries.manage" },
  { to: "/settings", permission: "settings.manage" },
  { to: "/users", permission: "users.manage" },
];

export function firstAllowedPath(permissions: string[]): string {
  const match = HOME_SECTIONS.find(
    (section) => section.permission === "" || permissions.includes(section.permission),
  );
  return match ? match.to : "/";
}

export function permissionLabel(flag: string): string {
  return PERMISSION_LABELS[flag] ?? flag;
}

/** Shared nav/dashboard visibility rule: single permission and/or any-of permission list. */
export function canSeePermission(
  permissions: string[],
  rule: { permission?: string; anyPermission?: string[] },
): boolean {
  if (rule.permission && !permissions.includes(rule.permission)) return false;
  if (rule.anyPermission && !rule.anyPermission.some((flag) => permissions.includes(flag))) return false;
  return true;
}
