# ADR: 휴대폰과 넓은 화면 사이의 폭에서는 Home을 채팅 위 패널로 배치한다 — 배치 판단은 `src/leftColumn.js` 한 곳에서

- 상태: 제안 · 2026-12-08
- 결정 기록: 별도로 없음. 오케스트레이터가 맡긴 판단은 아래 결정 1~5에 정리했다.
- 스펙: `openspec/specs/home-dock`(새 capability) — 「Home 단추를 누르면 어느 폭에서도 Home 내용이 화면 안에 보인다」 외 3개
- 설계 노트: 이 문서(2026-12-08 절)
- 작업 보드: change `home-dock-tablet-width`

## Context

**2026-12-08** 사용자: 「이 사이즈에서는 홈 버튼의 콘텐츠가 안나온다.」 가로 태블릿(CSS 폭 약 1000px, 문서 창 없음)에서 대화 하나를 열어 둔 화면이다. 왼쪽 위 Home 단추는 켜져 있었지만(검은 원), Home 내용(알림 · 브리프 카드)은 보이지 않았고 위쪽 알약 모양 머리줄 뒤에 흐릿한 띠만 보였다.

**확인한 원인(수정 전 코드로 재현).** 화면 배치를 나누는 기준 폭이 두 개였고, 그 사이 폭에는 Home을 표시하는 규칙이 없었다.

- 휴대폰 배치: 창 폭 760px 이하(`src/viewport.js` `narrow`). 이 폭에서는 Home이 「홈」 탭(`MainView` `mobileHome`)으로 표시된다.
- 왼쪽 칸 배치: 페이지 폭 1000px 초과(`viewport.js` `wideLayout`). 이 폭에서는 Home이 채팅 옆 칸에 표시되거나, 문서 창 때문에 공간이 부족하면 채팅 위 패널(`MainView` `dockShown`, `src/leftColumn.js` `leftColumnPlace`)로 표시된다.
- 그 사이 폭(761~1000px — 세로 768 · 가로 1000 태블릿, 메신저를 붙여 페이지가 좁아진 PC)에서는 `wide`가 아니라는 이유로 `leftKind`가 `null` → 배치가 `none` → `dockShown`이 거짓이 되었다. `mobileHome`도 `narrow`가 아니라서 거짓이었다. 그래서 `HomeDock`을 아예 표시하지 않았다.
- 위쪽 머리줄의 Home 단추는 `narrow`가 아니면 `app.dockOpen`만 켜고 끈다(`TopBar.vue`). `dockOpen`은 처음부터 참이어서 단추는 켜져 있는데 아무것도 나타나지 않았다.
- 흐릿한 띠는 Home이 아니라 머리줄의 반투명 유리 뒤로 올라간 **채팅의 앞쪽 메시지**였다(사진의 표).

**추정과 다른 점.** 오케스트레이터는 배치가 `folded`로 결정됐거나, `over`로 표시됐지만 위치 · 높이 때문에 머리줄 뒤로 밀렸다고 추정했다. 실제로는 `leftColumnPlace`까지 도달하지도 않았다(`kind`가 `null`). `HomeDock`은 DOM에 없었다(F-HW-01 수정 전 실행: `locator('.content > aside.dock')` 0개). 같은 표시 누락이 세로 태블릿 768(F-HW-02 · 03)과 메신저를 붙인 1280 PC(F-HW-06, 페이지 868)에서도 재현됐다. 사용자가 말한 「문서 창을 옆에 열었을 때는 왼쪽에 Home 카드가 보였다」는 1000 이하에서는 재현되지 않았다(수정 전에는 768 · 1000 + 문서에서도 Home이 없었음). 그 사진은 페이지 폭이 1000보다 넓었던 것으로 보인다.

이 표시 누락은 첫 공개(`91186710`, `wide = innerWidth > 1000`, `narrow = ≤ 760`)부터 있었다.

## Goals / Non-Goals

