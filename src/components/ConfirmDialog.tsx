import { useId, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { inputClass } from "./FormField";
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
  /** When set, the user must type this exact text before the confirm button is enabled. */
  confirmText?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  // Remount the body whenever the dialog opens/closes or the target changes,
  // which resets the typed confirmation input without an effect.
  const resetKey = `${props.open ? "open" : "closed"}:${props.confirmText ?? ""}:${props.title}`;
  return <ConfirmDialogBody key={resetKey} {...props} />;
}

function ConfirmDialogBody({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "danger",
  confirmIcon,
  loading = false,
  error,
  confirmText,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const confirmInputId = useId();
  const [typed, setTyped] = useState("");
  const matches = confirmText === undefined || typed.trim() === confirmText;

  const handleClose = () => {
    if (!loading) onCancel();
  };
  const handleConfirm = () => {
    if (!matches || loading) return;
    onConfirm();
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
            disabled={!matches}
            onClick={handleConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink">{message}</p>
      {confirmText !== undefined ? (
        <div className="mt-4">
          <label htmlFor={confirmInputId} className="text-[13px] font-medium text-ink">
            Type {confirmText} to confirm
          </label>
          <input
            id={confirmInputId}
            type="text"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            disabled={loading}
            className={`${inputClass} mt-1`}
          />
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            This action cannot be undone.
          </p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
