import { requireAuth } from "@/lib/auth";
import { listExpenses, listInvoices } from "@/lib/db";
import { AnalyticsClient } from "@/components/AnalyticsClient";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const user = await requireAuth();
  const [{ invoices }, { expenses }] = await Promise.all([
    listInvoices(user.id),
    listExpenses(user.id),
  ]);
  return (
    <AnalyticsClient
      initialInvoices={invoices}
      initialExpenses={expenses}
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
      mcpConnected={user.mcp_connected}
    />
  );
}
