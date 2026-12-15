-- Requires 067_agenda + 077_project_members. No copying of message text or preference into projects.
begin;
alter table pro_agenda_items drop constraint if exists pro_agenda_items_kind,
  drop constraint if exists pro_agenda_items_source;
alter table pro_agenda_items add constraint pro_agenda_items_kind check (source_kind in ('room','mail','project')),
  add constraint pro_agenda_items_source check (
    (source_kind='room' and room_id is not null and mail_owner is null and mail_id is null)
    or (source_kind='mail' and mail_owner is not null and mail_id is not null and room_id is null)
    or (source_kind='project' and room_id is null and mail_owner is null and mail_id is null and source ?& array['project','milestone']));
create unique index if not exists pro_agenda_milestone on pro_agenda_items
  (tenant_id,(source->>'project'),(source->>'milestone')) where source_kind='project';
create index if not exists pro_latest_milestones on pro_messages(thread_id,created_at desc,id desc)
  where kind='note' and jsonb_typeof(content->'projectMilestones')='object';

create table if not exists pro_lodging_preferences (
  tenant_id text not null, user_id uuid not null, style text not null check(style in ('business','quiet','station','budget','kitchen')),
  primary key (tenant_id,user_id)
);
alter table pro_lodging_preferences enable row level security;
revoke all on pro_lodging_preferences from public, anon, authenticated;

-- Same ordering as projectMilestones.rowOf. Rechecked at read/delivery, including before the next tick.
create or replace view pro_current_milestones as
select owner.tenant_id, t.id as project_id,
  jsonb_build_object('project',t.id,'milestone',m->>'id','type',m->>'kind','date',m->>'date',
                     'end',m->>'end','title',m->>'title') as source,
  array(select tm.user_id from pro_team_members tm
         where tm.tenant_id=owner.tenant_id and (tm.user_id=t.user_id or exists (
           select 1 from pro_project_members pm where pm.tenant_id=tm.tenant_id and pm.thread_id=t.id
             and pm.user_id=tm.user_id and pm.state='accepted')) order by tm.user_id) as people
from pro_threads t join pro_team_members owner on owner.user_id=t.user_id
join users u on u.id=t.user_id and u.tenant_id=owner.tenant_id
cross join lateral (select content->'projectMilestones'->'items' as items from pro_messages
  where thread_id=t.id and kind='note' and jsonb_typeof(content->'projectMilestones')='object'
  order by created_at desc,id desc limit 1) n
cross join lateral jsonb_array_elements(case when jsonb_typeof(n.items)='array' then n.items else '[]' end) m
where t.kind='project' and coalesce(t.status,'') not in ('done','completed','cancelled')
  and m->>'id' ~ '^[0-9a-f]{8}$' and m->>'title' <> '' and m->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  and m->>'done' is distinct from 'true';
revoke all on pro_current_milestones from public, anon, authenticated;
commit;
