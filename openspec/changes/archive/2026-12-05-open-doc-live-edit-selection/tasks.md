## 1. office-host (feat/markdown-live-selection)

- [x] 1.1 마크다운 편집기의 연산 모듈을 빌드 단계에서 꺼내기(`build-web.mjs` `exposeMarkdownAgent`)
- [x] 1.2 마크다운 실시간 세션: 읽기(블록 목차 · 설명서 · 블록 범위), 연산 적용, 저장 거절(`page-live.mjs` `markdownLiveBridge`, `live.mjs`, `worker-mcp.mjs`)
- [x] 1.3 사람이 쓰는 중: 블록 지문 확인(`blockPrints` · `opBlocks` · `staleBlock`), 되돌리기 단위(`closeHistory$`)
- [x] 1.4 고른 부분 알리기: 마크다운(`markdownSelection`) · 엑셀(`sheetsSelection`, 열 때의 A1 제외), 「@ 가리키기」 마크다운
- [x] 1.5 여는 번호(`opening`)를 세션 목록에
- [x] 1.6 단위 시험 `host/page-live-markdown.test.mjs`, README §2.5, CHANGELOG

## 2. Lite 화면

- [x] 2.1 바로 고치는 형식 목록(`src/editorKinds.js` `LIVE_EDIT` · `liveEditable`)과 머리줄 「대화와 연결됨 · 새 판으로 고쳐요」, 휴대폰 다이얼 안내(`CraftLiveOverlay.vue` `later`)
- [x] 2.2 여는 번호를 편집기 주소와 메시지의 `openDoc` 에(`src/officeEditor.js` · `src/stores/app.js` · `OfficeSheet.vue`)
- [x] 2.3 고른 부분 칩: `heading` · `cells` · `sheet`(`src/docSelection.js`), 마크다운 「@ 가리키기」
- [x] 2.4 새 판 띠 · 「이 판으로 바꾸기」 · 저장 안 한 고침 묻기(`src/openDocVersion.js` · `OfficeSheet.vue`)
- [x] 2.5 영어 문구(`src/i18n/ko-en.json`)

## 3. Lite 서버

- [x] 3.1 턴이 고칠 문서는 메시지의 열린 문서 먼저(`craftLive.openForTurn`)
- [x] 3.2 열린 문서 안내: 마크다운 갈래 · 보낸 화면의 세션 · 작업실 사본 금지 · 바로 못 고치는 형식은 새 판(`craftLive.liveHint`)
- [x] 3.3 작업 폴더 안내 옆 줄(`workFolder.besideOpenDoc`), 같은 이름 작업실 파일의 카드 막기(`agent.js`)
- [x] 3.4 검수의 마크다운 전후 읽기, 보낸 화면의 세션 고르기(`review.js`)
- [x] 3.5 단위 시험 `server/test/openDocLive.test.js`(OA-U-10~16)

## 4. 시험 · 문서

- [x] 4.1 Playwright `e2e/tests/feature/open-doc-live-edit.spec.js`(F-OA-11~19), 카탈로그 §128, 화면 `openspec/specs/office-live-edit/e2e/results/oa1*`
- [x] 4.2 스펙 델타 · ADR(design.md) · 설계 노트 `docs/office-live-edit/design.md` · CHANGELOG
- [ ] 4.3 (다음 변경) 편집기에서 저장한 판을 다음 턴의 작업실에(deepagents 작업실 복원)
