-- 틀리면 멈추고, 맞으면 아무 행도 내지 않는다
do $$
declare t text; r text;
begin
  foreach t in array array['pro_model_runs', 'pro_model_spans', 'pro_model_bodies', 'pro_model_prompts', 'pro_model_trace_settings', 'pro_model_trace_people', 'pro_model_trace_days', 'pro_model_trace_sweeps'] loop
    if to_regclass('public.' || t) is null then raise exception '% is missing', t; end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'RLS is off on %', t; end if;
    foreach r in array array['anon', 'authenticated'] loop
      if has_table_privilege(r, 'public.' || t, 'select, insert, update, delete') then raise exception '% can use %', r, t; end if;
    end loop;
  end loop;
  if (select count(*) from pg_trigger where tgrelid = 'public.pro_messages'::regclass and tgname in ('pro_model_bodies_forget', 'pro_model_bodies_left') and tgenabled = 'O') <> 2 then
    raise exception 'a trigger on pro_messages is missing'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.pro_threads'::regclass and tgname = 'pro_model_bodies_trashed' and tgenabled = 'O') then
    raise exception 'the trigger on pro_threads is missing'; end if;
end $$;
