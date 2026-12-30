begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('vip','vip',false,5242880,array['image/jpeg','image/png','audio/ogg','application/pdf']);
create policy vip_read on storage.objects for select to authenticated
using(bucket_id='vip' and (storage.foldername(name))[1] in (select tenant_id from public.tenants));
create policy vip_create on storage.objects for insert to authenticated
with check(bucket_id='vip' and (storage.foldername(name))[1] in (select tenant_id from public.tenants));
commit;
