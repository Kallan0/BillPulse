import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Currency, Invoice, formatDisplayDate } from "./types";

function formatPdfMoney(amount: number, currency: Currency): string {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const formatted = Number(amount || 0).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${formatted}`;
}

export async function generateInvoicePdf(invoice: Invoice): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const ink = rgb(0.08, 0.11, 0.15);
  const muted = rgb(0.45, 0.46, 0.49);
  const emerald = rgb(0.0, 0.42, 0.29);
  const border = rgb(0.89, 0.91, 0.93);
  const bgSoft = rgb(0.96, 0.97, 0.99);

  // Top emerald accent bar
  page.drawRectangle({
    x: 0,
    y: height - 6,
    width,
    height: 6,
    color: emerald,
  });

  const left = 48;
  const right = width - 48;
  let y = height - 56;

  // Header
  page.drawText("BillPulse", {
    x: left,
    y,
    size: 20,
    font: fontBold,
    color: ink,
  });
  page.drawText("Automated Invoicing & Ledger", {
    x: left,
    y: y - 16,
    size: 10,
    font: fontRegular,
    color: muted,
  });

  page.drawText("INVOICE", {
    x: right - 74,
    y,
    size: 18,
    font: fontBold,
    color: ink,
  });
  page.drawText(`#${invoice.invoice_number}`, {
    x: right - 95,
    y: y - 18,
    size: 11,
    font: fontMono,
    color: muted,
  });
  page.drawText(`STATUS: ${invoice.status}`, {
    x: right - 82,
    y: y - 34,
    size: 9,
    font: fontBold,
    color: emerald,
  });

  y -= 56;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 1,
    color: border,
  });

  // Metadata
  y -= 24;
  page.drawText("BILLED TO", {
    x: left,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText(invoice.client_name, {
    x: left,
    y: y - 16,
    size: 12,
    font: fontBold,
    color: ink,
  });
  if (invoice.client_email) {
    page.drawText(invoice.client_email, {
      x: left,
      y: y - 31,
      size: 10,
      font: fontRegular,
      color: muted,
    });
  }

  page.drawText("ISSUE DATE", {
    x: right - 180,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText(formatDisplayDate(invoice.created_at), {
    x: right - 180,
    y: y - 15,
    size: 10,
    font: fontMono,
    color: ink,
  });

  page.drawText("DUE DATE", {
    x: right - 80,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText(formatDisplayDate(invoice.due_date), {
    x: right - 80,
    y: y - 15,
    size: 10,
    font: fontMono,
    color: ink,
  });

  y -= 54;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 1,
    color: border,
  });

  // Table header
  y -= 22;
  page.drawRectangle({
    x: left,
    y: y - 6,
    width: right - left,
    height: 22,
    color: bgSoft,
  });
  page.drawText("DESCRIPTION", {
    x: left + 8,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText("QTY", {
    x: right - 210,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText("RATE", {
    x: right - 150,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText("AMOUNT", {
    x: right - 70,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });

  y -= 24;
  for (const item of invoice.items) {
    const qty = Number(item.quantity || 0);
    const rate = Number(item.unit_price || 0);
    const amt = qty * rate;
    const desc =
      item.description.length > 48
        ? `${item.description.slice(0, 45)}...`
        : item.description;

    page.drawText(desc, {
      x: left + 8,
      y,
      size: 10,
      font: fontRegular,
      color: ink,
    });
    page.drawText(String(qty), {
      x: right - 210,
      y,
      size: 10,
      font: fontMono,
      color: muted,
    });
    page.drawText(formatPdfMoney(rate, invoice.currency), {
      x: right - 150,
      y,
      size: 9.5,
      font: fontMono,
      color: muted,
    });
    page.drawText(formatPdfMoney(amt, invoice.currency), {
      x: right - 85,
      y,
      size: 9.5,
      font: fontMono,
      color: ink,
    });

    y -= 22;
    page.drawLine({
      start: { x: left, y: y + 8 },
      end: { x: right, y: y + 8 },
      thickness: 0.5,
      color: border,
    });
  }

  // Totals block
  y -= 16;
  const totalsX = right - 200;
  page.drawText("Subtotal", {
    x: totalsX,
    y,
    size: 10,
    font: fontRegular,
    color: muted,
  });
  page.drawText(formatPdfMoney(invoice.subtotal, invoice.currency), {
    x: right - 95,
    y,
    size: 10,
    font: fontMono,
    color: ink,
  });

  y -= 18;
  page.drawText(`Tax (${invoice.tax_percent}%)`, {
    x: totalsX,
    y,
    size: 10,
    font: fontRegular,
    color: muted,
  });
  page.drawText(formatPdfMoney(invoice.tax_amount, invoice.currency), {
    x: right - 95,
    y,
    size: 10,
    font: fontMono,
    color: ink,
  });

  y -= 22;
  page.drawLine({
    start: { x: totalsX, y: y + 12 },
    end: { x: right, y: y + 12 },
    thickness: 1,
    color: border,
  });

  page.drawText("Total Due", {
    x: totalsX,
    y,
    size: 12,
    font: fontBold,
    color: ink,
  });
  page.drawText(formatPdfMoney(invoice.grand_total, invoice.currency), {
    x: right - 105,
    y,
    size: 12,
    font: fontBold,
    color: ink,
  });

  if ((invoice.tds_percent ?? 0) > 0) {
    y -= 18;
    page.drawText(`TDS (${invoice.tds_percent}%)`, {
      x: totalsX,
      y,
      size: 9.5,
      font: fontRegular,
      color: muted,
    });
    page.drawText(`-${formatPdfMoney(invoice.tds_amount, invoice.currency)}`, {
      x: right - 100,
      y,
      size: 9.5,
      font: fontMono,
      color: muted,
    });

    y -= 18;
    page.drawText("Net Receivable", {
      x: totalsX,
      y,
      size: 10,
      font: fontBold,
      color: emerald,
    });
    page.drawText(formatPdfMoney(invoice.net_receivable, invoice.currency), {
      x: right - 100,
      y,
      size: 10,
      font: fontBold,
      color: emerald,
    });
  }

  // Notes
  if (invoice.notes) {
    y -= 38;
    page.drawText("NOTES & PAYMENT TERMS", {
      x: left,
      y,
      size: 8.5,
      font: fontBold,
      color: muted,
    });
    page.drawText(invoice.notes.slice(0, 120), {
      x: left,
      y: y - 15,
      size: 9.5,
      font: fontRegular,
      color: muted,
    });
  }

  // Footer
  page.drawLine({
    start: { x: left, y: 52 },
    end: { x: right, y: 52 },
    thickness: 0.5,
    color: border,
  });
  page.drawText("Powered by BillPulse", {
    x: left,
    y: 34,
    size: 9,
    font: fontBold,
    color: muted,
  });

  return doc.save();
}
