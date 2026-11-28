import { createClient, SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  computeInvoiceTotals,
  Currency,
  DashboardKPIs,
  DashboardResponse,
  Invoice,
  InvoiceItem,
  InvoiceSource,
  InvoiceStatus,
} from "./types";
import type { CreateInvoiceInput, UpdateInvoiceInput } from "./validation";

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

function hydrateInvoice(
  raw: Omit<Invoice, "items" | "subtotal" | "tax_amount" | "grand_total">,
  items: InvoiceItem[]
): Invoice {
  const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
  const totals = computeInvoiceTotals(sorted, raw.tax_percent);
  return {
    ...raw,
    items: sorted,
    ...totals,
  };
}

const DATA_FILE = path.join(process.cwd(), ".billpulse-data.json");

const globalForStore = globalThis as unknown as {
  __billpulseInvoices?: Invoice[];
};

function loadLocalInvoices(): Invoice[] {
  if (globalForStore.__billpulseInvoices) {
    return globalForStore.__billpulseInvoices;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as Invoice[];
      if (Array.isArray(parsed)) {
        globalForStore.__billpulseInvoices = parsed.map((inv) =>
          hydrateInvoice(inv, inv.items ?? [])
        );
        return globalForStore.__billpulseInvoices;
      }
    }
  } catch {
    // Fallback to empty array if local file cannot be read
  }
  globalForStore.__billpulseInvoices = [];
  return [];
}

function saveLocalInvoices(invoices: Invoice[]): void {
  globalForStore.__billpulseInvoices = invoices;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(invoices, null, 2), "utf8");
  } catch {
    // Ignore write failures in read-only serverless environments
  }
}

function generateSlug(clientName: string): string {
  const prefix = clientName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 12);
  const rand = crypto.randomBytes(3).toString("hex");
  return `inv-${prefix || "bill"}-${rand}`;
}

function generateAccessToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

function timingSafeMatch(expected: string, provided: string | null): boolean {
  if (!provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function generateNextInvoiceNumber(
  existing: Array<{ invoice_number: string }>
): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  for (const inv of existing) {
    const match = inv.invoice_number.match(/INV-\d{4}-(\d+)/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxSeq) maxSeq = num;
    }
  }
  const next = String(maxSeq + 1).padStart(3, "0");
  return `INV-${year}-${next}`;
}

export function computeDashboardKPIs(invoices: Invoice[]): DashboardKPIs {
  let total_pending = 0;
  let pending_count = 0;
  let total_paid = 0;
  let paid_count = 0;
  let draft_count = 0;
  let claude_draft_count = 0;
  let draft_value = 0;
  let sent_count = 0;

  for (const inv of invoices) {
    if (inv.status === "SENT") {
      total_pending += inv.grand_total;
      pending_count += 1;
      sent_count += 1;
    } else if (inv.status === "PAID") {
      total_paid += inv.grand_total;
      paid_count += 1;
    } else if (inv.status === "DRAFT") {
      draft_count += 1;
      draft_value += inv.grand_total;
      if (inv.source === "CLAUDE") {
        claude_draft_count += 1;
      }
    }
  }

  return {
    total_pending: Math.round(total_pending * 100) / 100,
    pending_count,
    total_paid: Math.round(total_paid * 100) / 100,
    paid_count,
    draft_count,
    claude_draft_count,
    draft_value: Math.round(draft_value * 100) / 100,
    all_count: invoices.length,
    sent_count,
    primary_currency: invoices[0]?.currency ?? "USD",
  };
}

