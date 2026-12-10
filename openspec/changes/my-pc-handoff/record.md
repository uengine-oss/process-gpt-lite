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

- delete-intent-approve-once(작업 트리 process-gpt-lite-delete-intent-approve-once, main 에 없음): PC 의 지우기는 그 change 의 판단 차례(차단 → 의도 → 승인 기억 → 묻기) 가운데 의도 · 묻기만 따른다. 「차단」(회사 가드레일)은 사용자 선택 (다)로 PC 에 쓰지 않는다. 승인 기억은 그 change 가 들어오면 PC 지우기에도 쓸지 그때 맞춘다.
- e2e 카탈로그는 §174(§163 artifact-popup-taller, §164 delete-intent-approve-once). SQL 은 쓰지 않는다.

## 진행

- 2026-12-10 · 조사 · 스펙 델타(ADDED local-agents 1) · design 초안 · tasks.
- 검증 · 2026-12-10 08:37 · 단계 A+B · 고칠 것 3 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 1차 반영(고칠 것 3 중 2): 넘긴 실행은 데스크톱의 「실행 전에 묻기」를 따른다 — 서버가 그 PC 의 설정을 읽어 읽기도 카드로 묻는다(데스크톱 새 판 없음, design 4-1 · 시나리오). design 에 classDiagram · 「배포 변화 없음」 · ADR 머리말. ⚠️ 반영: MODIFIED 「채팅에서 고르는 에이전트」(원문 그대로 + 「기본」도 넘길 수 있음 · 「실행 전에 묻기」 면제는 사람이 고른 메시지만 · 「다시 기본」 시나리오), 카드 기한 24시간 · 맡길 PC 없음 · 10장 상한 · 남의 카드 404 시나리오, 방의 계획 · 규칙은 넘기지 않음, 켜진 PC 가 CLI 를 못 돌리면 도구 없음, 스펙에서 change 이름 · 내부 도구 이름을 뺌, proposal 「꺼짐 / 이은 적 없음」 문구. 고칠 것 2(가드레일 범위)는 물을 것 1 의 답에 달려 있어 남긴다.
- 검증 · 2026-12-10 08:44 · 단계 A+B · 고칠 것 1 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)

## 결정

- 2026-12-10 · (검증 물을 것 1 · 2) 사용자가 추천안을 골랐다 — 사용자가 고른 안(오케스트레이터 설명). 사용자 원문 인용이 아니다.
  1. 가드레일 (다): 회사 가드레일은 내 PC 에 쓰지 않고 카드와 CLI 의 「권한 확인」 설정만 쓴다. 지우기는 사람이 직접 시켰으면 묻지 않고, 그렇지 않으면 카드로 묻는다. 관리자 통제가 필요해지면 나중에 (나) 「내 PC 에서 하는 일」 항목을 따로 한다. 남은 고칠 것(가드레일 범위)도 이 기준으로 — `guardrails` 스펙 · 설정 화면은 그대로.
  2. 읽기 범위 (나): 묻지 않는 읽기는 장치 정보와 사람이 말한 경로만. 홈의 숨김 폴더 · 키 · 토큰 · .env 같은 비밀 파일은 읽지 않고, 필요하면 멈추고 말하거나 카드로 묻는다. 비밀값이 서버 대화로 올라가지 않게 한다.
- 2026-12-10 · 반영: 스펙(지우기 차례에서 회사 차단을 뺌 · 「회사 가드레일은 쓰지 않는다」 · 묻지 않는 읽기의 범위 · 비밀값은 대화에 올리지 않음 · 시나리오 2개 고침/더함), design(결정 1 `private_files` · 결정 4 · 새 결정 11 · 그림 · 한계), 겹침(delete-intent 의 「차단」 단계는 PC 에 쓰지 않음).
- 검증 · 2026-12-10 08:50 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 3차(08:50 · 고칠 것 1) 반영: 비밀값 가리기를 답 · 실행 카드 「대화」 중계 항목 · 끝난 뒤 남기는 화면 · 대화에 모두 쓴다(실시간 터미널 바이트 · 첫 메시지 전 화면 판정은 까닭과 함께 제외). ⚠️ 반영: 넘긴 실행은 그 사람만 본다, 이어 넘기면 같은 세션 시나리오, MODIFIED 「프로젝트 방의 계획과 규칙은 …」(사람이 고른 「내 PC」로 좁힘), 작업 폴더 밖은 CLI 의 「권한 확인」, 카드 상태 expired, 결정 순서, 흐름 그림의 카드 길, proposal 의 차단 단계.
- 검증 · 2026-12-10 08:54 · 단계 A+B · 통과 (verify.md)
- 2026-12-10 · 구현(커밋 db09e488): `server/lib/localAgents/handoff.js`(새) · `agent.js` my_pc · `chat.js` sendRun · `relay.js` mask · `folders/secrets.js` maskShapes · 카드 `PcHandoffCard.vue` · 넘김 글 `local-handoff.md` · 「기본으로 다시 보내기」 noPc. 영상 준비 중 찾은 결함(실행 카드 「대화」가 넘김 글을 「넘겨준 내용 — 첨부한 파일」로 부름)을 고침 — 「넘겨준 내용 — Lite 가 넘긴 일 · 지킬 것」(F-MPH-02 가 확인).

