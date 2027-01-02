-- 108_data_ask_anywhere 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
declare d text;
begin
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='pro_sor_questions' and column_name in ('read_state','read_key','read_how','read_total','read_done','read_values','read_result','read_why','read_tokens','read_by','read_until','read_asked','read_ended')) <> 13 then raise exception '108_data_ask_anywhere: pro_sor_questions columns are missing'; end if;
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='pro_sor_queries' and column_name in ('gathered','raised_to','raised_change')) <> 3 then raise exception '108_data_ask_anywhere: pro_sor_queries columns are missing'; end if;
  if to_regclass('public.pro_sor_questions_reading') is null or to_regclass('public.pro_sor_questions_read_ended') is null then raise exception '108_data_ask_anywhere: indexes are missing'; end if;
  if not exists (select 1 from pg_constraint where conname = 'pro_sor_questions_read_state_check') then raise exception '108_data_ask_anywhere: read_state is not checked'; end if;
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'pro_sor_changes_kind_check';
  if d is null or d not like '%links%' or d not like '%row%' then raise exception '108_data_ask_anywhere: pro_sor_changes does not take links and row'; end if;
  if exists (select 1 from pro_sor_issues where kind = 'loose' and state = 'open') then raise exception '108_data_ask_anywhere: loose issues are still open'; end if;
end $$;