**Goals:**
- 모든 폭(360~1600) × 문서 창 있음/없음 조합에서 Home 단추를 누르면 Home 내용이 화면 안에 보인다(머리줄 아래, 스크롤 가능).
- 채팅 위 패널은 단추 · 바깥 누르기 · Esc로 닫힌다.
- 화면 회전이나 창 크기 변경으로 폭이 바뀌면 배치를 다시 정한다.
- 배치 판단은 화면에 의존하지 않는 순수 함수에 두고 단위 시험을 한다.

**Non-Goals:**
- Home 카드의 내용 · 순서 · 모양.
- 프로젝트 · 프로세스 목록의 동일한 표시 누락(아래 「범위 밖에서 찾은 것」).

## Decisions

### 1. 배치 판단은 `src/leftColumn.js` 한 곳에서 — 두 기준 폭도 같은 곳에

- `PHONE_W = 760` · `WIDE_W = 1000`, `isPhone(viewW)` · `isWide(pageW)`를 `leftColumn.js`에 두었다. `viewport.js`의 `narrow` · `wideLayout`도 이 함수를 쓴다(값은 그대로). 두 기준 폭과 그 사이의 규칙을 한 파일에서 볼 수 있다.
- `leftColumnPlace({ kind, pageW, docW, peek, phone })`
  - `phone`이면 `none`이다(Home은 「홈」 탭, 목록은 각각의 페이지).
  - 페이지가 넓고 옆 공간에 들어가면 `column`이다.
  - Home이면 `over`다.
  - 넓지 않은 페이지의 목록은 `none`이다(지금과 같다).
  - 그 밖에는 `folded`이며, 단추를 눌렀으면(`peek`) `over`다.
- `MainView.vue`
  - `leftKind`는 페이지가 넓지 않을 때가 아니라 **휴대폰일 때만** `null`이다.
  - `dockShown`에서 `wide` 조건을 뺐다(`leftShown`만 확인한다).
  - 채팅 위 패널 · 바깥 누르기 · Esc에는 문서 창 옆에서 쓰던 `.content > .over` · `peekOutside` · `peekKey`를 그대로 쓴다.

**선택하지 않은 안:**
- *넓은 화면의 기준을 760으로 낮춰 해당 폭에서도 옆 칸에 배치* — 1000에서 채팅 폭이 580px(최소 592px), 768에서 348px이 된다. 채팅이 Home에 밀려 사용할 수 없게 된다.
- *해당 폭에서 휴대폰처럼 「홈」 탭(화면 전체)으로 표시* — 가로 태블릿에서 채팅을 모두 가린다. 휴대폰 Home은 아래에 전용 입력창(`.mfoot`)을 따로 두고 있어 넓은 화면의 머리줄(Home 원형 단추 · 탭 · 메시지 · 검색)과 맞지 않는다.
- *MainView 안에서만 조건 수정* — 수정할 수는 있지만 두 기준 폭과 그 사이의 규칙이 다시 흩어진다. 단위 시험도 할 수 없다.

### 2. 두 기준 사이 폭의 Home은 `over` — 문서 창 옆에서 쓰던 패널을 그대로 사용

- 머리줄 아래 76px부터 화면 하단의 16px 위까지, 왼쪽 12px 지점에서 최대 408px(`overWidth`)를 차지한다. 문서 창이 있으면 문서 영역 앞까지 차지한다. 배경은 `--thin-bg`와 `blur(50px)`이며, 위아래로 스크롤된다.
- 문서 창이 옆에 있는 세로 태블릿 768에서는 문서 창이 537px를 차지하므로 패널 폭이 219px로 좁다. 카드 제목은 줄여서 표시되지만 화면 안에 있고 스크롤된다(F-HW-03 사진 `hw-03-doc-768.png`).

**선택하지 않은 안:**
- *폭이 좁으면 패널을 문서 위까지 확장(최소 300px)* — 문서 창(`OfficeSheet` `.veil` z-index 40)이 패널(z 8) 위에 표시되어 Home을 가린다. 문서 편집기(iframe) 안을 누르는 동작은 바깥 누르기로 감지되지 않는다. 문서 영역을 침범하지 않는다는 기존 규칙(`chat-artifacts` F-DL-04)과도 어긋난다.

### 3. 처음 열 때 태블릿 폭에서는 Home을 닫아 둔다(`homeAtStart`)

