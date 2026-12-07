create table if not exists public.rock_multistream_facebook (
  owner_id uuid primary key,
  sealed_token text not null
);
alter table public.rock_multistream_facebook enable row level security;
revoke all on public.rock_multistream_facebook from public, anon, authenticated;
grant select, insert, update on public.rock_multistream_facebook to service_role;
