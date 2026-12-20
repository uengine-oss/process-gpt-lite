# 기록 — process-kanban-sales-example

## 요청 · 첨부

- 2026-12-20 20:49 채팅 · PO — 원문 · 해석은 proposal.md, 원문 사본 `/tmp/cb/lite-kanban/request.md`.
- 「이러한 방향」 = 소프트웨어 공장 change 보드 대시보드(일마다 카드 · 단계별 칸반 · 신청 · 피드백 · 질문 · 승인 요청 종 · AI CTO 대화)와 CS 도메인 「현장 · CS」 메뉴.

## 결정 · 번호

- 갈래 A(기본). PO 요청이라 proposal 승인 없음. PO 가 「설계부터」라고 해서 design.md 를 먼저 커밋하고 기다리지 않고 구현했다.
- PO 12-20 「기본적인 상식으로 일단 쭉 진행해. 초안을 보고 수정할테니」 → 설계 질문은 상식적인 추천안으로 정함. 정한 것 · 까닭 · 바꾸기 쉬운지는 design.md §3(D1~D14).
- SQL 번호: 095(`server/sql/095_process_boards.sql`). 088~090 · 093 은 열린 가지가 쓰고 있어 비켜 감.
- 가지는 처음에 낡은 origin/main(592f5c29)에서 갈라져 있었다. 커밋이 없어 최신 origin/main(d5e05d20)으로 빨리 감기(ff-only)한 뒤 시작했다.
- 12-20 오케스트레이터 보강(설계 커밋 뒤): 「보드는 Lite 의 프로세스 하나에 붙는 화면 · 단계는 그 프로세스의 단계에서 초안 · 영업 예시도 프로세스 → 보드 순서」 → design D15 · D16 · B6, SQL 에 `process_kind` · `process_key`.
- 정한 것(상식 추천안, PO 가 초안을 보고 고침): 보드 만들기는 회사 관리자만(D15) · 담당은 열린 건이 가장 적은 사람(D3) · 보기 기본 「참여자만」, 신청 기본 「팀 모두」(D8) · 질문 문턱 AI 0.7 · 역할 0.5(스킬 rules.json) · 닫힌 카드는 30일만 보임 · 알림 종류는 사건마다(D17).

## 한 일

- **보드는 프로세스에 붙는다.** 회사 프로세스 지도에서 프로세스를 고르면 머리에 「보드」(`ProcessMapView.vue`) → `/boards/p/<kind>/<key>` 가 그 프로세스의 보드를 열거나, 없으면 관리자에게 「이 프로세스의 보드 만들기」(`BoardSetup.vue`)를 연다. 초안은 그 프로세스의 단계(지도: `run.js procGraph · mainPath` 의 흔한 길, 정의: 활동 순서)로 열 · 역할을 만들고, 「템플릿 · 영업 관리」를 고르면 템플릿으로 채운다. 이름 · 순서 · 더하기 · 빼기 · 책임 역할 · 승인 역할 · 역할의 사람 · 보기 · 신청을 고쳐 만든다(뒤에도 「설정」).
- **서버** `server/lib/boards/`: `rules.js`(어휘 · 보드 JSON 검사 · 양식 검사 · 권한 · 옮기기 관문 · 담당 고르기 · 받는 사람 · 단계 초안 · 템플릿 언어 — DB 없음), `service.js`(보드 · 카드 · 대화 · 승인 · 알림, 한 동작 한 트랜잭션), `question.js`(판정 `decide` + 쓰기 `routeQuestion` · `toPerson` · `recoverStale`), `templates/sales.json`(한 · 영, 예제 7건 가상). `routes/boards.js` · `index.js` 연결. 공용 트랜잭션 도우미 `lib/supa.js tx` 를 처음 둠(헌법 C3).
- **스킬** `skills/board-question`(SKILL.md 기준 · rules.json 보기 · 문턱 · prompts read · route · answer 한 · 영).
- **화면** `src/views/BoardView.vue`(입구 모음 · 칸반 · 숫자 거르기 · 끌기), `src/components/board/`(CardDrawer · RequestSheet · BoardSetup · FieldInput · boardApi), `main.js` 경로, `TopBar` 「프로세스」 탭, `RoutineList` 「프로세스 보드 →」, `NotificationCard`(보드 알림 낱말 · `/boards/` 열기), `api.js` 사건 `board`, 영어 사전(이 기능의 키 100개).
- **DB** `server/sql/095_process_boards.sql`(새 테이블 4개 · RLS · 「프로세스 하나에 보드 하나」 · 「카드마다 열린 승인 요청 하나」) + `server/sql/verify/095_process_boards.sql`, change 폴더 `deploy.json`. 개발 DB 에만 적용(두 번 돌려 다시 실행 가능 확인). **운영에는 적용하지 않았다.**

## 시험

- 단위 `server/test/boards-rules.test.js` PB-U-01~10 10/10.
- 서버 · DB `server/test/boards.integration.test.js` PB-I-01~09 9/9(개발 DB, 시험 회사 둘, 판정 대역).
- 화면 Playwright `e2e/tests/feature/process-board.spec.js` F-PB-01~06 6/6 — 사진 `openspec/changes/process-kanban-sales-example/e2e/pb01~06-*.png`(PC 1280 밝게 · 어둡게 · 영어, 휴대폰 390 밝게 · 어둡게).
- i18n 사전 `node --test test/i18n-dictionary.test.js` 3/3.
- 이 맥에서 서버 · 시험을 돌리려면 공용 `server/node_modules` 에 없는 `word-extractor` 를 `NODE_PATH` 로 준다(예: `process-gpt-lite-mailatt/server/node_modules`, `process-gpt-lite-tiff/server/node_modules`).
- 실제 모델 평가(질문 라우팅 — 오케스트레이터가 실행):

```bash
cd /Users/uengine/uengine-platform/process-gpt-lite-process-kanban-sales-example/server
NODE_PATH=/Users/uengine/uengine-platform/process-gpt-lite-mailatt/server/node_modules node eval/boardQuestion/run.mjs /Users/uengine/uengine-platform/pgpt-pro/server/.env 2 \
  --out ../openspec/changes/process-kanban-sales-example/e2e/board-question-eval.json
```
판정: 사람에게 갈 질문을 AI 가 답함 0건 · AI 가 답할 질문 80% 이상 · 역할 맞춤 70% 이상(종료 코드 0).

## 영상

(구현 뒤 채움)
