# ADR: BPMN 그림은 손가락으로 끌어 옮긴다 — 보통 보기는 옆으로만(위아래는 페이지), 전체 화면은 모든 방향 + 두 손가락 확대 · 축소

- 상태: 제안 · 2026-12-09
- 결정 기록: 별도로 없음. 오케스트레이터가 맡긴 판단(보통 보기의 위아래 끌기는 페이지 스크롤로 유지)은 아래 결정 2에 적었다.
- 스펙: `openspec/specs/process-map-formal`에 Requirement 「BPMN 그림은 손가락으로 끌어 옮기고, 전체 화면에서는 두 손가락으로 확대 · 축소한다」를 추가한다.
- 작업 보드: change `bpmn-touch-pan`

## Context

**2026-12-09 태블릿 녹화(25초).** 사용자: 「여기에 이렇게 드래그를 해도 아래 위로는 스크롤이 되는데 여기 안쪽 내용이 왼쪽으로 안가는 문제가 있고, 확대를 해서 봐도 마찬가지 이쪽으로 지금 이동이 안됩니다. 이렇게 끌어서 좀 볼 수 있으면 좋을 것 같습니다.」 화면은 가로로 든 태블릿의 「프로세스」 탭 › BPMN이었다(레인 2 · 단계 8). 그림의 오른쪽이 잘려 있었고 오른쪽 아래에 「끌거나 스크롤해서 나머지를 봐요」가 표시되어 있었다. 손가락으로 옆으로 끌어도 그림은 움직이지 않았고, 「전체 화면」으로 키워도 마찬가지였다.

**원인(수정 전 코드).**

- BPMN 그림(`components/BpmnView.vue`)은 bpmn-js `NavigatedViewer`다. 이 뷰어가 캔버스를 옮기는 방법은 둘뿐이다. 마우스 끌기(diagram-js `MoveCanvas` — `element.mousedown` 뒤 문서의 `mousemove`, 15px 넘게 움직이면 `canvas.scroll`)와 휠(`ZoomScroll`)이다. 이 버전(diagram-js 15.28)에는 터치 입력을 받는 모듈이 없다.
- 손가락으로 끌면 브라우저는 마우스 이벤트를 만들지 않는다(누르기만 `mousedown` · `mouseup` · `click`으로 바꿔 준다). 그래서 bpmn-js는 끌기를 인식하지 못한다. 위아래 끌기는 브라우저의 기본 동작대로 페이지(`ProcessMapView`의 `.content`, 휴대폰은 BPMN 탭)를 스크롤했다. 옆으로는 스크롤할 대상이 없어(`.content`는 `overflow-x: hidden`) 아무 동작도 일어나지 않았다.
- 「전체 화면」(`ProcessMapView`의 `full` — 브라우저 전체 화면 + `.pmap.full`)도 같은 `BpmnView`를 그대로 키울 뿐이라 같은 문제가 생겼다. 넓은 화면에서는 단계 이름을 읽을 수 있는 배율(0.82) 아래로 줄이지 않으므로(`minZoom`) 오른쪽 단계를 보려면 「맞춤」으로 전체를 작게 보는 방법밖에 없었다.
- 안내 「끌거나 스크롤해서 나머지를 봐요」는 마우스(끌기)와 트랙패드 · 휠(스크롤)을 염두에 둔 문구라, 터치 화면에서는 실제 동작과 맞지 않았다.

**재현(수정 전 코드, Chromium 터치 모의 실행).** 이 change의 시험 `e2e/tests/feature/bpmn-touch.spec.js`를 origin/main(`af18f11c`) 작업 트리에서 그대로 실행했다(`btp-e2e-before.txt`). 측정 결과는 아래 표와 같다.

| 시험(수정 전) | 손가락 | 그림 위치(viewbox x · y · 배율) |
|---|---|---|
| F-BTP-01 태블릿 1000×700(보통 보기 — 「끌거나 스크롤해서 나머지를 봐요」) | 그림 위를 왼쪽으로 320px | −54 · −67 · 0.82 → **그대로** |
| F-BTP-03 휴대폰 390×844(작은 그림 + 레인 목록) | 그림 위를 왼쪽으로 160px | −30 · −512 · 0.177 → **그대로** |
| F-BTP-04 태블릿 1000 「전체 화면」 | 왼쪽 240px · 위 120px | −54 · −210 · 0.82 → **그대로** |

출력 원문은 `openspec/specs/process-map-formal/e2e/results/btp-e2e-before.txt`, 수정 전 화면은 `btp-00-before-1000.png`에 있다.

