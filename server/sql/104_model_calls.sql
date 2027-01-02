-- 모델 호출 기록 (change openspec/changes/model-call-trace, server/lib/modelTrace.js · routes/modelTrace.js).
--   pro_model_runs        한 행 = 한 번의 일(실행). 그 안의 호출을 세고 더한 값. 목록과 찾기는 이 테이블만 읽는다.
--   pro_model_spans       한 행 = 모델 호출 하나, 호출을 묶은 단계, 에이전트에 맡긴 일 하나. 값만 둔다(모델 · 한도 · 토큰 · 걸린 시간 · 끝난 까닭).
--                         넣은 글과 받은 글은 두지 않는다. 14일 뒤 지운다(PRO_MODEL_TRACE_DAYS).
--   pro_model_bodies      넣은 글과 받은 글. 관리자가 자기 실행에 대해 켠 때만 생기고 그 사람만 읽는다. expires_at 이 지나면 읽지 못하고, 곧 지운다.
--                         가져온 방의 메시지를 지우면 body 를 비운다(아래 방아쇠).
--   pro_model_prompts     프롬프트 틀(이름 · 내용의 해시). 틀에는 채운 값이 없다.
--   pro_model_trace_settings  회사마다 한 행: 값 기록 켜기(행이 없으면 켬)
--   pro_model_trace_people    본문을 남기기로 한 관리자와 보관할 날 수
--   pro_model_trace_days      회사 · 날마다 남긴 호출 수와, 상한을 넘어 남기지 않은 수
--   pro_model_trace_sweeps    오래된 것을 마지막으로 지운 때(여러 서버 가운데 하나만 지운다) · 방에서 말을 지운 때(room:<방>, 하루 뒤 지운다)
-- 서버(BFF · 작업 파드)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않는다. 여러 번 돌려도 된다.

create table if not exists pro_model_runs (
  tenant_id     text not null,
  run_id        text not null,
  user_id       text,
  feature       text not null,
  job           text,
  prompts       text[] not null default '{}',
  started_at    timestamptz not null,
  ended_at      timestamptz not null,
  calls         integer not null default 0,
  errors        integer not null default 0,
  cuts          integer not null default 0,
  input_tokens  bigint not null default 0,
  output_tokens bigint not null default 0,
  reasoning_tokens bigint not null default 0,
  primary key (tenant_id, run_id)
);
create index if not exists pro_model_runs_recent on pro_model_runs (tenant_id, started_at desc, run_id);
create index if not exists pro_model_runs_bad on pro_model_runs (tenant_id, started_at desc) where errors > 0 or cuts > 0;
create index if not exists pro_model_runs_old on pro_model_runs (ended_at);

create table if not exists pro_model_spans (
  tenant_id  text not null,
  run_id     text not null,
  span_id    text not null,
  parent_id  text,
  kind       text not null check (kind in ('call', 'step', 'agent')),
  name       text not null,
  status     text not null check (status in ('ok', 'cut', 'error')),
  started_at timestamptz not null,
  ms         integer not null,
  attrs      jsonb not null default '{}'::jsonb,
  links      jsonb,
  primary key (tenant_id, run_id, span_id)
);
create index if not exists pro_model_spans_old on pro_model_spans (started_at);

create table if not exists pro_model_bodies (
  tenant_id  text not null,
  run_id     text not null,
  span_id    text not null,
  user_id    text not null,
  thread_id  text not null,
  at         timestamptz not null,
  expires_at timestamptz not null,
  body       text,
  primary key (tenant_id, run_id, span_id)
);
create index if not exists pro_model_bodies_old on pro_model_bodies (expires_at);
create index if not exists pro_model_bodies_thread on pro_model_bodies (thread_id) where body is not null;
create index if not exists pro_model_bodies_user on pro_model_bodies (tenant_id, user_id);

create table if not exists pro_model_prompts (
  tenant_id text not null,
  name      text not null,
  version   text not null,
  source    text not null,
  template  text not null,
  last_at   timestamptz not null default now(),
  primary key (tenant_id, name, version)
);
create index if not exists pro_model_prompts_old on pro_model_prompts (last_at);

