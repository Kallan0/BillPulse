"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Plus,
  Search,
  SearchX,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { ClaudeIcon } from "./ClaudeIcon";
import { ConnectClaudeModal } from "./ConnectClaudeModal";
import {
  DashboardKPIs,
  DashboardResponse,
  Invoice,
  InvoiceStatus,
  formatDisplayDate,
  formatMoney,
  getInitials,
} from "@/lib/types";

interface DashboardClientProps {
  initialData: DashboardResponse;
  workspaceName?: string;
  mcpToken?: string;
}

type FilterTab = "ALL" | InvoiceStatus;

const SAMPLE_PROMPT =
  "Draft an invoice for Acme Studio for $4,500 UI/UX sprint and $1,500 frontend handoff, due next Friday.";

export function DashboardClient({
  initialData,
  workspaceName = "Workspace",
  mcpToken,
}: DashboardClientProps) {
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>(initialData.invoices);
  const [kpis, setKpis] = useState<DashboardKPIs>(initialData.kpis);
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [claudeModalOpen, setClaudeModalOpen] = useState(false);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch("/api/invoices", {
        cache: "no-store",
        headers: { "x-silent-poll": "1" },
      });
      if (!res.ok) return;
      const data = (await res.json()) as DashboardResponse;
      setInvoices(data.invoices);
      setKpis(data.kpis);
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(fetchLatest, 4000);
    return () => clearInterval(timer);
  }, [fetchLatest]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (activeTab !== "ALL" && inv.status !== activeTab) return false;
      if (!q) return true;
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.client_name.toLowerCase().includes(q) ||
        (inv.client_email ?? "").toLowerCase().includes(q)
      );
    });
  }, [invoices, activeTab, searchQuery]);

  const handleCreateInvoice = (prefillClient?: string) => {
    const target = prefillClient?.trim()
      ? `/invoices/new?client=${encodeURIComponent(prefillClient.trim())}`
      : "/invoices/new";
    router.push(target);
  };

  const handleCopyPublicLink = async (inv: Invoice) => {
    const url = `${window.location.origin}/i/${inv.slug}?token=${encodeURIComponent(inv.access_token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(inv.slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopySamplePrompt = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Invoice Number",
      "Client",
      "Status",
      "Source",
      "Currency",
      "Grand Total",
      "Due Date",
      "Public Slug",
    ];
    const rows = filteredInvoices.map((inv) => [
      inv.invoice_number,
      `"${inv.client_name.replace(/"/g, '""')}"`,
      inv.status,
      inv.source,
      inv.currency,
      inv.grand_total.toFixed(2),
      inv.due_date ?? "",
      inv.slug,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "billpulse-ledger.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const primaryCurrency = kpis.primary_currency || "USD";

  return (
    <AppShell
      activeNav="invoices"
      workspaceName={workspaceName}
      mcpToken={mcpToken}
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-10 flex flex-col gap-6">
        {/* Top Action & Context Banner */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-outline uppercase tracking-[0.06em]">
                Fiscal Operating Overview
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-secondary-container/40 text-on-secondary-container text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
                Real-time Ledger
              </span>
            </div>
            <h1 className="text-[32px] leading-[40px] text-primary font-semibold tracking-[-0.025em]">
              Financial Health &amp; Invoices
            </h1>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-white border border-border-subtle text-on-surface shadow-sm hover:bg-surface-container-low transition-all text-[12px] font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-outline" />
              <span>Export Ledger</span>
            </button>
            <button
              type="button"
              onClick={() => handleCreateInvoice()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary shadow-sm hover:bg-primary-container transition-all text-[12px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Invoice</span>
            </button>
          </div>
        </div>

        {/* 3-Card KPI Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Pending Receivables */}
          <div className="bg-surface-white p-6 rounded-xl border border-border-subtle shadow-sm flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Pending Receivables
                </span>
                <div className="font-tabular text-[28px] leading-[36px] text-primary tracking-[-0.02em] font-medium mt-1">
                  {formatMoney(kpis.total_pending, primaryCurrency)}
                </div>
              </div>
              <span className="p-2 rounded-lg bg-surface-container-low text-outline">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-4 pt-2 flex items-center justify-between">
              <span className="text-[12px] text-on-surface-variant">
                {kpis.pending_count}{" "}
                {kpis.pending_count === 1 ? "invoice" : "invoices"} awaiting
                payment
              </span>
              <svg
                className="w-24 h-6 text-warm-amber"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 100 24"
              >
                <path
                  d="M2 18 L24 14 L46 16 L68 9 L98 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Card 2: Collected */}
          <div className="bg-surface-white p-6 rounded-xl border border-border-subtle shadow-sm flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Collected (30d)
                </span>
                <div className="font-tabular text-[28px] leading-[36px] text-primary tracking-[-0.02em] font-medium mt-1">
                  {formatMoney(kpis.total_paid, primaryCurrency)}
                </div>
              </div>
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded bg-secondary-container/40 text-on-secondary-container">
                <TrendingUp className="w-3.5 h-3.5 text-secondary" />
                <span className="font-tabular text-[12px] font-semibold">
                  +14.2%
                </span>
              </div>
            </div>
            <div className="mt-4 pt-2 flex items-center justify-between">
              <span className="text-[12px] text-secondary font-medium">
                {kpis.paid_count} settled{" "}
                {kpis.paid_count === 1 ? "invoice" : "invoices"}
              </span>
              <svg
                className="w-24 h-6 text-secondary"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 100 24"
              >
                <path
                  d="M2 20 L22 16 L44 14 L66 8 L98 2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Card 3: Drafts to Review */}
          <div className="bg-surface-white p-6 rounded-xl border border-border-subtle shadow-sm flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Drafts to Review
                </span>
                <div className="font-tabular text-[28px] leading-[36px] text-primary tracking-[-0.02em] font-medium mt-1">
                  {kpis.draft_count}{" "}
                  {kpis.draft_count === 1 ? "draft" : "drafts"} ready
                </div>
              </div>
              {kpis.claude_draft_count > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-surface-bright text-[11px] font-semibold">
                  <Sparkles className="w-3 h-3 text-secondary-fixed" />
                  <span>{kpis.claude_draft_count} via Claude</span>
                </span>
              )}
            </div>
            <div className="mt-4 pt-2 flex items-center justify-between">
              <span className="text-[12px] text-on-surface-variant">
                Estimated value: {formatMoney(kpis.draft_value, primaryCurrency)}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("DRAFT")}
                className="text-[12px] font-medium text-primary hover:underline cursor-pointer"
              >
                Review all →
              </button>
            </div>
          </div>
        </section>

        {/* Empty Workspace State (0 invoices total — Stitch Empty State) */}
        {invoices.length === 0 ? (
          <div className="flex flex-col gap-6">
            {/* Top Context & Live Engine Status Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface-white p-4 rounded-xl border border-border-subtle shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-2.5 w-2.5 relative shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-secondary" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-secondary shrink-0">
                  Ledger Ready
                </span>
                <span className="text-on-surface-variant text-[12px]">•</span>
                <span className="text-[12px] text-on-surface-variant truncate">
                  Workspace{" "}
                  <strong className="font-medium text-on-surface">
                    {workspaceName}
                  </strong>{" "}
                  initialized. Auto-reconciliation listening for activity.
                </span>
              </div>
              <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Fiscal Year 2026
                </span>
                <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-tabular text-[12px]">
                  UTC+0
                </span>
              </div>
            </div>

            {/* Main Empty State Stage */}
            <div className="relative w-full bg-surface-white rounded-xl border border-border-subtle shadow-sm overflow-hidden py-14 px-4 sm:px-10 flex flex-col items-center text-center">
              <div className="absolute inset-0 bg-gradient-to-b from-surface-container-low/40 via-transparent to-transparent pointer-events-none" />

              {/* Precision Vector Illustration */}
              <div className="relative z-10 mb-6">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-surface-container-low flex items-center justify-center relative shadow-sm">
                  <svg
                    className="w-14 h-14 text-on-surface"
                    fill="none"
                    viewBox="0 0 64 64"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <rect
                      fill="#E2E8F8"
                      height="44"
                      opacity="0.6"
                      rx="3"
                      width="34"
                      x="18"
                      y="10"
                    />
                    <rect
                      fill="#FFFFFF"
                      height="44"
                      rx="3"
                      width="34"
                      x="12"
                      y="14"
                    />
                    <path
                      d="M18 22H32"
                      stroke="#151C27"
                      strokeLinecap="round"
                      strokeWidth="2"
                    />
                    <path
                      d="M18 28H40"
                      stroke="#76777D"
                      strokeLinecap="round"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M18 34H36"
                      stroke="#76777D"
                      strokeLinecap="round"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M18 40H26"
                      stroke="#76777D"
                      strokeLinecap="round"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx="36"
                      cy="42"
                      fill="#82F5C1"
                      fillOpacity="0.3"
                      r="7"
                    />
                    <path
                      d="M33 42L35.5 44.5L39.5 39.5"
                      stroke="#006C4A"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  <div className="absolute -top-1.5 -right-1.5 bg-primary text-on-primary rounded-full p-1.5 shadow-md flex items-center justify-center">
                    <Sparkles className="w-3.5 h-3.5 text-secondary-fixed" />
                  </div>
                </div>
              </div>

              <div className="relative z-10 max-w-xl mx-auto flex flex-col items-center">
                <div className="inline-flex items-center px-2.5 py-1 rounded bg-surface-container mb-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                    Zero Outstanding Balance
                  </span>
                </div>
                <h2 className="text-[32px] leading-[40px] font-semibold text-primary tracking-[-0.025em]">
                  No invoices yet
                </h2>
                <p className="text-[15px] text-on-surface-variant mt-2 max-w-md">
                  Create your first client invoice manually, or connect Claude
                  to draft invoices automatically from conversational context.
                </p>
              </div>

              {/* Dual Action Pathways */}
              <div className="relative z-10 mt-6 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleCreateInvoice()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded bg-primary text-on-primary hover:bg-brand-navy transition-all shadow-sm text-[14px] font-medium cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => setClaudeModalOpen(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded bg-[#D97757] border border-[#C6613F] text-white hover:bg-[#C6613F] transition-all shadow-sm text-[14px] font-medium cursor-pointer"
                >
                  <ClaudeIcon className="w-4 h-4 text-white" />
                  <span>Connect Claude (Draft via AI)</span>
                </button>
              </div>

              {/* Interactive Claude Quick-Prompt Pill */}
              <div className="relative z-10 mt-8 max-w-xl w-full">
                <div className="bg-surface-container-low rounded-xl p-4 text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                      Fastest Workflow
                    </div>
                    <div className="font-tabular text-[12px] text-on-surface truncate mt-0.5">
                      “{SAMPLE_PROMPT}”
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySamplePrompt}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-white text-on-surface hover:bg-surface-container transition-colors text-[12px] font-medium shadow-sm cursor-pointer"
                  >
                    {copiedPrompt ? (
                      <Check className="w-3.5 h-3.5 text-secondary" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-outline" />
                    )}
                    <span>{copiedPrompt ? "Copied" : "Copy Prompt"}</span>
                  </button>
                </div>
              </div>

              {/* 3 Onboarding Steps */}
              <div className="relative z-10 mt-8 pt-4 w-full max-w-2xl">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
                  <div className="bg-canvas-bg p-4 rounded-lg border border-border-subtle flex flex-col justify-between">
                    <div>
                      <div className="font-tabular text-[12px] text-secondary font-medium">
                        01
                      </div>
                      <div className="text-[14px] text-on-surface font-semibold mt-1">
                        Issue Document
                      </div>
                      <p className="text-[12px] text-on-surface-variant mt-1">
                        Create with itemized lines, net-terms, and
                        multi-currency payout rail.
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline mt-3 block">
                      10-sec setup
                    </span>
                  </div>
                  <div className="bg-canvas-bg p-4 rounded-lg border border-border-subtle flex flex-col justify-between">
                    <div>
                      <div className="font-tabular text-[12px] text-secondary font-medium">
                        02
                      </div>
                      <div className="text-[14px] text-on-surface font-semibold mt-1">
                        Client Pays Direct
                      </div>
                      <p className="text-[12px] text-on-surface-variant mt-1">
                        One-click ACH, Wire, or Card via secure branded portal
                        without logins.
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline mt-3 block">
                      Instant Rails
                    </span>
                  </div>
                  <div className="bg-canvas-bg p-4 rounded-lg border border-border-subtle flex flex-col justify-between">
                    <div>
                      <div className="font-tabular text-[12px] text-secondary font-medium">
                        03
                      </div>
                      <div className="text-[14px] text-on-surface font-semibold mt-1">
                        Auto Reconciliation
                      </div>
                      <p className="text-[12px] text-on-surface-variant mt-1">
                        Settlement occurs immediately, balancing your fiscal
                        ledger with zero drift.
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-secondary mt-3 block">
                      Auto-pilot
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Ghost Table Container */}
            <div className="w-full bg-surface-white rounded-xl border border-border-subtle shadow-sm overflow-hidden flex flex-col">
              <div className="p-4 flex items-center justify-between border-b border-border-subtle">
                <div className="flex items-center gap-3">
                  <span className="text-[16px] text-primary font-semibold">
                    Ledger Stream
                  </span>
                  <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] font-semibold text-on-surface-variant uppercase">
                    0 Records
                  </span>
                </div>
              </div>
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-canvas-bg">
                    <tr>
                      <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Invoice ID
                      </th>
                      <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Counterparty
                      </th>
                      <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Status
                      </th>
                      <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Issued Date
                      </th>
                      <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-10 text-center" colSpan={5}>
                        <div className="flex flex-col items-center justify-center text-outline">
                          <FileText className="w-8 h-8 text-outline-variant mb-2" />
                          <span className="text-[14px] text-on-surface-variant">
                            No transaction history detected in {workspaceName}{" "}
                            ledger
                          </span>
                          <span className="text-[12px] text-outline mt-1">
                            Invoices issued or drafted via Claude will populate
                            in real-time
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* Operational Table Container */
          <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm overflow-hidden flex flex-col">
            {/* Filter Tabs & Search Bar */}
            <div className="p-4 sm:p-6 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 border-b border-border-subtle">
              <div className="flex items-center p-1 bg-surface-container-low rounded-lg self-start overflow-x-auto max-w-full">
                {(
                  [
                    { key: "ALL", label: "All", count: kpis.all_count },
                    { key: "DRAFT", label: "Drafts", count: kpis.draft_count },
                    { key: "SENT", label: "Sent", count: kpis.sent_count },
                    { key: "PAID", label: "Paid", count: kpis.paid_count },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`px-3.5 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-all cursor-pointer ${active
                        ? "bg-surface-white text-primary shadow-sm"
                        : "text-on-surface-variant hover:text-primary"
                        }`}
                    >
                      {tab.label}{" "}
                      <span className="ml-1 text-outline font-tabular text-[12px]">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-72">
                  <Search className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search invoice # or client..."
                    className="w-full h-9 pl-9 pr-8 rounded bg-surface-container-low focus:bg-surface-white text-[12px] text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-primary cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Table or No Search Results */}
            {filteredInvoices.length === 0 ? (
              <div className="py-16 px-6 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-surface-container-low flex items-center justify-center">
                  <SearchX className="w-5 h-5 text-outline" />
                </div>
                <div className="flex flex-col gap-1 max-w-md">
                  <h3 className="text-[16px] font-semibold text-primary">
                    No invoices match your search
                  </h3>
                  <p className="text-[13px] text-on-surface-variant">
                    No ledger entries found
                    {searchQuery ? ` matching “${searchQuery}”` : ""} in the{" "}
                    {activeTab === "ALL" ? "workspace" : activeTab.toLowerCase()}{" "}
                    view.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setActiveTab("ALL");
                    }}
                    className="px-3.5 py-2 rounded bg-surface-white border border-border-subtle text-[12px] font-medium text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                  >
                    Clear Filters &amp; Query
                  </button>
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => handleCreateInvoice(searchQuery.trim())}
                      className="px-3.5 py-2 rounded bg-primary text-on-primary text-[12px] font-medium hover:bg-primary-container transition-colors cursor-pointer"
                    >
                      + Create {searchQuery.trim()} Invoice
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low/60 border-b border-border-subtle">
                      <th className="py-3 px-4 sm:px-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Invoice #
                      </th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Client
                      </th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline hidden md:table-cell">
                        Issue Date
                      </th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Due Date
                      </th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                        Amount
                      </th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                        Status
                      </th>
                      <th className="py-3 px-4 sm:px-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredInvoices.map((inv) => {
                      const isCopied = copiedSlug === inv.slug;
                      return (
                        <tr
                          key={inv.id}
                          className="hover:bg-surface-container-low/40 transition-colors group"
                        >
                          <td className="py-3.5 px-4 sm:px-6 font-tabular text-[14px] font-medium text-primary">
                            <Link
                              href={`/invoices/${inv.id}`}
                              className="hover:underline"
                            >
                              {inv.invoice_number}
                            </Link>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center text-[11px] font-semibold text-on-surface shrink-0">
                                {getInitials(inv.client_name)}
                              </div>
                              <span className="text-[14px] font-medium text-on-surface">
                                {inv.client_name}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-tabular text-[12px] text-on-surface-variant hidden md:table-cell">
                            {formatDisplayDate(inv.created_at)}
                          </td>
                          <td className="py-3.5 px-4 font-tabular text-[12px] text-on-surface-variant">
                            {formatDisplayDate(inv.due_date)}
                          </td>
                          <td className="py-3.5 px-4 font-tabular text-[14px] font-medium text-primary text-right">
                            {formatMoney(inv.grand_total, inv.currency)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {inv.status === "DRAFT" && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-on-surface-variant bg-surface-container text-[11px] font-semibold">
                                  Draft
                                </span>
                              )}
                              {inv.status === "SENT" && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-50 border border-amber-200/70 text-[11px] font-semibold text-amber-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-warm-amber" />
                                  Sent
                                </span>
                              )}
                              {inv.status === "PAID" && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-secondary-container/40 text-on-secondary-container text-[11px] font-semibold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                                  Paid
                                </span>
                              )}
                              {inv.source === "CLAUDE" && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-container-low text-primary text-[11px] font-medium">
                                  <Sparkles className="w-3 h-3 text-secondary" />
                                  Via Claude
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 sm:px-6 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Link
                                href={`/invoices/${inv.id}`}
                                className="text-[12px] font-medium text-primary hover:underline"
                              >
                                {inv.status === "DRAFT" ? "Edit" : "Open"}
                              </Link>
                              <span className="text-outline-variant text-[11px]">
                                •
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyPublicLink(inv)}
                                className="text-[12px] font-medium text-on-surface-variant hover:text-primary cursor-pointer"
                              >
                                {isCopied ? "Copied!" : "Copy Link"}
                              </button>
                              <span className="text-outline-variant text-[11px]">
                                •
                              </span>
                              <Link
                                href={`/i/${inv.slug}?token=${encodeURIComponent(inv.access_token)}`}
                                target="_blank"
                                className="text-[12px] font-medium text-on-surface-variant hover:text-primary"
                              >
                                View
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="px-4 sm:px-6 py-3 border-t border-border-subtle flex items-center justify-between text-[12px] text-outline">
              <span>
                Showing {filteredInvoices.length} of {invoices.length} invoices
              </span>
              <span className="font-tabular">Live Sync: 4s</span>
            </div>
          </div>
        )}

        {/* Bottom Live Sync Strip */}
        <div className="bg-surface-white rounded-xl border border-border-subtle px-4 sm:px-6 py-3 flex items-center justify-between text-[12px]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-secondary" />
            <span className="font-medium text-on-surface">
              Live sync active
            </span>
            <span className="text-outline">•</span>
            <span className="text-on-surface-variant">
              Invoices automatically appear when created via Claude MCP
            </span>
          </div>
          <span className="hidden sm:inline font-tabular text-outline text-[11px]">
            /api/mcp
          </span>
        </div>
      </div>

      <ConnectClaudeModal
        open={claudeModalOpen}
        onClose={() => setClaudeModalOpen(false)}
        mcpToken={mcpToken}
      />
    </AppShell>
  );
}