## Decisions

### 1. 손가락의 판단은 화면 없는 함수로 떼고, BpmnView는 손가락 pointer 이벤트만 넘긴다

`src/lib/bpmnTouch.js`(새 파일)의 `touchPan()`이 각 손가락의 `down` · `move` · `up` · `cancel`을 받아 캔버스에서 수행할 동작(`{scroll: {dx, dy}}` · `{zoom: {scale, center}}`)을 반환한다. `BpmnView`는 그림 영역(`.host`)에 `pointerdown` · `pointermove` · `pointerup` · `pointercancel`을 등록하고, `pointerType`이 `touch`인 것만 넘긴 뒤 반환된 동작을 `canvas.scroll` · `canvas.zoom`으로 수행한다. 판정(누르기 · 끌기, 허용 방향, 핀치 배율)은 DOM 없이 단위 시험으로 확인한다(`server/test/bpmn-touch.test.js`).

- 마우스 · 펜은 넘기지 않는다. 마우스 끌기와 휠은 bpmn-js가 지금처럼 맡는다(F-BTP-07). 펜(S Pen 등)은 브라우저가 마우스 이벤트도 함께 만드는 경우가 있어 두 동작이 겹칠 수 있으므로 이번에는 다루지 않는다.
- Touch Events(`touchstart` · `touchmove`) 대신 Pointer Events를 쓴다. 브라우저가 스크롤을 맡으면 `pointercancel`로 알려 주므로, 「페이지가 스크롤되는 동안 그림도 움직이는」 일이 생기지 않는다. 손가락 입력은 처음 누른 요소에 캡처되므로(implicit capture) 그림 밖으로 나가도 끝까지 추적한다.

### 2. 보통 보기: 옆으로 끌면 그림, 위아래로 끌면 페이지(위임 판단)

페이지 안의 그림(`touch-action: pan-y pinch-zoom`)은 위아래 스크롤과 페이지 확대를 브라우저에 맡긴다. 브라우저는 위아래로 시작한 끌기를 스크롤로 처리하고(`pointercancel`), 옆으로 시작한 끌기는 넘겨준다. `touchPan`도 같은 규칙으로 판정한다. 8px를 처음 넘는 순간 `|dx| > |dy|`이면 그림(`pan` — 옆으로만), 아니면 페이지(`page` — 그림은 끝까지 움직이지 않음)다. 두 방향의 이동량이 같은 대각선은 페이지로 본다.

- **왜:** 그림은 페이지 안에서 한 영역을 차지한다(태블릿에서 화면 높이의 절반 남짓). 위아래 끌기까지 그림이 맡으면, 페이지를 내리던 손가락이 그림에 닿는 순간 페이지가 멈춘다. 녹화에서도 사용자는 위아래 스크롤은 문제 삼지 않았다(「아래 위로는 스크롤이 되는데」). 그림을 위아래로 옮기려면 「전체 화면」을 쓴다.
- **다른 안:** 보통 보기에서도 위아래 · 옆을 모두 그림이 맡는 안(`touch-action: none`). 그림이 화면의 반을 차지하면 페이지를 스크롤할 영역이 좁아졌다. 그림 밖(제목 · 도구 줄)을 밀어야만 페이지가 움직인다.
- 보통 보기의 두 손가락 동작은 브라우저(페이지 확대)에 맡긴다. 지금과 같은 동작이다.

### 3. 전체 화면 · 크게 보기: 모든 방향 + 두 손가락 확대 · 축소

그림이 화면을 차지할 때(`ProcessMapView`의 「전체 화면」 — `OntoBpmnTab`이 `full`을 `BpmnView`의 새 prop `full`로 넘김, 또는 `BpmnView` 자체의 「크게 보기」)에는 `touch-action: none`으로 모든 손가락 동작을 그림이 받는다.

- 한 손가락: 8px를 넘으면 어느 방향이든 손가락을 따라 그림이 움직인다.
- 두 손가락: 처음 두 손가락 사이의 거리(`d0`)와 그때의 배율(`z0`)을 기억하고, 현재 거리 `d`에서 `z0 × d / d0`로 배율을 정한다(0.2~4배 — bpmn-js 휠과 같은 범위). 중심은 두 손가락의 가운데다(`canvas.zoom(scale, center)`). 그 지점의 그림이 손가락 가운데에 머문다. 가운데가 움직이면 그만큼 그림도 옮긴다. 매번 처음 값을 기준으로 계산하므로 오차가 쌓이지 않는다.
- 한 손가락을 떼면 남은 손가락이 그 자리에서부터 끌기를 이어 간다(튀지 않음). 손가락 셋 가운데 하나를 떼면 남은 둘로 핀치를 다시 시작한다.
- 판정 기준은 첫 손가락이 닿을 때의 보기로 정한다. 끄는 도중에 전체 화면이 바뀌어도 해당 끌기는 처음 규칙대로 끝난다.

