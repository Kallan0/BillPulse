import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getInvoiceById } from "@/lib/db";
import { InvoiceEditorClient } from "@/components/InvoiceEditorClient";

export const dynamic = "force-dynamic";

export default async function InvoiceEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireAuth();
  const { id } = await params;
  const invoice = await getInvoiceById(id, user.id);
  if (!invoice) {
    notFound();
  }
  return (
    <InvoiceEditorClient
      initialInvoice={invoice}
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
      mcpConnected={user.mcp_connected}
    />
  );
}
