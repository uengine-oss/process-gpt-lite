-- 프로젝트 참여자(2026-12-04 녹화, 사용자: 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 「이 자체가 하나의 단톡방이지」 — 스펙
-- openspec/specs/project-room 「프로젝트를 여럿이」, server/lib/projectMembers.js, 설계 docs/project-members/design.md).
--   pro_project_members  한 행 = 프로젝트(pro_threads kind='project') 하나에 초대받은 사람 하나. 주인은 행이 아니다 — pro_threads.user_id.
--                        state: invited(초대함 · 수락 전) · accepted(참여) · declined(거절) · left(스스로 나감) · removed(주인이 뺌 · 팀에서 빠짐).
--                        다시 초대하면 같은 행이 invited 로 — removed 는 주인만 다시 초대한다.
--                        invited_by: 초대한 사람(주인이나 참여자), answered_at: 수락 · 거절 · 나감 시각.
--                        tenant_id: 초대한 회사(요청의 테넌트, 비울 수 없다). 한 계정이 여러 회사에 있을 수 있어, 서버는 행을 읽고 쓸 때마다
--                        이 회사의 행만 본다 — 다른 회사의 주소로 들어온 같은 사람은 이 행으로 방을 열지 못한다. 키도 회사마다
--                        (thread_id, user_id, tenant_id)라 한 회사의 행이 다른 회사의 초대를 막지 않는다. 이 열이 없던 앞 초안의 행(null)은
--                        어느 회사의 것도 아니어서 지운다.
--                        folder_grants: 수락할 때 이 초대가 준 폴더 권한 [{folder_id, before, role}] — before 는 그 전의 권한(null = 없었음).
--                        나가거나 빠지면 이 기록대로 그 권한만 되돌린다(전부터 있던 권한, 그 뒤에 누가 바꾼 권한은 건드리지 않는다).
--   트리거 pro_project_members_folder_changed: 이 기록 밖에서(폴더 공유 화면 등) 그 사람의 폴더 권한 행이 바뀌거나 지워지면 그 폴더의 기록을
--                        지운다 — 그 뒤의 권한은 이 초대가 준 것이 아니므로 나갈 때 되돌리지 않는다. 서버가 초대로 권한을 주고 되돌릴 때는 같은
--                        트랜잭션에서 pgl.project_grant='on' 을 켜 두어 기록이 지워지지 않는다.
-- 이 테이블이 없으면 서버는 참여자가 없는 것으로 돌고(목록 비어 있음, 주인만), 초대는 503(「아직 준비 중이에요」)으로 거절한다 — 1분 뒤 다시 본다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 앞 초안의 테이블은 고쳐 쓴다(상태 확인 제약은
-- 넓혀 다시 만들고, 회사가 없는 행은 지우고 키에 회사를 넣는다). 여러 번 돌려도 된다.

create table if not exists pro_project_members (
  thread_id     uuid not null references pro_threads(id) on delete cascade,
  user_id       uuid not null,
  state         text not null default 'invited' check (state in ('invited', 'accepted', 'declined', 'left', 'removed')),
  invited_by    uuid,
  invited_at    timestamptz not null default now(),
  answered_at   timestamptz,
  folder_grants jsonb not null default '[]'::jsonb,
  tenant_id     text not null,
  primary key (thread_id, user_id, tenant_id)
);
-- (a table made by an earlier draft of this file: the company it was invited in — rows without one are nobody's and go; the key is per company)
alter table pro_project_members add column if not exists tenant_id text;
delete from pro_project_members where tenant_id is null;
alter table pro_project_members alter column tenant_id set not null;
do $$
begin
  if not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
                  where i.indrelid = 'pro_project_members'::regclass and i.indisprimary and a.attname = 'tenant_id') then
    alter table pro_project_members drop constraint if exists pro_project_members_pkey;
    alter table pro_project_members add constraint pro_project_members_pkey primary key (thread_id, user_id, tenant_id);
  end if;
end $$;
-- (a table made by an earlier draft of this file: the state check gains 'removed' — dropped and made again, same name)
alter table pro_project_members drop constraint if exists pro_project_members_state_check;
alter table pro_project_members add constraint pro_project_members_state_check check (state in ('invited', 'accepted', 'declined', 'left', 'removed'));
-- 한 사람이 참여한(또는 초대받은) 프로젝트 — 프로젝트 목록 · 알림 카드
create index if not exists pro_project_members_user on pro_project_members (user_id, state);
-- 한 회사에서 한 사람이 참여한 프로젝트 · 한 사람이 보낸 초대(팀에서 빠질 때)
create index if not exists pro_project_members_tenant_user on pro_project_members (tenant_id, user_id, state);
create index if not exists pro_project_members_tenant_inviter on pro_project_members (tenant_id, invited_by) where state = 'invited';
alter table pro_project_members enable row level security;
revoke all on pro_project_members from anon;
revoke all on pro_project_members from authenticated;

-- 폴더 권한 행이 이 초대의 기록 밖에서 바뀌면, 그 폴더에 대한 이 사람의 초대 기록을 지운다(위 설명)
create or replace function pro_project_members_folder_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who text;
  fid uuid;
begin
  if coalesce(current_setting('pgl.project_grant', true), '') = 'on' then return null; end if;
  if old.principal_type <> 'user' then return null; end if;
  who := old.principal_id;
  fid := old.folder_id;
  if who !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  update pro_project_members p
     set folder_grants = coalesce((select jsonb_agg(g) from jsonb_array_elements(p.folder_grants) g where g->>'folder_id' <> fid::text), '[]'::jsonb)
   where p.user_id = who::uuid
     and p.folder_grants @> jsonb_build_array(jsonb_build_object('folder_id', fid::text));
  return null;
end;
$$;
revoke all on function pro_project_members_folder_changed() from public, anon;
drop trigger if exists pro_project_members_folder_changed on pro_folder_members;
create trigger pro_project_members_folder_changed after update or delete on pro_folder_members
  for each row execute function pro_project_members_folder_changed();
