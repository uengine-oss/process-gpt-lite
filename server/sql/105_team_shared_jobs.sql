-- 같은 일을 하는 팀원과 정기 작업 결과를 나누고 구독하기 (change team-shared-jobs). 다시 돌려도 안전하다(멱등).
-- 작업의 정의(pro_schedules)와 실행 기록(pro_mission_runs), 결과(pro_messages)는 있던 자리에서 읽는다. 여기에는 관계만 둔다.
-- 예약을 외래 키로 묶지 않는다: 예약이 지워진 뒤에도 구독자에게 「끝났어요」를 알려야 한다.

-- 제공: 예약 하나의 결과를 누구까지 보게 하나
create table if not exists pro_job_shares (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  schedule_id  uuid not null,
  user_id      text not null,
  reach        text not null default 'team' check (reach in ('team', 'department', 'company')),
  title        text not null,
  about        text not null default '',
  fp           text not null,                      -- 제공할 때 그 예약이 하던 일(할 일 · 스킬 · 입력). 바뀌면 멈추고 다시 묻는다
  state        text not null default 'on' check (state in ('on', 'held', 'ended')),
  reason       text,                               -- held · ended 의 까닭(정해진 낱말)
  told_paused  boolean not null default false,     -- 구독자에게 알린 멈춤 상태
  open_from    timestamptz not null default now(), -- 이 뒤에 시작한 실행의 결과만 보인다. 멈췄다가 다시 나누면 그때로 옮긴다(멈춘 동안의 결과는 나가지 않는다)
  created_at   timestamptz not null default now(),
  ended_at     timestamptz
);
create unique index if not exists pro_job_shares_one on pro_job_shares (schedule_id) where state <> 'ended';
create index if not exists pro_job_shares_tenant on pro_job_shares (tenant_id, state);

-- 구독: 사람마다 제공 하나에 하나
create table if not exists pro_job_subs (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  share_id         uuid not null references pro_job_shares(id) on delete cascade,
  user_id          text not null,
  paused_schedule  uuid,                           -- 구독하면서 본인이 멈춘 내 예약
  created_at       timestamptz not null default now(),
  ended_at         timestamptz,
  reason           text
);
create unique index if not exists pro_job_subs_one on pro_job_subs (share_id, user_id) where ended_at is null;
create index if not exists pro_job_subs_user on pro_job_subs (tenant_id, user_id) where ended_at is null;

-- 전달: 실행 하나가 구독 하나에 한 번만 간다(서버가 여럿이어도)
create table if not exists pro_job_deliveries (
  run_id      uuid not null,
  sub_id      uuid not null references pro_job_subs(id) on delete cascade,
  share_id    uuid not null references pro_job_shares(id) on delete cascade,
  tenant_id   text not null,
  message_id  uuid,
  saved       boolean not null default false,      -- 구독자가 멈춘 자기 작업이 이 사이에 돌았을 것이다
  cost_usd    double precision,                    -- 그 실행의 모델 비용(잰 뒤에)
  run_from    timestamptz,
  run_to      timestamptz,
  at          timestamptz not null default now(),
  primary key (run_id, sub_id)
);
create index if not exists pro_job_deliveries_share on pro_job_deliveries (share_id);
create index if not exists pro_job_deliveries_cost on pro_job_deliveries (at) where cost_usd is null;

-- 주기 변경 요청
create table if not exists pro_job_asks (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  share_id    uuid not null references pro_job_shares(id) on delete cascade,
  user_id     text not null,
  cron        text not null,
  cron_from   text not null,                       -- 요청할 때의 주기. 그사이 바뀌었으면 수락해도 바꾸지 않는다
  state       text not null default 'asked' check (state in ('asked', 'accepted', 'declined', 'void')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create unique index if not exists pro_job_asks_one on pro_job_asks (share_id, user_id) where state = 'asked';

-- 같은 일인지 판정한 결과: 두 글의 지문과 답만(내용 없음) — 같은 쌍을 두 번 묻지 않는다
create table if not exists pro_job_matches (
  tenant_id  text not null,
  mine_fp    text not null,
  other_fp   text not null,
  same       boolean not null,
  at         timestamptz not null default now(),
  primary key (tenant_id, mine_fp, other_fp)
);
-- 하루에 부른 판정 수(user_id '*' = 회사 전체)
create table if not exists pro_job_judge_days (
  tenant_id  text not null,
  user_id    text not null,
  day        date not null,
  n          integer not null default 0,
  primary key (tenant_id, user_id, day)
);

-- 제안: 「비슷한 작업을 하는 팀원이 있어요」 — 같은 상대로는 한 번만 묻는다
create table if not exists pro_job_offers (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  user_id      text not null,
  schedule_id  uuid not null,
  kind         text not null check (kind in ('subscribe', 'share')),
  other_key    text not null,                      -- 상대의 예약 id. 「공유할까요」와 「구독할까요」가 같은 키라, 한쪽을 거절하면 다른 쪽도 묻지 않는다
  state        text not null default 'shown' check (state in ('shown', 'dismissed', 'done')),
  message_id   uuid,
  created_at   timestamptz not null default now(),
  unique (tenant_id, user_id, schedule_id, other_key)
);
create index if not exists pro_job_offers_mine on pro_job_offers (tenant_id, user_id, state);

do $$
declare t text;
begin
  foreach t in array array['pro_job_shares','pro_job_subs','pro_job_deliveries','pro_job_asks','pro_job_matches','pro_job_judge_days','pro_job_offers'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
  end loop;
end $$;
