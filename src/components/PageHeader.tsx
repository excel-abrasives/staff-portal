import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftIcon } from "./Icons";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  backTo?: { to: string; label: string };
}

export function PageHeader({ title, subtitle, actions, backTo }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {backTo ? (
          <Link
            to={backTo.to}
            className="mb-2 inline-flex items-center gap-1.5 font-mono text-[10px] font-medium tracking-[0.12em] text-muted uppercase transition-colors hover:text-ink"
          >
            <ArrowLeftIcon className="h-3 w-3" /> {backTo.label}
          </Link>
        ) : null}
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px] sm:leading-tight">
          {title}
        </h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
