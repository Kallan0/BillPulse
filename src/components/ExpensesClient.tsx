"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Receipt,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "./AppShell";
import {
  CURRENCY_LABELS,
  Currency,
  Expense,
  ExpenseCategory,
  ExpenseKPIs,
  ExpensesResponse,
  formatDisplayDate,
  formatMoney,
} from "@/lib/types";

interface ExpensesClientProps {
  initialData: ExpensesResponse;
  workspaceName?: string;
  mcpToken?: string;
  mcpConnected?: boolean;
}

const CATEGORIES: ExpenseCategory[] = [
  "Software",
  "Travel",
  "Contractors",
  "Office",
  "Marketing",
  "Operations",
];

export function ExpensesClient({
  initialData,
  workspaceName,
  mcpToken,
  mcpConnected = false,
}: ExpensesClientProps) {
  const [expenses, setExpenses] = useState<Expense[]>(initialData.expenses);
  const [kpis, setKpis] = useState<ExpenseKPIs>(initialData.kpis);
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [vendor, setVendor] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [gstAmount, setGstAmount] = useState("0");
  const [currency, setCurrency] = useState<Currency>("INR");
  const [category, setCategory] = useState<ExpenseCategory>("Operations");
  const [expenseDate, setExpenseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch("/api/expenses", {
        cache: "no-store",
        headers: { "x-silent-poll": "1" },
      });
      if (!res.ok) return;
      const data = (await res.json()) as ExpensesResponse;
      setExpenses(data.expenses);
      setKpis(data.kpis);
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") fetchLatest();
    }, 10000);
    return () => clearInterval(timer);
  }, [fetchLatest]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return expenses;
    return expenses.filter(
      (e) =>
        e.vendor.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.description ?? "").toLowerCase().includes(q)
    );
  }, [expenses, searchQuery]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendor,
          description: description || null,
          amount: Number(amount),
          gst_amount: Number(gstAmount) || 0,
          currency,
          category,
          expense_date: expenseDate,
          source: "MANUAL",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to log expense");
        return;
      }
      setVendor("");
      setDescription("");
      setAmount("");
      setGstAmount("0");
      setModalOpen(false);
      await fetchLatest();
    } catch {
      setError("Network error while logging expense");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    if (res.ok) {
      await fetchLatest();
    }
  };

  const primaryCurrency = kpis.primary_currency || "INR";

  return (
    <AppShell
      activeNav="expenses"
      workspaceName={workspaceName}
      mcpToken={mcpToken}
      mcpConnected={mcpConnected}
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-10 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-outline uppercase tracking-[0.06em]">
              Personal CA • Spend &amp; Tax Credit
            </span>
            <h1 className="text-[32px] leading-[40px] text-primary font-semibold tracking-[-0.025em]">
              Expenses
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary shadow-sm hover:bg-primary-container transition-all text-[12px] font-medium self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Expense</span>
          </button>
        </div>

        {/* KPI Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-surface-white p-6 rounded-xl border border-border-subtle shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
              Total Spend
            </span>
            <div className="font-tabular text-[28px] leading-[36px] text-primary font-medium mt-2">
              {formatMoney(kpis.total_spend, primaryCurrency)}
            </div>
            <span className="text-[12px] text-on-surface-variant mt-1 block">
              Across {kpis.expense_count} recorded expense(s)
            </span>
          </div>

          <div className="bg-surface-white p-6 rounded-xl border border-border-subtle shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
              GST Input Credit
            </span>
            <div className="font-tabular text-[28px] leading-[36px] text-secondary font-medium mt-2">
              {formatMoney(kpis.total_gst_credit, primaryCurrency)}
            </div>
            <span className="text-[12px] text-on-surface-variant mt-1 block">
              Claimable input tax recorded
            </span>
          </div>

          <div className="bg-surface-white p-6 rounded-xl border border-border-subtle shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
              AI-Extracted Receipts
            </span>
            <div className="font-tabular text-[28px] leading-[36px] text-primary font-medium mt-2 flex items-center gap-2">
              <span>{kpis.claude_count}</span>
              <Sparkles className="w-4 h-4 text-secondary" />
            </div>
            <span className="text-[12px] text-on-surface-variant mt-1 block">
              Logged via Claude MCP
            </span>
          </div>
        </section>

        {expenses.length === 0 ? (
          <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm py-16 px-6 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-surface-container-low flex items-center justify-center">
              <Receipt className="w-6 h-6 text-secondary" />
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h2 className="text-[20px] font-semibold text-primary">
                No expenses logged yet
              </h2>
              <p className="text-[14px] text-on-surface-variant">
                Log expenses manually or paste a receipt/UPI alert into Claude
                to track spend and GST input credit automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-brand-navy transition-colors text-[13px] font-medium cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log First Expense</span>
            </button>
          </div>
        ) : (
          <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm overflow-hidden flex flex-col">
            <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-semibold text-primary">
                  Expense Ledger
                </span>
                <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] font-tabular font-semibold text-on-surface-variant">
                  {expenses.length}
                </span>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search vendor or category..."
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

            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low/60 border-b border-border-subtle">
                    <th className="py-3 px-4 sm:px-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                      Vendor
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                      Category
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                      Date
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                      GST Credit
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                      Amount
                    </th>
                    <th className="py-3 px-4 sm:px-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredExpenses.map((exp) => (
                    <tr
                      key={exp.id}
                      className="hover:bg-surface-container-low/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-medium text-on-surface">
                            {exp.vendor}
                          </span>
                          {exp.source === "CLAUDE" && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-container-low text-primary text-[11px] font-medium">
                              <Sparkles className="w-3 h-3 text-secondary" />
                              Via Claude
                            </span>
                          )}
                        </div>
                        {exp.description && (
                          <div className="text-[12px] text-outline truncate max-w-xs">
                            {exp.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-surface-container text-[11px] font-semibold text-on-surface-variant">
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[12px] text-on-surface-variant">
                        {formatDisplayDate(exp.expense_date)}
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[13px] text-secondary text-right">
                        {formatMoney(exp.gst_amount, exp.currency)}
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[14px] font-semibold text-primary text-right">
                        {formatMoney(exp.amount, exp.currency)}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(exp.id)}
                          title="Delete expense"
                          className="inline-flex items-center justify-center w-8 h-8 rounded text-outline hover:text-error hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-navy/35 backdrop-blur-[3px]"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-surface-white rounded-xl border border-border-subtle shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-primary">
                Log Expense
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-surface-container-low hover:bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="px-3 py-2 rounded bg-red-50 border border-red-200 text-[12px] text-error font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleAddExpense} className="flex flex-col gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                  Vendor
                </label>
                <input
                  type="text"
                  required
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="AWS, Figma, Indigo..."
                  className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface text-[14px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    Amount
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="1500"
                    className="w-full h-9 px-3 bg-surface-container-low rounded font-tabular text-on-surface text-[13px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                    GST Credit
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={gstAmount}
                    onChange={(e) => setGstAmount(e.target.value)}
                    className="w-full h-9 px-3 bg-surface-container-low rounded font-tabular text-on-surface text-[13px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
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
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as ExpenseCategory)
                    }
                    className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full h-9 px-3 bg-surface-container-low rounded font-tabular text-on-surface text-[12px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Monthly cloud hosting"
                  className="w-full h-9 px-3 bg-surface-container-low rounded text-on-surface text-[13px] focus:outline-none focus:bg-surface-white focus:ring-1 focus:ring-primary"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 w-full h-10 rounded bg-primary hover:bg-brand-navy text-on-primary text-[13px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Logging..." : "Save Expense"}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
