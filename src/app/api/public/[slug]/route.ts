import { NextRequest, NextResponse } from "next/server";
import { getInvoiceBySlugAndToken } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const token =
      request.nextUrl.searchParams.get("token") ||
      request.headers.get("x-invoice-token");

    if (!token) {
      return NextResponse.json(
        { error: "Invoice access token is required" },
        { status: 401 }
      );
    }

    const invoice = await getInvoiceBySlugAndToken(slug, token);
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    return NextResponse.json({
      invoice: {
        slug: invoice.slug,
        invoice_number: invoice.invoice_number,
        client_name: invoice.client_name,
        client_email: invoice.client_email,
        currency: invoice.currency,
        tax_percent: invoice.tax_percent,
        status: invoice.status,
        due_date: invoice.due_date,
        notes: invoice.notes,
        payment_link: invoice.payment_link,
        created_at: invoice.created_at,
        items: invoice.items.map((item) => ({
          id: item.id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
        })),
        subtotal: invoice.subtotal,
        tax_amount: invoice.tax_amount,
        grand_total: invoice.grand_total,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch invoice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
