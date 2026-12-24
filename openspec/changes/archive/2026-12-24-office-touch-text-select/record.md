# 기록 — office-touch-text-select

## 녹화 읽기 (2026-12-19 07:32, 37초, 안드로이드 태블릿 · 폴더블 Chrome, 1432×1080, Lite 웹 · 밤 테마)

- 받아쓴 말: 「이 부분을 내가 선택하고 싶어」 · 「이걸 길게 눌러서 내가 선택을 하려고 하면 컨텍스트 메뉴하고 이게 뜨면서 이게 내가 선택을 할 수가 없어요」 · 「이게 컨텍스트 메뉴가 이렇게 덮여버리니까 이거 어떻게 하면 좋을까」 · 「길게 눌렀을 때 컨텍스트 메뉴가 나오게 하든지 더블 클릭했을 때 저게 나오니까 이건 뭐 사용을 할 수가 없어」.
- 장면(2초 간격 · 12초 장면): 프로젝트 방 옆 문서 패널의 워드(어두운 쪽)에서 표 칸 글을 길게 누르자 편집기 메뉴(잘라내기 · 복사 · 붙여넣기 · 텍스트만 붙여넣기 · 글꼴… · 단락…)와 한국어 화면 키보드가 화면 아래 절반을 덮었다. 메뉴의 **잘라내기 · 복사는 꺼져 있었다**(고른 것 없음). 글자 아래에는 **캐럿 손잡이(물방울) 하나**만 보였다(범위 손잡이 둘이 아님). 사용자가 펜으로 그린 보라색 동그라미는 고르려던 범위다.
- 사용자의 실제 문서는 쓰지 않았다. 재현 · 시험 · 영상은 지어낸 17쪽 표 많은 문서 `e2e/fixtures/long-tables-doc.docx`(가나정밀 · 윤가람 · 정하윤 — `lib/docScroll.js` 의 프로젝트 방)와 지어낸 한빛물류 문서(탐색용, 커밋 안 함)로 했다.

## 원인 계측

| 물음 | 잰 것 | 결과 |
|---|---|---|
| DOM 인가 캔버스인가 | 편집기 페이지(office-host 빌드)의 `[contenteditable]` · `canvas` | DOM — `div.tiptap.ProseMirror.doc-page[contenteditable=true]`, 캔버스 0, 낱말 · 띄어쓰기마다 `span`. `user-select: auto` · `touch-action: auto` |
| 길게 누르기의 순서 | 데스크톱 Chromium 터치(isMobile · hasTouch · 태블릿 955×720 ×1.5), CDP `Input.synthesizeTapGesture`(900 ms, touch) | `pointerdown`(touch) 10 ms → `touchstart` → **`contextmenu`(touch, isTrusted) 약 650 ms** → `selectionchange`(빈 선택) 15 ms 뒤 → 편집기 메뉴. click · 마우스 이벤트 없음. `Input.dispatchTouchEvent` 로 1초 누른 것은 길게 누르기가 되지 않고 탭(click)이 됨 |
| 메뉴 · 캐럿 이동 | 이음오피스 `apps/docs/src/renderer/App.tsx` `onDocContextMenu`(5838행) | `.doc-page` 안의 모든 `contextmenu` → 메뉴. `posAtCoords` 자리가 `editor.state.selection` 밖이면 `setTextSelection(hit.pos)`(캐럿). 안드로이드는 낱말을 먼저 고르지만 편집기 상태는 아직 그 선택이 아님 → 풀림 = 녹화의 꺼진 복사 · 캐럿 손잡이 |
| 키보드 | 편집 영역 속성 | `virtualkeyboardpolicy` · `inputmode` 없음 — 초점이 들어오면 안드로이드가 키보드를 올림. Chromium 에 `navigator.virtualKeyboard` 있음 |
| 손가락 탭이 고른 글 위일 때 | 같은 환경, 고른 글을 탭 | Chrome 이 탭의 `mousedown` 바로 뒤 **`contextmenu`(pointerType mouse)** 를 편집 영역에 보냄(터치 편집의 「고른 글을 탭하면 메뉴」) → 편집기 메뉴가 다시 열림. 진짜 마우스 누름(`pointerdown` mouse)은 없음 — 첫 구현의 F-OT-01 7단계 실패로 찾음(아래 「시험」) |

## 고친 것

