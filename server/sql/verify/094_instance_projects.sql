-- 094_instance_projects 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_instance_projects') is null
     or to_regclass('public.pro_instance_projects_thread') is null
     or not exists (select 1 from pg_constraint where conname = 'pro_instance_projects_how')
     or not exists (select 1 from pg_class where oid = 'public.pro_instance_projects'::regclass and relrowsecurity)
  then raise exception '094_instance_projects not applied'; end if;
end $$;
