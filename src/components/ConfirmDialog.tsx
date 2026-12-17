import type { ReactNode } from "react";
import { Button } from "./Button";
import { TrashIcon } from "./Icons";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: "danger" | "primary";
  confirmIcon?: ReactNode;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "danger",
  confirmIcon,
  loading = false,
  error,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const handleClose = () => {
    if (!loading) onCancel();
  };
  const icon = confirmIcon ?? (tone === "danger" ? <TrashIcon className="h-4 w-4 shrink-0" /> : undefined);
  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            icon={icon}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink">{message}</p>
      {error ? (
        <p role="alert" className="mt-3 border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
