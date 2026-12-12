# 할 일 — tablet-longpress-menus

곧바로 구현한 change(갈래 A)라 구현 뒤에 정리했다. 시험 ID 는 스펙 델타의 시나리오와 같다.

## 0. 재현
- [x] 0.1 녹화 장면 · 펜 표시 · 받아쓰기 정리(record.md)
- [x] 0.2 origin/main(c1e1601f)에서 네 문제 재현 — 안드로이드의 길게 누르기(contextmenu) 흉내 포함, `TLM_REPRO=1`(before.txt · before-*.png)

## 1. 긴 메뉴 스크롤
- [x] 1.1 공용 `.menu-scroll`(base.css) — 파일 · 답(내 글) · 폴더 · 산출물 · 고른 것 메뉴, 제목 아래 목록만 스크롤 — F-TLM-01

## 2. 길게 눌러 연 메뉴가 사라지지 않음
- [x] 2.1 `holdMenu.js`: 기기의 길게 누르기가 먼저면 바로 열기, 연 뒤의 같은 누르기 contextmenu 는 손가락을 뗄 때까지 막기 — F-TLM-02
- [x] 2.2 `RoomTrash.vue`: 가림막은 터치의 contextmenu 로 닫지 않음(PC 오른쪽 클릭만) — F-TLM-02 · F-PD-*

## 3. 글 메뉴
- [x] 3.1 #281 로 해결된 것 확인(AI 답 · 문서 답 · 짧은 답 · 내 글) — F-TLM-03
- [x] 3.2 Lite 의 줄(`content.handback`)은 글이 아님 — 화면 `isWords` · 서버 `isWordsRow` · 사례 JSON — F-TLM-03 · TLM-U-01 · MSM-U-01

## 4. 글 언급하기
- [x] 4.1 화면: `wordsItem` · `validItem` · `same` · `wordsWho`, 답 · 내 글 메뉴 맨 위 「언급하기」(app.mentionFile), 칩 줄의 글 칩, 보낸 글의 칩 — F-TLM-04 · TLM-U-01
- [x] 4.2 서버: `fileRefs` words(normItem · wordsRef · turnRefs · 지식 거절), 앞단 계획 모델의 「가리킨 글」, 글 칩만일 때의 요청 — TLM-U-02 · TLM-I-01 · F-TLM-04
- [x] 4.3 한 · 영 사전 3줄

## 5. 문서 · 회귀
- [x] 5.1 회귀 기대값: F-MSM-01(내 글 메뉴) · F-CM-03 · 04(첫 항목 「언급하기」)
- [x] 5.2 스펙 델타(answer-share 수정 1 · 추가 2, file-multi-select 수정 1) · design.md · spec-check
- [x] 5.3 e2e/README 절 · 영상 두 편
