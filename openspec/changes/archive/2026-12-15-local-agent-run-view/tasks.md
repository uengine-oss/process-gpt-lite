## 1. 대화 탭의 붙여 넣기 표시

- [x] 1.1 Claude Code 2.1.341 의 기록 모양(`</pasted_content id="…">`)을 실행 파일에서 확인하고, 가짜 CLI 가 그 모양으로 기록하게 한다(`FAKE_TUI_PASTE_WRAP=id`) — 「채팅 실행의 첫 메시지는 …」
- [x] 1.2 데스크톱이 「대화」 항목을 만들 때 표시를 뗀다. 첫 메시지 알아보기도 같은 규칙을 쓴다 — LAV-PASTE(`desktop/test/localTerm.test.js`)
- [x] 1.3 페이지가 같은 규칙으로 뗀다(옛 앱 · 남은 기록). 두 곳이 같은 답을 내는지 확인한다 — LAV-PASTE-SAME(`server/test/pasteMarks.test.js`)
- [x] 1.4 화면 확인 — F-LAV-01(2.1.341 기록 · PC 1280 · 휴대폰 390 밤) · F-LAV-02(옛 앱이 보낸 항목)

## 2. 터미널의 한글 폭

- [x] 2.1 원인을 잰다(셀 7.22px · 「가」 10.38px · 녹화 잉크 폭 약 65%), 크기 116 · 120 · 125 · 139% 를 xterm 에서 비교한다 — design §Decisions 4
- [x] 2.2 한글 범위에만 키운 글꼴을 목록에 두고, 그 @font-face 가 상수와 같은지 확인한다 — LAV-FONT(`server/test/localTermTheme.test.js`)
- [x] 2.3 브라우저 · 데스크톱 앱에서 「가」 / 두 칸 > 0.85 — F-LAV-03 · D-LAV-03

## 3. 전체 화면의 입력창

- [x] 3.1 전체 화면이면 채팅 실행 카드에도 주인의 입력란(대화 · 터미널 아래), 닫으면 채팅 입력창 안내 — F-LAV-04 · F-LAV-04b(휴대폰 390 밤)
- [x] 3.2 주인의 말은 그 CLI 로, 채팅에도 그 사람의 메시지로, 카드의 입력은 친 그대로. 주인이 아니면 403 — LAV-STEER(`server/test/chatAgents.test.js`)
- [x] 3.3 다른 사람의 전체 화면은 제안만, 터미널에 친 키는 CLI 에 닿지 않음, 입력 API 403 — F-LAV-05
- [x] 3.4 「끝내는 중이에요」는 실행이 끝나면 사라지고, `WaitForMcpServers` 는 「MCP 서버 기다림」 — 영문 사전 · `i18n-dictionary`

## 4. 앱 안의 내 실행 터미널

- [x] 4.1 앱 창 ↔ 러너의 PTY 를 IPC 로 잇는다. 범위는 서버 페이지 · 이 러너의 실행 · 보기를 연 창이고, 창이 가면 보기를 놓고 러너가 멈추면 gone — LAV-LOCAL-1 · LAV-LOCAL-2
- [x] 4.2 러너가 서버로 보내는 바이트는 조용하다 처음 나온 조각을 곧바로 — LAV-LOCAL-3(진짜 PTY)
- [x] 4.3 진짜 데스크톱 앱에서 앱의 길로 열리는지 확인 — D-LAV-01
- [x] 4.4 키 → 화면 지연을 이전(origin/main) · 이후, 서버까지 한쪽 0 · 25ms 로 잰다 — D-LAV-02, `bench/` · record.md

- [x] 4.5 서버가 연결마다 작업자·기기·실행·터미널을 확인하고 로그인 변경 시 열린 연결과 승인 대기를 무효화한다. LAV-AUTH-1~3 · D-LAV-04

## 5. 회귀 · 문서

- [x] 5.1 데스크톱 · 서버 단위, `vite build`, Playwright 회귀(local-agents-view · startwait · collab · mobile · chat-agent-desktop · my-pc-handoff · desktop local-agents · desktop-harden)를 돌리고, 다시 찍힌 다른 시험의 사진은 되돌린다
- [x] 5.2 스펙 델타 · design.md · `docs/local-agents/design.md` §5.16 · record.md
- [x] 5.3 데모 · 구현 설명 영상(일부 공개) — record.md 「## 영상」
- [ ] 5.4 데스크톱 새 판(출시판 저장소에 같은 파일 옮기기) — 이 변경에서는 하지 않음, 필요만 보고
