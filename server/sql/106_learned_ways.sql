-- 배운 방식 (change learn-from-raised-model). 다시 돌려도 안전하다(멱등).
-- 배운 방식의 내용은 스킬 폴더(git)에만 있다. 여기에는 상태와 숫자, 그리고 거른 사례만 둔다. 한 번 쓴 기록은 pro_model_retry 에 job='way' 로 남는다.
create table if not exists pro_learned_ways (
  tenant_id    text not null,
  skill        text not null,
  user_id      text not null,
  msg_id       uuid,                                  -- 배운 답(두 번 저장하지 않게)
  version      integer not null default 1,
  versions     jsonb not null default '[]'::jsonb,    -- [{v, sha, run, cost, at}] — run: 배운 그 일의 올린 실행
  paused       boolean not null default false,
  failures     integer not null default 0,            -- 이어진 못 함
  since        timestamptz not null default now(),    -- 이어진 못 함을 세기 시작한 때(새 판 · 다시 켜기)
  last_used_at timestamptz,
  removed_at   timestamptz,                           -- 거둠: 쓰지 않고, 되살릴 수 있다
  created_at   timestamptz not null default now(),
  primary key (tenant_id, skill)
);
create index if not exists pro_learned_ways_person on pro_learned_ways (tenant_id, user_id);
alter table pro_learned_ways enable row level security;
revoke all on pro_learned_ways from public, anon, authenticated;

-- 저장하기 전의 초안: 본인만 보고, 저장하면 글을 비운다. 저장하지 않은 것은 기록 보관 기한 뒤 지운다
create table if not exists pro_learned_drafts (
  tenant_id   text not null,
  msg_id      uuid not null references pro_messages(id) on delete cascade,
  user_id     text not null,
  kind        text not null,                          -- new · again · fork
  skill       text,
  state       text not null,                          -- making · ready · blocked · failed · saving · saved
  name        text,
  description text,
  body        text,
  marks       jsonb not null default '[]'::jsonb,     -- 거르기에 걸린 자리 [{text, why}]
  run_id      text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (tenant_id, msg_id)
);
alter table pro_learned_drafts add column if not exists tries integer not null default 0;  -- 만들고 저장하며 모델을 부른 횟수(답마다 상한)
alter table pro_learned_drafts add column if not exists doing jsonb;                       -- 지금 하는 일 {step, n, of} (화면)
alter table pro_learned_drafts add column if not exists decided jsonb;                     -- 통합 판단 {do, to, why, near, unseen}
alter table pro_learned_drafts add column if not exists checked jsonb;                     -- 회귀 확인 {sha, cases, hidden, broken, calls, base}
alter table pro_learned_drafts add column if not exists case_id uuid;                      -- 이 답에서 만든 사례
alter table pro_learned_drafts add column if not exists spend_run text;                    -- 이 배우기의 모델 비용(run 꼬리표)
alter table pro_learned_drafts enable row level security;
revoke all on pro_learned_drafts from public, anon, authenticated;

-- 글을 쓰는 자리: 폴더의 글을 바꾸는 저장 하나가 차지한다 {by, sha}. 때가 비었거나 오래되었으면 다른 저장이 차지할 수 있다
alter table pro_learned_ways add column if not exists writing jsonb;
alter table pro_learned_ways add column if not exists writing_at timestamptz;
alter table pro_learned_ways add column if not exists links text[];                        -- 상위 방식: 이어 주는 방식들의 이름

-- 사례(원본): 스킬 본문은 여기 있는 사례들에서 다시 써진다. 고객 내용을 거른 글만 담고 본인만 쓴다. 그 답을 지우면 함께 지워진다
create table if not exists pro_learned_cases (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  text not null,
  user_id    text not null,
  skill      text,                                    -- 이 사례를 맡은 방식(또는 내 fork 를 둔 회사 스킬). 비었으면 따로 둔 사례
  msg_id     uuid references pro_messages(id) on delete cascade,
  situation  text not null,                           -- 어떤 부탁이었나(일반적인 말)
  must       jsonb not null default '[]'::jsonb,      -- 되었는지 보는 조건 [글]
  solved     jsonb not null default '{}'::jsonb,      -- 어떻게 해냈나 {steps, stuck}
  hidden     boolean not null default false,          -- 고칠 때 보여 주지 않고 확인에만 쓴다
  base       jsonb,                                   -- 지금 판이 이 사례에서 낸 결과 {sha, ok}
  created_at timestamptz not null default now()
);
create unique index if not exists pro_learned_cases_answer on pro_learned_cases (tenant_id, msg_id) where msg_id is not null;
create index if not exists pro_learned_cases_person on pro_learned_cases (tenant_id, user_id, skill);
alter table pro_learned_cases enable row level security;
revoke all on pro_learned_cases from public, anon, authenticated;

-- 한 실행이 읽은 배운 방식(함께 불린 것을 센다). 기록 보관 기한 뒤 지운다
create table if not exists pro_learned_reads (
  tenant_id text not null, user_id text not null, run_id text not null, skill text not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, run_id, skill)
);
create index if not exists pro_learned_reads_person on pro_learned_reads (tenant_id, user_id, created_at);
alter table pro_learned_reads enable row level security;
revoke all on pro_learned_reads from public, anon, authenticated;

-- 함께 불리는 두 방식에 상위 방식을 제안한 기록(짝마다 한 번)
create table if not exists pro_learned_links (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null, user_id text not null, a text not null, b text not null,
  state text not null default 'found',                -- found · making · ready · none · failed · declined · saved · expired(답이 없어 글을 지움 — 다시 제안하지 않게 짝만 남김)
  name text, description text, body text, why text, times integer, checked jsonb, skill text,
  tries integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (tenant_id, user_id, a, b)
);
alter table pro_learned_links enable row level security;
revoke all on pro_learned_links from public, anon, authenticated;

-- 회사가 하루에 배우기를 몇 번 돌렸나(여러 서버가 같은 행을 조건부로 올린다)
create table if not exists pro_learned_days (
  tenant_id text not null, day date not null, jobs integer not null default 0, calls integer not null default 0,
  primary key (tenant_id, day)
);
alter table pro_learned_days add column if not exists people jsonb not null default '{}'::jsonb;  -- 사람마다 몇 번 {user_id: n}
alter table pro_learned_days enable row level security;
revoke all on pro_learned_days from public, anon, authenticated;
alter table pro_model_retry_settings add column if not exists learn_day_limit integer not null default 30;

alter table pro_model_retry add column if not exists version integer;        -- job='way': 그때 쓴 판
create index if not exists pro_model_retry_way on pro_model_retry (tenant_id, skill, created_at desc) where job = 'way';
create index if not exists pro_model_retry_way_open on pro_model_retry (created_at) where job = 'way' and state in ('running', 'watching');
alter table pro_model_retry_settings add column if not exists learn_enabled boolean not null default false;

-- 실행 하나의 비용(lib/plans/meter.js 가 run: 꼬리표에서 옮긴다)
alter table pro_billing_usage add column if not exists run_id text;
create index if not exists pro_billing_usage_run on pro_billing_usage (tenant_id, run_id) where run_id is not null;
