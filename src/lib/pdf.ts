import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { formatIstDateOnly } from "./date";
import { isZeroDecimal } from "./money";

export interface ProformaPdfData {
  company: {
    name: string;
    legalName: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
  };
  piNo: string | null;
  revisionNo: number;
  issuedAt: string | null;
  status?: string;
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

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;
const CONTENT_BOTTOM = MARGIN + 26;
const COMPANY_W = 238;
const LEFT_W = CONTENT_W - COMPANY_W - 18;

const INK: RGB = rgb(0.086, 0.09, 0.11);
const MUTED: RGB = rgb(0.34, 0.35, 0.31);
const RULE: RGB = rgb(0.8, 0.8, 0.77);
const HEADER_BG: RGB = rgb(0.941, 0.941, 0.941);

const CHAR_MAP: Record<string, string> = {
  "\u2014": "-",
  "\u2013": "-",
  "\u2192": "->",
  "\u20B9": "Rs.",
  "\u2019": "'",
  "\u2018": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u00B7": "-",
};

/** Map characters outside the WinAnsi/Latin-1 safe set to readable ASCII equivalents. */
export function pdfSafe(input: string): string {
  let out = "";
  for (const ch of input) {
    const mapped = CHAR_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if (ch === "\n" || ch === "\r" || ch === "\t") {
      out += " ";
    } else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += ch;
    } else {
      out += "?";
    }
  }
  return out;
}

function wrapText(raw: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const normalized = String(raw ?? "").replace(/\r\n?/g, "\n");
  const paragraphs = normalized.split("\n");
  const out: string[] = [];
  for (const paragraph of paragraphs) {
    const safe = pdfSafe(paragraph);
    if (safe.trim() === "") {
      out.push("");
      continue;
    }
    const words = safe.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      let piece = word;
      while (piece.length > 1 && font.widthOfTextAtSize(piece, size) > maxWidth) {
        let cut = piece.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(piece.slice(0, cut), size) > maxWidth) cut -= 1;
        if (current) {
          out.push(current);
          current = "";
        }
        out.push(piece.slice(0, cut));
        piece = piece.slice(cut);
      }
      if (!current) {
        current = piece;
      } else if (font.widthOfTextAtSize(`${current} ${piece}`, size) <= maxWidth) {
        current = `${current} ${piece}`;
      } else {
        out.push(current);
        current = piece;
      }
    }
    if (current) out.push(current);
  }
  return out.length > 0 ? out : [""];
}

function fitLine(raw: string, font: PDFFont, size: number, maxWidth: number): string {
  const safe = pdfSafe(raw);
  if (font.widthOfTextAtSize(safe, size) <= maxWidth) return safe;
  let end = safe.length;
  while (end > 0 && font.widthOfTextAtSize(`${safe.slice(0, end)}...`, size) > maxWidth) end -= 1;
  return `${safe.slice(0, end)}...`;
}

