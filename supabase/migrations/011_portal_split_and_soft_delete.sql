-- 011_portal_split_and_soft_delete.sql:
-- 1. Allow incomplete OAuth profiles (phone is null or empty) to still choose their initial role
-- 2. Add is_archived column to dishes for safe soft-delete

update public.profiles
set role_set = false
where (phone is null or phone = '');

alter table public.dishes
  add column if not exists is_archived boolean not null default false;