-- 그림 PDF 읽기를 맡긴 쪽의 실행(W3C traceparent). 작업 파드가 이어받아 같은 실행으로 남긴다. 영상 읽기는 source 안에 담는다.
alter table if exists pro_pdf_page_jobs add column if not exists trace text;

create table if not exists pro_model_trace_settings (
  tenant_id  text primary key,
  enabled    boolean not null default true,
  updated_by text,
  updated_at timestamptz not null default now()
);
create table if not exists pro_model_trace_people (
  tenant_id text not null,
  user_id   text not null,
  days      integer not null check (days between 1 and 30),
  since     timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create table if not exists pro_model_trace_days (
  tenant_id text not null,
  day       date not null,
  calls     bigint not null default 0,
  dropped   bigint not null default 0,
  primary key (tenant_id, day)
);
create table if not exists pro_model_trace_sweeps (
  kind text primary key,
  at   timestamptz not null
);

-- 사람의 메시지를 지우거나 다른 방(휴지통)으로 옮기면 그 방에서 가져온 본문을 비운다. 방이나 대화를 지워 함께 없어져도 같다. 어느 방의 일인지 모르는
-- 호출은 본문을 처음부터 남기지 않는다(지울 때 찾을 수 없다). 이 일이 실패해도 메시지는 지워진다(본문은 보관 기간이 끝나면 없어진다).
-- 지운 때도 적어 둔다: 그때 아직 끝나지 않았거나 적지 않은 호출의 본문이 뒤늦게 들어오지 않게. 본문을 켠 사람이 없으면 적지 않는다.
create or replace function pro_model_bodies_forget() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    update pro_model_bodies b set body = null
      where b.body is not null and b.thread_id in (select distinct g.thread_id::text from gone g where g.role = 'user');
    if exists (select 1 from pro_model_trace_people) then
      insert into pro_model_trace_sweeps (kind, at) select distinct 'room:' || g.thread_id, clock_timestamp() from gone g where g.role = 'user' and g.thread_id is not null order by 1
        on conflict (kind) do update set at = excluded.at;
    end if;
  exception when others then
    raise warning 'pro_model_bodies_forget: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function pro_model_bodies_forget() from public;
drop trigger if exists pro_model_bodies_forget on pro_messages;
create trigger pro_model_bodies_forget after delete on pro_messages referencing old table as gone for each statement execute function pro_model_bodies_forget();
create or replace function pro_model_bodies_left() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    update pro_model_bodies set body = null where body is not null and thread_id = old.thread_id::text;
    if exists (select 1 from pro_model_trace_people) then
      insert into pro_model_trace_sweeps (kind, at) values ('room:' || old.thread_id, clock_timestamp()) on conflict (kind) do update set at = excluded.at;
    end if;
  exception when others then
    raise warning 'pro_model_bodies_left: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function pro_model_bodies_left() from public;
drop trigger if exists pro_model_bodies_left on pro_messages;
create trigger pro_model_bodies_left after update of thread_id on pro_messages for each row
  when (old.thread_id is distinct from new.thread_id and old.role = 'user') execute function pro_model_bodies_left();
-- 프로젝트는 메시지를 옮기지 않고 방의 종류만 바꿔 휴지통으로 간다(lib/roomTrash.js).
create or replace function pro_model_bodies_trashed() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    update pro_model_bodies set body = null where body is not null and thread_id = new.id::text;
    if exists (select 1 from pro_model_trace_people) then
      insert into pro_model_trace_sweeps (kind, at) values ('room:' || new.id, clock_timestamp()) on conflict (kind) do update set at = excluded.at;
    end if;
  exception when others then
    raise warning 'pro_model_bodies_trashed: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function pro_model_bodies_trashed() from public;
drop trigger if exists pro_model_bodies_trashed on pro_threads;
create trigger pro_model_bodies_trashed after update of kind on pro_threads for each row
  when (old.kind is distinct from new.kind and new.kind = 'project_trash') execute function pro_model_bodies_trashed();

do $$
declare t text;
begin
  foreach t in array array['pro_model_runs', 'pro_model_spans', 'pro_model_bodies', 'pro_model_prompts', 'pro_model_trace_settings', 'pro_model_trace_people', 'pro_model_trace_days', 'pro_model_trace_sweeps'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
  end loop;
end $$;
