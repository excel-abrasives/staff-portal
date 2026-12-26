import { useMemo, useRef, useState, type ComponentType, type SVGProps } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { canSeePermission, roleLabel } from "../lib/permissions";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useLogout } from "../lib/useLogout";
import type { Session } from "../lib/types";
import { ChangePasswordModal } from "../components/ChangePasswordModal";
import { BrandLockup } from "../components/BrandLockup";
import { Button } from "../components/Button";
import { NotificationsBell } from "../components/NotificationsBell";
import {
  AlertIcon,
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
  RedirectIcon,
  ShieldIcon,
  SlidersIcon,
  TruckIcon,
  UsersIcon,
} from "../components/Icons";
import { PageHeaderHostContext } from "./headerHost";

interface NavItem {
  to: string;
  label: string;
  /** Required permission flag; omit for always-visible items. */
  permission?: string;
  /** Visible when the user has any one of these permission flags. */
  anyPermission?: string[];
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Website",
    items: [
      { to: "/", label: "Dashboard", icon: GridIcon, end: true },
      { to: "/products", label: "Products", permission: "products.manage", icon: BoxIcon },
      { to: "/categories", label: "Categories", permission: "products.manage", icon: LayersIcon },
      { to: "/industries", label: "Industries", permission: "products.manage", icon: FactoryIcon },
      { to: "/enquiries", label: "Enquiries", permission: "enquiries.manage", icon: InboxIcon },
      { to: "/pages", label: "Pages", permission: "products.manage", icon: FileTextIcon },
      { to: "/redirects", label: "Redirects", permission: "products.manage", icon: RedirectIcon },
    ],
  },
  {
    label: "Sales",
    items: [
      {
        to: "/customers",
        label: "Customers",
        anyPermission: ["sales.work", "proformas.view_all"],
        icon: UsersIcon,
      },
      {
        to: "/proformas",
        label: "PIs",
        anyPermission: ["sales.work", "proformas.view_all"],
        icon: FileTextIcon,
      },
      { to: "/approvals", label: "Payment approvals", permission: "payments.approve", icon: CheckIcon },
      {
        to: "/dispatch",
        label: "Dispatch",
        anyPermission: ["dispatch.mark", "proformas.view_all"],
        icon: TruckIcon,
      },
      {
        to: "/visits",
        label: "Visits",
        anyPermission: ["sales.work", "visits.view_all"],
        icon: MapPinIcon,
      },
      { to: "/audit", label: "Audit", permission: "reports.export", icon: ShieldIcon },
      { to: "/exports", label: "Exports", permission: "reports.export", icon: DownloadIcon },
    ],
  },
  {
    label: "Admin",
    items: [
      { to: "/users", label: "Users", permission: "users.manage", icon: UsersIcon },
      { to: "/transporters", label: "Transporters", permission: "settings.manage", icon: TruckIcon },
      { to: "/settings", label: "Settings", permission: "settings.manage", icon: SlidersIcon },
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
  if (pathname === "/pages") return "Pages";
  if (pathname === "/redirects") return "Redirects";
  if (pathname === "/customers") return "Customers";
  if (pathname === "/customers/import") return "Customer import";
  if (pathname.startsWith("/customers/")) return "Customer";
  if (pathname === "/proformas") return "PIs";
  if (pathname === "/proformas/new") return "New PI";
  if (pathname.startsWith("/proformas/")) return "PI";
  if (pathname === "/approvals") return "Approvals";
  if (pathname === "/dispatch") return "Dispatch";
  if (pathname === "/visits") return "Visits";
  if (pathname === "/audit") return "Audit log";
  if (pathname === "/exports") return "Exports";
  if (pathname === "/users") return "Users";
  if (pathname === "/transporters") return "Transporters";
  if (pathname === "/settings") return "Settings";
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
}: {
  permissions: string[];
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-5">
      {NAV_GROUPS.map((group) => {
        const visible = group.items.filter((item) => navItemVisible(item, permissions));
        if (visible.length === 0) return null;
        return (
          <div key={group.label}>
            <p className="mb-2 px-2.5 font-mono text-[10px] leading-none font-medium tracking-[0.18em] text-mute-2 uppercase">
              {group.label}
            </p>
            <ul className="flex flex-col gap-0.5">
              {visible.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
                        isActive
                          ? "bg-panel text-signal"
                          : "text-chalk/75 hover:bg-panel/60 hover:text-chalk"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <item.icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {isActive ? <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-signal" /> : null}
                      </>
                    )}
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
}: {
  user: Session["user"];
  loggingOut: boolean;
  onChangePassword: () => void;
  onLogout: () => void;
}) {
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

export function AppShell() {
  const { user, permissions } = useAuth();
  const location = useLocation();
  const { loggingOut, logout } = useLogout();
  const [navOpen, setNavOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null);
  const [headerPresent, setHeaderPresent] = useState(false);
  const navPanelRef = useRef<HTMLElement>(null);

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

  const fallbackTitle = pageTitle(location.pathname);

  return (
    <div className="portal-canvas bg-fixed min-h-screen text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:inline-flex focus:items-center focus:rounded-control focus:border focus:border-border focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-focus"
      >
        Skip to content
      </a>
      <aside className="theme-dark fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-sidebar lg:flex">
        <div className="shrink-0 border-b border-line">
          <Brand />
        </div>
        <SidebarNav permissions={permissions} />
        {user ? (
          <AccountBlock
            user={user}
            loggingOut={loggingOut}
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

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-60">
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
