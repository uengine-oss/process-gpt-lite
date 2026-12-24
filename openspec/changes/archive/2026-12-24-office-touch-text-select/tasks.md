## 재현 · 원인
- [x] 1.1 녹화 읽기 — 받아쓴 말 · 장면(메뉴 항목, 잘라내기 · 복사 꺼짐, 캐럿 손잡이 하나, 키보드)
- [x] 1.2 편집기가 DOM(Tiptap · contenteditable)인지 캔버스인지 — DOM, 낱말마다 span, 캔버스 0
- [x] 1.3 길게 누르기의 이벤트 순서 계측(pointerdown → touchstart → contextmenu(touch) → selectionchange(빈 선택) → 메뉴) · 편집기 `onDocContextMenu` 의 캐럿 이동 확인
- [x] 1.4 실제 Lite 화면(태블릿 가로 · 휴대폰 390 · 밤 · 프로젝트 방 옆 문서)에서 재현 — 안드로이드처럼 먼저 낱말을 고르는 흉내를 넣어 녹화와 같은 상태(메뉴 · 꺼진 복사 · 풀린 선택)

## 고침
- [x] 2.1 `src/officeTouchSelect.js` — 손가락 `contextmenu` 막기, 길게 누르기 → 낱말(먼저 온 쪽), 끌어 넓히기(스크롤 막음 · 끝에서 굴림), 고른 글 위 막대 「복사 · 메뉴」, 고른 글 다시 길게 누르기 → 편집기 메뉴, 메뉴를 고른 글 옆으로, 키보드는 탭에만
- [x] 2.2 `OfficeEditorFrame.vue` dressEditor 가 워드 편집기 창에 붙임(엑셀 #77 과 같은 자리)

## 시험
- [x] 3.1 단위 U-OT-01~13(`server/test/officeTouchSelect.test.js`)
- [x] 3.2 화면 F-OT-01(태블릿 가로 · 밤) · F-OT-02(휴대폰 390 · 밤) · F-OT-03(데스크톱 마우스 회귀) — 고치기 전(origin/main) 실패 · 고친 뒤 통과, 회귀 카탈로그 196
- [x] 3.3 이웃 회귀 — 엑셀 F-OM-06 · 08 · 09 · `officeTouchPan.test.js`, 문서 패널 F-DS-01 · 04 (F-OM-07 은 origin/main 에서도 같은 모양으로 실패하는 기존 흔들림 — record.md)
- [x] 3.4 스펙 델타(office-mobile) · design.md, spec-check
- [x] 3.5 데모 · 구현 설명 영상(실제 Lite 화면 · 로컬 Qwen3-TTS · 일부 공개) — record.md 「영상」
- [ ] 3.6 검수 요청 · PR
- [ ] 3.7 운영 반영 뒤 사용자 안드로이드 태블릿에서 확인(PO) — 손잡이 · 끌기 · 키보드
- [ ] 3.8 이음오피스 저장소 할 일(기록만): 손가락 `contextmenu` 처리 · 긴 메뉴 스크롤 · 하위 메뉴 펼침 방향 · 손가락 칸 선택 — design.md 「이음오피스에 남길 일」. 편집기 판이 바뀌면 F-OT-01~03 이 `.ctx-menu` · `.doc-page` · 메뉴 키 규칙을 잡는다
- [ ] 3.9 archive 때 office-mobile Purpose 를 「터치 화면(휴대폰 · 태블릿)」으로 넓히기(spec-check A4-4)
