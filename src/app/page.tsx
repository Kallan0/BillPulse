import { requireAuth } from "@/lib/auth";
import { listExpenses, listInvoices } from "@/lib/db";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireAuth();
  const [initialData, initialExpenses] = await Promise.all([
    listInvoices(user.id),
    listExpenses(user.id),
  ]);
  return (
    <DashboardClient
      initialData={initialData}
      initialExpenses={initialExpenses.expenses}
      userId={user.id}
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
      mcpConnected={user.mcp_connected}
    />
  );
}
