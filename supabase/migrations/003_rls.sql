-- 003_rls.sql: Row Level Security policies for all tables

alter table public.profiles enable row level security;
alter table public.chefs enable row level security;
alter table public.dishes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.ratings enable row level security;
alter table public.verification_docs enable row level security;

-- Helper functions
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_disabled = false
  );
$$;

create or replace function public.current_chef_id()
returns uuid
language sql
stable
security definer set search_path = public
as $$
  select id from public.chefs where profile_id = auth.uid() limit 1;
$$;

-- PROFILES
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (id = auth.uid() or public.is_admin());

create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (
    (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()))
    or public.is_admin()
  );

-- CHEFS
-- Customers see only approved chefs; owning chef sees their own kitchen; admin sees all
create policy "chefs_select_policy"
  on public.chefs for select
  using (
    status = 'approved'
    or profile_id = auth.uid()
    or public.is_admin()
  );

create policy "chefs_insert_own"
  on public.chefs for insert
  with check (profile_id = auth.uid());

create policy "chefs_update_own_or_admin"
  on public.chefs for update
  using (profile_id = auth.uid() or public.is_admin());

-- DISHES
-- Customers see available dishes of approved chefs; owning chef sees all their dishes; admin sees all
create policy "dishes_select_policy"
  on public.dishes for select
  using (
    (
      is_available = true
      and exists (
        select 1 from public.chefs c
        where c.id = dishes.chef_id and c.status = 'approved'
      )
    )
    or chef_id = public.current_chef_id()
    or public.is_admin()
  );

create policy "dishes_insert_own_chef"
  on public.dishes for insert
  with check (chef_id = public.current_chef_id());

create policy "dishes_update_own_chef"
  on public.dishes for update
  using (chef_id = public.current_chef_id() or public.is_admin());

create policy "dishes_delete_own_chef"
  on public.dishes for delete
  using (chef_id = public.current_chef_id() or public.is_admin());

-- ORDERS
-- Visible to customer who placed them, chef they belong to, and admin
create policy "orders_select_policy"
  on public.orders for select
  using (
    customer_id = auth.uid()
    or chef_id = public.current_chef_id()
    or public.is_admin()
  );

create policy "orders_insert_customer"
  on public.orders for insert
  with check (customer_id = auth.uid());

create policy "orders_update_chef_customer_admin"
  on public.orders for update
  using (
    customer_id = auth.uid()
    or chef_id = public.current_chef_id()
    or public.is_admin()
  );

-- ORDER ITEMS
create policy "order_items_select_policy"
  on public.order_items for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (o.customer_id = auth.uid() or o.chef_id = public.current_chef_id() or public.is_admin())
    )
  );

create policy "order_items_insert_customer"
  on public.order_items for insert
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.customer_id = auth.uid()
    )
  );

-- RATINGS
-- Publicly readable (unless hidden by admin, though admin can still see)
create policy "ratings_select_public"
  on public.ratings for select
  using (is_hidden = false or public.is_admin());

-- Insertable only by the customer who owns that delivered order, one per order (enforced by unique constraint + RLS)
create policy "ratings_insert_delivered_order_owner"
  on public.ratings for insert
  with check (
    customer_id = auth.uid()
    and exists (
      select 1 from public.orders o
      where o.id = ratings.order_id
        and o.customer_id = auth.uid()
        and o.status = 'delivered'
    )
  );

create policy "ratings_update_admin"
  on public.ratings for update
  using (public.is_admin());

-- VERIFICATION DOCS
-- Readable only by owning chef and admins
create policy "verification_docs_select_policy"
  on public.verification_docs for select
  using (
    chef_id = public.current_chef_id()
    or public.is_admin()
  );

create policy "verification_docs_insert_own_chef"
  on public.verification_docs for insert
  with check (chef_id = public.current_chef_id());

create policy "verification_docs_delete_own_chef"
  on public.verification_docs for delete
  using (chef_id = public.current_chef_id() or public.is_admin());
