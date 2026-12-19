# 할 일 — 테마에서 일러스트 배경 고르기

## 1. 조사
- [x] 1.1 영상(9bAs1V7xc2I · GaQJ5OPsPHE)의 장면을 뽑아 배경 그림을 확인 — 시험이 SVG 로 그린 밤 능선(`e2e/lib/docScroll.js`, 커밋 `1cdd994c`), 출처 「Jiho Kang · CC0 · Wikimedia Commons」는 지어낸 것
- [x] 1.2 기존 배경 기능(사진 · 단색 · 테마) 조사 — `stores/background.js` · `PhotoBackdrop.vue` · `prefs.js` · `routes/background.js` 위에 얹기로

## 2. 구현
- [x] 2.1 `src/sky/illustrations.js` — 낮 · 밤 한 쌍 네 가지(능선 · 바다 · 숲 · 도시), 크기별 그리기, 창의 색
- [x] 2.2 서버 — `lib/background/illustrations.js` 이름 목록, `prefs.js` cleanArt · artPrefOf · activeArt, `PUT/GET /api/background` 의 `illustration`
- [x] 2.3 화면 상태 — `stores/background.js` art · pickArt
- [x] 2.4 그리기 — `PhotoBackdrop.vue` 그림 층(가림막 · 하늘 숨김 · 창 모양 · 테마), `appWindow.js` 창의 색
- [x] 2.5 고르는 곳 — `IllustrationTiles.vue`, Home 「오늘의 배경」 「일러스트」 줄, 설정 › 시스템 설정 › 테마 아래 「배경 일러스트」 · 「하늘로」, 테마 · 관리 화면 설명
- [x] 2.6 영어 사전 — `src/i18n/ko-en.json`

## 3. 시험
- [x] 3.1 단위 U-ART-01~07 · 화면 상태 U-ART-11~14 · 통합 I-ART-01
- [x] 3.2 화면 F-ART-01~08(PC 1280 · 휴대폰 390 · 돌리기 · 밤 · 낮 · 자동 · 설정 · 회사 스위치 · 영어 · 모르는 이름 · 움직임 줄이기), 배경 화소 대비
- [x] 3.3 회귀 F-BG-01~15(자기 스택) · 이웃 단위 시험

## 4. 문서 · 영상
- [x] 4.1 스펙 델타 · design.md(Mermaid) · spec-check
- [x] 4.2 데모 · 구현 설명 영상(2qUNQwMqm3E · tDL8lnSaTP8)
- [x] 4.3 office-touch-text-select record.md 에 옮긴 것 기록 · 검수 요청 다시
