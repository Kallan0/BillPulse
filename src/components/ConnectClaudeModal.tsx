"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Copy, Verified, X } from "lucide-react";
import { ClaudeIcon } from "./ClaudeIcon";

interface ConnectClaudeModalProps {
  open: boolean;
  onClose: () => void;
  mcpToken?: string;
}

const SAMPLE_PROMPT =
  "Draft an invoice for Acme Studio for ₹45,000 UI/UX sprint and ₹15,000 frontend handoff, due next Friday.";

const emptySubscribe = () => () => {};

export function ConnectClaudeModal({
  open,
  onClose,
  mcpToken,
}: ConnectClaudeModalProps) {
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => "https://billpulse.app"
  );
  const mcpUrl = mcpToken
    ? `${origin}/api/mcp?token=${encodeURIComponent(mcpToken)}`
    : `${origin}/api/mcp`;
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(mcpUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-navy/35 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[520px] bg-surface-white rounded-xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full h-1 bg-gradient-to-r from-[#D97757] via-[#F2B8A2] to-[#D97757]" />

        <div className="p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="inline-flex items-center gap-1.5 mb-1">
                <ClaudeIcon className="w-4 h-4 text-[#D97757]" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D97757]">
                  Model Context Protocol
                </span>
              </div>
              <h2 className="text-[18px] font-bold text-primary leading-6 tracking-[-0.015em]">
                Draft invoices directly from Claude
              </h2>
              <p className="text-[14px] text-on-surface-variant leading-relaxed">
                Connect your workspace to generate invoice drafts effortlessly
                from prompts, receipts, or notes.
              </p>
            </div>
            <button
              aria-label="Close dialog"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors flex items-center justify-center shrink-0 cursor-pointer"
              type="button"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-surface-container-high text-primary text-[11px] flex items-center justify-center font-bold">
                  1
                </span>
                <label
                  htmlFor="mcp-endpoint-input"
                  className="text-[12px] font-semibold text-primary"
                >
                  Copy your workspace link
                </label>
              </div>
              <span className="text-[11px] font-semibold text-outline uppercase tracking-[0.06em]">
                Automated MCP Bridge
              </span>
            </div>
            <div className="relative flex items-center mt-0.5">
              <input
                id="mcp-endpoint-input"
                type="text"
                readOnly
                value={mcpUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="w-full h-11 pl-4 pr-28 rounded-lg bg-surface-container-low font-tabular text-[12px] text-primary focus:outline-none focus:bg-surface-container transition-all"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="absolute right-1 px-3.5 h-9 rounded-lg bg-primary hover:bg-brand-navy text-on-primary text-[12px] font-medium transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-secondary-fixed" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-secondary-fixed" />
                )}
                <span>{copiedLink ? "Copied!" : "Copy Link"}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 bg-surface-container-low p-4 rounded-lg">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-surface-container-high text-primary text-[11px] flex items-center justify-center font-bold">
                2
              </span>
              <span className="text-[12px] font-semibold text-primary">
                Add connector in Claude
              </span>
            </div>
            <p className="text-[12px] text-on-surface-variant pl-7 leading-relaxed">
              In Claude, go to{" "}
              <span className="font-medium text-primary">Settings</span> →{" "}
              <span className="font-medium text-primary">Connectors</span> →{" "}
              <span className="font-medium text-primary">
                Add custom connector
              </span>
              , paste the link above, and save.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-surface-container-high text-primary text-[11px] flex items-center justify-center font-bold">
                  3
                </span>
                <span className="text-[12px] font-semibold text-primary">
                  Try a prompt
                </span>
              </div>
              <span className="text-[11px] text-secondary font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                Ready to paste
              </span>
            </div>
            <div className="relative bg-surface-container-low hover:bg-surface-container rounded-lg p-4 transition-colors">
              <div className="flex items-start justify-between gap-4">
                <p className="text-[12px] text-primary leading-relaxed pr-2 italic">
                  “{SAMPLE_PROMPT}”
                </p>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="shrink-0 px-2.5 py-1 rounded bg-surface-white hover:bg-surface-container-high text-primary text-[12px] font-medium shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedPrompt ? (
                    <Check className="w-3.5 h-3.5 text-secondary" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-secondary" />
                  )}
                  <span>{copiedPrompt ? "Copied!" : "Copy Prompt"}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-1 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-lg bg-primary hover:bg-brand-navy text-on-primary text-[14px] font-semibold transition-all shadow-sm flex items-center justify-center cursor-pointer"
            >
              Done
            </button>
            <div className="flex items-center justify-center gap-1.5 text-center">
              <Verified className="w-3.5 h-3.5 text-secondary" />
              <span className="text-[12px] text-on-surface-variant">
                Drafts will appear instantly in your dashboard for review.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
