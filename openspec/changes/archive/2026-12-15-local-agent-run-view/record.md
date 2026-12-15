# 기록 — local-agent-run-view

## 2026-12-15 재개 후 검증

- 실행 화면을 열 때마다 main이 현재 웹 로그인으로 서버에 권한을 확인한다. 작업자·실행·기기·현재 터미널을 대조하며, 로그인 정보 변경 시 기존 보기와 승인 대기를 모두 무효화한다. 다른 사용자가 로그인한 경우 이전 중계 소켓도 닫고 터미널을 비운다.
- 데스크톱 6/6, 서버 24/24, 번역 사전 3/3 통과. 서버 시험은 기존 링크에 없는 word-extractor 모듈을 보완하기 위해 NODE_PATH에 설치된 개발 의존성 경로를 추가했다. 저장소의 의존성 링크는 변경하지 않았다.
- Playwright의 해당 기능 6/6 및 Electron 5/5 통과. D-LAV-04는 러너를 재시작하지 않고 웹 로그인만 바꾼 뒤 이전 보기 종료·재연결 거절·입력 권한 회수·출력 초기화를 확인한다. 아래 C-01, M-01은 이전 회차에 발견한 별도 회귀 시험 실패로 이번에 다시 실행하지 않았다.
- 30회 키 입력부터 표시까지의 중앙값은 서버 편도 지연이 0ms일 때 앱 2.8ms, 브라우저 31.1ms였다. 25ms일 때 앱 3.1ms, 브라우저 116.9ms였다. 측정값은 `bench/authorized.json`에 있다.
- 프론트엔드 빌드와 OpenSpec strict 검증 통과. 데스크톱 앱은 배포하지 않았다.

## 2026-12-15 공개 전 재시험

- 이 작업 트리의 앱과 로컬 개발 서버에서 Claude Code 시험 대역을 사용했다. 시험용 테넌트와 계정, 사진 저장 경로를 분리했다. 초기 설정에서 임시 폴더를 Vite 루트로 지정해 앱을 열지 못했다. F-LAV-01과 D-LAV-01 준비 단계에서 각각 `Error: timed out: Vite`가 발생했다(`2 failed`, `9 did not run`). 작업 트리를 루트로 지정하고 같은 시나리오를 다시 실행했다.
- Playwright `11 passed (1.9m)`. 웹 F-LAV-01~05와 04b는 6/6, Electron D-LAV-01~04는 지연 조건 두 가지를 포함해 5/5를 통과했다. D-LAV-04에서 사용자를 바꾼 뒤 기존 연결 종료, 재연결 거절, 입력 권한 회수, 출력 초기화를 확인했다. 승인 대기 중 로그인 변경은 LAV-AUTH-2로 확인했다.
- 데스크톱 단위 시험 6/6, 서버와 번역 사전 시험 27/27 통과. Vite 빌드와 OpenSpec strict 검증도 통과했다. 아래 목록의 사진 12장으로 PC 1280px과 휴대폰 390px, 밤 테마에서 말풍선과 입력란을 확인했다.
- D-LAV-02를 같은 조건에서 다시 측정했다. 키 30회 중앙값은 편도 0ms에서 앱 3.5ms, 브라우저 33.2ms, 편도 25ms에서 앱 3.5ms, 브라우저 146.2ms였다. 편도 25ms에서 브라우저의 90번째 백분위수는 548.4ms로 편차가 컸다. 원자료는 `bench/recheck.json`에 있다. 영상의 전후 비교표는 첫 승인 적용 시험인 `bench/authorized.json`을 사용한다.

## 원인

- **대화 탭의 꼬리표.** Claude Code 2.1.341 은 붙여 넣은 메시지를 `<pasted_content id="df70">` … `</pasted_content id="df70">` 로 기록한다. 닫는 표시에도 id 가 붙는다(설치된 `claude` 실행 파일 안의 정규식 `</?pasted_content id="[0-9a-f]{4}">\n` 으로 확인). 데스크톱 · 페이지는 2.1.332 의 `</pasted_content>` 만 떼어서, 여는 표시만 빠지고 「다시해봐 </pasted_content id="df70">」가 남았다.
- **터미널의 한글 띄어짐.** 폭 계산은 맞다(xterm 이 한글을 두 칸으로 셈). 글꼴이 문제였다. `"SF Mono"` 는 Chromium 에 없어 Menlo 로 떨어지고(12px 한 칸 7.22px), 한글은 Apple SD Gothic Neo(「가」 10.38px)다. 두 칸 14.44px 의 72% 라 음절마다 약 4px 가 빈다(녹화의 글자 잉크 폭은 두 칸의 약 65%).
- **입력창 없음.** 채팅 실행 카드는 아래 채팅 입력창을 입력으로 쓴다. 전체 화면이 그 입력창을 덮어, 터미널 프롬프트에 직접 치는 수밖에 없었다.
- **터미널 느림.** 데스크톱 앱 안의 자기 실행도 키 하나마다 서버를 두 번 왕복했다. 키는 창 → 서버 → 앱의 연결 → PTY, 메아리는 PTY → 연결(40ms 모아 보냄) → 서버 → 창으로 갔다.
- **녹화에서 더 본 것.** 「끝남」 아래에 「끝내는 중이에요 — 결과를 올려요」가 남아 있었다. 2.1.341 의 새 도구 `WaitForMcpServers` 가 이름 그대로 보였다.

