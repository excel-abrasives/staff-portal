import type { ButtonHTMLAttributes, ReactNode } from "react";
import { buttonClass, type ButtonSize, type ButtonVariant } from "./buttonStyles";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Leading icon; replaced by the loading spinner while a mutation is in flight. */
  icon?: ReactNode;
  /** Shown via title when the button is disabled, explaining why. */
  disabledReason?: string;
  children: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  disabledReason,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  const button = (
    <button
      type={type}
      disabled={isDisabled}
      title={isDisabled && disabledReason ? disabledReason : undefined}
      className={buttonClass(variant, size, className)}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        icon
      )}
      {children}
    </button>
  );
  if (isDisabled && disabledReason) {
    return (
      <span title={disabledReason} className="inline-flex">
        {button}
      </span>
    );
  }
  return button;
}
