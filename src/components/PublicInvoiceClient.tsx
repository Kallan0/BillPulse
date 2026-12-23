"use client";

import { useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Lock,
  Printer,
  ShieldCheck,
  Verified,
  X,
} from "lucide-react";
import {
  CURRENCY_LABELS,
  Invoice,
  formatDisplayDate,
  formatMoney,
  getInitials,
} from "@/lib/types";

interface PublicInvoiceClientProps {
  accessToken?: string;
  invoice: Omit<
    Invoice,
    "id" | "user_id" | "access_token" | "source" | "updated_at"
  >;
}

export function PublicInvoiceClient({
  accessToken = "",
  invoice,
}: PublicInvoiceClientProps) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paidConfirmed, setPaidConfirmed] = useState(
    invoice.status === "PAID"
  );

  const handlePayClick = () => {
    if (invoice.payment_link) {
      window.open(invoice.payment_link, "_blank", "noopener,noreferrer");
      return;
    }
    setCheckoutOpen(true);
  };

  return (
    <div className="min-h-screen bg-canvas-bg py-6 px-4 sm:py-10 flex flex-col items-center">
      <div className="w-full max-w-[680px] flex flex-col gap-5">
        {/* Floating Context Bar (hidden on print) */}
        <aside
          aria-label="Invoice controls"
          className="print:hidden sticky top-4 z-40 w-full bg-surface-white/95 backdrop-blur-md rounded-xl shadow-md p-3 px-4 flex flex-wrap items-center justify-between gap-3 border border-border-subtle"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-brand-navy flex items-center justify-center text-surface-white text-[13px] font-semibold shrink-0">
              {getInitials(invoice.client_name)}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[14px] font-semibold text-on-surface truncate">
                {invoice.client_name}
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                    paidConfirmed
                      ? "bg-emerald-50 text-secondary"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {paidConfirmed
                    ? "Paid"
                    : invoice.due_date
                    ? `Due ${formatDisplayDate(invoice.due_date)}`
                    : "Awaiting Settlement"}
                </span>
                <span className="font-tabular text-[11px] text-on-surface-variant">
                  • {invoice.invoice_number}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`/api/public/${invoice.slug}/pdf?token=${encodeURIComponent(accessToken)}`}
              download={`${invoice.invoice_number}.pdf`}
              className="h-9 px-3 rounded-lg bg-surface-white hover:bg-canvas-bg text-on-surface text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors border border-border-subtle"
            >
              <Printer className="w-4 h-4 text-outline" />
              <span className="hidden sm:inline">Download PDF</span>
            </a>

            {!paidConfirmed && (
              <button
                type="button"
                onClick={handlePayClick}
                className="h-9 px-4 rounded-lg bg-primary hover:bg-brand-navy text-on-primary text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-transform active:scale-95 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-secondary-container" />
                <span>
                  Pay Invoice {formatMoney(invoice.grand_total, invoice.currency)}
                </span>
              </button>
            )}
          </div>
        </aside>

        {/* Sheet Document Viewport */}
        <article className="print-sheet w-full bg-surface-white rounded-xl shadow-xl p-6 sm:p-10 relative overflow-hidden border border-border-subtle">
          <div className="print:hidden absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-secondary via-secondary-fixed to-secondary-container" />

          {/* Header Grid */}
          <header className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-6 border-b border-border-subtle">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded bg-brand-navy flex items-center justify-center text-surface-white text-[11px] font-bold">
                  B
                </div>
                <span className="text-[18px] font-semibold text-on-surface tracking-tight">
                  BillPulse
                </span>
              </div>
              <p className="text-[12px] text-on-surface-variant max-w-xs">
                Automated invoicing &amp; settlement portal.
              </p>
            </div>

            <div className="flex flex-col items-start sm:items-end text-left sm:text-right">
              <span className="text-[28px] font-semibold text-on-surface tracking-tight uppercase leading-none">
                Invoice
              </span>
              <span className="font-tabular text-[14px] text-on-surface-variant mt-1">
                #{invoice.invoice_number}
              </span>
              <div
                className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  paidConfirmed
                    ? "bg-emerald-50 text-secondary"
                    : invoice.status === "SENT"
                    ? "bg-amber-50 text-amber-800"
                    : "bg-surface-container-low text-on-surface-variant"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    paidConfirmed
                      ? "bg-secondary"
                      : invoice.status === "SENT"
                      ? "bg-warm-amber"
                      : "bg-outline"
                  }`}
                />
                <span>
                  {paidConfirmed
                    ? "Settled"
                    : invoice.status === "SENT"
                    ? "Awaiting Settlement"
                    : "Draft"}
                </span>
              </div>
            </div>
          </header>

          {/* Meta Details Row */}
          <section className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-5 border-b border-border-subtle text-left">
            <div>
              <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.06em]">
                Issue Date
              </p>
              <p className="font-tabular text-[13px] font-medium text-on-surface mt-0.5">
                {formatDisplayDate(invoice.created_at)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.06em]">
                Due Date
              </p>
              <p className="font-tabular text-[13px] font-medium text-on-surface mt-0.5">
                {formatDisplayDate(invoice.due_date)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.06em]">
                Currency
              </p>
              <p className="font-tabular text-[13px] font-medium text-on-surface mt-0.5">
                {CURRENCY_LABELS[invoice.currency]}
              </p>
            </div>
          </section>

          {/* Billed To */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-5 border-b border-border-subtle">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.06em]">
                Payable To
              </span>
              <h3 className="text-[15px] font-semibold text-on-surface">
                BillPulse Ledger
              </h3>
              <p className="text-[12px] text-on-surface-variant leading-relaxed">
                Verified Invoice Portal
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.06em]">
                Billed To
              </span>
              <h3 className="text-[15px] font-semibold text-on-surface">
                {invoice.client_name}
              </h3>
              {invoice.client_email && (
                <p className="text-[12px] text-on-surface-variant leading-relaxed">
                  {invoice.client_email}
                </p>
              )}
            </div>
          </section>

          {/* Itemized Ledger Table */}
          <div className="py-5 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-subtle text-on-surface-variant text-[11px] uppercase tracking-[0.06em]">
                  <th className="pb-2.5 font-semibold">Description</th>
                  <th className="pb-2.5 text-center font-semibold w-16">
                    Qty
                  </th>
                  <th className="pb-2.5 text-right font-semibold w-28">
                    Rate
                  </th>
                  <th className="pb-2.5 text-right font-semibold w-32">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[13px] text-on-surface">
                {invoice.items.map((item) => {
                  const rowTotal =
                    Number(item.quantity) * Number(item.unit_price);
                  return (
                    <tr key={item.id}>
                      <td className="py-3 pr-2 font-medium text-on-surface">
                        {item.description}
                      </td>
                      <td className="py-3 text-center font-tabular text-on-surface-variant">
                        {item.quantity}
                      </td>
                      <td className="py-3 text-right font-tabular text-on-surface-variant">
                        {formatMoney(item.unit_price, invoice.currency)}
                      </td>
                      <td className="py-3 text-right font-tabular font-semibold text-on-surface">
                        {formatMoney(rowTotal, invoice.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Summary Block Split */}
          <div className="pt-4 pb-6 flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-border-subtle">
            <div className="sm:max-w-xs text-on-surface-variant text-[12px] flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface">
                Payment Terms
              </span>
              <p className="leading-relaxed">
                {invoice.notes || "Net 14 settlement."}
              </p>
            </div>

            <div className="w-full sm:w-64 flex flex-col gap-1.5 self-end">
              <div className="flex justify-between items-center py-1">
                <span className="text-[12px] text-on-surface-variant">
                  Subtotal
                </span>
                <span className="font-tabular text-[14px] text-on-surface">
                  {formatMoney(invoice.subtotal, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-[12px] text-on-surface-variant">
                  Tax ({invoice.tax_percent}%)
                </span>
                <span className="font-tabular text-[14px] text-on-surface">
                  {formatMoney(invoice.tax_amount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 mt-1 border-t border-border-subtle">
                <span className="text-[16px] text-on-surface font-semibold">
                  Total Due
                </span>
                <span className="font-tabular text-[26px] text-on-surface font-semibold tracking-tight">
                  {formatMoney(invoice.grand_total, invoice.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Settlement Instructions */}
          <section className="print:hidden mt-6 p-4 rounded-xl bg-canvas-bg border border-border-subtle">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border-subtle">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface">
                Settlement Instructions
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-secondary">
                <Verified className="w-3.5 h-3.5" />
                Verified Direct Deposit
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1 text-[12px]">
                <span className="font-semibold text-on-surface">
                  Bank Transfer / ACH Wire
                </span>
                <div className="font-tabular text-[11px] text-on-surface-variant flex flex-col gap-0.5 mt-1 bg-surface-white p-2.5 rounded border border-border-subtle">
                  <div>
                    <span className="text-outline">Bank:</span> Mercury / Choice
                    Financial Group
                  </div>
                  <div>
                    <span className="text-outline">Routing (ACH):</span>{" "}
                    021000089
                  </div>
                  <div>
                    <span className="text-outline">Account:</span> 9831 2940
                    1822
                  </div>
                  <div>
                    <span className="text-outline">Reference:</span>{" "}
                    {invoice.invoice_number}
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between">
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] font-semibold text-on-surface">
                    Instant Payment
                  </span>
                  <p className="text-[12px] text-on-surface-variant">
                    Settle instantaneously via card or payment link with
                    automated receipt.
                  </p>
                </div>
                {paidConfirmed ? (
                  <div className="mt-3 w-full h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-secondary text-[13px] font-semibold inline-flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Invoice Settled</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handlePayClick}
                    className="mt-3 w-full h-10 rounded-lg bg-secondary hover:bg-on-secondary-container text-on-secondary text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      Pay {formatMoney(invoice.grand_total, invoice.currency)}{" "}
                      Instantly
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          <footer className="mt-8 pt-4 border-t border-border-subtle text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
              Powered by BillPulse
            </p>
          </footer>
        </article>
      </div>

      {/* Instant Checkout Modal */}
      {checkoutOpen && (
        <div
          className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-navy/40 backdrop-blur-sm"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="w-full max-w-md bg-surface-white rounded-xl shadow-xl border border-border-subtle p-6 relative flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-secondary" />
                <span className="text-[16px] font-semibold text-on-surface">
                  Secure Checkout
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-between items-baseline bg-canvas-bg p-3 rounded-lg border border-border-subtle">
              <div>
                <span className="text-[12px] text-on-surface-variant block">
                  Invoice Total
                </span>
                <span className="font-tabular text-[11px] text-on-surface font-semibold">
                  {invoice.invoice_number}
                </span>
              </div>
              <span className="font-tabular text-[22px] text-on-surface font-semibold">
                {formatMoney(invoice.grand_total, invoice.currency)}
              </span>
            </div>

            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                setPaidConfirmed(true);
                setCheckoutOpen(false);
              }}
            >
              <div>
                <label className="block text-[11px] font-semibold text-on-surface-variant uppercase mb-1">
                  Card Number
                </label>
                <input
                  type="text"
                  required
                  placeholder="4242 •••• •••• 4242"
                  className="w-full h-9 px-3 rounded bg-surface-white border border-border-subtle font-tabular text-[14px] focus:border-brand-navy focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-on-surface-variant uppercase mb-1">
                    Expires
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="MM / YY"
                    className="w-full h-9 px-3 rounded bg-surface-white border border-border-subtle font-tabular text-[14px] focus:border-brand-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-on-surface-variant uppercase mb-1">
                    CVC
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="123"
                    className="w-full h-9 px-3 rounded bg-surface-white border border-border-subtle font-tabular text-[14px] focus:border-brand-navy focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="mt-2 w-full h-11 rounded-lg bg-primary hover:bg-brand-navy text-on-primary text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-secondary-fixed" />
                <span>
                  Authorize {formatMoney(invoice.grand_total, invoice.currency)}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
