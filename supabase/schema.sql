-- BillPulse PostgreSQL / Supabase Schema
-- Run this in the Supabase SQL Editor to initialize tables.

-- 0. Users Table
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  workspace_name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_users_email on users(email);

-- 1. Invoices Table
create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  access_token text not null,
  slug text unique not null,
  invoice_number text not null,
  client_name text not null,
  client_email text,
  currency text not null default 'INR',
  tax_percent numeric not null default 18,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'SENT', 'PAID')),
  due_date date,
  notes text,
  payment_link text,
  source text not null default 'MANUAL' check (source in ('MANUAL', 'CLAUDE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, invoice_number)
);

-- 2. Invoice Line Items Table
create table if not exists invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  description text not null,
  quantity numeric not null default 1,
  unit_price numeric not null default 0,
  sort_order int not null default 0
);

-- Add columns safely if table was created with an earlier schema
alter table users add column if not exists mcp_connected_at timestamptz;
alter table invoices add column if not exists user_id uuid;
alter table invoices add column if not exists access_token text;
alter table invoices add column if not exists slug text;
alter table invoices add column if not exists invoice_number text;
alter table invoices add column if not exists client_name text;
alter table invoices add column if not exists client_email text;
alter table invoices add column if not exists currency text default 'INR';
alter table invoices add column if not exists tax_percent numeric default 18;
alter table invoices add column if not exists status text default 'DRAFT';
alter table invoices add column if not exists due_date date;
alter table invoices add column if not exists notes text;
alter table invoices add column if not exists payment_link text;
alter table invoices add column if not exists source text default 'MANUAL';
alter table invoices add column if not exists created_at timestamptz default now();
alter table invoices add column if not exists updated_at timestamptz default now();

alter table invoices add column if not exists tds_percent numeric default 0;
alter table invoices add column if not exists client_gstin text;

alter table invoice_items add column if not exists invoice_id uuid references invoices(id) on delete cascade;
alter table invoice_items add column if not exists description text;
alter table invoice_items add column if not exists quantity numeric default 1;
alter table invoice_items add column if not exists unit_price numeric default 0;
alter table invoice_items add column if not exists sort_order int default 0;

-- 3. Expenses Table (Personal CA)
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  vendor text not null,
  description text,
  amount numeric not null default 0,
  gst_amount numeric not null default 0,
  currency text not null default 'INR',
  category text not null default 'Operations',
  expense_date date not null default current_date,
  source text not null default 'MANUAL' check (source in ('MANUAL', 'CLAUDE')),
  created_at timestamptz not null default now()
);

create index if not exists idx_expenses_user_id on expenses(user_id);

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';

-- Indexes for fast lookups
create index if not exists idx_invoices_user_id on invoices(user_id);
create index if not exists idx_invoices_slug on invoices(slug);
create index if not exists idx_invoices_status on invoices(status);
create index if not exists idx_invoice_items_invoice_id on invoice_items(invoice_id);
