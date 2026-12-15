# 기록 — browser-stuck-handoff

## 진행

- 2026-12-14 20:25 채팅(PO) 요청 · 녹화 — 요청자가 PO 라 proposal 승인 없이 곧바로 구현(갈래 A). 구현 에이전트(Opus)에게 위임.
- 바탕: origin/main 0998c38e. 작업 트리 `process-gpt-lite-browser-stuck-handoff`(가지 `feat/browser-stuck-handoff`).
- 오케스트레이터가 19:52 녹화를 다시 보고 바로잡음: 갈래 3 은 브라우저 카드가 아니라 **에이전트 실행(진행 상황 패널)의 멈추기**, 같은 녹화의 47분 맴돌기를 갈래 5 로 더함. proposal 을 그에 맞게 고침.
- 갈래 1 · 2 · 4 는 구현자가 직접, 갈래 3 · 5 는 구현 에이전트 하나에 따로 맡김(같은 진행 상황 패널 · 멈추기 경로). 영상은 영상 에이전트에 맡김.

## 원인과 고친 것 (자세히는 design.md)

| 갈래 | 원인 | 고친 것 |
|---|---|---|
| 1 로그인 화면 | 벽 판정이 모델 답에만 달림 — 판정 모델의 빈 답 · 자신 없는 답이면 벽 아님, 주소마다 한 번만 판정 → 「화면 내리기」 다섯 번 → 「같은 화면에서 멈춤」 | 판정이 답하지 않거나 자신 없으면 페이지 구조(계정 칸 + 비밀번호 칸)로 로그인 벽 → 보관함 · 같은 주소라도 폼이 바뀌면 다시 판정 · 로그인 폼에서 두 번 그대로면 「같은 화면」 전에 로그인 흐름(사이트마다 한 번, 닫은 사이트는 묻지 않음) |
| 2 「이 PC에서 보기」 뒤 | 「계속하기」가 없음 · 데스크톱의 `shown` 을 읽지 않음 · 창을 숨기면 데스크톱이 다시 읽어 `moved` → 기다리는 중에도 「…에서 이어서 하는 중」 | 창이 보이면 카드 `pcShown` → 「계속하기」(그 화면에서 이어 감, 모델에 「사람이 둔 그대로」), 기다리는 · 끝난 작업에는 「이어서 하는 중」을 말하지 않음, PC 멈춤 문구 · PC 로그인 카드 「로그인 정보 저장」 |
| 3 실행의 멈추기 | 턴을 차례로 멈추며 deepagents `/chat/stop`(20초 한도)을 기다린 뒤 8초 더, 에이전트의 브라우저 기다림(240초)이 멈추기를 보지 않음, 앞 턴의 작업은 계속, `turn.end` 는 폴더 일 뒤, 화면은 1.5초 뒤 「멈추는 중」을 거둠 | 「멈추는 중」 바로 · 응답 바로 · deepagents 는 뒤에서 한꺼번에 · 1.5초 뒤 흐름 끊기 · 기다림 깨우기 · 그 턴이 시작했거나 기다린 작업 멈춤 · `turn.end` 를 폴더 일 전에 · 화면은 `turn.end` 까지 |
| 4 「다시해봐」 | 고른 내 PC CLI 로 판정 없이 바로 보냄 — CLI 에는 앱 브라우저 도구가 없음 | 그 방에 브라우저 작업이 있으면 기본 길과 같은 판정을 먼저(낱말 규칙 없음) — 작업에 주는 말은 작업으로, 그 밖은 CLI 로 |
| 5 47분 | 10분 카드는 브라우저 작업 걸음의 것, 실행의 「마지막 소식」은 소식마다 0 | 같은 할 일이 진행 중이 된 때부터 세어 10분(`PRO_TURN_STEP_NOTICE_MS`)에 패널 알림 · 「멈추기」 · 알약 호박색 점 — 알리기만 |

