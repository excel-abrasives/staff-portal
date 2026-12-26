import { apiGet } from "./api";
import type { Contact, CustomerListItem, Paged, Transporter } from "./types";

/** Load every page of /customers?limit=100 (paged helper for pickers/filters). */
export async function fetchAllCustomers(signal?: AbortSignal): Promise<CustomerListItem[]> {
  const items: CustomerListItem[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < 50; page += 1) {
    const params = new URLSearchParams({ limit: "100" });
    if (cursor) params.set("cursor", cursor);
    const res = await apiGet<Paged<CustomerListItem>>(`/customers?${params.toString()}`, signal);
    items.push(...res.items);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return items;
}

export interface AssignableExecutive {
  id: string;
  name: string;
}

/** Active SALES_EXEC users assignable as a customer owner (needs `customers.assign`). */
export async function fetchAssignableExecutives(
  signal?: AbortSignal,
): Promise<AssignableExecutive[]> {
  const res = await apiGet<{ items: AssignableExecutive[] }>("/customers/assignable-executives", signal);
  return res.items;
}

export function customerOptionLabel(customer: CustomerListItem): string {
  return `${customer.name} — ${customer.mobile}`;
}

/** Transporters master data; `activeOnly` uses GET /transporters?active=true. */
export async function fetchTransporters(
  options: { activeOnly?: boolean } = {},
  signal?: AbortSignal,
): Promise<Transporter[]> {
  const query = options.activeOnly ? "?active=true" : "";
  const res = await apiGet<{ items: Transporter[] }>(`/transporters${query}`, signal);
  return res.items;
}

export interface ContactDraft {
  name: string;
  mobile: string;
  email: string;
}

export function blankContactDraft(): ContactDraft {
  return { name: "", mobile: "", email: "" };
}

export function contactDraftFrom(contact: Contact | null | undefined): ContactDraft {
  return {
    name: contact?.name ?? "",
    mobile: contact?.mobile ?? "",
    email: contact?.email ?? "",
  };
}

export function contactDraftHasAny(draft: ContactDraft): boolean {
  return Boolean(draft.name.trim() || draft.mobile.trim() || draft.email.trim());
}

/** Strip the separators the API allows in mobile numbers (+, spaces, dashes, parentheses). */
export function normalizeContactMobile(value: string): string {
  return value.replace(/[+\s\-()]/g, "");
}

export function isValidContactMobile(value: string): boolean {
  const normalized = normalizeContactMobile(value);
  return /^\d+$/.test(normalized) && normalized.length >= 3 && normalized.length <= 20;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidContactEmail(value: string): boolean {
  return value.length <= 190 && EMAIL_RE.test(value);
}

export interface ContactValidationResult {
  contacts: Contact[] | null;
  contactsError?: string;
  contact1Error?: string;
  contact2Error?: string;
}

/** Mirror the API's 1–2 contact rules: contact 1 required (name + mobile), contact 2 optional but complete. */
export function validateContactDrafts(
  contact1: ContactDraft,
  contact2: ContactDraft,
): ContactValidationResult {
  const has1 = contactDraftHasAny(contact1);
  const has2 = contactDraftHasAny(contact2);
  if (!has1 && !has2) {
    return { contacts: null, contactsError: "Add at least one contact person" };
  }

  let contact1Error: string | undefined;
  let contact2Error: string | undefined;

  if (!has1 || !contact1.name.trim() || !contact1.mobile.trim()) {
    contact1Error = "Contact 1 needs a name and mobile";
  } else if (!isValidContactMobile(contact1.mobile)) {
    contact1Error = "Contact 1: Mobile must be 3-20 digits";
  } else if (contact1.email.trim() && !isValidContactEmail(contact1.email.trim())) {
    contact1Error = "Contact 1 email is not valid";
  }

  if (has2) {
    if (!contact2.name.trim() || !contact2.mobile.trim()) {
      contact2Error = "Contact 2 needs a name and mobile";
    } else if (!isValidContactMobile(contact2.mobile)) {
      contact2Error = "Contact 2: Mobile must be 3-20 digits";
    } else if (contact2.email.trim() && !isValidContactEmail(contact2.email.trim())) {
      contact2Error = "Contact 2 email is not valid";
    }
  }

  if (contact1Error || contact2Error) {
    return { contacts: null, contact1Error, contact2Error };
  }

  const contacts: Contact[] = [];
  if (has1) {
    contacts.push({
      name: contact1.name.trim(),
      mobile: contact1.mobile.trim(),
      email: contact1.email.trim() || null,
    });
  }
  if (has2) {
    contacts.push({
      name: contact2.name.trim(),
      mobile: contact2.mobile.trim(),
      email: contact2.email.trim() || null,
    });
  }
  return { contacts };
}

export function contactsEqual(left: Contact[], right: Contact[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((contact, index) => {
    const other = right[index];
    return (
      other !== undefined &&
      contact.name.trim() === other.name.trim() &&
      contact.mobile.trim() === other.mobile.trim() &&
      (contact.email ?? null) === (other.email ?? null)
    );
  });
}
