-- Egress optimization: no table/owner mutations beyond the existing public scheduled reveal.
-- Uses existing public RPCs as SECURITY INVOKER; no new access to private data.
CREATE OR REPLACE FUNCTION public.rock_tdm_delta(p_known jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE
 t jsonb; old jsonb; known jsonb; media_tag text; clean_players jsonb;
 current_rows jsonb:='[]'::jsonb; legacy_rows jsonb:='[]'::jsonb;
BEGIN
 IF p_known IS NULL OR jsonb_typeof(p_known) <> 'object' OR octet_length(p_known::text)>131072 THEN
  RAISE EXCEPTION 'Invalid TDM cache manifest';
 END IF;
 FOR t IN SELECT value FROM jsonb_array_elements(public.rock_tdm_list()) LOOP
  known:=p_known->'tournaments'->(t->>'id');
  IF known->>'revision'=t->>'revision' AND coalesce(known->>'mediaTag','') ~ '^[0-9a-f]{32}$' THEN
   current_rows:=current_rows||jsonb_build_array(jsonb_build_object('id',t->'id','revision',t->'revision','mediaTag',known->'mediaTag','unchanged',true));
  ELSE
   SELECT md5(coalesce(jsonb_agg(jsonb_build_array(p->'name',p->'photo',p->'logo') ORDER BY n)::text,'[]')),
      coalesce(jsonb_agg(p-'photo'-'logo' ORDER BY n),'[]'::jsonb)
     INTO media_tag,clean_players
     FROM jsonb_array_elements(t->'state'->'participants') WITH ORDINALITY AS x(p,n);
   IF media_tag=known->>'mediaTag' THEN
    t:=jsonb_set(t,'{state,participants}',clean_players);
    t:=t||jsonb_build_object('mediaOmitted',true);
   END IF;
   current_rows:=current_rows||jsonb_build_array(t||jsonb_build_object('mediaTag',media_tag));
  END IF;
 END LOOP;
 FOR old IN SELECT value FROM jsonb_array_elements(public.rock_tdm_legacy_list()) LOOP
  IF p_known->'legacy'->>(old->>'id')=old->>'capturedAt' THEN
   legacy_rows:=legacy_rows||jsonb_build_array(jsonb_build_object('id',old->'id','capturedAt',old->'capturedAt','unchanged',true));
  ELSE
   legacy_rows:=legacy_rows||jsonb_build_array(old);
  END IF;
 END LOOP;
 RETURN jsonb_build_object('tournaments',current_rows,'legacy',legacy_rows);
END $$;
REVOKE ALL ON FUNCTION public.rock_tdm_delta(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rock_tdm_delta(jsonb) TO anon,authenticated;
