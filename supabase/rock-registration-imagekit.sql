create table if not exists public.rock_registration_media_links (
  storage_path text primary key check (storage_path like 'registrations/%'),
  imagekit_file_id text not null unique check (imagekit_file_id ~ '^[a-fA-F0-9]{24}$'),
  imagekit_path text not null unique
    check (imagekit_path ~ '^/rock-registration/[a-f0-9-]{36}\.(jpg|png|webp)$')
);

alter table public.rock_registration_media_links enable row level security;
revoke all on public.rock_registration_media_links from public, anon, authenticated;
grant select on public.rock_registration_media_links to authenticated;

drop policy if exists rock_registration_media_owner_read on public.rock_registration_media_links;
create policy rock_registration_media_owner_read on public.rock_registration_media_links
  for select to authenticated
  using (auth.uid() is not null and lower(coalesce(auth.jwt()->>'email','')) = 'rockesprorts.official@gmail.com');

create schema if not exists rock_registration_upload;
revoke all on schema rock_registration_upload from public, anon, authenticated;
create table if not exists rock_registration_upload.attempts (
  registration_id uuid primary key,
  caller_fingerprint text not null,
  started_at timestamptz not null default now(),
  finished boolean not null default false
);
alter table rock_registration_upload.attempts enable row level security;
grant usage on schema rock_registration_upload to service_role;
grant select, insert, update, delete on rock_registration_upload.attempts to service_role;

