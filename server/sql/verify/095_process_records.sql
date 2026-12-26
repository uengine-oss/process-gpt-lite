-- 095_process_records 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
declare t text;
begin
  foreach t in array array['pro_records', 'pro_record_mappings', 'pro_record_events', 'pro_record_event_data', 'pro_record_sources', 'pro_record_objects', 'pro_record_issues', 'pro_record_cases', 'pro_record_sheets', 'pro_record_packs'] loop
    if to_regclass('public.' || t) is null then raise exception '095_process_records not applied: %', t; end if;
    if not exists (select 1 from pg_class where oid = ('public.' || t)::regclass and relrowsecurity) then raise exception '095_process_records: % has no row security', t; end if;
    if has_table_privilege('authenticated', 'public.' || t, 'select') or has_table_privilege('anon', 'public.' || t, 'select') then raise exception '095_process_records: % is readable', t; end if;
  end loop;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.pro_record_events'::regclass and tgname = 'pro_record_events_keep')
     or not exists (select 1 from pg_trigger where tgrelid = 'public.pro_record_event_data'::regclass and tgname = 'pro_record_event_data_keep')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_panel_apps' and column_name = 'record_id')
     or to_regprocedure('panel_data.record_objects(uuid, text)') is null
     or to_regprocedure('panel_data.record_manager(uuid)') is null
  then raise exception '095_process_records not applied'; end if;
end $$;
