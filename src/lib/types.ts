export interface User {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  permissions: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export interface Session {
  user: User;
  permissions: string[];
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  short: string;
  blurb: string;
  sortIndex: number;
  productCount: number;
}

export interface ProductListItem {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  image: string;
  imageTone: string | null;
  sortIndex: number;
  onSite: boolean;
  category: { slug: string; name: string; short?: string };
  variantCount: number;
  updatedAt: string;
}

export interface ProductImage {
  url: string;
  alt: string | null;
  sortIndex: number;
}

export interface SpecRow {
  id?: string;
  label: string;
  value: string;
  sortIndex: number;
}

export interface SpecGroup {
  id?: string;
  title: string | null;
  sortIndex: number;
  rows: SpecRow[];
}

export interface SpecTable {
  id?: string;
  title: string | null;
  columns: string[];
  rows: string[][];
  note: string | null;
  sortIndex: number;
}

export interface Variant {
  id: string;
  variantKey: string;
  name: string;
  group: string | null;
  description: string;
  features: string[];
  image: string | null;
  note: string | null;
  sortIndex: number;
  specGroups: SpecGroup[];
  specTables: SpecTable[];
}

export interface Fact {
  label: string;
  value: string;
}

export interface AdminProductDetail {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  intro: string[];
  highlights: string[];
  facts: Fact[];
  applications: string[];
  image: string;
  imageTone: string | null;
  altImage: string | null;
  closeNote: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  sortIndex: number;
  updatedAt: string;
  createdAt: string;
  onSite: boolean;
  category: { id: string; slug: string; name: string; short: string; blurb: string };
  variants: Variant[];
  images: ProductImage[];
  industries: { slug: string; name: string }[];
}

export interface ProductVariantInput {
  variantKey: string;
  name: string;
  group: string | null;
  description: string;
  features: string[];
  image: string | null;
  note: string | null;
  sortIndex: number;
  specGroups: { title: string | null; sortIndex: number; rows: SpecRow[] }[];
  specTables: { title: string | null; columns: string[]; rows: string[][]; note: string | null; sortIndex: number }[];
}

export interface Industry {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string | null;
  sortIndex: number;
  productIds: string[];
}

export type EnquiryStatus = "NEW" | "READ" | "CLOSED";

export interface Enquiry {
  id: string;
  name: string;
  company: string | null;
  phone: string;
  email: string | null;
  productId: string | null;
  product: { id: string; slug: string; name: string } | null;
  message: string;
  status: EnquiryStatus;
  sourcePage: string | null;
  createdAt: string;
}

export interface PageRow {
  id: string;
  slug: string;
  title: string;
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
  isPublished: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface RedirectRow {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  note: string | null;
  createdAt: string;
}

export interface UploadResult {
  key: string;
  url: string;
  width: number;
  height: number;
}

export interface SettingsData {
  company: {
    name: string;
    legalName: string;
    tagline: string;
    description: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
    website: string;
  };
  contact: {
    phone: string;
    whatsapp: string;
    email: string;
    hours: string;
    addressLine1: string;
    addressLine2: string;
    region: string;
    mapQuery: string;
  };
  socials: {
    instagram?: string;
    linkedin?: string;
    youtube?: string;
    facebook?: string;
  };
  analytics: Record<string, unknown>;
  enquiryRecipients: string[];
  payment: {
    upiVpa: string;
    payeeName: string;
    upiNoteTemplate?: string;
  };
  piNumbering: {
    format: string;
    fyStartMonth: number;
    seqPadding: number;
  };
  taxDefaults: {
    defaultGstPct: number;
    stateCode: string;
  };
}

export interface Paged<T> {
  items: T[];
  nextCursor?: string | null;
}

export type DispatchRule = "FULL" | "ADVANCE" | "CREDIT";

export interface CustomerListItem {
  id: string;
  name: string;
  contactPerson: string | null;
  mobile: string;
  email: string | null;
  dispatchRule: DispatchRule;
  advancePctDefault: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  contactPerson: string | null;
  mobile: string;
  email: string | null;
  billingAddress: string;
  gstin: string | null;
  stateCode: string | null;
  dispatchRule: DispatchRule;
  advancePctDefault: string | null;
  creditLimit: string | null;
  creditDays: number | null;
  notes: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerCreateInput {
  name: string;
  contactPerson?: string | null;
  mobile: string;
  email?: string | null;
  billingAddress: string;
  gstin?: string | null;
  stateCode?: string | null;
  dispatchRule?: DispatchRule;
  advancePctDefault?: string | null;
  creditLimit?: string | null;
  creditDays?: number | null;
  notes?: string | null;
}

export interface CustomerUpdateInput {
  name?: string;
  contactPerson?: string | null;
  mobile?: string;
  email?: string | null;
  billingAddress?: string;
  gstin?: string | null;
  stateCode?: string | null;
  dispatchRule?: DispatchRule;
  advancePctDefault?: string | null;
  creditLimit?: string | null;
  creditDays?: number | null;
  notes?: string | null;
  isActive?: boolean;
}

export interface CustomerDuplicate {
  id: string;
  name: string;
  mobile: string;
}

export type CustomerCreateResult = Customer & {
  duplicateWarning: boolean;
  duplicates: CustomerDuplicate[];
};

export interface LedgerSummary {
  billed: string;
  received: string;
  adjustments: string;
  balance: string;
  overdueCount: number;
  overdueAmount: string;
}

export type CustomerDetail = Customer & { ledgerSummary: LedgerSummary };

export type LedgerEntryType = "PI" | "PAYMENT" | "ADJUSTMENT";

export interface LedgerEntry {
  date: string;
  type: LedgerEntryType;
  ref: string;
  proformaId?: string;
  paymentId?: string;
  debit: string;
  credit: string;
  balance: string;
}

export interface CustomerLedger {
  customerId: string;
  balance: string;
  entries: LedgerEntry[];
}

export interface DashboardCounts {
  todayPis: number;
  awaitingApproval: number;
  dispatchQueue: number;
  visitsToday: number;
  newEnquiries: number;
  myDrafts: number;
}

export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  items: NotificationRow[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface ProformaPaidSummary {
  approvedTotal: string;
  claimedTotal: string;
  paidStatus: string;
  requiredAmount: string;
  gateMet: boolean;
  gateReason: string;
}

export interface ProformaListItem {
  id: string;
  piNo: string | null;
  fiscalYear: string | null;
  status: string;
  revisionNo: number;
  customer: { id: string; name: string; mobile: string };
  dispatchRule: DispatchRule;
  requiredAdvancePct: string | null;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
  paid: ProformaPaidSummary;
}

export interface VisitListItem {
  id: string;
  exec: { id: string; name: string };
  customerId: string | null;
  placeName: string;
  lat: number;
  lng: number;
  accuracyM: number | null;
  notes: string | null;
  checkedInAt: string;
  checkedOutAt: string | null;
  receivedAt: string;
  createdAt: string;
  photoCount: number;
  syncState: null;
}
