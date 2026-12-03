-- Família do Pudim — Initial PostgreSQL / Supabase Schema
-- Covers all 14 core tables for Catálogo Online, Encomendas de Natal, PDV, Caixa, NFC-e & Relatórios
-- Intentionally omits stock/inventory control per client requirement.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Helper functions & triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. store_settings (singleton)
-- ---------------------------------------------------------------------------
create table if not exists public.store_settings (
  id uuid primary key default gen_random_uuid(),
  store_name text not null default 'Família do Pudim',
  legal_name text not null default 'Familia do Pudim',
  cnpj text not null default '44.182.085/0001-41',
  ie text not null default '12980256',
  address text not null default 'Rua São Sebastião, 121 - loja - Monte Castelo, Volta Redonda - RJ, 27253-160',
  phone text not null default '(24) 98119-6699',
  whatsapp text not null default '5524981196699',
  instagram_handle text not null default '@familia_dopudim',
  instagram_url text not null default 'https://www.instagram.com/familia_dopudim/',
  opening_hours_json jsonb not null default '{
    "dom": {"open": "12:45", "close": "17:00"},
    "seg": {"open": "12:50", "close": "21:45"},
    "ter": {"open": "12:45", "close": "21:45"},
    "qua": {"open": "12:50", "close": "21:45"},
    "qui": {"open": "12:50", "close": "21:45"},
    "sex": {"open": "12:50", "close": "21:45"},
    "sab": {"open": "12:49", "close": "21:45"}
  }'::jsonb,
  min_order_value numeric(10,2) not null default 20.00,
  pix_key text not null default '44.182.085/0001-41',
  pix_receiver_name text not null default 'Familia do Pudim',
  fiscal_provider text not null default 'nuvemfiscal',
  fiscal_env text not null default 'homologacao' check (fiscal_env in ('homologacao', 'producao')),
  is_open_override boolean,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_store_settings_updated_at
  before update on public.store_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. profiles (RBAC operators linked to auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null check (role in ('admin', 'operator')) default 'operator',
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
      and p.role in ('admin', 'operator')
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
      and p.role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. categories
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. products (no stock columns by design)
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  pdv_code text not null default '',
  name text not null,
  description text not null default '',
  image_url text not null default '',
  unit text not null default 'UN' check (unit in ('UN', 'KG', 'L')),
  cost_price numeric(10,2) not null default 0,
  sale_price numeric(10,2) not null default 0,
  is_active boolean not null default true,
  show_in_pdv boolean not null default true,
  show_online boolean not null default true,
  allow_scheduling boolean not null default false,
  ncm text not null default '19059090',
  cfop text not null default '5102',
  csosn text not null default '102',
  cest text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_products_pdv_code on public.products (pdv_code);
create index if not exists idx_products_category_id on public.products (category_id);

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. addon_groups & 6. addon_items
-- ---------------------------------------------------------------------------
create table if not exists public.addon_groups (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  min_select integer not null default 0,
  max_select integer not null default 1,
  required boolean not null default false,
  sort_order integer not null default 0
);

create table if not exists public.addon_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.addon_groups(id) on delete cascade,
  name text not null,
  price numeric(10,2) not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0
);

-- ---------------------------------------------------------------------------
-- 7. delivery_distance_tiers & 8. delivery_neighborhoods
-- ---------------------------------------------------------------------------
create table if not exists public.delivery_distance_tiers (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  min_km numeric(6,2) not null,
  max_km numeric(6,2) not null,
  fee numeric(10,2) not null,
  estimated_minutes integer not null default 45,
  active boolean not null default true
);

create table if not exists public.delivery_neighborhoods (
  id uuid primary key default gen_random_uuid(),
  neighborhood text not null,
  city text not null default 'Volta Redonda',
  fee numeric(10,2) not null,
  estimated_minutes integer not null default 45,
  active boolean not null default true
);

-- ---------------------------------------------------------------------------
-- 9. scheduling_campaigns (Natal, Páscoa, etc.)
-- ---------------------------------------------------------------------------
create table if not exists public.scheduling_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  active boolean not null default true,
  start_date date not null,
  end_date date not null,
  available_slots_json jsonb not null default '["10:00 - 12:00", "14:00 - 17:00", "18:00 - 20:00"]'::jsonb,
  max_orders_per_day integer,
  deposit_percent integer not null default 50,
  whatsapp_template text not null default 'Olá {cliente}! Sua encomenda {codigo} da Família do Pudim foi AUTORIZADA para {data} ({turno}). Valor total: {total}. Para confirmar, envie o sinal de {sinal} via Pix: {pix}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_scheduling_campaigns_updated_at
  before update on public.scheduling_campaigns
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 10. cash_registers & 11. cash_movements
-- ---------------------------------------------------------------------------
create table if not exists public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  code serial unique,
  opened_by uuid not null references public.profiles(id),
  opened_by_name text not null,
  opened_at timestamptz not null default timezone('utc', now()),
  opening_balance numeric(10,2) not null default 0,
  opening_note text not null default '',
  closed_by uuid references public.profiles(id),
  closed_by_name text,
  closed_at timestamptz,
  expected_balance numeric(10,2),
  reported_balance numeric(10,2),
  status text not null default 'open' check (status in ('open', 'closed'))
);

create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  register_id uuid not null references public.cash_registers(id) on delete cascade,
  order_id uuid,
  type text not null check (type in ('sale', 'supply', 'bleed', 'expense')),
  payment_method text not null default 'dinheiro' check (payment_method in ('dinheiro', 'credito', 'debito', 'pix', 'outros')),
  amount numeric(10,2) not null,
  description text not null default '',
  created_by uuid references public.profiles(id),
  created_by_name text not null default '',
  created_at timestamptz not null default timezone('utc', now())
);