export async function listInvoices(
  userId: string,
  options?: {
    status?: InvoiceStatus;
    limit?: number;
  }
): Promise<DashboardResponse> {
  const supabase = getSupabaseClient();
  let invoices: Invoice[];

  if (supabase) {
    let query = supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (options?.status) {
      query = query.eq("status", options.status);
    }
    if (options?.limit) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Supabase error: ${error.message}`);

    invoices = (data ?? []).map((row) => {
      const { invoice_items, ...rest } = row as Record<string, unknown>;
      return hydrateInvoice(
        rest as Omit<Invoice, "items" | "subtotal" | "tax_amount" | "grand_total">,
        (invoice_items as InvoiceItem[]) ?? []
      );
    });
  } else {
    const all = loadLocalInvoices()
      .filter((inv) => inv.user_id === userId)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    let filtered = options?.status
      ? all.filter((i) => i.status === options.status)
      : all;
    if (options?.limit) {
      filtered = filtered.slice(0, options.limit);
    }
    invoices = filtered;
  }

  return {
    invoices,
    kpis: computeDashboardKPIs(invoices),
  };
}

export async function getInvoiceById(
  id: string,
  userId: string
): Promise<Invoice | null> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(`Supabase error: ${error.message}`);
    if (!data) return null;
    const { invoice_items, ...rest } = data as Record<string, unknown>;
    return hydrateInvoice(
      rest as Omit<Invoice, "items" | "subtotal" | "tax_amount" | "grand_total">,
      (invoice_items as InvoiceItem[]) ?? []
    );
  }
  return (
    loadLocalInvoices().find(
      (inv) => inv.id === id && inv.user_id === userId
    ) ?? null
  );
}

export async function getInvoiceBySlugAndToken(
  slug: string,
  accessToken: string | null
): Promise<Invoice | null> {
  if (!accessToken) return null;
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw new Error(`Supabase error: ${error.message}`);
    if (!data) return null;
    const { invoice_items, ...rest } = data as Record<string, unknown>;
    const hydrated = hydrateInvoice(
      rest as Omit<Invoice, "items" | "subtotal" | "tax_amount" | "grand_total">,
      (invoice_items as InvoiceItem[]) ?? []
    );
    if (!timingSafeMatch(hydrated.access_token, accessToken)) return null;
    return hydrated;
  }
  const found = loadLocalInvoices().find((inv) => inv.slug === slug);
  if (!found || !timingSafeMatch(found.access_token, accessToken)) {
    return null;
  }
  return found;
}

export async function createInvoice(
  input: CreateInvoiceInput,
  sourceOverride: InvoiceSource | undefined,
  userId: string
): Promise<Invoice> {
  const supabase = getSupabaseClient();
  const slug = generateSlug(input.client_name);
  const access_token = generateAccessToken();
  const source = sourceOverride ?? input.source ?? "MANUAL";
  const status = input.status ?? "DRAFT";

  if (supabase) {
    const { data: existingNums } = await supabase
      .from("invoices")
      .select("invoice_number");
    const invoice_number = generateNextInvoiceNumber(existingNums ?? []);

    const { data: created, error } = await supabase
      .from("invoices")
      .insert({
        user_id: userId,
        access_token,
        slug,
        invoice_number,
        client_name: input.client_name,
        client_email: input.client_email || null,
        currency: input.currency ?? "USD",
        tax_percent: input.tax_percent ?? 0,
        status,
        due_date: input.due_date || null,
        notes: input.notes || null,
        payment_link: input.payment_link || null,
        source,
      })
      .select()
      .single();

    if (error || !created) {
      throw new Error(`Failed to create invoice: ${error?.message}`);
    }

    const itemsToInsert = input.items.map((item, idx) => ({
      invoice_id: created.id,
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unit_price,
      sort_order: idx,
    }));

    const { data: insertedItems, error: itemsError } = await supabase
      .from("invoice_items")
      .insert(itemsToInsert)
      .select();

    if (itemsError) {
      throw new Error(`Failed to insert line items: ${itemsError.message}`);
    }

    return hydrateInvoice(created, insertedItems ?? []);
  }

  const all = loadLocalInvoices();
  const userInvoices = all.filter((inv) => inv.user_id === userId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const invoice_number = generateNextInvoiceNumber(userInvoices);

  const items: InvoiceItem[] = input.items.map((item, idx) => ({
    id: crypto.randomUUID(),
    invoice_id: id,
    description: item.description,
    quantity: item.quantity,
    unit_price: item.unit_price,
    sort_order: idx,
  }));

  const newInvoice = hydrateInvoice(
    {
      id,
      user_id: userId,
      access_token,
      slug,
      invoice_number,
      client_name: input.client_name,
      client_email: input.client_email || null,
      currency: (input.currency ?? "USD") as Currency,
      tax_percent: input.tax_percent ?? 0,
      status,
      due_date: input.due_date || null,
      notes: input.notes || null,
      payment_link: input.payment_link || null,
      source,
      created_at: now,
      updated_at: now,
    },
    items
  );

  saveLocalInvoices([newInvoice, ...all]);
  return newInvoice;
}

export async function updateInvoice(
  id: string,
  input: UpdateInvoiceInput,
  userId: string
): Promise<Invoice | null> {
  const supabase = getSupabaseClient();
  const now = new Date().toISOString();

  if (supabase) {
    const patch: Record<string, unknown> = { updated_at: now };
    if (input.client_name !== undefined) patch.client_name = input.client_name;
    if (input.client_email !== undefined)
      patch.client_email = input.client_email || null;
    if (input.currency !== undefined) patch.currency = input.currency;
    if (input.tax_percent !== undefined) patch.tax_percent = input.tax_percent;
    if (input.status !== undefined) patch.status = input.status;
    if (input.due_date !== undefined) patch.due_date = input.due_date || null;
    if (input.notes !== undefined) patch.notes = input.notes || null;
    if (input.payment_link !== undefined)
      patch.payment_link = input.payment_link || null;

    const { data: updated, error } = await supabase
      .from("invoices")
      .update(patch)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();

    if (error) throw new Error(`Failed to update invoice: ${error.message}`);
    if (!updated) return null;

    if (input.items) {
      await supabase.from("invoice_items").delete().eq("invoice_id", id);
      const itemsToInsert = input.items.map((item, idx) => ({
        invoice_id: id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        sort_order: idx,
      }));
      await supabase.from("invoice_items").insert(itemsToInsert);
    }

    return getInvoiceById(id, userId);
  }

  const all = loadLocalInvoices();
  const index = all.findIndex(
    (inv) => inv.id === id && inv.user_id === userId
  );
  if (index === -1) return null;

  const current = all[index];
  const updatedItems: InvoiceItem[] = input.items
    ? input.items.map((item, idx) => ({
        id: crypto.randomUUID(),
        invoice_id: id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        sort_order: idx,
      }))
    : current.items;

  const next = hydrateInvoice(
    {
      ...current,
      client_name: input.client_name ?? current.client_name,
      client_email:
        input.client_email !== undefined
          ? input.client_email || null
          : current.client_email,
      currency: (input.currency ?? current.currency) as Currency,
      tax_percent:
        input.tax_percent !== undefined
          ? input.tax_percent
          : current.tax_percent,
      status: input.status ?? current.status,
      due_date:
        input.due_date !== undefined
          ? input.due_date || null
          : current.due_date,
      notes: input.notes !== undefined ? input.notes || null : current.notes,
      payment_link:
        input.payment_link !== undefined
          ? input.payment_link || null
          : current.payment_link,
      updated_at: now,
    },
    updatedItems
  );

  all[index] = next;
  saveLocalInvoices(all);
  return next;
}

export async function deleteInvoice(
  id: string,
  userId: string
): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("invoices")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id");
    if (error) throw new Error(`Failed to delete invoice: ${error.message}`);
    return (data?.length ?? 0) > 0;
  }

  const all = loadLocalInvoices();
  const filtered = all.filter(
    (inv) => !(inv.id === id && inv.user_id === userId)
  );
  if (filtered.length === all.length) return false;
  saveLocalInvoices(filtered);
  return true;
}

export async function updateInvoiceStatusByIdentifier(
  identifier: string,
  status: InvoiceStatus,
  userId: string
): Promise<Invoice | null> {
  const { invoices } = await listInvoices(userId);
  const normalized = identifier.trim().toLowerCase();
  const match = invoices.find(
    (inv) =>
      inv.invoice_number.toLowerCase() === normalized ||
      inv.slug.toLowerCase() === normalized ||
      inv.id.toLowerCase() === normalized
  );
  if (!match) return null;
  return updateInvoice(match.id, { status }, userId);
}

export async function getReceivablesSummaryByCurrency(userId: string): Promise<
  Array<{
    currency: Currency;
    total_billed: number;
    total_collected: number;
    total_pending: number;
    draft_total: number;
    draft_count: number;
    sent_count: number;
    paid_count: number;
  }>
> {
  const { invoices } = await listInvoices(userId);
  const map = new Map<
    Currency,
    {
      currency: Currency;
      total_billed: number;
      total_collected: number;
      total_pending: number;
      draft_total: number;
      draft_count: number;
      sent_count: number;
      paid_count: number;
    }
  >();

  for (const inv of invoices) {
    const entry = map.get(inv.currency) ?? {
      currency: inv.currency,
      total_billed: 0,
      total_collected: 0,
      total_pending: 0,
      draft_total: 0,
      draft_count: 0,
      sent_count: 0,
      paid_count: 0,
    };

    entry.total_billed += inv.grand_total;
    if (inv.status === "PAID") {
      entry.total_collected += inv.grand_total;
      entry.paid_count += 1;
    } else if (inv.status === "SENT") {
      entry.total_pending += inv.grand_total;
      entry.sent_count += 1;
    } else {
      entry.draft_total += inv.grand_total;
      entry.draft_count += 1;
    }
    map.set(inv.currency, entry);
  }

  return Array.from(map.values());
}
