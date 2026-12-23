import { requireAuth } from "@/lib/auth";
import { listInvoices } from "@/lib/db";
import { ClientsClient } from "@/components/ClientsClient";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const user = await requireAuth();
  const { invoices } = await listInvoices(user.id);
  return (
    <ClientsClient
      initialInvoices={invoices}
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
      mcpConnected={user.mcp_connected}
    />
  );
}