### 4. 누르기와 끌기는 움직인 거리 8px로 가른다

8px 안에서 손가락을 떼면 누르기로 본다. 별도로 처리하지 않고, 브라우저가 보내는 `click`을 bpmn-js가 받아 단계 패널 · 레인 시트를 연다(지금과 같음). 8px를 넘으면 끌기로 보고, 손을 뗀 뒤 0.5초 안에 오는 `click`은 그림 영역에서 차단한다(캡처 단계 — bpmn-js의 `element.click`과 레인 배지의 `click`보다 먼저). 브라우저는 보통 많이 움직인 손가락에는 `click`을 보내지 않는다. 다만 8px와 브라우저 자체의 누르기 허용 거리 사이에서는 보낼 수 있어, 끌고 나서 단계 패널이 열리는 일을 막는다.

- bpmn-js의 마우스 끌기는 15px부터다. 손가락은 마우스보다 덜 정확해 누르는 동안 몇 px 흔들린다. 하지만 15px까지 기다리면 끌기 시작이 늦어 보인다. 8px는 안드로이드의 터치 슬롭(8dp)과 같다.
- 8px를 넘는 순간 그동안 움직인 거리만큼(처음 위치부터) 한 번에 옮겨, 그림이 손가락에 뒤처지지 않게 한다.

### 5. 안내 글은 손가락 화면에서 「손가락으로 끌어 나머지를 봐요」

`viewport.js`의 `coarse`(`(pointer: coarse)` — 주 입력이 손가락)일 때 잘림 안내를 「손가락으로 끌어 나머지를 봐요」로 바꾼다. 마우스 화면은 「끌거나 스크롤해서 나머지를 봐요」를 유지한다. 영어는 `ko-en.json`에 한 줄을 추가했다(「Drag with a finger to see the rest」).

### 6. 같은 그림 부품을 쓰는 다른 곳

`BpmnView`는 BPMN 탭 외에도 진행 중인 건의 헤더(`InstanceHeader`) · 프로세스 카드 · 마이닝 미리 보기 · 지도의 건 흐름도(`OntoCaseFlow`) · 스냅샷 패널에서 쓴다. 이 그림들도 보통 보기 규칙(옆으로 끌면 그림, 위아래는 페이지)을 따르고, 「크게 보기」에서는 모든 방향 + 핀치가 가능하다. 이번 시험은 BPMN 탭에서만 실행했다.

### 7. 「지도」 탭 — 확인만

「지도」 탭의 그림(`ontology/MapGraph.vue`)은 bpmn-js가 아니다. 그림 영역 자체가 브라우저 스크롤 영역(`.vp` — `overflow: auto` · `touch-action: pan-x pan-y`)이고, 마우스 끌기만 스크립트가 맡는다(`pointerType` mouse). 따라서 손가락으로 옆으로 밀면 브라우저가 이미 스크롤을 처리한다. F-BTP-09(태블릿 1000, 확인만)에서 지도 폭 1372px · 영역 폭 952px일 때 260px를 밀자 `scrollLeft`가 0에서 245로 바뀌었다(`btp-09-map-tab-check.txt`). 별도로 수정할 것은 없다.

## 구성

```mermaid
classDiagram
  class ProcessMapView {
    +full 전체 화면
    +toggleFull()
  }
  class OntoBpmnTab {
    +full (prop)
    +BpmnView :full="full"
  }
  class BpmnView {
    +full (prop, 새로 만듦)
    +big 크게 보기
    +roam = big 또는 full
    +touch = touchPan()
    +onTouchDown · Move · Up (pointerType touch)
    +follow(acts) canvas.scroll · canvas.zoom
    +onClickAfterDrag() 끈 뒤 click 삼킴
    +안내 coarse ? 손가락으로 끌어… : 끌거나 스크롤해서…
  }
  class bpmnTouch {
    <<src/lib/bpmnTouch.js 새로 만듦>>
    +TAP_PX = 8
    +ZOOM_RANGE 0.2~4
    +touchAction(roam)
    +gestureOf(dx, dy, roam)
    +panBy(dx, dy, roam)
    +pinchScale(z0, d0, d)
    +touchPan(roam, zoom)
  }
  class NavigatedViewer {
    <<bpmn-js>>
    +MoveCanvas 마우스 끌기
    +ZoomScroll 휠
    +canvas.scroll · zoom
  }
  class viewport {
    <<src/viewport.js>>
    +coarse (pointer: coarse)
  }
  ProcessMapView --> OntoBpmnTab : full
  OntoBpmnTab --> BpmnView : full (고침)
  BpmnView --> bpmnTouch : 손가락 판정
  BpmnView --> NavigatedViewer : canvas.scroll · zoom
  BpmnView ..> viewport : coarse
```

