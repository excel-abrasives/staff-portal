import type { ComponentType, SVGProps } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  ROUTE_PERMISSIONS,
  canSeePermission,
  type PermissionRule,
} from "../lib/permissions";
import type { DashboardCounts } from "../lib/types";
import { GlassCard } from "../components/GlassCard";
import {
  ArrowUpRightIcon,
  BoxIcon,
  CheckIcon,
  DownloadIcon,
  FactoryIcon,
  FileTextIcon,
  InboxIcon,
  KeyIcon,
  LayersIcon,
  MapPinIcon,
  PlusIcon,
  ShieldIcon,
  SlidersIcon,
  TruckIcon,
  UploadIcon,
  UsersIcon,
} from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { QueryErrorState } from "../components/States";

const STAT_CARDS: {
  key: keyof DashboardCounts;
  label: string;
  to: string;
  permission?: string;
  anyPermission?: readonly string[];
}[] = [
  { key: "todayPis", label: "Today's PIs", to: "/proformas", ...ROUTE_PERMISSIONS.proformas },
  { key: "awaitingApproval", label: "Awaiting approval", to: "/approvals", ...ROUTE_PERMISSIONS.approvals },
  { key: "dispatchQueue", label: "Dispatch queue", to: "/dispatch", ...ROUTE_PERMISSIONS.dispatch },
  { key: "visitsToday", label: "Visits today", to: "/visits", ...ROUTE_PERMISSIONS.visits },
  { key: "newEnquiries", label: "New enquiries", to: "/enquiries", ...ROUTE_PERMISSIONS.enquiries },
  {
    key: "myDrafts",
    label: "My drafts",
    to: "/proformas?status=DRAFT",
    ...ROUTE_PERMISSIONS.proformas,
  },
];

interface QuickAction {
  to: string;
  label: string;
  description: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  rule: PermissionRule;
  hero?: boolean;
}

const SALES_WORK: PermissionRule = { permission: "sales.work" };

const QUICK_ACTIONS: QuickAction[] = [
  // Hero sales actions
  {
    to: "/proformas/new",
    label: "New PI",
    description: "Raise a new proforma invoice",
    icon: PlusIcon,
    rule: ROUTE_PERMISSIONS.proformaCreate,
    hero: true,
  },
  {
    to: "/customers?new=1",
    label: "New customer",
    description: "Add a customer and start a ledger",
    icon: UsersIcon,
    rule: SALES_WORK,
    hero: true,
  },
  // Sales
  {
    to: "/customers",
    label: "Customers",
    description: "Find customers, ledgers and balances",
    icon: UsersIcon,
    rule: ROUTE_PERMISSIONS.customers,
  },
  {
    to: "/customers/import",
    label: "Import customers",
    description: "Bulk import from an Excel or CSV sheet",
    icon: UploadIcon,
    rule: ROUTE_PERMISSIONS.customerImport,
  },
  {
    to: "/proformas",
    label: "PIs",
    description: "Search and track proforma invoices",
    icon: FileTextIcon,
    rule: ROUTE_PERMISSIONS.proformas,
  },
  {
    to: "/approvals",
    label: "Payment approvals",
    description: "Review and approve payment claims",
    icon: CheckIcon,
    rule: ROUTE_PERMISSIONS.approvals,
  },
  {
    to: "/dispatch",
    label: "Dispatch",
    description: "Dispatch queue and waiting list",
    icon: TruckIcon,
    rule: ROUTE_PERMISSIONS.dispatch,
  },
  {
    to: "/visits",
    label: "Visits",
    description: "Field visits, photos and locations",
    icon: MapPinIcon,
    rule: ROUTE_PERMISSIONS.visits,
  },
  {
    to: "/activity",
    label: "Activity log",
    description: "Who did what and when",
    icon: ShieldIcon,
    rule: ROUTE_PERMISSIONS.activity,
  },
  {
    to: "/exports",
    label: "Exports",
    description: "Download CSV reports",
    icon: DownloadIcon,
    rule: ROUTE_PERMISSIONS.exports,
  },
  // Website
  {
    to: "/products",
    label: "Products",
    description: "Manage the product catalogue",
    icon: BoxIcon,
    rule: ROUTE_PERMISSIONS.products,
  },
  {
    to: "/products/new",
    label: "New product",
    description: "Add a product to the website catalogue",
    icon: PlusIcon,
    rule: ROUTE_PERMISSIONS.products,
  },
  {
    to: "/categories",
    label: "Categories",
    description: "Organise product categories",
    icon: LayersIcon,
    rule: ROUTE_PERMISSIONS.categories,
  },
  {
    to: "/industries",
    label: "Industries",
    description: "Industries and linked products",
    icon: FactoryIcon,
    rule: ROUTE_PERMISSIONS.industries,
  },
  {
    to: "/enquiries",
    label: "Enquiries",
    description: "Read and follow up website enquiries",
    icon: InboxIcon,
    rule: ROUTE_PERMISSIONS.enquiries,
  },
  // Admin
  {
    to: "/users",
    label: "Users",
    description: "Accounts, roles and access",
    icon: KeyIcon,
    rule: ROUTE_PERMISSIONS.users,
  },
  {
    to: "/transporters",
    label: "Transporters",
    description: "Manage the transporters list",
    icon: TruckIcon,
    rule: ROUTE_PERMISSIONS.transporters,
  },
  {
    to: "/settings",
    label: "Settings",
    description: "Company, payment and tax settings",
    icon: SlidersIcon,
    rule: ROUTE_PERMISSIONS.settings,
  },
];

