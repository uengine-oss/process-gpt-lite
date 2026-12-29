-- 목표 보드 — 큰 과제 · 단계마다의 서술 · 체크 포인트의 담당과 날짜 · 계획 관리를 맡은 사람 · 읽은 조각 (change openspec/changes/goals-board, 서버 server/lib/projectBoard.js).
-- 줄 일곱 · 단계 · 체크 · 판정 · 근거 · 마일스톤마다 이를 단계는 096 의 테이블을 그대로 쓴다. 여기서는 더하기만 한다: 있던 행의 값은 하나도 바꾸지 않고, 옛 서버는
-- 새 열을 읽지 않으므로 이 파일을 먼저 적용해도 그대로 돈다. 여러 번 돌려도 된다. 새 서버보다 먼저 적용한다.
-- 서버만 읽고 쓴다: RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다.
--
-- 되돌리는 법: 옛 서버로 돌아가는 것만으로 충분하다(테이블과 열은 그대로 두어도 된다). 아주 걷어 내야 하면 — 그 사이 적은 과제 · 서술 · 담당 · 날짜는 사라진다 —
--   begin;
--   drop table if exists pro_project_read_chunks, pro_project_planners, pro_project_initiative_states;
--   alter table pro_project_checkpoints drop column if exists initiative_id, drop column if exists assignee_user, drop column if exists assignee_text,
--     drop column if exists starts_on, drop column if exists due_on, drop column if exists evidence_id;
--   drop table if exists pro_project_initiatives;
--   alter table pro_project_alphas drop column if exists title_by_person;
--   alter table pro_project_alpha_states drop column if exists about;
--   alter table pro_project_evidence drop column if exists name, drop column if exists place;
--   delete from pro_project_call_log where kind = 'say';
--   alter table pro_project_call_log drop constraint pro_project_call_log_kind, add constraint pro_project_call_log_kind check (kind in ('outside', 'interview', 'draft', 'skills'));
--   commit;

-- 근거가 문서일 때 화면에 보일 이름과 그 문서 안의 자리(「12쪽 그림」)
alter table pro_project_evidence add column if not exists name text;
alter table pro_project_evidence add column if not exists place text;

-- 사람이 고친 줄 이름. 거짓이면 화면은 정의의 이름을 보인다
alter table pro_project_alphas add column if not exists title_by_person boolean not null default false;
-- 이 단계가 이 프로젝트에서 무엇인지 한 줄(전체 보드)
alter table pro_project_alpha_states add column if not exists about text;

-- 큰 과제(팀 · 이니셔티브). 체크 포인트가 이것을 가리키고, 과제의 보드는 그 체크만 모아 같은 틀로 본다
create table if not exists pro_project_initiatives (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  project_id       uuid not null references pro_projects (id) on delete cascade,
  title            text not null,
  about            text,
  lead_user        uuid,
  lead_text        text,                                        -- 역할이나 팀(모델은 이름을 쓰지 않는다)
  starts_on        date,
  due_on           date,
  ord              int  not null,
  created_by_kind  text not null,
  created_by       uuid,
  evidence_id      uuid references pro_project_evidence (id) on delete set null,
  created_at       timestamptz not null default now(),
  removed_at       timestamptz,                                 -- 뺀 과제. 지우지 않는다(되돌리면 이 행이 돌아온다)
  constraint pro_project_initiatives_by check (created_by_kind in ('assistant', 'person')),
  constraint pro_project_initiatives_days check (due_on >= starts_on)
);
create index if not exists pro_project_initiatives_project on pro_project_initiatives (project_id, ord);
create index if not exists pro_project_initiatives_evidence on pro_project_initiatives (evidence_id) where evidence_id is not null;

