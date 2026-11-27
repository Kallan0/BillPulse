-- BillPulse PostgreSQL / Supabase Schema
-- Run this in the Supabase SQL Editor to initialize tables.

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

-- Indexes for fast lookups
create index if not exists idx_invoices_user_id on invoices(user_id);
create index if not exists idx_invoices_slug on invoices(slug);
create index if not exists idx_invoices_status on invoices(status);
create index if not exists idx_invoice_items_invoice_id on invoice_items(invoice_id);
