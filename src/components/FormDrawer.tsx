import type { FormEvent, ReactNode } from "react";
import { Button } from "./Button";
import { Drawer } from "./Drawer";
import { ErrorBanner } from "./ErrorBanner";

interface FormDrawerProps {
  title: string;
  onClose: () => void;
  formId: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
  formError?: string | null;
  submitLabel: string;
  cancelLabel?: string;
  submitIcon?: ReactNode;
  width?: "md" | "lg" | "xl";
  formClassName?: string;
  errorClassName?: string;
  afterForm?: ReactNode;
  children: ReactNode;
}

export function FormDrawer({
  title,
  onClose,
  formId,
  onSubmit,
  saving,
  formError,
  submitLabel,
  cancelLabel = "Cancel",
  submitIcon,
  width,
  formClassName = "flex flex-col gap-3",
  errorClassName = "",
  afterForm,
  children,
}: FormDrawerProps) {
  return (
    <Drawer
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={title}
      width={width}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {cancelLabel}
          </Button>
          <Button type="submit" form={formId} loading={saving} icon={submitIcon}>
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
