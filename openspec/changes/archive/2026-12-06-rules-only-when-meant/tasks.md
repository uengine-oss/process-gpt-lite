## 1. 서버

- [x] 1.1 「계획에 넣기」 갈래: 턴을 끝내지 않고, 브라우저 작업 · 규칙 실행으로 가는 말만 앞단이 원칙에 넣음, 그 밖은 `pick = 'other'`(`server/lib/agent.js`)
- [x] 1.2 두 번째 판정 `readNow` · `nowPick` · `nowState` 없앰(`server/lib/roomRules.js`), `roomTexts` 에서 `now` 뺌(`server/lib/projectNote.js`)
- [x] 1.3 원칙 도구 `project_principle_add`: 정의 · 인자 다듬기 · 서명한 제안 · 검증 · `onlyPrinciple` · `applyNote`(`server/lib/projectPrinciple.js`), pgpt-team 에 등록(`server/mcp/team.js`)
- [x] 1.4 에이전트의 흐름에서 제안을 읽어 그 턴의 방에 넣기(`delegate` — `principleHere` · 칩이 답보다 먼저 · 가득 참 안내), 원칙만 넣은 턴의 「지금 반영하기」, 진행 줄 「원칙에 넣는 중」, 작업 기록 `principle` · `principle_apply_offered`
- [x] 1.5 `addPrinciple`(`replaces`) · `putItem` · 턴 뒤 고치기는 지킬 것 · 정한 것을 그대로(`AFTER_TURN_KEEPS`), 앞단 계획 `memory` 설명 좁힘(`server/lib/turnPlan.js`)
- [x] 1.6 `/note/apply` 가 `applying` · `context`(`applyNote`)를 넘김(`server/index.js`), `roomPlan` 턴은 습관 판정 없음
- [x] 1.7 main(#216 프로젝트 참여자)을 받음 — 함께하는 사람의 턴에서 부른 원칙 도구는 넣지 않고 「주인만 바꿀 수 있어요」 한 줄(`putPrinciple`), 대기 질문 판정에 `by`

## 2. 스킬 · 화면

- [x] 2.1 `skills/project-plan/prompts/tool.md` · `tool-en.md`(언제 부르는지), `rules.json` `room.options` 글 손질 · `room.now` 없앰, `SKILL.md` 절차
- [x] 2.2 작업 기록 화면 두 줄(`src/components/RunJournal.vue`)

## 3. 시험

- [x] 3.1 단위 `server/test/rules-only-when-meant.test.js`(RW-U-01~06), `open-doc-request.test.js`(PP-U-19~21 갱신), `projectNote.test.js`(PP-U-06 보기 글)
- [x] 3.2 통합 `server/test/projectPlan.integration.test.js`(PP-I-01~31 갱신 · RW-I-01~06)
- [x] 3.3 Playwright `e2e/tests/feature/rules-only-when-meant.spec.js`(F-RW-01~06), `project-plan.spec.js`(F-PP 갱신)
- [x] 3.4 실제 모델 `server/test/rules-only-when-meant.live.mjs` → `openspec/specs/room-rules/e2e/results/rules-only-when-meant-live-1206.txt`

## 4. 문서

- [x] 4.1 스펙 델타(`room-rules` · `turn-plan` · `project-room`) · ADR(`design.md`) · 설계 노트 `docs/room-rules/design.md` 2026-12-06 · CHANGELOG · 카탈로그 §134
- [ ] 4.2 (배포 뒤) 작업 기록 `principle` 행의 `why` 분포 · 「되돌리기」 비율 확인
