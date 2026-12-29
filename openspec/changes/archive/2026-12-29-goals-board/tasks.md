# 할 일

## 1. 바탕 (이 change 의 첫 묶음)

- [x] 1.1 SQL 107 과 확인 SQL, 되돌리는 법
- [x] 1.2 보드의 셈 · 연산 · 되돌리기 `server/shared/boardOps.js`
- [x] 1.3 저장과 읽기 `server/lib/projectBoard.js` · `projectBoardStore.js` · `projectSources.js`, 길 `server/routes/projectBoard.js`
- [x] 1.4 처음 정하기의 `board.ops`, 줄 이름 「프로덕트(시스템 · 서비스)」
- [x] 1.5 견본 `server/test/fixtures/goals-board.json` · `goalsBoard.mjs`, 시험 GB-U · GB-I
- [x] 1.6 design · 스펙 델타

## 갈래의 규칙

- 2 · 3 · 4 는 서로 기다리지 않는다. 적힌 파일만 고친다. 다른 갈래의 파일을 고쳐야 하면 멈추고 알린다.
- **아무도 고치지 않는 파일**(고쳐야 하면 바탕을 맡은 쪽에 알린다): `server/shared/boardOps.js`, `server/lib/projectBoard.js`, `server/lib/projectBoardStore.js`, `server/lib/projectSources.js`, `server/lib/projectGoals.js`, `server/lib/projectGoalStore.js`, `server/sql/107_goals_board.sql`, `server/test/fixtures/goals-board.json`, `server/test/fixtures/goalsBoard.mjs`, `server/test/goalsBoard*.test.js`.
- 영어 짝 `src/i18n/ko-en.json` 은 갈래 C 만 고친다. 갈래 B 는 새 글의 목록과 영어를 갈래 C 에 넘긴다. `CHANGELOG.md` · `prompts.json` · `record.md` · `tasks.md` 는 5 에서 고친다.
- 뜻을 정규식이나 낱말로 판정하지 않는다. 자료와 견본은 지어낸 것만 쓴다.

## 2. [P] 갈래 A — 전체 읽기와 초안

고칠 파일: `server/lib/projectGoalStart.js`, `server/lib/projectGoalParts.js`, `server/lib/projectGoalJobs.js`, 새 `server/lib/projectRead*.js`, `skills/project-goals/rules.json`, `skills/project-goals/SKILL.md`, `skills/project-goals/prompts/{start,frame,wire}*.md`, 새 `skills/project-goals/prompts/{read,merge}*.md`, `server/eval/goalsStart/*`, `server/test/projectGoalStart*.test.js`, `server/test/projectGoalParts*.test.js`, 새 `server/test/projectRead*.test.js`. 그림 쪽 읽기에 꼭 필요하면 `server/lib/pdfPages.js` 와 `server/lib/pdfPageJobs.js` 도 고친다.
건드리지 않을 것: `src/`, `server/routes/`, `server/lib/agent.js`, `e2e/`.

- [x] 2.1 주인이 열 수 있는 대화 전체와 문서를 모으고, 본문 · 표를 자리(쪽 · 표)와 함께 조각낸다
- [x] 2.2 문서 안의 그림에 든 일정을 읽는다(PDF 의 그림 쪽, docx · pptx 의 그림)
- [x] 2.3 조각마다 후보를 받고 구절을 확인한다. `pro_project_read_chunks` 로 다시 읽지 않는다. 지워진 메시지가 든 조각은 버리고, 30일 넘게 쓰지 않은 행을 지운다
- [x] 2.4 후보를 합친다. 목적과 준비하는 일을 모델이 가르고, 다른 날짜는 둘 다 남긴다
- [x] 2.5 뼈대와 줄의 답에 과제 · 단계의 서술 · 담당 · 날짜를 더해 `result.ops` 를 만든다. `applyOps` 로 할 수 있는 연산인지 본다. `result.read` · `result.unread` 를 채운다. 지금의 결과 값은 남긴다
- [x] 2.6 정한 뒤의 「다시 읽기」(`POST /goals/job` 의 `kind: 'reread'`): 있는 것과 견주어 새로 찾은 것만 `ops` 로 만든다
- [x] 2.7 상한을 평가로 정해 `rules.json` 의 `read` 에 둔다. 재는 것: 과제 · 날짜를 찾은 수, 계약을 목적으로 고른 수, 호출 수, 걸린 시간. 계약이 정말 목적인 프로젝트도 넣는다
- [x] 2.8 시험: 긴 문서의 뒤쪽 표, 그림 일정, 못 볼 자료, 다시 읽기, 중간에 멈춘 서버, 상한

## 3. [P] 갈래 B — 보드 화면

고칠 파일: 새 `src/components/goals/board/*`(시작은 `ProjectBoard.vue`), 새 `src/goalsBoard.js`(화면의 셈), 새 `src/styles/goals-board.css`, 새 `server/test/goalsBoardUi.test.js`, 새 `e2e/tests/feature/goals-board.spec.js`.
건드리지 않을 것: 지금 있는 `src/` 의 파일 모두(`src/stores/app.js` · `ProjectGoalsSheet.vue` · `src/goals.js` 포함), `server/lib/`, `skills/`.

