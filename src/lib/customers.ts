import { apiGet } from "./api";
import { nullIfBlank } from "./format";
import type {
  Contact,
  Customer,
  CustomerCreateInput,
  CustomerListItem,
  CustomerUpdateInput,
  DispatchRule,
  Transporter,
} from "./types";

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

/** Known customer form fields mapped from API field errors. */
export const CUSTOMER_FIELDS = new Set([
  "name",
  "contacts",
  "mobile",
  "email",
  "billingAddress",
  "gstin",
  "pan",
  "stateCode",
  "dispatchRule",
  "advancePctDefault",
  "creditLimit",
  "creditDays",
  "notes",
  "preferredTransportId",
  "isActive",
  "ownerId",
]);

/** Fields collapsed under "Billing terms & notes" — an error on any auto-opens the group. */
export const TERMS_FIELDS = [
  "dispatchRule",
  "advancePctDefault",
  "creditLimit",
  "creditDays",
  "notes",
  "isActive",
];

export function hasTermsFieldError(errors: Record<string, string>): boolean {
  return TERMS_FIELDS.some((key) => Boolean(errors[key]));
}

/** Controlled values of the shared customer create/edit form. */
export interface CustomerFormValues {
  name: string;
  contact1: ContactDraft;
  contact2: ContactDraft;
  preferredTransportId: string;
  mobile: string;
  email: string;
  billingAddress: string;
  gstin: string;
  pan: string;
  ownerId: string;
  dispatchRule: DispatchRule;
  advancePctDefault: string;
  creditLimit: string;
  creditDays: string;
  notes: string;
  isActive: boolean;
}

export function blankCustomerFormValues(): CustomerFormValues {
  return {
    name: "",
    contact1: blankContactDraft(),
    contact2: blankContactDraft(),
    preferredTransportId: "",
    mobile: "",
    email: "",
    billingAddress: "",
    gstin: "",
    pan: "",
    ownerId: "",
    dispatchRule: "ADVANCE",
    advancePctDefault: "",
    creditLimit: "",
    creditDays: "",
    notes: "",
    isActive: true,
  };
}

export function customerFormValuesFrom(customer: Customer): CustomerFormValues {
  return {
    name: customer.name,
    contact1: contactDraftFrom(customer.contacts?.[0]),
    contact2: contactDraftFrom(customer.contacts?.[1]),
    preferredTransportId: customer.preferredTransport?.id ?? "",
    mobile: customer.mobile,
    email: customer.email ?? "",
    billingAddress: customer.billingAddress,
    gstin: customer.gstin ?? "",
    pan: customer.pan ?? "",
    ownerId: customer.owner?.id ?? "",
    dispatchRule: customer.dispatchRule,
    advancePctDefault: customer.advancePctDefault ?? "",
    creditLimit: customer.creditLimit ?? "",
    creditDays: customer.creditDays === null ? "" : String(customer.creditDays),
    notes: customer.notes ?? "",
    isActive: customer.isActive,
  };
}

export interface CustomerFormValidation {
  fieldErrors: Record<string, string>;
  contacts: Contact[] | null;
}

/** Local validation shared by create and edit (messages mirror the API rules). */
export function validateCustomerForm(values: CustomerFormValues): CustomerFormValidation {
  const localErrors: Record<string, string> = {};
  if (!values.name.trim()) localErrors.name = "Name is required";
  if (!values.mobile.trim()) localErrors.mobile = "Mobile is required";
  if (!values.billingAddress.trim()) localErrors.billingAddress = "Billing address is required";
  if (values.creditDays.trim() !== "") {
    const parsedDays = Number(values.creditDays);
    if (!Number.isInteger(parsedDays) || parsedDays < 0) {
      localErrors.creditDays = "Enter a whole number of days (0 or more)";
    }
  }
  const contactsResult = validateContactDrafts(values.contact1, values.contact2);
  if (contactsResult.contactsError) localErrors.contacts = contactsResult.contactsError;
  if (contactsResult.contact1Error) localErrors.contact1 = contactsResult.contact1Error;
  if (contactsResult.contact2Error) localErrors.contact2 = contactsResult.contact2Error;
  return { fieldErrors: localErrors, contacts: contactsResult.contacts };
}

