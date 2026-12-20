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
- 서버 · DB `server/test/boards.integration.test.js` PB-I-01~10 10/10(개발 DB, 시험 회사 둘, 판정 대역 — 네 눈 · 자기 질문에 답하기 · 「사람에게 묻기」 권한 포함).
- 화면 Playwright `e2e/tests/feature/process-board.spec.js` F-PB-01~06 6/6(12-20 22:10 마지막 실행 36.4초) — 사진 `openspec/changes/process-kanban-sales-example/e2e/pb01~06-*.png`(PC 1280 밝게 · 어둡게 · 영어, 휴대폰 390 밝게 · 어둡게).
- i18n 사전 `node --test test/i18n-dictionary.test.js` 3/3.
- 이 맥에서 서버 · 시험을 돌리려면 공용 `server/node_modules` 에 없는 `word-extractor` 를 `NODE_PATH` 로 준다(예: `process-gpt-lite-mailatt/server/node_modules`, `process-gpt-lite-tiff/server/node_modules`).
- 독립 검증(spec-check): 1회차 21:43 고칠 것 3 · 물을 것 2 → 고침(예제 수 · 스펙에서 코드 경로 · ADR 형식 · 네 눈 D18 · 알림 「없으면 관리자」 · 권한 표 줄 나눔 · tasks.md · proposal Capabilities), 2회차 21:52 고칠 것 1(답하기 · 사람에게 묻기 서버 권한) → 고침, 3회차 21:56 **고칠 것 0 · 물을 것 1**(보드 카드와 지도 건 · 인스턴스 잇기 — PO 결정, 기본값 D19).
- 실제 모델 평가(질문 라우팅 — 오케스트레이터가 실행):

```bash
cd /Users/uengine/uengine-platform/process-gpt-lite-process-kanban-sales-example/server
NODE_PATH=/Users/uengine/uengine-platform/process-gpt-lite-mailatt/server/node_modules node eval/boardQuestion/run.mjs /Users/uengine/uengine-platform/pgpt-pro/server/.env 2 \
  --out ../openspec/changes/process-kanban-sales-example/e2e/board-question-eval.json
```
판정: 사람에게 갈 질문을 AI 가 답함 0건 · AI 가 답할 질문 80% 이상 · 역할 맞춤 70% 이상(종료 코드 0).

## 영상

- 데모(대역 — 회사 프로세스 지도의 회사 그래프는 메모리 대역, 질문 판정 · AI 답은 대본대로 답하는 대역 · 화면 · 서버 · 개발 DB 는 실제): https://youtu.be/_ZnXHzeh4oU (2:39, 일부 공개) — 실제 Lite 화면(이 작업 트리를 `vite build` 한 고정 빌드를 `vite preview` 로 · 자체 BFF, 회사 `process-board-demo`, 계정 `pro-rt-process-board-demo-ko-a~d@uengine.org` 정하윤 · 윤가람 · 도윤서 · 한지우 — 끝난 뒤 그 회사의 보드 · 알림 · 역할 · 팀 행과 계정의 방 · 메시지를 지웠다). 회사 프로세스 지도에서 「영업 관리(가상)」 → 「보드」 → 프로세스의 단계로 만든 열 초안 → 템플릿 「영업 관리」 · 예제 7건 → 칸반 → 한지우(보드 밖)가 전시회 리드 신청 → 리드에 카드 · 자기 건만 → 윤가람이 카드에서 질문(AI 가 안내로 답 · 근거 / 할인 15% 는 영업 팀장에게) → 끌어 상담 → 견적(견적 금액 채움) → 계약(계약 예정일 · 승인 요청) → 정하윤 휴대폰 Home 「승인」 → 승인 → 계약으로 이동 → 한지우 휴대폰 Home 「→ 계약」. 나레이션은 로컬 Qwen3-TTS(안치윤 복제).
- 구현 설명: https://youtu.be/10_ui8x7Mdk (3:01, 일부 공개) — 무엇을 만들었나 → 있는 것 · 없는 것 → 구성도(새로 만듦 · 고침 · 그대로) → 한 건의 흐름(신청 · 질문 · 관문 넷 · 승인 · 알림) → 새로 정한 것 → 설계와 달라진 것 · 독립 검토에서 고친 것 → 실제 화면(시험 사진 확대) → 시험 · 시험하지 않은 것 → 맺음(PO 결정 대기). 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 화면은 화면 시험 사진 · 구성도(녹화 대역 없음).
- 장면 사진: `openspec/changes/process-kanban-sales-example/e2e/process-board-demo-ko-frame-01~07.webp`
- 녹화 전 · 뒤 화면 시험 F-PB-01~06 6/6(마지막 22:10 — 네 눈 반영 뒤).
- 제작 파일 삭제 · 2026-12-20 22:09 · 21곳 · 약 185MB(데모 폴더 통째 · 설명 영상 그림 원본 2 · 그림 PNG 8 · 나레이션 · 미리 보기 · 완성본 4 · 대본, 녹화용 빌드 · 업로드 목록 · 빌드 확인 폴더)
- 녹화에서 찾은 결함: 없음. (녹화 중 바꾼 것: 데모 대역의 AI 답 문장에 「다음 달 중순까지」를 더함 — 대본 대역의 글일 뿐 제품 코드 아님.)
- 검증 · 2026-12-20 21:43 · 단계 A+B · 고칠 것 3 · 물을 것 2 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 21:52 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 21:56 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 생략 · 2026-12-20 22:09 · 사용자 결정 2026-12-20 — PO 「기본적인 상식으로 일단 쭉 진행해. 초안을 보고 수정할테니」: spec-check 3회차 고칠 것 0, 남은 물을 것 1(보드 카드와 지도 건 · 인스턴스 잇기)은 상식 기본값 (가) 따로 둠 · 후속으로 정해 design D19 · 위임 판단 표에 적음 — 검수 때 PO 가 고름

## 검수 요청

- 검수 요청 · 2026-12-20 22:09

## 실제 모델 평가(오케스트레이터 · 2026-12-20 22:1x)
- `server/eval/boardQuestion/run.mjs` 20건 × 2회(PRO_LLM 설정 모델): **AI 가 답할 질문 20/20 · 사람에게 갈 질문을 AI 가 답함 0건 · 역할 맞춤 13/14 → 통과**(기준: 0건 · 80% 이상 · 70% 이상). 틀린 1건은 P10#2(리드에게 갈 질문 → 담당). 결과 `e2e/board-question-eval.json`.
- PO 결정 「보드 카드를 지도 건 · Classic 인스턴스와 이을지」: PO 지시(12-20 「기본적인 상식으로 일단 쭉 진행해. 초안을 보고 수정할테니」)로 추천 (가) 따로 두고 후속 — 초안 검토 때 바뀔 수 있음.
