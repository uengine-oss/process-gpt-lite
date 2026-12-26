-- 프로세스 패키지 설치 기록 (change company-process-examples). 다시 돌려도 안전하다(멱등).
-- 회사 · 패키지 · 도는 곳(등록된 정의 · 회사 프로세스 지도)마다 한 줄. 어느 저장소의 어느 커밋에서 받았고 무엇을 넣었나, 넣는 중이면 되돌릴 목록.
-- 「설치됨」은 이 줄이 'on' 이고 그 프로세스가 실제로 있을 때다(프로세스가 휴지통에 가면 설치된 것이 아니다 — lib/packages/install.js).
create table if not exists pro_packages (
  tenant_id    text not null,
  package_id   text not null,
  engine       text not null check (engine in ('def', 'map')),
  state        text not null check (state in ('installing', 'on')),
  version      text not null,
  repo         text not null,
  commit_sha   text not null,
  digest       text not null,
  proc_key     text not null,
  name         text not null,
  parts        jsonb not null default '{}'::jsonb,   -- 넣은 것: 정의와 양식의 지문 · 스킬의 이름과 지문 · 회사 자료 이음의 판
  run          uuid,                                 -- 지금 넣는 중인 설치 하나(함께 넣는 패키지는 같은 run)
  undo         jsonb not null default '[]'::jsonb,   -- 넣는 중에 한 일 — 멈추면 거꾸로 되돌린다
  was          jsonb,                                -- 새 버전으로 바꾸는 중이면 그 전의 줄
  lease_until  timestamptz,                          -- 이때까지 끝나지 않으면 멈춘 것으로 보고 되돌린다
  installed_by uuid,
  installed_at timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (tenant_id, package_id, engine)
);
create index if not exists pro_packages_run on pro_packages (run) where run is not null;
alter table pro_packages enable row level security;
revoke all on pro_packages from public, anon, authenticated;
