-- Read-only checks for the project agenda projection, identity and private preferences.
do $$
declare r text;
begin
  if not exists (select 1 from pg_class where oid=to_regclass('public.pro_current_milestones') and relkind='v')
    or not exists (select 1 from pg_class where oid=to_regclass('public.pro_lodging_preferences') and relrowsecurity)
    or not exists (select 1 from pg_index where indexrelid=to_regclass('public.pro_agenda_milestone')
                   and indisunique and indisvalid and indrelid=to_regclass('public.pro_agenda_items'))
    or not exists (select 1 from pg_index where indexrelid=to_regclass('public.pro_latest_milestones')
                   and indisvalid and indrelid=to_regclass('public.pro_messages'))
    or 2 <> (select count(*) from pg_constraint where conrelid=to_regclass('public.pro_agenda_items')
              and conname in ('pro_agenda_items_kind','pro_agenda_items_source')
              and convalidated and pg_get_constraintdef(oid) like '%project%')
  then raise exception '087_milestone_reminders incomplete'; end if;
  foreach r in array array['anon','authenticated'] loop
    if has_table_privilege(r,'public.pro_current_milestones','SELECT')
      or has_table_privilege(r,'public.pro_lodging_preferences','SELECT,INSERT,UPDATE,DELETE')
    then raise exception '087_milestone_reminders unexpected access for %', r; end if;
  end loop;
end $$;
