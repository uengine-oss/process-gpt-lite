-- 가드레일 변경 기록 — 증거(2026-12-02, 사용자: 「조직설정에서 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일 설정을 할 수
-- 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」 — 스펙 openspec/specs/guardrails, server/lib/policy/guardrails.js).
--   pro_guardrail_changes  한 행 = 정책(가드레일 항목) 하나를 바꾼 일 하나. before · after: {decide, sites}(가드레일 항목) 또는 {enabled, decide}(다른 정책의 켜기 · 끄기),
--                       scope: 바꾼 뒤의 사이트 범위(호스트 이름 배열, 빈 배열 = 모든 사이트), actor_id · actor_name: 바꾼 관리자와 그때의 이름,
--                       via: settings(설정 화면) · chat(채팅의 확인 카드), instruction: 지시한 말 그대로(채팅: 관리자의 메시지, 설정: 적은 까닭 — 없으면 ''),
--                       thread_id · message_id: 채팅에서 지시한 메시지(설정에서는 null), card_id: 그 지시로 만든 확인 카드.
-- 가드레일 항목은 PUT /api/guardrails/:id 와 채팅의 확인 카드로만 바뀐다: 회사마다 한 번에 하나씩(트랜잭션 · 회사별 잠금), 바뀌기 전 값을 그 안에서
-- 읽고, 정책 행과 이 행을 한 문장(CTE)으로 함께 쓴다 — 둘 다 쓰이거나 둘 다 안 쓰인다. 이 테이블이 없으면 서버는 가드레일 항목을 바꾸지 않는다
-- (「변경 기록 테이블이 아직 없어 바꾸지 않았어요」). 가드레일이 아닌 정책의 켜기 · 끄기는 테이블이 있을 때 남긴다.
-- 서버(BFF)만 읽고 쓴다(GET /api/policies/:id/changes — 회사 사람 누구나 누가 · 언제 · 무엇을 바꿨는지, 지시한 말은 관리자와 말한 본인만).
-- RLS 는 켜고 정책은 두지 않는다. anon 은 아무것도 못 본다. 더하기만 한다. 여러 번 돌려도 된다.

create table if not exists pro_guardrail_changes (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  policy_id    text not null,
  before       jsonb,
  after        jsonb not null,
  scope        jsonb not null default '[]'::jsonb,
  actor_id     uuid,
  actor_name   text,
  via          text not null check (via in ('settings', 'chat')),
  instruction  text not null default '',
  thread_id    uuid,
  message_id   uuid,
  card_id      uuid,
  created_at   timestamptz not null default now()
);
create index if not exists pro_guardrail_changes_policy on pro_guardrail_changes (tenant_id, policy_id, created_at desc);
create index if not exists pro_guardrail_changes_tenant on pro_guardrail_changes (tenant_id, created_at desc);
alter table pro_guardrail_changes enable row level security;
revoke all on pro_guardrail_changes from anon;

-- 「게시 · 공개 범위 바꾸기」 항목의 행(browser-ask-publish). 게시는 예전에 「메시지 · 메일 보내기」(browser-ask-send) 안에 있었다. 보내기 행이 있고
-- 게시 행이 없는 회사마다 게시 행을 하나 만든다 — 보내기의 결정 · 켜짐 · 사이트 범위를 그대로 옮기고, 이름 · 조건만 게시의 것으로. 그 뒤로 게시는
-- 자기 행만 따르고, 보내기를 바꿔도 따라 바뀌지 않는다. 이미 게시 행이 있는 회사는 건드리지 않는다(더하기만, 여러 번 돌려도 같다).
-- 실행 전 확인(만들어질 행): select s.tenant_id from pro_policies s where s.id='browser-ask-send' and not exists (select 1 from pro_policies p where p.tenant_id=s.tenant_id and p.id='browser-ask-publish');
insert into pro_policies (tenant_id, id, spec, enabled)
select s.tenant_id, 'browser-ask-publish',
       s.spec || jsonb_build_object(
         'id', 'browser-ask-publish',
         'when', '{"==": [{"var": "class"}, "publish"]}'::jsonb,
         'title', '["브라우저 작업: 게시 · 공개 범위 바꾸기는 묻기", "Browser tasks: ask before publishing or changing who can see something"]'::jsonb,
         'explain', '["영상 · 글 · 페이지 게시하기, 공개 댓글, 공개 · 일부 공개 · 비공개처럼 누가 볼 수 있는지 바꾸기는 작업 카드에서 먼저 묻습니다. 올리기나 저장을 시킨 말은 게시를 시킨 말이 아닙니다. 사이트를 정해 두면 그 사이트에서만 이 설정을 따르고, 다른 사이트는 기본값(묻기)을 따릅니다.", "Publishing a video, a post or a page, commenting publicly, and changing who can see something (public, unlisted, private) ask on the task card first. Asking to upload or save is not asking to publish. With sites set, this setting holds on those sites only; elsewhere the default (ask) holds."]'::jsonb),
       s.enabled
from pro_policies s
where s.id = 'browser-ask-send'
  and not exists (select 1 from pro_policies p where p.tenant_id = s.tenant_id and p.id = 'browser-ask-publish')
on conflict (tenant_id, id) do nothing;
