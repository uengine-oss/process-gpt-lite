-- 브라우저 작업을 어디서 할지(사람마다, 설정 › 계정 › 내 컴퓨터의 에이전트 「브라우저 작업 위치」): 비어 있으면 PC 앱이 켜져 있을 때
-- 그 PC 의 브라우저(지금까지와 같음 — 각 PC 의 「브라우저 작업은 이 PC에서」 설정을 따름), 'server' 면 PC 가 켜져 있어도 서버 브라우저
-- (lib/browserWhere.js). 한 작업만 서버에서 하는 길은 따로 있다 — 채팅에서 「서버에서 해 줘」, 실행 중인 카드의 「서버에서 이어서」.
-- 이 열이 없으면 모두 PC 우선으로 돌고, 바꾸기는 503(no_column)으로 거절한다.
-- Idempotent: safe to run again.

alter table pro_profile add column if not exists browser_where text;
do $$ begin
  alter table pro_profile add constraint pro_profile_browser_where_check check (browser_where is null or browser_where in ('pc', 'server'));
exception when duplicate_object then null;
end $$;
