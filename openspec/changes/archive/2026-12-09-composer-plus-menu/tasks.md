# 작업 — composer-plus-menu

바로 구현하는 change다(계획 검토용이 아님). 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목에 표시했다.

## 1. 현재 모습 확인

- [x] 1.1 수정 전 코드(origin/main a8b9f232)로 사용자 화면(휴대폰 390 프로젝트 방, 산출물 더미)을 재현했다. 입력창 위에 「● 기본 ^」 칩 줄(36px)이 있고, 입력창 안에는 클립 · 🎤가 있다(`cpl-00-before-01-phone-room-light.png`).
- [x] 1.2 세 단추의 표시 조건을 옮겨 적었다. 칩(`agentKey` · `tight` · `chipRow`), 클립(`!panelMode`, 폴더 메뉴 `offer`), 새 패널 ＋(`v-else-if` 보내기 · `plusShown` · `PLUS_HOLD_MS`). ■ · 🎤 · 보내기의 위치 규칙에 관한 사용자 결정도 확인했다.
- [x] 1.3 열려 있는 PR #245 · #246 · #247은 `Composer*`를 수정하지 않는다. 겹치는 곳은 `CHANGELOG.md` · `e2e/README.md`(같은 자리에 추가한 글)뿐이다.

## 2. 구현(스펙 `chat-composer` · `turn-plan` · `local-agents`)

- [x] 2.1 `src/composerPlus.js`(순수 함수): `agentKeyOf` · `folderOffer` · `plusItems` · `plusMark` · `agentTitle` · `plusName`. `keyOf` · `isLocal`을 `src/chatAgentKey.js`로 분리했다(`chatAgent.js`는 다시 내보냄).
- [x] 2.2 `src/components/ComposerPlus.vue`: 입력창의 첫 단추 「+」(`aria-haspopup="menu"`, 열리면 ×), 메뉴(`role="menu"`, 휴대폰은 입력창 폭의 시트 · 넓은 화면은 260px), 키보드(↓ ↑ Home End Enter Esc Tab), 기본이 아닌 에이전트의 점 · 이름.
- [x] 2.3 `src/components/ComposerAgent.vue`: 칩 · `row` · `measure()`를 삭제하고 목록만 남겼다. `show()`로 열고, 닫으면 포커스는 「+」로 이동한다.
- [x] 2.4 `src/components/Composer.vue`: 칩 줄(`chipRow`) · 상자 폭 측정(`TIGHT_PX` · `ResizeObserver`) · 새 패널 ＋와 1초 지연 장치를 삭제했다. 「+」를 글 칸 왼쪽에 넣었다. ■ · 🎤 · 보내기의 규칙과 관련 주석은 그대로 두었다.
- [x] 2.5 `ComposerClip.vue`를 삭제했다. 주석에 남아 있던 📎 이름(`FolderAttach.vue` · `stores/app.js`)을 수정했다.
- [x] 2.6 `ChatColumn.vue`: 입력창 메뉴가 열려 있는 동안 `.foot`를 산출물 더미 위로 올렸다(첫 실행에서 시트 · 폴더 목록이 더미 아래에 가려짐).
- [x] 2.7 `src/i18n/ko-en.json`: 「추가 메뉴」 · 「에이전트 변경」 · 「패널 등록」 · 「추가 메뉴 · 에이전트 {0}」.

## 3. 시험

- [x] 3.1 단위 `server/test/composerPlus.test.js` CPL-U-01~06: 선택할 수 있는 곳 · 폴더 · 열한 곳의 메뉴 = 수정 전 단추 · 순서와 이름 · 점 · 이름.
- [x] 3.2 Playwright `e2e/tests/feature/composer-plus-menu.spec.js` F-CPL-01~07(자체 스택). 수정 전 코드에서 F-CPL-01이 「칩 줄 없음」에서 실패하는 것을 확인했고, 같은 시험으로 높이를 측정했다.
- [x] 3.3 기존 시험 수정 및 재실행: compact-composer · chat-agent-picker · chat-agent-desktop · pc-proposals · voice-dictation · messenger-file-mention.
- [x] 3.4 `npx vite build`
- [x] 3.5 화면 사진을 직접 열어 확인했다(휴대폰 390 메뉴 열림 · 닫힘 · 목록 · 점, PC 1280, 밤 테마).

## 4. 문서

- [x] 4.1 스펙 델타 `chat-composer`(새 capability) · `turn-plan` · `local-agents`(수정) — `openspec validate composer-plus-menu --strict`
- [x] 4.2 design.md(ADR · 표시 조건 표 · 측정한 높이 · Mermaid 클래스 · 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 4.3 카탈로그 §153, CHANGELOG
- [x] 4.4 한국어 문서 윤문(codex astra)

## 5. 영상

- [x] 5.1 데모(가나정밀 · 윤가람): 휴대폰에서 수정 전(칩 줄) → 수정 후(「+」로 에이전트 변경 · 파일 첨부), 채팅에서 패널 등록, PC
- [x] 5.2 구현 설명: 문제(사진을 그림으로) → 위치 판단 → 구조 → 표시 조건 → 측정한 높이 → 시험

## 6. 사람이 확인할 사항

- [ ] 6.1 「+」를 클립 자리(오른쪽)가 아니라 글 칸 왼쪽에 둔 것(design.md 결정 1)
- [ ] 6.2 대화가 실제로 내려오게 할지 — 산출물 더미의 알림 자리 확보와 목록 아래 여백 최소 130px(design.md 「잰 높이」)
- [ ] 6.3 실제 휴대폰(안드로이드 Chrome · iOS Safari)에서 「+」 → 파일 첨부로 파일 고르기 창이 열리는지, 메뉴를 열 때 자판이 올라오지 않는지
