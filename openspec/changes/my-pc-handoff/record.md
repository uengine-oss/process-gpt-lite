# 기록 — my-pc-handoff

## 요청

- 2026-12-10 08:23 · 채팅 · 원문은 proposal.md 「요청」. 유형: 결함 수정.

## 조사

12-10 origin/main(aea5e41f) 기준. 운영 DB 는 보지 않았다.
- 「내 PC」로 고른 메시지는 서버의 라우터 · 에이전트를 부르지 않는다 — `server/index.js` 854–864 → `lib/localAgents/chat.js` send.
- 붙여 넣은 답은 서버 에이전트의 답이다. 그 에이전트는 방의 최근 결과물(`lib/roomOutputs.js` 97 · `lib/agent.js` 2596)과 파일 후보(`lib/browserFiles.js` 27)에서 앞선 「내 PC」 실행을 봤다.
- 화면이 「기본」으로 보내는 길은 셋이다. 대화마다 따로인 선택(`src/composerPlus.js` agentKeyOf · `src/stores/app.js` send), 「기본으로 다시 보내기」(`LocalRunCard.vue` 177), 켜진 PC 가 알리지 않은 CLI(`src/chatAgent.js` agentFor). 셋 다 그 화면의 「+」가 보인 선택을 따른다.
- 라우터(`lib/agent.js` ROUTER_TOOLS · routeTurn)에 PC 로 가는 도구가 없다 → DELEGATE → 서버 에이전트(Gmail · 드라이브 · 폴더 도구뿐) → 「할 수 없어요 + 사람이 하세요」.
- PC 꺼짐은 원인이 아니다 — 꺼져 있어도 「내 PC」 메시지는 PC 를 기다린다(chat.js stateText queued).

## 겹침 · 병합 순서

- delete-intent-approve-once(작업 트리 process-gpt-lite-delete-intent-approve-once, main 에 없음): PC 의 지우기는 그 change 의 판단 차례(차단 → 의도 → 승인 기억 → 묻기) 가운데 지금 main 에 있는 것만 따른다(차단 · 의도 · 묻기). 승인 기억은 그 change 가 들어오면 PC 지우기에도 쓰도록 맞춘다. 가드레일 항목 `irreversible` 의 「차단」만 PC 에 쓴다.
- e2e 카탈로그는 §165(§163 artifact-popup-taller, §164 delete-intent-approve-once). SQL 은 쓰지 않는다.

## 진행

- 2026-12-10 · 조사 · 스펙 델타(ADDED local-agents 1) · design 초안 · tasks.
- 검증 · 2026-12-10 08:37 · 단계 A+B · 고칠 것 3 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 1차 반영(고칠 것 3 중 2): 넘긴 실행은 데스크톱의 「실행 전에 묻기」를 따른다 — 서버가 그 PC 의 설정을 읽어 읽기도 카드로 묻는다(데스크톱 새 판 없음, design 4-1 · 시나리오). design 에 classDiagram · 「배포 변화 없음」 · ADR 머리말. ⚠️ 반영: MODIFIED 「채팅에서 고르는 에이전트」(원문 그대로 + 「기본」도 넘길 수 있음 · 「실행 전에 묻기」 면제는 사람이 고른 메시지만 · 「다시 기본」 시나리오), 카드 기한 24시간 · 맡길 PC 없음 · 10장 상한 · 남의 카드 404 시나리오, 방의 계획 · 규칙은 넘기지 않음, 켜진 PC 가 CLI 를 못 돌리면 도구 없음, 스펙에서 change 이름 · 내부 도구 이름을 뺌, proposal 「꺼짐 / 이은 적 없음」 문구. 고칠 것 2(가드레일 범위)는 물을 것 1 의 답에 달려 있어 남긴다.
- 검증 · 2026-12-10 08:44 · 단계 A+B · 고칠 것 1 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
