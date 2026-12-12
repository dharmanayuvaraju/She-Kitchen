-- 004_storage.sql: Storage buckets and policies

insert into storage.buckets (id, name, public)
values ('dish-photos', 'dish-photos', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('verification-docs', 'verification-docs', false)
on conflict (id) do update set public = false;

-- dish-photos: public read
create policy "dish_photos_public_read"
  on storage.objects for select
  using (bucket_id = 'dish-photos');

-- dish-photos: write/update/delete only by owning chef (folder name = chef_id)
create policy "dish_photos_chef_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'dish-photos'
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

create policy "dish_photos_chef_update"
  on storage.objects for update
  using (
    bucket_id = 'dish-photos'
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

create policy "dish_photos_chef_delete"
  on storage.objects for delete
  using (
    bucket_id = 'dish-photos'
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

-- verification-docs: private, readable only by owning chef and admins
create policy "verification_docs_storage_select"
  on storage.objects for select
  using (
    bucket_id = 'verification-docs'
    and (
      (storage.foldername(name))[1] = public.current_chef_id()::text
      or public.is_admin()
    )
  );

create policy "verification_docs_storage_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = public.current_chef_id()::text
  );

create policy "verification_docs_storage_delete"
  on storage.objects for delete
  using (
    bucket_id = 'verification-docs'
    and (
      (storage.foldername(name))[1] = public.current_chef_id()::text
      or public.is_admin()
    )
  );
