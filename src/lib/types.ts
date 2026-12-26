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

export interface Contact {
  name: string;
  mobile: string;
  email: string | null;
}

export interface Transporter {
  id: string;
  name: string;
  isActive: boolean;
}

export interface TransporterRef {
  id: string;
  name: string;
}

export interface CustomerListItem {
  id: string;
  name: string;
  contactPerson: string | null;
  contacts: Contact[];
  mobile: string;
  email: string | null;
  preferredTransport: TransporterRef | null;
  dispatchRule: DispatchRule;
  advancePctDefault: string | null;
  isActive: boolean;
  createdAt: string;
  owner: { id: string; name: string } | null;
}

export interface Customer {
  id: string;
  name: string;
  contactPerson: string | null;
  contacts: Contact[];
  mobile: string;
  email: string | null;
  billingAddress: string;
  gstin: string | null;
  pan: string | null;
  stateCode: string | null;
  dispatchRule: DispatchRule;
  advancePctDefault: string | null;
  creditLimit: string | null;
  creditDays: number | null;
  notes: string | null;
  preferredTransport: TransporterRef | null;
  isActive: boolean;
  owner: { id: string; name: string } | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerCreateInput {
  name: string;
  contacts: Contact[];
  mobile: string;
  email?: string | null;
  billingAddress: string;
  gstin?: string | null;
  pan?: string | null;
  stateCode?: string | null;
  dispatchRule?: DispatchRule;
  advancePctDefault?: string | null;
  creditLimit?: string | null;
  creditDays?: number | null;
  notes?: string | null;
  preferredTransportId?: string | null;
  ownerId?: string | null;
}

export interface CustomerUpdateInput {
  name?: string;
  contacts?: Contact[];
  mobile?: string;
  email?: string | null;
  billingAddress?: string;
  gstin?: string | null;
  pan?: string | null;
  stateCode?: string | null;
  dispatchRule?: DispatchRule;
  advancePctDefault?: string | null;
  creditLimit?: string | null;
  creditDays?: number | null;
  notes?: string | null;
  preferredTransportId?: string | null;
  isActive?: boolean;
  ownerId?: string | null;
}

export interface CustomerDuplicate {
  id: string;
  name: string;
  mobile: string;
}

export type CustomerImportRowStatus = "CREATE" | "UPDATE" | "ERROR";

export interface CustomerImportRow {
  row: number;
  status: CustomerImportRowStatus;
  name: string;
  mobile: string;
  email: string | null;
  gstin: string | null;
  pan: string | null;
  billingAddress: string | null;
  existingCustomerId?: string;
  errors: Record<string, string>;
}

export interface CustomerImportPreview {
  totalRows: number;
  createCount: number;
  updateCount: number;
  errorCount: number;
  rows: CustomerImportRow[];
}

export interface CustomerImportCommitResult {
  totalRows: number;
  created: number;
  updated: number;
  failed: number;
  errors: { row: number; messages: string[] }[];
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

export interface ProformaItem {
  id: string;
  productId: string;
  variantId: string | null;
  itemName: string;
  spec: Record<string, unknown>;
  qty: string;
  unit: string;
  rate: string;
  taxPct: string;
  lineTotal: string;
  sortIndex: number;
  dispatchedQty: string;
  remainingQty: string;
}

export interface ProformaPayment {
  id: string;
  amount: string;
  mode: string;
  reference: string | null;
  paidOn: string;
  source: string;
  status: string;
  createdBy: { id: string; name: string } | null;
  approvedBy: { id: string; name: string } | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface ProformaShare {
  id: string;
  channel: string;
  recipient: string;
  sentBy: { id: string; name: string };
  sentAt: string;
  meta: Record<string, unknown>;
}

export type DispatchState = "NONE" | "PARTIAL" | "FULL";

export interface DispatchEntryItem {
  proformaItemId: string;
  itemName: string;
  unit: string;
  qty: string;
}

export interface DispatchEntry {
  id: string;
  dispatchedAt: string;
  dispatchRef: string;
  transporterId: string | null;
  transport: string | null;
  notes: string | null;
  markedBy: { id: string; name: string };
  createdAt: string;
  items: DispatchEntryItem[];
}

/** Legacy summary of the latest dispatch entry, kept on ProformaDetail for back-compat. */
export interface ProformaDispatch {
  dispatchedAt: string;
  dispatchRef: string;
  transport: string | null;
  transporterId?: string | null;
  notes: string | null;
  markedBy: { id: string; name: string };
  createdAt: string;
}

export interface DispatchMarkItemInput {
  proformaItemId: string;
  qty: string;
}

export interface DispatchMarkInput {
  dispatchedAt: string;
  dispatchRef: string;
  transporterId?: string | null;
  notes?: string | null;
  items: DispatchMarkItemInput[];
}

export interface ProformaDetail {
  id: string;
  piNo: string | null;
  fiscalYear: string | null;
  status: string;
  revisionNo: number;
  customer: {
    id: string;
    name: string;
    contactPerson: string | null;
    mobile: string;
    email: string | null;
    billingAddress: string;
    gstin: string | null;
    stateCode: string | null;
  };
  dispatchRule: DispatchRule;
  requiredAdvancePct: string | null;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  notes: string | null;
  terms: string | null;
  shareToken: string | null;
  shareUrl: string | null;
  createdBy: { id: string; name: string };
  issuedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  items: ProformaItem[];
  paid: ProformaPaidSummary;
  dispatchState: DispatchState;
  dispatches: DispatchEntry[];
  dispatch: ProformaDispatch | null;
  payments: ProformaPayment[];
  shares: ProformaShare[];
}

export interface ProformaRevisionSnapshot {
  piNo: string | null;
  fiscalYear: string | null;
  revisionNo: number;
  customer: ProformaDetail["customer"];
  items: Omit<ProformaItem, "id" | "dispatchedQty" | "remainingQty">[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  dispatchRule: DispatchRule;
  requiredAdvancePct: string | null;
  notes: string | null;
  terms: string | null;
}

export interface ProformaRevision {
  revisionNo: number;
  snapshot: ProformaRevisionSnapshot;
  reason: string | null;
  createdBy: { id: string; name: string };
  createdAt: string;
}

export interface ProformaItemPayload {
  productId: string;
  variantId?: string | null;
  itemName: string;
  spec: Record<string, string>;
  qty: string;
  unit: string;
  rate: string;
  taxPct: string;
}

export interface ProformaCreateInput {
  customerId: string;
  dispatchRule?: DispatchRule;
  requiredAdvancePct?: string | null;
  notes?: string | null;
  terms?: string | null;
  items: ProformaItemPayload[];
}

export type ProformaUpdateInput = Partial<ProformaCreateInput>;

export interface ProformaReviseInput {
  reason?: string | null;
  dispatchRule?: DispatchRule;
  requiredAdvancePct?: string | null;
  notes?: string | null;
  terms?: string | null;
  items?: ProformaItemPayload[];
}

export interface ProductCardSales {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  image: string;
  imageTone: string | null;
  category: { slug: string; name: string; short?: string };
  sortIndex: number;
  onSite: boolean;
}

export interface SalesProductVariant {
  id: string;
  name: string;
  variantKey: string;
  group: string | null;
}

export interface SalesProductDetail {
  id: string;
  name: string;
  slug: string;
  onSite: boolean;
  category?: { slug: string; name: string; short?: string };
  variants: SalesProductVariant[];
}

export interface PayPageData {
  companyName: string;
  piNo: string;
  customerName: string;
  total: string;
  approvedPaid: string;
  amountDue: string;
  paidStatus: string;
  status: string;
  upiUri: string | null;
  qrDataUrl: string | null;
  canClaim: boolean;
  claimPending: boolean;
  updatedAt: string;
}

export interface PayPiData {
  company: {
    name: string;
    legalName: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
  };
  piNo: string;
  revisionNo: number;
  issuedAt: string | null;
  status: string;
  customer: {
    name: string;
    contactPerson: string | null;
    mobile: string;
    email: string | null;
    billingAddress: string;
    gstin: string | null;
    stateCode: string | null;
  };
  items: {
    itemName: string;
    spec: Record<string, unknown>;
    qty: string;
    unit: string;
    rate: string;
    taxPct: string;
    lineTotal: string;
  }[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  notes: string | null;
  terms: string | null;
}

export type PaymentMode = "UPI" | "NEFT" | "RTGS" | "CASH" | "CHEQUE";

export interface PaymentCreateInput {
  proformaId: string;
  amount: string;
  mode: PaymentMode;
  reference?: string | null;
  paidOn: string;
}

export interface Payment {
  id: string;
  proformaId: string;
  piNo: string | null;
  customerId: string;
  customerName: string;
  amount: string;
  mode: PaymentMode;
  reference: string | null;
  paidOn: string;
  source: string;
  status: string;
  createdBy: { id: string; name: string } | null;
  approvedBy: { id: string; name: string } | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface PaymentRow {
  id: string;
  proformaId: string;
  piNo: string | null;
  customerId: string;
  customerName: string;
  amount: string;
  mode: PaymentMode;
  reference: string | null;
  paidOn: string;
  source: string;
  status: string;
  createdBy: { id: string; name: string } | null;
  approvedBy: { id: string; name: string } | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface DispatchItem {
  proforma: ProformaDetail;
  customer: { id: string; name: string; mobile: string };
  paid: { approvedTotal: string; requiredAmount: string; gateMet: boolean };
}

export interface DispatchWaitingItem extends DispatchItem {
  gateReason: string;
}

export interface VisitPhoto {
  id: string;
  takenAtDevice: string;
  lat: number;
  lng: number;
  accuracyM: number | null;
  deviceId: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
  receivedAt: string;
  fileUrl: string;
}

export interface VisitDetail {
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
  photos: VisitPhoto[];
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  meta: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

export interface PublicSiteCompany {
  name: string;
  legalName: string;
  tagline: string;
  description: string;
  address: string;
  addressLine1: string;
  addressLine2: string;
  region: string;
  mapQuery: string;
  gstin: string;
  phone: string;
  whatsapp: string;
  email: string;
  hours: string;
  url: string;
}

export interface PublicSiteInfo {
  company: PublicSiteCompany;
  socials: Record<string, unknown>;
  analytics: Record<string, unknown>;
}
