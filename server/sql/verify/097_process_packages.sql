-- 097_process_packages 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
begin
  if to_regclass('public.pro_packages') is null then raise exception '097_process_packages not applied'; end if;
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='pro_packages' and column_name in ('package_id','engine','state','commit_sha','digest','parts','run','undo','was','lease_until')) <> 10 then raise exception '097_process_packages: columns are missing'; end if;
  if not exists (select 1 from pg_class where oid = 'public.pro_packages'::regclass and relrowsecurity) then raise exception '097_process_packages: no row security'; end if;
  if has_table_privilege('anon', 'public.pro_packages', 'select') or has_table_privilege('authenticated', 'public.pro_packages', 'select') then raise exception '097_process_packages: readable'; end if;
end $$;
