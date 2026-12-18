import type { HTMLAttributes, ReactNode } from "react";

type Tone = "panel" | "subtle" | "solid";
type Padding = "none" | "sm" | "md" | "lg";

const TONE_CLASS: Record<Tone, string> = {
  panel: "glass-panel",
  subtle: "glass-panel--subtle",
  solid: "rounded-card border border-border bg-surface",
};

const PADDING_CLASS: Record<Padding, string> = {
  none: "",
  sm: "p-3.5",
  md: "p-4 sm:p-5",
  lg: "p-6 sm:p-8",
};

interface GlassCardProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  as?: "div" | "section" | "article" | "form";
  tone?: Tone;
  padding?: Padding;
  sheen?: boolean;
  className?: string;
  children: ReactNode;
}

export function GlassCard({
  as: Tag = "section",
  tone = "panel",
  padding = "md",
  sheen,
  className = "",
  children,
  ...rest
}: GlassCardProps) {
  const sheenClass = tone === "panel" && sheen === false ? "glass-panel--no-sheen" : "";
  return (
    <Tag className={`${TONE_CLASS[tone]} ${PADDING_CLASS[padding]} ${sheenClass} ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}

interface SectionCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  headerBorder?: boolean;
  className?: string;
  children: ReactNode;
}

export function SectionCard({
  title,
  description,
  action,
  headerBorder = true,
  className = "",
  children,
}: SectionCardProps) {
  return (
    <GlassCard as="section" padding="md" className={className}>
      <div
        className={`flex flex-wrap items-start justify-between gap-3 ${
          headerBorder ? "mb-4 border-b border-border pb-3" : ""
        }`}
      >
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          {description ? <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </GlassCard>
  );
}
