import { requireAuth } from "@/lib/auth";
import { listInvoices } from "@/lib/db";
import { AnalyticsClient } from "@/components/AnalyticsClient";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const user = await requireAuth();
  const { invoices } = await listInvoices(user.id);
  return (
    <AnalyticsClient
      initialInvoices={invoices}
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
    />
  );
}
