alter table public.rock_notifications add column if not exists deleted_at timestamptz;
alter table public.rock_app_notices add column if not exists deleted_at timestamptz;

create policy rock_notifications_active_feed on public.rock_notifications
  as restrictive for select to anon, authenticated using (deleted_at is null);

create function public.rock_app_remove_notices(p_audience text, p_ids text[])
returns integer
language plpgsql
set search_path = ''
as $$
declare
  removed integer;
begin
  if p_audience = 'public' then
    update public.rock_notifications
      set deleted_at = now()
      where id = any(p_ids::bigint[]) and deleted_at is null;
    get diagnostics removed = row_count;

    update public.rock_app_notices
      set deleted_at = now()
      where audience = 'public' and public_notice_id = any(p_ids) and deleted_at is null;
  elsif p_audience = 'members' then
    update public.rock_app_notices
      set deleted_at = now()
      where audience = 'members' and id = any(p_ids::uuid[]) and deleted_at is null;
    get diagnostics removed = row_count;
  else
    raise exception 'Invalid notification audience';
  end if;
  return removed;
end;
$$;

revoke all on function public.rock_app_remove_notices(text, text[]) from public, anon, authenticated;
grant execute on function public.rock_app_remove_notices(text, text[]) to service_role;