- `stores/app.js`의 `dockOpen` 초깃값은 `homeAtStart({ viewW, listOpen })`다.
  - 휴대폰 · 넓은 페이지에서는 지금처럼 `!listOpen`이다.
  - 두 기준 사이 폭에서는 거짓이다.
- 이유
  - 패널이 열릴 때마다 채팅 왼쪽을 가린다(768에서 420/768, 1000에서 420/1000).
  - 사용자 화면은 「켜진 단추 · 보이지 않는 Home」이었다. 수정 후 첫 화면은 「꺼진 단추 · 대화 전체」이다. 단추 상태와 실제 표시 상태가 항상 일치한다.
  - 태블릿 폭을 사용하는 기존 시험(F-CC-06 820 · F-OC 1000 · F-CV-04 980)의 첫 화면도 그대로 유지된다.
- 화면 회전이나 창 크기 변경으로 폭이 바뀔 때는 열린 상태를 유지하고 배치만 다시 정한다(F-HW-04). 사용자가 열어 둔 것이기 때문이다.
- Home이 닫혀 있으면 PC에서처럼 왼쪽 아래에 시계(요일 · 날짜 · 시각)가 보인다. 이 시계는 채팅 양옆에 240px 이상 남을 때만 나타나므로 가로 태블릿 1000에서는 보이고, 세로 768에서는 보이지 않는다(`hw-01-tablet-1000-loaded.png`). 고치기 전에도 단추를 끄면 같은 시계가 보였다.
- 알림이 Home을 여는 경로(`dockOpen = true` — 출장 준비 알림, 메일 시트의 「Home 카드로」, 데스크톱 트레이)는 해당 폭에서 패널을 연다.

**선택하지 않은 안:**
- *처음에도 열어 두기(단추 상태와 표시 상태는 일치)* — 대화 링크를 열 때마다 패널이 채팅을 가린다. 처음에는 이 안으로 구현했지만, 사진(`hw-01-tablet-1000-loaded.png` 이전 판)에서 대화 왼쪽이 가려져 변경했다.

### 4. 당겨서 새로고침 표시는 패널 상단에

- `HomeDock.vue` `.dock.over .ptr { top: 18px }` — 패널 안쪽 여백(18px)에 맞춘다. 이전에는 84px(넓은 칸에서 머리줄이 차지하는 공간)여서 카드 사이에 나타났다. 태블릿에서는 손가락으로 당기므로 해당 폭에서 이 표시가 보인다.

### 5. 해당 폭에서 목록은 변경하지 않는다

- 대화 목록은 지금처럼 채팅 위 시트(`threadSheet`)로 표시된다. 프로젝트 · 프로세스 목록은 지금처럼 표시되지 않는다(`none`, HW-U-07). 이 change의 범위는 Home이다.

## 범위 밖에서 찾은 것

- **프로젝트 · 프로세스 목록도 같은 폭에서 표시되지 않는다.** 761~1000px에서 `/projects`를 열면 목록 없이 「프로젝트는 장기적인 작업과 경험을 정리하기 위한 공간입니다.」만 보이고, 접힌 목록을 여는 단추도 없다(`ProjectList`는 `wide && leftShown || mobileList`). `/routines`도 같다. 태블릿에서는 목록을 볼 수 없다. 이 change에서 사용한 `leftColumnPlace`의 `none` 줄(`if (!wide) return 'none'`)을 `folded`(머리줄의 「≡ 프로젝트」 단추)나 `over`로 바꾸면 해결할 수 있다. 별도 change로 다루기를 제안한다.
- **세로 태블릿 768의 머리줄.** 가운데 알약 모양 영역의 「프로세스」 탭이 오른쪽 「메시지」 단추 밑으로 들어가 반쯤 가려진다(`hw-02-tablet-768.png`, 수정 전에도 같음).

## 구조

