-- 096_project_goals 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_latest_goals') is null then raise exception '096_project_goals not applied'; end if;
end $$;
