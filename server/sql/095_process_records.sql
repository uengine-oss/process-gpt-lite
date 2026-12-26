-- 업무 원장 — 프로세스를 돌리면 저절로 쌓이는 업무 기록(change openspec/changes/process-system-of-record, server/lib/records/).
--   pro_records               프로세스 하나의 원장: 켜짐 · 저장소(db | sheet) · 보는 범위(people | team) · 지금 연결의 판 · 어디까지 접었는지 · 작업 점유
--   pro_record_mappings       연결(단계의 항목 → 업무 대상의 항목 · 통계)의 판. 사람이 확인한 것만 들어온다
--   pro_record_events         일어난 일의 봉투 — 덧붙이기만. (record_id, key) 가 같으면 한 번만. 고침 · 지움은 트리거가 거절. 값은 여기에 두지 않는다
--   pro_record_event_data     그 일이 바꾼 값(대상마다 한 줄). 지워 달라는 요청에 값만 줄일 수 있다(늘리거나 바꾸는 것은 트리거가 거절)
--   pro_record_sources        끝난 단계의 접수표: 어느 할 일의 어느 산출물까지 받았는지(판 rev)
--   pro_record_objects · pro_record_issues · pro_record_cases   이벤트에서 접은 지금 상태 — 언제든 지우고 다시 만들 수 있다
--   pro_record_sheets         엑셀 사본: 이벤트 몇 번까지 담았는지(seq)와 쓰는 서버의 점유
--   pro_record_packs          정의와 함께 오는 연결 · 통계의 제안(예제 프로세스가 싣는다). 사람이 확인해야 켜진다
--   panel_data.record_objects 이 사람이 볼 수 있는 대상(원장의 보는 범위 하나) — 표(panel_data.app_*)의 가린 보기(view)와 서버가 같이 쓴다
-- 서버(BFF)만 읽고 쓴다: RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 함께 쓰는 표(todolist · bpm_proc_inst · proc_def)는 읽기만 한다 — 열 · 트리거 · 색인을 더하지 않는다.
-- 이 파일을 돌리지 않은 데이터베이스에서는 원장 화면이 「준비 중」으로 보이고 다른 것은 그대로다.

create table if not exists pro_records (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       text not null,
  proc_kind       text not null,
  proc_key        text not null,
  title           text not null default '',
  state           text not null default 'on',
  store           text not null default 'db',
  visibility      text not null default 'people',
  folder_id       uuid references pro_folders(id) on delete set null,
  mapping_version int not null default 0,
  since           timestamptz,
  folded_seq      bigint not null default 0,
  def_change      jsonb,
  def_checked_at  timestamptz,
  deep_at         timestamptz,
  next_run_at     timestamptz not null default now(),
  lease_by        text,
  lease_until     timestamptz,
  tries           int not null default 0,
  last_error      text,
  synced_at       timestamptz,
  created_by      uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tenant_id, proc_kind, proc_key)
);
alter table pro_records drop constraint if exists pro_records_words;
-- 엑셀은 행과 열을 가리지 못하므로 「팀 전체」일 때만 고를 수 있다
alter table pro_records add constraint pro_records_words check (proc_kind in ('def', 'map') and state in ('on', 'paused') and store in ('db', 'sheet')
  and visibility in ('people', 'team') and (store = 'db' or visibility = 'team'));
create index if not exists pro_records_due on pro_records (next_run_at) where state = 'on';

create table if not exists pro_record_mappings (
  record_id    uuid not null references pro_records(id) on delete cascade,
  version      int not null,
  mapping      jsonb not null,
  steps        jsonb not null default '[]',
  source       text not null default 'person',
  confirmed_by uuid,
  confirmed_at timestamptz not null default now(),
  primary key (record_id, version)
);

create table if not exists pro_record_events (
  seq             bigserial primary key,
  id              uuid not null unique default gen_random_uuid(),
  tenant_id       text not null,
  record_id       uuid not null references pro_records(id) on delete cascade,
  key             text not null,
  schema          int not null default 1,
  kind            text not null,
  at              timestamptz not null,
  recorded_at     timestamptz not null default now(),
  started_at      timestamptz,
  actor           uuid,
  actor_kind      text not null default 'person',
  case_id         text,
  inst_id         text,
  step_id         text,
  step_name       text,
  todo_id         uuid,
  rev             int not null default 1,
  mapping_version int not null default 0,
  body            jsonb not null default '{}',
  unique (record_id, key)
);
create index if not exists pro_record_events_record on pro_record_events (record_id, seq);
create index if not exists pro_record_events_steps on pro_record_events (record_id, todo_id, rev) where kind = 'step';

