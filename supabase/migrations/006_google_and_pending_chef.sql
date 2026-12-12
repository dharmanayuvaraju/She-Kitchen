-- 006_google_and_pending_chef.sql:
-- 1. Preserve existing role on conflict (Google linking)
-- 2. Prevent pending/rejected chefs from inserting dishes at RLS level

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data->>'role', 'customer');
  if requested_role not in ('customer', 'chef') then
    requested_role := 'customer';
  end if;

  insert into public.profiles (
    id, role, full_name, email, phone, email_verified, phone_verified, area, pincode
  )
  values (
    new.id,
    requested_role,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    (new.email_confirmed_at is not null),
    false,
    coalesce(new.raw_user_meta_data->>'area', ''),
    coalesce(new.raw_user_meta_data->>'pincode', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop policy if exists "dishes_insert_own_chef" on public.dishes;
create policy "dishes_insert_own_chef"
  on public.dishes for insert
  with check (
    exists (
      select 1 from public.chefs c
      where c.id = dishes.chef_id
        and c.profile_id = auth.uid()
        and c.status = 'approved'
    )
  );
