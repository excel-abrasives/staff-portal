import { publicSiteHost, publicSiteUrl } from "../lib/publicSite";
import { buttonClass } from "./buttonStyles";
import { ArrowUpRightIcon } from "./Icons";

/** Honest link to the saved public page; renders nothing when there is no live page/origin. */
export function PublicSiteLink({ path }: { path: string | null }) {
  const href = path ? publicSiteUrl(path) : null;
  if (!href) return null;
  const host = publicSiteHost();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={host ? `Open on ${host} (saved version)` : "Open on the public site (saved version)"}
      className={buttonClass("secondary", "md")}
    >
      <ArrowUpRightIcon className="h-4 w-4 shrink-0" />
      Open on public site
    </a>
  );
}
