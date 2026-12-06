# 기록 — rules-only-when-meant

일을 시키면 일부터 — 원칙은 에이전트가 일하며 뜻이 있을 때만.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/229 (feat/rules-only-when-meant, 병합 대기)
- 요청: 2026-12-06 09:56 휴대폰 화면 사진과 채팅. 자세한 내용은 `proposal.md`. 사진의 사람 · 기관 이름은 어디에도 옮기지 않았다.

## 영상 (유튜브 일부 공개)

| 영상 | 링크 | 길이 |
|---|---|---|
| 데모(실제 화면) | https://youtu.be/ySkjxqsyXsM | 1:37 |
| 구현 설명(아키텍처) | https://youtu.be/U_0RyIDAS8U | 3:04 |

### 데모에서 보이는 것

- **장면 1(녹화의 꼴)**
  - 열린 문서도 결과물도 없는 방에서 이렇게 보낸다: 「내 메일 중에 박서윤 님한테 보낸 메일이 있는데, 거기 있는 안전 점검 앱 영상과 설명서를 기반으로 가르치려면 반영하려고 그래」.
  - 원칙 칩이 뜨지 않는다. 에이전트가 메일을 찾아 읽고 교육 자료 파일을 만든다(`안전점검앱_실습_교육자료.md`).
  - 「진행해」라고 다시 말하지 않는다.
- **장면 2**
  - 「앞으로는 교육 자료에 사진 대신 그림을 써」라고 보낸다.
  - 에이전트가 원칙 도구만 부르고(standing) 짧게 답한다.
  - 결과물이 있으므로 칩에 「지금 반영하기」가 붙는다.
- **장면 3**
  - 「교육 자료 첫 장에는 늘 개정 날짜를 넣는 걸 원칙에 넣어 줘. 그리고 지금 만든 커리큘럼에도 넣어 줘」라고 보낸다.
  - 칩(asked)이 먼저 뜨고, 같은 파일에 개정 날짜가 들어간다.
  - 「지금 반영하기」는 붙지 않는다.
- 「원칙 보기」의 지킬 것에는 뜻을 말한 두 문장만 새로 들어갔다. 장면 1의 일 요청은 원칙이 되지 않았다.

### 무엇이 실제였나

- **실제:**
  - 이 브랜치(c910fb32 — main #216 을 받기 전)의 Lite 서버 · 화면, 개발 DB
  - Lite 의 실제 원칙 도구(`/mcp/team` `project_principle_add` — 설명은 스킬 `prompts/tool.md`, 서명한 제안)와 그 제안을 넣는 delegate
  - 방 판정 · 앞단 계획 · 원칙 도구를 부를지의 판단 — 개발 게이트웨이의 실제 모델
- **대역:**
  - 에이전트 서비스의 걸음 고리(모델에 묻고 도구를 부르기, 최대 8걸음)
  - 메일 · 파일 도구
  - 라우터
- 사람 · 메일 · 과정은 지어낸 것이다(윤가람 · 박서윤 · 식품 공장 · 안전 점검 앱).
- 녹화 회차의 작업 기록(`pro_run_journal`):

| 장면 | 방 판정(`room`) | 원칙 도구 |
|---|---|---|
| 1 | other 0.95 | 부르지 않음 — 메일 찾기 · 읽기 · 파일 쓰기 |
| 2 | plan 0.95 → 에이전트 | standing · 칩 · 「지금 반영하기」(`principle_apply_offered`) |
| 3 | plan 0.92 → 에이전트 | asked · 칩, 파일도 고침 |

- 장면 1을 운영은 plan 으로 골랐지만, 이 회차의 개발 모델은 other 로 읽었다. 「plan 이어도 일한다」는 판정을 plan 으로 고정한 F-RW-01 · RW-I-01 이 증명한다.

## 시험 요약

자세한 것은 PR 본문 「시험」.

- 단위 `server/test/rules-only-when-meant.test.js` RW-U-01~06 6/6, `open-doc-request.test.js` PP-U-17~21 5/5, `projectNote.test.js` 16/16(PP-U-06 보기 글 갱신)
- 통합 `server/test/projectPlan.integration.test.js` PP-I-01~31 · RW-I-01~06 — 37/37(main #216 을 받은 뒤)
- 관련 회귀 26개 파일(main #216 을 받은 뒤, `projectMembers` 둘 · `projectPlan.integration` 포함) — 367/367
  - 그 전 실행들의 실패는 개발 DB 의 「recovery mode」 · 연결 끊김(공유 Docker)이었다. DB 가 살아 있을 때 다시 돌려 모두 통과했다.
  - 이 변경으로 고친 시험은 PP-U-06(보기 글) 하나다.
- Playwright `e2e/tests/feature/rules-only-when-meant.spec.js` F-RW-01~06 · `project-plan.spec.js` F-PP-01~14 — 20/20(main 을 받은 뒤, 8993 · 5393)
  - 화면 증거: `openspec/specs/room-rules/e2e/results/f-rw-*.png` · 시연 장면 `rules-only-when-meant-demo-ko-frame-01~04.webp`
- 실제 모델(개발 게이트웨이, 7문장 × 3회) — 20/21, 1회는 게이트웨이 시간 초과. `openspec/specs/room-rules/e2e/results/rules-only-when-meant-live-1206.txt`
- `openspec validate rules-only-when-meant --strict` valid, Mermaid 2/2

## 영상 원본 (작업 트리 밖, pgpt-pro/demo)

- 데모:
  - 녹화 스크립트 `demo/product/rules-only-when-meant-demo-ko/record.mjs`
  - 대본 `sections.json` · `cut.json`, 메모 `NOTES.md`
- 설명:
  - 대본 `demo/explain/scripts/rules-only-when-meant-ko.json`
  - 그림 `demo/explain/diagrams/rules-only-when-meant-ko-*.html`(7장)
  - 메모 `demo/product/rules-only-when-meant-explain-ko/NOTES.md`

## 검수 요청

- 검수 요청 · 2026-12-06 12:58
