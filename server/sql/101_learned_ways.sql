-- 배운 방식 (change learn-from-raised-model). 다시 돌려도 안전하다(멱등).
-- 배운 방식의 내용은 스킬 폴더(git)에만 있다. 여기에는 상태와 숫자만 둔다. 한 번 쓴 기록은 pro_model_retry 에 job='way' 로 남는다.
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
alter table pro_learned_drafts enable row level security;
revoke all on pro_learned_drafts from public, anon, authenticated;

alter table pro_model_retry add column if not exists version integer;        -- job='way': 그때 쓴 판
create index if not exists pro_model_retry_way on pro_model_retry (tenant_id, skill, created_at desc) where job = 'way';
create index if not exists pro_model_retry_way_open on pro_model_retry (created_at) where job = 'way' and state in ('running', 'watching');
alter table pro_model_retry_settings add column if not exists learn_enabled boolean not null default false;

-- 실행 하나의 비용(lib/plans/meter.js 가 run: 꼬리표에서 옮긴다)
alter table pro_billing_usage add column if not exists run_id text;
create index if not exists pro_billing_usage_run on pro_billing_usage (tenant_id, run_id) where run_id is not null;
