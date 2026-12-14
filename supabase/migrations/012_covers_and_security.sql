-- 012_covers_and_security.sql:
-- 1. Enforce 5 MB file size limit and allowed MIME types on storage buckets
-- 2. Lock down role_set on existing profiles and revoke client RPC access to set_initial_role

update storage.buckets
set
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'dish-photos';

update storage.buckets
set
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
where id = 'verification-docs';

update public.profiles
set role_set = true
where role is not null and role_set = false;

revoke execute on function public.set_initial_role(text) from authenticated, anon;
