-- Store only a tiny verified status in Supabase; result files are in ImageKit.
alter table public.rock_tdm_tournaments add column if not exists result_archive_status text check (result_archive_status in ('saved','removed'));
create schema if not exists rock_result_archive_private;
revoke all on schema rock_result_archive_private from public,anon,authenticated;
create or replace function rock_result_archive_private.complete(s jsonb) returns boolean language sql immutable set search_path='' as $$
select coalesce(jsonb_typeof(s->'bracket')='array' and jsonb_array_length(s->'bracket')>0 and (s->'results' ?& array['GF','TP','FP']) and not exists(select 1 from jsonb_array_elements(s->'bracket') m where not coalesce(s->'results' ? (m->>'id'),false)),false)
$$;
create or replace function rock_result_archive_private.queue_result() returns trigger language plpgsql security definer set search_path='' as $$
declare secret text;
begin
 if new.result_archive_status is null and rock_result_archive_private.complete(new.state) and not rock_result_archive_private.complete(old.state) then
   select decrypted_secret into secret from vault.decrypted_secrets where name='rock_connect_push_secret' limit 1;
   if secret is not null then
     perform net.http_post(url:='https://pokdcjqvyjddbixqaktj.supabase.co/functions/v1/rock-result-archive',headers:=jsonb_build_object('Content-Type','application/json','x-rock-result-secret',encode(extensions.digest('rock-result-archive-v1:'||secret,'sha256'),'hex')),body:=jsonb_build_object('action','auto-archive','id',new.id),timeout_milliseconds:=60000);
   end if;
 end if;
 return new;
exception when others then
 return new;
end $$;
create or replace function rock_result_archive_private.guard_delete() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if rock_result_archive_private.complete(old.state) and old.result_archive_status is null then raise exception 'Permanent result must be saved before deleting the tournament.'; end if;
 return old;
end $$;
revoke all on function rock_result_archive_private.complete(jsonb) from public,anon,authenticated;
revoke all on function rock_result_archive_private.queue_result() from public,anon,authenticated;
revoke all on function rock_result_archive_private.guard_delete() from public,anon,authenticated;
drop trigger if exists rock_result_archive_queue on public.rock_tdm_tournaments;
create trigger rock_result_archive_queue after update of state on public.rock_tdm_tournaments for each row execute function rock_result_archive_private.queue_result();
drop trigger if exists rock_result_archive_guard on public.rock_tdm_tournaments;
create trigger rock_result_archive_guard before delete on public.rock_tdm_tournaments for each row execute function rock_result_archive_private.guard_delete();
