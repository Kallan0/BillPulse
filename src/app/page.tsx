import { requireAuth } from "@/lib/auth";
import { listInvoices } from "@/lib/db";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireAuth();
  const initialData = await listInvoices(user.id);
  return (
    <DashboardClient
      initialData={initialData}
      workspaceName={user.workspace_name}
      mcpToken={user.mcp_token}
    />
  );
}
