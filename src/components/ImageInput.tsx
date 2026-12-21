import { useId, useRef, useState, type ChangeEvent } from "react";
import { apiErrorMessage, apiRequest } from "../lib/api";
import { imageSrc } from "../lib/image";
import type { UploadResult } from "../lib/types";
import { Button } from "./Button";
import { FieldError } from "./ErrorBanner";
import { UploadIcon } from "./Icons";

async function uploadImage(file: File): Promise<UploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<UploadResult>("/admin/uploads/images", { method: "POST", formData });
}

interface ImageUploadButtonProps {
  onUploaded: (result: UploadResult) => void;
  label?: string;
  disabled?: boolean;
  disabledReason?: string;
}

export function ImageUploadButton({
  onUploaded,
  label = "Upload image",
  disabled,
  disabledReason,
}: ImageUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reasonId = `${useId()}-disabled-reason`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const result = await uploadImage(file);
      onUploaded(result);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleChange}
        aria-label="Choose image file to upload"
      />
      <Button
        variant="secondary"
        size="sm"
        icon={<UploadIcon className="h-4 w-4 shrink-0" />}
        loading={busy}
        disabled={disabled}
        disabledReason={disabledReason}
        aria-describedby={disabled && disabledReason ? reasonId : undefined}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? "Uploading…" : label}
      </Button>
      {disabled && disabledReason ? (
        <span id={reasonId} className="text-xs text-muted">
          {disabledReason}
        </span>
      ) : (
        <span className="text-xs text-muted">JPEG, PNG or WebP · max 8 MB</span>
      )}
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}

export function ImagePreview({
  url,
  alt,
  className = "h-20 w-28",
}: {
  url: string | null | undefined;
  alt?: string;
  className?: string;
}) {
  const src = imageSrc(url);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = src !== null && failedSrc === src;

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center rounded-card border border-dashed border-border bg-surface-2 text-center text-xs text-muted ${className}`}
      >
        No image
      </div>
    );
  }
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-card border border-dashed border-border bg-surface-2 px-1 text-center text-xs text-muted ${className}`}
      >
        Preview unavailable
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt || "Image preview"}
      onError={() => setFailedSrc(src)}
      className={`rounded-card border border-border bg-surface-2 object-contain ${className}`}
    />
  );
}
