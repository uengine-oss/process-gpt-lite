-- 083_drive_sync 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_drive_syncs') is null
     or to_regclass('public.pro_drive_sync_files') is null
     or to_regclass('public.pro_drive_syncs_due') is null
     or not exists (select 1 from pg_constraint where conname = 'pro_drive_syncs_state_check')
     or not exists (select 1 from pg_constraint where conname = 'pro_drive_sync_files_state_check')
  then raise exception '083_drive_sync not applied'; end if;
end $$;
