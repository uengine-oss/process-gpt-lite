-- 더 높은 모델로 올리기 (change raise-model-and-learn). 다시 돌려도 안전하다(멱등).
-- 올린 기록은 단계별 모델 전환의 실행 기록(pro_model_retry)에 job='raise' 로 남긴다. 요청 · 답 · 파일의 내용은 두지 않는다 —
-- note(무엇이 아쉬웠나)는 턴의 주인 서버가 가져갈 때까지만 있고 가져가면 비운다.
alter table pro_model_retry add column if not exists thread_id uuid references pro_threads(id) on delete cascade;
alter table pro_model_retry add column if not exists target text;            -- 일하는 중이면 턴 id, 끝난 답이면 메시지 id
alter table pro_model_retry add column if not exists said_id uuid;           -- 올린 일을 시킨 사람의 메시지
alter table pro_model_retry add column if not exists conv text;
alter table pro_model_retry add column if not exists from_rung text;
alter table pro_model_retry add column if not exists to_rung text;
alter table pro_model_retry add column if not exists tools jsonb;            -- 바깥에 한 일이 있는 도구의 이름과 됨 · 결과 모름
alter table pro_model_retry add column if not exists choice text;            -- keep · reuse · stay
alter table pro_model_retry add column if not exists reason text;            -- 끝난 까닭(정해진 낱말)
alter table pro_model_retry add column if not exists note text;
alter table pro_model_retry add column if not exists counted boolean not null default false;
alter table pro_model_retry add column if not exists day date;
alter table pro_model_retry add column if not exists beat_at timestamptz;
-- 끝나지 않은 올리기는 턴(끝난 답이면 메시지)마다 하나
create unique index if not exists pro_model_retry_raise_one on pro_model_retry (tenant_id, target)
  where job = 'raise' and state in ('asked', 'taken', 'choosing', 'running');
create index if not exists pro_model_retry_raise_day on pro_model_retry (tenant_id, user_id, day) where job = 'raise' and counted;
create index if not exists pro_model_retry_raise_live on pro_model_retry (beat_at) where job = 'raise' and state in ('asked', 'taken', 'choosing', 'running');

alter table pro_model_retry_settings add column if not exists raise_enabled boolean not null default false;
alter table pro_model_retry_settings add column if not exists raise_day_limit integer not null default 10;

-- 회사 밖 모델로 보내도 된다는 허락: 사람 · 방 · 제공자마다 한 번
create table if not exists pro_model_consents (
  tenant_id  text not null,
  user_id    text not null,
  thread_id  uuid not null references pro_threads(id) on delete cascade,
  provider   text not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id, thread_id, provider)
);
alter table pro_model_consents enable row level security;
revoke all on pro_model_consents from public, anon, authenticated;
