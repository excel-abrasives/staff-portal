import { useMemo, useRef, useState, type ComponentType, type SVGProps } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { apiDownloadFile, apiErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ROUTE_PERMISSIONS, canSeePermission, roleLabel } from "../lib/permissions";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useLogout } from "../lib/useLogout";
import type { Session } from "../lib/types";
import { ChangePasswordModal } from "../components/ChangePasswordModal";
import { BrandLockup } from "../components/BrandLockup";
import { Button } from "../components/Button";
import { NotificationsBell } from "../components/NotificationsBell";
import {
  AlertIcon,
  ArrowLeftIcon,
  BoxIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  FactoryIcon,
  FileTextIcon,
  GridIcon,
  InboxIcon,
  LayersIcon,
  LogoutIcon,
  MapPinIcon,
  MenuIcon,
  ShieldIcon,
  SlidersIcon,
  TruckIcon,
  UsersIcon,
  WalletIcon,
} from "../components/Icons";
import { PageHeaderHostContext } from "./headerHost";
import { useToast } from "../components/Toast";

interface NavItem {
  to: string;
  label: string;
  /** Required permission flag; omit for always-visible items. */
  permission?: string;
  /** Visible when the user has any one of these permission flags. */
  anyPermission?: readonly string[];
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Website",
    items: [
      { to: "/", label: "Dashboard", ...ROUTE_PERMISSIONS.dashboard, icon: GridIcon, end: true },
      { to: "/products", label: "Products", ...ROUTE_PERMISSIONS.products, icon: BoxIcon },
      { to: "/categories", label: "Categories", ...ROUTE_PERMISSIONS.categories, icon: LayersIcon },
      { to: "/industries", label: "Industries", ...ROUTE_PERMISSIONS.industries, icon: FactoryIcon },
      { to: "/enquiries", label: "Enquiries", ...ROUTE_PERMISSIONS.enquiries, icon: InboxIcon },
    ],
  },
  {
    label: "Sales",
    items: [
      { to: "/customers", label: "Customers", ...ROUTE_PERMISSIONS.customers, icon: UsersIcon },
      { to: "/proformas", label: "PIs", ...ROUTE_PERMISSIONS.proformas, icon: FileTextIcon },
      { to: "/approvals", label: "Payment approvals", ...ROUTE_PERMISSIONS.approvals, icon: CheckIcon },
      { to: "/dispatch", label: "Dispatch", ...ROUTE_PERMISSIONS.dispatch, icon: TruckIcon },
      { to: "/visits", label: "Visits", ...ROUTE_PERMISSIONS.visits, icon: MapPinIcon },
      { to: "/activity", label: "Activity log", ...ROUTE_PERMISSIONS.activity, icon: ShieldIcon },
      { to: "/exports", label: "Exports", ...ROUTE_PERMISSIONS.exports, icon: DownloadIcon },
    ],
  },
  {
    label: "Admin",
    items: [
      { to: "/users", label: "Users", ...ROUTE_PERMISSIONS.users, icon: UsersIcon },
      { to: "/transporters", label: "Transporters", ...ROUTE_PERMISSIONS.transporters, icon: TruckIcon },
      { to: "/payments", label: "Payments", ...ROUTE_PERMISSIONS.settings, icon: WalletIcon },
      { to: "/settings", label: "Settings", ...ROUTE_PERMISSIONS.settings, icon: SlidersIcon },
    ],
  },
];

function navItemVisible(item: NavItem, permissions: string[]): boolean {
  return canSeePermission(permissions, item);
}

