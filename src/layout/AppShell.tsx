import { useEffect, useMemo, useState, type ComponentType, type SVGProps } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { apiErrorMessage } from "../lib/api";
import type { Session } from "../lib/types";
import { ChangePasswordModal } from "../components/ChangePasswordModal";
import { Button } from "../components/Button";
import { useToast } from "../components/Toast";
import {
  AlertIcon,
  BoxIcon,
  CloseIcon,
  FactoryIcon,
  FileTextIcon,
  InboxIcon,
  LayersIcon,
  LogoutIcon,
  MenuIcon,
  RedirectIcon,
  SlidersIcon,
  UsersIcon,
} from "../components/Icons";
import { PageHeaderHostContext } from "./headerHost";

interface NavItem {
  to: string;
  label: string;
  permission: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Website",
    items: [
      { to: "/products", label: "Products", permission: "products.manage", icon: BoxIcon },
      { to: "/categories", label: "Categories", permission: "products.manage", icon: LayersIcon },
      { to: "/industries", label: "Industries", permission: "products.manage", icon: FactoryIcon },
      { to: "/enquiries", label: "Enquiries", permission: "enquiries.manage", icon: InboxIcon },
      { to: "/pages", label: "Pages", permission: "products.manage", icon: FileTextIcon },
      { to: "/redirects", label: "Redirects", permission: "products.manage", icon: RedirectIcon },
    ],
  },
  {
    label: "Admin",
    items: [
      { to: "/users", label: "Users", permission: "users.manage", icon: UsersIcon },
      { to: "/settings", label: "Settings", permission: "settings.manage", icon: SlidersIcon },
    ],
  },
];

function pageTitle(pathname: string): string {
  if (pathname === "/") return "Home";
  if (pathname === "/products") return "Products";
  if (pathname === "/products/new") return "New product";
  if (pathname.startsWith("/products/")) return "Edit product";
  if (pathname === "/categories") return "Categories";
  if (pathname === "/industries") return "Industries";
  if (pathname === "/enquiries") return "Enquiries";
  if (pathname === "/pages") return "Pages";
  if (pathname === "/redirects") return "Redirects";
  if (pathname === "/users") return "Users";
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
        const visible = group.items.filter((item) => permissions.includes(item.permission));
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
                      `flex items-center justify-between gap-2 px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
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
                        {isActive ? <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-signal" /> : null}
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
        <img
          src="/brand/logo-chip.png"
          alt=""
          width={320}
          height={320}
          className="h-9 w-9 shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5"
        />
        <span className="flex min-w-0 flex-col">
          <span className="text-[13px] leading-none font-semibold tracking-[0.02em] whitespace-nowrap text-chalk">
            EXCEL ABRASIVES
          </span>
          <span className="mt-1.5 font-mono text-[8px] leading-none tracking-[0.22em] text-mute uppercase">
            Staff Portal
          </span>
        </span>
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
        className="flex min-w-0 flex-1 items-center gap-2.5 px-1.5 py-1.5 text-left transition-colors duration-150 hover:bg-sidebar-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center border border-line bg-panel font-mono text-[11px] leading-none font-medium tracking-[0.04em] text-signal"
        >
          {initials(user.name)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] leading-tight font-medium text-chalk">{user.name}</span>
          <span className="mt-1 truncate font-mono text-[9px] leading-none tracking-[0.14em] text-mute uppercase">
            {user.role}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onLogout}
        disabled={loggingOut}
        aria-label="Log out"
        title={loggingOut ? "Logging out…" : "Log out"}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center border border-line text-chalk transition-colors duration-150 hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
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
  const { user, permissions, logout } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null);
  const [headerPresent, setHeaderPresent] = useState(false);

  const headerHost = useMemo(
    () => ({ slot: headerSlot, setPresent: setHeaderPresent }),
    [headerSlot],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    if (navOpen) document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [navOpen]);

  // Close the mobile drawer on navigation.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    if (navOpen) setNavOpen(false);
  }

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      toast.show(
        `Could not sign out — you are still signed in. ${apiErrorMessage(err)} Try again.`,
        "error",
      );
    } finally {
      setLoggingOut(false);
    }
  };

  const openPasswordFromDrawer = () => {
    setNavOpen(false);
    setPasswordOpen(true);
  };

  const fallbackTitle = pageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-bg text-ink">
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
            onLogout={() => void handleLogout()}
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
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="theme-dark flex h-full w-64 max-w-[82vw] flex-col border-r border-line bg-sidebar shadow-[24px_0_48px_-24px_rgba(0,0,0,0.65)]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-line">
              <div className="min-w-0 flex-1">
                <Brand onNavigate={() => setNavOpen(false)} />
              </div>
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                aria-label="Close navigation"
                className="mr-3 inline-flex h-9 w-9 shrink-0 items-center justify-center border border-line text-chalk transition-colors hover:border-signal hover:text-signal"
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
                onLogout={() => void handleLogout()}
              />
            ) : null}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-60">
        <header className="theme-dark sticky top-0 z-20 border-b border-line bg-topbar">
          <div className="mx-auto flex min-h-20 w-full max-w-[1440px] items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6 sm:py-3.5 lg:px-8 lg:py-4">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-line text-chalk transition-colors hover:border-signal hover:text-signal lg:hidden"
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
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">
          {user?.mustChangePassword ? (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-sm text-ink"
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

      {passwordOpen ? <ChangePasswordModal onClose={() => setPasswordOpen(false)} /> : null}
    </div>
  );
}
