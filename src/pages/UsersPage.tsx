import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiGet, apiPatch, apiPost, ApiError, parseFieldErrors } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatIST, nullIfBlank } from "../lib/format";
import {
  ALL_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLES,
  permissionMessage,
  roleLabel,
} from "../lib/permissions";
import { useConfirmAction } from "../lib/useConfirmAction";
import type { Paged, User } from "../lib/types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type Column } from "../components/DataTable";
import { FieldError } from "../components/ErrorBanner";
import { FormDrawer } from "../components/FormDrawer";
import { GlassCard } from "../components/GlassCard";
import { CheckboxField, FormField, IconInput, inputClass, selectClass } from "../components/FormField";
import { BanIcon, CheckIcon, KeyIcon, MailIcon, PhoneIcon, PlusIcon, SaveIcon, TrashIcon } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, QueryErrorState, LoadingSkeleton } from "../components/States";
import { useToast } from "../components/Toast";

type UserWithTempPassword = User & { temporaryPassword: string };

const ROLE_HINTS: Record<string, string> = {
  ADMIN: "Administrator — has every permission across the website, sales desk and user management.",
  MANAGER: "Manager — oversees customers, PIs, visits, reports and imports; read-only on the sales desk.",
  SALES_EXEC: "Sales executive — works customers, PIs, payment claims and visits; sees only their own records.",
  DISPATCH: "Dispatch desk — marks PIs dispatched and views the sales desk.",
  EDITOR: "Website editor — manages the website catalogue and enquiries.",
};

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
  const { user: currentUser } = useAuth();

  const [drawer, setDrawer] = useState<{ mode: "create" } | { mode: "edit"; user: User } | null>(null);
  const [tempPassword, setTempPassword] = useState<{ label: string; password: string } | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  const query = useQuery({
    queryKey: ["users"],
    queryFn: ({ signal }) => apiGet<Paged<User>>("/users", signal),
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

  const resetPassword = useConfirmAction<User, { temporaryPassword: string }>({
    action: async (user) => {
      const result = await apiPost<{ temporaryPassword: string }>(`/users/${user.id}/reset-password`);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      return result;
    },
    successMessage: "Password reset — copy the temporary password now",
    onSuccess: (result, user) => {
      showTempPassword(`${user.name}${user.email ? ` (${user.email})` : ""}`, result.temporaryPassword);
    },
  });

  const toggleUser = useConfirmAction<{ user: User; nextActive: boolean }>({
    action: async ({ user, nextActive }) => {
      await apiPatch<User>(`/users/${user.id}`, { isActive: nextActive });
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    successMessage: ({ nextActive }) => (nextActive ? "User reactivated" : "User deactivated"),
  });

  const deleteUser = useConfirmAction<User>({
    action: async (user) => {
      await apiDelete(`/users/${user.id}`);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    successMessage: "User deleted",
    formatError: (err) => {
      const summary = blockingRecordsSummary(err);
      return summary ? `${apiErrorMessage(err)} — ${summary}` : apiErrorMessage(err);
    },
  });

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
      cell: (user) => <Badge tone="neutral">{roleLabel(user.role)}</Badge>,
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
          title={user.permissions
            .map((flag) => permissionMessage(flag))
            .filter((message): message is string => Boolean(message))
            .join("\n")}
        >
          {user.permissions.length} of {ALL_PERMISSIONS.length}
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
        const selfHintId = `user-self-hint-${user.id}`;
        const activeHintId = `user-active-hint-${user.id}`;
        return (
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap gap-1">
              <Button
                variant="secondary"
                size="sm"
                icon={<KeyIcon className="h-3.5 w-3.5 shrink-0" />}
                onClick={() => resetPassword.request(user)}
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
                  aria-describedby={isSelf ? selfHintId : undefined}
                  onClick={() => toggleUser.request({ user, nextActive: false })}
                >
                  Deactivate
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<CheckIcon className="h-3.5 w-3.5 shrink-0" />}
                  onClick={() => toggleUser.request({ user, nextActive: true })}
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
                aria-describedby={user.isActive ? activeHintId : undefined}
                onClick={() => deleteUser.request(user)}
              >
                Delete
              </Button>
            </div>
            {isSelf && user.isActive ? (
              <p id={selfHintId} className="text-[11px] text-muted">
                You cannot deactivate your own account.
              </p>
            ) : null}
            {user.isActive ? (
              <p id={activeHintId} className="text-[11px] text-muted">
                Deactivate the user before deleting.
              </p>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Staff accounts, roles and what each person can do."
        actions={
          <Button
            icon={<PlusIcon className="h-4 w-4 shrink-0" />}
            aria-haspopup="dialog"
            aria-expanded={drawer !== null}
            aria-controls="user-drawer"
            onClick={() => setDrawer({ mode: "create" })}
          >
            New user
          </Button>
        }
      />

      {tempPassword ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 rounded-control border border-warning/40 bg-warning-soft p-4"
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
            <code className="select-all rounded-control border border-line bg-ink px-3 py-1.5 font-mono text-sm text-signal">
              {tempPassword.password}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
              {copyState === "copied" ? "Copied" : "Copy password"}
            </Button>
            {copyState === "error" ? (
              <FieldError>Copy failed — select the password and copy it manually.</FieldError>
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
                  aria-haspopup="dialog"
                  aria-expanded={drawer !== null}
                  aria-controls="user-drawer"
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
        open={resetPassword.target !== null}
        title={`Reset password for "${resetPassword.target?.name ?? ""}"?`}
        message={`A new temporary password will be generated and shown once. ${resetPassword.target?.name ?? "This user"}'s current password stops working and all of their signed-in sessions are revoked.`}
        confirmLabel="Reset password"
        confirmText="RESET"
        tone="primary"
        confirmIcon={<KeyIcon className="h-4 w-4 shrink-0" />}
        loading={resetPassword.loading}
        error={resetPassword.error}
        onCancel={resetPassword.cancel}
        onConfirm={() => void resetPassword.confirm()}
      />

      <ConfirmDialog
        open={toggleUser.target !== null}
        title={
          toggleUser.target
            ? toggleUser.target.nextActive
              ? `Reactivate "${toggleUser.target.user.name}"?`
              : `Deactivate "${toggleUser.target.user.name}"?`
            : ""
        }
        message={
          toggleUser.target
            ? toggleUser.target.nextActive
              ? "The user will be able to sign in again with their existing password."
              : "The user will be blocked from signing in and all of their sessions are revoked immediately."
            : ""
        }
        confirmLabel={toggleUser.target?.nextActive ? "Reactivate" : "Deactivate"}
        confirmText={toggleUser.target && !toggleUser.target.nextActive ? "DEACTIVATE" : undefined}
        confirmIcon={
          toggleUser.target?.nextActive ? (
            <CheckIcon className="h-4 w-4 shrink-0" />
          ) : (
            <BanIcon className="h-4 w-4 shrink-0" />
          )
        }
        loading={toggleUser.loading}
        error={toggleUser.error}
        onCancel={toggleUser.cancel}
        onConfirm={() => void toggleUser.confirm()}
      />

      <ConfirmDialog
        open={deleteUser.target !== null}
        title={`Delete user "${deleteUser.target?.name ?? ""}"?`}
        message={`This permanently deletes the account "${deleteUser.target?.name ?? ""}", including its sessions, devices, notifications and tokens. This cannot be undone. Users with business records (customers, PIs, payments, visits, etc.) cannot be deleted and must stay deactivated instead.`}
        confirmLabel="Delete user"
        confirmText="DELETE"
        tone="danger"
        loading={deleteUser.loading}
        error={deleteUser.error}
        onCancel={deleteUser.cancel}
        onConfirm={() => void deleteUser.confirm()}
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
    user && user.role !== "ADMIN"
      ? user.permissions.filter((flag) => (ALL_PERMISSIONS as readonly string[]).includes(flag))
      : [],
  );
  const [permissionsTouched, setPermissionsTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const isAdminRole = role === "ADMIN";
  // Until the admin edits a checkbox, show what the backend will store: the existing
  // permissions on an unchanged role, or the new role's defaults on create / role change.
  const usingRoleDefaults =
    !permissionsTouched && (!user || role !== user.role);
  const displayedPermissions = isAdminRole
    ? [...ALL_PERMISSIONS]
    : usingRoleDefaults
      ? (ROLE_DEFAULT_PERMISSIONS[role] ?? [])
      : permissions;

  const handleRoleChange = (nextRole: string) => {
    setRole(nextRole);
  };

  const togglePermission = (flag: string, checked: boolean) => {
    setPermissionsTouched(true);
    setPermissions((previous) => {
      const base = usingRoleDefaults ? (ROLE_DEFAULT_PERMISSIONS[role] ?? []) : previous;
      return checked ? [...new Set([...base, flag])] : base.filter((value) => value !== flag);
    });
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
    if (!isAdminRole && permissionsTouched) basePayload.permissions = permissions;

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
      const parsed = parseFieldErrors(err, KNOWN_FIELDS);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title={user ? `Edit user: ${user.name}` : "New user"}
      onClose={onClose}
      formId="user-form"
      drawerId="user-drawer"
      onSubmit={handleSubmit}
      saving={saving}
      formError={formError}
      width="lg"
      submitLabel={user ? "Save user" : "Create user"}
      submitIcon={user ? <SaveIcon className="h-4 w-4 shrink-0" /> : <PlusIcon className="h-4 w-4 shrink-0" />}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Name" htmlFor="user-name" required error={fieldErrors.name}>
          <input id="user-name" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
        </FormField>
        <FormField
          label="Role"
          htmlFor="user-role"
          required
          hint={ROLE_HINTS[role]}
          error={fieldErrors.role}
        >
          <select id="user-role" value={role} onChange={(event) => handleRoleChange(event.target.value)} className={selectClass}>
            {ROLES.map((item) => (
              <option key={item} value={item}>
                {roleLabel(item)}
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
            {isAdminRole ? "All permissions included" : `${displayedPermissions.length} selected`}
          </span>
        </div>
        {fieldErrors.permissions ? (
          <FieldError className="mb-1">{fieldErrors.permissions}</FieldError>
        ) : null}
        {isAdminRole ? (
          <p className="mb-2 rounded-control border border-info/25 bg-info-soft px-3 py-2 text-xs leading-relaxed text-info">
            Admins automatically have every permission.
          </p>
        ) : usingRoleDefaults ? (
          <p className="mb-2 rounded-control border border-border bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">
            Showing the default permissions for this role. Tick or untick any to customise them.
          </p>
        ) : null}
        <GlassCard as="div" tone="subtle" padding="sm" className="flex flex-col gap-2.5">
          {ALL_PERMISSIONS.map((flag) => (
            <CheckboxField
              key={flag}
              label={permissionMessage(flag) ?? "Use this section"}
              checked={isAdminRole ? true : displayedPermissions.includes(flag)}
              disabled={isAdminRole}
              onChange={(checked) => togglePermission(flag, checked)}
            />
          ))}
        </GlassCard>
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
    </FormDrawer>
  );
}
