create table if not exists public.rock_multistream_preferences (
  owner_id uuid not null,
  mode text not null check (mode in ('tournament', 'gameplay', 'watchparty')),
  platforms text[] not null default '{}' check (
    platforms <@ array['tiktok', 'facebook', 'youtube']::text[]
    and array_position(platforms, null) is null
  ),
  primary key (owner_id, mode)
);

-- A single lease serializes platform commands and website teardown for a session.
create table if not exists public.rock_multistream_leases (
  session_id uuid primary key,
  token uuid not null,
  expires_at timestamptz not null
);

alter table public.rock_multistream_preferences enable row level security;
alter table public.rock_multistream_leases enable row level security;
revoke all on public.rock_multistream_preferences, public.rock_multistream_leases from public, anon, authenticated;
grant select, insert, update on public.rock_multistream_preferences to service_role;
grant select, insert, update, delete on public.rock_multistream_leases to service_role;

create table if not exists public.rock_multistream_facebook (
  owner_id uuid primary key,
  sealed_token text not null
);
alter table public.rock_multistream_facebook enable row level security;
revoke all on public.rock_multistream_facebook from public, anon, authenticated;
grant select, insert, update on public.rock_multistream_facebook to service_role;