```mermaid
classDiagram
  class leftColumn_js {
    <<src/leftColumn.js>>
    PHONE_W 760
    WIDE_W 1000
    isPhone(viewW) bool
    isWide(pageW) bool
    fitsBeside(pageW, docW) bool
    leftColumnPlace(kind, pageW, docW, peek, phone) column|over|folded|none
    homeAtStart(viewW, pageW, listOpen) bool
    overWidth(pageW, docW) px
  }
  class viewport_js {
    <<src/viewport.js>>
    narrow = isPhone(innerWidth)
    pageW = viewW - pageInset
    wideLayout = isWide(pageW)
  }
  class app_store {
    <<src/stores/app.js>>
    dockOpen = homeAtStart(...)
    docSide
  }
  class MainView {
    <<views/MainView.vue>>
    leftKind = narrow ? null : home|threads|projects|routines
    leftPlace = leftColumnPlace(...)
    dockShown = chat && dockOpen && leftShown
    mobileHome = narrow && chat && dockOpen
    closeOver() Esc · pointerdown outside
  }
  class TopBar {
    <<components/TopBar.vue>>
    Home round button: dockOpen toggle
    phone: 홈 tab
  }
  class HomeDock {
    <<components/HomeDock.vue>>
    .dock column
    .dock.over panel over the chat
    .dock.mobile phone tab
  }
  viewport_js --> leftColumn_js : 기준 폭
  app_store --> leftColumn_js : 처음 값
  MainView --> leftColumn_js : 자리
  MainView --> viewport_js
  TopBar --> app_store : dockOpen
  MainView --> HomeDock : v-if dockShown or mobileHome
```

## 흐름 — 가로 태블릿(1000)에서 Home 단추

```mermaid
sequenceDiagram
  actor P as 윤가람(태블릿 1000)
  participant T as TopBar.vue
  participant S as stores/app.js
  participant M as MainView.vue
  participant L as leftColumn.js
  participant H as HomeDock.vue
  Note over S,L: 앱을 열 때 dockOpen = homeAtStart(viewW 1000) = false — 단추 꺼짐, 대화 전체
  P->>T: Home 단추 누르기
  T->>S: dockOpen = true
  S-->>M: leftKind = 'home' (narrow 아님)
  M->>L: leftColumnPlace(home, pageW 1000, docW 0, phone false)
  L-->>M: 'over' (isWide(1000) 거짓)
  M->>H: 그리기 class over — 머리줄 아래 76px, 왼쪽 12px, 너비 408px
  H-->>P: 알림 · 브리프 카드(스크롤)
  alt Home 단추 다시
    P->>T: 누르기
    T->>S: dockOpen = false
  else 바깥 누르기 · Esc
    P->>M: pointerdown(패널 밖) / keydown Escape
    M->>S: closeOver() → dockOpen = false
  end
  S-->>M: dockShown 거짓 → HomeDock 사라짐
  Note over M,L: 화면을 돌리면(768 · 390 · 1600) pageW · narrow가 바뀌고 같은 함수가 자리를 다시 정한다
```

## 시험

- 단위 시험 `server/test/homeDockPlace.test.js` HW-U-01~08: 폭별 배치, 320~2400의 모든 폭에 배치가 있는지(수정 전 규칙에서는 761~1000이 비어 있음), 문서 옆 배치, 패널 폭, 메신저 PC, 경계, 목록 유지, 초깃값. 기존 `docLayout.test.js` DL-U-01~05도 그대로 통과한다.
- Playwright `e2e/tests/feature/home-dock-width.spec.js` F-HW-01~06(자체 스택, 모델 없음). 수정 전 코드에서 F-HW-01 · 02 · 03 · 04 · 05 · 06이 모두 실패하는 것을 확인했다(`record.md`).

## Risks / Trade-offs

- 패널이 열린 상태에서 채팅을 누르면(입력창 포함) 먼저 패널이 닫힌다. 문서 창 옆 패널과 같은 동작이다.
- 문서 편집기(iframe) 안을 누르는 동작은 바깥 누르기로 감지되지 않는다(기존과 같다). 단추나 Esc로 닫는다.
- 메신저를 붙여 둔 PC에서 메신저를 열면 페이지가 좁아진다. 이때 열려 있던 Home이 옆 칸에서 채팅 위 패널로 바뀐다. 이전에는 단추가 켜진 채 Home이 사라졌다.
