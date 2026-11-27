# BillPulse

Smart Invoice & Payment Tracker powered by Claude via MCP (Model Context Protocol), with zero AI APIs or AI keys inside the application.

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and create an account at `/signup` (or sign in at `/login`).

## Key Features & Routes

- **Dashboard (`/`)**: Real-time receivables ledger with KPI summary, status filtering (`All`, `Drafts`, `Sent`, `Paid`), search, CSV export, and empty state.
- **Invoice Creation & Editor (`/invoices/new`, `/invoices/[id]`)**: Split-pane invoice builder with live A4 preview, multi-currency support (`USD`, `INR`, `SGD`, `EUR`), tax calculation, line items, and status management.
- **Clients (`/clients`)**: Counterparty directory aggregated from live invoices with pending/collected totals.
- **Analytics (`/analytics`)**: Collection rate, average invoice value, Claude MCP volume, status distribution, and currency breakdown.
- **Public Client Portal (`/i/[slug]?token=...`)**: Token-protected client-facing invoice view with PDF print support and instant payment checkout/link.

## Authentication & Security

- **ActiveGuard**: All workspace pages and `/api/invoices*` endpoints require an HMAC-signed `HttpOnly` session cookie (`billpulse_session`), verified in [src/proxy.ts](src/proxy.ts) and [src/lib/auth.ts](src/lib/auth.ts).
- **Validation & Rate Limiting**: Client- and server-side validation with Zod, constant-time password verification (`scrypt`), and 5-attempt / 15-minute rate limiting on `/api/auth/login` and `/api/auth/signup`.
- **Per-User & Per-Invoice Isolation**: Every invoice is scoped to its owner's `user_id` and protected by a per-invoice `access_token` for public links.

## Database (Optional Supabase)

By default, BillPulse runs with local JSON persistence (`.billpulse-data.json` and `.billpulse-users.json`) with no mock data. To use Supabase PostgreSQL and Supabase Auth:

1. Run [supabase/schema.sql](supabase/schema.sql) in the Supabase SQL Editor.
2. Copy [.env.example](.env.example) to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

## Remote MCP Server (`/api/mcp`)

Use the **Connect Claude** button in the app header to copy your personal workspace MCP URL (`/api/mcp?token=<your_mcp_token>`) and add it in **Claude.ai → Settings → Connectors → Add custom connector**.

### Exposed MCP Tools
- `create_invoice` — Create a draft invoice (`source: CLAUDE`) with line items and tax.
- `list_invoices` — List invoices in your workspace, optionally filtered by `DRAFT | SENT | PAID`.
- `update_invoice_status` — Update status by invoice number or slug.
- `get_receivables_summary` — Aggregated receivables summary grouped by currency.

## Architecture & Use Cases

### Use Case Diagram

```mermaid
flowchart LR
    %% Actors
    Owner((Business Owner))
    Claude((Claude AI<br/>via MCP))
    Client((End Client))

    %% System Boundary
    subgraph System["Smart Invoice & Payment Tracker System"]
        UC1([Connect Claude Workspace])
        UC2([Draft Invoice from Unstructured Input])
        UC3([Review & Edit Line Items / Tax])
        UC4([Change Status: Draft → Sent → Paid])
        UC5([Query Unpaid Invoices & Summary])
        UC6([Share Public Invoice Link])
        UC7([View Live Branded Invoice])
        UC8([Download PDF / Pay via Link])
    end

    %% Owner relationships
    Owner --> UC1
    Owner --> UC3
    Owner --> UC4
    Owner --> UC6

    %% Claude relationships
    Claude --> UC2
    Claude --> UC4
    Claude --> UC5

    %% Client relationships
    Client --> UC7
    Client --> UC8

    %% Trigger link
    Owner -. "Prompts" .-> Claude
```

### System Architecture & Data Flow

```mermaid
flowchart LR
    %% Actors
    User([Business Owner])
    Client([End Client])

    %% External AI Layer (Paid by User)
    subgraph External_AI["Customer's Claude Plan (Zero AI Cost to You)"]
        Claude[Claude AI<br/>Parses chats, receipts, notes]
    end

    %% Your App Boundary (Zero AI Inside)
    subgraph Your_App["Your Next.js App on Vercel (No AI Keys)"]
        MCP["/api/mcp<br/>(Remote MCP Server)"]
        REST["/api/invoices<br/>(Internal REST API)"]
        UI["Dashboard & Editor UI<br/>(/ and /invoices/[id])"]
        Public["Public Invoice View<br/>(/i/[slug])"]
    end

    %% Database
    DB[(Supabase PostgreSQL<br/>invoices & invoice_items)]

    %% Flow 1: Claude to App
    User -- "1. Pastes messy chat / receipt photo" --> Claude
    Claude -- "2. Calls create_invoice(JSON)<br/>via Streamable HTTP" --> MCP
    MCP -- "3. Validates (Zod) & Inserts DRAFT" --> DB
    MCP -- "4. Returns Edit URL & Public URL" --> Claude

    %% Flow 2: Human Review & Edit
    User -- "5. Opens Dashboard / Editor" --> UI
    UI -- "6. GET / PATCH invoice & line items" --> REST
    REST <--> DB

    %% Flow 3: Client Delivery
    User -. "7. Shares /i/[slug] link" .-> Client
    Client -- "8. Opens live invoice" --> Public
    Public -- "9. Fetches read-only invoice" --> DB
    Client -- "10. Downloads PDF / Clicks Pay Now" --> Public
```
