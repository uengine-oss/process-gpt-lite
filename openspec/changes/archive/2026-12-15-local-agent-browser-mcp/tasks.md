## 1. 서버

- [x] 1.1 조종사(`pcBrowser.js`): CLI 의 호출 하나 = 브라우저 작업의 동작 하나, 기다림 · busy · 줄 · 끝(done · 멈춤 · 실행 끝 · 5분 쉬기) — PB-U-01 ~ 03 · 05 · 06 · 10 · 11
- [x] 1.2 호출자 = 그 실행의 대화 · 사람이 직접 친 말(typed · 채움 문구 빼기 · 30분) — PB-U-04 · AB-PC-04
- [x] 1.3 브라우저 작업 루프에 조종사 등록 · 계획 건너뛰기 · 「정직」 검사 예외(`browser.js` 4곳) · 에이전트 작업 시작에 호출자 주입(`agentBrowser.js`) — PB-I-01 ~ 03 · AB-PC-03
- [x] 1.4 `caps.liteBrowser` 를 지키고 실행의 도구 정보에 `browser` (`devices.js` · `pcTools.js`) — PB-U-07
- [x] 1.5 경로 `POST /api/local-agents/tools/browser` 와 서버의 확인(403 `no_browser`) — PB-U-09 · PB-I-03
- [x] 1.6 구매 관문은 그대로(목표 = 하려는 일 + 사람의 말, 사기 전 확인은 사람의 말) — PB-U-08 · PB-I-01 · 02
- [x] 1.7 파일만 보낸 메시지에 `filler` 표시(`chat.js`)
- [x] 1.8 `server/.env.example` 에 `PRO_PC_BROWSER_WAIT_MS` · `PRO_PC_BROWSER_IDLE_MS`

- [x] 1.9 카드 생성 전 동시 조회가 대기 시간을 넘거나 시작이 거절될 때 조회에도 결과를 돌려준다 — PB-U-12

- [x] 1.10 멈춘 실행의 이전 요청 제외, 멈춤과 겹친 호출 및 새 입력 확인 — PB-U-13 · PB-I-04
- [x] 1.11 작업 전 보호 표시 저장 · 종료 응답 순서 · 저장 실패 뒤 같은 실행의 읽기 전용 유지 — PB-U-14 · PB-I-05

- [x] 1.12 실행 카드의 멈추기와 대기 중인 승인 취소 연결 — PB-I-06

- [x] 1.13 정상 종료한 작업의 요청 소진과 작업 중 새 입력 보존 — PB-I-07

## 2. 데스크톱 앱

- [x] 2.1 MCP 도구 열한 개 · 안내문 · 그림 내용(`desktop/src/mcp`) — DB-01
- [x] 2.2 ToolDesk 의 `browser` · `pictures` · `browserCall`(이전 판 서버 404 문구) — DB-01 · 02
- [x] 2.3 Claude Code 허용 목록(`allowedTools` — 「매번 묻기」면 `browser_look` 만) · `--mcp-config`(작업 폴더에 `.mcp.json` 없음) — DB-03
- [x] 2.4 runner 가 `tools.browser` 를 넘기고 hello 에 `liteBrowser` — DB-04

## 3. 시험 · 확인

- [x] 3.1 화면 시험 F-PCB-01 · 02(PC · 휴대폰 밝게 · 어둡게, 사진 `openspec/specs/local-agents/e2e/results/pc-browser/`)
- [x] 3.2 회귀: 서버(브라우저 · 내 PC 도구 · 로컬 에이전트) · 데스크톱 전체 · `pcProposals.e2e.mjs`(도구 목록 갱신) · e2e(pc-proposals · agent-browser · local-agents-view)
- [x] 3.3 실제 Claude Code 2.1.341 확인: `--mcp-config` 연결 · 도구 열한 개 · 각본 모델로 browser_open → browser_done · `.mcp.json` 승인 창
- [x] 3.4 스펙 델타 · design(ADR) · spec-check
- [x] 3.5 데모 · 구현 설명 영상(record.md 「## 영상」)
