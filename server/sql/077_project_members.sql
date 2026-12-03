-- 프로젝트 참여자(2026-12-04 녹화, 사용자: 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 「이 자체가 하나의 단톡방이지」 — 스펙
-- openspec/specs/project-room 「프로젝트를 여럿이」, server/lib/projectMembers.js, 설계 docs/project-members/design.md).
--   pro_project_members  한 행 = 프로젝트(pro_threads kind='project') 하나에 초대받은 사람 하나. 주인은 행이 아니다 — pro_threads.user_id.
--                        state: invited(초대함 · 수락 전) · accepted(참여) · declined(거절) · left(나감 · 뺌). 다시 초대하면 같은 행이 invited 로.
--                        invited_by: 초대한 사람(주인이나 참여자), answered_at: 수락 · 거절 · 나감 시각.
--                        folder_grants: 수락할 때 이 초대가 준 폴더 권한 [{folder_id, before}] — before 는 그 전의 권한(null = 없었음). 나가거나 빠지면
--                        이 기록대로 그 권한만 되돌린다(전부터 있던 권한은 건드리지 않는다).
-- 이 테이블이 없으면 서버는 참여자가 없는 것으로 돌고(목록 비어 있음, 주인만), 초대는 503(「아직 준비 중이에요」)으로 거절한다 — 1분 뒤 다시 본다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않는다(anon 은 아무것도 못 본다). 더하기만 한다. 여러 번 돌려도 된다.

create table if not exists pro_project_members (
  thread_id     uuid not null references pro_threads(id) on delete cascade,
  user_id       uuid not null,
  state         text not null default 'invited' check (state in ('invited', 'accepted', 'declined', 'left')),
  invited_by    uuid,
  invited_at    timestamptz not null default now(),
  answered_at   timestamptz,
  folder_grants jsonb not null default '[]'::jsonb,
  primary key (thread_id, user_id)
);
-- 한 사람이 참여한(또는 초대받은) 프로젝트 — 프로젝트 목록 · 알림 카드
create index if not exists pro_project_members_user on pro_project_members (user_id, state);
alter table pro_project_members enable row level security;
revoke all on pro_project_members from anon;
