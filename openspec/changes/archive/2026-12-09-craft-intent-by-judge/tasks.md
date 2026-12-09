# 작업 — craft-intent-by-judge

바로 구현하는 change다(계획 검토 단계가 아님). 스펙 델타와 design.md는 구현한 내용에 맞춰 썼다. 끝낸 항목은 체크한다.

## 1. 확인

- [x] 1.1 정해지는 곳 — `server/lib/office.js` `craftAppsFor`(낱말 표 `MAKE` · `CRAFT_ASKS` · `MAKE_EN` · `CRAFT_ASKS_EN` + 이름 표 `CRAFT_NAMES`) → `server/lib/agent.js` 1186행(`craftAppsFor(text).length || liveOpen || doc` + 반복 낱말 정규식 → `delegate`) · 2314행 `activateCraft` · 2577행 `officeHint`
- [x] 1.2 고치기 전 재현 — 단위 `craftAppsFor('NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어 줘')` → `["soundcraft"]`, 대역 스택 F-CIJ-01 — 브라우저 작업 카드 없이 SoundCraft 안내와 함께 에이전트로(`results/cij-before-1209.txt`)

## 2. 판정

- [x] 2.1 `server/lib/craftIntent.js` — `craftNamed`(이름 표만), `craftState` · `craftOptions` · `CRAFT_QUESTION`(말 · 열린 앱/문서 · 첨부 이름 · 최근 대화 4줄, 한 · 영), `craftPick` → `{target, app, recurring, score}`, `readCraft`(이름이면 판정 없이, 실패하면 `by: none`), `toAgent`, `begin`(한 턴에 한 번), `CRAFT_BAR` 0.7 · `CRAFT_JUDGE_MS` 6000
- [x] 2.2 `office.js` — 낱말 표 · `craftAppsFor` 지움, `officeHint(text, url, apps)` 는 받은 앱으로만 안내
- [x] 2.3 `agent.js` — 최근 대화를 만든 직후 `CI.begin`, 이름 · 열린 것이 있으면 그 자리에서 `toAgent`, 그 밖은 라우터와 나란히(`aboutOrRoute` 의 about 에 이어서) — ArtCraft 앱 ≥ 0.7 이면 라우터 호출을 끊고 에이전트로, 반복 낱말 정규식 지움
- [x] 2.4 `delegate` — 그 턴의 판정이면 그 결과, 아니면 한 번 판정(`schedule: false`)해 `activateCraft` · `officeHint` 에 같은 앱
- [x] 2.5 `mcp/craft.js` 주석, `stall-card-after-10min.spec.js` 주석

## 3. 평가

- [x] 3.1 `server/eval/craftIntent/cases.json` 26개(ArtCraft 12 · 웹 8 · 반복 3 · 그 밖 3, 한 · 영, 첨부 · 열린 앱 · 최근 대화) · `measure.mjs`
- [x] 3.2 회사 게이트웨이 빠른 모델(frentis-ai-model)로 3번씩 — 78/78, 중앙값 0.97초, 최대 2.2초(`results/cij-judge-1209.json` · `.txt`). 문턱 0.7 유지

## 4. 시험

- [x] 4.1 단위 `server/test/craftIntent.test.js` CIJ-U-01~08
- [x] 4.2 통합 `server/test/craftIntent.integration.test.js` CIJ-I-01~06(실제 DB 위 `runTurn`)
- [x] 4.3 기존 시험 옮김 — `en-fix.test.js` · `lang.test.js` 의 `craftAppsFor` 기대값 → 이름 · 판정 대역, `officeHint` 앱 인자
- [x] 4.4 Playwright F-CIJ-01~03(자기 스택, 판정 · 모델 · deepagents · 사이트 대역) — PC 1280 · 휴대폰 390 · 밤 390 사진 직접 확인, 고치기 전 코드에서 F-CIJ-01 실패 기록
- [x] 4.5 이웃 회귀 — craft · en-fix · lang · office 단위, agent.js 를 부르는 시험 46개(판정 대역 4곳이 새 질문을 세던 것 고침, 남은 실패는 origin/main 과 같음 — `cij-regress.txt`), `vite build`

## 5. 스펙 · 문서

- [x] 5.1 스펙 델타 `craft-apps` 「ArtCraft 로 보낼지는 모델 판정이 정하고, 앱 이름을 부른 말만 판정 없이 그 앱으로 간다」(추가)
- [x] 5.2 design.md(판정 입력 · 출력 · 문턱 · 실패 시 길 · 평가 표 · 지연, 클래스 · 시퀀스 그림 `check_mermaid` 2/2)
- [x] 5.3 CHANGELOG, e2e/README §154, `openspec/specs/craft-apps/e2e/README.md`
- [x] 5.4 `openspec validate craft-intent-by-judge --strict`

## 6. 영상 · 마무리

- [x] 6.1 데모 영상 https://youtu.be/Y23P5sMp0go (1:03, 일부 공개) — 고치기 전 SoundCraft 로 가는 장면 → 고친 뒤 브라우저 작업 카드, 「배경음 만들어」는 여전히 ArtCraft(판정은 실제 모델)
- [x] 6.2 구현 설명 영상 https://youtu.be/AmMFjdtAtSw (2:37, 일부 공개)
- [x] 6.3 record.md 「## 영상」, 제작 파일 지우기(12곳 · 453 MB), PR ready → review-request.sh
