"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Link2,
  PlusCircle,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Verified,
  X,
} from "lucide-react";
import { AppShell } from "./AppShell";
import {
  CURRENCY_LABELS,
  Currency,
  Invoice,
  InvoiceStatus,
  computeInvoiceTotals,
  formatDisplayDate,
  formatMoney,
} from "@/lib/types";

interface InvoiceEditorClientProps {
  initialInvoice: Invoice;
  isNew?: boolean;
  workspaceName?: string;
  mcpToken?: string;
  mcpConnected?: boolean;
}

interface EditableItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
}

export function InvoiceEditorClient({
  initialInvoice,
  isNew = false,
  workspaceName = "Workspace",
  mcpToken,
  mcpConnected = false,
}: InvoiceEditorClientProps) {
  const router = useRouter();
  const [clientName, setClientName] = useState(initialInvoice.client_name);
  const [clientEmail, setClientEmail] = useState(
    initialInvoice.client_email ?? ""
  );
  const [currency, setCurrency] = useState<Currency>(initialInvoice.currency);
  const [taxPercent, setTaxPercent] = useState<number>(
    initialInvoice.tax_percent
  );
  const [tdsPercent, setTdsPercent] = useState<number>(
    initialInvoice.tds_percent ?? 0
  );
  const [status, setStatus] = useState<InvoiceStatus>(initialInvoice.status);
  const [dueDate, setDueDate] = useState<string>(
    initialInvoice.due_date ?? ""
  );
  const [notes, setNotes] = useState<string>(initialInvoice.notes ?? "");
  const [paymentLink, setPaymentLink] = useState<string>(
    initialInvoice.payment_link ?? ""
  );
  const [items, setItems] = useState<EditableItem[]>(
    initialInvoice.items.length > 0
      ? initialInvoice.items.map((it) => ({
          id: it.id,
          description: it.description,
          quantity: Number(it.quantity),
          unit_price: Number(it.unit_price),
        }))
      : [
          {
            id: crypto.randomUUID(),
            description: "Consulting Services",
            quantity: 1,
            unit_price: 0,
          },
        ]
  );

  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const totals = useMemo(
    () => computeInvoiceTotals(items, taxPercent, tdsPercent),
    [items, taxPercent, tdsPercent]
  );

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        description: "",
        quantity: 1,
        unit_price: 0,
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateItem = (
    id: string,
    field: keyof Omit<EditableItem, "id">,
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleSave = async (nextStatus?: InvoiceStatus) => {
    if (!clientName.trim()) {
      setErrorMsg("Client name is required");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    const cleanItems = items.map((item) => ({
      description: item.description.trim() || "Line item",
      quantity: Math.max(0.01, Number(item.quantity) || 1),
      unit_price: Math.max(0, Number(item.unit_price) || 0),
    }));

    try {
      if (isNew) {
        const res = await fetch("/api/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_name: clientName.trim(),
            client_email: clientEmail.trim() || null,
            currency,
            tax_percent: Number(taxPercent) || 0,
            status: nextStatus ?? status,
            due_date: dueDate || null,
            notes: notes || null,
            payment_link: paymentLink.trim() || null,
            source: "MANUAL",
            items: cleanItems,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setErrorMsg(body.error || "Failed to create invoice");
          return;
        }
        const created = await res.json();
        router.push(`/invoices/${created.invoice.id}`);
        return;
      }

      const res = await fetch(`/api/invoices/${initialInvoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: clientName.trim() || "Untitled Client",
          client_email: clientEmail.trim() || null,
          currency,
          tax_percent: Number(taxPercent) || 0,
          tds_percent: Number(tdsPercent) || 0,
          status: nextStatus ?? status,
          due_date: dueDate || null,
          notes: notes || null,
          payment_link: paymentLink.trim() || null,
          items: cleanItems,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error || "Failed to save changes");
        return;
      }
      if (nextStatus) setStatus(nextStatus);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2200);
    } catch {
      setErrorMsg("Network error while saving");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/invoices/${initialInvoice.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/");
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/i/${initialInvoice.slug}?token=${encodeURIComponent(initialInvoice.access_token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  };

  const statusDotClass =
    status === "PAID"
      ? "bg-secondary"
      : status === "SENT"
      ? "bg-warm-amber"
      : "bg-outline";

  const statusLabel =
    status === "PAID" ? "Paid" : status === "SENT" ? "Sent" : "Draft";

  return (
    <AppShell
      activeNav="invoices"
      workspaceName={workspaceName}
      mcpToken={mcpToken}
      mcpConnected={mcpConnected}
    >
      {/* Sticky Editor Sub-Header */}
      <div className="sticky top-16 z-30 w-full bg-surface-white/95 backdrop-blur-md border-b border-border-subtle">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary text-[12px] font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Invoices</span>
            </Link>
            <div className="h-4 w-px bg-border-subtle" />
            <div className="flex items-center gap-2.5">
              <span className="font-tabular text-[16px] text-primary font-bold tracking-tight">
                {initialInvoice.invoice_number}
              </span>
              {initialInvoice.source === "CLAUDE" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container-low text-secondary text-[11px] font-semibold">
                  <Sparkles className="w-3 h-3" />
                  <span>Drafted via Claude</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {errorMsg && (
              <span className="text-[12px] text-error font-medium mr-2">
                {errorMsg}
              </span>
            )}

            {/* Status Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setStatusMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-surface-container-low text-on-surface text-[12px] font-medium hover:bg-surface-container transition-colors cursor-pointer"
              >
                <span className={`w-2 h-2 rounded-full ${statusDotClass}`} />
                <span>{statusLabel}</span>
                <ChevronDown className="w-3.5 h-3.5 text-outline" />
              </button>
              {statusMenuOpen && (
                <div className="absolute right-0 mt-1 w-36 bg-surface-white border border-border-subtle rounded shadow-md py-1 z-50">
                  {(
                    [
                      { key: "DRAFT", label: "Draft", dot: "bg-outline" },
                      { key: "SENT", label: "Sent", dot: "bg-warm-amber" },
                      { key: "PAID", label: "Paid", dot: "bg-secondary" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setStatusMenuOpen(false);
                        setStatus(opt.key);
                        handleSave(opt.key);
                      }}
                      className="w-full text-left px-3 py-1.5 text-[12px] text-on-surface hover:bg-surface-container-low flex items-center gap-2 cursor-pointer"
                    >
                      <span className={`w-2 h-2 rounded-full ${opt.dot}`} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!isNew && (
              <>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-white border border-border-subtle text-on-surface hover:bg-surface-container-low transition-colors text-[12px] font-medium cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-secondary" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-outline" />
                  )}
                  <span>{copiedLink ? "Copied!" : "Copy Link"}</span>
                </button>

                <Link
                  href={`/i/${initialInvoice.slug}?token=${encodeURIComponent(initialInvoice.access_token)}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-white border border-border-subtle text-on-surface hover:bg-surface-container-low transition-colors text-[12px] font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-outline" />
                  <span className="hidden sm:inline">Client View</span>
                </Link>

                <a
                  href={`/api/public/${initialInvoice.slug}/pdf?token=${encodeURIComponent(initialInvoice.access_token)}`}
                  download={`${initialInvoice.invoice_number}.pdf`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-white border border-border-subtle text-on-surface hover:bg-surface-container-low transition-colors text-[12px] font-medium"
                >
                  <Download className="w-3.5 h-3.5 text-outline" />
                  <span className="hidden sm:inline">PDF</span>
                </a>

                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  title="Delete invoice"
                  className="inline-flex items-center justify-center w-8 h-8 rounded bg-surface-white border border-border-subtle text-outline hover:text-error hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-primary text-on-primary hover:bg-brand-navy transition-all text-[12px] font-medium shadow-sm disabled:opacity-60 cursor-pointer"
            >
              {savedToast ? (
                <Check className="w-3.5 h-3.5 text-secondary-fixed" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {saving
                  ? isNew
                    ? "Creating..."
                    : "Saving..."
                  : savedToast
                  ? "Saved"
                  : isNew
                  ? "Create Invoice"
                  : "Save Changes"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Split Workspace Container */}
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-6 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT PANE: Form Builder (5 cols) */}
          <section className="lg:col-span-5 flex flex-col gap-5">
            {/* Client Details */}
            <div className="bg-surface-white rounded-lg border border-border-subtle p-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Client Details
                </span>
                {initialInvoice.source === "CLAUDE" && (
                  <span className="font-tabular text-[12px] text-secondary flex items-center gap-1">
                    <Verified className="w-3.5 h-3.5" />
                    Auto-Matched
                  </span>
                )}
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Company / Client Name
                  </label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface text-[14px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Billing Email
                  </label>
                  <input
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="billing@client.com"
                    className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface text-[14px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Terms & Parameters */}
            <div className="bg-surface-white rounded-lg border border-border-subtle p-4 space-y-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline block">
                Terms &amp; Parameters
              </span>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Issue Date
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={formatDisplayDate(initialInvoice.created_at)}
                    className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface-variant font-tabular text-[12px] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface font-tabular text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                  >
                    {(Object.keys(CURRENCY_LABELS) as Currency[]).map((c) => (
                      <option key={c} value={c}>
                        {CURRENCY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Tax Rate (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={taxPercent}
                      onChange={(e) =>
                        setTaxPercent(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full h-9 pl-3 pr-7 bg-surface-container-low rounded text-on-surface font-tabular text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                    />
                    <span className="absolute right-3 top-2 text-outline text-[11px] font-semibold">
                      %
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    TDS Deduction (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={tdsPercent}
                      onChange={(e) =>
                        setTdsPercent(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full h-9 pl-3 pr-7 bg-surface-container-low rounded text-on-surface font-tabular text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                    />
                    <span className="absolute right-3 top-2 text-outline text-[11px] font-semibold">
                      %
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Payment Link (Optional)
                  </label>
                  <input
                    type="url"
                    value={paymentLink}
                    onChange={(e) => setPaymentLink(e.target.value)}
                    placeholder="https://buy.stripe.com/..."
                    className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface font-tabular text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>

            {/* Line Items */}
            <div className="bg-surface-white rounded-lg border border-border-subtle p-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Line Items
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                  {items.length} {items.length === 1 ? "Item" : "Items"}
                </span>
              </div>

              <div className="space-y-2.5">
                {items.map((item) => {
                  const rowTotal =
                    (Number(item.quantity) || 0) *
                    (Number(item.unit_price) || 0);
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded bg-surface-container-low space-y-2 group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            handleUpdateItem(
                              item.id,
                              "description",
                              e.target.value
                            )
                          }
                          placeholder="Description of service"
                          className="w-full bg-transparent text-[14px] text-on-surface placeholder:text-outline focus:outline-none"
                        />
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="opacity-40 group-hover:opacity-100 hover:text-error transition-all p-0.5 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-3">
                          <label className="block text-[10px] font-semibold uppercase text-outline mb-0.5">
                            QTY
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                "quantity",
                                Number(e.target.value)
                              )
                            }
                            className="w-full h-8 px-2 bg-surface-white rounded font-tabular text-[12px] text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                          />
                        </div>
                        <div className="col-span-5">
                          <label className="block text-[10px] font-semibold uppercase text-outline mb-0.5">
                            RATE
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.unit_price}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                "unit_price",
                                Number(e.target.value)
                              )
                            }
                            className="w-full h-8 px-2 bg-surface-white rounded font-tabular text-[12px] text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                          />
                        </div>
                        <div className="col-span-4 text-right pt-3">
                          <span className="font-tabular text-[12px] font-semibold text-on-surface">
                            {formatMoney(rowTotal, currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1.5 text-secondary hover:text-on-secondary-container text-[12px] font-medium transition-colors pt-1 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add item</span>
              </button>
            </div>

            {/* Notes */}
            <div className="bg-surface-white rounded-lg border border-border-subtle p-4 space-y-2">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                Payment Terms &amp; Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-3 bg-surface-container-low rounded text-on-surface text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary transition-all resize-none"
              />
              <span className="block text-[12px] text-outline">
                Will render at the bottom of the client invoice.
              </span>
            </div>
          </section>

          {/* RIGHT PANE: Live A4 Preview (7 cols) */}
          <section className="lg:col-span-7 lg:sticky lg:top-32">
            <div className="w-full bg-[#F3F4F6] rounded-xl p-4 sm:p-8 flex flex-col items-center justify-center min-h-[700px] shadow-inner relative overflow-hidden">
              <div className="absolute top-4 right-4 flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-white/85 backdrop-blur-sm shadow-sm text-on-surface-variant text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
                <span>Live Vector Render • 100% Scaled</span>
              </div>

              <article className="w-full max-w-[620px] bg-surface-white shadow-xl rounded-sm p-8 sm:p-12 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start pb-8 border-b border-surface-container-highest">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-primary rounded-xs" />
                        <span className="text-[18px] font-bold tracking-tight text-primary">
                          BillPulse
                        </span>
                      </div>
                      <p className="text-[12px] text-outline">
                        Automated Fiscal Node • {workspaceName}
                      </p>
                    </div>
                    <div className="text-right space-y-1">
                      <h1 className="text-[11px] font-semibold uppercase text-outline tracking-[0.06em]">
                        Invoice Identifier
                      </h1>
                      <p className="font-tabular text-[15px] font-bold text-primary tracking-tight">
                        {initialInvoice.invoice_number}
                      </p>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          status === "PAID"
                            ? "bg-secondary-container/40 text-secondary"
                            : status === "SENT"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-surface-container-low text-on-surface-variant"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-8 py-6 border-b border-surface-container-highest">
                    <div>
                      <span className="text-[11px] font-semibold uppercase text-outline block mb-1 tracking-[0.06em]">
                        Billed To
                      </span>
                      <p className="text-[14px] font-semibold text-primary">
                        {clientName || "Client Name"}
                      </p>
                      {clientEmail && (
                        <p className="text-[12px] text-on-surface-variant">
                          {clientEmail}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2 text-right">
                      <div>
                        <span className="text-[11px] font-semibold uppercase text-outline block tracking-[0.06em]">
                          Date Issued
                        </span>
                        <span className="font-tabular text-[12px] font-medium text-on-surface">
                          {formatDisplayDate(initialInvoice.created_at)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase text-outline block tracking-[0.06em]">
                          Due Date
                        </span>
                        <span className="font-tabular text-[12px] font-medium text-on-surface">
                          {formatDisplayDate(dueDate)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="py-6">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-surface-container-highest text-[11px] uppercase text-outline tracking-[0.06em]">
                          <th className="py-2 font-semibold">Description</th>
                          <th className="py-2 text-right font-semibold w-14">
                            Qty
                          </th>
                          <th className="py-2 text-right font-semibold w-24">
                            Rate
                          </th>
                          <th className="py-2 text-right font-semibold w-24">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle/50 text-[13px]">
                        {items.map((item) => {
                          const rowAmt =
                            (Number(item.quantity) || 0) *
                            (Number(item.unit_price) || 0);
                          return (
                            <tr key={item.id}>
                              <td className="py-3 pr-2 text-on-surface">
                                {item.description || "Untitled item"}
                              </td>
                              <td className="py-3 text-right font-tabular text-on-surface-variant">
                                {item.quantity}
                              </td>
                              <td className="py-3 text-right font-tabular text-on-surface-variant">
                                {formatMoney(item.unit_price, currency)}
                              </td>
                              <td className="py-3 text-right font-tabular font-medium text-primary">
                                {formatMoney(rowAmt, currency)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="pt-4 border-t border-surface-container-highest">
                  <div className="flex flex-col items-end space-y-2">
                    <div className="w-56 flex justify-between items-center text-[12px] text-on-surface-variant">
                      <span>Subtotal</span>
                      <span className="font-tabular text-on-surface">
                        {formatMoney(totals.subtotal, currency)}
                      </span>
                    </div>
                    <div className="w-56 flex justify-between items-center text-[12px] text-on-surface-variant">
                      <span>Tax ({taxPercent}%)</span>
                      <span className="font-tabular text-on-surface">
                        {formatMoney(totals.tax_amount, currency)}
                      </span>
                    </div>
                    <div className="w-56 pt-2 border-t border-surface-container-highest flex justify-between items-baseline">
                      <span className="text-[16px] font-bold text-primary">
                        Total
                      </span>
                      <span className="font-tabular text-[24px] font-bold text-primary tracking-tight">
                        {formatMoney(totals.grand_total, currency)}
                      </span>
                    </div>
                    {tdsPercent > 0 && (
                      <>
                        <div className="w-56 flex justify-between items-center text-[12px] text-on-surface-variant">
                          <span>TDS ({tdsPercent}%)</span>
                          <span className="font-tabular text-error">
                            -{formatMoney(totals.tds_amount, currency)}
                          </span>
                        </div>
                        <div className="w-56 flex justify-between items-center text-[12px] font-semibold text-secondary">
                          <span>Net Receivable</span>
                          <span className="font-tabular">
                            {formatMoney(totals.net_receivable, currency)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {notes && (
                    <div className="mt-8 pt-4 border-t border-surface-container-low">
                      <span className="text-[11px] font-semibold uppercase text-outline block mb-1 tracking-[0.06em]">
                        Notes &amp; Instructions
                      </span>
                      <p className="text-[12px] text-on-surface-variant leading-relaxed">
                        {notes}
                      </p>
                    </div>
                  )}

                  <div className="mt-10 flex items-center justify-between text-outline">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]">
                      <ShieldCheck className="w-3.5 h-3.5 text-secondary" />
                      <span>End-to-end Encrypted Ledger</span>
                    </div>
                    <span className="font-tabular text-[12px]">1 of 1</span>
                  </div>
                </div>
              </article>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
