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

export const PERMISSION_MESSAGES: Record<string, string> = {
  "products.manage": "Add and edit the website catalogue — products, categories, industries, pages and redirects",
  "enquiries.manage": "Read and update website enquiries",
  "settings.manage": "Change company, payment, tax and notification settings",
  "users.manage": "Create user accounts, set roles and permissions, reset passwords",
  "payments.approve": "Approve or reject payment claims submitted by customers or executives",
  "dispatch.mark": "Mark proforma invoices as dispatched",
  "reports.export": "View the audit log and export CSV reports",
  "proformas.view_all": "See every customer, PI and ledger, not just their own",
  "visits.view_all": "See every executive's field visits and photos",
  "customers.assign": "Assign or reassign a customer to a sales executive",
  "data.import": "Import customers from an Excel/CSV sheet",
  "sales.work": "Work the sales desk — create and edit their own customers, raise and issue PIs, record payment claims and check in visits",
};

export const ROLES = ["ADMIN", "EDITOR", "SALES_EXEC", "DISPATCH", "MANAGER"] as const;

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrator",
  MANAGER: "Manager",
  SALES_EXEC: "Sales executive",
  DISPATCH: "Dispatch desk",
  EDITOR: "Website editor",
};

/** Role default permission sets (docs/database.md#users) — preview only; the backend applies them when `permissions` is omitted. */
export const ROLE_DEFAULT_PERMISSIONS: Record<string, readonly string[]> = {
  ADMIN: ALL_PERMISSIONS,
  EDITOR: ["products.manage", "enquiries.manage"],
  SALES_EXEC: ["sales.work"],
  DISPATCH: ["dispatch.mark", "proformas.view_all"],
  MANAGER: [
    "proformas.view_all",
    "visits.view_all",
    "reports.export",
    "customers.assign",
    "data.import",
  ],
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? "Staff member";
}

/** Plain-English sentence for a permission flag; null when the flag is unknown. */
export function permissionMessage(flag: string): string | null {
  return PERMISSION_MESSAGES[flag] ?? null;
}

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
