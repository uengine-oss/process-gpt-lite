# 할 일 — 채팅 답 링크 글씨가 밤 테마 · 사진 배경에서 안 보임

## 1. 조사
- [x] 1.1 휴대폰 화면(22:58, 밤 테마 · 밤하늘 사진 · 프로젝트 채팅)을 직접 봄 — 표 안 링크가 브라우저 기본 #0000ee
- [x] 1.2 링크 색이 어디서 오는지 — `src/safeMarkdown.js` 는 속성을 지우고(옳음), 답 말풍선(`Message.vue` `.md`)을 비롯한 Markdown 화면 14곳 가운데 링크 색을 정한 곳은 `LocalConversation.vue`(--color-info) 하나뿐 → 나머지는 브라우저 기본값
- [x] 1.3 같은 원인의 다른 곳 — Markdown 화면 14곳의 면(테마 유리 · 흰 종이 · 어두운 상자)을 표로, 템플릿의 `<a>` 51개는 모두 제 색이 있거나 inherit(새 규칙에 영향 없음)

## 2. 구현
- [x] 2.1 `src/styles/base.css` — 링크 토큰 두 가족(--link-on-dark · --link-on-light × 기본 · 방문 · 마우스 올림), 테마가 --link 으로, 0 특이성 전역 규칙(색 · 방문 · 마우스 올림 밑줄 2px · 키보드 포커스 테두리)
- [x] 2.2 고정 색 면 — `files/FileView.vue` 흰 종이는 밝은 가족, `.fv.dark` · `CraftLiveOverlay.vue` 답 상자는 어두운 가족
- [x] 2.3 `LocalConversation.vue` 의 따로 칠한 링크 색(--color-info) 지움 — 전역 규칙(방문 · 마우스 올림 · 포커스 포함)으로

## 3. 시험
- [x] 3.1 단위 `server/test/linkColors.test.js` LCD-U01~06 — 고치기 전 6/6 실패, 고친 뒤 6/6
- [x] 3.2 화면 `e2e/tests/feature/chat-link-contrast.spec.js` F-CLC-01~05 — 실제 화소 대비, 고치기 전 작업 트리에서 실패(clc-00-before-*), 고친 뒤 통과
- [x] 3.3 회귀 — 이웃 단위(배경 · 단색 · 일러스트 · 터미널 색) · markdown 화면 시험

## 4. 문서 · 영상
- [x] 4.1 스펙 델타 `specs/markdown-rendering/spec.md`, `design.md`, 스펙 증거 README, `e2e/README.md` 절
- [x] 4.2 spec-check
- [x] 4.3 데모 · 구현 설명 영상, record.md 「## 영상」
- [x] 4.4 PR · 검수 요청
