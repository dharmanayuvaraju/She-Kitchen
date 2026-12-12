-- 007_set_initial_role.sql: One-time SECURITY DEFINER role assignment for OAuth signups

alter table public.profiles
  add column if not exists role_set boolean not null default false;

create or replace function public.set_initial_role(p_role text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if p_role not in ('customer', 'chef') then
    raise exception 'Invalid role: only customer or chef is allowed';
  end if;

  update public.profiles
  set
    role = p_role,
    role_set = true
  where id = auth.uid()
    and role_set = false;
end;
$$;

grant execute on function public.set_initial_role(text) to authenticated;
