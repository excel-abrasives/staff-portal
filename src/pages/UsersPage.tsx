import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiFieldErrors, apiGet, apiPatch, apiPost, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatIST, nullIfBlank } from "../lib/format";
import { ALL_PERMISSIONS, PERMISSION_LABELS, ROLES } from "../lib/permissions";
import type { Paged, User } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { Drawer } from "../components/Drawer";
import { CheckboxField, FormField, IconInput, inputClass, selectClass } from "../components/FormField";
import { BanIcon, CheckIcon, KeyIcon, MailIcon, PhoneIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

type UserWithTempPassword = User & { temporaryPassword: string };

const KNOWN_FIELDS = new Set(["name", "email", "phone", "role", "permissions", "isActive"]);

const RECORD_LABELS: Record<string, string> = {
  customers: "customers",
  proformas: "proformas",
  proformaRevisions: "proforma revisions",
  payments: "payments",
  dispatchEntries: "dispatch entries",
  shares: "shares",
  ledgerAdjustments: "ledger adjustments",
  visits: "visits",
  visitPhotos: "visit photos",
};

function blockingRecordsSummary(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null;
  const records = err.details?.records;
  if (!records || typeof records !== "object") return null;
  const parts = Object.entries(records as Record<string, unknown>)
    .filter(([, count]) => typeof count === "number" && count > 0)
    .map(([key, count]) => `${RECORD_LABELS[key] ?? key} (${count})`);
  return parts.length > 0 ? `Referenced by: ${parts.join(", ")}` : null;
}

export function UsersPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user: currentUser } = useAuth();

  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; user: User } | null>(null);
  const [tempPassword, setTempPassword] = useState<{ label: string; password: string } | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<{ user: User; nextActive: boolean } | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const query = useQuery({
    queryKey: ["users"],
    queryFn: () => apiGet<Paged<User>>("/users"),
  });

  const users = query.data?.items ?? [];

  const showTempPassword = (label: string, password: string) => {
    setTempPassword({ label, password });
    setCopyState("idle");
  };

  const handleCopy = async () => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword.password);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  };

  const confirmReset = async () => {
    if (!resetTarget) return;
    setResetting(true);
    setResetError(null);
    try {
      const result = await apiPost<{ temporaryPassword: string }>(`/users/${resetTarget.id}/reset-password`);
      showTempPassword(
        `${resetTarget.name}${resetTarget.email ? ` (${resetTarget.email})` : ""}`,
        result.temporaryPassword,
      );
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.show("Password reset — copy the temporary password now");
      setResetTarget(null);
    } catch (err) {
      setResetError(apiErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  const confirmToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    setToggleError(null);
    try {
      await apiPatch<User>(`/users/${toggleTarget.user.id}`, { isActive: toggleTarget.nextActive });
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.show(toggleTarget.nextActive ? "User reactivated" : "User deactivated");
      setToggleTarget(null);
    } catch (err) {
      setToggleError(apiErrorMessage(err));
    } finally {
      setToggling(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiDelete(`/users/${deleteTarget.id}`);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.show("User deleted");
      setDeleteTarget(null);
    } catch (err) {
      const summary = blockingRecordsSummary(err);
      setDeleteError(summary ? `${apiErrorMessage(err)} — ${summary}` : apiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<User>[] = [
    {
      key: "name",
      header: "Name",
      cell: (user) => <span className="font-medium text-ink">{user.name}</span>,
    },
    {
      key: "email",
      header: "Email",
      cell: (user) => <span className="font-mono text-xs">{user.email || "—"}</span>,
    },
    {
      key: "phone",
      header: "Phone",
      cell: (user) => <span className="font-mono text-xs whitespace-nowrap">{user.phone || "—"}</span>,
    },
    {
      key: "role",
      header: "Role",
      cell: (user) => <Badge tone="neutral">{user.role}</Badge>,
    },
    {
      key: "isActive",
      header: "Status",
      className: "whitespace-nowrap",
      cell: (user) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={user.isActive ? "success" : "neutral"}>{user.isActive ? "Active" : "Inactive"}</Badge>
          {user.mustChangePassword ? (
            <span className="font-mono text-[10px] tracking-[0.04em] whitespace-nowrap text-warning uppercase">
              Temp password pending
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "permissions",
      header: "Permissions",
      cell: (user) => (
        <span
          className="whitespace-nowrap font-mono text-xs tabular-nums"
          title={user.permissions.map((flag) => PERMISSION_LABELS[flag] ?? flag).join("\n")}
        >
          {user.permissions.length} / {ALL_PERMISSIONS.length}
        </span>
      ),
    },
    {
      key: "lastLoginAt",
      header: "Last login",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (user) => formatIST(user.lastLoginAt),
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      cell: (user) => {
        const isSelf = currentUser?.id === user.id;
        return (
          <div className="flex flex-wrap gap-1">
            <Button
              variant="secondary"
              size="sm"
              icon={<KeyIcon className="h-3.5 w-3.5 shrink-0" />}
              onClick={() => {
                setResetError(null);
                setResetTarget(user);
              }}
            >
              Reset password
            </Button>
            {user.isActive ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                icon={<BanIcon className="h-3.5 w-3.5 shrink-0" />}
                disabled={isSelf}
                disabledReason={isSelf ? "You cannot deactivate your own account" : undefined}
                onClick={() => {
                  setToggleError(null);
                  setToggleTarget({ user, nextActive: false });
                }}
              >
                Deactivate
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon={<CheckIcon className="h-3.5 w-3.5 shrink-0" />}
                onClick={() => {
                  setToggleError(null);
                  setToggleTarget({ user, nextActive: true });
                }}
              >
                Reactivate
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              icon={<TrashIcon className="h-3.5 w-3.5 shrink-0" />}
              disabled={user.isActive}
              disabledReason={user.isActive ? "Deactivate the user before deleting" : undefined}
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(user);
              }}
            >
              Delete
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Staff accounts, roles and permission flags. The API is the guard for every action."
        actions={
          <Button icon={<PlusIcon className="h-4 w-4 shrink-0" />} onClick={() => setDrawer({ mode: "create" })}>
            New user
          </Button>
        }
      />

      {tempPassword ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 border border-warning/40 bg-warning-soft p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Temporary password for {tempPassword.label}</h2>
              <p className="mt-1 text-xs leading-relaxed text-warning">
                This password is shown only once. Copy it now and share it securely — it will not be displayed again.
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setTempPassword(null)}>
              Dismiss
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="select-all border border-line bg-ink px-3 py-1.5 font-mono text-sm text-signal">
              {tempPassword.password}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
              {copyState === "copied" ? "Copied" : "Copy password"}
            </Button>
            {copyState === "error" ? (
              <span role="alert" className="text-xs font-medium text-danger">
                Copy failed — select the password and copy it manually.
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {query.isLoading ? (
        <LoadingSkeleton label="Loading users…" />
      ) : query.isError ? (
        <QueryErrorState
          title="Couldn't load users"
          error={query.error}
          permission="users.manage"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={users}
          rowKey={(user) => user.id}
          caption="Users"
          rowLabel={(user) => `Edit user ${user.name}`}
          onRowClick={(user) => setDrawer({ mode: "edit", user })}
          minWidthClass="min-w-[980px]"
          empty={
            <EmptyState
              title="No users yet"
              message="Create a user account to give a staff member portal access."
              action={
                <Button
                  size="sm"
                  icon={<PlusIcon className="h-4 w-4 shrink-0" />}
                  onClick={() => setDrawer({ mode: "create" })}
                >
                  New user
                </Button>
              }
            />
          }
        />
      )}

      {drawer ? (
        <UserDrawer
          key={drawer.mode === "edit" ? drawer.user.id : "create"}
          user={drawer.mode === "edit" ? drawer.user : null}
          onClose={() => setDrawer(null)}
          onCreated={(created) => {
            void queryClient.invalidateQueries({ queryKey: ["users"] });
            setDrawer(null);
            showTempPassword(
              `${created.name}${created.email ? ` (${created.email})` : ""}`,
              created.temporaryPassword,
            );
          }}
          onUpdated={() => {
            void queryClient.invalidateQueries({ queryKey: ["users"] });
            setDrawer(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={resetTarget !== null}
        title={`Reset password for "${resetTarget?.name ?? ""}"?`}
        message={`A new temporary password will be generated and shown once. ${resetTarget?.name ?? "This user"}'s current password stops working and all of their signed-in sessions are revoked.`}
        confirmLabel="Reset password"
        confirmText="RESET"
        tone="primary"
        confirmIcon={<KeyIcon className="h-4 w-4 shrink-0" />}
        loading={resetting}
        error={resetError}
        onCancel={() => {
          setResetTarget(null);
          setResetError(null);
        }}
        onConfirm={() => void confirmReset()}
      />

      <ConfirmDialog
        open={toggleTarget !== null}
        title={
          toggleTarget
            ? toggleTarget.nextActive
              ? `Reactivate "${toggleTarget.user.name}"?`
              : `Deactivate "${toggleTarget.user.name}"?`
            : ""
        }
        message={
          toggleTarget
            ? toggleTarget.nextActive
              ? "The user will be able to sign in again with their existing password."
              : "The user will be blocked from signing in and all of their sessions are revoked immediately."
            : ""
        }
        confirmLabel={toggleTarget?.nextActive ? "Reactivate" : "Deactivate"}
        confirmText={toggleTarget && !toggleTarget.nextActive ? "DEACTIVATE" : undefined}
        confirmIcon={
          toggleTarget?.nextActive ? (
            <CheckIcon className="h-4 w-4 shrink-0" />
          ) : (
            <BanIcon className="h-4 w-4 shrink-0" />
          )
        }
        loading={toggling}
        error={toggleError}
        onCancel={() => {
          setToggleTarget(null);
          setToggleError(null);
        }}
        onConfirm={() => void confirmToggle()}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete user "${deleteTarget?.name ?? ""}"?`}
        message={`This permanently deletes the account "${deleteTarget?.name ?? ""}", including its sessions, devices, notifications and tokens. This cannot be undone. Users with business records (customers, PIs, payments, visits, etc.) cannot be deleted and must stay deactivated instead.`}
        confirmLabel="Delete user"
        confirmText="DELETE"
        tone="danger"
        loading={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

function UserDrawer({
  user,
  onClose,
  onCreated,
  onUpdated,
}: {
  user: User | null;
  onClose: () => void;
  onCreated: (created: UserWithTempPassword) => void;
  onUpdated: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [role, setRole] = useState<string>(user?.role ?? "EDITOR");
  const [isActive, setIsActive] = useState(user?.isActive ?? true);
  const [permissions, setPermissions] = useState<string[]>(() =>
    user ? user.permissions.filter((flag) => (ALL_PERMISSIONS as readonly string[]).includes(flag)) : [],
  );
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const isAdminRole = role === "ADMIN";

  const togglePermission = (flag: string, checked: boolean) => {
    setPermissions((previous) =>
      checked ? [...new Set([...previous, flag])] : previous.filter((value) => value !== flag),
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const localErrors: Record<string, string> = {};
    if (!name.trim()) localErrors.name = "Name is required";
    if (!email.trim() && !phone.trim()) localErrors.email = "Enter an email, a phone, or both";
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setSaving(true);
    const basePayload: Record<string, unknown> = {
      name: name.trim(),
      email: nullIfBlank(email),
      phone: nullIfBlank(phone),
      role,
      isActive,
    };
    if (!isAdminRole) basePayload.permissions = permissions;

    try {
      if (user) {
        await apiPatch<User>(`/users/${user.id}`, basePayload);
        toast.show("User saved");
        onUpdated();
      } else {
        const created = await apiPost<UserWithTempPassword>("/users", basePayload);
        toast.show("User created");
        onCreated(created);
      }
    } catch (err) {
      const details = apiFieldErrors(err);
      const mapped: Record<string, string> = {};
      const other: string[] = [];
      for (const [key, message] of Object.entries(details)) {
        const root = key.split(".")[0] ?? key;
        if (KNOWN_FIELDS.has(root)) mapped[root] = message;
        else other.push(`${key}: ${message}`);
      }
      setFieldErrors(mapped);
      if (other.length > 0 || Object.keys(mapped).length === 0) {
        setFormError(other.length > 0 ? `${apiErrorMessage(err)} — ${other.join("; ")}` : apiErrorMessage(err));
      } else {
        setFormError(apiErrorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      width="lg"
      title={user ? `Edit user: ${user.name}` : "New user"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="user-form"
            loading={saving}
            icon={user ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />}
          >
            {user ? "Save user" : "Create user"}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        {formError ? (
          <p role="alert" className="border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Name" htmlFor="user-name" required error={fieldErrors.name}>
            <input id="user-name" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
          </FormField>
          <FormField label="Role" htmlFor="user-role" required error={fieldErrors.role}>
            <select id="user-role" value={role} onChange={(event) => setRole(event.target.value)} className={selectClass}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Email" htmlFor="user-email" hint="Required for portal sign-in." error={fieldErrors.email}>
            <IconInput
              id="user-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              icon={<MailIcon className="h-4 w-4" />}
            />
          </FormField>
          <FormField label="Phone" htmlFor="user-phone" hint="Required for Android app sign-in." error={fieldErrors.phone}>
            <IconInput
              id="user-phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              icon={<PhoneIcon className="h-4 w-4" />}
            />
          </FormField>
        </div>

        <div className="mt-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink">Permissions</span>
            <span className="text-xs text-muted">
              {isAdminRole ? `All ${ALL_PERMISSIONS.length} (ADMIN)` : `${permissions.length} selected`}
            </span>
          </div>
          {fieldErrors.permissions ? (
            <p role="alert" className="mb-1 text-xs font-medium text-danger">
              {fieldErrors.permissions}
            </p>
          ) : null}
          {isAdminRole ? (
            <p className="mb-2 border border-info/25 bg-info-soft px-3 py-2 text-xs leading-relaxed text-info">
              ADMIN users always have every permission flag. The API returns the full effective list.
            </p>
          ) : null}
          <div className="flex flex-col gap-2.5 border border-border bg-surface-2/40 p-3">
            {ALL_PERMISSIONS.map((flag) => (
              <CheckboxField
                key={flag}
                label={
                  <span>
                    <span className="font-mono text-xs text-ink">{flag}</span>
                    <span className="block text-xs text-muted">{PERMISSION_LABELS[flag]}</span>
                  </span>
                }
                checked={isAdminRole ? true : permissions.includes(flag)}
                disabled={isAdminRole}
                onChange={(checked) => togglePermission(flag, checked)}
              />
            ))}
          </div>
        </div>

        <CheckboxField
          label="Active"
          hint="Inactive users cannot sign in; deactivating revokes their sessions."
          checked={isActive}
          onChange={setIsActive}
        />
        {!user ? (
          <p className="text-xs text-muted">
            A temporary password will be generated and shown once after the user is created.
          </p>
        ) : null}
      </form>
    </Drawer>
  );
}
