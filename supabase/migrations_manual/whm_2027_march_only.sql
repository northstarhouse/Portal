-- Women's History Month form: both date questions are locked to March 2027 (month and year pre-filled, only the day is chosen).
update public.nsh_forms set fields = (
  select jsonb_agg(case when f ->> 'id' in ('whm_date1', 'whm_date2') then f || '{"fixed_month":"2027-03"}'::jsonb else f end order by o)
  from jsonb_array_elements(fields) with ordinality as t(f, o)
) where id = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff';
