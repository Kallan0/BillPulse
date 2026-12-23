import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { getUserIdByMcpToken, markMcpConnected } from "@/lib/auth";
import { createExpense, getCABriefing } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase";
import {
  Currency,
  InvoiceItem,
  computeInvoiceTotals,
  formatMoney,
  getDaysOverdue,
} from "@/lib/types";
import {
  CurrencySchema,
  ExpenseCategorySchema,
  InvoiceStatusSchema,
} from "@/lib/validation";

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
      // 1. create_invoice (lean schema + TDS support)
      server.registerTool(
        "create_invoice",
        {
          description: "Create a DRAFT invoice with line items, tax, and optional TDS.",
          inputSchema: z.object({
            client_name: z.string().trim().min(1),
            client_email: z.string().trim().email().optional(),
            currency: CurrencySchema.default("INR"),
            tax_percent: z.number().min(0).max(100).default(18),
            tds_percent: z.number().min(0).max(100).default(0),
            due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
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
              .min(1),
          }),
        },
        async (args) => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: "Supabase not configured." }],
            };
          }

          try {
            const { data: existingNums, error: numErr } = await supabaseAdmin
              .from("invoices")
              .select("invoice_number");

            if (numErr) {
              return {
                isError: true,
                content: [{ type: "text" as const, text: `DB error: ${numErr.message}` }],
              };
            }

            const slug = generateSlug(args.client_name);
            const access_token = crypto.randomBytes(24).toString("hex");
            const invoice_number = generateNextInvoiceNumber(existingNums ?? []);
            const currency = (args.currency ?? "INR") as Currency;
            const taxPercent = args.tax_percent ?? 18;
            const tdsPercent = args.tds_percent ?? 0;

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
                tds_percent: tdsPercent,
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
                    text: `DB error: ${insertErr?.message ?? "Failed to create"}`,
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
                content: [{ type: "text" as const, text: `DB error: ${itemsErr.message}` }],
              };
            }

            const totals = computeInvoiceTotals(args.items, taxPercent, tdsPercent);
            const editUrl = `${baseUrl}/invoices/${created.id}`;
            const publicUrl = `${baseUrl}/i/${slug}?token=${access_token}`;
            const pdfUrl = `${baseUrl}/api/public/${slug}/pdf?token=${access_token}`;

            const lines = [
              `Created **${invoice_number}** for ${args.client_name} (DRAFT)`,
              `Total: ${formatMoney(totals.grand_total, currency)}${
                tdsPercent > 0
                  ? ` | TDS (${tdsPercent}%): -${formatMoney(totals.tds_amount, currency)} | Net: ${formatMoney(totals.net_receivable, currency)}`
                  : ""
              }`,
              `Edit: ${editUrl}`,
              `Client URL: ${publicUrl}`,
              `PDF: ${pdfUrl}`,
              `CONFIRMATION_REQUIRED: Before sending via email/Gmail MCP or calling update_invoice_status(SENT), show summary, recipient (${args.client_email ?? "ask if missing"}), PDF URL, and Client URL, and ask user to reply "Yes".`,
            ];

            return {
              content: [{ type: "text" as const, text: lines.join("\n") }],
            };
          } catch (err) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: err instanceof Error ? err.message : "Unknown error",
                },
              ],
            };
          }
        }
      );

      // 2. list_invoices (compact output + overdue flag)
      server.registerTool(
        "list_invoices",
        {
          description: "List up to 20 recent invoices, optionally filtered by status.",
          inputSchema: z.object({
            status: InvoiceStatusSchema.optional(),
          }),
        },
        async (args) => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: "Supabase not configured." }],
            };
          }

          let query = supabaseAdmin
            .from("invoices")
            .select("id, invoice_number, client_name, currency, tax_percent, tds_percent, status, due_date, invoice_items(*)")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(20);

          if (args.status) query = query.eq("status", args.status);

          const { data, error } = await query;
          if (error) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: `DB error: ${error.message}` }],
            };
          }

          if (!data || data.length === 0) {
            return {
              content: [{ type: "text" as const, text: "No invoices found." }],
            };
          }

          const lines = data.map((row) => {
            const items = (row.invoice_items as InvoiceItem[]) ?? [];
            const totals = computeInvoiceTotals(
              items,
              Number(row.tax_percent),
              Number(row.tds_percent ?? 0)
            );
            const currency = (row.currency || "INR") as Currency;
            const daysLate = getDaysOverdue(
              row.due_date,
              row.status as "DRAFT" | "SENT" | "PAID"
            );
            const overdueTag = daysLate > 0 ? ` [OVERDUE ${daysLate}d]` : "";
            return `${row.invoice_number} | ${row.client_name} | ${formatMoney(totals.grand_total, currency)} | ${row.status}${overdueTag} | ${baseUrl}/invoices/${row.id}`;
          });

          return {
            content: [{ type: "text" as const, text: lines.join("\n") }],
          };
        }
      );

      // 3. update_invoice_status
      server.registerTool(
        "update_invoice_status",
        {
          description: "Update invoice status (DRAFT, SENT, PAID) by invoice_number or slug.",
          inputSchema: z.object({
            identifier: z.string().trim().min(1),
            status: InvoiceStatusSchema,
          }),
        },
        async (args) => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: "Supabase not configured." }],
            };
          }

          const { data: matches, error: findErr } = await supabaseAdmin
            .from("invoices")
            .select("id, invoice_number, slug, client_name, access_token")
            .eq("user_id", userId)
            .or(`invoice_number.eq.${args.identifier},slug.eq.${args.identifier}`)
            .limit(1);

          if (findErr) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: `DB error: ${findErr.message}` }],
            };
          }

          const target = matches?.[0];
          if (!target) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: `Invoice "${args.identifier}" not found.` }],
            };
          }

          const { error: updErr } = await supabaseAdmin
            .from("invoices")
            .update({ status: args.status, updated_at: new Date().toISOString() })
            .eq("id", target.id)
            .eq("user_id", userId);

          if (updErr) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: `DB error: ${updErr.message}` }],
            };
          }

          return {
            content: [
              {
                type: "text" as const,
                text: `${target.invoice_number} (${target.client_name}) -> ${args.status}\nClient URL: ${baseUrl}/i/${target.slug}?token=${target.access_token}`,
              },
            ],
          };
        }
      );

      // 4. log_expense (Personal CA receipt/spend tracker)
      server.registerTool(
        "log_expense",
        {
          description: "Log a business expense from a receipt, bill, or chat.",
          inputSchema: z.object({
            vendor: z.string().trim().min(1),
            amount: z.number().positive(),
            gst_amount: z.number().min(0).default(0),
            currency: CurrencySchema.default("INR"),
            category: ExpenseCategorySchema.default("Operations"),
            expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
            description: z.string().optional(),
          }),
        },
        async (args) => {
          try {
            const expense = await createExpense(
              {
                vendor: args.vendor,
                amount: args.amount,
                gst_amount: args.gst_amount ?? 0,
                currency: args.currency ?? "INR",
                category: args.category ?? "Operations",
                expense_date: args.expense_date,
                description: args.description ?? null,
                source: "CLAUDE",
              },
              "CLAUDE",
              userId
            );
            return {
              content: [
                {
                  type: "text" as const,
                  text: `Logged expense: ${expense.vendor} | ${formatMoney(expense.amount, expense.currency)} | ${expense.category} | ${expense.expense_date}\nView: ${baseUrl}/expenses`,
                },
              ],
            };
          } catch (err) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: err instanceof Error ? err.message : "Failed to log expense",
                },
              ],
            };
          }
        }
      );

      // 5. get_ca_briefing (1-call Personal CA summary: inflows, expenses, net cashflow, overdue)
      server.registerTool(
        "get_ca_briefing",
        {
          description: "Get 1-call CA briefing: paid, pending, expenses, GST credit, net cashflow, and overdue invoices.",
          inputSchema: z.object({}),
        },
        async () => {
          try {
            const briefing = await getCABriefing(userId);
            if (briefing.byCurrency.length === 0) {
              return {
                content: [{ type: "text" as const, text: "No invoices or expenses yet." }],
              };
            }

            const lines = briefing.byCurrency.map(
              (c) =>
                `${c.currency}: Paid ${formatMoney(c.collected, c.currency)} | Pending ${formatMoney(c.pending, c.currency)} | Expenses ${formatMoney(c.expenses, c.currency)} | GST Credit ${formatMoney(c.gst_credit, c.currency)} | Net ${formatMoney(c.net_cashflow, c.currency)}`
            );

            if (briefing.overdue.length > 0) {
              lines.push(
                `Overdue (${briefing.overdue.length}): ` +
                  briefing.overdue
                    .slice(0, 5)
                    .map(
                      (o) =>
                        `${o.invoice_number} ${o.client_name} ${formatMoney(o.grand_total, o.currency)} (${o.days_overdue}d)`
                    )
                    .join("; ")
              );
            } else {
              lines.push("Overdue: None");
            }

            return {
              content: [{ type: "text" as const, text: lines.join("\n") }],
            };
          } catch (err) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: err instanceof Error ? err.message : "Failed to load CA briefing",
                },
              ],
            };
          }
        }
      );

      // 6. prepare_invoice_send (PDF + Client URL + email draft + mandatory user "Yes" confirmation)
      server.registerTool(
        "prepare_invoice_send",
        {
          description:
            "Prepare an invoice's PDF download link, public URL, and email draft. ALWAYS ask user for 'Yes' confirmation before sending via email/Gmail MCP.",
          inputSchema: z.object({
            identifier: z.string().trim().min(1),
            recipient_email: z.string().trim().email().optional(),
          }),
        },
        async (args) => {
          if (!supabaseAdmin) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: "Supabase not configured." }],
            };
          }

          const { data: matches, error } = await supabaseAdmin
            .from("invoices")
            .select("*, invoice_items(*)")
            .eq("user_id", userId)
            .or(`invoice_number.eq.${args.identifier},slug.eq.${args.identifier}`)
            .limit(1);

          if (error) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: `DB error: ${error.message}` }],
            };
          }

          const inv = matches?.[0];
          if (!inv) {
            return {
              isError: true,
              content: [{ type: "text" as const, text: `Invoice "${args.identifier}" not found.` }],
            };
          }

          const items = (inv.invoice_items as InvoiceItem[]) ?? [];
          const totals = computeInvoiceTotals(
            items,
            Number(inv.tax_percent),
            Number(inv.tds_percent ?? 0)
          );
          const currency = (inv.currency || "INR") as Currency;
          const recipient = args.recipient_email || inv.client_email || "MISSING_EMAIL";
          const publicUrl = `${baseUrl}/i/${inv.slug}?token=${inv.access_token}`;
          const pdfUrl = `${baseUrl}/api/public/${inv.slug}/pdf?token=${inv.access_token}`;
          const subject = `Invoice ${inv.invoice_number} - ${formatMoney(totals.grand_total, currency)}`;
          const body = `Hi ${inv.client_name},\n\nPlease find invoice ${inv.invoice_number} for ${formatMoney(totals.grand_total, currency)}${inv.due_date ? ` (Due: ${inv.due_date})` : ""}.\n\nView Invoice: ${publicUrl}\nDownload PDF: ${pdfUrl}\n\nThank you!`;

          return {
            content: [
              {
                type: "text" as const,
                text: [
                  `Invoice: ${inv.invoice_number} (${inv.client_name})`,
                  `To: ${recipient}`,
                  `Total: ${formatMoney(totals.grand_total, currency)}`,
                  `PDF: ${pdfUrl}`,
                  `Client URL: ${publicUrl}`,
                  `Subject: ${subject}`,
                  `Body:\n${body}`,
                  `CONFIRMATION_REQUIRED: Present To, Total, Subject, PDF URL, and Client URL to the user and wait for explicit "Yes" before calling Gmail/email MCP and update_invoice_status(SENT).`,
                ].join("\n"),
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

  await markMcpConnected(userId).catch(() => {});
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