## 고친 것

- 꼬리표: 데스크톱이 「대화」 항목을 만들 때 뗀다(원천 — `desktop/src/runner/transcript.js unpaste`, `session.js` 도 같은 함수). 이전 데스크톱이 보낸 실행 · 남은 기록은 페이지가 같은 규칙으로 뗀다(`LocalConversation.vue unwrap`). 떼는 것은 CLI 자신의 표시뿐이다: 같은 4자리 id 의 한 쌍(어디에 있든), 그리고 시작을 감싼 표시와 끝의 닫는 표시.
- 한글: 맥의 시스템 한글 글꼴을 한글 범위에만 125% 로 키운 「PGL Term Hangul」을 글꼴 목록의 시스템 글꼴 앞에 둔다(`localTermTheme.js` · `LocalTerminal.vue @font-face`). 「가」 / 두 칸이 0.718 → 0.898 이 된다.
- 입력창: 전체 화면이면 채팅 실행도 카드에 입력란이 있다(주인: 「Claude Code에 이어서 말하기 — 같은 세션에 들어가요」, 다른 사람: 「프롬프트 제안하기」만). 주인의 말은 `…/steer` 로 그 CLI 에 들어가고, 서버가 그 말을 채팅의 그 사람 메시지로도 남긴다(`chat.js noteCardSteer`).
- 느림: 데스크톱 앱 창이 자기 러너의 PTY 를 IPC 로 곧바로 받고, 키도 곧바로 넣는다(`desktop/src/localTerm.js` · `preload.js localTerm` · `runner.js localView · typeInto` · `LocalTerminal.vue`). 서버로 가는 흐름은 따로 그대로 간다. 러너가 서버로 보내는 바이트는 조용하다가 처음 나온 조각(키의 메아리)을 곧바로 보낸다.
- 「끝내는 중이에요」는 실행이 끝나면 지운다. 도구 이름은 「MCP 서버 기다림」으로 보인다.

## 지연 — 키 → 화면(전후)

진짜 데스크톱 앱(Electron · node-pty · 가짜 Claude Code)을 썼다. Vite 와 서버 사이에 TCP 지연 프록시를 두었다(한쪽 0ms · 25ms. 25ms 는 운영 왕복 약 50ms 에 해당). 페이지 안에서 터미널 키를 누른 때부터 그 글자가 화면에 나올 때까지를 키 30번 쟀다. 「이전」은 origin/main 0998c38e 작업 트리에 같은 시험(`e2e/tests/desktop/local-agent-run-view.spec.js`, `LAV_BASELINE=1`)을 넣어 쟀다. 표는 `bench/before.json`과 연결별 승인 적용 후의 `bench/authorized.json`을 비교한다. `bench/after.json`은 승인 적용 전의 중간 측정값이다.

| 어디서 | 서버까지 한쪽 | 이전 중앙값(p90) | 이후 중앙값(p90) |
|---|---|---|---|
| 데스크톱 앱 안의 내 실행 | 0ms | 45.5ms(52.7) | **2.8ms**(6.9) |
| 데스크톱 앱 안의 내 실행 | 25ms | 152.7ms(159.9) | **3.1ms**(5.4) |
| 브라우저 · 같은 사람(서버를 거침) | 0ms | 48.1ms(59.6) | 31.1ms(34.5) |
| 브라우저 · 같은 사람(서버를 거침) | 25ms | 161.5ms(205.0) | 116.9ms(119.9) |

- 단위(`desktop/test/localTerm.test.js` LAV-LOCAL-3, 진짜 PTY): 창의 길로 친 키의 메아리는 중앙값 약 6ms 다. 서버 링크에 메아리가 실리는 데는 중앙값 0.2ms 다(이전에는 최대 40ms 붙잡음).

## 시험(2026-12-14, 이 작업 트리 · 개발 DB)

- 데스크톱 `node --test`
  - 새 `localTerm.test.js` 4/4: LAV-PASTE, LAV-LOCAL-1~3
  - 회귀: `conversation` · `permissionMode` · `terminal` · `runner` 43/43, `chat` · `session` · `restart` · `resubmit` · `realClaude` · `server` 46 통과(2 건너뜀)