function pageTitle(pathname: string): string {
  if (pathname === "/") return "Dashboard";
  if (pathname === "/products") return "Products";
  if (pathname === "/products/new") return "New product";
  if (pathname.startsWith("/products/")) return "Edit product";
  if (pathname === "/categories") return "Categories";
  if (pathname === "/industries") return "Industries";
  if (pathname === "/enquiries") return "Enquiries";
  if (pathname === "/customers") return "Customers";
  if (pathname === "/customers/import") return "Customer import";
  if (pathname.startsWith("/customers/")) return "Customer";
  if (pathname === "/proformas") return "PIs";
  if (pathname === "/proformas/new") return "New PI";
  if (pathname.startsWith("/proformas/")) return "PI";
  if (pathname === "/approvals") return "Approvals";
  if (pathname === "/dispatch") return "Dispatch";
  if (pathname === "/visits") return "Visits";
  if (pathname === "/activity") return "Activity log";
  if (pathname === "/exports") return "Exports";
  if (pathname === "/users") return "Users";
  if (pathname === "/transporters") return "Transporters";
  if (pathname === "/settings") return "Settings";
  if (pathname === "/payments") return "Payments";
  return "Excel Abrasives";
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function SidebarNav({
  permissions,
  onNavigate,
  collapsed = false,
}: {
  permissions: string[];
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  return (
    <nav
      aria-label="Main navigation"
      className={`flex flex-1 flex-col overflow-y-auto ${
        collapsed ? "gap-3 px-2 py-4" : "gap-6 px-3 py-5"
      }`}
    >
      {NAV_GROUPS.map((group) => {
        const visible = group.items.filter((item) => navItemVisible(item, permissions));
        if (visible.length === 0) return null;
        return (
          <div
            key={group.label}
            className={
              collapsed ? "border-t border-line/70 pt-3 first:border-t-0 first:pt-0" : undefined
            }
          >
            {collapsed ? (
              <span className="sr-only">{group.label}</span>
            ) : (
              <p className="mb-2 px-2.5 font-mono text-[10px] leading-none font-medium tracking-[0.18em] text-mute-2 uppercase">
                {group.label}
              </p>
            )}
            <ul className="flex flex-col gap-0.5">
              {visible.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `relative flex cursor-pointer items-center rounded-control text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        collapsed ? "justify-center px-0 py-2" : "justify-between gap-2 px-2.5 py-2"
                      } ${
                        isActive
                          ? "bg-panel text-signal"
                          : "text-chalk/75 hover:bg-panel/60 hover:text-chalk"
                      }`
                    }
                  >
                    {({ isActive }) =>
                      collapsed ? (
                        <>
                          <item.icon className="h-[18px] w-[18px] shrink-0" />
                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="absolute top-1/2 left-1 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-signal"
                            />
                          ) : null}
                        </>
                      ) : (
                        <>
                          <span className="flex min-w-0 items-center gap-2.5">
                            <item.icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-signal"
                            />
                          ) : null}
                        </>
                      )
                    }
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex items-center px-4 py-4">
      <Link to="/" onClick={onNavigate} className="group flex min-w-0 items-center gap-3">
        <BrandLockup
          size="sm"
          subtitle="Staff Portal"
          imageClassName="transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5"
        />
      </Link>
    </div>
  );
}

function AccountBlock({
  user,
  loggingOut,
  onChangePassword,
  onLogout,
  collapsed = false,
}: {
  user: Session["user"];
  loggingOut: boolean;
  onChangePassword: () => void;
  onLogout: () => void;
  collapsed?: boolean;
}) {
  if (collapsed) {
    return (
      <div className="flex shrink-0 flex-col items-center gap-1.5 border-t border-line px-2 py-2.5">
        <button
          type="button"
          onClick={onChangePassword}
          aria-label={`Change password — ${user.name}`}
          title={`Change password — ${user.name}`}
          className="flex cursor-pointer items-center justify-center rounded-control p-0.5 transition-colors duration-150 hover:bg-sidebar-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-panel font-mono text-[11px] leading-none font-medium tracking-[0.04em] text-signal"
          >
            {initials(user.name)}
          </span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          aria-label="Log out"
          title={loggingOut ? "Logging out…" : "Log out"}
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-control border border-line text-chalk transition-colors duration-150 hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loggingOut ? (
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
          ) : (
            <LogoutIcon className="h-4 w-4" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5 border-t border-line px-2.5 py-2.5">
      <button
        type="button"
        onClick={onChangePassword}
        aria-label="Change password"
        title="Change password"
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-control px-1.5 py-1.5 text-left transition-colors duration-150 hover:bg-sidebar-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-panel font-mono text-[11px] leading-none font-medium tracking-[0.04em] text-signal"
        >
          {initials(user.name)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] leading-tight font-medium text-chalk">{user.name}</span>
          <span className="mt-1 truncate font-mono text-[9px] leading-none tracking-[0.14em] text-mute uppercase">
            {roleLabel(user.role)}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onLogout}
        disabled={loggingOut}
        aria-label="Log out"
        title={loggingOut ? "Logging out…" : "Log out"}
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-control border border-line text-chalk transition-colors duration-150 hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loggingOut ? (
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : (
          <LogoutIcon className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}

const SIDEBAR_STORAGE_KEY = "ea.sidebar.collapsed";

function SidebarToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      className="absolute top-5 -right-3 z-10 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-line bg-sidebar text-chalk shadow-sm transition-colors duration-150 hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <ArrowLeftIcon
        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
          collapsed ? "rotate-180" : ""
        }`}
      />
    </button>
  );
}

export function AppShell() {
  const { user, permissions } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const { loggingOut, logout } = useLogout();
  const [androidBusy, setAndroidBusy] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null);
  const [headerPresent, setHeaderPresent] = useState(false);
  const navPanelRef = useRef<HTMLElement>(null);

  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Storage unavailable — the toggle still works for this session.
    }
  };

  const headerHost = useMemo(
    () => ({ slot: headerSlot, setPresent: setHeaderPresent }),
    [headerSlot],
  );

  useDialogFocus(navOpen, navPanelRef, () => setNavOpen(false));

  // Close the mobile drawer on navigation.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    if (navOpen) setNavOpen(false);
  }

  const openPasswordFromDrawer = () => {
    setNavOpen(false);
    setPasswordOpen(true);
  };

  const handleAndroidDownload = async () => {
    if (androidBusy) return;
    setAndroidBusy(true);
    try {
      await apiDownloadFile(
        "/app/android",
        "excel-sales.apk",
        "application/vnd.android.package-archive",
      );
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setAndroidBusy(false);
    }
  };

  const fallbackTitle = pageTitle(location.pathname);

  return (
    <div className="portal-canvas bg-fixed min-h-screen text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:inline-flex focus:items-center focus:rounded-control focus:border focus:border-border focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-focus"
      >
        Skip to content
      </a>
      <aside
        className={`theme-dark fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-sidebar transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex ${
          collapsed ? "w-[72px]" : "w-60"
        }`}
      >
        <SidebarToggle collapsed={collapsed} onToggle={toggleSidebar} />
        <div className="flex h-[72px] shrink-0 items-center border-b border-line">
          {collapsed ? (
            <Link
              to="/"
              aria-label="Excel Abrasives — Dashboard"
              title="Dashboard"
              className="group mx-auto flex cursor-pointer items-center justify-center rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <img
                src="/brand/logo-chip.png"
                alt=""
                width={320}
                height={320}
                className="h-9 w-9 shrink-0 rounded-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5"
              />
            </Link>
          ) : (
            <div className="min-w-0 flex-1">
              <Brand />
            </div>
          )}
        </div>
        <SidebarNav permissions={permissions} collapsed={collapsed} />
        {user ? (
          <AccountBlock
            user={user}
            loggingOut={loggingOut}
            collapsed={collapsed}
            onChangePassword={() => setPasswordOpen(true)}
            onLogout={() => void logout()}
          />
        ) : null}
      </aside>

      {navOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-ink/70 lg:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNavOpen(false);
          }}
        >
          <aside
            ref={navPanelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="theme-dark flex h-full w-64 max-w-[82vw] flex-col border-r border-line bg-sidebar shadow-[24px_0_48px_-24px_rgba(0,0,0,0.65)] focus:outline-none"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-line">
              <div className="min-w-0 flex-1">
                <Brand onNavigate={() => setNavOpen(false)} />
              </div>
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                aria-label="Close navigation"
                className="mr-3 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-control border border-line text-chalk transition-colors hover:border-signal hover:text-signal"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <SidebarNav permissions={permissions} onNavigate={() => setNavOpen(false)} />
            {user ? (
              <AccountBlock
                user={user}
                loggingOut={loggingOut}
                onChangePassword={openPasswordFromDrawer}
                onLogout={() => void logout()}
              />
            ) : null}
          </aside>
        </div>
      ) : null}

      <div
        className={`flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 ease-out motion-reduce:transition-none ${
          collapsed ? "lg:pl-[72px]" : "lg:pl-60"
        }`}
      >
        <header className="theme-dark sticky top-0 z-20 border-b border-line bg-sidebar">
          <div className="mx-auto flex min-h-20 w-full max-w-[1440px] items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6 sm:py-3.5 lg:px-8 lg:py-4">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-control border border-line text-chalk transition-colors hover:border-signal hover:text-signal lg:hidden"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {!headerPresent ? (
                <span className="min-w-0 truncate text-lg leading-tight font-bold tracking-[-0.02em] text-chalk sm:text-[22px]">
                  {fallbackTitle}
                </span>
              ) : null}
              <div ref={setHeaderSlot} className="min-w-0 flex-1" />
            </div>
            {user?.role === "SALES_EXEC" ? (
              <Button
                variant="primary"
                size="sm"
                loading={androidBusy}
                aria-label="Get App"
                icon={<DownloadIcon className="h-3.5 w-3.5 shrink-0" />}
                onClick={() => void handleAndroidDownload()}
                className="shrink-0"
              >
                <span className="hidden sm:inline">Get App</span>
              </Button>
            ) : null}
            <NotificationsBell />
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 py-5 focus:outline-none sm:px-6 lg:px-8">
          {user?.mustChangePassword ? (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-sm text-ink"
            >
              <span className="flex items-center gap-2">
                <AlertIcon className="h-4 w-4 shrink-0 text-warning" />
                <span>Your account is using a temporary password. Change it to keep your account secure.</span>
              </span>
              <Button variant="secondary" size="sm" onClick={() => setPasswordOpen(true)}>
                Change password
              </Button>
            </div>
          ) : null}
          <PageHeaderHostContext.Provider value={headerHost}>
            <Outlet />
          </PageHeaderHostContext.Provider>
        </main>
      </div>

      {passwordOpen || user?.mustChangePassword ? (
        <ChangePasswordModal
          forced={Boolean(user?.mustChangePassword)}
          onClose={() => setPasswordOpen(false)}
        />
      ) : null}
    </div>
  );
}
