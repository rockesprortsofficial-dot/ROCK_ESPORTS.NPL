create table if not exists public.rock_owner_registration_devices (
 device_id uuid primary key references public.rock_app_devices(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade
);
alter table public.rock_owner_registration_devices enable row level security;
revoke all on public.rock_owner_registration_devices from public, anon, authenticated;
grant select, insert, update, delete on public.rock_owner_registration_devices to service_role;
create index if not exists rock_owner_registration_devices_owner_idx on public.rock_owner_registration_devices(owner_id);

create schema if not exists rock_owner_registration_private;
revoke all on schema rock_owner_registration_private from public, anon, authenticated;
create or replace function rock_owner_registration_private.dispatch_new_registration()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
 shared_secret text;
 derived_secret text;
begin
 if new.trashed_at is not null or upper(trim(coalesce(new.tournament_type,''))) not in ('TDM','CLASSIC','WOW') then return new; end if;
 if not exists(select 1 from public.rock_owner_registration_devices) then return new; end if;
 select decrypted_secret into shared_secret from vault.decrypted_secrets where name='rock_connect_push_secret' limit 1;
 if shared_secret is null or length(shared_secret)=0 then return new; end if;
 derived_secret:=encode(extensions.digest('rock-owner-registration-v1:'||shared_secret,'sha256'),'hex');
 perform net.http_post(url:='https://pokdcjqvyjddbixqaktj.supabase.co/functions/v1/rock-owner-registration',
  headers:=jsonb_build_object('Content-Type','application/json','x-rock-registration-secret',derived_secret),
  body:=jsonb_build_object('action','dispatch','id',new.id),
  timeout_milliseconds:=10000);
 return new;
exception when others then
 -- Registration always succeeds even if notification infrastructure is temporarily unavailable.
 raise warning 'ROCK owner registration notification could not be queued';
 return new;
end;
$$;
revoke all on function rock_owner_registration_private.dispatch_new_registration() from public, anon, authenticated;
create trigger rock_owner_registration_notify_after_insert
after insert on public.rock_esports_registrations
for each row execute function rock_owner_registration_private.dispatch_new_registration();