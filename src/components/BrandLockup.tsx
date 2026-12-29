interface BrandLockupProps {
  compact?: boolean;
  tone?: "light" | "dark";
  subtitle?: string;
  size?: "sm" | "md";
  imageClassName?: string;
}

export function BrandLockup({
  compact = false,
  tone = "dark",
  subtitle = "Staff Portal · Faridabad",
  size = "md",
  imageClassName = "",
}: BrandLockupProps) {
  const light = tone === "light";
  const small = size === "sm";
  return (
    <div className="flex items-center gap-3">
      <img
        src="/brand/logo-chip.png"
        alt=""
        width={320}
        height={320}
        className={`${small ? "h-9 w-9" : compact ? "h-10 w-10" : "h-11 w-11"} shrink-0 rounded-full ${imageClassName}`.trim()}
      />
      <div className="flex min-w-0 flex-col">
        <span
          className={`${small ? "text-[13px]" : "text-[15px]"} leading-none font-semibold tracking-[0.02em] whitespace-nowrap ${
            light ? "text-ink" : "text-chalk"
          }`}
        >
          EXCEL ABRASIVES
        </span>
        <span
          className={`${small ? "tracking-[0.22em]" : "tracking-[0.24em]"} mt-1.5 font-mono text-[8px] leading-none uppercase ${
            light ? "text-muted" : "text-mute"
          }`}
        >
          {subtitle}
        </span>
      </div>
    </div>
  );
}
