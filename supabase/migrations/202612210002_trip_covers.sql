insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tirpin-trip-covers', 'tirpin-trip-covers', false, 20971520, array['image/*']);

create function public.tirpin_has_cover_access(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}$' then
      exists (
        select 1 from public.tirpin_trip_members as membership
        where membership.user_id = auth.uid()
          and membership.trip_id = split_part(object_name, '/', 1)::uuid
      )
    else false
  end;
$$;

revoke all on function public.tirpin_has_cover_access(text) from public, anon;
grant execute on function public.tirpin_has_cover_access(text) to authenticated;

create policy "Trip members can download covers"
on storage.objects for select to authenticated
using (bucket_id = 'tirpin-trip-covers' and public.tirpin_has_cover_access(name));

create policy "Trip members can upload covers"
on storage.objects for insert to authenticated
with check (bucket_id = 'tirpin-trip-covers' and public.tirpin_has_cover_access(name));
