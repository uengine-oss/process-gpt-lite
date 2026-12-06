## 1. 습관 없이 판정 다시 재기

- [x] 1.1 지어낸 NotebookLM 사례 21개(단계 24개) `server/test/notebooklm-gate-cases.json`, 실제 모델로 돌리는 `server/eval/browserGate/live.mjs`(보통 · `--first-unread` · `--record`)
- [x] 1.2 예전 방식 67/72 · 39/48, M-1204-05 위에서 65/72 · 39/48(「not JSON」 0) — F1 하지 않음
- [x] 1.3 F2 승인한 동작의 확인 하나(`approvedOnCard`) — BI-U-35
- [x] 1.4 F4 「보기만」의 말(메뉴 · 고르는 목록 열기 · 내려받기) — BI-U-36
- [x] 1.5 다시 재기: 70/72 · 47/48, 기록한 실제 답으로 다시 읽기 NB-R-01 · 02

## 2. 습관

- [x] 2.1 프로젝트 원칙의 `habits`(6줄 · 사이트 · 어떻게 · 누가 · 언제), 모델은 쓰지 않음, 글 · 자르기 · 고정 · 되돌리기 — PP-U-22
- [x] 2.2 모으기: 카드에서 승인(`keepApproved` · `habitBarred`) — BI-U-38, 「직접 제어」(`PageDriver.pressedAt` · `noteShown`) — BI-U-39
- [x] 2.3 배우기 `lib/browserHabits.js`(앞단 모델 0.7 + 한 줄, 직접 제어 단계는 첫 판정으로 먼저 거름) · `addHabit` 칩 — BH-U-01~06
- [x] 2.4 쓰기: 의도 판정 `by_habit` · `covered_by: habit` · 작업 기록 화면 — BI-U-37
- [x] 2.5 「프로젝트 원칙」 시트의 「브라우저 습관」 칸
- [x] 2.6 DB가 필요한 시험: `addHabit` · 칩 · 되돌리기 통합(PP-I-32), Playwright F-AB-18 · 19 — 로컬 DB에서 통과, F-AB-19의 사이트는 이 컴퓨터의 네트워크 주소에서 실행(개발 스택에서는 루프백이 이 앱의 로그인 자리)
- [ ] 2.7 사람의 PC 브라우저(데스크톱 앱)의 「직접 제어」 단계 — PC 쪽 `pressedAt`

## 3. 독립 검토 반영(같은 날)

- [x] 3.1 페이지의 글은 경계 줄 사이 JSON(`dataText` · `habitQuestion`), 승인 후보는 카드의 글만, 편집기 글은 빼기 — BH-U-02 · 08, BI-U-38
- [x] 3.2 「습관」 보기는 첫 판정의 갈래로(`habitOffer`), 지우기에 「다른 사람의 것」(`others`), 그 사이트의 습관만(`habitsHere`), 계획 글에서 빼기(`habitList`) — BI-U-37 · 40, PP-U-22, NB-R-02
- [x] 3.3 읽지 못한 것은 막기(`habitBarred` · `policyRead`) — BI-U-41 · BH-U-07
- [x] 3.4 로그인 화면 · 로그인 사이트의 「직접 제어」는 남기지 않기(`showingHand` · `signInHost`), 누르기는 읽기를 0.15초까지 — BI-U-39
- [x] 3.5 승인한 동작의 확인은 누르기 · 제출 · 대상 · 같은 사이트 — BI-U-42, 습관은 글과 사이트로 · 되돌린 습관 · 서버의 출처 — PP-U-23 · PP-I-32, 프로젝트 먼저 — BH-U-05
- [x] 3.6 실제 모델로 다시 재기: 66/72 · 41/48(잘못 진행 0), 결과 파일의 모델 이름을 역할 이름으로

- [x] 3.7 (확인 검토) 로그인 화면은 페이지의 구조로(`SIGN_IN_JS`), 습관의 사이트는 주소 그대로(`habitHost` · `habitSites`), 되돌린 습관 100, 출처는 빌리지 못함(`provenances`), 지금 페이지의 제목 — BI-U-37 · 39 · BH-U-09 · PP-U-23 · browserDriver

## 4. 문서

- [x] 4.1 스펙 `agent-browser` · `project-room`, 이 변경의 design.md(ADR, 그림 둘), 설계 노트 `docs/agent-browser/design.md` 2026-12-04(저녁) 절, 카탈로그 §124, CHANGELOG
- [x] 4.2 운영 작업 기록을 읽는 읽기 전용 SQL(실행하지 않음)
