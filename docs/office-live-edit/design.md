# 열린 문서를 채팅으로 고치기 — 설계 노트

스펙: `openspec/specs/office-live-edit/spec.md`. 결정과 그림은 변경마다 ADR(`openspec/changes/<변경>/design.md`, 보관 뒤 `openspec/changes/archive/…`)에 있다. 이 노트는 날짜마다 구현에서 알아 둘 것만 적는다.

## 2026-12-05 — 열린 마크다운 바로 고치기 · 고른 부분 칩(마크다운 · 엑셀) · 보낸 화면의 편집기

ADR: `openspec/changes/open-doc-live-edit-selection/design.md`.

### 턴 맥락에 무엇이 어디로 들어가나

| 무엇 | 어디서 만드나 | 어디로 가나 |
|---|---|---|
| 열린 문서 `openDoc { app, file, editor, msgId, url, opening }` | `src/stores/app.js` `openDoc()` — 편집기를 열 때 만든 여는 번호(`app.officeDoc.opening`, UUID) | 채팅 보내기 요청 → `server/lib/craftLive.js` `openDocOf()`(번호는 `[\w-]{1,80}` 만) |
| 턴이 고칠 문서 | `craftLive.openForTurn(메시지의 openDoc, liveOpen(user))` — 메시지 것이 먼저, 같은 파일이면 둘을 합침 | `server/lib/agent.js` delegate 의 `live` |
| 열린 문서 안내 | `craftLive.liveHint(live)` — 형식별 갈래(워드 · 엑셀 · 한글 · 마크다운 / 바로 고칠 수 없는 형식), `opening` 줄, 「작업실 사본 금지」 줄 | 메시지 본문 앞(에이전트 프롬프트) |
| 작업 폴더 안내 옆 줄 | `server/lib/workFolder.js` `besideOpenDoc(note, file)` — 바로 고치는 형식일 때만 | 작업 폴더 안내 끝 |
| 고른 부분 | 편집기 페이지 `selection` → `src/docSelection.js` `docSelectionOf()` → 칩 → `mentionContext()` | 메시지의 맥락(JSON): `editor` · `where` · `file` · `text` · `blockIndex` · `blockEnd` · `heading`(마크다운) · `cells` · `sheet`(엑셀) · 표 칸 범위(워드) |

서버는 「지금 고른 것」과 「지금 연 화면」을 들고 있지 않다. 모두 메시지에 실려 온다.

### 같은 이름의 작업실 파일

`agent.js` 는 편집기가 확인한 고침이 있는 턴(`editedDoc`)에서, 열린 문서와 같은 이름(`craftLive.sameDocName`)의 작업실 파일을 결과물 카드로 올리지 않는다. 서버 기록: `[delegate] not attached (the open document — edited in its editor): …`.

### 새 판 띠

`src/openDocVersion.js` — 문서를 열 때의 같은 이름 카드 id(`versionIds`)를 기억해 두고, 그 뒤 온 같은 이름의 에이전트 파일 카드(`newVersionOf`)를 새 판으로 본다. 보기 전용 · 공유 폴더 문서는 없음. 띠는 편집기 아래쪽(편집기 머리 막대의 단추를 가리지 않음). 같은 형식의 휴대폰 다이얼 안내는 `CraftLiveOverlay.vue` 의 `later`(= 바로 고치지 못하는 형식)로 「보내면 AI가 문서의 새 판을 만들어요」.

### office-host 쪽

- 마크다운 세션: `host/page-live.mjs` `markdownLiveBridge` — `read_document {fromBlock, toBlock, guide}` · `apply_ops {ops}`. 연산 모듈은 `host/build-web.mjs` `exposeMarkdownAgent` 가 `globalThis.__ieumMarkdownAgent` 로 꺼낸다.
- 블록 지문: `blockPrints` · `opBlocks` · `staleBlock`. 지문은 에이전트가 읽을 때와 고친 뒤에 새로 남는다(검수의 전후 읽기도 남긴다). 거절했을 때는 그대로 둔다 — 읽지 않고 같은 묶음을 다시 보내면 또 거절.
- 되돌리기: 묶음 앞뒤에 `closeHistory$` 메타.
- 여는 번호: 편집기 주소 `opening` → `contents.opening` → `office_live_documents` 의 세션.
- 엑셀 선택: Univer Facade(`build-web.mjs` `exposeSheetsUniver` → `window.__ieumSheetsUniver()`, `getActiveWorkbook().getActiveSheet().getActiveRange()`), 셀 하나는 사람이 표를 만진 뒤에만.
