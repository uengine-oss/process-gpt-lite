-- 082_handover_intents 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_room_suggestions' and column_name = 'intent')
  then raise exception '082_handover_intents not applied'; end if;
end $$;