export function DashboardPage() {
  const { permissions } = useAuth();
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: ({ signal }) => apiGet<DashboardCounts>("/dashboard", signal),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const counts = query.data;
  const visibleCards = STAT_CARDS.filter((card) => canSeePermission(permissions, card));
  const visibleActions = QUICK_ACTIONS.filter((action) =>
    canSeePermission(permissions, action.rule),
  );

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Today's workload across sales, dispatch and the website — live counts and every action you can take."
      />

      {query.isLoading ? (
        <div role="status" aria-live="polite">
          <span className="sr-only">Loading dashboard…</span>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {visibleCards.map((card) => (
              <GlassCard key={card.key} as="div" padding="md">
                <div className="h-3 w-20 animate-pulse rounded-xs bg-surface-2" />
                <div className="mt-3 h-8 w-14 animate-pulse rounded-xs bg-surface-2" />
                <div className="mt-4 h-2.5 w-12 animate-pulse rounded-xs bg-surface-2" />
              </GlassCard>
            ))}
          </div>
        </div>
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load the dashboard"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : counts ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {visibleCards.map((card) => (
            <Link
              key={card.key}
              to={card.to}
              className="group block cursor-pointer rounded-[20px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <GlassCard
                as="div"
                padding="md"
                className="h-full transition-colors duration-150 group-hover:bg-white/70"
              >
                <p className="text-xs leading-snug font-medium text-muted">{card.label}</p>
                <p className="mt-2 font-mono text-2xl leading-none font-medium text-ink tabular-nums sm:text-3xl">
                  {counts[card.key].toLocaleString("en-IN")}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase transition-colors group-hover:text-ink">
                  Open <ArrowUpRightIcon className="h-3 w-3 shrink-0" />
                </span>
              </GlassCard>
            </Link>
          ))}
        </div>
      ) : null}

      {visibleActions.length > 0 ? (
        <section className="mt-4" aria-labelledby="quick-actions-heading">
          <div className="mb-3">
            <h2
              id="quick-actions-heading"
              className="text-[15px] font-semibold tracking-[-0.01em] text-ink"
            >
              Quick actions
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Jump straight into the work you can do.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {visibleActions.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className={`group block cursor-pointer rounded-[20px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  action.hero ? "sm:col-span-2" : ""
                }`}
              >
                <GlassCard
                  as="div"
                  padding="md"
                  className={`flex h-full flex-col gap-3 transition-colors duration-150 ${
                    action.hero
                      ? "border-primary/80 bg-primary/20 group-hover:bg-primary/30"
                      : "group-hover:bg-white/70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`flex shrink-0 items-center justify-center rounded-control ${
                        action.hero
                          ? "h-10 w-10 bg-primary text-on-primary"
                          : "h-9 w-9 border border-border/70 bg-surface-2/70 text-ink transition-colors duration-150 group-hover:border-border group-hover:bg-surface"
                      }`}
                    >
                      <action.icon className={action.hero ? "h-5 w-5" : "h-4 w-4"} />
                    </span>
                    <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink motion-reduce:transform-none" />
                  </div>
                  <div>
                    <h3
                      className={`font-semibold text-ink ${
                        action.hero ? "text-base" : "text-sm"
                      }`}
                    >
                      {action.label}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {action.description}
                    </p>
                  </div>
                </GlassCard>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