-- 과제마다 그 단계가 무엇인지 한 줄
create table if not exists pro_project_initiative_states (
  tenant_id               text not null,
  initiative_id           uuid not null references pro_project_initiatives (id) on delete cascade,
  project_alpha_state_id  uuid not null references pro_project_alpha_states (id) on delete cascade,
  about                   text not null,
  primary key (initiative_id, project_alpha_state_id)
);
create index if not exists pro_project_initiative_states_state on pro_project_initiative_states (project_alpha_state_id);

-- 체크 포인트: 어느 과제의 것인지(비면 함께하는 것) · 담당 · 날짜 · 어디에서 찾은 일인지(이루었다는 근거는 판정 기록에 있다)
alter table pro_project_checkpoints add column if not exists initiative_id uuid references pro_project_initiatives (id) on delete set null;
alter table pro_project_checkpoints add column if not exists assignee_user uuid;
alter table pro_project_checkpoints add column if not exists assignee_text text;
alter table pro_project_checkpoints add column if not exists starts_on date;
alter table pro_project_checkpoints add column if not exists due_on date;
alter table pro_project_checkpoints add column if not exists evidence_id uuid references pro_project_evidence (id) on delete set null;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.pro_project_checkpoints'::regclass and conname = 'pro_project_checkpoints_days') then
    alter table pro_project_checkpoints add constraint pro_project_checkpoints_days check (due_on >= starts_on);
  end if;
end $$;
create index if not exists pro_project_checkpoints_initiative on pro_project_checkpoints (initiative_id) where initiative_id is not null;
create index if not exists pro_project_checkpoints_evidence on pro_project_checkpoints (evidence_id) where evidence_id is not null;

-- 주인이 「계획 관리」를 맡긴 사람. 지금도 함께하는 사람이고, 이 행이 그 사람이 (마지막으로) 참여한 뒤의 것일 때만 힘이 있다 — 나갔다가 다시 들어와도 되살아나지 않는다
create table if not exists pro_project_planners (
  tenant_id   text not null,
  project_id  uuid not null references pro_projects (id) on delete cascade,
  user_id     uuid not null,
  granted_by  uuid not null,
  granted_at  timestamptz not null default now(),
  primary key (project_id, user_id)
);

-- 자료를 조각내 읽은 것. 같은 내용(fp)을 같은 방법(reader — 프롬프트 · 모델의 지문)으로 다시 읽지 않는다. 주인이 볼 수 있는 자료에서 읽은 것이라 주인마다 따로 둔다.
-- 목표가 아니라 다시 읽지 않으려는 기억이다: 지워도 잃는 것이 없고, 오래 쓰지 않은 행은 쓸 때 지운다
create table if not exists pro_project_read_chunks (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  project_id   uuid not null references pro_projects (id) on delete cascade,
  user_id      uuid not null,
  source       text not null,                                   -- 'chat' · 'card:<메시지>' · 'folder:<지식>:<경로>' · 'mail:<id>'
  message_ids  uuid[] not null default '{}',                    -- 이 조각에 든 메시지. 하나라도 지워졌으면 쓰지 않고 지운다(인용이 남지 않게)
  fp           text not null,
  reader       text not null,
  found        jsonb not null,
  created_at   timestamptz not null default now(),
  used_at      timestamptz not null default now(),
  constraint pro_project_read_chunks_once unique (project_id, user_id, fp, reader)
);
create index if not exists pro_project_read_chunks_used on pro_project_read_chunks (used_at);

-- 말로 고치기는 스킬 찾기와 따로 센다
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.pro_project_call_log'::regclass and conname = 'pro_project_call_log_kind' and pg_get_constraintdef(oid) like '%say%') then
    alter table pro_project_call_log drop constraint if exists pro_project_call_log_kind;
    alter table pro_project_call_log add constraint pro_project_call_log_kind check (kind in ('outside', 'interview', 'draft', 'skills', 'say'));
  end if;
end $$;

do $$
declare t text;
begin
  foreach t in array array['pro_project_initiatives', 'pro_project_initiative_states', 'pro_project_planners', 'pro_project_read_chunks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