새 데스크톱 판은 필요 없다(데스크톱 v0.2.8 이 이미 `shown` · `hidden` 을 보냄). 운영 SQL · 설정 없음(`PRO_TURN_STEP_NOTICE_MS` 는 비우면 10분).

## 시험 · 결과

2026-12-14, 이 작업 트리.

- 단위 `server/test/browser-stuck-handoff.test.js` BSH-U-01~04 **4/4** — 판정 모델의 실패 모양(빈 답 finish length · 생각만 · 늦은 답 · 0.55)을 흉내 낸 모델.
- 진짜 데스크톱 앱(Electron) 브라우저 `server/test/browser-stuck-handoff.local.test.js` BSH-I-01~03 **3/3** — 판정 서버가 답하지 않는 로그인 폼에서 모델 호출 없이 보관함 요청 카드 · 「이 PC에서 보기」 → `pcShown` → 창을 숨겨도 「이어서 하는 중」 없음 → 「계속하기」로 끝 / 확실한 ok 인데 화면이 그대로면 보관함으로 로그인(비밀번호는 모델로 가지 않음) / 같은 화면 멈춤의 PC 문구와 넘겨받은 뒤 모델이 듣는 말. 되짚기: `moved` 훅의 거르기를 빼면 BSH-I-01 이 「localhost에서 이어서 하는 중」으로 실패.
- `browser-vault.test.js` **5/5**(벽 판정 대역 추가 — 이제 판정이 실패하면 구조가 보관함으로 가므로).
- `browser-queue-answers.test.js` BQ-R-17i(「Claude Code · 내 PC」를 골라 둔 방의 「다시해봐」) — 아래 회귀 묶음.
- 갈래 3 · 5(구현 에이전트): `turnStop.integration.test.js` **3/3**(고치기 전 코드에서 2 실패) · `turnLongStep.test.js` **6/6** · `turnLongStep.integration.test.js` **1/1**(기준 1.5초, 알림 1533ms) · `agentBrowserStop.test.js` **4/4** · `turnPlan.test.js` + `turnPlan.integration.test.js` **32/32** · `agentBrowser.integration.test.js` **29/29**(개발 DB 에 남은 시험 정책 줄을 잠시 끄고 — 아래 「알아 둘 것」).
- Playwright:
  - `browser-stuck-handoff.spec.js` F-BSH-01 · 02 **2/2**(휴대폰 390 — 「계속하기」가 첫 단추 · `/api/browser/resume` · 네 단추가 넘치지 않음).
  - `turn-stop-long-step.spec.js` F-BSH-03 · 04 **2/2**(자기 스택 · 흉내 모델 · 흉내 deepagents). F-BSH-03 알림은 실행 시작 4820ms 뒤(기준 4000ms). F-BSH-04 멈추기 응답 78ms · 「멈추는 중」 97ms · 흐름 끊김 1573ms · 「멈췄어요」 2011ms. 같은 시험을 고치기 전 코드(origin/main, `BSH_BEFORE=1`)에서: 응답 20104ms · ■ 가 21650ms 에 「답 멈추기」로 돌아감 · 알약은 끝까지 「다음 단계를 쓰는 중」 · 「멈췄어요」 28576ms(`e2e/results/f-bsh-04-before.txt`).
  - 이웃: `browser-dock` · `browser-vault-wall` · `browser-where` · `local-browser-card` 와 함께 **19/19**(개발 스택 8873 · 5273).
