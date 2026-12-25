-- 알림 급함 등급 — 아주 긴급(urgent) · 보통(normal) · 참고(info) (change openspec/changes/notification-urgency-levels, server/lib/noticeLevels.js).
--   pro_notice_levels   한 행 = 보통이 아닌 알림 하나의 등급. 알림 자체는 process-gpt 의 notifications 행이다(그 테이블은 바꾸지 않는다) —
--                       등급은 그 옆에 Lite 가 둔다. 행이 없으면 보통이고, 강력 알람 종류(alarm_strong)는 행 없이도 아주 긴급이다.
--                       알림을 만든 쪽(루틴의 등급 · 휴대폰이 판단한 단서의 급함 · 대화의 「긴급으로」)이 정한다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 이 테이블이 없으면 모든 알림은 보통으로 읽히고(아주 긴급은 예전처럼 alarm_strong 으로), 아무것도 실패하지 않는다.

create table if not exists pro_notice_levels (
  notification_id  text primary key,
  tenant_id        text not null,
  level            text not null,
  created_at       timestamptz not null default now()
);
alter table pro_notice_levels drop constraint if exists pro_notice_levels_level;
alter table pro_notice_levels add constraint pro_notice_levels_level check (level in ('urgent', 'normal', 'info'));
create index if not exists pro_notice_levels_tenant on pro_notice_levels (tenant_id, created_at);

alter table pro_notice_levels enable row level security;
revoke all on pro_notice_levels from anon;
revoke all on pro_notice_levels from authenticated;
