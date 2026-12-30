import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useId,
  useState,
  type AriaAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { FieldError } from "./ErrorBanner";
import { EyeIcon, EyeOffIcon, LockIcon } from "./Icons";

export const inputClass =
  "w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted transition-colors duration-150 focus-visible:border-ink disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted";

export const textareaClass = `${inputClass} min-h-24 resize-y`;

export const fieldLabelClass =
  "mb-1 block font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase";

/** Detail-view definition label (`dt`/`h3`) shared by detail screens. */
export const detailLabelClass =
  "font-mono text-[10px] font-medium tracking-[0.12em] text-muted uppercase";

interface FormFieldContextValue {
  invalid: boolean;
  required: boolean;
  describedBy?: string;
}

const FormFieldContext = createContext<FormFieldContextValue | null>(null);

interface ControlAriaProps {
  "aria-invalid"?: AriaAttributes["aria-invalid"];
  "aria-describedby"?: string;
  "aria-required"?: AriaAttributes["aria-required"];
  required?: boolean;
}

function mergedAria(existing: ControlAriaProps, field: FormFieldContextValue | null) {
  if (!field) return null;
  const describedBy =
    [existing["aria-describedby"], field.describedBy].filter(Boolean).join(" ") || undefined;
  return {
    "aria-invalid": existing["aria-invalid"] ?? (field.invalid ? true : undefined),
    "aria-describedby": describedBy,
    "aria-required": existing["aria-required"] ?? (field.required ? true : undefined),
    required: existing.required ?? (field.required ? true : undefined),
  };
}

/** Wire plain input/select/textarea elements rendered inside FormField to the field's aria state. */
function wireControls(children: ReactNode, field: FormFieldContextValue): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    if (typeof child.type === "string") {
      if (child.type === "input" || child.type === "textarea" || child.type === "select") {
        const existing = child.props as ControlAriaProps;
        const aria = mergedAria(existing, field);
        return cloneElement(child as ReactElement<ControlAriaProps>, aria ?? {});
      }
      const nested = (child.props as { children?: ReactNode }).children;
      if (nested !== undefined) {
        return cloneElement(
          child as ReactElement<{ children?: ReactNode }>,
          undefined,
          wireControls(nested, field),
        );
      }
    }
    return child;
  });
}

/** Icon-prefixed text input with a fixed 36px icon rail and matching left padding. */
interface IconInputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon: ReactNode;
  trailing?: ReactNode;
  containerClassName?: string;
}

export function IconInput({ icon, trailing, containerClassName = "", className = "", ...props }: IconInputProps) {
  const field = useContext(FormFieldContext);
  const aria = mergedAria(props, field);
  return (
    <div className={`group relative w-full min-w-0 ${containerClassName}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 flex w-9 items-center justify-center text-muted transition-colors duration-150 group-focus-within:text-ink"
      >
        {icon}
      </span>
      <input
        {...props}
        {...(aria ?? {})}
        className={`${inputClass} pl-9 ${trailing ? "pr-10" : ""} ${className}`}
      />
      {trailing ? (
        <span className="absolute inset-y-0 right-0 flex items-center pr-1.5">{trailing}</span>
      ) : null}
    </div>
  );
}

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

/** Password input with a lock icon and a keyboard-accessible show/hide toggle. */
export function PasswordInput({ className = "", ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <IconInput
      {...props}
      type={visible ? "text" : "password"}
      icon={<LockIcon className="h-4 w-4" />}
      className={className}
      trailing={
        <button
          type="button"
          disabled={props.disabled}
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Hide password" : "Show password"}
          title={visible ? "Hide password" : "Show password"}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xs text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
        >
          {visible ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
        </button>
      }
    />
  );
}

export const selectClass = `${inputClass} pr-10`;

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
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  const field: FormFieldContextValue = {
    invalid: Boolean(error),
    required: Boolean(required),
    describedBy,
  };
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      <FormFieldContext.Provider value={field}>
        {wireControls(children, field)}
      </FormFieldContext.Provider>
      {hint ? (
        <p id={hintId} className="text-xs leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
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
        className="mt-0.5 h-4 w-4 shrink-0 rounded-xs accent-ink"
      />
      <span className="min-w-0">
        <span className="block text-ink">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}
