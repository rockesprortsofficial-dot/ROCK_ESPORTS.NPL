create or replace function rock_registration_mail_private.recipient_list() returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(email order by email), array[]::text[]) from (
    select distinct lower(btrim(email)) as email
    from public.rock_esports_registrations
    where trashed_at is null
      and char_length(btrim(email)) between 3 and 254
      and btrim(email) ~ '^[[:alnum:]_.+%-]+@[[:alnum:]-]+([.][[:alnum:]-]+)+$'
  ) addresses;
$$;
revoke all on function rock_registration_mail_private.recipient_list() from public;
