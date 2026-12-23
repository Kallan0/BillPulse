import { requireAuth } from "@/lib/auth";
import { InvoiceEditorClient } from "@/components/InvoiceEditorClient";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  const user = await requireAuth();
  const { client } = await searchParams;
  const today = new Date();
  const due = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

  return (
    <InvoiceEditorClient
      isNew
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
      mcpConnected={user.mcp_connected}
      initialInvoice={{
        id: "new",
        user_id: user.id,
        access_token: "",
        slug: "",
        invoice_number: "NEW-DRAFT",
        client_name: client ?? "",
        client_email: "",
        currency: "INR",
        tax_percent: 0,
        tds_percent: 0,
        status: "DRAFT",
        due_date: due.toISOString().slice(0, 10),
        notes: "Payment due within 14 days. Thank you for your partnership.",
        payment_link: "",
        source: "MANUAL",
        created_at: today.toISOString(),
        updated_at: today.toISOString(),
        items: [
          {
            id: "new-item-1",
            invoice_id: "new",
            description: "",
            quantity: 1,
            unit_price: 0,
            sort_order: 0,
          },
        ],
        subtotal: 0,
        tax_amount: 0,
        tds_amount: 0,
        grand_total: 0,
        net_receivable: 0,
      }}
    />
  );
}
