import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ChangePasswordModal } from "../components/ChangePasswordModal";
import { Button } from "../components/Button";
import { AlertIcon, CloseIcon, MenuIcon } from "../components/Icons";

interface NavItem {
  to: string;
  label: string;
  permission: string;
  end?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Website",
    items: [
      { to: "/products", label: "Products", permission: "products.manage" },
      { to: "/categories", label: "Categories", permission: "products.manage" },
      { to: "/industries", label: "Industries", permission: "products.manage" },
      { to: "/enquiries", label: "Enquiries", permission: "enquiries.manage" },
      { to: "/pages", label: "Pages", permission: "products.manage" },
      { to: "/redirects", label: "Redirects", permission: "products.manage" },
    ],
  },
  {
    label: "Admin",
    items: [
      { to: "/users", label: "Users", permission: "users.manage" },
      { to: "/settings", label: "Settings", permission: "settings.manage" },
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
                        <span>{item.label}</span>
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

export function AppShell() {
  const { user, permissions, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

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
    } catch {
      // Local state is cleared by logout() in its finally block.
    } finally {
      setLoggingOut(false);
      navigate("/login", { replace: true });
    }
  };

  const title = pageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-bg text-ink">
      <aside className="theme-dark fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-sidebar lg:flex">
        <div className="border-b border-line">
          <Brand />
        </div>
        <SidebarNav permissions={permissions} />
        <div className="border-t border-line px-4 py-3">
          <p className="font-mono text-[9px] leading-none tracking-[0.18em] text-mute-2 uppercase">
            Faridabad · Since 1997
          </p>
        </div>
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
            <div className="flex items-center justify-between border-b border-line">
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
            <div className="border-t border-line px-4 py-3">
              <p className="font-mono text-[9px] leading-none tracking-[0.18em] text-mute-2 uppercase">
                Faridabad · Since 1997
              </p>
            </div>
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-60">
        <header className="theme-dark sticky top-0 z-20 border-b border-line bg-topbar">
          <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-line text-chalk transition-colors hover:border-signal hover:text-signal lg:hidden"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-[-0.01em] text-chalk">
              {title}
            </span>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {user ? (
                <div className="hidden text-right sm:block">
                  <p className="max-w-[12rem] truncate text-[13px] leading-tight font-medium text-chalk">{user.name}</p>
                  <p className="mt-0.5 font-mono text-[9px] leading-none tracking-[0.14em] text-mute uppercase">
                    {user.role}
                  </p>
                </div>
              ) : null}
              <Button variant="ghost" size="sm" aria-label="Change password" onClick={() => setPasswordOpen(true)}>
                <span className="sm:hidden">Password</span>
                <span className="hidden sm:inline">Change password</span>
              </Button>
              <Button variant="secondary" size="sm" loading={loggingOut} onClick={handleLogout}>
                Log out
              </Button>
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
          <Outlet />
        </main>
      </div>

      {passwordOpen ? <ChangePasswordModal onClose={() => setPasswordOpen(false)} /> : null}
    </div>
  );
}
