"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Plus } from "lucide-react";
import { ClaudeIcon } from "./ClaudeIcon";
import { ConnectClaudeModal } from "./ConnectClaudeModal";

interface AppShellProps {
  children: React.ReactNode;
  activeNav?: "invoices" | "expenses" | "clients" | "analytics" | "settings";
  workspaceName?: string;
  mcpToken?: string;
  mcpConnected?: boolean;
}

export function AppShell({
  children,
  activeNav = "invoices",
  workspaceName = "Workspace",
  mcpToken,
  mcpConnected: initialMcpConnected,
}: AppShellProps) {
  const router = useRouter();
  const [claudeModalOpen, setClaudeModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mcpConnected, setMcpConnected] = useState(
    Boolean(initialMcpConnected)
  );

  useEffect(() => {
    if (mcpConnected) return;
    const checkConnection = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/auth/me", {
          cache: "no-store",
          headers: { "x-silent-poll": "1" },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.user?.mcp_connected) {
          setMcpConnected(true);
        }
      } catch {
        // Ignore transient errors
      }
    };
    const timer = setInterval(checkConnection, 10000);
    return () => clearInterval(timer);
  }, [mcpConnected]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 w-full z-40 bg-surface-white/90 backdrop-blur-md border-b border-border-subtle">
        <div className="h-16 w-full px-4 sm:px-8 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded bg-primary flex items-center justify-center text-on-primary">
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path
                    d="M4 12h4l3-7 4 14 3-7h2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span className="text-[18px] text-primary font-bold tracking-tight">
                BillPulse
              </span>
            </Link>

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-container-low border border-border-subtle">
              <span className="w-2 h-2 rounded-full bg-secondary" />
              <span className="text-[12px] font-medium text-on-surface">
                {workspaceName}
              </span>
            </div>

            <div className="h-4 w-px bg-border-subtle hidden md:block" />

            <nav className="hidden md:flex items-center gap-6 h-16">
              <Link
                href="/"
                className={`h-full flex items-center text-[14px] transition-colors ${activeNav === "invoices"
                  ? "text-primary font-semibold border-b-2 border-primary"
                  : "text-on-surface-variant hover:text-on-surface"
                  }`}
              >
                Invoices
              </Link>
              <Link
                href="/expenses"
                className={`h-full flex items-center text-[14px] transition-colors ${activeNav === "expenses"
                  ? "text-primary font-semibold border-b-2 border-primary"
                  : "text-on-surface-variant hover:text-on-surface"
                  }`}
              >
                Expenses
              </Link>
              <Link
                href="/clients"
                className={`h-full flex items-center text-[14px] transition-colors ${activeNav === "clients"
                  ? "text-primary font-semibold border-b-2 border-primary"
                  : "text-on-surface-variant hover:text-on-surface"
                  }`}
              >
                Clients
              </Link>
              <Link
                href="/analytics"
                className={`h-full flex items-center text-[14px] transition-colors ${activeNav === "analytics"
                  ? "text-primary font-semibold border-b-2 border-primary"
                  : "text-on-surface-variant hover:text-on-surface"
                  }`}
              >
                Analytics
              </Link>
              <button
                type="button"
                onClick={() => setClaudeModalOpen(true)}
                className="h-full flex items-center text-[14px] text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
                Settings
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {!mcpConnected && (
              <button
                type="button"
                onClick={() => setClaudeModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#D97757] hover:bg-[#C6613F] border border-[#C6613F] text-white transition-colors text-[12px] font-medium shadow-[0_1px_3px_rgba(217,119,87,0.25)] cursor-pointer"
              >
                <ClaudeIcon className="w-3.5 h-3.5 text-white" />
                <span>Connect Claude</span>
              </button>
            )}

            <Link
              href="/invoices/new"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-container transition-colors text-[12px] font-medium shadow-[0_1px_3px_rgba(17,24,39,0.04)]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Invoice</span>
            </Link>

            <div className="h-6 w-px bg-border-subtle hidden sm:block" />

            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              title="Sign out"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-surface-white border border-border-subtle text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors text-[12px] font-medium cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
            <div className="w-8 h-8 rounded-full bg-brand-navy text-surface-white flex items-center justify-center text-[11px] font-semibold ring-1 ring-border-subtle">
              {workspaceName.slice(0, 2).toUpperCase()}
            </div>
          </div>
        </div>
        {/* Mobile Navigation Strip */}
        <nav className="md:hidden flex items-center gap-4 px-4 h-10 border-t border-border-subtle bg-surface-white overflow-x-auto">
          {(
            [
              { href: "/", label: "Invoices", key: "invoices" },
              { href: "/expenses", label: "Expenses", key: "expenses" },
              { href: "/clients", label: "Clients", key: "clients" },
              { href: "/analytics", label: "Analytics", key: "analytics" },
            ] as const
          ).map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={`text-[12px] whitespace-nowrap h-full flex items-center ${
                activeNav === item.key
                  ? "text-primary font-semibold border-b-2 border-primary"
                  : "text-on-surface-variant"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="w-full pt-26 md:pt-16 bg-canvas-bg min-h-screen flex-1 flex flex-col">
        {children}
      </main>

      <footer className="w-full border-t border-border-subtle bg-surface-white py-4">
        <div className="w-full px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-outline">
              BillPulse Engine
            </span>
            <span className="text-border-subtle">•</span>
            <span className="text-[12px] text-on-surface-variant">
              Reconciliation Active • Zero Delay Settlement
            </span>
          </div>
          <div className="text-[12px] text-on-surface-variant">
            © 2026 BillPulse Inc. High-velocity fiscal ledger.
          </div>
        </div>
      </footer>

      <ConnectClaudeModal
        open={claudeModalOpen}
        onClose={() => setClaudeModalOpen(false)}
        mcpToken={mcpToken}
      />

      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-navy/35 backdrop-blur-[3px]"
          onClick={() => !loggingOut && setLogoutConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-surface-white rounded-xl border border-border-subtle shadow-xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-1">
              <h2 className="text-[16px] font-semibold text-primary">
                Sign out of BillPulse?
              </h2>
              <p className="text-[13px] text-on-surface-variant">
                You will need to sign in again to access {workspaceName}.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                className="px-3.5 py-2 rounded bg-surface-white border border-border-subtle text-[12px] font-medium text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className="px-4 py-2 rounded bg-primary hover:bg-brand-navy text-on-primary text-[12px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loggingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
