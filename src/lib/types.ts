export type Currency = "INR" | "USD" | "SGD" | "EUR";
export type InvoiceStatus = "DRAFT" | "SENT" | "PAID";
export type InvoiceSource = "MANUAL" | "CLAUDE";

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  sort_order: number;
}

export interface Invoice {
  id: string;
  user_id: string;
  access_token: string;
  slug: string;
  invoice_number: string;
  client_name: string;
  client_email: string | null;
  currency: Currency;
  tax_percent: number;
  tds_percent?: number;
  client_gstin?: string | null;
  status: InvoiceStatus;
  due_date: string | null;
  notes: string | null;
  payment_link: string | null;
  source: InvoiceSource;
  created_at: string;
  updated_at: string;
  items: InvoiceItem[];
  subtotal: number;
  tax_amount: number;
  tds_amount: number;
  grand_total: number;
  net_receivable: number;
}

export type ExpenseCategory =
  | "Software"
  | "Travel"
  | "Contractors"
  | "Office"
  | "Marketing"
  | "Operations";

export interface Expense {
  id: string;
  user_id: string;
  vendor: string;
  description: string | null;
  amount: number;
  gst_amount: number;
  currency: Currency;
  category: ExpenseCategory;
  expense_date: string;
  source: InvoiceSource;
  created_at: string;
}

export interface ExpenseKPIs {
  total_spend: number;
  total_gst_credit: number;
  expense_count: number;
  claude_count: number;
  primary_currency: Currency;
}

export interface ExpensesResponse {
  expenses: Expense[];
  kpis: ExpenseKPIs;
}

export interface DashboardKPIs {
  total_pending: number;
  pending_count: number;
  total_paid: number;
  paid_count: number;
  draft_count: number;
  claude_draft_count: number;
  draft_value: number;
  all_count: number;
  sent_count: number;
  primary_currency: Currency;
}

export interface DashboardResponse {
  invoices: Invoice[];
  kpis: DashboardKPIs;
}

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  USD: "$",
  INR: "₹",
  SGD: "S$",
  EUR: "€",
};

export const CURRENCY_LABELS: Record<Currency, string> = {
  INR: "INR (₹)",
  USD: "USD ($)",
  EUR: "EUR (€)",
  SGD: "SGD (S$)",
};

const INR_RATES: Record<Currency, number> = {
  INR: 1,
  USD: 84,
  EUR: 91,
  SGD: 63,
};

export function toINR(amount: number, currency: Currency = "INR"): number {
  return Math.round(Number(amount || 0) * (INR_RATES[currency] ?? 1) * 100) / 100;
}

export function computeInvoiceTotals(
  items: Array<{ quantity: number; unit_price: number }>,
  taxPercent: number,
  tdsPercent = 0
): {
  subtotal: number;
  tax_amount: number;
  tds_amount: number;
  grand_total: number;
  net_receivable: number;
} {
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0),
    0
  );
  const tax_amount = subtotal * (Number(taxPercent || 0) / 100);
  const tds_amount = subtotal * (Number(tdsPercent || 0) / 100);
  const grand_total = subtotal + tax_amount;
  const net_receivable = grand_total - tds_amount;
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    tax_amount: Math.round(tax_amount * 100) / 100,
    tds_amount: Math.round(tds_amount * 100) / 100,
    grand_total: Math.round(grand_total * 100) / 100,
    net_receivable: Math.round(net_receivable * 100) / 100,
  };
}

export function getDaysOverdue(
  dueDate: string | null | undefined,
  status: InvoiceStatus
): number {
  if (!dueDate || status !== "SENT") return 0;
  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.floor((today.getTime() - due.getTime()) / 86400000);
  return diff > 0 ? diff : 0;
}

export function formatMoney(amount: number, currency: Currency = "INR"): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? "₹";
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const formatted = Number(amount || 0).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

export function formatDisplayDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const date = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
