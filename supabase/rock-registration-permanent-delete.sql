create schema if not exists rock_registration_cleanup;
revoke all on schema rock_registration_cleanup from public, anon, authenticated;

create table if not exists rock_registration_cleanup.pending_files (
  storage_path text primary key,
  queued_at timestamptz not null default now()
);
alter table rock_registration_cleanup.pending_files enable row level security;
revoke all on rock_registration_cleanup.pending_files from public, anon, authenticated;

create or replace function rock_registration_cleanup.require_owner()
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null or lower(coalesce(auth.jwt()->>'email','')) <> 'rockesprorts.official@gmail.com' then
    raise exception 'Owner login required' using errcode='42501';
  end if;
end;
$$;

create or replace function rock_registration_cleanup.paths(reg public.rock_esports_registrations)
returns setof text language sql immutable set search_path = '' as $$
  select reg.player_photo_path union
  select reg.team_logo_path union
  select player->>'player_photo_path'
  from jsonb_array_elements(case when jsonb_typeof(reg.classic_players)='array' then reg.classic_players else '[]'::jsonb end) player;
$$;

create or replace function rock_registration_cleanup.candidates(selected_ids uuid[])
returns table(path text, size_bytes numeric)
language sql stable set search_path = '' as $$
  select distinct o.name,
    case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::numeric else 0 end
  from public.rock_esports_registrations r
  cross join lateral rock_registration_cleanup.paths(r) ref(path)
  join storage.objects o on o.bucket_id='rock-player-documents' and o.name=ref.path
  where r.id=any(selected_ids) and r.trashed_at is not null
    and o.name ~ ('^registrations/'||r.id::text||'/(team-logo|player(-[1-4])?-photo)\.[a-z0-9]+$')
    and not exists (
      select 1 from public.rock_esports_registrations other
      cross join lateral rock_registration_cleanup.paths(other) linked(path)
      where not(other.id=any(selected_ids)) and linked.path=o.name
    );
$$;

create or replace function public.rock_registration_purge_preview(registration_ids uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  selected_count int;
  file_count int;
  bytes numeric;
  fingerprint text;
begin
  perform rock_registration_cleanup.require_owner();
  if coalesce(cardinality(registration_ids),0) not between 1 and 100
    or exists(select 1 from unnest(registration_ids) id where id is null) then
    raise exception 'Select between 1 and 100 registrations';
  end if;
  select count(*) into selected_count from public.rock_esports_registrations
    where id=any(registration_ids) and trashed_at is not null;
  if selected_count <> cardinality(registration_ids) then
    raise exception 'The selection changed. Refresh Trash and select again';
  end if;
  select count(*),coalesce(sum(size_bytes),0),
    md5(array_to_string(registration_ids,',')||':'||coalesce(string_agg(path||':'||size_bytes::text,',' order by path),''))
    into file_count,bytes,fingerprint from rock_registration_cleanup.candidates(registration_ids);
  return jsonb_build_object('records',selected_count,'files',file_count,'bytes',bytes,'fingerprint',fingerprint);
end;
$$;

create or replace function public.rock_registration_purge_commit(registration_ids uuid[], expected_fingerprint text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  summary jsonb;
  queued text[];
begin
  perform rock_registration_cleanup.require_owner();
  lock table public.rock_esports_registrations in share row exclusive mode;
  summary := public.rock_registration_purge_preview(registration_ids);
  if expected_fingerprint is distinct from summary->>'fingerprint' then
    raise exception 'The file list changed. Review the selection again';
  end if;
  select coalesce(array_agg(path order by path),'{}') into queued
    from rock_registration_cleanup.candidates(registration_ids);
  insert into rock_registration_cleanup.pending_files(storage_path)
    select unnest(queued) on conflict do nothing;
  delete from public.rock_esports_registrations where id=any(registration_ids) and trashed_at is not null;
  return jsonb_build_object('records',summary->'records','paths',queued);
end;
$$;

create or replace function public.rock_registration_file_queued_for_cleanup(object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and lower(coalesce(auth.jwt()->>'email',''))='rockesprorts.official@gmail.com'
    and exists (select 1 from rock_registration_cleanup.pending_files q where q.storage_path=object_path)
    and not exists (
      select 1 from public.rock_esports_registrations r
      cross join lateral rock_registration_cleanup.paths(r) ref(path) where ref.path=object_path
    );
$$;

drop policy if exists rock_registration_queued_owner_delete on storage.objects;
create policy rock_registration_queued_owner_delete on storage.objects for delete to authenticated
  using (bucket_id='rock-player-documents' and public.rock_registration_file_queued_for_cleanup(name));

create or replace function public.rock_registration_pending_cleanup()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  candidates jsonb;
  remaining integer;
begin
  perform rock_registration_cleanup.require_owner();
  delete from rock_registration_cleanup.pending_files q where not exists
    (select 1 from storage.objects o where o.bucket_id='rock-player-documents' and o.name=q.storage_path);
  select count(*) into remaining from rock_registration_cleanup.pending_files;
  select coalesce(jsonb_agg(storage_path),'[]'::jsonb) into candidates from (
    select storage_path from rock_registration_cleanup.pending_files
    where public.rock_registration_file_queued_for_cleanup(storage_path)
    order by queued_at,storage_path limit 500
  ) batch;
  return jsonb_build_object('paths',candidates,'remaining',remaining);
end;
$$;

revoke execute on function public.rock_registration_purge_preview(uuid[]) from public,anon;
revoke execute on function public.rock_registration_purge_commit(uuid[],text) from public,anon;
revoke execute on function public.rock_registration_file_queued_for_cleanup(text) from public,anon;
revoke execute on function public.rock_registration_pending_cleanup() from public,anon;
grant execute on function public.rock_registration_purge_preview(uuid[]) to authenticated;
grant execute on function public.rock_registration_purge_commit(uuid[],text) to authenticated;
grant execute on function public.rock_registration_file_queued_for_cleanup(text) to authenticated;
grant execute on function public.rock_registration_pending_cleanup() to authenticated;
