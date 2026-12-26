export interface FilterTabOption<T extends string> {
  value: T;
  label: string;
}

/** Segmented pill filter group (`role="group"` + `aria-pressed` buttons). */
export function FilterTabs<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
}: {
  ariaLabel: string;
  options: readonly FilterTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex flex-wrap gap-1 rounded-control border border-border bg-surface p-1"
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value || "all"}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`h-8 cursor-pointer rounded-control px-3 font-mono text-[10px] font-medium tracking-[0.08em] uppercase transition-colors duration-150 ${
              active
                ? "bg-primary text-on-primary"
                : "text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
