import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { getUserIdByMcpToken } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import {
  Currency,
  InvoiceItem,
  computeInvoiceTotals,
  formatMoney,
} from "@/lib/types";
import { CurrencySchema, InvoiceStatusSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, mcp-session-id, mcp-protocol-version",
  "Access-Control-Expose-Headers": "mcp-session-id",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function getAppBaseUrl(request: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.replace(/\/$/, "");
  }
  const host = request.headers.get("host") || "localhost:3000";
  const proto =
    request.headers.get("x-forwarded-proto") ||
    (host.includes("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");
  return `${proto}://${host}`;
}

function extractMcpToken(request: NextRequest): string | null {
  const queryToken = request.nextUrl.searchParams.get("token");
  if (queryToken) return queryToken.trim();
  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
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

function generateNextInvoiceNumber(
  existing: Array<{ invoice_number: string }>
): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  for (const inv of existing) {
    const match = inv.invoice_number?.match(/INV-\d{4}-(\d+)/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxSeq) maxSeq = num;
    }
  }
  return `INV-${year}-${String(maxSeq + 1).padStart(3, "0")}`;
}

function makeMcpRequestHandler(baseUrl: string, userId: string) {
  return createMcpHandler(
    (server) => {
      // 1. create_invoice
      server.registerTool(
        "create_invoice",
        {
          description:
            "Creates a new draft invoice in BillPulse with line items extracted from client details, returning Edit and Public Client URLs.",
          inputSchema: z.object({
            client_name: z.string().trim().min(1, "Client name is required"),
            client_email: z.string().trim().email().optional(),
            currency: CurrencySchema.default("INR"),
            tax_percent: z.number().min(0).max(100).default(18),
            due_date: z
              .string()
              .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
              .optional(),
            notes: z.string().optional(),
            payment_link: z.string().url().optional(),
            items: z
              .array(
                z.object({
                  description: z.string().trim().min(1),
                  quantity: z.number().positive(),
                  unit_price: z.number().min(0),
                })
              )
              .min(1, "At least one line item is required"),
          }),
        },
        async (args) => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: "Supabase is not configured (missing NEXT_PUBLIC_SUPABASE_URL or key).",
                },
              ],
            };
          }

          try {
            const { data: existingNums, error: numErr } = await supabaseAdmin
              .from("invoices")
              .select("invoice_number");

            if (numErr) {
              return {
                isError: true,
                content: [
                  {
                    type: "text" as const,
                    text: `Supabase error reading invoice numbers: ${numErr.message}`,
                  },
                ],
              };
            }

            const slug = generateSlug(args.client_name);
            const access_token = crypto.randomBytes(24).toString("hex");
            const invoice_number = generateNextInvoiceNumber(
              existingNums ?? []
            );
            const currency = (args.currency ?? "INR") as Currency;
            const taxPercent = args.tax_percent ?? 18;

            const { data: created, error: insertErr } = await supabaseAdmin
              .from("invoices")
              .insert({
                user_id: userId,
                access_token,
                slug,
                invoice_number,
                client_name: args.client_name,
                client_email: args.client_email ?? null,
                currency,
                tax_percent: taxPercent,
                status: "DRAFT",
                due_date: args.due_date ?? null,
                notes: args.notes ?? null,
                payment_link: args.payment_link ?? null,
                source: "CLAUDE",
              })
              .select()
              .single();

            if (insertErr || !created) {
              return {
                isError: true,
                content: [
                  {
                    type: "text" as const,
                    text: `Supabase error creating invoice: ${
                      insertErr?.message ?? "Unknown error"
                    }`,
                  },
                ],
              };
            }

            const itemsPayload = args.items.map((item, idx) => ({
              invoice_id: created.id,
              description: item.description,
              quantity: item.quantity,
              unit_price: item.unit_price,
              sort_order: idx,
            }));

            const { error: itemsErr } = await supabaseAdmin
              .from("invoice_items")
              .insert(itemsPayload);

            if (itemsErr) {
              return {
                isError: true,
                content: [
                  {
                    type: "text" as const,
                    text: `Supabase error inserting line items: ${itemsErr.message}`,
                  },
                ],
              };
            }

            const totals = computeInvoiceTotals(args.items, taxPercent);
            const editUrl = `${baseUrl}/invoices/${created.id}`;
            const publicUrl = `${baseUrl}/i/${slug}?token=${access_token}`;

            return {
              content: [
                {
                  type: "text" as const,
                  text: [
                    `Draft invoice created in BillPulse!`,
                    ``,
                    `- **Invoice Number:** ${invoice_number}`,
                    `- **Client:** ${args.client_name}`,
                    `- **Status:** DRAFT`,
                    `- **Subtotal:** ${formatMoney(totals.subtotal, currency)}`,
                    `- **Tax (${taxPercent}%):** ${formatMoney(totals.tax_amount, currency)}`,
                    `- **Grand Total:** ${formatMoney(totals.grand_total, currency)}`,
                    `- **Edit URL:** ${editUrl}`,
                    `- **Public Client URL:** ${publicUrl}`,
                  ].join("\n"),
                },
              ],
            };
          } catch (err) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `Unexpected error creating invoice: ${
                    err instanceof Error ? err.message : "Unknown error"
                  }`,
                },
              ],
            };
          }
        }
      );

      // 2. list_invoices
      server.registerTool(
        "list_invoices",
        {
          description:
            "Fetches up to 20 recent invoices with line items and computed totals, optionally filtered by status ('DRAFT' | 'SENT' | 'PAID').",
          inputSchema: z.object({
            status: InvoiceStatusSchema.optional(),
          }),
        },
        async (args) => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [
                { type: "text" as const, text: "Supabase is not configured." },
              ],
            };
          }

          let query = supabaseAdmin
            .from("invoices")
            .select("*, invoice_items(*)")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(20);

          if (args.status) {
            query = query.eq("status", args.status);
          }

          const { data, error } = await query;
          if (error) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `Supabase error listing invoices: ${error.message}`,
                },
              ],
            };
          }

          if (!data || data.length === 0) {
            return {
              content: [
                {
                  type: "text" as const,
                  text: args.status
                    ? `No invoices found with status ${args.status}.`
                    : "No invoices found in your workspace.",
                },
              ],
            };
          }

          const lines = data.map((row) => {
            const items = (row.invoice_items as InvoiceItem[]) ?? [];
            const totals = computeInvoiceTotals(items, Number(row.tax_percent));
            const currency = (row.currency || "INR") as Currency;
            const editUrl = `${baseUrl}/invoices/${row.id}`;
            return `- **${row.invoice_number}** | ${row.client_name} | ${formatMoney(totals.grand_total, currency)} | Status: ${row.status} | Due: ${row.due_date ?? "N/A"} | Edit: ${editUrl}`;
          });

          return {
            content: [
              {
                type: "text" as const,
                text: `Found ${data.length} invoice(s):\n\n${lines.join("\n")}`,
              },
            ],
          };
        }
      );

      // 3. update_invoice_status
      server.registerTool(
        "update_invoice_status",
        {
          description:
            "Updates an invoice's status ('DRAFT' | 'SENT' | 'PAID') matching either invoice_number or slug.",
          inputSchema: z.object({
            identifier: z
              .string()
              .trim()
              .min(1, "Provide an invoice_number or slug"),
            status: InvoiceStatusSchema,
          }),
        },
        async (args) => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [
                { type: "text" as const, text: "Supabase is not configured." },
              ],
            };
          }

          const { data: matches, error: findErr } = await supabaseAdmin
            .from("invoices")
            .select("id, invoice_number, slug, client_name, access_token")
            .eq("user_id", userId)
            .or(
              `invoice_number.eq.${args.identifier},slug.eq.${args.identifier}`
            )
            .limit(1);

          if (findErr) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `Supabase error finding invoice: ${findErr.message}`,
                },
              ],
            };
          }

          const target = matches?.[0];
          if (!target) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `Invoice "${args.identifier}" was not found in your workspace.`,
                },
              ],
            };
          }

          const { error: updErr } = await supabaseAdmin
            .from("invoices")
            .update({
              status: args.status,
              updated_at: new Date().toISOString(),
            })
            .eq("id", target.id)
            .eq("user_id", userId);

          if (updErr) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `Supabase error updating invoice status: ${updErr.message}`,
                },
              ],
            };
          }

          return {
            content: [
              {
                type: "text" as const,
                text: [
                  `Updated **${target.invoice_number}** (${target.client_name}) to **${args.status}**.`,
                  `- **Edit URL:** ${baseUrl}/invoices/${target.id}`,
                  `- **Public Client URL:** ${baseUrl}/i/${target.slug}?token=${target.access_token}`,
                ].join("\n"),
              },
            ],
          };
        }
      );

      // 4. get_receivables_summary
      server.registerTool(
        "get_receivables_summary",
        {
          description:
            "Aggregates total PAID, SENT (pending), and DRAFT amounts grouped by currency.",
          inputSchema: z.object({}),
        },
        async () => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [
                { type: "text" as const, text: "Supabase is not configured." },
              ],
            };
          }

          const { data, error } = await supabaseAdmin
            .from("invoices")
            .select("currency, status, tax_percent, invoice_items(*)")
            .eq("user_id", userId);

          if (error) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `Supabase error aggregating receivables: ${error.message}`,
                },
              ],
            };
          }

          if (!data || data.length === 0) {
            return {
              content: [
                {
                  type: "text" as const,
                  text: "No invoices exist yet in your workspace.",
                },
              ],
            };
          }

          const summary = new Map<
            Currency,
            { paid: number; sent: number; draft: number }
          >();

          for (const row of data) {
            const currency = (row.currency || "INR") as Currency;
            const items = (row.invoice_items as InvoiceItem[]) ?? [];
            const { grand_total } = computeInvoiceTotals(
              items,
              Number(row.tax_percent)
            );
            const entry = summary.get(currency) ?? {
              paid: 0,
              sent: 0,
              draft: 0,
            };
            if (row.status === "PAID") entry.paid += grand_total;
            else if (row.status === "SENT") entry.sent += grand_total;
            else entry.draft += grand_total;
            summary.set(currency, entry);
          }

          const blocks = Array.from(summary.entries()).map(([cur, totals]) =>
            [
              `### ${cur}`,
              `- **PAID:** ${formatMoney(totals.paid, cur)}`,
              `- **SENT (Pending):** ${formatMoney(totals.sent, cur)}`,
              `- **DRAFT:** ${formatMoney(totals.draft, cur)}`,
            ].join("\n")
          );

          return {
            content: [
              {
                type: "text" as const,
                text: `**BillPulse Receivables Summary**\n\n${blocks.join("\n\n")}`,
              },
            ],
          };
        }
      );
    },
    {
      serverInfo: {
        name: "billpulse-mcp",
        version: "1.0.0",
      },
    }
  );
}

async function handleMcpRequest(request: NextRequest): Promise<Response> {
  const token = extractMcpToken(request);
  const userId = getUserIdByMcpToken(token);
  if (!userId) {
    return withCors(
      NextResponse.json(
        {
          error:
            "Unauthorized: valid workspace MCP token required (?token=... or Bearer token)",
        },
        { status: 401 }
      )
    );
  }

  const baseUrl = getAppBaseUrl(request);
  const handler = makeMcpRequestHandler(baseUrl, userId);
  const response = await handler(request);
  return withCors(response);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(request: NextRequest) {
  return handleMcpRequest(request);
}

export async function POST(request: NextRequest) {
  return handleMcpRequest(request);
}

export async function DELETE(request: NextRequest) {
  return handleMcpRequest(request);
}
