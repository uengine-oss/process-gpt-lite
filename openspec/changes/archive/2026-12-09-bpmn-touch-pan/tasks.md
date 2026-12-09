# 작업 — bpmn-touch-pan

결함 수정을 위한 change다. 계획 검토 단계 없이 바로 수정했다. 수정 전 코드에서 먼저 재현했고, 스펙 델타와 design.md는 구현 내용에 맞춰 작성했다. 완료한 항목은 체크했다.

## 1. 재현 · 원인

- [x] 1.1 수정 전 코드(origin/main `af18f11c`)에서 Chromium 터치 시뮬레이션으로 재현했다. 태블릿 1000에서 옆으로 끌어도 그림 위치(캔버스 viewbox)가 그대로였고, 휴대폰 390과 전체 화면에서도 같았다(`record.md` 「재현」).
- [x] 1.2 원인을 확인했다. bpmn-js `NavigatedViewer`는 마우스 끌기(MoveCanvas)와 휠(ZoomScroll)로만 캔버스를 이동하며, 이 버전(diagram-js 15.28)에는 터치 모듈이 없다. 손가락으로 위아래로 끄는 동작은 브라우저가 페이지 스크롤로 처리했다.
- [x] 1.3 중복 확인: 열린 PR(#250 · #249 · #248 · #140 · #131 · #82 · #6) 가운데 `BpmnView` · `OntoBpmnTab`을 수정하는 것은 없다. 카탈로그 번호는 §153(#249) · §154(#248) · §155(#250) 다음인 §156이다. `graph-engineering-demo`에는 아직 번호를 부여하지 않았다.

## 2. 수정(스펙 `process-map-formal` 「BPMN 그림은 손가락으로 끌어 옮기고, 전체 화면에서는 두 손가락으로 확대 · 축소한다」)

- [x] 2.1 `src/lib/bpmnTouch.js`(새 파일): `TAP_PX` 8 · `ZOOM_RANGE` · `touchAction` · `gestureOf` · `panBy` · `pinchScale` · `touchPan` — 누르기 / 끌기, 일반 보기 · 전체 화면에서 허용하는 방향, 핀치 배율과 중심.
- [x] 2.2 `src/components/BpmnView.vue`: 새 prop `full`, `roam`(크게 보기 또는 full), 그림 영역의 pointer 이벤트(터치만) → `canvas.scroll` · `canvas.zoom`, `touch-action`(일반 보기 `pan-y pinch-zoom` · roam `none`), 끌기 후 click 차단, 터치 화면에서의 잘림 안내.
- [x] 2.3 `src/components/ontology/OntoBpmnTab.vue`: 지도 화면의 「전체 화면」을 `:full`로 그림에 전달한다.
- [x] 2.4 `src/i18n/ko-en.json`: 「손가락으로 끌어 나머지를 봐요」 → 「Drag with a finger to see the rest」.

## 3. 시험

- [x] 3.1 단위 `server/test/bpmn-touch.test.js` BTP-U-01~08 — 8/8. `i18n-dictionary`도 함께 실행했다.
- [x] 3.2 Playwright `e2e/tests/feature/bpmn-touch.spec.js` F-BTP-01~09(자체 스택 · 터치 시뮬레이션) — 결과는 `record.md`. 수정 전 코드에서 F-BTP-01이 실패하는 것을 기록했다.
- [x] 3.3 관련 시험: `process-formal.spec.js`(BPMN 탭 · 휴대폰 가로 배치 · 전체 화면)와 `map-case-view` 등 — 결과는 `record.md`.
- [x] 3.4 `vite build`
- [x] 3.5 이미지(태블릿 1000 · 휴대폰 390 · 전체 화면 · 마우스 1280 · 다크 테마)를 직접 열어 확인했다.

## 4. 문서

- [x] 4.1 스펙 델타 `process-map-formal`(ADDED Requirement 1개, 시나리오 7개)
- [x] 4.2 design.md(ADR · 판단 규칙 · Mermaid 클래스 · 시퀀스)
- [x] 4.3 카탈로그 §156, CHANGELOG
- [x] 4.4 한국어 문서 윤문(codex astra)

## 5. 영상

- [x] 5.1 데모(가나정밀 · 윤가람, 이 작업 트리로 실행한 자체 스택, 터치 시뮬레이션): 수정 전에는 옆으로 끌어도 그대로 → 수정 후 끌기 · 누르기 · 전체 화면 끌기 · 핀치 · 맞춤
- [x] 5.2 구현 설명: 문제(슬라이드) → 원인 → 구성 → 판단 순서 → 새로 정한 사항 → 실제 화면 → 시험

## 6. 사람이 확인할 것

- [ ] 6.1 실제 태블릿 · 휴대폰(안드로이드 크롬 · iOS 사파리)에서 옆으로 끄는 조작감, 위아래로 스크롤하다 그림에 걸리지 않는지
- [ ] 6.2 전체 화면에서 두 손가락 확대 · 축소의 속도와 중심이 자연스러운지
- [ ] 6.3 일반 보기에서 위아래 끌기를 페이지에 맡긴 판단(위임 판단)이 적절한지
