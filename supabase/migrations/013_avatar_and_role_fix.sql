-- 013_avatar_and_role_fix.sql:
-- 1. Add avatar_url to profiles and chefs
-- 2. Set role_set = true only where a role was actually chosen (chefs, or customers with phone or orders)
-- 3. Revoke execute on set_initial_role from PUBLIC as well as anon/authenticated

alter table public.profiles
  add column if not exists avatar_url text default '';

alter table public.chefs
  add column if not exists avatar_url text default '';

-- Mark profiles that already chose a role
update public.profiles p
set role_set = true
where p.role in ('chef', 'admin')
   or (p.phone is not null and p.phone <> '')
   or exists (select 1 from public.chefs c where c.profile_id = p.id)
   or exists (select 1 from public.orders o where o.customer_id = p.id);

-- Allow incomplete OAuth signups (no phone, no chef row, no orders) to have role assigned once
update public.profiles p
set role_set = false
where p.role = 'customer'
  and (p.phone is null or p.phone = '')
  and not exists (select 1 from public.chefs c where c.profile_id = p.id)
  and not exists (select 1 from public.orders o where o.customer_id = p.id);

revoke execute on function public.set_initial_role(text) from public, anon, authenticated;