- `i18n-dictionary` 3/3 · `openspec validate browser-stuck-handoff --strict` 통과 · design.md Mermaid 6/6 렌더.
- 시험이 찾아 고친 것: ① 화면이 새 사건 `turn.notice` 를 구독하지 않아 알림이 보이지 않음(`src/api.js`, F-BSH-03) ② 턴이 끝난 순간 ■ 가 수십 ms 「답 멈추기」로 돌아감(F-BSH-04) ③ 벽 판정 대역이 없던 보관함 시험이 구조 경로 때문에 멈춤.
- 시험하지 않은 것: 실제 판정 모델 · 실제 쇼핑몰로 끝까지, 실제 deepagents 의 멈추기(흉내만), 운영 배포 뒤.
- 사진 · 출력: `openspec/changes/browser-stuck-handoff/e2e/results/`(`bsh-f01-*` · `bsh-f02-*` · `bsh-f03-long-step-390.png` · `bsh-f04-stopping-1280.png` · `bsh-f04-stopping-1280-before.png` · `bsh-f04-stopped-1280.png` · `f-bsh-03-04.txt` · `f-bsh-04-before.txt`).

### 회귀

2026-12-15 재개. 브라우저를 기다리는 동안 매 400ms마다 쌓이던 중단 신호 구독을 대기당 하나로 제한하고 종료 시 해제했다(AB-ST-05). 방을 바꾸면 이전 방의 멈추기 표시를 거두고 늦은 응답은 무시한다.

- 서버 단위·통합 시험 42/42 통과. agentBrowserStop, browser-stuck-handoff, turnLongStep(단위와 통합), turnStop.integration, turnPlan을 실행했다.
- TS-I-01에서 deepagents의 멈추기 응답을 15초 지연시켜도 요청 응답 3ms, 턴 종료 1,511ms였다. LS-I-01 알림은 기준 1,500ms에 1,510ms 뒤 표시됐다.
- BQ-R-17i 단독 실행 통과. CLI를 골라도 멈춘 작업을 다시 시키는 말만 작업으로 전달했다.
- npm run build 및 openspec validate browser-stuck-handoff --strict 통과. 이전 Playwright와 데스크톱 시험 결과는 12월 14일 기록이다.

### 공개용 재검증 · 2026-12-15

12월 15일 공개용 예시를 위해 화면 시험 네 건을 다시 실행했고 모두 통과했다. 휴대폰에서는 PC 창을 열기 전후의 단추 순서, 재개 요청이 같은 작업으로 전달되는지, 밤 테마에서 로그인 카드가 어떻게 배치되는지 확인했다. 긴 단계 알림은 기준 시간을 4초로 줄였을 때 실행 시작 후 4,792ms에 나타났다. PC에서는 중단 요청에 대역이 20초 뒤 응답하도록 설정했다. 요청 응답까지 85ms, 연결이 끊기기까지 1,557ms, ‘멈췄어요’가 표시되기까지 1,973ms가 걸렸다.

- BSH-U-01~04 4/4, Playwright F-BSH-01~04 4/4(1.2분). 실패 0건. Vite 고정 빌드와 OpenSpec strict 통과.
- [실행 출력](e2e/results/f-bsh-1215.txt) · 휴대폰 390px [창 열기 전](e2e/results/bsh-f01-stuck-before-show.png) · [열린 뒤](e2e/results/bsh-f01-stuck-continue.png) · [밤 테마 로그인](e2e/results/bsh-f02-login-vault.png) · [긴 단계 알림](e2e/results/bsh-f03-long-step-390-1215.png) · PC 1280px [멈추는 중](e2e/results/bsh-f04-stopping-1280-1215.png) · [종료](e2e/results/bsh-f04-stopped-1280-1215.png).
- 사진을 직접 확인했다. 카드 단추가 가로로 넘치지 않았고, 창을 연 뒤에는 ‘계속하기’가 첫 단추였다. 로그인 예시의 사이트와 기기 이름은 공개용으로 바꿨다.

## 알아 둘 것

- 개발 DB(회사 `localhost`)의 `pro_policies` 에 `browser-as-person` · `require_approval` 줄이 남아 있다(2026-12-01, AB-I-31 이 넣고 되돌리지 못한 것으로 보임). 이 줄이 있으면 `agentBrowser.integration.test.js` 29 개 중 25 개가 실패한다. 구현 에이전트는 시험 동안만 끄고 그대로 되돌렸다 — 지울지는 오케스트레이터가 정할 것(공용 상태).

