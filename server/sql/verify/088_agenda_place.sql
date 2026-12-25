-- 088_agenda_place 적용 확인(읽기만) — 빠졌으면 raise exception
-- pro_agenda_items.place_nav 가 jsonb · not null · 기본값 '{}' 인지 본다.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_agenda_items'
                   and column_name = 'place_nav' and data_type = 'jsonb' and is_nullable = 'NO' and position('{}' in coalesce(column_default, '')) > 0)
  then raise exception '088_agenda_place not applied'; end if;
end $$;
