import { createContext } from "react";

export interface PageHeaderHost {
  /** Topbar element that PageHeader portals its content into. */
  slot: HTMLElement | null;
  /** Lets the shell hide its route-title fallback while a page header is mounted. */
  setPresent: (present: boolean) => void;
}

export const PageHeaderHostContext = createContext<PageHeaderHost | null>(null);
