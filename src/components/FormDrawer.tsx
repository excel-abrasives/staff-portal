import type { FormEvent, ReactNode } from "react";
import { Button } from "./Button";
import { Drawer } from "./Drawer";
import { ErrorBanner } from "./ErrorBanner";

interface FormDrawerProps {
  title: string;
  onClose: () => void;
  formId: string;
  /** Stable id for the dialog panel (used by trigger `aria-controls`). */
  drawerId?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
  formError?: string | null;
  submitLabel: string;
  submitDisabled?: boolean;
  submitDisabledReason?: string;
  cancelLabel?: string;
  submitIcon?: ReactNode;
  width?: "md" | "lg" | "xl";
  formClassName?: string;
  errorClassName?: string;
  afterForm?: ReactNode;
  /** Optional action on the left of the footer (e.g. a Preview button). */
  footerExtra?: ReactNode;
  children: ReactNode;
}

export function FormDrawer({
  title,
  onClose,
  formId,
  drawerId,
  onSubmit,
  saving,
  formError,
  submitLabel,
  submitDisabled,
  submitDisabledReason,
  cancelLabel = "Cancel",
  submitIcon,
  width,
  formClassName = "flex flex-col gap-3",
  errorClassName = "",
  afterForm,
  footerExtra,
  children,
}: FormDrawerProps) {
  return (
    <Drawer
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={title}
      id={drawerId}
      width={width}
      footer={
        <>
          {footerExtra ? <div className="mr-auto flex items-center gap-2">{footerExtra}</div> : null}
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={saving}
            icon={submitIcon}
            disabled={submitDisabled}
            disabledReason={submitDisabledReason}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} className={formClassName} noValidate>
        {formError ? <ErrorBanner className={errorClassName}>{formError}</ErrorBanner> : null}
        {children}
      </form>
      {afterForm}
    </Drawer>
  );
}
