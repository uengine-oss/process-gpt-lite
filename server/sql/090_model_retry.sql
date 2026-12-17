-- Only the execution key and a server-defined recipe, never inputs, outputs or provider errors.
create table if not exists pro_model_retry (
  tenant_id text not null, user_id text not null, run_id text not null,
  job text not null, state text not null, method integer, recipe_hash text, skill text,
  created_at timestamptz not null default current_timestamp,
  saved_at timestamptz,
  primary key (tenant_id, user_id, run_id)
);
alter table pro_model_retry add column if not exists saved_at timestamptz;
create index if not exists pro_model_retry_saved_at on pro_model_retry(tenant_id,user_id,job,saved_at desc nulls last,run_id desc) where state='saved';
alter table pro_model_retry enable row level security;
revoke all on pro_model_retry from public, anon, authenticated;

-- 회사 설정(설정 › 시스템 설정 › 단계별 모델 전환, 관리자): 회사 하나에 한 행, 행이 없으면 꺼짐. steps 는 네 단계의 모델 별칭 · 1회 최대 비용 ·
-- 켜기(lib/modelRetry.js STEPS — Opus 는 기본 꺼짐). 다른 회사 설정(pro_link_preview_settings 등)처럼 RLS 를 켜고 정책은 두지 않는다(서버만).
create table if not exists pro_model_retry_settings (
  tenant_id text primary key,
  enabled boolean not null default false,
  steps jsonb not null default '[]'::jsonb,
  budget integer not null default 6000 check (budget >= 0),
  retention_days integer not null default 90 check (retention_days between 1 and 3650),
  updated_by uuid,
  updated_at timestamptz not null default current_timestamp
);
alter table pro_model_retry_settings enable row level security;
revoke all on pro_model_retry_settings from public, anon, authenticated;
-- 보관 기한이 지난 기록 정리(lib/modelRetrySettings.js sweepExpired — 저장된 기록은 남김)
create index if not exists pro_model_retry_expiry on pro_model_retry(created_at) where state <> 'saved';
