alter table public.kesar_people add column avatar_path text
  check(avatar_path is null or (split_part(avatar_path,'/',1)=user_id::text and avatar_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}$'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('people-photos','people-photos',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy "Members upload own profile photos" on storage.objects for insert to authenticated with check(
  bucket_id='people-photos' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy "Profile visibility applies to photos" on storage.objects for select to authenticated using(
  bucket_id='people-photos' and ((storage.foldername(name))[1]=auth.uid()::text
    or exists(select 1 from public.kesar_people p where p.avatar_path=name))
);
create policy "Members remove own profile photos" on storage.objects for delete to authenticated using(
  bucket_id='people-photos' and (storage.foldername(name))[1]=auth.uid()::text
);
