import { useContext, useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { PageHeaderHostContext } from "../layout/headerHost";
import { ArrowLeftIcon } from "./Icons";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  backTo?: { to: string; label: string };
}

/**
 * Publishes the page's title, description, back link and primary actions into
 * the AppShell topbar. Renders nothing in the page content itself.
 */
export function PageHeader({ title, subtitle, actions, backTo }: PageHeaderProps) {
  const host = useContext(PageHeaderHostContext);

  useLayoutEffect(() => {
    if (!host) return;
    host.setPresent(true);
    return () => host.setPresent(false);
  }, [host]);

  if (!host?.slot) return null;

  return createPortal(
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-1 basis-40 items-start gap-2.5 sm:basis-56">
        {backTo ? (
          <Link
            to={backTo.to}
            className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-control py-0.5 font-mono text-[10px] font-medium tracking-[0.12em] text-muted uppercase transition-colors hover:text-ink sm:mt-1.5"
          >
            <ArrowLeftIcon className="h-3 w-3" /> {backTo.label}
          </Link>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="text-lg leading-tight font-bold tracking-[-0.02em] break-words text-ink sm:text-[22px]">
            {title}
          </h1>
          {subtitle ? (
            <p
              title={typeof subtitle === "string" ? subtitle : undefined}
              className="mt-1 hidden text-sm leading-snug text-chalk/80 sm:line-clamp-2"
            >
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>,
    host.slot,
  );
}
