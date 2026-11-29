alter table public.rock_esports_registrations
  add column if not exists trashed_at timestamptz;

drop policy if exists rock_registrations_insert_active on public.rock_esports_registrations;
create policy rock_registrations_insert_active on public.rock_esports_registrations
  as restrictive for insert to anon, authenticated
  with check (trashed_at is null);

create or replace function public.rock_set_registrations_trashed(registration_ids uuid[], move_to_trash boolean)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  changed integer;
begin
  if auth.uid() is null or lower(coalesce(auth.jwt()->>'email', '')) <> 'rockesprorts.official@gmail.com' then
    raise exception 'Owner login required' using errcode = '42501';
  end if;

  if coalesce(cardinality(registration_ids), 0) = 0 or move_to_trash is null then
    raise exception 'Select registrations first' using errcode = '22023';
  end if;

  update public.rock_esports_registrations
  set trashed_at = case when move_to_trash then now() else null end
  where id = any(registration_ids)
    and (trashed_at is null) = move_to_trash;

  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke execute on function public.rock_set_registrations_trashed(uuid[], boolean) from public, anon;
grant execute on function public.rock_set_registrations_trashed(uuid[], boolean) to authenticated;
