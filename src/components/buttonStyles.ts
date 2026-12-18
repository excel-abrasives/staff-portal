export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-primary text-on-primary hover:bg-primary-hover disabled:border-border disabled:bg-surface-2 disabled:text-muted",
  secondary: "border-border bg-surface text-ink hover:bg-surface-2 disabled:opacity-50",
  ghost: "border-transparent bg-transparent text-ink hover:bg-surface-2 disabled:opacity-50",
  danger:
    "border-transparent bg-danger-fill text-on-danger hover:bg-danger-fill-hover disabled:border-border disabled:bg-surface-2 disabled:text-muted",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "h-8 px-2.5 text-xs",
  md: "h-10 px-3.5 text-sm",
};

/** Shared button styling for buttons and link-styled-as-button elements. */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = ""): string {
  return `inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-control border font-medium tracking-[-0.005em] whitespace-nowrap transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed ${SIZE_CLASS[size]} ${VARIANT_CLASS[variant]} ${extra}`;
}
