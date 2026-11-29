alter table public.rock_esports_visitors add column if not exists trashed_at timestamptz;

drop policy if exists rock_visitors_insert_active on public.rock_esports_visitors;
create policy rock_visitors_insert_active on public.rock_esports_visitors
  as restrictive for insert to anon, authenticated with check (trashed_at is null);

create or replace function public.rock_set_visitors_trashed(visitor_ids bigint[], move_to_trash boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'email','') <> 'rockesprorts.official@gmail.com' then
    raise exception 'Owner login required' using errcode = '42501';
  end if;
  if coalesce(cardinality(visitor_ids),0) not between 1 and 500 or move_to_trash is null then
    raise exception 'Select between 1 and 500 visitor records' using errcode = '22023';
  end if;
  update public.rock_esports_visitors
    set trashed_at = case when move_to_trash then now() else null end
    where id = any(visitor_ids) and (trashed_at is null) = move_to_trash;
  get diagnostics changed = row_count;
  return changed;
end
$$;

revoke execute on function public.rock_set_visitors_trashed(bigint[],boolean) from public, anon;
grant execute on function public.rock_set_visitors_trashed(bigint[],boolean) to authenticated;
