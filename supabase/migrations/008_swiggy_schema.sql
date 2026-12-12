-- 008_swiggy_schema.sql: Additive Swiggy-style restaurant, menu, address, order history, and inventory tables

-- 1. Extend chefs
alter table public.chefs
  add column if not exists cover_url text default '',
  add column if not exists cuisines text[] default array['Home-cooked']::text[],
  add column if not exists is_open boolean not null default true,
  add column if not exists delivery_fee numeric(10, 2) not null default 30,
  add column if not exists min_order numeric(10, 2) not null default 0,
  add column if not exists prep_time_minutes integer not null default 20,
  add column if not exists price_for_two numeric(10, 2) not null default 250;

-- 2. menu_categories
create table if not exists public.menu_categories (
  id uuid primary key default uuid_generate_v4(),
  chef_id uuid not null references public.chefs(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_menu_categories_chef_id on public.menu_categories(chef_id);

-- 3. Extend dishes
alter table public.dishes
  add column if not exists category_id uuid references public.menu_categories(id) on delete set null,
  add column if not exists stock_count integer not null default 10,
  add column if not exists sold_out boolean not null default false;

update public.dishes
set stock_count = greatest(quantity_available, 0)
where stock_count = 10 and quantity_available <> 10;

-- 4. addresses
create table if not exists public.addresses (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Home',
  line1 text not null,
  area text not null,
  pincode text not null,
  lat double precision default 12.9716,
  lng double precision default 77.5946,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_addresses_customer_id on public.addresses(customer_id);

-- 5. Extend orders
alter table public.orders
  add column if not exists address_line text default '',
  add column if not exists address_area text default '',
  add column if not exists address_pincode text default '',
  add column if not exists delivery_fee numeric(10, 2) not null default 30,
  add column if not exists tax_amount numeric(10, 2) not null default 0,
  add column if not exists payment_method text not null default 'cod' check (payment_method in ('cod', 'demo_upi', 'demo_card')),
  add column if not exists payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed')),
  add column if not exists eta_minutes integer not null default 30,
  add column if not exists delivered_at timestamptz;

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check
  check (status in ('placed', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled', 'rejected'));

-- 6. order_status_history
create table if not exists public.order_status_history (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  note text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_order_status_history_order_id on public.order_status_history(order_id);

-- 7. inventory_log
create table if not exists public.inventory_log (
  id uuid primary key default uuid_generate_v4(),
  dish_id uuid not null references public.dishes(id) on delete cascade,
  chef_id uuid not null references public.chefs(id) on delete cascade,
  delta integer not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_inventory_log_chef_id on public.inventory_log(chef_id);

-- Enable Realtime on order_status_history
alter publication supabase_realtime add table public.order_status_history;

-- 8. RLS on new tables
alter table public.menu_categories enable row level security;
alter table public.addresses enable row level security;
alter table public.order_status_history enable row level security;
alter table public.inventory_log enable row level security;

-- menu_categories: public read for approved chefs, chef manages own, admin all
create policy "menu_categories_select"
  on public.menu_categories for select
  using (
    exists (select 1 from public.chefs c where c.id = menu_categories.chef_id and c.status = 'approved')
    or chef_id = public.current_chef_id()
    or public.is_admin()
  );

create policy "menu_categories_chef_all"
  on public.menu_categories for all
  using (chef_id = public.current_chef_id() or public.is_admin())
  with check (chef_id = public.current_chef_id() or public.is_admin());

-- addresses: customer sees/manages only own, admin sees all
create policy "addresses_customer_own"
  on public.addresses for all
  using (customer_id = auth.uid() or public.is_admin())
  with check (customer_id = auth.uid() or public.is_admin());

-- order_status_history: visible to owning customer, owning chef, admin
create policy "order_status_history_select"
  on public.order_status_history for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id
        and (o.customer_id = auth.uid() or o.chef_id = public.current_chef_id() or public.is_admin())
    )
  );

create policy "order_status_history_insert"
  on public.order_status_history for insert
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id
        and (o.customer_id = auth.uid() or o.chef_id = public.current_chef_id() or public.is_admin())
    )
  );

-- inventory_log: chef sees own, admin sees all
create policy "inventory_log_chef_or_admin"
  on public.inventory_log for all
  using (chef_id = public.current_chef_id() or public.is_admin())
  with check (chef_id = public.current_chef_id() or public.is_admin());
