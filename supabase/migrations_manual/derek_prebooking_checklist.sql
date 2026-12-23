-- Derek's checklist (portal_my_tasks): every NEW pre-booking form submission (wedding or event form) lands on it automatically,
-- with no due date. Ticking it only hides it for him. Only submissions from 2026-12-23 on, so the old ones don't flood the list.
-- Patches the live function in place; safe to run more than once.
DO $do$
DECLARE d text; d0 text;
BEGIN
  d := pg_get_functiondef('public.portal_my_tasks'::regproc);
  IF d LIKE '%New pre-booking form:%' THEN RETURN; END IF;
  d0 := d;
  d := replace(d, 'v_dev boolean := false;', 'v_dev boolean := false; v_derek boolean := false;');
  d := replace(d, $q$v_dev := coalesce(v_team,'') ~* 'fundraising';$q$, $q$v_dev := coalesce(v_team,'') ~* 'fundraising';
  v_derek := lower(v_first) = 'derek' AND lower(v_last) = 'cheeseman';$q$);
  d := replace(d, E'\n  )\n  SELECT coalesce(jsonb_agg', $q$
    UNION ALL
    SELECT 'f:' || r.id::text, 'form', NULL, 'New pre-booking form: ' || pb.name, 'venue', r.id::text, NULL::text, r.created_at, NULL::date, k.done_at IS NOT NULL, k.done_at
    FROM nsh_form_responses r
    CROSS JOIN LATERAL (SELECT coalesce(nullif(btrim(r.answers->>'__event_name'),''),
        CASE WHEN r.form_id = '668f27d4-7e2d-4ce6-ba0c-bac5ddf9d8f8' THEN nullif(btrim(r.answers->>'evp_name'),'')
             ELSE nullif(btrim(concat_ws(' & ', nullif(btrim(r.answers->>'7fnabd0i'),''), nullif(btrim(r.answers->>'7leui2ic'),''))),'') END,
        'a new client') AS name) pb
    LEFT JOIN thread_checks k ON k.person_email = v_email AND k.item_key = 'f:' || r.id::text
    WHERE v_derek AND r.form_id IN ('a3a383f7-e1db-4344-9dec-ea879ad3406d','668f27d4-7e2d-4ce6-ba0c-bac5ddf9d8f8')
      AND r.created_at >= '2026-12-23 08:00:00+00'::timestamptz
      AND (k.done_at IS NULL OR k.done_at > now() - interval '2 days')
  )
  SELECT coalesce(jsonb_agg$q$);
  IF length(d) < length(d0) + 600 THEN RAISE EXCEPTION 'portal_my_tasks was not patched (anchors changed)'; END IF;
  EXECUTE d;
END $do$;
