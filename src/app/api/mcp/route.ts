import { NextRequest, NextResponse } from "next/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { getUserIdByMcpToken } from "@/lib/auth";
import {
  createInvoice,
  getReceivablesSummaryByCurrency,
  listInvoices,
  updateInvoiceStatusByIdentifier,
} from "@/lib/db";
import { formatMoney } from "@/lib/types";
import { CurrencySchema, InvoiceStatusSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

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

function getBaseUrl(request: NextRequest): string {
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

function createBillPulseMcpServer(baseUrl: string, userId: string): McpServer {
  const server = new McpServer({
    name: "billpulse-mcp",
    version: "1.0.0",
  });

  // 1. create_invoice
  server.registerTool(
    "create_invoice",
    {
      description:
        "Creates a new draft invoice in BillPulse with line items from extracted client details.",
      inputSchema: {
        client_name: z.string().min(1, "Client name is required"),
        client_email: z.string().email().optional(),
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
              description: z.string().min(1),
              quantity: z.number().positive(),
              unit_price: z.number().min(0),
            })
          )
          .min(1, "Provide at least one line item"),
      },
    },
    async (args) => {
      try {
        const invoice = await createInvoice(
          {
            client_name: args.client_name,
            client_email: args.client_email ?? null,
            currency: args.currency ?? "INR",
            tax_percent: args.tax_percent ?? 18,
            status: "DRAFT",
            due_date: args.due_date ?? null,
            notes: args.notes ?? null,
            payment_link: args.payment_link ?? null,
            source: "CLAUDE",
            items: args.items,
          },
          "CLAUDE",
          userId
        );

        const editUrl = `${baseUrl}/invoices/${invoice.id}`;
        const publicUrl = `${baseUrl}/i/${invoice.slug}?token=${invoice.access_token}`;

        return {
          content: [
            {
              type: "text",
              text: [
                `Draft invoice created in BillPulse!`,
                ``,
                `- **Invoice Number:** ${invoice.invoice_number}`,
                `- **Client:** ${invoice.client_name}`,
                `- **Status:** ${invoice.status}`,
                `- **Subtotal:** ${formatMoney(invoice.subtotal, invoice.currency)}`,
                `- **Tax (${invoice.tax_percent}%):** ${formatMoney(invoice.tax_amount, invoice.currency)}`,
                `- **Grand Total:** ${formatMoney(invoice.grand_total, invoice.currency)}`,
                `- **Direct Edit Link:** ${editUrl}`,
                `- **Public Client Link:** ${publicUrl}`,
              ].join("\n"),
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Error creating invoice: ${
                error instanceof Error ? error.message : "Unknown error"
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
        "Lists invoices in the BillPulse workspace, optionally filtered by status.",
      inputSchema: {
        status: InvoiceStatusSchema.optional(),
        limit: z.number().int().positive().max(100).default(20),
      },
    },
    async (args) => {
      const { invoices } = await listInvoices(userId, {
        status: args.status,
        limit: args.limit ?? 20,
      });

      if (invoices.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: args.status
                ? `No invoices found with status ${args.status}.`
                : "No invoices found in the workspace.",
            },
          ],
        };
      }

      const lines = invoices.map(
        (inv) =>
          `- **${inv.invoice_number}** | ${inv.client_name} | ${formatMoney(
            inv.grand_total,
            inv.currency
          )} | Status: ${inv.status} | Due: ${inv.due_date ?? "N/A"} | Slug: ${inv.slug}`
      );

      return {
        content: [
          {
            type: "text",
            text: `Found ${invoices.length} invoice(s):\n\n${lines.join("\n")}`,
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
        "Updates an invoice's payment status (DRAFT, SENT, or PAID) by invoice number or slug.",
      inputSchema: {
        identifier: z
          .string()
          .min(1, "Provide an invoice number (e.g. INV-2026-004) or slug"),
        status: InvoiceStatusSchema,
      },
    },
    async (args) => {
      const updated = await updateInvoiceStatusByIdentifier(
        args.identifier,
        args.status,
        userId
      );
      if (!updated) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Invoice "${args.identifier}" was not found. Call list_invoices to check valid invoice numbers or slugs.`,
            },
          ],
        };
      }

      const publicUrl = `${baseUrl}/i/${updated.slug}?token=${updated.access_token}`;
      return {
        content: [
          {
            type: "text",
            text: [
              `Updated **${updated.invoice_number}** (${updated.client_name}) to **${updated.status}**.`,
              `- **Total:** ${formatMoney(updated.grand_total, updated.currency)}`,
              `- **Public Client Link:** ${publicUrl}`,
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
        "Returns total billed, total collected (paid), total pending (sent), and draft counts grouped by currency.",
      inputSchema: {},
    },
    async () => {
      const summary = await getReceivablesSummaryByCurrency(userId);
      if (summary.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "No invoices exist yet in the workspace.",
            },
          ],
        };
      }

      const blocks = summary.map((row) =>
        [
          `### ${row.currency}`,
          `- **Total Billed:** ${formatMoney(row.total_billed, row.currency)}`,
          `- **Collected (Paid):** ${formatMoney(row.total_collected, row.currency)} (${row.paid_count} invoice(s))`,
          `- **Pending (Sent):** ${formatMoney(row.total_pending, row.currency)} (${row.sent_count} invoice(s))`,
          `- **Drafts:** ${formatMoney(row.draft_total, row.currency)} (${row.draft_count} invoice(s))`,
        ].join("\n")
      );

      return {
        content: [
          {
            type: "text",
            text: `**BillPulse Receivables Summary**\n\n${blocks.join("\n\n")}`,
          },
        ],
      };
    }
  );

  return server;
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

  const baseUrl = getBaseUrl(request);
  const server = createBillPulseMcpServer(baseUrl, userId);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  const response = await transport.handleRequest(request);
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
