import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ChangePasswordModal } from "../components/ChangePasswordModal";
import { Button } from "../components/Button";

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
    <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => {
        const visible = group.items.filter((item) => permissions.includes(item.permission));
        if (visible.length === 0) return null;
        return (
          <div key={group.label}>
            <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                      `block rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-sidebar-hover text-white"
                          : "text-slate-300 hover:bg-sidebar-hover hover:text-white"
                      }`
                    }
                  >
                    {item.label}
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

function Brand() {
  return (
    <div className="border-b border-white/10 px-4 py-4">
      <p className="text-sm font-semibold tracking-tight text-white">Excel Abrasives</p>
      <p className="text-xs text-slate-400">Staff portal</p>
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
    <div className="min-h-screen bg-bg">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar lg:flex">
        <Brand />
        <SidebarNav permissions={permissions} />
      </aside>

      {navOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-sidebar/60 lg:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNavOpen(false);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="flex h-full w-64 max-w-[80vw] flex-col bg-sidebar shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-white/10">
              <div className="flex-1">
                <Brand />
              </div>
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                aria-label="Close navigation"
                className="mr-3 rounded px-2 py-1 text-slate-300 hover:bg-sidebar-hover hover:text-white"
              >
                ✕
              </button>
            </div>
            <SidebarNav permissions={permissions} onNavigate={() => setNavOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-border bg-surface">
          <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
              className="rounded-md border border-border px-2 py-1.5 text-sm text-ink hover:bg-surface-2 lg:hidden"
            >
              ☰
            </button>
            <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink">{title}</span>
            <div className="flex items-center gap-2 sm:gap-3">
              {user ? (
                <div className="hidden text-right sm:block">
                  <p className="max-w-[12rem] truncate text-sm font-medium text-ink">{user.name}</p>
                  <p className="text-xs text-muted">{user.role}</p>
                </div>
              ) : null}
              <Button variant="ghost" size="sm" onClick={() => setPasswordOpen(true)}>
                Change password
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
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-sm text-ink"
            >
              <span>Your account is using a temporary password. Change it to keep your account secure.</span>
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
