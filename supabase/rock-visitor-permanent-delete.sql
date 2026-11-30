create or replace function public.rock_delete_trashed_visitors(visitor_ids bigint[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count integer;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'email','') <> 'rockesprorts.official@gmail.com' then
    raise exception 'Owner login required' using errcode = '42501';
  end if;
  if coalesce(cardinality(visitor_ids),0) not between 1 and 500 then
    raise exception 'Select between 1 and 500 visitor records' using errcode = '22023';
  end if;
  delete from public.rock_esports_visitors where id = any(visitor_ids) and trashed_at is not null;
  get diagnostics deleted_count = row_count;
  if deleted_count <> cardinality(visitor_ids) then
    raise exception 'The selection changed. Refresh Trash and select again.' using errcode = '22023';
  end if;
  return deleted_count;
end;
$$;

revoke execute on function public.rock_delete_trashed_visitors(bigint[]) from public, anon;
grant execute on function public.rock_delete_trashed_visitors(bigint[]) to authenticated;
