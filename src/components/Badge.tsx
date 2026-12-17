import type { ReactNode } from "react";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const TONE_CLASS: Record<Tone, string> = {
  neutral: "border-border bg-surface-2 text-muted",
  info: "border-info/25 bg-info-soft text-info",
  success: "border-success/25 bg-success-soft text-success",
  warning: "border-warning/25 bg-warning-soft text-warning",
  danger: "border-danger/25 bg-danger-soft text-danger",
};

const STATUS_TONES: Record<string, Tone> = {
  DRAFT: "neutral",
  UNPAID: "neutral",
  NEW: "neutral",
  ISSUED: "info",
  READ: "info",
  CANCELLED: "danger",
  REJECTED: "danger",
  CLOSED: "danger",
  PARTLY_PAID: "warning",
  CLAIMED: "warning",
  FULLY_PAID: "success",
  APPROVED: "success",
  DISPATCHED: "success",
};

function statusTone(status: string): Tone {
  return STATUS_TONES[status.toUpperCase()] ?? "neutral";
}

interface BadgeProps {
  children: ReactNode;
  /** Status code (NEW, READ, CLOSED...) mapped to the design-system colour. */
  status?: string;
  tone?: Tone;
  className?: string;
}

export function Badge({ children, status, tone, className = "" }: BadgeProps) {
  const resolved = tone ?? (status ? statusTone(status) : "neutral");
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-none border px-1.5 py-1 font-mono text-[10px] leading-none font-medium tracking-[0.08em] uppercase ${TONE_CLASS[resolved]} ${className}`}
    >
      {children}
    </span>
  );
}
