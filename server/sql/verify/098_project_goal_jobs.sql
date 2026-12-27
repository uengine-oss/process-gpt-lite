-- 098_project_goal_jobs 적용 확인(읽기만) — 빠졌거나 권한이 남았으면 raise exception, 맞으면 결과 행 없이 끝난다.
do $$
declare t text := 'public.pro_project_goal_jobs'; r text;
begin
  if to_regclass(t) is null then raise exception '098_project_goal_jobs not applied'; end if;
  if not (select relrowsecurity from pg_class where oid = to_regclass(t)) then raise exception '098_project_goal_jobs: RLS is off'; end if;
  if exists (select 1 from pg_policy where polrelid = to_regclass(t)) then raise exception '098_project_goal_jobs: unexpected policy'; end if;
  foreach r in array array['anon', 'authenticated'] loop
    if has_table_privilege(r, t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then raise exception '098_project_goal_jobs: % may reach it', r; end if;
  end loop;
  if to_regclass('public.pro_project_goal_jobs_live') is null then raise exception '098_project_goal_jobs: the one-live-job index is missing'; end if;
end $$;
