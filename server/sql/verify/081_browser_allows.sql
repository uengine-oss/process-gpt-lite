-- 081_browser_allows 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_profile' and column_name = 'browser_allows')
  then raise exception '081_browser_allows not applied'; end if;
end $$;
