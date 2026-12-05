## 한 일의 기록 (2026-12-05 — 사용자 지시로 계획 승인 없이 구현)

## 1. 원인 확인

- [x] 1.1 녹화(42초)의 장면과 코드 길을 맞춰 원인 둘을 확인: 방 판정이 열어 둔 문서 · 최근 결과물을 읽지 않음, 「계획에 넣기」 갈래가 구조적 신호 없이는 칩에서 턴을 끝냄
- [x] 1.2 실제 모델(개발 게이트웨이의 빠른 모델, 판정 서버 없이)로 녹화 문장의 방 판정 — 사실 없이 other 0.72, 열린 문서 + 결과물과 함께 other 0.95 (`openspec/specs/room-rules/e2e/results/open-doc-request-live-1205.txt`)

## 2. 서버

- [x] 2.1 `skills/project-plan/rules.json`: `room.now`(질문 · 보기 now · keep, 한국어 · 영어), `room.options.other` 글에 「열어 둔 문서나 방금 만든 결과물을 지금 고치거나 더하라는 일 포함」
- [x] 2.2 `lib/projectNote.js`: `roomTexts` 가 질문 · 보기를 키마다 기본 판으로 채움, `offerApply` · `claimApply`(조건부 갱신 한 번 — 409 · 404) · `releaseApply`
- [x] 2.3 `lib/roomOutputs.js`: `judgeOutputs`(이 방의 사흘 안 결과물, 새것부터 세 개)
- [x] 2.4 `lib/roomRules.js`: `docLine` · `outputsLine` · `roomState`(있을 때만 두 줄), `readRoom({doc, outputs})`, `readNow` · `nowState` · `nowPick` · `NOW_BAR` · `NOW_OPTIONS`
- [x] 2.5 `lib/agent.js`: 결과물을 계획 · 규칙과 나란히 읽어 방 판정에 넘김, 「계획에 넣기」 갈래에서 `addFromMessage` ∥ `readNow` — now 면 원칙에 넣고 `other` 로, 아니면 칩(대상이 있으면 `offerApply`), 작업 기록 `room` 행 `doc` · `outputs` · 새 행 `room_now`
- [x] 2.6 `index.js`: `POST /api/threads/:id/note/apply` — `claimApply` → `runTurn({again: true, fresh: true, openDoc})`, 시작 실패 → `releaseApply`

## 3. 화면

- [x] 3.1 `src/components/Message.vue`: 원칙 칩에 「지금 반영하기」(`plan-change-apply`) · 「반영을 시작했어요」(`plan-change-applied`), 밝은 · 밤 테마 모두 `--ink` 바탕
- [x] 3.2 `src/stores/app.js`: 새 함수 `applyPlan` — 누를 때 열린 문서를 함께 보냄(`send()` 는 고치지 않음)
- [x] 3.3 `src/components/RunJournal.vue`: 방 판정 줄에 「연 문서 있음 · 최근 결과물 N」, 새 줄 「지금 할 일 판정」
- [x] 3.4 `src/i18n/ko-en.json`: 「지금 반영하기」 → Apply now, 「반영을 시작했어요」 → Started applying it

## 4. 시험

- [x] 4.1 단위 `server/test/open-doc-request.test.js` PP-U-17~21 — 5/5
- [x] 4.2 통합 `server/test/projectPlan.integration.test.js` PP-I-27~31(실제 DB · 실제 턴, 가짜 판정 · 모델 · 에이전트) — 5/5, 같은 파일의 PP-I-01~26 함께 통과
- [x] 4.3 Playwright `e2e/tests/feature/project-plan.spec.js` F-PP-11~14(자기 스택, PC · 휴대폰 390 밝은 · 밤) — F-PP-01~14 14/14
- [x] 4.4 실제 모델 확인 `server/test/open-doc-request.live.mjs`(3회씩) — 결과 파일 1.2
- [x] 4.5 관련 회귀 묶음 16개 파일(방 판정 · 원칙 · 브라우저 작업 · 대화 옮기기 · 약속 · i18n) — 244/244
- [x] 4.6 회귀 카탈로그 `e2e/README.md` §127, 증거 `openspec/specs/room-rules/e2e/README.md`

## 5. 문서

- [x] 5.1 스펙 델타(room-rules · turn-plan)와 design.md 를 구현에 맞춤, Mermaid 세 개 `check_mermaid.mjs` 통과, `openspec validate` 통과
- [x] 5.2 `docs/room-rules/design.md` 2026-12-05 절, `skills/project-plan/SKILL.md` 절차, `CHANGELOG.md`

## 6. 남은 것

- [ ] 6.1 운영 판정 서버(`PRO_JUDGE_URL`)로 `room.now` 분포 측정 — 배포 뒤 작업 기록 `room_now` 행으로
- [ ] 6.2 설명 · 시연 영상(이번 PR 뒤 따로)
- [ ] 6.3 병합 뒤 `openspec archive`