create table if not exists pro_record_event_data (
  event_id  uuid not null references pro_record_events(id) on delete cascade,
  record_id uuid not null,
  object_id uuid not null,
  type      text not null,
  vals      jsonb not null default '{}',
  base      jsonb,
  bad       jsonb,
  primary key (event_id, object_id)
);
create index if not exists pro_record_event_data_object on pro_record_event_data (record_id, object_id);

create table if not exists pro_record_sources (
  record_id       uuid not null references pro_records(id) on delete cascade,
  todo_id         uuid not null,
  rev             int not null default 1,
  fp              text not null,
  src_at          timestamptz,
  mapping_version int not null default 0,
  primary key (record_id, todo_id)
);

create table if not exists pro_record_objects (
  record_id   uuid not null references pro_records(id) on delete cascade,
  id          uuid not null,
  type        text not null,
  vals        jsonb not null default '{}',
  meta        jsonb not null default '{}',
  active      boolean not null default true,
  gone        text,
  merged_into uuid,
  via         text not null default 'step',
  cases       text[] not null default '{}',
  seq         bigint not null default 0,
  created_at  timestamptz,
  created_by  uuid,
  primary key (record_id, id)
);
create index if not exists pro_record_objects_type on pro_record_objects (record_id, type, active);
create index if not exists pro_record_objects_vals on pro_record_objects using gin (vals jsonb_path_ops);

create table if not exists pro_record_issues (
  record_id uuid not null references pro_records(id) on delete cascade,
  key       text not null,
  kind      text not null,
  object_id uuid,
  field     text,
  detail    jsonb not null default '{}',
  seq       bigint not null default 0,
  primary key (record_id, key)
);

create table if not exists pro_record_cases (
  record_id  uuid not null references pro_records(id) on delete cascade,
  case_id    text not null,
  state      text not null default 'running',
  rev        int not null default 0,
  links      jsonb not null default '{}',
  insts      text[] not null default '{}',
  started_at timestamptz,
  ended_at   timestamptz,
  primary key (record_id, case_id)
);

create table if not exists pro_record_sheets (
  record_id   uuid not null references pro_records(id) on delete cascade,
  type        text not null,
  seq         bigint not null default 0,
  sha         text,
  lease_by    text,
  lease_until timestamptz,
  last_error  text,
  written_at  timestamptz,
  primary key (record_id, type)
);

create table if not exists pro_record_packs (
  tenant_id  text not null,
  proc_kind  text not null,
  proc_key   text not null,
  pack       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, proc_kind, proc_key)
);

alter table pro_panel_apps add column if not exists record_id uuid references pro_records(id) on delete set null;
alter table pro_panel_apps add column if not exists record_type text;
create unique index if not exists pro_panel_apps_record on pro_panel_apps (record_id, record_type) where record_id is not null;

-- ---------- 덧붙이기만 ----------
-- 일어난 일은 고치거나 지울 수 없다. 원장을 통째로 없앨 때(부모 행이 지워질 때)의 지움만 지나간다.
create or replace function pro_record_append_only() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from pro_records r where r.id = old.record_id) then return old; end if;
  raise exception using errcode = '42501', message = 'record_append_only';
end $$;
drop trigger if exists pro_record_events_keep on pro_record_events;
create trigger pro_record_events_keep before update or delete on pro_record_events for each row execute function pro_record_append_only();

-- 값은 줄이기만(지워 달라는 요청) — 남은 값이 바뀌거나 새 값이 생기는 고침은 거절
create or replace function pro_record_data_narrow() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from pro_records r where r.id = old.record_id) then return old; end if;
    raise exception using errcode = '42501', message = 'record_append_only';
  end if;
  if new.event_id is distinct from old.event_id or new.record_id is distinct from old.record_id or new.object_id is distinct from old.object_id or new.type is distinct from old.type
     or exists (select 1 from jsonb_each(new.vals) n where old.vals -> n.key is distinct from n.value)
     or exists (select 1 from jsonb_each(coalesce(new.base, '{}'::jsonb)) n where coalesce(old.base, '{}'::jsonb) -> n.key is distinct from n.value)
     or exists (select 1 from jsonb_each(coalesce(new.bad, '{}'::jsonb)) n where coalesce(old.bad, '{}'::jsonb) -> n.key is distinct from n.value) then
    raise exception using errcode = '42501', message = 'record_append_only';
  end if;
  return new;