-- ---------------------------------------------------------------------------
-- 12. orders & 13. order_items
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number serial unique,
  public_code text not null unique,
  register_id uuid references public.cash_registers(id),
  origin text not null default 'pdv' check (origin in ('pdv', 'catalog', 'whatsapp', 'ifood', '99food')),
  fulfillment_type text not null default 'counter' check (fulfillment_type in ('counter', 'delivery', 'pickup', 'dine_in', 'scheduled')),
  campaign_id uuid references public.scheduling_campaigns(id),
  scheduled_for timestamptz,
  scheduled_slot text,
  status text not null default 'iniciado' check (status in ('aguardando_autorizacao', 'autorizado', 'recusado', 'iniciado', 'preparando', 'pronto', 'em_rota', 'finalizado', 'cancelado')),
  authorization_status text not null default 'none' check (authorization_status in ('none', 'pending', 'approved', 'rejected')),
  customer_name text not null default '',
  customer_phone text not null default '',
  customer_cpf text not null default '',
  delivery_address_json jsonb,
  delivery_fee numeric(10,2) not null default 0,
  subtotal numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  payment_method text not null default 'dinheiro' check (payment_method in ('dinheiro', 'credito', 'debito', 'pix', 'combinado')),
  change_for numeric(10,2),
  notes text not null default '',
  created_by uuid references public.profiles(id),
  created_by_name text not null default '',
  closed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_public_code on public.orders (public_code);

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  pdv_code text not null default '',
  product_name text not null,
  category_name text not null default '',
  unit_cost numeric(10,2) not null default 0,
  unit_price numeric(10,2) not null,
  quantity numeric(10,3) not null default 1,
  total_price numeric(10,2) not null,
  addons_json jsonb not null default '[]'::jsonb,
  notes text not null default ''
);

-- ---------------------------------------------------------------------------
-- 14. nfce_invoices (SEFAZ-RJ)
-- ---------------------------------------------------------------------------
create table if not exists public.nfce_invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null default 'nuvemfiscal',
  external_id text,
  status text not null default 'pending' check (status in ('pending', 'authorized', 'rejected', 'canceled')),
  number text,
  series text,
  access_key text,
  protocol text,
  qrcode_url text,
  xml_url text,
  danfe_url text,
  cpf_nota text,
  issued_at timestamptz,
  error_message text,
  created_at timestamptz not null default timezone('utc', now())
);

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ---------------------------------------------------------------------------
alter table public.store_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.addon_groups enable row level security;
alter table public.addon_items enable row level security;
alter table public.delivery_distance_tiers enable row level security;
alter table public.delivery_neighborhoods enable row level security;
alter table public.scheduling_campaigns enable row level security;
alter table public.cash_registers enable row level security;
alter table public.cash_movements enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.nfce_invoices enable row level security;

-- Public reads (catalog, active campaigns, freight rules, store info)
create policy "Public read store_settings" on public.store_settings for select using (true);
create policy "Admin update store_settings" on public.store_settings for all using (public.is_admin());

create policy "Staff read profiles" on public.profiles for select using (public.is_staff());
create policy "Admin manage profiles" on public.profiles for all using (public.is_admin());

create policy "Public read active categories" on public.categories for select using (active = true or public.is_staff());
create policy "Admin manage categories" on public.categories for all using (public.is_admin());

create policy "Public read active products" on public.products for select using ((is_active = true and show_online = true) or public.is_staff());
create policy "Admin manage products" on public.products for insert with check (public.is_admin());
create policy "Staff toggle or admin update products" on public.products for update using (public.is_staff());
create policy "Admin delete products" on public.products for delete using (public.is_admin());

create policy "Public read addon_groups" on public.addon_groups for select using (true);
create policy "Admin manage addon_groups" on public.addon_groups for all using (public.is_admin());

create policy "Public read addon_items" on public.addon_items for select using (is_active = true or public.is_staff());
create policy "Admin manage addon_items" on public.addon_items for all using (public.is_admin());

create policy "Public read delivery_distance_tiers" on public.delivery_distance_tiers for select using (active = true or public.is_staff());
create policy "Admin manage delivery_distance_tiers" on public.delivery_distance_tiers for all using (public.is_admin());

create policy "Public read delivery_neighborhoods" on public.delivery_neighborhoods for select using (active = true or public.is_staff());
create policy "Admin manage delivery_neighborhoods" on public.delivery_neighborhoods for all using (public.is_admin());

create policy "Public read scheduling_campaigns" on public.scheduling_campaigns for select using (active = true or public.is_staff());
create policy "Admin manage scheduling_campaigns" on public.scheduling_campaigns for all using (public.is_admin());

-- Operational tables (Staff)
create policy "Staff manage cash_registers" on public.cash_registers for all using (public.is_staff());
create policy "Staff manage cash_movements" on public.cash_movements for all using (public.is_staff());
create policy "Staff manage orders" on public.orders for all using (public.is_staff());
create policy "Public create online orders" on public.orders for insert with check (origin = 'catalog');
create policy "Staff manage order_items" on public.order_items for all using (public.is_staff());
create policy "Public insert online order_items" on public.order_items for insert with check (true);
create policy "Staff manage nfce_invoices" on public.nfce_invoices for all using (public.is_staff());

-- ---------------------------------------------------------------------------
-- Realtime publication
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.orders, public.products, public.cash_registers;
