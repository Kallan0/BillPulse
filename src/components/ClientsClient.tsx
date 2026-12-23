"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Users, X } from "lucide-react";
import { AppShell } from "./AppShell";
import {
  Currency,
  DashboardResponse,
  Invoice,
  formatDisplayDate,
  formatMoney,
  getInitials,
} from "@/lib/types";

interface ClientsClientProps {
  initialInvoices: Invoice[];
  workspaceName?: string;
  mcpToken?: string;
  mcpConnected?: boolean;
}

interface ClientAggregate {
  name: string;
  email: string | null;
  currency: Currency;
  invoiceCount: number;
  paidTotal: number;
  pendingTotal: number;
  draftTotal: number;
  totalBilled: number;
  lastInvoiceDate: string;
}

export function ClientsClient({
  initialInvoices,
  workspaceName,
  mcpToken,
  mcpConnected = false,
}: ClientsClientProps) {
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch("/api/invoices", {
        cache: "no-store",
        headers: { "x-silent-poll": "1" },
      });
      if (!res.ok) return;
      const data = (await res.json()) as DashboardResponse;
      setInvoices(data.invoices);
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

  const clients = useMemo(() => {
    const map = new Map<string, ClientAggregate>();
    for (const inv of invoices) {
      const key = inv.client_name.trim().toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          name: inv.client_name,
          email: inv.client_email,
          currency: inv.currency,
          invoiceCount: 1,
          paidTotal: inv.status === "PAID" ? inv.grand_total : 0,
          pendingTotal: inv.status === "SENT" ? inv.grand_total : 0,
          draftTotal: inv.status === "DRAFT" ? inv.grand_total : 0,
          totalBilled: inv.grand_total,
          lastInvoiceDate: inv.created_at,
        });
      } else {
        existing.invoiceCount += 1;
        existing.totalBilled += inv.grand_total;
        if (inv.status === "PAID") existing.paidTotal += inv.grand_total;
        if (inv.status === "SENT") existing.pendingTotal += inv.grand_total;
        if (inv.status === "DRAFT") existing.draftTotal += inv.grand_total;
        if (!existing.email && inv.client_email) {
          existing.email = inv.client_email;
        }
        if (
          new Date(inv.created_at).getTime() >
          new Date(existing.lastInvoiceDate).getTime()
        ) {
          existing.lastInvoiceDate = inv.created_at;
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.totalBilled - a.totalBilled
    );
  }, [invoices]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q)
    );
  }, [clients, searchQuery]);

  return (
    <AppShell
      activeNav="clients"
      workspaceName={workspaceName}
      mcpToken={mcpToken}
      mcpConnected={mcpConnected}
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-10 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-outline uppercase tracking-[0.06em]">
              Counterparty Directory
            </span>
            <h1 className="text-[32px] leading-[40px] text-primary font-semibold tracking-[-0.025em]">
              Clients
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

        {clients.length === 0 ? (
          <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm py-16 px-6 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-surface-container-low flex items-center justify-center">
              <Users className="w-6 h-6 text-secondary" />
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h2 className="text-[20px] font-semibold text-primary">
                No clients yet
              </h2>
              <p className="text-[14px] text-on-surface-variant">
                Clients are automatically indexed here as soon as you create an
                invoice manually or draft one via Claude MCP.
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
          <div className="bg-surface-white rounded-xl border border-border-subtle shadow-sm overflow-hidden flex flex-col">
            <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-semibold text-primary">
                  Active Clients
                </span>
                <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] font-tabular font-semibold text-on-surface-variant">
                  {clients.length}
                </span>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search clients..."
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
                      Client
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
                      Invoices
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline hidden md:table-cell">
                      Last Activity
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                      Pending
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                      Collected
                    </th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                      Total Billed
                    </th>
                    <th className="py-3 px-4 sm:px-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-outline text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredClients.map((client) => (
                    <tr
                      key={client.name}
                      className="hover:bg-surface-container-low/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-[11px] font-semibold text-on-surface shrink-0">
                            {getInitials(client.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[14px] font-medium text-on-surface truncate">
                              {client.name}
                            </div>
                            {client.email && (
                              <div className="text-[12px] text-outline truncate">
                                {client.email}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[13px] text-on-surface">
                        {client.invoiceCount}
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[12px] text-on-surface-variant hidden md:table-cell">
                        {formatDisplayDate(client.lastInvoiceDate)}
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[13px] text-amber-700 text-right">
                        {formatMoney(client.pendingTotal, client.currency)}
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[13px] text-secondary text-right">
                        {formatMoney(client.paidTotal, client.currency)}
                      </td>
                      <td className="py-3.5 px-4 font-tabular text-[14px] font-semibold text-primary text-right">
                        {formatMoney(client.totalBilled, client.currency)}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-right">
                        <Link
                          href={`/invoices/new?client=${encodeURIComponent(
                            client.name
                          )}`}
                          className="text-[12px] font-medium text-primary hover:underline"
                        >
                          + Bill Client
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
