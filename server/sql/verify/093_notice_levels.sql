-- 093_notice_levels 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_notice_levels') is null
     or to_regclass('public.pro_notice_levels_tenant') is null
     or not exists (select 1 from pg_constraint where conname = 'pro_notice_levels_level')
     or not exists (select 1 from pg_class where oid = 'public.pro_notice_levels'::regclass and relrowsecurity)
  then raise exception '093_notice_levels not applied'; end if;
end $$;
