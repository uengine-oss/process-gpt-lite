# 기록 — open-doc-request-is-task

문서를 띄워 둔 채 시킨 말은 원칙이 아니라 그 문서에 대한 작업으로.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/222 (feat/open-doc-request-is-task, 2026-12-05 PO accept → 병합 · archive)
- 요청: 2026-12-05 화면 녹화(42초). 자세한 내용은 `proposal.md`.

## 영상 (유튜브 일부 공개)

| 영상 | 링크 | 길이 |
|---|---|---|
| 데모(실제 화면) | https://youtu.be/gU5D-hC0Xis | 1:47 |
| 구현 설명(아키텍처) | https://youtu.be/5271srDCxxE | 3:32 |

### 데모에서 보이는 것

- **장면 A**
  - 실라버스 문서를 편집기에 연 채(「대화와 연결됨」) 이렇게 말한다: 「앞으로 실라버스는 차시마다 … 표시하는 걸 원칙으로 하자. 지금 이 문서에도 표시해 줘」.
  - 칩 「원칙에 넣었어요」가 뜨고, 에이전트가 바로 그 문서를 읽는다. 8개 차시마다 「장비 필수」나 「시뮬레이터로 가능」을 그 자리에 표시한다.
  - 「작업해」라고 다시 말하지 않는다. 이 칩에는 「지금 반영하기」가 없다.
- **장면 B**
  - 「앞으로는 차시마다 필요한 실습 장비도 함께 적는 걸로 하자」라고 말한다. 원칙에만 들어가고(keep) 문서는 그대로다.
  - 칩에 「지금 반영하기」가 붙는다. 누르면 「반영을 시작했어요」로 바뀌고, 차시마다 「준비 장비」 줄이 들어간다.
  - 누른 뒤 에이전트 호출은 정확히 한 번 늘어난다.
- 「원칙 보기」에 두 말이 모두 남아 있다. 첫 말은 「정한 것」에, 둘째 말은 「지킬 것」에 있다.

### 무엇이 실제였나

- **실제:**
  - 이 브랜치(098b5f7d)의 Lite 서버 · 화면, 개발 DB
  - 이음오피스 편집기와 Lite 의 실시간 편집 도구(`/mcp/ieumoffice-live-editor`)
  - 방 판정과 지금 할 일 판정 — 개발 게이트웨이의 실제 모델, 판정 서버 없이 LLM 판정
- **대역:**
  - 에이전트 서비스. 표시할 값과 장비 목록은 실제 모델에 물어 정했다.
  - 라우터
- 사람과 과정은 지어낸 것이다.
- 녹화 회차의 작업 기록(`pro_run_journal`):

| 장면 | 방 판정(`room`) | 지금 할 일 판정(`room_now`) | 판정 재료 |
|---|---|---|---|
| A | plan 0.82 | **now 0.97** | 열린 문서 있음 · 최근 결과물 2 |
| B | plan 0.92 | **keep 0.85** | 열린 문서 있음 · 최근 결과물 2 |

## 시험 요약

자세한 것은 PR 본문 「시험」.

- 단위 `server/test/open-doc-request.test.js` PP-U-17~21 — 5/5
- 통합 `server/test/projectPlan.integration.test.js` PP-I-27~31 — 5/5. PP-I-01~26 도 통과.
- 관련 회귀 16개 파일 — 244/244
- Playwright `e2e/tests/feature/project-plan.spec.js` F-PP-01~14 — 14/14
  - 화면 증거: `openspec/specs/project-room/e2e/results/f-pp-11~14-*.png`
- 실제 모델(개발 게이트웨이의 빠른 모델, logprob, 3회씩) — `openspec/specs/room-rules/e2e/results/open-doc-request-live-1205.txt`
  - 녹화 문장: now 0.92~0.95
  - 지킬 것만인 세 문장: keep 0.82~0.95, now 0
- `check_mermaid` 3/3, `openspec validate --strict` valid

## 영상 원본 (작업 트리 밖, pgpt-pro/demo)

- 데모:
  - 녹화 스크립트 `demo/product/open-doc-request-demo-ko/record.mjs`
  - 대본 `sections.json` · `cut.json`, 메모 `NOTES.md`
- 설명:
  - 대본 `demo/explain/scripts/open-doc-request-ko.json`
  - 그림 `demo/explain/diagrams/open-doc-request-ko-*.html`(7장)
  - 메모 `demo/product/open-doc-request-explain-ko/NOTES.md`