## 시험

12-10, 이 작업 트리(BFF 는 `NODE_PATH` 로 `word-extractor`). 사진 · 기록 `openspec/specs/local-agents/e2e/results/my-pc-handoff/`.
- 단위 `server/test/myPcHandoff.test.js` MPH-U-01~13 — 14/14.
- 통합 `server/test/myPcHandoff.e2e.mjs` MPH-I-01~06 — 7/7(실제 BFF · 데스크톱 러너 · 대역 CLI · 대역 라우터 · 대역 서버 에이전트), `mph-i.txt`. 고치기 전 코드(origin/main aea5e41f, MPH_BEFORE=1): 라우터 도구에 my_pc 없음 · 서버 에이전트가 「직접 읽어 올 수는 없어요」 · PC 로 간 일 0 — `mph-i-before.txt`.
- Playwright F-MPH-01~05 — 5/5(390 · 1280 · 밤), F-MPH-00(고치기 전 코드) 1/1 — `mph-00-before-1280.png` · `mph-00-before.txt`. 사진 11장은 직접 열어 봄(넘침 · 가림 없음).
- 이웃: chatAgents 18/18 · localAgents 41/41 · pcProposals 13/13 · composerPlus 6/6 · chatAgentPick 2/2(`--experimental-test-module-mocks` 필요 — 원래 그럼) · routerFallback 9/9 · localStartWait 15/15 · turnPlan 23/23 · projectMining 42/42 · desktop(chat · runner · conversation · terminal · session · tools) 49/49 · `vite build` 통과. agentTurn.integration 10/11 — 실패 1(.skill-evals)은 개발 환경의 만료된 OpenAI 키(401)로, 고치기 전 코드에서도 같다.
- 실제 라우터 모델: 데모 녹화에서 회사 게이트웨이 frentis-ai-model 이 세 요청(시리얼 → 읽기, jq 설치 → 바꾸기, PC 꺼짐의 디스크 → 읽기)을 4번 모두 맞게 넘김(12/12, 1.0~4.0초). 측정 세트는 아님.
- 시험하지 않은 것: 실제 Claude Code 로 실제 장치 정보 읽기.

## 영상

- 데모: https://youtu.be/v7x-U05o3-g (1:06, 일부 공개) — 「기본」에서 시리얼 넘버 → 넘김 → 답, jq 설치 카드 → 하기 → 답, PC 꺼짐 → 켜짐 → 답. PC 의 Claude Code 는 대역(정해 둔 출력), 라우터는 실제 모델(회사 게이트웨이 frentis-ai-model). 원본 `pgpt-pro/demo/product/my-pc-handoff-demo-ko/`.
- 구현 설명: https://youtu.be/47n_aOzNVFw (1:41, 일부 공개) — 문제 · 원인 · 구성도 · 판단 순서 · 새로 정한 것 · 실제 화면 · 시험. 원본 `pgpt-pro/demo/explain/` (my-pc-handoff-ko).
- 장면 사진 `openspec/specs/local-agents/e2e/results/my-pc-handoff/my-pc-handoff-demo-frame-*.webp`.
- 제작 파일 삭제 · 2026-12-10 10:19 · 지운 곳 21곳 · 171 MB (데모 폴더 · 구현 설명의 그림 · 나레이션 · 미리 보기 · 결과물 · 대본 · 올린 폴더 · scratchpad 녹화 사본 · 빌드 · 프레임). 데모 계정 pro-rt-my-pc-a@uengine.org 의 행은 개발 DB 에서 모두 지움(인증 사용자 포함). 비교용 작업 트리 `req-1210-pc/before` 는 `git worktree remove`.
- 검증 · 2026-12-10 10:14 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 10:17 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-10 10:18