```mermaid
sequenceDiagram
  participant F as 손가락
  participant B as 브라우저(touch-action)
  participant V as BpmnView(.host)
  participant T as touchPan
  participant C as canvas(bpmn-js)
  F->>B: 누름(그림 위)
  B->>V: pointerdown (touch)
  V->>T: down(id, x, y) — roam 을 이때 읽음
  F->>B: 끌기
  alt 보통 보기에서 위아래로 시작
    B->>B: 페이지 스크롤(pan-y)
    B->>V: pointercancel
    V->>T: cancel(id) — 그림은 그대로
  else 옆으로 시작(보통 보기) · 어느 쪽이든(전체 화면)
    B->>V: pointermove
    V->>T: move(id, x, y)
    T-->>V: 8px 전: [] / 넘으면 [{scroll}]
    V->>C: canvas.scroll({dx, dy}) (보통 보기 dy = 0)
  end
  opt 전체 화면에서 두 번째 손가락
    B->>V: pointerdown · pointermove (두 손가락)
    V->>T: down · move
    T-->>V: [{scroll: 가운데 이동}, {zoom: z0 × d / d0, center}]
    V->>C: canvas.scroll · canvas.zoom(scale, center)
  end
  F->>B: 뗌
  B->>V: pointerup
  V->>T: up(id) → {done, dragged}
  alt 끌기였음
    V->>V: 0.5초 안의 click 삼킴(캡처)
  else 누르기(8px 안)
    B->>C: click → element.click → 단계 패널 · 레인 시트
  end
```

## Risks / Trade-offs

- **시험은 Chromium의 터치 모의 실행이다.** CDP `Input.dispatchTouchEvent`는 브라우저의 touch-action · 스크롤 판단을 거치지만, 실제 태블릿 · 휴대폰의 조작감(관성 · 손가락 크기 · 사파리)은 사람이 확인한다. iOS 사파리는 13부터 Pointer Events와 `touch-action: pan-y`를 지원한다.
- **손을 놓은 뒤 미끄러지는 동작(관성)은 없다.** 손을 떼면 그림이 바로 멈춘다. 마우스 끌기와 같다.
- **보통 보기에서 위아래 · 대각선으로 시작한 끌기는 그림을 옮기지 않는다.** 위쪽 · 아래쪽 단계가 잘린 그림이라면 「전체 화면」에서 옮기거나 「맞춤」을 쓴다(BPMN 탭은 그림이 영역 높이에 맞춰져 위아래로 잘리는 일이 드물다).
- **보통 보기의 두 손가락 동작은 페이지 확대다(지금과 같음).** 그림만 확대하려면 「전체 화면」을 쓴다.
- **펜(S Pen)은 이번에 다루지 않았다**(결정 1).

## 시험

- 단위 `server/test/bpmn-touch.test.js` BTP-U-01~08: 누르기 · 끌기 판정, 보통 보기 · 전체 화면에서 허용하는 방향, 기준을 넘는 순간 따라잡기, 위아래로 시작한 끌기는 끝까지 페이지로 처리, 핀치 배율 · 중심 · 범위, 한 손가락을 뗀 뒤 이어 끌기, 세 손가락, 보통 보기의 두 손가락.
- Playwright `e2e/tests/feature/bpmn-touch.spec.js` F-BTP-01~09(자체 스택 · Chromium 터치 모의 실행): 태블릿 1000 · 휴대폰 390 · 전체 화면 · 누르기 · 마우스 1280 · 밤 테마 · 「지도」 탭 확인.
- 관련: `process-formal.spec.js`(BPMN 탭 · 레인 시트 · 단계 패널 · 휴대폰 가로 배치 · 전체 화면), `map-case-view`(건 흐름도 — 같은 `BpmnView`) 등. 결과는 `record.md`에 있다.
