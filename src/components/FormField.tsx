import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-none border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted transition-colors duration-150 focus-visible:border-ink disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted";

export const textareaClass = `${inputClass} min-h-24 resize-y`;

export const selectClass = `${inputClass} pr-8`;

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required,
  className = "",
  children,
}: FormFieldProps) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-muted">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface CheckboxFieldProps {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  hint?: string;
  className?: string;
}

export function CheckboxField({
  label,
  checked,
  onChange,
  disabled,
  hint,
  className = "",
}: CheckboxFieldProps) {
  return (
    <label className={`flex cursor-pointer items-start gap-2 text-sm ${disabled ? "cursor-not-allowed opacity-70" : ""} ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
      />
      <span className="min-w-0">
        <span className="block text-ink">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}
