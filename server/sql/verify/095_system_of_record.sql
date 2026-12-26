-- 095_system_of_record 적용 확인(읽기만) — 빠졌으면 raise exception
do $$
declare t text;
begin
  foreach t in array array['pro_sor_connections', 'pro_sor_processes', 'pro_sor_bindings', 'pro_sor_owners', 'pro_sor_outbox', 'pro_sor_issues', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs'] loop
    if to_regclass('public.' || t) is null then raise exception '095_system_of_record not applied: %', t; end if;
    if not exists (select 1 from pg_class where oid = ('public.' || t)::regclass and relrowsecurity) then raise exception '095_system_of_record: % has no row security', t; end if;
    if has_table_privilege('authenticated', 'public.' || t, 'select') or has_table_privilege('anon', 'public.' || t, 'select') then raise exception '095_system_of_record: % is readable', t; end if;
  end loop;
end $$;
-- 회사 스키마와 계정은 서버가 만든다: 서버의 DB 계정이 스키마와 역할을 만들 수 있어야 한다(이 확인은 서버와 같은 계정으로 돌린다)
do $$ begin if not has_database_privilege(current_user, current_database(), 'create') then raise exception '095_system_of_record: % cannot create schemas', current_user; end if; end $$;
do $$ begin if not (select rolcreaterole or rolsuper from pg_roles where rolname = current_user) then raise exception '095_system_of_record: % cannot create roles', current_user; end if; end $$;