갈래 C 와의 이음(둘 다 이대로 만든다): `ProjectBoard.vue`
- props: `board`(읽기의 답 그대로), `mode`(`'live'` · `'draft'` — 처음 정하기 전), `busy`, `failed`(`{code, at, message}` 또는 null)
- emits: `save(ops)`, `check({check, action})`, `source(근거)`, `dirty(바뀜)`, `close`
- expose: `propose(ops)` — 외부에서 받은 연산을 계획 모드에서 수정한 내용에 이어 붙여 미리 보여 준다. `pending()` — 저장하지 않은 연산
- slots: `say`(말로 고치기), `people`(계획 관리), `history`(바뀐 기록)

- [x] 3.1 표: 관점 · 줄 · 단계 카드, 체크 표시, 서술, 과제별 위치
- [x] 3.2 카드 열기: 체크 포인트의 과제 · 근거 · 담당 · 날짜, 주인의 확인, 열 수 없는 근거
- [x] 3.3 마일스톤 선: 꺾인 선, 지금 단계와 견주기, 여러 선을 가려 보기
- [x] 3.4 전체와 과제별 보드(`boardOf`)
- [x] 3.5 계획 모드: 끌기 · 고치기 · 바뀔 것 · 오르내릴 단계 · 취소 · 저장. `board.rev` 가 바뀌면 고친 것을 새 보드에 다시 얹고, 얹지 못한 것을 알린다
- [x] 3.6 390px, 터치, 자판, 화면 읽기 도구, 어두운 화면
- [x] 3.7 시험은 견본 JSON 으로 서버 없이 돌린다

## 4. [P] 갈래 C — 말로 고치기 · 권한 · 되돌리기 · 기존 화면과의 이음

고칠 파일: 새 `server/lib/projectBoardSay.js`, `server/routes/projectBoard.js`(`/board/say` 만 더함), 새 `skills/project-goals/prompts/board-say*.md`, `server/routes/projectChanges.js`, 방에서 말로 고칠 때 `server/lib/agent.js`, 새 `src/components/goals/BoardSay.vue` · `BoardPlanners.vue` · `BoardHistory.vue`, `src/components/ProjectGoalsSheet.vue`, `src/components/ProjectGoals.vue`, 지금 있는 `src/components/goals/*.vue` · `ctx.js`, `src/components/ProjectChangeChip.vue`, `src/stores/app.js`, `src/App.vue`, `src/goals.js`, `src/styles/goals.css`, `src/i18n/ko-en.json`, `server/test/goalsUi.test.js`, 새 `server/test/projectBoardSay*.test.js`, `e2e/tests/feature/project-goals.spec.js` · `project-goals-draft.spec.js`.
건드리지 않을 것: `src/components/goals/board/*`, `src/goalsBoard.js`, `skills/project-goals/rules.json`, 갈래 A 의 서버 파일.

- [x] 4.1 `src/stores/app.js` 에 보드 읽기 · 저장 · 되돌리기 · 맡기기 · 말로 고치기. 소식 `projectGoals` 에 다시 읽기
- [x] 4.2 `ProjectGoalsSheet.vue` 가 `ProjectBoard.vue` 를 담는다. 갈래 B 가 끝나기 전에는 같은 인터페이스를 갖춘 빈 컴포넌트로 시험한다
- [x] 4.3 「이렇게 이해했어요」를 채운 보드로: 빈 보드에 `result.ops`(`applyOps(…, {owner: true, max: LIMITS.startOps})`), 못 읽은 것, 정하기 `PUT /goals` 의 `board.ops`. `result.ops` 가 없는 옛 일거리는 지금 화면으로 보인다
- [x] 4.4 말로 고치기 `POST /board/say`: 연산만 돌려주고 저장하지 않는다. 분명하지 않으면 묻는다. 화면은 `propose(ops)` 로 미리 보인다
- [x] 4.5 계획 관리 맡기기 · 거두기, 맡은 사람의 화면, 되돌리기와 방의 칩(맡은 사람도 되돌림)
- [x] 4.6 남은 옛 이름: `src/goals.js` 의 「해결책」 → 「솔루션」, e2e 의 「해결책」 · 「결과물」. 열 수 없는 문서의 근거 글(지금은 「메일에서 찾은 근거」)
- [x] 4.7 시험: 말마다의 연산, 권한, 겹쳐 고침, 되돌리기, 옛 일거리

## 갈래 D — 읽고 판단하는 일을 딥에이전트로 (2026-12-29 PO 피드백)

- [x] D.1 목표 일을 딥에이전트에 맡긴다: 도구 아홉(`/mcp/folders`), 일마다의 열쇠와 허용 목록, 이어 시키기, 멈추기 `server/lib/projectGoalAgent.js`
- [x] D.2 읽은 조각과 받은 줄을 남겨 서버가 멈춰도 잇는다. 정리의 답이 오지 않아도 읽은 것으로 초안을 만든다
- [x] D.3 부름의 수와 글을 줄인다(재료를 앞 도구의 답에 붙이기 · 묶어 맡기기 · 이 일의 프로필)
- [x] D.4 실제 모델로 잰다: `license` · `big`(design 결정 14)
- [x] D.5 걸리는 시간의 어림과 「멈췄어요」를 창과 패널에 보인다. 초안의 보드가 막대에 가리지 않게 한다
- [x] D.6 e2e 의 대역을 에이전트로 바꾼다 `e2e/lib/goalsAgent.js`

## 5. 합친 뒤

- [x] 5.1 화면 글을 astra 로 다듬고 영어 짝을 맞춘다
- [x] 5.2 전체 회귀와 F-GB e2e, 휴대폰 사진
- [x] 5.3 `prompts.json`, `CHANGELOG.md`, `record.md`(영향 수준 포함), 스펙과 구현을 맞춰 본다
- [x] 5.4 데모 영상과 구현 설명 영상
