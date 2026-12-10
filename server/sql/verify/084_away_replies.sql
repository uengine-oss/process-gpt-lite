-- 084_away_replies 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_away_modes') is null
     or to_regclass('public.pro_away_replies') is null
     or to_regclass('public.pro_away_replies_message') is null
     or to_regclass('public.pro_away_replies_owner') is null
     or to_regclass('public.pro_away_replies_asker') is null
     or to_regclass('public.pro_away_replies_tenant') is null
  then raise exception '084_away_replies not applied'; end if;
end $$;
