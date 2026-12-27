-- 101_data_questions 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
declare t text;
begin
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='pro_sor_queries' and column_name in ('put_away_at','put_away_by','slow')) <> 3 then raise exception '101_data_questions: pro_sor_queries columns are missing'; end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='pro_sor_queries' and column_name='connection_id' and is_nullable='NO') then raise exception '101_data_questions: connection_id is still required'; end if;
  foreach t in array array['pro_sor_questions', 'pro_sor_hints'] loop
    if to_regclass('public.' || t) is null then raise exception '101_data_questions: % is missing', t; end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception '101_data_questions: % has no row security', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then raise exception '101_data_questions: % is readable', t; end if;
  end loop;
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='pro_sor_questions' and column_name in ('said','scope','plan','source','whole','store_ms','wait_ms','model_ms','model_calls','missing_op')) <> 10 then raise exception '101_data_questions: pro_sor_questions columns are missing'; end if;
  if pro_sor_as_number('1,200원') is distinct from 1200 or pro_sor_as_date('2026-02-30') is not null or pro_sor_as_date('2026. 2. 3.') is distinct from date '2026-02-03' or pro_sor_as_time('2026-02-03 09:00') is distinct from timestamptz '2026-02-03 09:00+09' or pro_sor_as_bool('예') is distinct from true then raise exception '101_data_questions: reading functions are wrong'; end if;
end $$;
