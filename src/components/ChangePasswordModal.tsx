import { useState, type FormEvent } from "react";
import { apiErrorMessage, apiFieldErrors, apiPost } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "./Toast";
import { Button } from "./Button";
import { FormField, inputClass } from "./FormField";
import { Modal } from "./Modal";

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const { refresh } = useAuth();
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
    if (confirmPassword !== newPassword) errors.confirmPassword = "Passwords do not match";
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await apiPost("/auth/change-password", { currentPassword, newPassword });
      await refresh();
      toast.show("Password changed");
      onClose();
    } catch (err) {
      const details = apiFieldErrors(err);
      const mapped: Record<string, string> = {};
      if (details.currentPassword) mapped.currentPassword = details.currentPassword;
      if (details.newPassword) mapped.newPassword = details.newPassword;
      setFieldErrors(mapped);
      if (Object.keys(mapped).length === 0) {
        setFormError(apiErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Change password"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="change-password-form" loading={submitting}>
            Change password
          </Button>
        </>
      }
    >
      <form id="change-password-form" onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <FormField label="Current password" htmlFor="cp-current" required error={fieldErrors.currentPassword}>
          <input
            id="cp-current"
            type="password"
            autoComplete="current-password"
            className={inputClass}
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
          <input
            id="cp-new"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </FormField>
        <FormField label="Confirm new password" htmlFor="cp-confirm" required error={fieldErrors.confirmPassword}>
          <input
            id="cp-confirm"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </FormField>
        {formError ? (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
