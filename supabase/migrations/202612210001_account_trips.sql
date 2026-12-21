create index tirpin_trip_members_user_id_idx on public.tirpin_trip_members (user_id);

create function public.tirpin_list_trips() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    public.tirpin_read_trip(trip.id) || jsonb_build_object(
      'local_key', case when trip.owner_id = auth.uid() then trip.local_trip_id end
    ) order by membership.joined_at desc, trip.id
  ), '[]'::jsonb)
  from public.tirpin_trip_members as membership
  join public.tirpin_shared_trips as trip on trip.id = membership.trip_id
  where membership.user_id = auth.uid();
$$;

create function public.tirpin_remove_trip(trip_key uuid, local_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  target_id uuid;
  owner uuid;
begin
  if viewer is null then raise exception 'Login required' using errcode = '42501'; end if;

  select trip.id, trip.owner_id into target_id, owner
  from public.tirpin_shared_trips as trip
  where (trip_key is null and trip.owner_id = viewer and trip.local_trip_id = local_key)
    or (trip.id = trip_key and exists (
      select 1 from public.tirpin_trip_members as membership
      where membership.trip_id = trip.id and membership.user_id = viewer
    ))
  for update of trip;

  if target_id is null then return; end if;
  if owner = viewer then
    delete from public.tirpin_shared_trips where id = target_id;
  else
    delete from public.tirpin_trip_members where trip_id = target_id and user_id = viewer;
    update public.tirpin_shared_trips set invite_code = gen_random_uuid() where id = target_id;
  end if;
end;
$$;

revoke all on function public.tirpin_list_trips() from public, anon;
revoke all on function public.tirpin_remove_trip(uuid, text) from public, anon;
grant execute on function public.tirpin_list_trips() to authenticated;
grant execute on function public.tirpin_remove_trip(uuid, text) to authenticated;