## 물을 것 (PO)

1. 같은 할 일이 오래 가는 실행을 저절로 멈출지(지금은 알리기만 — 새 정책 · 비용).
2. 일을 하지 않고 멈춘 브라우저 작업(한 일 · 메모 없음)은 「다시해봐」 판정의 대상(`recentEnded`)에서 빠진다 — 넣을지.
3. 「멈추기」가 사람이 직접 시킨 브라우저 작업 카드도 멈출지(지금은 에이전트의 기다림만 끝나고 카드는 자기 「멈추기」로).

## 검증 이력

- 검증 · 2026-12-14 21:29 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-14 21:32 · 단계 A+B · 통과 (verify.md)

- 검증 · 2026-12-15 10:00 · 단계 A+B · 통과 (verify.md)

## 영상 요청

- 영상 · 2026-12-15 06:20 · 만드는 중 · 실제 화면 데모와 구현 설명 영상 제작

## 영상

- 데모: https://youtu.be/XvLXUu6t4S0 (1:37, 일부 공개). 라이트 화면·서버·개발 DB에서 촬영했다. 쇼핑몰과 PC 제어 응답·창 표시 신호, 모델과 deepagents는 대역이다. 같은 카드의 열기·재개 요청과 로그인 보관함, 실행 중단 전후, 긴 단계 알림을 확인했다.
- 구현 설명: https://youtu.be/gLMe4Ty9jLM (2:53, 일부 공개). 로그인 입력 양식과 PC 창 표시 신호, 실행 중단, 재시도 요청의 전달 경로, 긴 단계 알림을 설명한다. 수정 전후 수치는 12월 14일 F-BSH-04에서 대역의 응답을 20초 늦춰 측정했다. 요청자가 보낸 화면은 도해로 재구성했다.
- 촬영 조건: 중단 대역의 지연은 18초다. 수정 전에는 종료 표시까지 26.188초가 걸렸다. 수정 후에는 요청 응답 88ms, 연결 종료 1,597ms, 종료 표시 1.897초였다. 기다리는 일부 구간을 줄이고 ‘멈추는 중’ 표시를 잠시 정지했다. 긴 단계 알림은 기본 10분에서 시연용 10초로 줄였다.
- 검수: 두 편 모두 한국어로 음성을 합성하고 자막과 실제 화면을 대조했다. 데모 12구간과 설명 19장을 확인했다. 두 ID는 YouTube oEmbed에서 응답했고 Studio에서 일부 공개 상태를 확인했다. 길이는 Studio 기준이다.
- 촬영 중 로컬 DB가 복구 모드로 전환돼 연결이 끊겼다. 같은 시험 계정으로 다시 시도하자 422 응답이 와서 새 시험 계정으로 해당 장면을 다시 녹화했다. 실패한 장면은 제외했고 촬영 전용 계정만 정리했다. 최종 녹화의 페이지 오류는 0건이다.
- 원본 폴더: `pgpt-pro/demo/product/browser-stuck-handoff-demo-ko/` · `pgpt-pro/demo/product/browser-stuck-handoff-demo-ko-v2/` · `pgpt-pro/demo/explain/` (slug `browser-stuck-handoff-v2-ko`) · `pgpt-pro/demo/product/browser-stuck-handoff-explain-ko-v2/`
- 영상 장면: [창 열기](e2e/results/bsh-demo-frame-02.webp) · [계속하기](e2e/results/bsh-demo-frame-03.webp) · [보관함](e2e/results/bsh-demo-frame-05.webp) · [실행 중단](e2e/results/bsh-demo-frame-09.webp) · [긴 단계 알림](e2e/results/bsh-demo-frame-12.webp)
- 제작 파일 남김 · 2026-12-15 10:34 · 사용자 지시로 보존(삭제 승인 범위 밖)

## 검수 요청

- 검수 요청 · 2026-12-15 10:34
