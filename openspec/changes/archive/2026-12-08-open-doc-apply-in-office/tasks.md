# 작업 — open-doc-apply-in-office

바로 구현하는 change다(계획 검토가 아니다). 스펙 델타와 design.md는 구현한 뒤 실제 구현 내용에 맞춰 썼다. 완료한 항목은 체크한다.

## 1. 조사

- [x] 1.1 에이전트가 받는 열린 문서 정보(PDF): `craftLive.liveHint`의 「새 판」 갈래 — 작업실에 없는 파일, 파일 접근 방법 · PDF 수정 방법 없음(R2)
- [x] 1.2 쓸 수 있던 도구: 중계 빈 도구 하나(「채팅 카드에서 열어 달라고 하세요」, R1), `office_apply_ops` · `office_convert`는 중계가 거르고 PDF를 받지 않음, 대화의 파일을 여는 도구 없음
- [x] 1.3 브라우저를 연 이유: 앞단 계획에 열린 문서 정보가 없음(R3), 그림은 주소 텍스트로만 전달 · `browser_task` 설명은 링크 뒤의 파일을 브라우저로 열도록 안내(R4)
- [x] 1.4 이음오피스 PDF의 프로그램 편집 범위: 엔진(`save-pdf.ts`)은 글 · 그림 · 쪽 · 주석을 편집할 수 있으나 MCP로 제공하지 않음(design.md 표)
- [x] 1.5 PyMuPDF로 한글 PDF 고치기 시험(redaction + `insert_htmlbox` · 표 · 주석 · 쪽)

## 2. 구현

- [x] 2.1 `server/lib/officeOpen.js`: 대화의 파일 찾기(이름 · card id) · 화면에 `office.open` 전달 · 세션/표시 기다리기 · 수정 방법(`live` · `new_version`) · `roomHasOfficeDoc`
- [x] 2.2 `server/mcp/office.js`: `office_open`(항상 목록에 있음), 빈 도구 설명에서 「열어 달라고」를 지움, 대화(`X-Conversation-Id`)를 도구에 전달
- [x] 2.3 화면: `src/api.js` 이벤트 `office.open`, `src/stores/app.js` `openAsked`(메시지를 보낸 화면 · 현재 대화 · 이미 열린 문서는 그대로)
- [x] 2.4 `craftLive.newVersionWay`: 주소 → 작업실 → PyMuPDF(PDF) → 같은 이름, 모든 열린 문서 안내에 브라우저 금지
- [x] 2.5 앞단 계획에 열린 문서 정보 전달(`turnPlan.openOf` · `frontMessages`) · 대화의 파일에 브라우저 단계 금지
- [x] 2.6 방에 이음오피스 문서가 있으면 턴 처음부터 도구 활성화(`agent.js` delegate)
- [x] 2.7 첨부한 그림을 모델 입력으로 전달(`attachments.inputImages` → `[InputData]` `images`, 메시지 끝)
- [x] 2.8 `browser_task` 설명: 이 대화의 파일을 읽거나 고치는 데 쓰지 말 것

## 3. 시험

- [x] 3.1 단위 OAP-U-01~08 · HTTP OAP-H-01(`server/test/officeOpen.test.js`, 가짜 office-host · 가짜 모델)
- [x] 3.2 기존 단위(`openDocLive` · `agentBrowser` · `projectNote` 등)와 서버 전체 회귀 시험 — 기존 실패와 구분
- [x] 3.3 화면 F-OAP-01 · 02(`e2e/tests/feature/open-doc-apply-in-office.spec.js`), F-ED-01 기대값 — 이 기계에서는 Docker · 로컬 DB가 멈춰 있어 실행하지 못함
- [x] 3.4 카탈로그 `e2e/README.md` §142(main 의 #235 가 §139, #234 가 §140, #236 이 §141 을 써서 12-08 번호를 옮김)

## 4. 문서

- [x] 4.1 proposal 「요청」에 덧붙인 말(12-07 · 채팅)
- [x] 4.2 스펙 델타(`specs/office-live-edit/spec.md`, `openspec validate --strict`)
- [x] 4.3 design.md(ADR · 원인 표 · PDF 편집 범위 표 · Mermaid 클래스 · 시퀀스, `check_mermaid.mjs`) · CHANGELOG

## 5. 남은 일(사람)

- [ ] 5.1 office-host PDF 엔진 편집을 MCP 도구로 제공할지 결정(후속 — office-host 저장소)
- [ ] 5.2 실제 휴대폰으로 확인(편집기 시트 · 띠), 운영 deepagents 이미지가 `[InputData]` `images`를 읽는 버전인지 확인

## 6. 함께 수정한 결함(12-08)

- [x] 6.1 같은 이름의 판이 여러 개면 사용자가 열어 둔 판을 연다(`agent.js` `turn.openDoc` · `officeOpen.findRoomFile`). 그래도 모호하면 판 목록(card id · 원본/새 판 N · 만든 시각 · 출처)을 보여 주고 거절한다. 열린 PDF 안내에 열린 판의 card id를 표시한다(`craftLive.newVersionWay`). `namedFiles`에 `card` · `at` · `cards`를 포함한다.
- [x] 6.2 휴대폰 띠와 답변 말풍선이 겹치지 않게 한다(`OfficeSheet` 띠 높이 → `CraftLiveOverlay` `lift`, 띠는 입력 단추 왼쪽 공간에 배치한다).
- [x] 6.3 단위 OAP-U-09 · 10, 기대값 BQ-F-06 · agentBrowser, 화면 F-OAP-03(휴대폰 390 밝은 테마 · 밤 테마), F-OAP-02 안내 기대값, OAP · OA 회귀
- [x] 6.4 스펙 델타(새 요구사항 · F-OAP-02 기대값) · design.md 12-08(결정 8~10) · record.md · e2e/README §142
