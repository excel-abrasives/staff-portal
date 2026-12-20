import type { SVGProps } from "react";
import { imageSrc } from "../lib/image";
import type { PreviewChrome } from "../lib/usePreviewChrome";
import type { Fact, ProductListItem, SpecGroup, SpecTable, Variant } from "../lib/types";
import { ArrowUpRightIcon, CheckIcon, MenuIcon, PhoneIcon } from "./Icons";

/* ------------------------------------------------------------------ *
 * Inline icons matching the public site's stroke style
 * ------------------------------------------------------------------ */
type IconProps = SVGProps<SVGSVGElement>;
const iconBase = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

function ArrowRightIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function MailIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

function MapPinIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function WhatsAppIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <path d="M4 20l1.4-4A8 8 0 1 1 8 19l-4 1z" />
      <path d="M9.5 9.5c.2 2.4 2.6 4.8 5 5l.8-1.3-1.8-1-1 .6c-.7-.3-1.5-1.1-1.8-1.8l.6-1-1-1.8-1.8.8z" />
    </svg>
  );
}

const NAV = [
  { label: "Products", href: "/products", key: "products" },
  { label: "Industries", href: "/industries", key: "industries" },
  { label: "About", href: "/about", key: "about" },
  { label: "Contact", href: "/contact", key: "contact" },
] as const;

const FALLBACK_ADDRESS = "Plot No. 794, Sector-69, IMT Faridabad 121004, Haryana, India";

const SOCIAL_NETWORKS = [
  { key: "linkedin", label: "LinkedIn" },
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
  { key: "facebook", label: "Facebook" },
] as const;

/* ------------------------------------------------------------------ *
 * Site header — static copy of the public-site header bar
 * ------------------------------------------------------------------ */
