-- Fail the pre-merge check if client roles can directly read or write the execution ledger.
do $$
declare r text;
begin
  if not exists (select 1 from pg_class where oid=to_regclass('public.pro_model_retry') and relrowsecurity)
    or not exists (select 1 from pg_index where indrelid=to_regclass('public.pro_model_retry')
                    and indexrelid=to_regclass('public.pro_model_retry_saved_at') and indisvalid)
    or not exists (select 1 from pg_constraint where conrelid=to_regclass('public.pro_model_retry')
                    and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (tenant_id, user_id, run_id)')
  then raise exception '090_model_retry incomplete'; end if;
  foreach r in array array['anon','authenticated'] loop
    if has_table_privilege(r,'public.pro_model_retry','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege(r,'public.pro_model_retry','SELECT,INSERT,UPDATE,REFERENCES')
    then raise exception '090_model_retry unexpected access for %', r; end if;
  end loop;
end $$;