function formatMoneyDisplay(value: string | null | undefined): string {
  if (value === null || value === undefined || value.trim() === "") return "Rs. 0.00";
  const num = Number(value);
  if (!Number.isFinite(num)) return `Rs. ${pdfSafe(value)}`;
  return `Rs. ${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function specLines(spec: Record<string, unknown> | null | undefined): string[] {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return [];
  return Object.entries(spec).map(([key, value]) => {
    let rendered: string;
    if (typeof value === "string") rendered = value;
    else if (typeof value === "number" || typeof value === "boolean") rendered = String(value);
    else if (value === null || value === undefined) rendered = "";
    else rendered = JSON.stringify(value);
    return `${key}: ${rendered}`;
  });
}

export async function renderProformaPdfBytes(data: ProformaPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages: PDFPage[] = [];
  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - MARGIN;

  const addPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - MARGIN;
  };

  const draw = (
    text: string,
    x: number,
    baselineY: number,
    size: number,
    font: PDFFont = regular,
    color: RGB = INK,
  ) => {
    const safe = pdfSafe(text);
    if (!safe) return;
    page.drawText(safe, { x, y: baselineY, size, font, color });
  };

  const drawRight = (
    text: string,
    rightX: number,
    baselineY: number,
    size: number,
    font: PDFFont = regular,
    color: RGB = INK,
  ) => {
    const safe = pdfSafe(text);
    if (!safe) return;
    const width = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, { x: rightX - width, y: baselineY, size, font, color });
  };

  // ---- header: company block top-right, title + meta left ----
  const company = data.company;
  const companyX = PAGE_W - MARGIN - COMPANY_W;
  let cy = PAGE_H - MARGIN - 13;
  const companyNameLines = wrapText(company.name || "Excel Abrasives", bold, 16, COMPANY_W);
  for (const line of companyNameLines) {
    draw(line, companyX, cy, 16, bold);
    cy -= 18;
  }
  if (company.legalName.trim()) {
    for (const line of wrapText(company.legalName, regular, 9.5, COMPANY_W)) {
      draw(line, companyX, cy, 9.5, regular, MUTED);
      cy -= 11.5;
    }
  }
  if (company.address.trim()) {
    for (const line of wrapText(company.address, regular, 8.5, COMPANY_W)) {
      draw(line, companyX, cy, 8.5, regular);
      cy -= 10.5;
    }
  }
  const companyContact = [company.phone, company.email].filter((v) => v.trim() !== "").join(" · ");
  if (companyContact) {
    for (const line of wrapText(companyContact, regular, 8.5, COMPANY_W)) {
      draw(line, companyX, cy, 8.5, regular);
      cy -= 10.5;
    }
  }
  if (company.gstin.trim()) {
    for (const line of wrapText(`GSTIN: ${company.gstin}`, bold, 8.5, COMPANY_W)) {
      draw(line, companyX, cy, 8.5, bold);
      cy -= 10.5;
    }
  }

  let ly = PAGE_H - MARGIN - 16;
  draw("PROFORMA INVOICE", MARGIN, ly, 18, bold);
  ly -= 17;
  const metaParts = [
    `PI No: ${data.piNo ?? "Draft"}`,
    `Date: ${data.issuedAt ? `${formatIstDateOnly(data.issuedAt)} (IST)` : "Not issued"}`,
  ];
  if (data.revisionNo > 0) metaParts.push(`Revision ${data.revisionNo}`);
  if (data.status && data.status !== "ISSUED") metaParts.push(`Status: ${data.status}`);
  for (const line of wrapText(metaParts.join("   |   "), regular, 9, LEFT_W)) {
    draw(line, MARGIN, ly, 9, regular, MUTED);
    ly -= 11.5;
  }

  y = Math.min(cy, ly) - 14;

  // ---- bill to ----
  draw("BILL TO", MARGIN, y, 9, bold, MUTED);
  y -= 15;
  draw(data.customer.name, MARGIN, y, 11, bold);
  y -= 13;
  if (data.customer.contactPerson) {
    draw(`Contact: ${data.customer.contactPerson}`, MARGIN, y, 9, regular);
    y -= 11.5;
  }
  if (data.customer.billingAddress.trim()) {
    for (const line of wrapText(data.customer.billingAddress, regular, 9, 320)) {
      draw(line, MARGIN, y, 9, regular);
      y -= 11.5;
    }
  }
  const customerContact = [data.customer.mobile, data.customer.email]
    .filter((v): v is string => Boolean(v && v.trim() !== ""))
    .join(" · ");
  if (customerContact) {
    draw(customerContact, MARGIN, y, 9, regular);
    y -= 11.5;
  }
  draw(
    `GSTIN: ${data.customer.gstin || "—"}   |   State Code: ${data.customer.stateCode || "—"}`,
    MARGIN,
    y,
    9,
    regular,
  );
  y -= 20;

  // ---- items table ----
  const numX = MARGIN + 4;
  const descX = MARGIN + 22;
  const descWidth = 194;
  const qtyX = MARGIN + 222;
  const qtyRight = MARGIN + 282;
  const rateRight = MARGIN + 372;
  const amountRight = PAGE_W - MARGIN;
  const qtyWidth = qtyRight - qtyX;

  const drawTableHeader = () => {
    page.drawRectangle({ x: MARGIN, y: y - 20, width: CONTENT_W, height: 20, color: HEADER_BG });
    const baseline = y - 13.5;
    draw("#", numX, baseline, 8.5, bold);
    draw("Description", descX, baseline, 8.5, bold);
    draw("Qty", qtyX, baseline, 8.5, bold);
    drawRight("Rate", rateRight, baseline, 8.5, bold);
    drawRight("Amount", amountRight, baseline, 8.5, bold);
    y -= 20;
  };

  drawTableHeader();

  if (data.items.length === 0) {
    draw("No items on this proforma.", descX, y - 14, 9, regular, MUTED);
    y -= 24;
  }

  data.items.forEach((item, index) => {
    const nameLines = wrapText(item.itemName, bold, 9.5, descWidth);
    const specWrapped: string[] = [];
    for (const line of specLines(item.spec)) {
      specWrapped.push(...wrapText(line, regular, 8, descWidth));
    }
    const rowHeight = Math.max(22, 8 + nameLines.length * 11.5 + specWrapped.length * 9.5 + 4);
    if (y - rowHeight < CONTENT_BOTTOM) {
      addPage();
      drawTableHeader();
    }
    const top = y;
    let ty = top - 12;
    for (const line of nameLines) {
      draw(line, descX, ty, 9.5, bold);
      ty -= 11.5;
    }
    for (const line of specWrapped) {
      draw(line, descX, ty, 8, regular, MUTED);
      ty -= 9.5;
    }
    const firstBaseline = top - 12;
    draw(String(index + 1), numX, firstBaseline, 9, regular);
    draw(fitLine(`${item.qty} ${item.unit}`, regular, 9, qtyWidth), qtyX, firstBaseline, 9, regular);
    drawRight(formatMoneyDisplay(item.rate), rateRight, firstBaseline, 9, regular);
    drawRight(formatMoneyDisplay(item.lineTotal), amountRight, firstBaseline, 9, regular);
    page.drawLine({
      start: { x: MARGIN, y: top - rowHeight },
      end: { x: PAGE_W - MARGIN, y: top - rowHeight },
      thickness: 0.5,
      color: RULE,
    });
    y = top - rowHeight;
  });

  // ---- totals ----
  const totalsRows: { label: string; value: string; strong: boolean }[] = [
    { label: "Subtotal", value: data.subtotal, strong: false },
  ];
  if (!isZeroDecimal(data.discountTotal)) {
    totalsRows.push({ label: "Discount", value: data.discountTotal, strong: false });
  }
  totalsRows.push({ label: "Tax", value: data.taxTotal, strong: false });
  totalsRows.push({ label: "Total", value: data.total, strong: true });

  const totalsHeight = totalsRows.length * 17 + 8;
  if (y - 14 - totalsHeight < CONTENT_BOTTOM) addPage();
  else y -= 14;
  const totalsLabelRight = amountRight - 118;
  for (const row of totalsRows) {
    const size = row.strong ? 11.5 : 10;
    const font = row.strong ? bold : regular;
    drawRight(row.label, totalsLabelRight, y, size, font);
    drawRight(formatMoneyDisplay(row.value), amountRight, y, size, font);
    y -= row.strong ? 18 : 16;
  }

  // ---- notes & terms ----
  const textSections: [string, string | null][] = [
    ["Notes", data.notes],
    ["Terms & Conditions", data.terms],
  ];
  for (const [heading, body] of textSections) {
    if (!body || body.trim() === "") continue;
    const lines = wrapText(body, regular, 9, CONTENT_W);
    if (y - 16 - 20 < CONTENT_BOTTOM) addPage();
    else y -= 16;
    draw(heading, MARGIN, y, 10, bold);
    y -= 14;
    for (const line of lines) {
      if (y - 11 < CONTENT_BOTTOM) addPage();
      if (line) draw(fitLine(line, regular, 9, CONTENT_W), MARGIN, y, 9, regular);
      y -= line ? 11.5 : 5;
    }
  }

  // ---- signature block ----
  if (y - 60 < CONTENT_BOTTOM) addPage();
  else y -= 34;
  const sigX = PAGE_W - MARGIN - 190;
  draw(`For ${company.name || "Excel Abrasives"}`, sigX, y, 9.5, bold);
  y -= 34;
  draw("Authorised Signatory", sigX, y, 9, regular, MUTED);

  // ---- footer: Page X of Y ----
  const pageCount = pages.length;
  pages.forEach((current, index) => {
    const text = `Page ${index + 1} of ${pageCount}`;
    const width = regular.widthOfTextAtSize(text, 8);
    current.drawLine({
      start: { x: MARGIN, y: 34 },
      end: { x: PAGE_W - MARGIN, y: 34 },
      thickness: 0.5,
      color: RULE,
    });
    current.drawText(text, {
      x: (PAGE_W - width) / 2,
      y: 22,
      size: 8,
      font: regular,
      color: MUTED,
    });
  });

  return doc.save();
}

/** `PI-<piNo with / replaced by ->.pdf`, or `PI-draft.pdf` when there is no PI number. */
export function proformaPdfFilename(piNo: string | null | undefined): string {
  const safeNo = (piNo ?? "").trim().replace(/[\\/]/g, "-");
  return safeNo ? `PI-${safeNo}.pdf` : "PI-draft.pdf";
}

export async function downloadProformaPdf(data: ProformaPdfData, filename: string): Promise<void> {
  const bytes = await renderProformaPdfBytes(data);
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeName = filename.trim().replace(/[\\/]/g, "-") || "PI-draft.pdf";
  anchor.href = url;
  anchor.download = safeName.endsWith(".pdf") ? safeName : `${safeName}.pdf`;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