- 서버 `node --test`
  - `chatAgents.test.js` 19/19(LAV-STEER 새로)
  - `localTermTheme.test.js` 3/3(LAV-FONT 새로)
  - `localAgents.test.js` · `localStartWait.test.js` 포함 59 중 58 통과 · 1 건너뜀
  - `i18n-dictionary` 3/3
  - 새 `pasteMarks.test.js` 1/1(LAV-PASTE-SAME — 데스크톱 · 페이지의 표시 떼기가 9개 입력에 같은 답)
  - 손본 뒤 다시: `chatAgents` · `pasteMarks` · `localTermTheme` · `i18n-dictionary` 26/26
- `vite build` 통과.
- Playwright
  - feature `local-agent-run-view.spec.js` F-LAV-01~05 · 04b: 6/6
  - desktop(Electron) `local-agent-run-view.spec.js` D-LAV-01~03: 4/4(세 번 — 마지막은 독립 검토 뒤 주 창 확인을 더하고)
  - feature `local-agent-run-view` + `local-agents-startwait` 함께: 11/11
- 회귀 Playwright
  - feature `local-agents-view` · `local-agents-startwait` · `local-agents-collab` · `local-agents-mobile` · `chat-agent-desktop` · `my-pc-handoff`: 23 통과 · 2 실패 · 5 건너뜀
  - desktop `local-agents` · `desktop-harden`: 10/10
- 실패 2건(C-01 · M-01)은 **main 에서도 똑같이 실패한다.** origin/main 0998c38e 작업 트리에서 같은 두 시험을 돌려 확인했다. a6c3ff54(run-journal)가 러너 로그 줄을 「steer from <이름> (N chars)」로 바꿔 입력한 글을 남기지 않는데, 시험은 그 줄에 글이 있기를 기대한다. 그 다음 줄의 CLI 입력 기록 확인은 통과한다. 이번 변경과 무관해 고치지 않았다.

  두 시험 모두 러너 로그의 원문 포함 여부를 검사한 결과가 `Expected: true`, `Received: false`였다.

- 회귀가 다시 찍은 다른 시험의 사진은 커밋 전에 되돌렸다.

## 화면 사진(`openspec/specs/local-agents/e2e/results/`)

- `lav01-chat-no-paste-mark.png`(PC 1280) · `lav01-phone-dark-chat.png`(휴대폰 390 · 밤): 「세미나 견적서 초안을 써 줘」 · 「다시해봐」 말풍선, 꼬리표 없음
- `lav02-old-desktop-no-paste-mark.png`: 이전 데스크톱 모양(2.1.341 표시가 남은 항목) — 같은 말풍선
- `lav03-terminal-hangul.png` · `lav03-terminal-hangul-close.png`: 터미널의 「견적서를 부가세 포함으로 고쳐 주세요」
- `lav04-full-terminal-input.png` · `lav04-full-chat-sent.png` · `lav04-phone-dark-full-input.png`: 전체 화면의 주인 입력란(터미널 · 대화 · 휴대폰 밤), 보낸 「표로 다시 정리해 줘」
- `lav05-other-full-suggest-only.png`: 정하윤의 전체 화면 — 「입력은 윤가람님만 해요 …」와 「프롬프트 제안하기」만
- `lav05-owner-full-input-suggestion.png`: 윤가람의 전체 화면 — 입력란과 정하윤의 제안 칩
- `lav-d01-app-terminal-local.png` · `lav-d03-app-terminal-hangul.png`: 데스크톱 앱 안 터미널(앱의 길) · 한글

## 결정(위임 판단)

- 한글 크기는 125% 로 정했다. 116% 는 전체 화면(15px)에서 여전히 띄어 보였다. 139%(딱 두 칸)는 글자가 줄보다 커져 첫 줄 위가 잘렸다. xterm 실험 페이지에서 11px · 15px 을 나란히 보고 골랐다(design.md §4).
- `unicode11` 애드온은 넣지 않았다. 폭 계산은 이미 맞고 원인은 글꼴이다. 공용 desktop · 웹 의존성을 늘리지 않았다.
- 전체 화면이 아닌 채팅 속 카드에는 입력란을 두지 않았다. 바로 아래 채팅 입력창이 같은 세션에 들어간다(지금 안내 그대로).
- 카드 입력은 채팅의 보내기 흐름이 아니라 그 실행의 `…/steer` 로 넣는다. 채팅에는 서버가 메시지만 남긴다.
- 앱의 길에는 터미널만 옮겼다. 「대화」 · 크기 · 상태는 서버에서 계속 온다.
- 데스크톱 앱 새 판이 필요하다. 앱의 길 · 원천의 표시 떼기 · 앞쪽 보냄은 desktop 쪽이다. 웹만 배포돼도 표시 떼기 · 한글 · 전체 화면 입력창은 동작한다. 릴리스는 하지 않았다(지시).

