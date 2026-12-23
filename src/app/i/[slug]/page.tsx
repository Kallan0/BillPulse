import { notFound } from "next/navigation";
import { getInvoiceBySlugAndToken } from "@/lib/db";
import { PublicInvoiceClient } from "@/components/PublicInvoiceClient";

export const dynamic = "force-dynamic";

export default async function PublicInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { slug } = await params;
  const { token } = await searchParams;
  const invoice = await getInvoiceBySlugAndToken(slug, token ?? null);
  if (!invoice) {
    notFound();
  }

  return (
    <PublicInvoiceClient
      accessToken={token ?? ""}
      invoice={{
        slug: invoice.slug,
        invoice_number: invoice.invoice_number,
        client_name: invoice.client_name,
        client_email: invoice.client_email,
        currency: invoice.currency,
        tax_percent: invoice.tax_percent,
        tds_percent: invoice.tds_percent ?? 0,
        status: invoice.status,
        due_date: invoice.due_date,
        notes: invoice.notes,
        payment_link: invoice.payment_link,
        created_at: invoice.created_at,
        items: invoice.items,
        subtotal: invoice.subtotal,
        tax_amount: invoice.tax_amount,
        tds_amount: invoice.tds_amount,
        grand_total: invoice.grand_total,
        net_receivable: invoice.net_receivable,
      }}
    />
  );
}
