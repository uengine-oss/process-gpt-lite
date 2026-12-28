-- 105_team_shared_jobs 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
declare t text;
begin
  foreach t in array array['pro_job_shares','pro_job_subs','pro_job_deliveries','pro_job_asks','pro_job_matches','pro_job_judge_days','pro_job_offers'] loop
    if to_regclass('public.' || t) is null then raise exception '105_team_shared_jobs not applied: %', t; end if;
    if not exists (select 1 from pg_class where oid = ('public.' || t)::regclass and relrowsecurity) then raise exception '105_team_shared_jobs: no row security on %', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then raise exception '105_team_shared_jobs: % is readable', t; end if;
  end loop;
  if to_regclass('public.pro_job_shares_one') is null or to_regclass('public.pro_job_subs_one') is null or to_regclass('public.pro_job_asks_one') is null then
    raise exception '105_team_shared_jobs: a one-only index is missing'; end if;
end $$;