function PublicHeader({
  chrome,
  active,
}: {
  chrome: PreviewChrome;
  active?: "products" | "industries" | null;
}) {
  const company = chrome.company;
  return (
    <header className="pv-header">
      <div className="pv-header__bar">
        <div className="pv-shell pv-header__inner">
          <span className="pv-logo-wrap">
            <img src="/brand/logo-chip.png" alt="" className="pv-logo" />
            <span className="pv-header__brand">
              <span className="pv-header__name">EXCEL ABRASIVES</span>
              <span className="pv-header__tag">Precision since 1997</span>
            </span>
          </span>

          <nav className="pv-nav" aria-label="Primary">
            {NAV.map((item, index) => {
              const isActive =
                item.key === active || (item.key === "products" && active === "products");
              return (
                <span key={item.href} className={`pv-nav__item ${isActive ? "is-active" : ""}`}>
                  {item.label}
                  {index === 0 ? (
                    <span className="pv-nav__plus" aria-hidden="true">
                      +
                    </span>
                  ) : null}
                  {isActive ? <span className="pv-nav__underline" aria-hidden="true" /> : null}
                </span>
              );
            })}
          </nav>

          <div className="pv-header__actions">
            {company?.phone ? (
              <span className="pv-header__phone">
                <PhoneIcon className="pv-ic-sm" />
                <span className="pv-tabular">{company.phone}</span>
              </span>
            ) : null}
            <span className="pv-btn pv-btn--signal pv-header__quote">
              Get a quote
              <ArrowUpRightIcon className="pv-ic-xs" />
            </span>
            <span className="pv-header__menu" aria-hidden="true">
              <MenuIcon className="pv-ic-md" />
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ *
 * Site footer — static copy of the public-site footer
 * ------------------------------------------------------------------ */
function PublicFooter({ chrome }: { chrome: PreviewChrome }) {
  const company = chrome.company;
  const products = chrome.products;
  const half = Math.ceil(products.length / 2);
  const productColumns = [products.slice(0, half), products.slice(half)];
  const socialLinks = SOCIAL_NETWORKS.flatMap(({ key, label }) => {
    const raw = chrome.socials?.[key];
    if (typeof raw !== "string") return [];
    const url = raw.trim();
    if (!/^https?:\/\//i.test(url)) return [];
    return [{ key, label, url }];
  });

  return (
    <footer className="pv-footer">
      <div className="pv-shell pv-footer__inner">
        <div className="pv-footer__grid">
          <div className="pv-footer__brandcol">
            <span className="pv-logo-wrap">
              <img src="/brand/logo-chip.png" alt="" className="pv-logo pv-logo--lg" />
              <span className="pv-header__brand">
                <span className="pv-footer__name">EXCEL ABRASIVES</span>
                <span className="pv-footer__tag">Precision since 1997</span>
              </span>
            </span>
            <p className="pv-footer__blurb">
              {company?.tagline ??
                "Precision abrasives engineered to the application. Honing, grinding, cutting and finishing tools."}{" "}
              Manufactured in Faridabad since 1997.
            </p>
            <ul className="pv-footer__contact">
              {company?.phone ? (
                <li>
                  <PhoneIcon className="pv-footer__ic" />
                  <span className="pv-tabular">{company.phone}</span>
                </li>
              ) : null}
              {company?.email ? (
                <li>
                  <MailIcon className="pv-footer__ic" />
                  <span>{company.email}</span>
                </li>
              ) : null}
              <li>
                <MapPinIcon className="pv-footer__ic" />
                <span>{company?.address ?? FALLBACK_ADDRESS}</span>
              </li>
              {company?.whatsapp ? (
                <li>
                  <WhatsAppIcon className="pv-footer__ic" />
                  WhatsApp us
                </li>
              ) : null}
            </ul>
            {socialLinks.length > 0 ? (
              <ul aria-label="Social media" className="pv-footer__socials">
                {socialLinks.map((link) => (
                  <li key={link.key}>{link.label}</li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="pv-footer__families">
            <p className="pv-label pv-footer__coltitle">Product families</p>
            {products.length === 0 ? (
              <p className="pv-footer__blurb2">The product catalogue is temporarily unavailable.</p>
            ) : (
              <div className="pv-footer__prodcols">
                {productColumns.map((column, index) => (
                  <ul key={index}>
                    {column.map((product) => (
                      <li key={product.slug}>{product.name}</li>
                    ))}
                  </ul>
                ))}
              </div>
            )}
          </div>

          <div className="pv-footer__company">
            <p className="pv-label pv-footer__coltitle">Company</p>
            <ul>
              {NAV.map((item) => (
                <li key={item.href}>{item.label}</li>
              ))}
              <li>Request a quote</li>
            </ul>
          </div>

          <div className="pv-footer__enq">
            <p className="pv-label pv-footer__coltitle">Enquiries</p>
            <p className="pv-footer__blurb2">
              Send a drawing, a sample or a specification. Our engineers reply within one working
              day.
            </p>
            <p className="pv-footer__enqlink">
              Start an enquiry
              <ArrowUpRightIcon className="pv-ic-xs" />
            </p>
            {company?.hours ? <p className="pv-footer__hours">{company.hours}</p> : null}
          </div>
        </div>

        <div className="pv-footer__wordmarkwrap">
          <p aria-hidden="true" className="pv-footer__wordmark pv-display">
            EXCEL ABRASIVES
          </p>
        </div>

        <div className="pv-footer__bottom">
          <p>© 2026 {company?.legalName ?? "Excel Abrasives"} · All rights reserved.</p>
          <div className="pv-footer__legal">
            {company?.gstin ? (
              <span>
                GSTIN <span className="pv-mono">{company.gstin}</span>
              </span>
            ) : null}
            <span>Made for production</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ *
 * CTA band
 * ------------------------------------------------------------------ */
function CtaBandPreview({
  title,
  body = "Send a drawing, a sample or a description of the problem. Our application engineers reply with a specification and a trial plan — usually within one working day.",
  chrome,
}: {
  title: string;
  body?: string;
  chrome: PreviewChrome;
}) {
  const company = chrome.company;
  return (
    <section className="pv-cta">
      <div className="pv-shell pv-cta__grid">
        <h2 className="pv-h2 pv-display">{title}</h2>
        <div>
          <p>{body}</p>
          <div className="pv-actions" aria-hidden="true">
            <span className="pv-btn pv-btn--ink">
              Start an enquiry
              <ArrowRightIcon className="pv-ic-xs" />
            </span>
            {company?.phone ? (
              <span className="pv-btn pv-btn--ghost">
                <PhoneIcon className="pv-ic-sm" />
                <span className="pv-tabular">{company.phone}</span>
              </span>
            ) : null}
          </div>
          {company?.whatsapp ? (
            <p className="pv-cta__wa">
              <WhatsAppIcon className="pv-ic-xs" />
              Or send it on WhatsApp
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Product card (used in related products)
 * ------------------------------------------------------------------ */
function ProductCardPreview({ product }: { product: ProductListItem }) {
  const dark = product.imageTone === "dark";
  const img = imageSrc(product.image);
  return (
    <div className="pv-card">
      <div className={`pv-card__media ${dark ? "pv-card__media--dark" : ""}`}>
        {img ? (
          <img src={img} alt={product.name} className={dark ? "" : "pv-card__img--blend"} />
        ) : null}
      </div>
      <div className="pv-card__body">
        <h3 className="pv-card__name">{product.name}</h3>
        <p className="pv-card__tagline">{product.tagline}</p>
        <p className="pv-card__summary">{product.summary}</p>
        <div className="pv-card__foot">
          <span className="pv-label pv-muted-2">{product.category.name}</span>
          <span className="pv-card__view">
            View family
            <ArrowUpRightIcon className="pv-ic-xs" />
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Product page preview (/products/[slug])
 * ------------------------------------------------------------------ */
export interface ProductPreviewData {
  name: string;
  slug: string;
  tagline: string;
  summary: string;
  intro: string[];
  highlights: string[];
  applications: string[];
  facts: Fact[];
  image: string;
  imageTone: string | null;
  altImage: string | null;
  closeNote: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  variants: Variant[];
  onSite: boolean;
}

export function ProductPreview({ data, chrome }: { data: ProductPreviewData; chrome: PreviewChrome }) {
  const name = data.name.trim() || "Product name";
  const facts = data.facts.filter((fact) => fact.label.trim() || fact.value.trim());
  const heroImage = imageSrc(data.image);
  const altImage = imageSrc(data.altImage);
  const related =
    data.categorySlug && chrome.products.length > 0
      ? chrome.products
          .filter((item) => item.category.slug === data.categorySlug && item.slug !== data.slug)
          .slice(0, 3)
      : [];

  return (
    <div className="pv-page">
      <PublicHeader chrome={chrome} active="products" />

      <section className="pv-section pv-section--paper pv-hero">
        <div className="pv-shell">
          {!data.onSite ? (
            <p className="pv-notice">
              Hidden on the public site — “Show on public website” is off, so this product will not
              appear in listings or search until you turn it on.
            </p>
          ) : null}

          <nav className="pv-crumbs" aria-label="Breadcrumb">
            <span>Home</span>
            <i>/</i>
            <span>Products</span>
            {data.categoryName ? (
              <>
                <i>/</i>
                <span>{data.categoryName}</span>
              </>
            ) : null}
            <i>/</i>
            <span className="pv-crumbs__current">{name}</span>
          </nav>

          <div className="pv-hero__grid">
            <div className="pv-hero__lead">
              <h1 className="pv-h1 pv-display">{name}</h1>
              {data.tagline.trim() ? <p className="pv-tagline">{data.tagline}</p> : null}
            </div>

            <div className="pv-hero__media">
              <div
                className={`pv-plate pv-plate--ratio ${data.imageTone === "dark" ? "pv-plate--dark" : ""}`}
              >
                {heroImage ? (
                  <img src={heroImage} alt={name} />
                ) : (
                  <span className="pv-plate__empty">No image</span>
                )}
              </div>
              <p className="pv-credit">
                <span>{name}</span>
                <span>Excel Abrasives</span>
              </p>
            </div>

            <div className="pv-hero__body">
              {data.summary.trim() ? <p className="pv-lede">{data.summary}</p> : null}
              <div className="pv-actions" aria-hidden="true">
                <span className="pv-btn pv-btn--signal">
                  Request a quote
                  <ArrowRightIcon className="pv-ic-xs" />
                </span>
                <span className="pv-btn pv-btn--outline">
                  All families
                  <ArrowUpRightIcon className="pv-ic-xs" />
                </span>
              </div>
              {facts.length > 0 ? (
                <dl className="pv-facts">
                  {facts.map((fact, index) => (
                    <div key={index} className="pv-fact">
                      <dt className="pv-label">{fact.label}</dt>
                      <dd>{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {data.highlights.length > 0 ? (
        <section className="pv-band pv-band--surface">
          <div className="pv-shell pv-highlights">
            {data.highlights.map((highlight, index) => (
              <p key={index} className="pv-highlight">
                <CheckIcon className="pv-check" />
                {highlight}
              </p>
            ))}
          </div>
        </section>
      ) : null}

      <section className="pv-section pv-section--paper">
        <div className="pv-shell pv-overview">
          <div>
            <h2 className="pv-h2 pv-display">Overview</h2>
            <div className="pv-prose">
              {data.intro.length > 0 ? (
                data.intro.map((paragraph, index) => <p key={index}>{paragraph}</p>)
              ) : (
                <p className="pv-muted">No overview copy yet.</p>
              )}
            </div>
            {altImage ? (
              <figure className="pv-figure">
                <div
                  className={`pv-plate pv-plate--wide ${data.imageTone === "dark" ? "pv-plate--dark" : ""}`}
                >
                  <img src={altImage} alt={`${name} — additional view`} />
                </div>
                <figcaption className="pv-credit">
                  <span>{name} · additional view</span>
                  <span>Excel Abrasives</span>
                </figcaption>
              </figure>
            ) : null}
          </div>

          {data.applications.length > 0 ? (
            <aside className="pv-apps">
              <h3>Typical applications</h3>
              <ul>
                {data.applications.map((application, index) => (
                  <li key={index}>
                    <CheckIcon className="pv-check" />
                    {application}
                  </li>
                ))}
              </ul>
              <p className="pv-apps__note">
                Something else? Custom grain, grit and geometry are the norm here.
              </p>
            </aside>
          ) : null}
        </div>
      </section>

      {data.variants.length > 0 ? (
        <section className="pv-section pv-section--surface-2">
          <div className="pv-shell">
            <div className="pv-variants__head">
              <div>
                <h2 className="pv-h2 pv-display">Range and dimensions.</h2>
                <p className="pv-count">
                  {data.variants.length}{" "}
                  {data.variants.length === 1 ? "configuration" : "configurations"}
                </p>
              </div>
              <p className="pv-variants__note">
                Tables show standard production sizes. Sizes outside these envelopes are built to
                order.
              </p>
            </div>

            {data.variants.length > 1 ? (
              <div className="pv-chips" aria-hidden="true">
                {data.variants.map((variant) => (
                  <span key={variant.id} className="pv-chip">
                    {variant.name}
                  </span>
                ))}
              </div>
            ) : null}

            {data.variants.map((variant) => {
              const variantImage = imageSrc(variant.image);
              return (
                <article key={variant.id} className="pv-variant">
                  <div className="pv-variant__grid">
                    <div>
                      {variant.group ? <p className="pv-label pv-muted">{variant.group}</p> : null}
                      <h3 className="pv-h3 pv-variant__name">{variant.name}</h3>
                      {variant.description ? (
                        <p className="pv-variant__desc">{variant.description}</p>
                      ) : null}
                      {variantImage ? (
                        <div className="pv-plate pv-plate--variant">
                          <img src={variantImage} alt={variant.name} />
                        </div>
                      ) : null}
                      {variant.features.length > 0 ? (
                        <ul className="pv-features">
                          {variant.features.map((feature, index) => (
                            <li key={index}>
                              <CheckIcon className="pv-check" />
                              {feature}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    <div>
                      {variant.specGroups.map((group, groupIndex) => (
                        <SpecGroupBlock key={groupIndex} group={group} />
                      ))}
                      {variant.specTables.map((table, tableIndex) => (
                        <SpecTableBlock key={tableIndex} table={table} index={tableIndex + 1} />
                      ))}
                      {variant.note ? <p className="pv-variant__note">{variant.note}</p> : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {data.closeNote ? (
        <section className="pv-section pv-section--ink">
          <div className="pv-shell pv-closenote">
            <p>{data.closeNote}</p>
            <span className="pv-btn pv-btn--signal">
              Send the details
              <ArrowRightIcon className="pv-ic-xs" />
            </span>
          </div>
        </section>
      ) : null}

      <section className="pv-section pv-section--paper">
        <div className="pv-shell">
          <div className="pv-related__head">
            <h2 className="pv-h2 pv-display">Often specified together.</h2>
            <span className="pv-link-action">
              All families
              <ArrowUpRightIcon className="pv-ic-xs" />
            </span>
          </div>
          {related.length > 0 ? (
            <div className="pv-related__grid">
              {related.map((item) => (
                <ProductCardPreview key={item.slug} product={item} />
              ))}
            </div>
          ) : (
            <p className="pv-related__empty">More families in the full catalogue.</p>
          )}
        </div>
      </section>

      <CtaBandPreview title="Send the drawing. We will send a specification." chrome={chrome} />
      <PublicFooter chrome={chrome} />
    </div>
  );
}

function SpecGroupBlock({ group }: { group: SpecGroup }) {
  return (
    <div className="pv-specgroup">
      {group.title ? <p className="pv-specgroup__title">{group.title}</p> : null}
      <dl>
        {group.rows.map((row, index) => (
          <div key={index} className="pv-specrow">
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SpecTableBlock({ table, index }: { table: SpecTable; index: number }) {
  return (
    <figure className="pv-spectable">
      {table.title ? (
        <figcaption>
          <span>
            Table {index} · {table.title}
          </span>
          <span className="pv-label pv-muted">{table.rows.length} rows</span>
        </figcaption>
      ) : null}
      <div className="pv-spectable__scroll">
        <table>
          <thead>
            <tr>
              {table.columns.map((column, columnIndex) => (
                <th key={columnIndex} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.note ? <p className="pv-spectable__note">{table.note}</p> : null}
    </figure>
  );
}

/* ------------------------------------------------------------------ *
 * Content page preview (/pages/[slug])
 * ------------------------------------------------------------------ */
export interface PagePreviewData {
  title: string;
  body: string;
  isPublished: boolean;
}

export function PagePreview({ data, chrome }: { data: PagePreviewData; chrome: PreviewChrome }) {
  const title = data.title.trim() || "Page title";
  const paragraphs = data.body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div className="pv-page">
      <PublicHeader chrome={chrome} />

      <section className="pv-pagehero-section">
        <div className="pv-shell">
          {!data.isPublished ? (
            <p className="pv-notice">
              Draft — not published on the public site yet. Turn on “Published” to make it live.
            </p>
          ) : null}
          <nav className="pv-crumbs pv-pagehero__crumbs" aria-label="Breadcrumb">
            <span>Home</span>
            <i>/</i>
            <span className="pv-crumbs__current">{title}</span>
          </nav>
          <div className="pv-pagehero__grid">
            <div className="pv-pagehero__title">
              <h1 className="pv-h1 pv-display">{title}</h1>
            </div>
          </div>
        </div>
      </section>

      <section className="pv-section">
        <div className="pv-shell">
          <div className="pv-pagebody-wrap">
            {paragraphs.length > 0 ? (
              <div className="pv-prose pv-pagebody">
                {paragraphs.map((paragraph, index) => (
                  <p key={index} className="pv-preline">
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : (
              <p className="pv-pagebody pv-muted">This page has no content yet.</p>
            )}
            <div className="pv-actions" aria-hidden="true">
              <span className="pv-btn pv-btn--outline">
                Browse the range
                <ArrowUpRightIcon className="pv-ic-xs" />
              </span>
              <span className="pv-btn pv-btn--outline">Contact the sales desk</span>
            </div>
          </div>
        </div>
      </section>

      <CtaBandPreview title="Tell us what you are grinding." chrome={chrome} />
      <PublicFooter chrome={chrome} />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Industry row preview (/industries)
 * ------------------------------------------------------------------ */
export interface IndustryPreviewData {
  name: string;
  description: string;
  image: string;
  productNames: string[];
}

export function IndustryPreview({
  data,
  chrome,
  industriesCount,
}: {
  data: IndustryPreviewData;
  chrome: PreviewChrome;
  industriesCount: number;
}) {
  const name = data.name.trim() || "Industry name";
  const image = imageSrc(data.image);

  return (
    <div className="pv-page">
      <PublicHeader chrome={chrome} active="industries" />

      <section className="pv-pagehero-section">
        <div className="pv-shell">
          <div className="pv-pagehero__grid">
            <div className="pv-pagehero__title">
              <h1 className="pv-h1 pv-display">
                Where the tolerance is <span className="pv-mark">decided</span>.
              </h1>
            </div>
            <div className="pv-pagehero__aside">
              <p className="pv-lede">
                The same abrasive behaves differently in a cylinder bore, a bearing race and a
                granite slab. These are the industries we have specified for, most of them for
                decades.
              </p>
            </div>
          </div>
          <dl className="pv-pagehero__meta">
            <div>
              <dt className="pv-label pv-muted-2">Industries</dt>
              <dd>{industriesCount}</dd>
            </div>
            <div>
              <dt className="pv-label pv-muted-2">Product families</dt>
              <dd>{chrome.products.length}</dd>
            </div>
            <div>
              <dt className="pv-label pv-muted-2">Custom builds</dt>
              <dd>To drawing</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="pv-section">
        <div className="pv-shell">
          <ul className="pv-industry-list">
            <li className="pv-industry-item">
              <div className="pv-industry">
                <div className="pv-industry__media">
                  {image ? (
                    <img src={image} alt={name} />
                  ) : (
                    <span className="pv-plate__empty">No image</span>
                  )}
                </div>
                <div>
                  <h2 className="pv-industry__name">{name}</h2>
                  {data.description.trim() ? (
                    <p className="pv-industry__desc">{data.description}</p>
                  ) : (
                    <p className="pv-industry__desc">Description will appear here.</p>
                  )}
                  {data.productNames.length > 0 ? (
                    <div className="pv-chips" aria-hidden="true">
                      {data.productNames.map((productName) => (
                        <span key={productName} className="pv-chip">
                          {productName}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          </ul>
          <p className="pv-industry-more">
            <span className="pv-link-action">
              Your industry not listed? Talk to an engineer
              <ArrowUpRightIcon className="pv-ic-xs" />
            </span>
          </p>
        </div>
      </section>

      <CtaBandPreview title="Tell us what you are grinding." chrome={chrome} />
      <PublicFooter chrome={chrome} />
    </div>
  );
}
