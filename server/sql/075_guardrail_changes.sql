-- 가드레일 변경 기록 — 증거(2026-12-02, 사용자: 「조직설정에서 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일 설정을 할 수
-- 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」 — 스펙 openspec/specs/guardrails, server/lib/policy/guardrails.js).
--   pro_guardrail_changes  한 행 = 정책(가드레일 항목) 하나를 바꾼 일 하나. before · after: {decide, sites}(가드레일 항목) 또는 {enabled}(켜기 · 끄기),
--                       scope: 바꾼 뒤의 사이트 범위(호스트 이름 배열, 빈 배열 = 모든 사이트), actor_id · actor_name: 바꾼 관리자와 그때의 이름,
--                       via: settings(설정 화면) · chat(채팅의 확인 카드), instruction: 지시한 말 그대로(채팅: 관리자의 메시지, 설정: 적은 까닭 — 없으면 ''),
--                       thread_id · message_id: 채팅에서 지시한 메시지(설정에서는 null), card_id: 그 지시로 만든 확인 카드.
-- 가드레일 항목을 바꾸는 서버 문장은 정책 행과 이 행을 한 문장(CTE)으로 함께 쓴다 — 둘 다 쓰이거나 둘 다 안 쓰인다. 이 테이블이 없으면 서버는
-- 가드레일 항목을 바꾸지 않는다(「변경 기록 테이블이 아직 없어 바꾸지 않았어요」). 예전부터 있던 켜기 · 끄기 스위치는 테이블이 있을 때만 남긴다.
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
