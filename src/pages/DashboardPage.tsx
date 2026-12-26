import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ROUTE_PERMISSIONS, canSeePermission } from "../lib/permissions";
import type { DashboardCounts } from "../lib/types";
import { buttonClass } from "../components/buttonStyles";
import { GlassCard } from "../components/GlassCard";
import { ArrowUpRightIcon, BoxIcon, PlusIcon, UsersIcon } from "../components/Icons";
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

export function DashboardPage() {
  const { hasPermission, permissions } = useAuth();
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: ({ signal }) => apiGet<DashboardCounts>("/dashboard", signal),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const counts = query.data;
  const visibleCards = STAT_CARDS.filter((card) => canSeePermission(permissions, card));
  const canWorkSales = hasPermission("sales.work");
  const canManageProducts = hasPermission("products.manage");
  const hasQuickActions = canWorkSales || canManageProducts;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Today's workload across sales, dispatch and the website — counts come live from the API."
      />

      {hasQuickActions ? (
        <GlassCard as="section" padding="md" className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Quick actions</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Jump straight into the tasks you do most.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canWorkSales ? (
                <>
                  <Link to="/proformas/new" className={buttonClass("primary", "md")}>
                    <PlusIcon className="h-4 w-4 shrink-0" />
                    New PI
                  </Link>
                  <Link to="/customers?new=1" className={buttonClass("secondary", "md")}>
                    <UsersIcon className="h-4 w-4 shrink-0" />
                    New customer
                  </Link>
                </>
              ) : null}
              {canManageProducts ? (
                <Link to="/products" className={buttonClass("secondary", "md")}>
                  <BoxIcon className="h-4 w-4 shrink-0" />
                  Products
                </Link>
              ) : null}
            </div>
          </div>
        </GlassCard>
      ) : null}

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
    </div>
  );
}
