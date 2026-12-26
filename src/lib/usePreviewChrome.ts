import { useQuery } from "@tanstack/react-query";
import { apiGet, fetchAllPages } from "./api";
import type { ProductListItem } from "./types";

export interface PreviewSiteCompany {
  name: string;
  legalName: string;
  tagline: string;
  description: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  hours: string;
  url: string;
  gstin?: string;
}

export interface PreviewSiteInfo {
  company: PreviewSiteCompany;
  socials?: Record<string, unknown>;
}

/** Public-site chrome data (company + products) used by the preview overlays. */
export interface PreviewChrome {
  company: PreviewSiteCompany | null;
  socials: Record<string, unknown> | null;
  products: ProductListItem[];
}

/** Fetches the public `/public/site` payload and the product list for preview chrome. */
export function usePreviewChrome(): PreviewChrome {
  const siteQuery = useQuery({
    queryKey: ["preview-site-info"],
    queryFn: ({ signal }) => apiGet<PreviewSiteInfo>("/public/site", signal),
    staleTime: 5 * 60_000,
  });
  const productsQuery = useQuery({
    queryKey: ["preview-product-list"],
    queryFn: ({ signal }) => fetchAllPages<ProductListItem>("/admin/products", signal),
    staleTime: 60_000,
  });
  return {
    company: siteQuery.data?.company ?? null,
    socials: siteQuery.data?.socials ?? null,
    products: productsQuery.data ?? [],
  };
}
