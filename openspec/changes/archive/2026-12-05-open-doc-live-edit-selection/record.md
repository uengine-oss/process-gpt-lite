# 기록 — open-doc-live-edit-selection

열어 둔 문서에서 바로 고치기 · 고른 부분을 칩으로 AI 에 전달.

- PR:
  - https://github.com/uengine-oss/process-gpt-lite/pull/223 (feat/open-doc-live-edit-selection, 2026-12-05 PO accept → 병합 · archive)
  - office-host https://github.com/uengine-oss/process-gpt-office-host/pull/6 (함께 감)
- 요청: 2026-12-05 화면 녹화(93초). 자세한 내용은 `proposal.md`.

## 영상 (유튜브 일부 공개)

| 영상 | 링크 | 길이 |
|---|---|---|
| 데모(실제 화면) | https://youtu.be/gkewjwwZ6iY | 2:23 |
| 구현 설명(아키텍처) | https://youtu.be/6iBawwZSfAw | 3:21 |

### 데모에서 보이는 것

- **그 자리에서 고치기**
  - 마크다운 강의 계획서를 편집기에 연다. 머리줄에 「대화와 연결됨」이 보인다.
  - 「주차별 계획에 6주차 회고를 더해 줘」라고 하면, 열린 편집기 안에서 목록이 바로 바뀌고 고친 곳이 잠깐 노랗게 보인다.
  - 같은 이름의 새 파일 카드는 생기지 않는다.
- **고른 부분을 칩으로**
  - 참고 자료의 두 항목을 끌어 고르면 입력창 위에 칩 「@3. 참고 자료 · 목록 2항목 "온라인 강의 A 온라인 강의 B"」가 뜬다.
  - 「이 부분도 링크를 걸어줘」라고 하면 고른 두 항목에만 링크가 걸린다. 앞서 만든 다른 결과물로 알아듣지 않는다.
- **사람이 쓰는 중**
  - 에이전트가 문서를 읽은 뒤, 사람이 같은 줄에 「(개정판)」을 쓴다.
  - 에이전트의 첫 고침은 들어가지 않는다. 편집기가 그 블록이 읽었을 때와 다르다고 거절한다.
  - 에이전트가 다시 읽고 링크를 건다. 사람이 쓴 글은 그대로 남는다.
- **되돌리기 · 저장**
  - ⌘Z 를 누르면 AI 가 건 링크만 빠지고 사람의 글은 남는다. ⇧⌘Z 로 다시 한다.
  - 저장하면 채팅의 파일 카드가 그 판을 가리킨다.
- **엑셀**
  - B2:C3 를 끌어 고르면 칩 「@Sheet1!B2:C3 "120 130 / 80 90"」이 뜬다. 문서를 열 때 놓인 칸(A1)은 칩이 되지 않는다.
  - 합계를 물으면 고른 네 칸의 값으로 420 이라고 답한다.
- **바로 고칠 수 없는 형식(.txt)**
  - 머리줄이 「대화와 연결됨 · 새 판으로 고쳐요」다.
  - 일을 시키면 같은 이름의 새 판이 오고, 편집기 아래 띠 「AI가 이 문서의 새 판을 만들었어요 · 이 판으로 바꾸기」가 뜬다.
  - 띠를 누르면 보고 있던 편집기에 새 판이 열린다.

### 무엇이 실제였나

- **실제:**
  - 이 브랜치(e4609f1d)의 Lite 서버 · 화면, 개발 DB
  - 이음오피스 편집기. office-host 는 PR #6 빌드다.
  - Lite 의 실시간 편집 도구 `/mcp/ieumoffice-live-editor`. 사람의 권한으로 열린 문서 목록을 보고, 읽고, 연산을 보낸다.
  - 블록 지문 확인(사람이 고친 블록은 거절), 되돌리기 한 단계, 저장, 칩, 새 판 띠, 같은 이름 카드 막기
- **대역:**
  - 에이전트 서비스. 무엇을 고칠지(연산)는 시험과 같게 정해 두었고, 고치는 일은 위의 실제 도구로 했다. 모델은 쓰지 않았다.
  - 합계 답과 .txt 새 판 파일도 대역이 만들었다.
  - 맥락 라우터
- 사람과 문서는 지어낸 것이다.
- 편집기 메뉴가 중국어로 보이는 것은 편집기 빌드의 기본 언어 때문이다. 이 변경과는 무관하다.
- 녹화 회차의 대역 기록:

| 장면 | 에이전트가 부른 도구 | 결과 |
|---|---|---|
| 6주차 더하기 | documents · read · apply_ops | 블록 1개 바꿈 |
| 고른 두 항목 링크 | documents · read · apply_ops | 메시지에 고른 부분(제목 「3. 참고 자료」), 링크 2 |
| 사람이 쓰는 중 | documents · read · **apply_ops 거절** · read · apply_ops | 다시 읽은 뒤 링크 1, 사람 글 유지 |
| 엑셀 합계 | (도구 없음) | 메시지의 칸 값으로 420 |
| .txt 새 판 | 작업실 파일 | 새 판 카드 + 띠 |

## 시험 요약

자세한 것은 PR 본문 「시험」.

- office-host 단위 `host/page-live.test.mjs` · `host/page-live-markdown.test.mjs` — 22/22
- 서버 단위 `server/test/openDocLive.test.js` OA-U-10~16 — 7/7, i18n 사전 3/3
- 이 변경이 닿는 서버 단위 묶음 — 76 중 75. 실패 1(`review.test.js`)은 바탕 커밋에서도 같다.
- 서버 단위 전체 — 2942 중 통과 2841 · 실패 21 · 취소 5 · 건너뜀 75. 실패 목록은 바탕과 같다.
- Playwright `e2e/tests/feature/open-doc-live-edit.spec.js` F-OA-11~19 — 8/8
  - 실제 이음오피스 편집기와 가짜 deepagents 로 돌렸다. 모델은 쓰지 않았다.
  - 화면 증거: `openspec/specs/office-live-edit/e2e/results/oa11-*` ~ `oa18-*`
- `openspec validate --strict` 통과, ADR 그림 `check_mermaid` 3/3

## 영상 원본 (작업 트리 밖, pgpt-pro/demo)

- 데모:
  - 녹화 스크립트 `demo/product/open-doc-live-edit-demo-ko/record.mjs`
  - 대본 `sections.json` · `cut.json`, 메모 `NOTES.md`
- 설명:
  - 대본 `demo/explain/scripts/open-doc-live-edit-ko.json`
  - 그림 `demo/explain/diagrams/open-doc-live-edit-ko-*.html`(7장)
  - 메모 `demo/product/open-doc-live-edit-explain-ko/NOTES.md`