end $$;
drop trigger if exists pro_record_event_data_keep on pro_record_event_data;
create trigger pro_record_event_data_keep before update or delete on pro_record_event_data for each row execute function pro_record_data_narrow();

-- ---------- 누가 보나 ----------
-- 원장을 모두 보는 사람: 회사 관리자 · 회사 소유자 · 그 정의의 담당자(적혀 있을 때만)
create or replace function panel_data.record_manager(p_record uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r pro_records; me text := auth.uid()::text;
begin
  if me is null then return false; end if;
  select * into r from pro_records where id = p_record;
  if not found then return false; end if;
  return exists (select 1 from users u where u.id::text = me and u.tenant_id = r.tenant_id and u.is_admin)
      or exists (select 1 from tenants t where t.id = r.tenant_id and t.owner::text = me)
      or (r.proc_kind = 'def' and exists (select 1 from proc_def d where d.tenant_id = r.tenant_id and lower(d.id) = lower(r.proc_key) and d.owner::text = me)
          and exists (select 1 from pro_team_members m where m.tenant_id = r.tenant_id and m.user_id::text = me));
end $$;

-- 이 사람이 함께하는 건(참여자이거나 그 건의 할 일을 맡은 사람). 원장을 모두 보는 사람은 모든 건
create or replace function panel_data.record_cases(p_record uuid) returns setof text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r pro_records; me text := auth.uid()::text; mail text;
begin
  if me is null then return; end if;
  select * into r from pro_records where id = p_record;
  if not found then return; end if;
  if panel_data.record_manager(p_record) then
    return query select c.case_id from pro_record_cases c where c.record_id = p_record; return;
  end if;
  if not exists (select 1 from pro_team_members m where m.tenant_id = r.tenant_id and m.user_id::text = me) then return; end if;
  select lower(u.email) into mail from users u where u.id::text = me and u.tenant_id = r.tenant_id limit 1;
  return query select c.case_id from pro_record_cases c
   where c.record_id = p_record and c.insts && (
     select coalesce(array_agg(x.i), '{}') from (
       select i.proc_inst_id as i from bpm_proc_inst i where i.tenant_id = r.tenant_id and me = any(i.participants::text[])
       union
       select t.proc_inst_id from todolist t where t.tenant_id = r.tenant_id and t.user_id is not null
         and string_to_array(lower(replace(t.user_id, ' ', '')), ',') && array[me, coalesce(mail, me)]) x);
end $$;

-- 이 사람이 볼 수 있는 대상. p_need: 'row' 보는 범위대로 · 'people' 건의 사람만(민감 항목 · 고치기). 문장마다 한 번 셈한다
-- (보기(view)는 id in (select panel_data.record_objects(…)) 로 쓴다 — 행마다 부르지 않는다).
create or replace function panel_data.record_objects(p_record uuid, p_need text default 'row') returns setof uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r pro_records; me text := auth.uid()::text; mine text[];
begin
  if me is null then return; end if;
  select * into r from pro_records where id = p_record;
  if not found then return; end if;
  if panel_data.record_manager(p_record) then
    return query select o.id from pro_record_objects o where o.record_id = p_record; return;
  end if;
  if not exists (select 1 from pro_team_members m where m.tenant_id = r.tenant_id and m.user_id::text = me) then return; end if;
  if r.visibility = 'team' and p_need = 'row' then
    return query select o.id from pro_record_objects o where o.record_id = p_record; return;
  end if;
  select coalesce(array_agg(x), '{}') into mine from panel_data.record_cases(p_record) x;
  return query select o.id from pro_record_objects o
    where o.record_id = p_record and (o.created_by::text = me and o.via = 'hand' or o.cases && mine);
end $$;
revoke all on function panel_data.record_manager(uuid) from public, anon;
revoke all on function panel_data.record_objects(uuid, text) from public, anon;
revoke all on function panel_data.record_cases(uuid) from public, anon;
grant execute on function panel_data.record_manager(uuid) to authenticated;
grant execute on function panel_data.record_cases(uuid) to authenticated;
grant execute on function panel_data.record_objects(uuid, text) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['pro_records', 'pro_record_mappings', 'pro_record_events', 'pro_record_event_data', 'pro_record_sources', 'pro_record_objects', 'pro_record_issues', 'pro_record_cases', 'pro_record_sheets', 'pro_record_packs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('revoke all on %I from authenticated', t);
  end loop;
end $$;
revoke all on sequence pro_record_events_seq_seq from anon;
revoke all on sequence pro_record_events_seq_seq from authenticated;
