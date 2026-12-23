import { requireAuth } from "@/lib/auth";
import { listExpenses } from "@/lib/db";
import { ExpensesClient } from "@/components/ExpensesClient";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const user = await requireAuth();
  const initialData = await listExpenses(user.id);
  return (
    <ExpensesClient
      initialData={initialData}
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
      mcpConnected={user.mcp_connected}
    />
  );
}
