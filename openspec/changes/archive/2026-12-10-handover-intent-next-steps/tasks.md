## 0. 검증(구현 전)

- [x] 0.1 스펙 델타 · design 초안 → `spec-check.sh` 검증(채팅 요청 — 고칠 것은 고쳐 다시, 물을 것은 멈추고 보고): 1차 고칠 것 3 → 고침 → 2차 고칠 것 3 → 고침(물을 것 0)
- [x] 0.2 고치기 전 동작 기록: 맡기기 카드는 부탁 글과 「받기 · 거절」뿐, 받은 하위 방은 비어 있음(record.md, `project-room` 사진 f-pfh-e02-card-390)

## 1. 시험 먼저

- [x] 1.1 평가 세트 `server/eval/handoverIntent/cases.json`(분명함 · 짧음 · 애매함 · 부탁 아님 · 영어 · 글 안의 지시 — 지어낸 회사 · 사람, 기능 명세만 보고 씀)와 `measure.mjs`(`HIN_EVAL_ENV` 의 `PRO_LLM_*` 만 읽음) — 「준 사람의 뜻은 모델이 판단하고 …」 · HIN-E-01
- [x] 1.2 단위 시험(가짜 모델): 프롬프트 입력 · 읽기 형식 검사 · 확신 낮음 → 물어볼 것 · 단계 자르기 · 빈 글 · 원장 사실에 원문 없음 · 비공개 카드(owner) · 팀 어시스트 보기 — HIN-U-01~12
- [x] 1.3 통합 시험(로컬 DB · 가짜 모델 · 가짜 실행): 세 곳에서 카드 한 번 · 받는 사람만(403/404) · 네(받는 사람 계정) · 두 번 눌러도 한 번(409) · 고치기 · 아니요 · 물어보기(1:1 대화방) · 팀 어시스트와 겹치지 않음 · 상한 — HIN-I-01 · 01b · 02 · 03 · 04 (SQL 없는 서버는 공용 개발 DB 에서 열을 뺄 수 없어 시험하지 않음 — 읽기 확인 경로만 코드에)

## 2. 구현

- [x] 2.1 SQL `082_handover_intents.sql` + `verify/082_handover_intents.sql`(두 번 돌려도 안전), `deploy.json` — 「공유 메모에는 …」 · 「카드는 받는 사람만 …」
- [x] 2.2 판정 스킬 `skills/handover-intent`(SKILL.md · rules.json · prompts/read-intent.md)와 판정 모듈(입력 · 읽기 · 상한 · 원장) — 「준 사람의 뜻은 모델이 판단하고 …」 · 「결정 원장 …」 · 「상한 …」
- [x] 2.3 세 곳 연결: 프로젝트 받기 뒤 · 폴더 인계(사람) 뒤 · 공유 뒤, 팀 어시스트가 공유 줄을 읽지 않음 — 「넘겨받은 일에는 …」 · 「공유 메모에는 …」
- [x] 2.4 답 경로(`POST /api/handover-intents/:id/answer`) — 네 · 고치기 · 아니요 · 물어보기, 받는 사람 계정의 실행(하위 방 턴 · runAs · 변형 작업본) — 「네 …」 · 「고치기 …」 · 「확신이 낮으면 …」 · 「받는 사람만 …」
- [x] 2.5 화면: 카드 컴포넌트 하나를 하위 방 · 1:1 대화방 · 변형 화면에, 한영 사전 — 「휴대폰 · 밤 화면 · 영어 …」

## 3. 시험 · 회귀

- [x] 3.1 단위 · 통합 통과, 이웃 시험(프로젝트 맡기기 · 포크 · 공유 · 팀 어시스트 · followups · turnPlan · 폴더 인계) 회귀 — 341건 중 339(실패 2건은 origin/main 에서도 같음, record.md)
- [x] 3.2 Playwright F-HIN-01~08(세 곳 각각 카드 · 네 · 고치기 · 아니요 · 물어보기, 휴대폰 390(밤 포함) · PC 1280) 8/8 — `openspec/specs/handover-intent/e2e/results/`
- [ ] 3.3 실제 모델 평가 — 명령을 오케스트레이터에게 넘겨 실행 요청, 맞음 수 · 지연을 record.md 에
- [x] 3.4 `vite build` · `openspec validate handover-intent-next-steps --strict` · `check_mermaid.mjs`

## 4. 문서 · 영상

- [x] 4.1 design.md 를 구현에 맞추고 「결과」 절, record.md, CHANGELOG 한 줄, `e2e/README.md` §163
- [x] 4.2 구현 뒤 `spec-check.sh` 다시 — 3차 고칠 것 1(나간 받는 사람 404) 고침 → 4차 통과
- [x] 4.3 데모 · 구현 설명 영상(일부 공개) · record.md 「영상」 · 제작 파일 삭제 줄
