"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, Plus, Sparkles, TrendingUp } from "lucide-react";
import { AppShell } from "./AppShell";
import {
  Currency,
  DashboardResponse,
  Expense,
  ExpensesResponse,
  Invoice,
  formatMoney,
  getDaysOverdue,
  toINR,
} from "@/lib/types";

interface AnalyticsClientProps {
  initialInvoices: Invoice[];
  initialExpenses?: Expense[];
  workspaceName?: string;
  mcpToken?: string;
  mcpConnected?: boolean;
}

export function AnalyticsClient({
  initialInvoices,
  initialExpenses = [],
  workspaceName,
  mcpToken,
  mcpConnected = false,
}: AnalyticsClientProps) {
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices);
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);

  const fetchLatest = useCallback(async () => {
    try {
      const [invRes, expRes] = await Promise.all([
        fetch("/api/invoices", {
          cache: "no-store",
          headers: { "x-silent-poll": "1" },
        }),
        fetch("/api/expenses", {
          cache: "no-store",
          headers: { "x-silent-poll": "1" },
        }),
      ]);
      if (invRes.ok) {
        const invData = (await invRes.json()) as DashboardResponse;
        setInvoices(invData.invoices);
      }
      if (expRes.ok) {
        const expData = (await expRes.json()) as ExpensesResponse;
        setExpenses(expData.expenses);
      }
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

  const stats = useMemo(() => {
    const byCurrency = new Map<
      Currency,
      {
        currency: Currency;
        billed: number;
        collected: number;
        pending: number;
        drafts: number;
        count: number;
      }
    >();

    let paidCount = 0;
    let sentCount = 0;
    let draftCount = 0;
    let claudeCount = 0;
    let manualCount = 0;
    let totalBilledPrimary = 0;
    let totalCollectedPrimary = 0;
    let overdueCount = 0;

    for (const inv of invoices) {
      const inrTotal = toINR(inv.grand_total, inv.currency);
      totalBilledPrimary += inrTotal;
      if (inv.status === "PAID") {
        paidCount += 1;
        totalCollectedPrimary += inrTotal;
      } else if (inv.status === "SENT") {
        sentCount += 1;
        if (getDaysOverdue(inv.due_date, inv.status) > 0) overdueCount += 1;
      } else draftCount += 1;

      if (inv.source === "CLAUDE") claudeCount += 1;
      else manualCount += 1;

      const cur = byCurrency.get(inv.currency) ?? {
        currency: inv.currency,
        billed: 0,
        collected: 0,
        pending: 0,
        drafts: 0,
        count: 0,
      };
      cur.billed += inv.grand_total;
      cur.count += 1;
      if (inv.status === "PAID") cur.collected += inv.grand_total;
      else if (inv.status === "SENT") cur.pending += inv.grand_total;
      else cur.drafts += inv.grand_total;
      byCurrency.set(inv.currency, cur);
    }

    const totalSpend = expenses.reduce(
      (s, e) => s + toINR(Number(e.amount || 0), e.currency),
      0
    );
    const totalGstCredit = expenses.reduce(
      (s, e) => s + toINR(Number(e.gst_amount || 0), e.currency),
      0
    );
    const netCashflow = totalCollectedPrimary - totalSpend;
    const totalCount = invoices.length;
    const collectionRate =
      paidCount + sentCount > 0
        ? Math.round((paidCount / (paidCount + sentCount)) * 100)
        : 0;
    const avgInvoice = totalCount > 0 ? totalBilledPrimary / totalCount : 0;
    const primaryCurrency: Currency = "INR";

    return {
      totalCount,
      paidCount,
      sentCount,
      draftCount,
      overdueCount,
      claudeCount,
      manualCount,
      collectionRate,
      avgInvoice,
      totalBilledPrimary,
      totalSpend,
      totalGstCredit,
      netCashflow,
      primaryCurrency,
      currencies: Array.from(byCurrency.values()),
    };
  }, [invoices, expenses]);

  return (
    <AppShell
      activeNav="analytics"
      workspaceName={workspaceName}
      mcpToken={mcpToken}
      mcpConnected={mcpConnected}
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-10 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-outline uppercase tracking-[0.06em]">
              Receivables Intelligence
            </span>
            <h1 className="text-[32px] leading-[40px] text-primary font-semibold tracking-[-0.025em]">
              Analytics
            </h1>
          </div>

          <Link
            href="/invoices/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary shadow-sm hover:bg-primary-container transition-all text-[12px] font-medium self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Invoice</span>
          </Link>
        </div>

        {stats.totalCount === 0 ? (
          <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm py-16 px-6 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-surface-container-low flex items-center justify-center">
              <BarChart3 className="w-6 h-6 text-secondary" />
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h2 className="text-[20px] font-semibold text-primary">
                No analytics data yet
              </h2>
              <p className="text-[14px] text-on-surface-variant">
                Currency breakdowns, settlement rates, and Claude MCP volume
                appear automatically once your first invoice is created.
              </p>
            </div>
            <Link
              href="/invoices/new"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-brand-navy transition-colors text-[13px] font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Invoice</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Top 4-Card KPI Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-surface-white p-5 rounded-xl border border-border-subtle shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Total Volume
                </span>
                <div className="font-tabular text-[26px] font-medium text-primary mt-2">
                  {formatMoney(stats.totalBilledPrimary, stats.primaryCurrency)}
                </div>
                <span className="text-[12px] text-on-surface-variant mt-1 block">
                  Across {stats.totalCount} invoice(s)
                </span>
              </div>

              <div className="bg-surface-white p-5 rounded-xl border border-border-subtle shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Collection Rate
                </span>
                <div className="font-tabular text-[26px] font-medium text-secondary mt-2 flex items-center gap-2">
                  <span>{stats.collectionRate}%</span>
                  <TrendingUp className="w-4 h-4 text-secondary" />
                </div>
                <span className="text-[12px] text-on-surface-variant mt-1 block">
                  {stats.paidCount} paid of {stats.paidCount + stats.sentCount}{" "}
                  issued
                </span>
              </div>

              <div className="bg-surface-white p-5 rounded-xl border border-border-subtle shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Net Cash Flow
                </span>
                <div
                  className={`font-tabular text-[26px] font-medium mt-2 ${
                    stats.netCashflow >= 0 ? "text-secondary" : "text-error"
                  }`}
                >
                  {formatMoney(stats.netCashflow, stats.primaryCurrency)}
                </div>
                <span className="text-[12px] text-on-surface-variant mt-1 block">
                  Expenses: {formatMoney(stats.totalSpend, stats.primaryCurrency)} • Overdue: {stats.overdueCount}
                </span>
              </div>

              <div className="bg-surface-white p-5 rounded-xl border border-border-subtle shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                  Claude MCP Drafts
                </span>
                <div className="font-tabular text-[26px] font-medium text-primary mt-2 flex items-center gap-2">
                  <span>{stats.claudeCount}</span>
                  <Sparkles className="w-4 h-4 text-secondary" />
                </div>
                <span className="text-[12px] text-on-surface-variant mt-1 block">
                  {stats.manualCount} created manually
                </span>
              </div>
            </section>

            {/* Status & Source Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm p-6 space-y-4">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline block">
                  Ledger Status Distribution
                </span>
                <div className="space-y-3">
                  {(
                    [
                      {
                        label: "Paid",
                        count: stats.paidCount,
                        barClass: "bg-secondary",
                      },
                      {
                        label: "Sent (Awaiting Payment)",
                        count: stats.sentCount,
                        barClass: "bg-warm-amber",
                      },
                      {
                        label: "Drafts",
                        count: stats.draftCount,
                        barClass: "bg-outline",
                      },
                    ] as const
                  ).map((row) => {
                    const pct =
                      stats.totalCount > 0
                        ? Math.round((row.count / stats.totalCount) * 100)
                        : 0;
                    return (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex justify-between text-[13px]">
                          <span className="font-medium text-on-surface">
                            {row.label}
                          </span>
                          <span className="font-tabular text-on-surface-variant">
                            {row.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-surface-container-low overflow-hidden">
                          <div
                            className={`h-full rounded-full ${row.barClass}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Currency Breakdown */}
              <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm overflow-hidden flex flex-col">
                <div className="p-6 pb-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline block">
                    Receivables by Currency
                  </span>
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-container-low/60 border-y border-border-subtle">
                        <th className="py-2.5 px-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                          Currency
                        </th>
                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                          Collected
                        </th>
                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                          Pending
                        </th>
                        <th className="py-2.5 px-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {stats.currencies.map((c) => (
                        <tr key={c.currency}>
                          <td className="py-3 px-6 font-tabular text-[13px] font-semibold text-primary">
                            {c.currency}
                          </td>
                          <td className="py-3 px-4 font-tabular text-[13px] text-secondary text-right">
                            {formatMoney(c.collected, c.currency)}
                          </td>
                          <td className="py-3 px-4 font-tabular text-[13px] text-amber-700 text-right">
                            {formatMoney(c.pending, c.currency)}
                          </td>
                          <td className="py-3 px-6 font-tabular text-[13px] font-semibold text-primary text-right">
                            {formatMoney(c.billed, c.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
