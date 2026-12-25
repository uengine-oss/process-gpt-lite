-- 업무 원장 — 프로세스를 돌리면 저절로 쌓이는 업무 기록(change openspec/changes/process-system-of-record, server/lib/records/).
--   pro_records               프로세스 하나의 원장: 켜짐 · 저장소(db | sheet) · 둔 지식 · 지금 연결의 판 · 어디까지 접었는지 · 작업 임대
--   pro_record_mappings       연결(단계 산출물 → 업무 대상 · 항목 · 통계)의 판. 사람이 확인한 것만 active
--   pro_record_events         일어난 일 — 덧붙이기만. (record_id, key) 가 같으면 한 번만. 고침 · 지움은 트리거가 거절
--   pro_record_event_data     그 일이 바꾼 값(대상마다 한 줄). 지워 달라는 요청에 값만 줄일 수 있다(늘리거나 바꾸는 것은 트리거가 거절)
--   pro_record_sources        끝난 단계의 접수표: 어느 업무 항목의 어느 산출물까지 받았는지(판 rev)
--   pro_record_objects · pro_record_issues · pro_record_cases   이벤트에서 접은 지금 상태 — 언제든 지우고 다시 만들 수 있다
--   pro_record_sheets         엑셀 투영의 바탕: 우리가 쓴(또는 사람이 연) 파일의 내용 — 사람이 고친 칸을 이것과 견줘 찾는다
--   pro_record_packs          정의와 함께 내보내는 연결 · 통계(예제 프로세스가 싣는다). 켤 때 제안으로 쓴다
--   panel_data.record_lock · record_capture   표(패널 앱 DB 단계)를 사람이 직접 고치면 그 고침을 같은 트랜잭션에서 이벤트로 남긴다
-- 서버(BFF)만 읽고 쓴다: RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 공용 테이블(todolist · bpm_proc_inst · proc_def)은 읽기만 한다 — 열 · 트리거 · 인덱스를 더하지 않는다.
-- 이 파일을 돌리지 않은 데이터베이스에서는 원장 화면이 「준비 중」으로 보이고 다른 것은 그대로다.

create table if not exists pro_records (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       text not null,
  proc_kind       text not null,
  proc_key        text not null,
  title           text not null default '',
  state           text not null default 'on',
  store           text not null default 'db',
  folder_id       uuid references pro_folders(id) on delete set null,
  mapping_version int not null default 0,
  refill_version  int not null default 0,
  fold_cfg        jsonb not null default '{}',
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
alter table pro_records add constraint pro_records_words check (proc_kind in ('def', 'map') and state in ('on', 'paused') and store in ('db', 'sheet'));
create index if not exists pro_records_due on pro_records (next_run_at) where state = 'on';

create table if not exists pro_record_mappings (
  record_id    uuid not null references pro_records(id) on delete cascade,
  version      int not null,
  mapping      jsonb not null,
  signature    text not null default '',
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
create index if not exists pro_record_events_steps on pro_record_events (record_id, step_id, at) where kind = 'step';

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
  sig             text not null default '',
  src_at          timestamptz,
  mapping_version int not null default 0,
  primary key (record_id, todo_id)
);

create table if not exists pro_record_objects (
  record_id  uuid not null references pro_records(id) on delete cascade,
  id         uuid not null,
  type       text not null,
  vals       jsonb not null default '{}',
  meta       jsonb not null default '{}',
  active     boolean not null default true,
  seq        bigint not null default 0,
  created_at timestamptz,
  created_by uuid,
  primary key (record_id, id)
);
create index if not exists pro_record_objects_type on pro_record_objects (record_id, type, active);

create table if not exists pro_record_issues (
  record_id uuid not null references pro_records(id) on delete cascade,
  key       text not null,
  kind      text not null,
  object_id uuid,
  other_id  uuid,
  detail    jsonb not null default '{}',
  seq       bigint not null default 0,
  primary key (record_id, key)
);

create table if not exists pro_record_cases (
  record_id  uuid not null references pro_records(id) on delete cascade,
  case_id    text not null,
  state      text not null default 'running',
  links      jsonb not null default '{}',
  started_at timestamptz,
  ended_at   timestamptz,
  primary key (record_id, case_id)
);

create table if not exists pro_record_sheets (
  app_id uuid not null references pro_panel_apps(id) on delete cascade,
  sha    text not null,
  role   text not null default 'open',
  rows   jsonb not null default '[]',
  at     timestamptz not null default now(),
  primary key (app_id, sha, role)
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
     or not (old.vals @> new.vals) or not (coalesce(old.base, '{}'::jsonb) @> coalesce(new.base, '{}'::jsonb)) or not (coalesce(old.bad, '{}'::jsonb) @> coalesce(new.bad, '{}'::jsonb)) then
    raise exception using errcode = '42501', message = 'record_append_only';
  end if;
  return new;
end $$;
drop trigger if exists pro_record_event_data_keep on pro_record_event_data;
create trigger pro_record_event_data_keep before update or delete on pro_record_event_data for each row execute function pro_record_data_narrow();

-- ---------- 표를 사람이 직접 고칠 때 ----------
-- 원장의 이벤트는 원장마다 한 줄로 들어간다(pro_records 행 잠금). 문장 단위 트리거라 행을 잠그기 전에 이 줄부터 선다 — 서버의 일괄 반영과 잠그는 순서가 같다.
create or replace function panel_data.record_lock() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null then perform 1 from pro_records where id = tg_argv[0]::uuid for update; end if;
  return null;
end $$;

create or replace function panel_data.record_capture() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare rec pro_records; ev uuid; n jsonb; o jsonb; k text; vals jsonb := '{}'; base jsonb := '{}'; oid uuid; what text;
begin
  -- 서버가 투영을 쓰는 것(로그인한 사람이 아님)은 사람의 고침이 아니다
  if auth.uid() is null then return null; end if;
  select * into rec from pro_records where id = tg_argv[0]::uuid;
  if not found then return null; end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); oid := new.id; end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old); oid := old.id; end if;
  what := case tg_op when 'INSERT' then 'add' when 'UPDATE' then 'edit' else 'remove' end;
  if tg_op <> 'DELETE' then
    for k in select key from jsonb_object_keys(n) as key where left(key, 2) = 'c_' loop
      if tg_op = 'INSERT' then
        if n -> k <> 'null'::jsonb then vals := vals || jsonb_build_object(substr(k, 3), n -> k); end if;
      elsif (n -> k) is distinct from (o -> k) then
        vals := vals || jsonb_build_object(substr(k, 3), case when n -> k = 'null'::jsonb then '""'::jsonb else n -> k end);
        base := base || jsonb_build_object(substr(k, 3), case when o -> k = 'null'::jsonb then '""'::jsonb else o -> k end);
      end if;
    end loop;
    if tg_op = 'UPDATE' and vals = '{}'::jsonb then return null; end if;
  end if;
  insert into pro_record_events (tenant_id, record_id, key, kind, at, actor, actor_kind, mapping_version, body)
    values (rec.tenant_id, rec.id, 'hand:' || gen_random_uuid(), what, clock_timestamp(), auth.uid(), 'person', rec.mapping_version, '{"via":"table"}') returning id into ev;
  insert into pro_record_event_data (event_id, record_id, object_id, type, vals, base)
    values (ev, rec.id, oid, tg_argv[1], vals, case when tg_op = 'UPDATE' then base end);
  update pro_records set next_run_at = least(next_run_at, now()) where id = rec.id;
  return null;
end $$;
revoke all on function panel_data.record_lock() from public, anon;
revoke all on function panel_data.record_capture() from public, anon;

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
