-- Classic 정의 → 회사 프로세스 지도 옮기기(rec-1815 녹화 · PLAN (c), server/lib/ontology/classic.js): Process GPT 의 프로세스 정의(proc_def)를
-- 골라 지도의 프로세스(said: 키, 제안 단계)로 옮긴다. 정의 하나에 지도 프로세스 하나 — 그 연결을 여기에 둔다.
--   pro_def_links  회사 × 정의마다 한 행. proc_key = 옮긴 지도 프로세스(키는 회사 · 정의로 정해져 다시 옮겨도 같다), def_hash = 옮길 때
--                  정의의 뜻(활동 · 흐름 · 역할)의 지문 — 지금 정의와 다르면 「정의가 바뀜」(stale)으로 보이기만 하고 지도는 고치지 않는다,
--                  activity_map = 정의의 활동 id → 지도의 일 이름, lossy = 옮기지 못한 것(양식 칸 배치 · 글 조건 · 서브프로세스 ·
--                  이벤트 · 스크립트 · 반복 · 데이터 연결 · 기한 · 역할 규칙 · 좌표 · 깊은 갈림), state linked | stale | removed
--                  (지도에서 「이 프로세스 지우기」 — 다시 옮길 수 있다).
--   pro_onto_jobs  옮기기는 작업 테이블(033)의 kind 'classic' 한 행으로 돈다. 회사마다 동시에 하나만 — 아래 색인이 막는다(여러 대여도 같다).
--   pro_corrections 의 source 에 'classic' 을 더한다(옮긴 프로세스의 「새 프로세스」 기록).
-- 원래 정의(proc_def · form_def)는 읽기만 한다. 더하기만 한다(제약은 넓히기만). 여러 번 돌려도 된다. RLS 는 켜고 정책은 두지 않는다(서버만 읽고 쓴다).

create table if not exists pro_def_links (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     text not null,
  proc_def_id   text not null,
  proc_key      text not null,
  def_hash      text not null,
  activity_map  jsonb not null default '{}'::jsonb,
  lossy         jsonb not null default '[]'::jsonb,
  state         text not null default 'linked' check (state in ('linked', 'stale', 'removed')),
  by_user       text,
  at            timestamptz not null default now(),
  unique (tenant_id, proc_def_id)
);
create index if not exists pro_def_links_proc on pro_def_links (tenant_id, proc_key);
alter table pro_def_links enable row level security;
revoke all on pro_def_links from anon;

-- 회사마다 돌고 있는 옮기기 작업은 하나
create unique index if not exists pro_onto_jobs_classic_one on pro_onto_jobs (tenant_id) where kind = 'classic' and status = 'running';

-- 옮긴 프로세스의 「새 프로세스」 기록(pro_corrections, 046)은 source 'classic' — 고친 기록에서 말로 만든 것과 구별된다
alter table pro_corrections drop constraint if exists pro_corrections_source_check;
alter table pro_corrections add constraint pro_corrections_source_check check (source in ('ai', 'person', 'said', 'classic'));
