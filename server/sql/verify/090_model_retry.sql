-- Fail the pre-merge check if client roles can directly read or write the execution ledger or the company settings.
do $$
declare r text; t text;
begin
  if not exists (select 1 from pg_class where oid=to_regclass('public.pro_model_retry') and relrowsecurity)
    or not exists (select 1 from pg_index where indrelid=to_regclass('public.pro_model_retry')
                    and indexrelid=to_regclass('public.pro_model_retry_saved_at') and indisvalid)
    or not exists (select 1 from pg_index where indrelid=to_regclass('public.pro_model_retry')
                    and indexrelid=to_regclass('public.pro_model_retry_expiry') and indisvalid)
    or not exists (select 1 from pg_constraint where conrelid=to_regclass('public.pro_model_retry')
                    and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (tenant_id, user_id, run_id)')
    or not exists (select 1 from pg_class where oid=to_regclass('public.pro_model_retry_settings') and relrowsecurity)
    or not exists (select 1 from pg_constraint where conrelid=to_regclass('public.pro_model_retry_settings')
                    and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (tenant_id)')
  then raise exception '090_model_retry incomplete'; end if;
  foreach t in array array['public.pro_model_retry','public.pro_model_retry_settings'] loop
    foreach r in array array['anon','authenticated'] loop
      if has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
         or has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE,REFERENCES')
      then raise exception '090_model_retry unexpected access for % on %', r, t; end if;
    end loop;
  end loop;
end $$;
