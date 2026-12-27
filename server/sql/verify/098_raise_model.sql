-- 098_raise_model 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
begin
  if to_regclass('public.pro_model_consents') is null then raise exception '098_raise_model not applied'; end if;
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='pro_model_retry' and column_name in ('thread_id','target','said_id','conv','from_rung','to_rung','tools','choice','reason','note','counted','day','beat_at')) <> 13 then raise exception '098_raise_model: pro_model_retry columns are missing'; end if;
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='pro_model_retry_settings' and column_name in ('raise_enabled','raise_day_limit')) <> 2 then raise exception '098_raise_model: settings columns are missing'; end if;
  if to_regclass('public.pro_model_retry_raise_one') is null then raise exception '098_raise_model: the one-raise index is missing'; end if;
  if not exists (select 1 from pg_class where oid = 'public.pro_model_consents'::regclass and relrowsecurity) then raise exception '098_raise_model: no row security'; end if;
  if has_table_privilege('anon', 'public.pro_model_consents', 'select') or has_table_privilege('authenticated', 'public.pro_model_consents', 'select') then raise exception '098_raise_model: readable'; end if;
end $$;
