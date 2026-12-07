-- 079_project_handovers 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_project_handovers') is null or to_regclass('public.pro_project_handover_events') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_project_forks' and column_name = 'scope')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_project_forks' and column_name = 'handover_id')
  then raise exception '079_project_handovers not applied'; end if;
end $$;
