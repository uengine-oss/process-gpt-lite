# 검증과 제작 기록 — local-agent-regression-fca06-fbq02

## 원인 추적 (2026-12-18)

- 지금 main(ce0ee2d3)을 로그인한 실제 Lite 화면(작업 트리 코드의 BFF + Vite)으로 그대로 돌렸다. F-CA 11건은 모두 통과했다(조용할 때). F-BQ-02 는 「대기 카드가 보이지 않음」으로 실패했고, F-BQ-03~08 은 돌지 못했다.
- F-BQ-02: 따로 만든 작업 트리 `/tmp/fca-bisect` 에서 `git bisect --first-parent`(main 의 병합 커밋만)로 좁혔다. ebd3c55e(97커밋 합치기 전) · 505761cb(이 시험을 마지막으로 고친 12-04)에서도 실패했고, 4d26d708(11-29 13:11) 통과 → **1e1b16a1(11-29 14:15, Merge #154 browser-parallel-tabs)** 실패. 같은 1e1b16a1 에 `PRO_BROWSER_PARALLEL=1` 만 주면 통과했다. #154 는 한 사람의 브라우저 작업을 기본 3개까지 탭에서 함께 돌리게 한 의도한 변경이다(스펙 browser-handoff 「한 사람의 브라우저 작업은 그 사람의 브라우저 탭에서 함께 실행된다」, `docs/browser-parallel-tabs.md`). 그 change 는 서버 시험만 상한 1로 돌리게 바꾸고 이 Playwright 파일은 빠뜨렸다.
- F-BQ-04~08(F-BQ-02 를 고치자 드러남): 서버 브라우저는 이 서버의 망을 열지 않는다(11-27 #115, `lib/privateNet.js`). 가짜 사이트 `127.0.0.1:8957` 이 막혀(BFF 로그 「refused (an address on this server's own network)」, 카드의 사이트 「chromewebdata」) 삭제 작업이 두 걸음에서 끝났다. 505761cb 에서도 같은 실패, 허용(`PRO_BROWSER_PRIVATE_ALLOW`)만 주면 그 줄은 지나갔다 — 이 파일은 BFF 설정이 허용하던 맥에서만 돌았다.
- F-BQ-06(그다음 드러남): 11-29 `ffce2556` 부터 자기 채팅에서 시킨 작업은 인쇄한 PDF 도 카드 · 판정 없이 올린다(`uploadAllowed` 의 `task.own`). 시험은 오지 않는 「올릴 파일」 판정을 찾다 실패했다. 같은 날 오후 #154 로 F-BQ-02 가 깨져 이 직렬 파일의 뒤 시험이 한 번도 돌지 않았기 때문에 드러나지 않았다.
- F-CA-06: 커밋으로 좁혀지지 않았다. 합친 커밋 6f32132f 를 되풀이하자 바쁜 맥(공용 DB 가 qemu 위에서 300~660% CPU · 복구 모드를 오감, 맥 부하 60~98)에서 재현됐다 — 카드가 「PC 앱 연결이 끊겼어요」 대신 「세션을 닫았어요 — 다음 메시지는 같은 세션을 이어요」. 시험 PC 의 턴 뒤 기다림(60초)보다 F-CA-04 · 05 가 오래(72초, 평소 18초) 걸려 F-CA-02 의 실행이 먼저 닫혔다. main 에서 그 기다림만 10초로 줄이자 같은 실패가 그대로 재현됐다(F-CA-04 · 05 26.6초). 12-17 의 실패 시각(07:3x~08:3x)에도 공용 DB 로그에 접속 거절 구간(07:30 · 07:52 · 08:03)이 있다.
- 목록 열기의 경합도 재 봤다(실제 화면 3번): 고른 뒤 목록은 약 0.15초에 사라지고 PC 꺼짐 알림은 0.15~0.69초 뒤에 온다 — 겹치면 사라지는 중인 목록을 「열림」으로 볼 수 있다.

## 고친 것 (시험만 — 제품 코드 그대로)

- `e2e/tests/feature/browser-queue-answers.spec.js`: F-BQ-01~08 스택을 `PRO_BROWSER_PARALLEL=1` 로, 가짜 사이트는 `PRO_BROWSER_PRIVATE_ALLOW=127.0.0.1,localhost` 로 스택이 직접 허용. **F-BQ-09** 새로 — 같은 회사 · 사람으로 기본 상한(3) 스택을 다시 띄워 기다리는 작업 옆에서 새 작업이 바로 시작하고 앞 카드가 그대로 답을 받는 것(1280 · 390). F-BQ-06 은 판정 · 카드 없이 올라가는 지금 결정을 본다. 바쁜 맥(부하 60~98, 공용 DB 복구 모드)에서 새 페이지 · 메시지 저장 · 작업의 첫 걸음을 기다리는 시간을 늘렸다(60 · 45 · 90초).
- `e2e/tests/feature/chat-agent-picker.spec.js`: 시험 PC 의 턴 뒤 기다림 60초 → 10분, F-CA-06 시작에서 F-CA-02 의 실행이 `running` 인지 먼저 확인, `openAgents()` 는 사라지는 중(`-leave-`)인 목록을 열린 것으로 보지 않음.
- 스펙 델타 browser-handoff 「기다리는 작업 뒤에 말없이 줄 서지 않는다」(MODIFIED): 대기열에 드는 때 · 「마치고 해」 예외 · 멈출 작업이 없을 때 · 시나리오 GIVEN · 새 시나리오.
- 카탈로그 `e2e/README.md` 38절 · 56절.

## 시험 결과 (2026-12-18 ~ 19, 로그인한 실제 Lite 화면 · 작업 트리 코드)

- F-CA-01 ~ 15(`chat-agent-picker.spec.js`, 시험 11개): **11 / 11 통과**(한 번에, 3.0분 — 그 판의 F-CA-04 는 44초로 바빴으나 F-CA-06 통과). 사진 `openspec/specs/local-agents/e2e/results/chat-agent/ca*.png`.
- F-BQ-01 ~ 09(`browser-queue-answers.spec.js`): **9 / 9 통과**(한 번에, 5.0분). 사진 `openspec/specs/browser-handoff/shots/bq*.png` — 새로 `bq09-side-by-side-1280.png` · `bq09-side-by-side-390.png` · `bq09-second-done-1280.png`.
  - 그 앞의 판들은 이 맥의 부하로 갈렸다: 공용 DB 복구 모드(「the database system is in recovery mode」 · 「Connection terminated unexpectedly」), 인증 서버 504(「session mint failed」), 새 페이지 20초 초과 — 시험 코드와 무관한 실패는 다시 돌렸다. 바쁜 맥에서도 버티게 기다림을 늘린 곳은 「고친 것」에 적었다.
- 통합(서버): `browser-queue-answers.test.js`(상한 1) 24 / 24 · `browser-parallel-tabs.test.js` 17 / 17.
- 단위: `chatAgentPick.test.js` 2 / 2(`--experimental-test-module-mocks`) · 데스크톱 `conversation.test.js`(턴 뒤 기다림 규칙 `settle.js` 포함) 9 / 9.
- OpenSpec: `openspec validate local-agent-regression-fca06-fbq02 --strict` 통과.
- 시험 환경: 공용 `server/node_modules` 에 없는 `word-extractor` · `@xterm/headless` · `utif` 는 다른 작업 트리(`process-gpt-lite-mailatt/server/node_modules`)를 `NODE_PATH` 로 가리켰고, 뿌리 · e2e · desktop 의 `node_modules` 는 다른 작업 트리를 git 이 무시하는 링크로 가리켰다(공용에는 설치하지 않음). 원인 추적용 작업 트리 `/tmp/fca-bisect` 는 끝나고 지웠다.
- 하지 않은 것: 실제 Claude Code · Codex, 실제 NotebookLM, 운영 서버.

## 독립 검증

- 검증 · 2026-12-18 22:50 · 단계 A+B · 고칠 것 1 · 물을 것 0 — 델타가 「마치고 해」 작업에도 세 갈래를 띄우는 것처럼 읽힘(`!afterTitle`) → 예외를 적고, 권고(멈출 작업이 없으면 단추 없음 · proposal 에 F-BQ-09 · design 머리말 · 시험 번호)도 반영
- 검증 · 2026-12-18 22:52 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(2:30 · 일부 공개 · uEngine): https://youtu.be/x_UN6awQ62U — 로그인한 실제 Lite(이 작업 트리의 BFF + Vite)에서 제품이 바뀌지 않은 지금 동작 두 가지를 녹화했다. ① 프로젝트 방 「출장 준비」에서 윤가람(가상)이 출장 자료 정리를 맡기면 브라우저 작업이 노트북을 고르라는 카드로 기다리고, 그 사이 「출장 규정 페이지에서 일비 확인해 줘」를 보내면 새 작업은 줄 서지 않고 자기 탭에서 바로 끝나(「일비는 하루 3만 원」), 앞 카드에서 고르면 앞 작업도 끝난다(F-BQ-09 의 장면). ② 채팅에서 「Claude Code · 내 PC」로 회의록 초안을 맡긴 뒤 PC 앱이 꺼지면 「+」의 주황 점 · 목록의 「PC 앱이 꺼져 있어요」 · 실행 카드의 「PC 앱 연결이 끊겼어요」와 「기본으로 다시 보내기」가 보이고, 꺼진 사이 보낸 「내일 회의 안건 정리해 줘」를 다시 보내면 기본 에이전트가 답한다(F-CA-06 의 장면). 날씨 칸의 위치는 지어낸 「가나시」. 가로 16:9, 나레이션은 로컬 Qwen3-TTS(안치윤 복제).
  - 대역: 브라우저 작업의 계획 · 손놀림 · 라우터 · 판정은 정해 둔 순서대로 답하는 대역 모델(포트 9116), 사이트는 녹화 스크립트가 띄운 시험용 사이트(가나정밀 출장 자료함 · 출장 규정, 지어낸 것), 「내 PC」는 데스크톱 앱의 실행기 코드(`desktop/src/runner`)를 이 맥에서 시험용으로 돌린 것, Claude Code 는 시험의 가짜 대화형 CLI(`fake-tui.js`)를 감싼 대역(`standin-tui.cjs`), 「기본」 에이전트의 답도 대역(deepagents 대역, 포트 9117). 나레이션 첫 절과 설명란에 밝혔다.
- 구현 설명(3:23 · 일부 공개 · uEngine): https://youtu.be/7qvCefN_2ks — 문제(슬라이드) · 원인 추적 과정(지금 main 그대로 → 별도 작업 트리 git bisect --first-parent → 시간 · 환경 나눠 보기 → 원인 커밋의 스펙 · 설계 확인) · bisect 계보 그림 · 원인 셋(#154 의도한 변경 · 숨어 있던 환경 의존과 낡은 줄 · F-CA-06 시간) · 바꾼 것 구성도 · 정한 것과 고르지 않은 안 · 실제 화면(F-BQ-09 시험 사진 · 데모 장면 · F-CA-06 시험 사진) · 시험 결과와 하지 않은 것.
- 사진: 데모 장면 `openspec/specs/browser-handoff/shots/regress-fca06-fbq02-demo-ko-frame-01~02.webp` · `openspec/specs/local-agents/e2e/results/regress-fca06-fbq02-demo-ko-frame-03~04.webp`, 시험 `openspec/specs/browser-handoff/shots/bq09-*.png` · `openspec/specs/local-agents/e2e/results/chat-agent/ca06-*.png`.
- 업로드 전 9555 Chrome 에서 선택된 채널이 다른 uEngine 채널이라 「권한 없음」이 나와, 내 탭에서 채널 전환기로 제품 영상 채널(@uengine5309)을 골랐다(로그인은 하지 않음). 두 영상 ID 는 oEmbed 로 확인했다.
- 제작 파일 삭제 · 2026-12-19 00:05 · 11곳 · 약 169MB (`pgpt-pro/demo/product/regress-fca06-fbq02-demo-ko` 폴더 전체 — 녹화 · 편집 · 나레이션 · 장면 · 최종본 · record.mjs · 대역 CLI · 업로드 기록, `pgpt-pro/demo/product/regress-fca06-fbq02-explain-ko`(업로드 기록), `pgpt-pro/demo/explain/` 의 `regress-fca06-fbq02-ko` 나레이션 · 미리 보기 · 최종본 4 · 도해 2 · 그림 5 · 대본, 작업 트리의 git 무시 폴더 `e2e/reports/` 시험 보고 6곳, /tmp 시험 로그 · BFF 로그. 원인 추적용 작업 트리 `/tmp/fca-bisect` 는 `git worktree remove` 로 지웠고, 데모 계정의 행(auth.users 포함)도 지웠다)
- 검증 · 2026-12-19 00:02 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-19 00:03
