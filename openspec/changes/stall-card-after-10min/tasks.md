# 작업 — stall-card-after-10min

바로 구현하는 change다(계획 검토 단계가 아님). 스펙 델타와 design.md는 구현한 내용에 맞춰 썼다. 끝낸 항목은 체크한다.

## 1. 확인

- [x] 1.1 기준이 정해지는 곳 — `server/lib/browserSteps.js` `STEP.stallMs` 20000 → `lib/browser.js` `guard()` → `content.stall { what, since, after }` → `TaskCard.vue` `task-stall`(`after` 기본 20)
- [x] 1.2 기다리기 한도(「5분까지」)가 먼저 끝날 때 — 실패 · 조치 필요로 가지 않고 「still waiting after N minutes」가 모델에게 간다. 감시는 걸음마다 처음부터 세므로, 기준만 10분으로 바꾸면 5분짜리 기다리기를 거듭하는 작업에는 카드가 끝내 안 뜬다(design 「확인」)
- [x] 1.3 고치기 전 코드에서 F-SC10-01(25초 전에 카드) · F-SC10-03(카드가 끝내 안 뜸) 실패 기록 — `stall10-before.txt`

## 2. 서버

- [x] 2.1 `browserSteps.js` `stallMsOf(env)` · `STALL_DEFAULT_MS` 600000, `STEP.stallMs = stallMsOf()` — `PRO_BROWSER_STALL_MS`, 1000 미만 · 숫자 아님은 기본값
- [x] 2.2 `watchdog.beat(kind, what, at)` — `at` 이 있으면 그때부터 센다
- [x] 2.3 `browser.js` `waitForPage` — 같은 말을 바로 다시 기다리면 `task.waitRun.since` 부터, 무엇은 「(N분 더)」 · 한도가 끝날 때만 `task.waitRun` 을 남김, 시작할 때 비움
- [x] 2.4 에이전트 루프 — 기다리기 · 진행 알리기 · 메모 · 단계 표시 · 스킬 읽기 밖의 동작이면 `task.waitRun` 을 비움, 다시 시도 · 지시로 멈춘 턴 · 보관함 로그인 · 사람에게 묻기에서도 비움, 사이 단계는 `phase()` 가 시계를 그대로 둠

## 3. 화면

- [x] 3.1 `TaskCard.vue` `after` 기본 20 → 600(문구 · 단추 그대로)
- [x] 3.2 `npx vite build` 통과

## 4. 시험

- [x] 4.1 단위 `browserSteps.test.js` SC10-U-01~03(기본 10분 · 환경 변수 · 가짜 시계로 9분 59초/10분 · 이어 세기), 「기본 한도」 시험의 `stallMs <= 30000` 을 뺌
- [x] 4.2 통합 `browser-stall.test.js` SC10-I-01(같은 말 거듭 기다리기 → 「(2초 더)」, 사이에도 같은 카드) · SC10-I-02(스크롤이 끼면 처음부터) · SC10-I-03(사이에 누른 다시 시도 → 카드가 사라지고 처음부터)
- [x] 4.3 Playwright F-SC10-01~03(자기 스택 `PRO_BROWSER_STALL_MS=30000`) — PC 1280 · 휴대폰 390 · 밤 390 사진 직접 확인
- [x] 4.4 이웃 회귀 — F-BW-01~04, `browser-stall` · `browserSteps` · `browser-long-work` · `browser-wait-busy`

## 5. 스펙 · 문서

- [x] 5.1 스펙 델타 `browser-handoff` 「걸음마다 한도가 있고, 멈춘 것처럼 보이지 않는다」(수정)
- [x] 5.2 design.md(확인 · 결정 · 설정 · 구조 · 흐름 그림 둘 `check_mermaid`)
- [x] 5.3 설정 문서 — `server/.env.example`, `install/docker-compose.yml`, `install/README.md`, 튜토리얼 설치 장(한 · 영, 가지 `publish/stall-card-after-10min`)
- [x] 5.4 CHANGELOG, e2e/README §151, deploy.json(홈페이지 가지 · 배포 확인)
- [x] 5.5 `openspec validate stall-card-after-10min --strict`

## 6. 영상 · 마무리

- [x] 6.1 데모 영상 https://youtu.be/xwW1n_izFdo (1:13, 일부 공개) — 고치기 전 20초 카드 · 고친 뒤 기본 10분 그대로(10분은 빨리 돌림)
- [x] 6.2 구현 설명 영상 https://youtu.be/rWjtu9o7fM8 (3:17, 일부 공개)
- [x] 6.3 record.md 「## 영상」, 제작 파일 지우기, PR ready → review-request.sh
