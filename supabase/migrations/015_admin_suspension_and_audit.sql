-- 015_admin_suspension_and_audit.sql:
-- 1. Add super_admin, disabled_reason/at on profiles
-- 2. Add 'suspended' status + suspended_reason/at/by on chefs
-- 3. Create admin_audit_log with admin-only read RLS
-- 4. Update RLS so disabled profiles (is_disabled = true) cannot write anything

alter table public.profiles
  add column if not exists is_super_admin boolean not null default false,
  add column if not exists disabled_reason text not null default '',
  add column if not exists disabled_at timestamptz;

-- Set super admin from Postgres setting app.super_admin_email if configured (never hardcoded)
do $$
declare
  v_super_email text := nullif(trim(coalesce(current_setting('app.super_admin_email', true), '')), '');
begin
  if v_super_email is not null then
    update public.profiles
    set is_super_admin = true,
        role = 'admin',
        role_set = true
    where lower(email) = lower(v_super_email);
  end if;
end $$;

-- Allow 'suspended' in chefs.status check
alter table public.chefs drop constraint if exists chefs_status_check;
alter table public.chefs
  add constraint chefs_status_check
  check (status in ('pending', 'approved', 'rejected', 'suspended'));

alter table public.chefs
  add column if not exists suspended_reason text not null default '',
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references public.profiles(id) on delete set null;

-- Admin audit log
create table if not exists public.admin_audit_log (
  id uuid primary key default uuid_generate_v4(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_log_created_at on public.admin_audit_log(created_at desc);

alter table public.admin_audit_log enable row level security;

drop policy if exists "admin_audit_log_select_admin" on public.admin_audit_log;
create policy "admin_audit_log_select_admin"
  on public.admin_audit_log for select
  using (public.is_admin());

-- Helper: true only when the current user is not disabled
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_disabled = false
  );
$$;

-- Enforce is_disabled = false on write policies across profiles, chefs, dishes, orders, ratings, storage
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using ((id = auth.uid() and public.is_active_user()) or public.is_admin())
  with check (
    (
      id = auth.uid()
      and public.is_active_user()
      and role = (select role from public.profiles where id = auth.uid())
      and is_disabled = (select is_disabled from public.profiles where id = auth.uid())
      and is_super_admin = (select is_super_admin from public.profiles where id = auth.uid())
    )
    or public.is_admin()
  );

drop policy if exists "chefs_insert_own" on public.chefs;
create policy "chefs_insert_own"
  on public.chefs for insert
  with check (profile_id = auth.uid() and public.is_active_user());

drop policy if exists "chefs_update_own_or_admin" on public.chefs;
create policy "chefs_update_own_or_admin"
  on public.chefs for update
  using ((profile_id = auth.uid() and public.is_active_user()) or public.is_admin());

drop policy if exists "dishes_insert_own_chef" on public.dishes;
create policy "dishes_insert_own_chef"
  on public.dishes for insert
  with check (chef_id = public.current_chef_id() and public.is_active_user());

drop policy if exists "dishes_update_own_chef" on public.dishes;
create policy "dishes_update_own_chef"
  on public.dishes for update
  using ((chef_id = public.current_chef_id() and public.is_active_user()) or public.is_admin());

drop policy if exists "dishes_delete_own_chef" on public.dishes;
create policy "dishes_delete_own_chef"
  on public.dishes for delete
  using ((chef_id = public.current_chef_id() and public.is_active_user()) or public.is_admin());

drop policy if exists "orders_insert_customer" on public.orders;
create policy "orders_insert_customer"
  on public.orders for insert
  with check (customer_id = auth.uid() and public.is_active_user());

drop policy if exists "orders_update_chef_customer_admin" on public.orders;
create policy "orders_update_chef_customer_admin"
  on public.orders for update
  using (
    ((customer_id = auth.uid() or chef_id = public.current_chef_id()) and public.is_active_user())
    or public.is_admin()
  );

drop policy if exists "ratings_insert_customer" on public.ratings;
create policy "ratings_insert_customer"
  on public.ratings for insert
  with check (
    customer_id = auth.uid()
    and public.is_active_user()
    and exists (
      select 1 from public.orders o
      where o.id = ratings.order_id
        and o.customer_id = auth.uid()
        and o.status = 'delivered'
    )
  );

drop policy if exists "dish_photos_chef_insert" on storage.objects;
create policy "dish_photos_chef_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'dish-photos'
    and public.is_active_user()
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

drop policy if exists "dish_photos_chef_update" on storage.objects;
create policy "dish_photos_chef_update"
  on storage.objects for update
  using (
    bucket_id = 'dish-photos'
    and public.is_active_user()
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

drop policy if exists "dish_photos_chef_delete" on storage.objects;
create policy "dish_photos_chef_delete"
  on storage.objects for delete
  using (
    bucket_id = 'dish-photos'
    and public.is_active_user()
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

drop policy if exists "verification_docs_storage_insert" on storage.objects;
create policy "verification_docs_storage_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'verification-docs'
    and public.is_active_user()
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

drop policy if exists "verification_docs_storage_delete" on storage.objects;
create policy "verification_docs_storage_delete"
  on storage.objects for delete
  using (
    bucket_id = 'verification-docs'
    and (
      ((storage.foldername(name))[1] = public.current_chef_id()::text and public.is_active_user())
      or public.is_admin()
    )
  );
