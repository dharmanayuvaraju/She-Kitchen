-- 005_auth_profiles.sql: Sync email, phone, email_verified, phone_verified from auth.users to public.profiles

alter table public.profiles
  add column if not exists email text default '',
  add column if not exists email_verified boolean not null default false,
  add column if not exists phone_verified boolean not null default false;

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
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.email, ''),
    coalesce(nullif(new.phone, ''), new.raw_user_meta_data->>'phone', ''),
    (new.email_confirmed_at is not null),
    (new.phone_confirmed_at is not null),
    coalesce(new.raw_user_meta_data->>'area', ''),
    coalesce(new.raw_user_meta_data->>'pincode', '')
  )
  on conflict (id) do update set
    email = coalesce(excluded.email, public.profiles.email),
    phone = coalesce(nullif(excluded.phone, ''), public.profiles.phone),
    email_verified = excluded.email_verified,
    phone_verified = excluded.phone_verified;

  return new;
end;
$$;

create or replace function public.handle_user_updated()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  update public.profiles
  set
    email = coalesce(new.email, email),
    phone = coalesce(nullif(new.phone, ''), phone),
    email_verified = (new.email_confirmed_at is not null),
    phone_verified = (new.phone_confirmed_at is not null)
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update on auth.users
  for each row execute procedure public.handle_user_updated();