## 독립 검토(spec-check)

- 1회차: 고칠 것 1(design.md 가 ADR 모양이 아님 — 머리말 · 고르지 않은 안 · classDiagram · sequenceDiagram) · 물을 것 0 → design.md 를 ADR 로 다시 썼다. ⚠️ 도 고쳤다: 스펙 시나리오의 DOM 속성 · 수치, 두 번 보내기 막기 · 실행이 끝나면 입력란이 사라짐, 「권한 확인」 요구를 2.1.341 에 맞춰 MODIFIED, 표시 떼기 두 곳을 같은 답 시험으로 묶음(LAV-PASTE-SAME), 채팅 메시지 SQL 조각을 하나로(`WITH_SAID`), tasks.md.
- 2회차: 고칠 것 0 · 물을 것 1 → ⚠️ 를 고쳤다: 앱 길의 IPC 도 다른 IPC 처럼 주 창(하위 프레임 아님)만 받음(`main.js`), 스펙에서 글꼴 이름 · 크기 비율 · 40ms 같은 구현 값을 design 으로, 「단계 실행의 입력은 채팅에 남기지 않는다」 한 줄, iOS 의 한글 폭을 Risks 에.
- 3회차: 고칠 것 0 · 물을 것 1 → 스펙의 「PTY · Electron · 주 창」 낱말을 관찰되는 말로, 「이 변경을 담은 데스크톱 판부터」를 요구에.
- 재개 후 연결별 승인을 적용했다. 서버 승인 표를 해당 연결에만 쓰며 이후 키 입력은 로컬로 보낸다. 웹 로그인만 바뀌어도 이전 보기를 닫고 진행 중인 승인 요청을 폐기한다.

## 비고

- 「다시해봐」가 내 PC 로 가는 라우팅(lite/browser-stuck-handoff)과 러너의 작업 폴더 · MCP(lite/local-agent-browser-mcp)는 건드리지 않았다. 러너는 `pty-input` 한 줄 · 새 함수 `typeInto` · `localView` · 바이트 보내기 부분만 바꿨다.
- 운영 SQL · 운영 설정 변경은 없다.
- 검증 · 2026-12-14 21:31 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-14 21:36 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-15 06:02 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-15 10:00 · 단계 A+B · 통과 (verify.md)

## 영상 요청

- 영상 · 2026-12-15 06:20 · 만드는 중 · 실제 화면 데모와 구현 설명 영상 제작

## 영상

- 데모(실제 앱 · Claude Code 시험 대역): https://youtu.be/AJupkK_ghUE (2:31, 일부 공개). 견적서 초안을 요청한 뒤 「다시해봐」를 보내고 한글 표시와 전체 화면 입력을 확인한다. 동료의 직접 입력은 거절되고 제안은 작업자의 입력란 위에 나타난다.
- 구현 설명: https://youtu.be/HcLKcVfj_ps (3:18, 일부 공개). 연결별 서버 승인, 로그인 변경 시 기존 연결과 대기 중인 승인 무효화, 서버 중계와 앱 내부 경로의 차이를 설명한다. 문제 장면은 도해로 재구성했다.
- 원본 폴더: `pgpt-pro/demo/product/local-agent-run-view-v3-demo-ko/` · `pgpt-pro/demo/explain/` (slug `local-agent-run-view-v2-ko`) · `pgpt-pro/demo/product/local-agent-run-view-v2-explain-ko/`
- 스펙 증거: `openspec/specs/local-agents/e2e/results/`의 `lav*.png` 12장과 `local-agent-run-view-v3-demo-ko-frame-01.webp`부터 `06.webp`까지 6장.
- 실제 Electron 앱과 PTY, 로컬 서버, 고정 빌드와 지연 프록시를 썼다. Claude Code는 붙여넣기 기록과 응답을 재현하는 시험 대역이다. 편도 25ms에 녹화 부하가 큰 상태에서 키 17회 중앙값은 앱 37.9ms, 브라우저 479.3ms였다. 영상 끝의 키 30회 비교표는 별도 시험 결과다.
- 두 편 모두 한국어 음성과 자막, 측정값, 최종 화면을 대조했다. YouTube Studio에서 일부 공개를 확인했고 두 링크의 oEmbed 응답은 모두 200이었다.
- 제작 파일 남김 · 2026-12-15 10:46 · 사용자 지시로 보존(삭제 승인 범위 밖)

## 검수 요청

- 검수 요청 · 2026-12-15 10:46