create or replace function public.rock_reserve_imagekit_registration(registration jsonb, caller_fingerprint text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  entry public.rock_esports_registrations;
  saved text;
begin
  if caller_fingerprint !~ '^[a-zA-Z0-9_-]{43}$' then return jsonb_build_object('allowed',false); end if;
  entry := jsonb_populate_record(null::public.rock_esports_registrations,registration);
  lock table rock_registration_upload.attempts in share row exclusive mode;
  select r.registration_code into saved from public.rock_esports_registrations r
  where r.id=entry.id and r.registration_code=entry.registration_code
    and exists (select 1 from public.rock_registration_media_links f where f.storage_path=r.player_photo_path);
  if saved is not null then return jsonb_build_object('saved',saved); end if;
  if not exists (select 1 from public.rock_esports_tournament_settings s where s.id=1
    and s.is_open and entry.tournament_type=any(s.active_types)
    and entry.event_title=coalesce(nullif(s.event_title,''),'ROCK ESPORTS TOURNAMENT')
    and (s.registration_opens_at is null or s.registration_opens_at<=now())
    and (s.registration_closes_at is null or s.registration_closes_at>now())) then
    raise exception 'Registration window is closed or tournament changed' using errcode='23514';
  end if;
  delete from rock_registration_upload.attempts where started_at<now()-interval '10 minutes';
  if exists (select 1 from rock_registration_upload.attempts a where a.registration_id=entry.id and not a.finished)
    or (select count(*) from rock_registration_upload.attempts a where a.caller_fingerprint=rock_reserve_imagekit_registration.caller_fingerprint)>=12
    or (select count(*) from rock_registration_upload.attempts)>=120 then
    return jsonb_build_object('allowed',false);
  end if;
  insert into rock_registration_upload.attempts values (entry.id,caller_fingerprint,now(),false)
    on conflict (registration_id) do update set started_at=excluded.started_at, finished=false;
  return jsonb_build_object('allowed',true);
end;
$$;

create or replace function public.rock_release_imagekit_registration(registration_id uuid)
returns void language sql security invoker set search_path = '' as $$
  update rock_registration_upload.attempts set finished=true where registration_id=$1;
$$;
revoke all on function public.rock_reserve_imagekit_registration(jsonb,text),public.rock_release_imagekit_registration(uuid)
  from public,anon,authenticated;
grant execute on function public.rock_reserve_imagekit_registration(jsonb,text),public.rock_release_imagekit_registration(uuid)
  to service_role;

-- The upload service calls this after verifying every private ImageKit file.
-- Save the registration and its file references in one transaction.
create or replace function public.rock_save_imagekit_registration(registration jsonb, media jsonb)
returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  entry public.rock_esports_registrations;
  config public.rock_esports_tournament_settings;
  expected_paths text[];
  supplied_paths text[];
begin
  entry := jsonb_populate_record(null::public.rock_esports_registrations, registration);
  select * into config from public.rock_esports_tournament_settings where id=1;
  if config.is_open is distinct from true
    or coalesce(entry.tournament_type=any(config.active_types),false) is not true
    or entry.event_title is distinct from coalesce(nullif(config.event_title,''),'ROCK ESPORTS TOURNAMENT')
    or config.registration_opens_at>now()
    or config.registration_closes_at<=now() then
    raise exception 'Registration window is closed or tournament changed' using errcode='23514';
  end if;
  entry.classic_players := coalesce(entry.classic_players,'[]'::jsonb);
  select array_agg(distinct path order by path) into expected_paths
  from (
    select entry.team_logo_path as path
    union all select entry.player_photo_path
    union all select p->>'player_photo_path' from jsonb_array_elements(entry.classic_players) p
  ) paths;
  select array_agg(f.storage_path order by f.storage_path) into supplied_paths
  from jsonb_populate_recordset(null::public.rock_registration_media_links,media) f;
  if entry.id is null or expected_paths is distinct from supplied_paths
    or cardinality(expected_paths)<>(case when entry.tournament_type='CLASSIC' then 5 else 2 end)
    or exists (select 1 from unnest(expected_paths) p
      where p is null or p !~ ('^registrations/'||entry.id::text||'/(team-logo|player(-[1-4])?-photo)\.(jpg|png|webp)$')) then
    raise exception 'Registration file references do not match' using errcode='23514';
  end if;
  insert into public.rock_esports_registrations (
    id, registration_code, tournament_type, event_title, team_name, real_full_name,
    phone_number, email, country, pubg_player_name, pubg_uid, player_photo_path,
    team_logo_path, suggestion, status, classic_players
  ) values (
    entry.id, entry.registration_code, entry.tournament_type, entry.event_title,
    entry.team_name, entry.real_full_name, entry.phone_number, entry.email,
    entry.country, entry.pubg_player_name, entry.pubg_uid, entry.player_photo_path,
    entry.team_logo_path, entry.suggestion, 'Pending', entry.classic_players
  );
  insert into public.rock_registration_media_links (storage_path,imagekit_file_id,imagekit_path)
  select f.storage_path,f.imagekit_file_id,f.imagekit_path
  from jsonb_populate_recordset(null::public.rock_registration_media_links,media) f;
  perform public.rock_release_imagekit_registration(entry.id);
  return entry.registration_code;
end;
$$;

revoke all on function public.rock_save_imagekit_registration(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.rock_save_imagekit_registration(jsonb,jsonb) to service_role;
grant select, insert on public.rock_registration_media_links to service_role;

create table if not exists rock_registration_upload.pending_imagekit_cleanup (
  imagekit_file_id text primary key,
  imagekit_path text not null,
  storage_path text not null unique
);
alter table rock_registration_upload.pending_imagekit_cleanup enable row level security;
grant select, insert, delete on rock_registration_upload.pending_imagekit_cleanup to service_role;

create or replace function rock_registration_upload.queue_deleted_images()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into rock_registration_upload.pending_imagekit_cleanup
    select f.imagekit_file_id,f.imagekit_path,f.storage_path
    from public.rock_registration_media_links f
    where f.storage_path like 'registrations/'||old.id::text||'/%'
      and f.storage_path in (select rock_registration_cleanup.paths(old))
      and not exists (select 1 from public.rock_esports_registrations r
        cross join lateral rock_registration_cleanup.paths(r) p(path) where p.path=f.storage_path)
    on conflict do nothing;
  return old;
end;
$$;
revoke execute on function rock_registration_upload.queue_deleted_images() from public,anon,authenticated;
drop trigger if exists rock_queue_deleted_images on public.rock_esports_registrations;
create trigger rock_queue_deleted_images after delete on public.rock_esports_registrations
  for each row execute function rock_registration_upload.queue_deleted_images();

create or replace function public.rock_registration_imagekit_cleanup(completed_file_id text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  completed_path text;
begin
  if completed_file_id is not null then
    delete from rock_registration_upload.pending_imagekit_cleanup where imagekit_file_id=completed_file_id
      returning storage_path into completed_path;
    delete from public.rock_registration_media_links where storage_path=completed_path and imagekit_file_id=completed_file_id;
  end if;
  return (select coalesce(jsonb_agg(q),'[]'::jsonb) from (
    select c.* from rock_registration_upload.pending_imagekit_cleanup c
    where not exists (select 1 from public.rock_esports_registrations r
      cross join lateral rock_registration_cleanup.paths(r) ref(path) where ref.path=c.storage_path)
    order by c.storage_path limit 20
  ) q);
end;
$$;
revoke all on function public.rock_registration_imagekit_cleanup(text) from public,anon,authenticated;
grant execute on function public.rock_registration_imagekit_cleanup(text) to service_role;
grant delete on public.rock_registration_media_links to service_role;
grant usage on schema rock_registration_cleanup to service_role;
