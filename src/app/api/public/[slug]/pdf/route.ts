import { NextRequest, NextResponse } from "next/server";
import { getInvoiceBySlugAndToken } from "@/lib/db";
import { generateInvoicePdf } from "@/lib/pdf";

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

    const pdfBytes = await generateInvoicePdf(invoice);
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.invoice_number}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate PDF";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