- `src/officeTouchSelect.js`(새로): 편집기 창 캡처 리스너. 손가락의 `contextmenu`(종류가 touch, 또는 마우스 · 글쇠를 누르지 않았는데 손가락이 닿아 있거나 막 뗀 때)는 편집기 · 브라우저 어디에도 보내지 않음. 길게 누르기(450 ms 타이머 · 기기 길게 누르기 중 먼저 온 쪽) → 낱말(기기가 고른 것은 그대로), 끌기 → 넓힘(스크롤 막음 · 끝 44px 에서 굴림), 고른 글 위 막대 「복사 · 메뉴」, 「메뉴」 · 고른 글 다시 길게 누르기 → 편집기 메뉴(자리 없는 `contextmenu` — 선택 그대로)를 고른 글 옆으로, 키보드는 탭에만(`virtualkeyboardpolicy=manual` + `navigator.virtualKeyboard.show/hide`), 손가락으로 든 글 끌어 옮기기 막음.
- `src/components/OfficeEditorFrame.vue` dressEditor: 워드 편집기 창에 붙임(엑셀 `installSheetTouchPan` 옆).
- 이음오피스 저장소: 바꾸지 않음. 남길 일은 design.md 「이음오피스에 남길 일」.

## 시험

- 단위 `server/test/officeTouchSelect.test.js` U-OT-01~13 **13/13**, 이웃 `officeTouchPan.test.js`(엑셀 #77) 9/9.
- 화면(회귀 카탈로그 196) — 자기 스택(`lib/docScroll.js`: BFF · 실제 이음오피스 편집기 호스트 · 가짜 밤 사진 사이트 · 지어낸 17쪽 문서), 프로젝트 방 옆 문서 · 대화와 연결됨:
  `e2e/tests/feature/office-touch-select.spec.js` F-OT-01(태블릿 가로 1432×1080 = CSS 955×720 ×1.5 · 밤 · 사진 배경) · F-OT-02(휴대폰 390×844 · 밤) · F-OT-03(데스크톱 1280 · 마우스).
  고치기 전 = origin/main 6c0b84a4 를 따로 꺼낸 작업 트리(`/tmp`)에 같은 시험 파일. 사진은 `openspec/specs/office-mobile/e2e/results/`(고치기 전은 `before-` 앞붙이).

| 시험 | 고치기 전 (origin/main 6c0b84a4) | 고친 뒤 (a291fba0 + 시험 고침) |
|---|---|---|
| F-OT-01 태블릿 가로 · 밤 · 프로젝트 방 | **실패** — 길게 누르자 편집기 메뉴(잘라내기 · 복사 · 붙여넣기 · 텍스트만 붙여넣기 · 글꼴… · 단락…, **잘라내기 · 복사 꺼짐**)가 떴고, 안드로이드처럼 고른 「현장」이 캐럿으로 풀림 — 녹화와 같은 화면(`before-ot-01-1-hold.webp`) | **통과** — 「현장」 · 메뉴 없음 · 정책 manual · show 0 · 막대가 덮지 않음 · 칩 「@문단 "현장"」, 끌기 「나온 … 싣고,」, 「메뉴」 → 고른 글 위(덮지 않음 · 복사 켜짐), 메뉴 · 막대 「복사」 = 고른 글, 고른 글 길게 누르기 · 탭 → 메뉴(다시 탭 → 닫힘), 밖 탭 → 캐럿 · 정책 뗌, 표 칸 「품질 검사 라인」 복사 · 칩 「@표 1 · 2행 3열」 |
| F-OT-02 휴대폰 390 · 밤 | **실패** — 같음(`before-ot-02-1-hold.webp`) | **통과** — 같은 흐름, 메뉴는 고른 글 아래(덮지 않음) |
| F-OT-03 데스크톱 마우스 | 통과 | **통과** — 오른쪽 클릭 · 끌어 고르기 · 고른 글 오른쪽 클릭 · 복사의 결과가 고치기 전과 낱낱이 같음(`ot-measure-before-desktop.json` · `ot-measure-after.json` — 맥의 오른쪽 클릭은 「현장」을 고름) · 막대 없음 · 정책 없음 |

- 첫 구현을 시험이 고치게 한 것(실패 → 고침):
  1. 고른 글을 **탭**하자 Chrome 이 탭의 `mousedown` 바로 뒤 `contextmenu`(pointerType **mouse**)를 보내 편집기 메뉴가 다시 열렸다 — 손가락 메뉴를 `pointerType` 만으로 가리던 것을 「바로 전에 누른 것(진짜 마우스 · 글쇠 · 손가락)」으로 가리게 바꿈(`fingerMenu`).
  2. 고른 글 탭을 Chrome 의 메뉴 청에 맡기자 **한 번 걸러 한 번**만 왔다(다음 탭은 캐럿) — 그 탭은 `touchend` 를 취소하고 Lite 가 메뉴를 켜고 끄게 바꿈.
  3. 표 칸에서 「라인」 가운데까지 끌자 「품질 검사 라」 — 넓히기를 낱말 단위로(안드로이드와 같음).
  4. 맥의 오른쪽 클릭은 낱말을 고른다(플랫폼 동작, 고치기 전과 같음) — F-OT-03 은 고르는 것을 플랫폼에 맡기고 「누른 자리의 메뉴 · 막대 없음 · 키보드 정책 없음」만 본다.
- 첫 구현의 키보드는 늘 `manual` + 탭마다 `virtualKeyboard.show()` 였다. iframe · 활성화 판정에서 조용히 실패하면 글을 못 쓰게 되므로 「손가락이 닿은 동안만 manual, 탭의 touchend 에서 뗌」으로 바꿨다(design 결정 5).
- 이웃 회귀: 문서 패널 `doc-panel-scroll.spec.js` F-DS-01 · F-DS-04 2/2 통과. 엑셀 `office-pinch.spec.js` F-OM-06 · 08 · 09 통과. F-OM-07(두 손가락으로 벌린 뒤 「손가락 사이 칸은 그 자리」)은 **고치기 전에도 같은 모양으로 실패**한다 — F-OM-07 만 번갈아 돌린 A/B: origin/main 0/2 · 이 change 0/2, 넷 다 「C12」 기대 · 「C11」(한 줄 어긋남). 전체로는 origin/main 1/3 · 이 change 0/4. 이 change 는 시트 편집기에 아무것도 붙이지 않으므로(워드만) 시트 확대의 기존 결함 · 흔들림이다 — 따로 볼 일(이 change 범위 밖).
- 스펙 검증(spec-check): 1차 고칠 것 1(proposal 에 내부 파일 · 함수 이름) → 고침, 경고 반영(보기 전용 · 표 칸 시나리오, 끌어 옮기기 없음, 화면 언어 · 44px · aria-live, 복사 실패 때 알리지 않음, 상수는 `holdMenu.js` 에서 가져옴, 순서 그림의 다른 길) → 2 · 3차 통과.

## 환경 메모

- 공용 `pgpt-pro/server/node_modules` 에 `word-extractor` 가 없어 BFF 가 뜨지 않았다(`legacyOffice.js`). 시험 동안 작업 트리의 `server/node_modules` 심볼릭 링크를 `process-gpt-lite-mailatt/server/node_modules` 로 잠깐 바꿨고, 커밋 전에 되돌렸다(공용에는 설치하지 않음). 루트 `node_modules` 는 `process-gpt-lite-videos` 것, `e2e/node_modules` 는 `process-gpt-lite` 것을 가리킴(커밋 안 됨).
- 이음오피스 편집기 호스트는 `lib/officeHost.js` 기본(`../ieumoffice-web` 빌드)을 시험이 따로 띄웠다.
- 검증 · 2026-12-19 09:00 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 09:06 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-19 09:20 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모: https://youtu.be/GaQJ5OPsPHE · 1:55 · 일부 공개 — 실제 Lite 화면(이 작업 트리 빌드를 `vite preview` 로 고정 · 「고치기 전」 장면만 origin/main 빌드), 자기 스택(`lib/docScroll.js` — BFF · 실제 이음오피스 편집기 호스트), 태블릿 가로(1432×1080 = CSS 955×720 ×1.5) · 휴대폰 390 · 데스크톱 1280 세션을 16:9 안에. 나레이션은 로컬 Qwen3-TTS(안치윤 복제). 대역: 배경 사진 사이트(지어낸 밤 SVG). 데스크톱 Chromium 의 터치 흉내라 화면 키보드는 보이지 않음(시험이 키보드 정책으로 잼). 손가락 동그라미는 녹화 스크립트가 그린 표시. 모델 없음. 원본 `pgpt-pro/demo/product/office-touch-text-select-demo-ko/`
- 구현 설명: https://youtu.be/9bAs1V7xc2I · 3:20 · 일부 공개 — 문제(슬라이드) → 원인 계측 → 흐름 · 구성도 → 손짓 설계 → 구현하며 바꾼 것 → 실제 화면(시험 사진) → 시험(고치기 전 · 뒤) → 맺음. 원본 `pgpt-pro/demo/explain/`(`scripts/office-touch-text-select-ko.json` · `diagrams/office-touch-text-select-ko-*.html`)
- 장면 사진: `openspec/specs/office-mobile/e2e/results/office-touch-text-select-demo-ko-frame-01~04.webp`
- 제작 파일 삭제 · 2026-12-19 10:20 · 18곳 · 92MB(데모 폴더 · 설명 영상 그림 · 나레이션 · 미리 보기 · 완성본 · 대본, 녹화용 빌드 2 · 업로드 사본)



## 피드백

- 2026-12-19T16:41:58+09:00 — 지금 이 설명 영상의 배경 그림이 너무 좋다. (아마 그려넣은듯한 일러스트) 이 ai로 그려넣은 이미지도 테마에서 선택할 수 있게해줘.
- 2026-12-19 — 피드백(일러스트 배경) → 새 change `lite/theme-ai-illustration-backgrounds` 로 옮김(가지 `feat/theme-ai-illustration-backgrounds`). 이 change 의 기능(워드 손가락 고르기)은 피드백 대상이 아니라 그대로 검수 대기로 둔다.

## 검수 요청

- 검수 요청 · 2026-12-19 17:58
