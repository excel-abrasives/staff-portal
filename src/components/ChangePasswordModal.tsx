import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { parseFieldErrors, apiPost } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "./Toast";
import { Button } from "./Button";
import { ErrorBanner } from "./ErrorBanner";
import { FormField, PasswordInput } from "./FormField";
import { Modal } from "./Modal";

export function ChangePasswordModal({ onClose, forced = false }: { onClose: () => void; forced?: boolean }) {
  const { refresh } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!currentPassword) errors.currentPassword = "Enter your current password";
    if (newPassword.length < 8) errors.newPassword = "New password must be at least 8 characters";
    else if (currentPassword && newPassword === currentPassword) {
      errors.newPassword = "Choose a password different from your current password";
    }
    if (confirmPassword !== newPassword) errors.confirmPassword = "Passwords do not match";
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await apiPost("/auth/change-password", { currentPassword, newPassword });
      await refresh();
      // Refetch any screens that were blocked while mustChangePassword was set.
      void queryClient.invalidateQueries();
      toast.show("Password changed");
      onClose();
    } catch (err) {
      const { fieldErrors: mapped, formError } = parseFieldErrors(
        err,
        new Set(["currentPassword", "newPassword"]),
      );
      setFieldErrors(mapped);
      setFormError(formError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting && !forced) onClose();
      }}
      title={forced ? "Change your temporary password" : "Change password"}
      footer={
        <>
          {forced ? null : (
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
          )}
          <Button type="submit" form="change-password-form" loading={submitting}>
            Change password
          </Button>
        </>
      }
    >
      {forced ? (
        <p className="mb-3 text-sm leading-relaxed text-muted">
          Your account is using a temporary password. Choose a new password to continue.
        </p>
      ) : null}
      <form id="change-password-form" onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <FormField label="Current password" htmlFor="cp-current" required error={fieldErrors.currentPassword}>
          <PasswordInput
            id="cp-current"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </FormField>
        <FormField
          label="New password"
          htmlFor="cp-new"
          required
          hint="Minimum 8 characters."
          error={fieldErrors.newPassword}
        >
          <PasswordInput
            id="cp-new"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </FormField>
        <FormField label="Confirm new password" htmlFor="cp-confirm" required error={fieldErrors.confirmPassword}>
          <PasswordInput
            id="cp-confirm"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </FormField>
        {formError ? <ErrorBanner>{formError}</ErrorBanner> : null}
      </form>
    </Modal>
  );
}