/** POST /customers payload — `ownerId` is only sent to users with `customers.assign`. */
export function customerCreatePayload(
  values: CustomerFormValues,
  contacts: Contact[] | null,
  canAssign: boolean,
): CustomerCreateInput {
  return {
    name: values.name.trim(),
    contacts: contacts ?? [],
    mobile: values.mobile.trim(),
    email: nullIfBlank(values.email),
    billingAddress: values.billingAddress.trim(),
    gstin: nullIfBlank(values.gstin),
    pan: nullIfBlank(values.pan),
    dispatchRule: values.dispatchRule,
    advancePctDefault: values.dispatchRule === "ADVANCE" ? nullIfBlank(values.advancePctDefault) : null,
    creditLimit: nullIfBlank(values.creditLimit),
    creditDays: values.creditDays.trim() === "" ? null : Number(values.creditDays),
    notes: nullIfBlank(values.notes),
    preferredTransportId: values.preferredTransportId === "" ? null : values.preferredTransportId,
    ...(canAssign ? { ownerId: values.ownerId === "" ? null : values.ownerId } : {}),
  };
}

/** PATCH /customers/:id payload — only changed fields are sent. */
export function customerUpdatePayload(
  values: CustomerFormValues,
  contacts: Contact[] | null,
  customer: Customer,
): CustomerUpdateInput {
  const payload: CustomerUpdateInput = {};
  const trimmedName = values.name.trim();
  if (trimmedName !== customer.name) payload.name = trimmedName;
  const nextContacts = contacts ?? [];
  if (!contactsEqual(nextContacts, customer.contacts ?? [])) payload.contacts = nextContacts;
  const nextPreferredTransportId = values.preferredTransportId === "" ? null : values.preferredTransportId;
  if (nextPreferredTransportId !== (customer.preferredTransport?.id ?? null)) {
    payload.preferredTransportId = nextPreferredTransportId;
  }
  const trimmedMobile = values.mobile.trim();
  if (trimmedMobile !== customer.mobile) payload.mobile = trimmedMobile;
  const nextEmail = nullIfBlank(values.email);
  if (nextEmail !== (customer.email ?? null)) payload.email = nextEmail;
  const trimmedAddress = values.billingAddress.trim();
  if (trimmedAddress !== customer.billingAddress) payload.billingAddress = trimmedAddress;
  const nextGstin = nullIfBlank(values.gstin);
  if (nextGstin !== (customer.gstin ?? null)) payload.gstin = nextGstin;
  const nextPan = nullIfBlank(values.pan);
  if (nextPan !== (customer.pan ?? null)) payload.pan = nextPan;
  if (values.dispatchRule !== customer.dispatchRule) payload.dispatchRule = values.dispatchRule;
  const nextAdvance = values.dispatchRule === "ADVANCE" ? nullIfBlank(values.advancePctDefault) : null;
  if (nextAdvance !== (customer.advancePctDefault ?? null)) {
    payload.advancePctDefault = nextAdvance;
  }
  const nextCreditLimit = nullIfBlank(values.creditLimit);
  if (nextCreditLimit !== (customer.creditLimit ?? null)) payload.creditLimit = nextCreditLimit;
  const nextCreditDays = values.creditDays.trim() === "" ? null : Number(values.creditDays);
  if (nextCreditDays !== (customer.creditDays ?? null)) payload.creditDays = nextCreditDays;
  const nextNotes = nullIfBlank(values.notes);
  if (nextNotes !== (customer.notes ?? null)) payload.notes = nextNotes;
  if (values.isActive !== customer.isActive) payload.isActive = values.isActive;
  return payload;
}
