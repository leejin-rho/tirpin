create table public.tirpin_shared_trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  local_trip_id text not null,
  invite_code uuid not null unique default gen_random_uuid(),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and pg_column_size(snapshot) <= 524288),
  version integer not null default 1,
  unique (owner_id, local_trip_id)
);

create table public.tirpin_trip_members (
  trip_id uuid not null references public.tirpin_shared_trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

alter table public.tirpin_shared_trips enable row level security;
alter table public.tirpin_trip_members enable row level security;
revoke all on public.tirpin_shared_trips, public.tirpin_trip_members from anon, authenticated;

create function public.tirpin_read_trip(trip_key uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  viewer uuid := auth.uid();
begin
  if viewer is null then raise exception 'Google login required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'id', t.id, 'version', t.version, 'snapshot', t.snapshot,
    'invite', case when t.owner_id = viewer then t.invite_code end,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''), '여행 멤버'),
        'role', case when m.user_id = t.owner_id then 'owner' else 'member' end,
        'me', m.user_id = viewer
      ) order by m.joined_at)
      from public.tirpin_trip_members m join auth.users u on u.id = m.user_id
      where m.trip_id = t.id
    ), '[]'::jsonb)
  ) into result
  from public.tirpin_shared_trips t
  where t.id = trip_key and exists (
    select 1 from public.tirpin_trip_members m where m.trip_id = t.id and m.user_id = viewer
  );
  if result is null then raise exception 'Shared trip not found' using errcode = '42501'; end if;
  return result;
end;
$$;

create function public.tirpin_create_trip(local_key text, trip_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  created_id uuid;
  viewer uuid := auth.uid();
begin
  if viewer is null then raise exception 'Google login required' using errcode = '42501'; end if;
  if length(local_key) not between 1 and 100 or jsonb_typeof(trip_data -> 'days') is distinct from 'array' then
    raise exception 'Invalid trip' using errcode = '22023';
  end if;
  insert into public.tirpin_shared_trips (owner_id, local_trip_id, snapshot)
  values (viewer, local_key, trip_data)
  on conflict (owner_id, local_trip_id) do update set local_trip_id = excluded.local_trip_id
  returning id into created_id;
  insert into public.tirpin_trip_members (trip_id, user_id) values (created_id, viewer) on conflict do nothing;
  return public.tirpin_read_trip(created_id);
end;
$$;

create function public.tirpin_join_trip(invite_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  joined_id uuid;
  viewer uuid := auth.uid();
begin
  if viewer is null then raise exception 'Google login required' using errcode = '42501'; end if;
  select id into joined_id from public.tirpin_shared_trips where invite_code = invite_key for update;
  if joined_id is null then raise exception 'Invite not found' using errcode = '22023'; end if;
  if not exists (select 1 from public.tirpin_trip_members where trip_id = joined_id and user_id = viewer) then
    if (select count(*) from public.tirpin_trip_members where trip_id = joined_id) >= 2 then
      raise exception 'Trip already has two members' using errcode = '23514';
    end if;
    insert into public.tirpin_trip_members (trip_id, user_id) values (joined_id, viewer);
  end if;
  return public.tirpin_read_trip(joined_id);
end;
$$;

create function public.tirpin_update_trip(trip_key uuid, expected_version integer, trip_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null or not exists (
    select 1 from public.tirpin_trip_members where trip_id = trip_key and user_id = viewer
  ) then raise exception 'Shared trip not found' using errcode = '42501'; end if;
  if jsonb_typeof(trip_data -> 'days') is distinct from 'array' then
    raise exception 'Invalid trip' using errcode = '22023';
  end if;
  update public.tirpin_shared_trips t
  set snapshot = trip_data, version = t.version + 1
  where t.id = trip_key and t.version = expected_version;
  if not found then raise exception 'Trip changed' using errcode = '40001'; end if;
  return public.tirpin_read_trip(trip_key);
end;
$$;

revoke all on function public.tirpin_read_trip(uuid) from public, anon;
revoke all on function public.tirpin_create_trip(text, jsonb) from public, anon;
revoke all on function public.tirpin_join_trip(uuid) from public, anon;
revoke all on function public.tirpin_update_trip(uuid, integer, jsonb) from public, anon;
grant execute on function public.tirpin_read_trip(uuid) to authenticated;
grant execute on function public.tirpin_create_trip(text, jsonb) to authenticated;
grant execute on function public.tirpin_join_trip(uuid) to authenticated;
grant execute on function public.tirpin_update_trip(uuid, integer, jsonb) to authenticated;
