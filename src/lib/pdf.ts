import {
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  appendBezierCurve,
  clip,
  closePath,
  endPath,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import { formatIstDateOnly } from "./date";
import { formatINR, isZeroDecimal } from "./money";
import { specEntries } from "./proformaItems";

export interface ProformaPdfData {
  company: {
    name: string;
    legalName: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
    website?: string;
    bankName?: string;
    accountName?: string;
    accountNumber?: string;
    ifsc?: string;
    branch?: string;
  };
  piNo: string | null;
  revisionNo: number;
  issuedAt: string | null;
  status?: string;
  /** Name of the sales executive who issued/prepared the PI (when available). */
  issuedBy?: string | null;
  /** UPI QR image (data URI) for the payment block; fetched from the public pay summary. */
  payQrDataUri?: string | null;
  /** Hosted pay-page URL shown as a clickable link in the payment block. */
  payUrl?: string | null;
  /** Amount still due shown in the payment block. */
  amountDue?: string | null;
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
const RIGHT_W = 190;
const LEFT_W = CONTENT_W - RIGHT_W - 18;
const LOGO_PATH = "/brand/logo-chip-bw.png";
const LOGO_SIZE = 44;

// Documents print in black and white only.
const INK: RGB = rgb(0.04, 0.04, 0.04);
const MUTED: RGB = rgb(0.33, 0.33, 0.33);
const RULE: RGB = rgb(0.78, 0.78, 0.78);
const HEADER_BG: RGB = rgb(0.94, 0.94, 0.94);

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

/** Wrap text but keep at most `maxLines`, ending the last line with an ellipsis when clipped. */
function clampLines(
  raw: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines = wrapText(raw, font, size, maxWidth);
  if (lines.length <= maxLines) return lines;
  const shown = lines.slice(0, maxLines);
  const last = shown[maxLines - 1];
  let end = last.length;
  while (end > 0 && font.widthOfTextAtSize(`${last.slice(0, end)}...`, size) > maxWidth) end -= 1;
  shown[maxLines - 1] = `${last.slice(0, end).trimEnd()}...`;
  return shown;
}

/** Format an API money string for the PDF (blank/null → "Rs. 0.00"; ₹ mapped by pdfSafe). */
function pdfMoney(value: string | null | undefined): string {
  return formatINR(value?.trim() ? value : "0").replace("₹", "Rs. ");
}

export async function renderProformaPdfBytes(data: ProformaPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  // Brand logo is optional: if the asset cannot be loaded the PDF still renders text-only.
  let logo: PDFImage | null = null;
  try {
    const response = await fetch(LOGO_PATH);
    if (response.ok) logo = await doc.embedPng(await response.arrayBuffer());
  } catch {
    logo = null;
  }
  // Payment QR is optional (fetched pay summary); the block renders without it.
  let payQrImage: PDFImage | null = null;
  if (data.payQrDataUri) {
    try {
      const b64 = data.payQrDataUri.includes(",")
        ? data.payQrDataUri.slice(data.payQrDataUri.indexOf(",") + 1)
        : data.payQrDataUri;
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      payQrImage = await doc.embedPng(bytes);
    } catch {
      payQrImage = null;
    }
  }
  const pages: PDFPage[] = [];
  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);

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

  // ---- header: logo + company block left, title + meta right (repeated on every page) ----
  const company = data.company;
  const issuedBy = (data.issuedBy ?? "").trim();
  const metaLines: string[] = [
    `PI No: ${data.piNo ?? "Draft"}`,
    `Date: ${data.issuedAt ? `${formatIstDateOnly(data.issuedAt)} (IST)` : "Not issued"}`,
  ];
  if (issuedBy) metaLines.push(`Sales Executive: ${issuedBy}`);
  if (data.revisionNo > 0) metaLines.push(`Revision ${data.revisionNo}`);
  if (data.status && data.status !== "ISSUED") metaLines.push(`Status: ${data.status}`);

  const drawPageHeader = (): number => {
    if (logo) {
      // The logo chip is a square PNG that the brand lockup always shows as a circle.
      const logoX = MARGIN;
      const logoY = PAGE_H - MARGIN - LOGO_SIZE;
      const r = LOGO_SIZE / 2;
      const cx = logoX + r;
      const cy = logoY + r;
      const k = r * 0.5522847498;
      page.pushOperators(
        pushGraphicsState(),
        moveTo(cx + r, cy),
        appendBezierCurve(cx + r, cy + k, cx + k, cy + r, cx, cy + r),
        appendBezierCurve(cx - k, cy + r, cx - r, cy + k, cx - r, cy),
        appendBezierCurve(cx - r, cy - k, cx - k, cy - r, cx, cy - r),
        appendBezierCurve(cx + k, cy - r, cx + r, cy - k, cx + r, cy),
        closePath(),
        clip(),
        endPath(),
      );
      page.drawImage(logo, { x: logoX, y: logoY, width: LOGO_SIZE, height: LOGO_SIZE });
      page.pushOperators(popGraphicsState());
    }
    const companyTextX = logo ? MARGIN + LOGO_SIZE + 10 : MARGIN;
    const companyTextW = LEFT_W - (logo ? LOGO_SIZE + 10 : 0);
    let cy = PAGE_H - MARGIN - 13;
    const companyNameLines = wrapText(company.name || "Excel Abrasives", bold, 15, companyTextW);
    for (const line of companyNameLines) {
      draw(line, companyTextX, cy, 15, bold);
      cy -= 17;
    }
    if (company.legalName.trim()) {
      for (const line of wrapText(company.legalName, regular, 9, companyTextW)) {
        draw(line, companyTextX, cy, 9, regular, MUTED);
        cy -= 11;
      }
    }
    if (company.address.trim()) {
      for (const line of wrapText(company.address, regular, 8.5, companyTextW)) {
        draw(line, companyTextX, cy, 8.5, regular);
        cy -= 10.5;
      }
    }
    const companyContact = [company.phone, company.email]
      .filter((v) => v.trim() !== "")
      .join(" · ");
    if (companyContact) {
      for (const line of wrapText(companyContact, regular, 8.5, companyTextW)) {
        draw(line, companyTextX, cy, 8.5, regular);
        cy -= 10.5;
      }
    }
    if (company.gstin.trim()) {
      for (const line of wrapText(`GSTIN: ${company.gstin}`, bold, 8.5, companyTextW)) {
        draw(line, companyTextX, cy, 8.5, bold);
        cy -= 10.5;
      }
    }

    const rightX = PAGE_W - MARGIN;
    let ly = PAGE_H - MARGIN - 15;
    drawRight("PROFORMA INVOICE", rightX, ly, 18, bold);
    ly -= 17;
    for (const meta of metaLines) {
      for (const line of wrapText(meta, regular, 9, RIGHT_W)) {
        drawRight(line, rightX, ly, 9, regular, MUTED);
        ly -= 11.5;
      }
    }

    const headerBottom = Math.min(cy, ly);
    page.drawLine({
      start: { x: MARGIN, y: headerBottom - 6 },
      end: { x: PAGE_W - MARGIN, y: headerBottom - 6 },
      thickness: 1,
      color: INK,
    });
    return headerBottom - 24;
  };

  let y = drawPageHeader();
  const addPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = drawPageHeader();
  };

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

  // ---- items table (full bordered grid: outer box + column and row rules) ----
  const tableLeft = MARGIN;
  const tableRight = PAGE_W - MARGIN;
  const colEdges = [tableLeft, MARGIN + 24, MARGIN + 218, MARGIN + 290, MARGIN + 390, tableRight];
  const numX = colEdges[0] + 4;
  const descX = colEdges[1] + 6;
  const descWidth = colEdges[2] - colEdges[1] - 12;
  const qtyX = colEdges[2] + 6;
  const qtyWidth = colEdges[3] - colEdges[2] - 12;
  const rateRight = colEdges[4] - 6;
  const amountRight = colEdges[5] - 6;

  const drawTableVerticals = (top: number, bottom: number) => {
    colEdges.forEach((x, index) => {
      const outer = index === 0 || index === colEdges.length - 1;
      page.drawLine({
        start: { x, y: top },
        end: { x, y: bottom },
        thickness: outer ? 0.8 : 0.4,
        color: outer ? INK : RULE,
      });
    });
  };

  const drawTableRule = (ruleY: number, thickness = 0.4, color: RGB = RULE) => {
    page.drawLine({
      start: { x: tableLeft, y: ruleY },
      end: { x: tableRight, y: ruleY },
      thickness,
      color,
    });
  };

  const closeTableBottom = () => drawTableRule(y, 0.8, INK);

  const drawTableHeader = () => {
    const top = y;
    page.drawRectangle({
      x: tableLeft,
      y: top - 20,
      width: CONTENT_W,
      height: 20,
      color: HEADER_BG,
    });
    const baseline = top - 13.5;
    draw("#", numX, baseline, 8.5, bold);
    draw("Description", descX, baseline, 8.5, bold);
    draw("Qty", qtyX, baseline, 8.5, bold);
    drawRight("Rate", rateRight, baseline, 8.5, bold);
    drawRight("Amount", amountRight, baseline, 8.5, bold);
    drawTableVerticals(top, top - 20);
    drawTableRule(top, 0.8, INK);
    drawTableRule(top - 20, 0.7, INK);
    y = top - 20;
  };

  drawTableHeader();

  if (data.items.length === 0) {
    const top = y;
    draw("No items on this proforma.", descX, top - 14, 9, regular, MUTED);
    drawTableVerticals(top, top - 24);
    y = top - 24;
    closeTableBottom();
  }

  data.items.forEach((item, index) => {
    const nameLines = wrapText(item.itemName, bold, 9.5, descWidth);
    // Specs are a brief product hint, not a full datasheet: one compact summary capped at 2 lines.
    const specs = specEntries(item.spec);
    const specWrapped = specs.length
      ? clampLines(
          specs.map(([key, value]) => `${key}: ${value}`).join(" · "),
          regular,
          8,
          descWidth,
          2,
        )
      : [];
    const rowHeight = Math.max(22, 8 + nameLines.length * 11.5 + specWrapped.length * 9.5 + 4);
    if (y - rowHeight < CONTENT_BOTTOM) {
      closeTableBottom();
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
    drawRight(pdfMoney(item.rate), rateRight, firstBaseline, 9, regular);
    drawRight(pdfMoney(item.lineTotal), amountRight, firstBaseline, 9, regular);
    const bottom = top - rowHeight;
    drawTableVerticals(top, bottom);
    drawTableRule(bottom);
    y = bottom;
  });
  if (data.items.length > 0) closeTableBottom();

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
    if (row.strong) {
      page.drawLine({
        start: { x: totalsLabelRight - 8, y: y + 11 },
        end: { x: amountRight, y: y + 11 },
        thickness: 0.7,
        color: INK,
      });
    }
    drawRight(row.label, totalsLabelRight, y, size, font);
    drawRight(pdfMoney(row.value), amountRight, y, size, font);
    y -= row.strong ? 18 : 16;
  }

  // ---- payment block: QR scanner, clickable pay link and bank details (kept large) ----
  const bankLines = [
    company.bankName?.trim() ? `Bank: ${company.bankName.trim()}` : "",
    company.accountName?.trim() ? `Account name: ${company.accountName.trim()}` : "",
    company.accountNumber?.trim() ? `Account number: ${company.accountNumber.trim()}` : "",
    company.ifsc?.trim() ? `IFSC: ${company.ifsc.trim()} (RTGS/NEFT)` : "",
    company.branch?.trim() ? `Branch: ${company.branch.trim()}` : "",
  ].filter((line) => line !== "");
  const payUrlText = (data.payUrl ?? "").trim();
  const payDueText = (data.amountDue ?? "").trim();
  const showPayDue = payDueText !== "" && !isZeroDecimal(payDueText);
  if (payQrImage || payUrlText !== "" || showPayDue || bankLines.length > 0) {
    const blockH = 152;
    if (y - 16 - blockH < CONTENT_BOTTOM) addPage();
    else y -= 16;
    const blockTop = y + 12;
    const blockBottom = blockTop - blockH;
    page.drawRectangle({
      x: MARGIN,
      y: blockBottom,
      width: CONTENT_W,
      height: blockH,
      borderColor: INK,
      borderWidth: 1.2,
    });
    if (payQrImage) {
      page.drawImage(payQrImage, { x: MARGIN + 12, y: blockBottom + 12, width: 128, height: 128 });
    }
    const textX = MARGIN + (payQrImage ? 156 : 16);
    const textW = PAGE_W - MARGIN - 12 - textX;
    let cursor = blockTop - 24;
    draw("Pay online", textX, cursor, 13, bold);
    cursor -= 18;
    if (payQrImage) {
      draw("Scan the QR code with any UPI app to pay.", textX, cursor, 9.5, regular);
      cursor -= 15;
    }
    if (showPayDue) {
      draw(`Amount due: ${pdfMoney(payDueText)}`, textX, cursor, 10, bold);
      cursor -= 15;
    }
    if (payUrlText !== "") {
      const linkText = fitLine(payUrlText, regular, 9.5, textW);
      draw(linkText, textX, cursor, 9.5, regular);
      const linkW = regular.widthOfTextAtSize(pdfSafe(linkText), 9.5);
      const annot = doc.context.obj({
        Type: PDFName.of("Annot"),
        Subtype: PDFName.of("Link"),
        Rect: [textX, cursor - 3, textX + linkW, cursor + 9],
        Border: [0, 0, 0],
        A: {
          Type: PDFName.of("Action"),
          S: PDFName.of("URI"),
          URI: PDFString.of(payUrlText),
        },
      });
      const annotRef = doc.context.register(annot);
      const annots = page.node.Annots();
      if (annots) annots.push(annotRef);
      else page.node.set(PDFName.of("Annots"), doc.context.obj([annotRef]));
      cursor -= 15;
    }
    for (const line of bankLines) {
      draw(fitLine(line, regular, 9.5, textW), textX, cursor, 9.5, regular);
      cursor -= 14;
    }
    y = blockBottom - 4;
  }

  // ---- notes, terms & signature: pinned to the bottom of the last page ----
  const notesWidth = CONTENT_W - 196;
  type NoteSection = { heading: string; lines: string[] };
  const noteSections: NoteSection[] = [];
  for (const [heading, body] of [
    ["Notes", data.notes],
    ["Terms & Conditions", data.terms],
  ] as [string, string | null][]) {
    if (!body || body.trim() === "") continue;
    noteSections.push({ heading, lines: wrapText(body, regular, 9, notesWidth) });
  }

  // Measure the notes block from its first heading baseline to its last body baseline.
  let measureCursor = 0;
  let lastBaseline = 0;
  noteSections.forEach((section, sectionIndex) => {
    if (sectionIndex > 0) measureCursor -= 14;
    lastBaseline = measureCursor;
    measureCursor -= 14;
    for (const line of section.lines) {
      lastBaseline = measureCursor;
      measureCursor -= line ? 11.5 : 5;
    }
  });
  const notesHeight = Math.abs(lastBaseline);
  const signatureHeight = 46;
  const pinnedBottom = CONTENT_BOTTOM + 2;
  const pinnedTop = pinnedBottom + Math.max(notesHeight, signatureHeight);
  // Long notes fall back to normal flow so they are never clipped.
  const pinFootnotes =
    notesHeight <= 320 && pinnedTop < PAGE_H - MARGIN - 150;

  const drawSignature = (labelBaseline: number) => {
    const sigX = PAGE_W - MARGIN - 190;
    draw(`For ${company.name || "Excel Abrasives"}`, sigX, labelBaseline + 46, 9.5, bold);
    page.drawLine({
      start: { x: sigX, y: labelBaseline + 12 },
      end: { x: sigX + 160, y: labelBaseline + 12 },
      thickness: 0.6,
      color: INK,
    });
    draw("Authorised Signatory", sigX, labelBaseline, 9, regular, MUTED);
  };

  if (pinFootnotes) {
    if (y - 18 < pinnedTop) addPage();
    let cursor = pinnedBottom + notesHeight;
    noteSections.forEach((section, sectionIndex) => {
      if (sectionIndex > 0) cursor -= 14;
      draw(section.heading, MARGIN, cursor, 10, bold);
      cursor -= 14;
      for (const line of section.lines) {
        if (line) draw(fitLine(line, regular, 9, notesWidth), MARGIN, cursor, 9, regular);
        cursor -= line ? 11.5 : 5;
      }
    });
    drawSignature(pinnedBottom);
  } else {
    for (const section of noteSections) {
      if (y - 16 - 20 < CONTENT_BOTTOM) addPage();
      else y -= 16;
      draw(section.heading, MARGIN, y, 10, bold);
      y -= 14;
      for (const line of section.lines) {
        if (y - 11 < CONTENT_BOTTOM) addPage();
        if (line) draw(fitLine(line, regular, 9, notesWidth), MARGIN, y, 9, regular);
        y -= line ? 11.5 : 5;
      }
    }
    if (y - 72 < CONTENT_BOTTOM) addPage();
    else y -= 34;
    drawSignature(y - 46);
  }

  // ---- footer: fixed at the bottom of every page: brand line + generated date + Page X of Y ----
  const pageCount = pages.length;
  const website = (company.website ?? "").trim();
  const footerBrand = [company.name.trim() || "Excel Abrasives", website]
    .filter((part) => part !== "")
    .join(" · ");
  const generatedLabel = `Generated ${formatIstDateOnly(new Date().toISOString())}`;
  pages.forEach((current, index) => {
    current.drawLine({
      start: { x: MARGIN, y: 34 },
      end: { x: PAGE_W - MARGIN, y: 34 },
      thickness: 0.5,
      color: RULE,
    });
    const rightText = `${generatedLabel}   |   Page ${index + 1} of ${pageCount}`;
    const rightWidth = regular.widthOfTextAtSize(rightText, 8);
    const brandText = fitLine(footerBrand, regular, 8, CONTENT_W - rightWidth - 16);
    current.drawText(brandText, {
      x: MARGIN,
      y: 22,
      size: 8,
      font: regular,
      color: MUTED,
    });
    current.drawText(rightText, {
      x: PAGE_W - MARGIN - rightWidth,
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
