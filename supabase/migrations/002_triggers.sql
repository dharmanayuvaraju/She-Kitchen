-- 002_triggers.sql: Auth signup profile trigger, rating aggregation, and updated_at triggers

-- 1. Create profile on auth.users insert
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data->>'role', 'customer');
  -- Never allow admin role via public signup
  if requested_role not in ('customer', 'chef') then
    requested_role := 'customer';
  end if;

  insert into public.profiles (id, role, full_name, phone, area, pincode)
  values (
    new.id,
    requested_role,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    coalesce(new.raw_user_meta_data->>'area', ''),
    coalesce(new.raw_user_meta_data->>'pincode', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Recalculate chef rating_avg and rating_count on rating changes
create or replace function public.update_chef_rating_stats()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  target_chef_id uuid;
begin
  target_chef_id := coalesce(new.chef_id, old.chef_id);

  update public.chefs
  set
    rating_avg = coalesce((
      select round(avg(stars)::numeric, 2)
      from public.ratings
      where chef_id = target_chef_id and is_hidden = false
    ), 0.00),
    rating_count = (
      select count(*)
      from public.ratings
      where chef_id = target_chef_id and is_hidden = false
    )
  where id = target_chef_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists on_rating_change on public.ratings;
create trigger on_rating_change
  after insert or update or delete on public.ratings
  for each row execute procedure public.update_chef_rating_stats();

-- 3. Generic updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists set_chefs_updated_at on public.chefs;
create trigger set_chefs_updated_at
  before update on public.chefs
  for each row execute procedure public.set_updated_at();

drop trigger if exists set_dishes_updated_at on public.dishes;
create trigger set_dishes_updated_at
  before update on public.dishes
  for each row execute procedure public.set_updated_at();

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at
  before update on public.orders
  for each row execute procedure public.set_updated_at();
