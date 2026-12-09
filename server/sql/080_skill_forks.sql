-- 스킬의 「내 fork」(2026-12-09 — 스펙 openspec/changes/skill-fork-lifecycle specs/skill-lifecycle, 설계 design.md, server/lib/folders/skillForks.js).
--   내 fork  = 스킬 폴더(pro_folders kind='skill')의 변형 하나(pro_folder_variations, kind 'person', source.skill_fork = true). 사람 한 명과
--              스킬 하나에 살아 있는(open · ready · conflicted) fork 는 하나다 — 아래 부분 유일 색인이 서버 여러 대에서도 지킨다.
--   pro_skill_fork_runs  한 행 = 그 사람의 턴이 fork 의 파일을 실제로 읽은 실행 하나(언제 · 결과 · 답 메시지 · 파일 카드). 답 본문과 파일은
--              복사하지 않고 메시지를 가리킨다. fork 가 닫히면(모두 반영됨 · 버림) 그 행들을 지운다.
-- 이 테이블과 색인이 없으면 서버는 fork 기능을 끄고 예전처럼 돈다(실행마다 변형 + 반영 요청) — 1분 뒤 다시 본다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 여러 번 돌려도 된다.

create table if not exists pro_skill_fork_runs (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  folder_id        uuid not null references pro_folders(id) on delete cascade,
  variation_id     uuid not null references pro_folder_variations(id) on delete cascade,
  user_id          text not null,
  thread_id        uuid,
  conversation_id  text,
  message_id       uuid,
  file_ids         jsonb not null default '[]'::jsonb,
  status           text not null default 'done',
  created_at       timestamptz not null default now()
);
alter table pro_skill_fork_runs drop constraint if exists pro_skill_fork_runs_status_check;
alter table pro_skill_fork_runs add constraint pro_skill_fork_runs_status_check check (status in ('done', 'failed', 'stopped'));
-- 후보 하나의 실행(최근 것부터)
create index if not exists pro_skill_fork_runs_variation on pro_skill_fork_runs (variation_id, created_at desc);
-- 사람마다 스킬마다 살아 있는 fork 하나
create unique index if not exists pro_folder_variations_skill_fork on pro_folder_variations (folder_id, holder_id)
  where (source->>'skill_fork') = 'true' and status in ('open', 'ready', 'conflicted');
-- 한 사람의 턴이 읽는 사용 중 fork 목록
create index if not exists pro_folder_variations_fork_holder on pro_folder_variations (holder_id)
  where (source->>'skill_fork') = 'true' and status in ('open', 'ready', 'conflicted');
alter table pro_skill_fork_runs enable row level security;
revoke all on pro_skill_fork_runs from anon;
revoke all on pro_skill_fork_runs from authenticated;
