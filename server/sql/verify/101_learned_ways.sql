-- 101_learned_ways 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
declare t text;
begin
  foreach t in array array['pro_learned_ways', 'pro_learned_drafts', 'pro_learned_cases', 'pro_learned_reads', 'pro_learned_links', 'pro_learned_days'] loop
    if to_regclass('public.' || t) is null then raise exception '101_learned_ways not applied: %', t; end if;
    if not exists (select 1 from pg_class where oid = ('public.' || t)::regclass and relrowsecurity) then raise exception '101_learned_ways: no row security on %', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then raise exception '101_learned_ways: % is readable', t; end if;
  end loop;
  if (select count(*) from information_schema.columns where table_schema='public' and (table_name, column_name) in (('pro_learned_drafts', 'tries'), ('pro_learned_drafts', 'checked'), ('pro_learned_ways', 'links'), ('pro_learned_ways', 'writing'), ('pro_learned_ways', 'writing_at'), ('pro_learned_days', 'people'), ('pro_model_retry_settings', 'learn_day_limit'), ('pro_model_retry', 'version'), ('pro_model_retry_settings', 'learn_enabled'), ('pro_billing_usage', 'run_id'))) <> 10 then raise exception '101_learned_ways: columns are missing'; end if;
end $$;
