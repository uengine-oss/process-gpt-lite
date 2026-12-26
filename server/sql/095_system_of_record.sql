-- 회사의 업무 자료(change process-system-of-record, data-architecture.md 4절).
-- 업무 자료 자체는 여기 없다: 회사마다의 스키마(co_…)에 실제 테이블로 있고, 그 스키마는 회사가 처음 쓸 때 서버가 만든다(lib/sor/provision.js).
-- 여기 있는 것은 연결 · 프로세스와 테이블의 이음 · 보낼 것 · 확인할 것 · 저장한 통계 · 구조를 바꾼 목록뿐이다. 테이블 · 열의 목록은 복사해 두지 않는다.
-- 더하기만 하고 여러 번 돌려도 된다. 함께 쓰는 표(todolist · proc_def …)는 바꾸지 않는다.

-- 회사의 자료가 있는 곳. home: 업무 자료의 집(회사에 하나) — inside(이 DB 안의 회사 스키마) | own(회사가 가진 Postgres 안의 회사 스키마)
-- outside: 이미 있는 다른 DB(ERP 등) — 읽기만
create table if not exists pro_sor_connections (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  kind        text not null check (kind in ('inside', 'own', 'outside')),
  name        text not null,
  schema_name text not null,
  secret      text,                                -- 바깥이면 암호화한 접속 정보(lib/vault.js). 화면 · 로그에 다시 보이지 않는다
  place       text,                                -- 화면에 보일 자리(호스트의 앞부분만)
  settings    jsonb not null default '{}',         -- outside: 테이블마다 이름표 · 보는 사람
  state       text not null default 'on' check (state in ('on', 'off')),
  last_error  text,
  looked_at   timestamptz,                         -- 빠진 것이 없는지 마지막으로 살펴본 때(하루 한 번, 서버 하나만)
  created_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists pro_sor_home on pro_sor_connections (tenant_id) where kind in ('inside', 'own');
create index if not exists pro_sor_connections_tenant on pro_sor_connections (tenant_id);

-- 자료를 쌓는 프로세스 하나와 따라잡기의 자리(메모리에 두지 않는다)
create table if not exists pro_sor_processes (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       text not null,
  proc_kind       text not null check (proc_kind in ('def', 'map')),
  proc_key        text not null,
  title           text not null,
  state           text not null default 'on' check (state in ('on', 'off')),
  binding_version int  not null default 0,
  since           timestamptz,                      -- 이때부터 끝난 단계만(비면 처음부터)
  def_change      jsonb,                            -- 정의가 이음을 확인한 뒤 달라진 것
  def_checked_at  timestamptz,
  next_run_at     timestamptz not null default now(),
  lease_by        text,
  lease_until     timestamptz,
  deep_at         timestamptz,
  looked_at       timestamptz,                      -- 마지막으로 읽은 때와 그때 걸린 시간: 누가 화면을 보면 차례를 당긴다
  look_ms         int  not null default 0,
  tries           int  not null default 0,
  last_error      text,
  created_by      uuid,
  created_at      timestamptz not null default now(),
  unique (tenant_id, proc_kind, proc_key)
);
create index if not exists pro_sor_processes_turn on pro_sor_processes (next_run_at) where state = 'on';

-- 단계의 칸 ↔ 열. 테이블 · 열은 DB 의 COMMENT 에 든 id 로 가리킨다 — 이름이 바뀌어도 그대로다
create table if not exists pro_sor_bindings (
  process_id   uuid not null references pro_sor_processes(id) on delete cascade,
  version      int  not null,
  links        jsonb not null,                      -- [{step, source, table, column}]
  tables       jsonb not null default '{}',         -- {tableId: {rows: 'case' | 'step'}}
  ignored      jsonb not null default '[]',
  steps        jsonb not null default '[]',         -- 확인할 때의 단계와 칸(정의가 바뀌었는지 견주는 데만 쓴다)
  confirmed_by uuid,
  confirmed_at timestamptz not null default now(),
  primary key (process_id, version)
);

-- 테이블의 주 프로세스(하나) — 그 테이블의 행을 만들고 고치고 끝낸다
create table if not exists pro_sor_owners (
  connection_id uuid not null references pro_sor_connections(id) on delete cascade,
  table_id      text not null,
  tenant_id     text not null,
  proc_kind     text not null,
  proc_key      text not null,
  set_by        uuid,
  set_at        timestamptz not null default now(),
  primary key (connection_id, table_id)
);

-- 끝난 단계 가운데 회사 DB 에 쓸 것. key = step:<할 일>:<판>. 값은 보낸 뒤 비운다(원본은 단계의 산출물과 회사 테이블)
create table if not exists pro_sor_outbox (
  process_id   uuid not null references pro_sor_processes(id) on delete cascade,
  todo_id      uuid not null,
  rev          int  not null,
  tenant_id    text not null,
  key          text not null,
  case_id      text not null,
  step_id      text,
  step_name    text,
  actor        uuid,
  started_at   timestamptz,
  ended_at     timestamptz,
  fp           text not null,                       -- 산출물의 지문
  src_at       timestamptz,
  version      int  not null,                       -- 읽은 이음의 판
  tables       text[] not null default '{}',       -- 이 판이 값을 보내는 테이블
  payload      jsonb,
  state        text not null default 'wait' check (state in ('wait', 'sent', 'held', 'none')),
  seq          bigserial,
  sent_at      timestamptz,
  primary key (process_id, todo_id, rev)
);
create index if not exists pro_sor_outbox_wait on pro_sor_outbox (process_id, seq) where state in ('wait', 'held');

-- 사람이 정할 것: 두 값 · 쓸 수 없는 값 · 비어 있어 넣지 못한 행 · 이어지지 않은 칸 · 같은 대상인가
create table if not exists pro_sor_issues (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  process_id  uuid references pro_sor_processes(id) on delete cascade,
  key         text not null,
  kind        text not null,
  table_id    text,
  row_id      uuid,
  case_id     text,
  detail      jsonb not null default '{}',
  state       text not null default 'open' check (state in ('open', 'done')),
  answer      jsonb,
  answered_by uuid,
  answered_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (tenant_id, key)
);
create index if not exists pro_sor_issues_open on pro_sor_issues (tenant_id, created_at) where state = 'open';

-- 이름으로 저장한 통계(조회 계획). 볼 때마다 새로 셈한다
create table if not exists pro_sor_queries (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  connection_id uuid not null references pro_sor_connections(id) on delete cascade,
  name        text not null,
  plan        jsonb not null,
  proc_kind   text,
  proc_key    text,
  created_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists pro_sor_queries_tenant on pro_sor_queries (tenant_id);

-- 구조를 바꾼(바꾸자고 한) 목록. 백업과 전 · 후의 본문은 회사 DB 에 있다
create table if not exists pro_sor_changes (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     text not null,
  connection_id uuid not null references pro_sor_connections(id) on delete cascade,
  state         text not null check (state in ('asked', 'applied', 'refused', 'undone')),
  kind          text not null default 'change' check (kind in ('change', 'undo', 'restore')),
  of            uuid,                                -- 되돌린 변경
  said          text,                                -- 사람이 한 말
  ops           jsonb not null default '[]',
  tables        text[] not null default '{}',
  result        jsonb,
  asked_by      uuid,
  decided_by    uuid,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz
);
create index if not exists pro_sor_changes_tenant on pro_sor_changes (tenant_id, created_at desc);

-- 정의와 함께 온 꾸러미: 테이블 설계 + 이음 + 저장한 통계. 사람이 확인해야 쓰인다
create table if not exists pro_sor_packs (
  tenant_id  text not null,
  proc_key   text not null,
  pack       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, proc_key)
);

do $$
declare t text;
begin
  foreach t in array array['pro_sor_connections', 'pro_sor_processes', 'pro_sor_bindings', 'pro_sor_owners', 'pro_sor_outbox', 'pro_sor_issues', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('revoke all on %I from authenticated', t);
  end loop;
end $$;
revoke all on sequence pro_sor_outbox_seq_seq from anon, authenticated;
