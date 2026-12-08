# ADR: 머리줄 탭 알약은 양쪽 단추 사이에만 둔다 — 가운데에 둘 수 없으면 비키고, 자리가 모자라면 가로로 스크롤한다

- 상태: 제안 · 2026-12-09
- 결정 기록: 따로 없음. 오케스트레이터가 맡긴 판단(겹침을 푸는 방식: 가로 스크롤 · 오른쪽 단추를 아이콘으로만 표시 · 둘 다)은 아래 결정 1~2에 적었다.
- 스펙: `openspec/specs/top-tabs`에 Requirement 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」를 더한다.
- 앞 change: `left-list-tablet-width`(#242). 이 change의 F-LLT-03이 결함을 찾았고, 시험이 탭의 보이는 왼쪽 끝을 누르도록 바꿔 결함을 피해 갔다.
- 작업 보드: change `header-tabs-no-overlap`

## Context

**2026-12-09** 오케스트레이터: 「태블릿 세로(768)와 가로 800 폭에서 머리줄의 「프로세스」 탭이 「메시지」 단추 밑으로 반쯤 들어갑니다. 800 폭에서는 탭 가운데를 누르면 「메시지」가 눌려서, 탭의 왼쪽 끝을 눌러야 열립니다.」 사용자: 「모두 승인합니다.」

**원인(고치기 전 코드).** 머리줄(`components/TopBar.vue`)은 왼쪽 Home 단추, 가운데 탭 알약(`nav.seg`), 오른쪽 묶음(`.right` — 「메시지」 `TeamLayer .msg-btn` · 「검색」 · 프로필)으로 되어 있다.

- 탭 알약은 `position: absolute; left: var(--chat-center, 50%); translate: -50% 0`으로 채팅 칸 가운데에 놓인다. 오른쪽 묶음은 `margin-left: auto`로 오른쪽 끝에 붙는다. 탭 알약은 양옆 단추의 자리를 모른다.
- 탭 알약의 폭(한국어 373px, 영어 451px)과 오른쪽 묶음의 폭(한국어 230px, 영어 282px)을 더하면, 창이 좁을 때 탭 알약의 오른쪽 끝이 「메시지」 단추 밑으로 들어간다. 한국어는 창 폭 864px까지, 영어는 1046px까지 그렇다.
- 「메시지」 단추는 DOM에서 탭 알약보다 뒤에 있어 위에 그려지고, 겹친 부분의 누름을 가져간다(`msg-btn … intercepts pointer events`).
- 메신저를 붙여 페이지가 좁아진 PC에서도 같다. `MainView`의 `chatCenter`는 1360px 미만이면 화면 가운데(50%)를 쓰는데, 이것은 탭 폭을 약 400px로 잡은 어림셈이라 영어나 좁은 페이지를 막지 못했다.

**측정(고치기 전 코드, 자체 스택, `/chat`, 터치).** 폭 760~1100px(20px 간격)과 768px에서 한국어와 영어 화면의 상자를 쟀다. 탭마다 보이는 부분의 왼쪽 끝 · 가운데 · 오른쪽 끝에서 `elementFromPoint`가 무엇을 가리키는지도 보았다. 전체 표는 `openspec/specs/top-tabs/e2e/results/hto-measure-before.txt`(`.json`)에 있다. 760은 휴대폰 배치라 겹치지 않는다.

| 폭 | 한국어: 단추 밑에 든 탭 · 누르면 메신저가 열리는 곳 | 영어: 단추 밑에 든 탭 · 누르면 메신저가 열리는 곳 |
|---|---|---|
| 768(세로) | 「프로세스」 46px — **가운데** · 오른쪽 | 「Folders」 27px · 「Processes」 100px — 왼쪽 · **가운데**, 「검색」과도 1px |
| 780 | 「프로세스」 40px — 오른쪽 | 「Folders」 21px · 「Processes」 106px — **가운데** |
| 800(가로) | 「프로세스」 30px — 오른쪽 | 「Folders」 11px · 「Processes」 111px(전부) — 왼쪽 · **가운데** · 오른쪽 |
| 820 · 840 | 「프로세스」 20 · 10px — 오른쪽 | 「Processes」 111 · 102px — **가운데** |
| 860 | 알약 끝 2px만 | 「Processes」 92px — **가운데** |
| 880~920 | 없음 | 「Processes」 82~62px — **가운데** |
| 940~1040 | 없음 | 「Processes」 52~2px — 오른쪽 |
| 1060~1100 | 없음 | 없음 |

화면: `hto-00-before-800.png`(사용자 상황 — 「프로세…」가 「메시지」 밑에서 잘림) · `hto-00-before-768.png` · `hto-00-before-768-en.png`.

## Goals / Non-Goals

**Goals:**
- 휴대폰보다 넓은 모든 폭과 두 언어에서 탭 알약과 단추(Home · 접힌 목록의 「≡ 프로젝트」 · 메시지 · 검색 · 프로필)가 겹치지 않는다.
- 보이는 탭은 어디를 눌러도 그 탭이 열린다. 「메시지」는 그대로 메신저를 연다.
- 자리가 모자라면 글자를 줄이지 않고 가로로 스크롤한다(사용자 규칙 2026-11-18: 상단 알약 메뉴가 꽉 차면 마지막 탭이 살짝 잘려 보이게 가로 스크롤한다).
- 판단은 순수 함수(`src/topBarFit.js`)로 하고 단위 시험으로 모든 폭을 계산해 본다.

**Non-Goals:**
- 탭의 종류 · 순서 · 이름(`top-tabs`의 기존 Requirement).
- 휴대폰(≤760)의 머리줄 — 이미 가로 스크롤이다. 회귀 시험으로만 확인한다.
- 넓은 화면에서 탭 알약을 채팅 칸 가운데에 두는 규칙(`MainView` `chatCenter`) 자체.

## Decisions

### 1. 탭 알약의 자리는 세 단계 — 가운데 → 비킴 → 스크롤

`src/topBarFit.js`(DOM 없음)가 정하고, `TopBar.vue`가 상자를 재며, CSS가 놓는다.

1. **가운데:** 채팅 칸 가운데(`--chat-center`)에 두어도 양쪽 단추와 8px 이상 떨어지면 그대로 둔다. 지금과 같다.
2. **비킴:** 겹치면 단추 사이 공간(`from`~`to`) 안에서 채팅 칸 가운데와 가장 가까운 자리로 옮긴다. 탭은 모두 보인다.
3. **스크롤:** 공간이 탭 전체보다 좁으면 탭 알약을 공간의 폭으로 두고 가로로 스크롤한다. 휴대폰과 같은 모양으로, 글자 크기와 여백은 그대로이고 넘치는 쪽 가장자리는 30px 흐리게 하며 고른 탭은 가운데로 끌어온다.

- `segBounds({ bar, lefts, right })`: 왼쪽 단추들의 오른쪽 끝 + 8px부터 오른쪽 묶음의 왼쪽 끝 − 8px까지의 공간을 머리줄 기준 좌표로 낸다.
- `segRoom({ from, to, want })`: 탭 알약의 폭 `w = min(want, 공간)`과 스크롤 여부를 낸다.
- CSS `.seg.fit { left: clamp(from + w/2, var(--chat-center), to − w/2) }`: 가운데를 공간 안으로 묶는다. 채팅 칸 가운데는 `MainView`가 CSS 변수로 주는 값 그대로라서, 왼쪽 칸이나 산출물 칸이 열리고 닫혀도 스크립트가 다시 잴 필요가 없다. 스크립트는 크기만 잰다(`ResizeObserver`: 머리줄 · 오른쪽 묶음 · Home · 접힌 목록 단추 · 탭 하나하나). 언어가 바뀌거나, 글꼴이 늦게 들어오거나, 설치한 앱의 창 단추 때문에 여백이 바뀌어도 다시 잰다.
- 단위 시험(HTO-U-02)으로 761~2400px의 모든 폭을 계산하면, 한국어는 1단계나 2단계(761~880px은 비킴)이고 영어는 761~828px에서만 3단계다.

### 2. 오른쪽 단추를 아이콘만 남기지 않는다(측정으로 고름)

맡긴 판단은 가로 스크롤, 오른쪽 단추를 아이콘으로만 표시, 둘 다 가운데 하나를 고르는 것이었다. 측정한 폭으로 두 안을 계산했다.

| 안 | 오른쪽 묶음 폭 | 한국어 | 영어 |
|---|---|---|---|
| A. 비킴 + 스크롤(고름) | 한국어 230 · 영어 282(그대로) | 761px부터 스크롤 없이 모두 보임 | 761~828px만 스크롤(768에서 「Processes」 111px 가운데 52px, 800에서 84px 보임) |
| B. 비킴 + 단추를 아이콘으로 + 스크롤 | 164(48 · 48 · 48) | A와 같음(아이콘이 필요 없음) | 711px부터 스크롤 없음 |

A를 골랐다.
- 한국어 화면은 두 안이 똑같다. B가 다른 곳은 영어 761~828px의 68px 폭뿐이다.
- 사용자 규칙이 「가장 먼저 가로 스크롤」이다. 잘린 마지막 탭은 「밀 수 있다」는 표시이고, 휴대폰 머리줄이 이미 그렇게 한다.
- 「메시지」와 「검색」은 글자가 있는 유일한 단추다. 아이콘만 남기면 그 폭에서 이름이 사라진다(휴대폰은 「메시지」를 Home 카드로 옮겨 둠).
- B를 하려면 아이콘일 때도 글자를 붙인 폭을 따로 재어 두어야 한다(다시 넓어졌을 때 돌아갈지 판단). 상태가 하나 늘고 폭 경계에서 깜박일 수 있다.
- 영어 768 · 800에서 아이콘 단추를 더 원하면 B는 `segRoom` 앞에 한 단계를 더하는 일이다(「사람이 확인할 것」).

### 3. 단추와의 간격은 8px

Home → 「≡ 프로젝트」 사이가 8px이고, 설치한 앱의 줄 판단(`src/appWindow.js` `rowFits`)도 8px을 쓴다. 고치기 전에는 맞닿기만 하던 폭(한국어 865~880, 영어 1047~1062)에서도 탭 알약이 8px까지 비킨다(HTO-U-04).

### 4. 접힌 목록 단추도 왼쪽 단추다

문서를 옆에 열거나 페이지가 좁아 목록이 접히면, `MainView`의 `.lbtn`(「≡ 프로젝트」 · 「≡ 프로세스」)이 Home 오른쪽(72px)에 같은 줄로 놓인다. 이 단추는 머리줄 밖(`MainView`)에 있으므로 `provide('topBarAside', foldEl)`로 그 요소를 넘기고, `TopBar`가 받아(`inject`) 왼쪽 단추로 잰다. 다른 화면(폴더 · 팀 · 지도)에는 이 단추가 없다(`null`).

### 5. 설치한 앱의 「줄 내림」은 그대로

설치한 앱에서 제목 줄을 숨기면 창 단추가 머리줄 위에 온다. 그 사이에 머리줄이 들어가지 않으면 머리줄을 창 단추 아래로 내린다(`rowOf` · `rowFits`, F-AW-05). 이제 탭 알약은 공간에 맞춰 스크롤하므로 늘 「들어간」 것처럼 보인다. 그래서 `rowOf`는 스크롤되는 탭 알약을 전체 폭(`scrollWidth`)으로 잰다. 다 들어가지 않으면 전처럼 줄을 내린다(HTO-U-07). 비켜서 다 들어가면 내리지 않는다.

### 6. 휴대폰은 그대로

휴대폰(≤760)의 탭 알약은 CSS로 양쪽 72px 안에 놓이고(홈 · 프로필 둥근 단추), 이미 가로 스크롤이다. 이것은 결정 1을 휴대폰 단추에 적용한 것과 같으므로 스크립트는 휴대폰에서 아무것도 하지 않는다(`fit = null`). 「넘치면 미는」 흐림 · 고른 탭 끌어오기는 두 경우가 같은 코드(`slides`)를 쓴다.

### 7. F-LLT-03의 우회를 되돌린다

`left-list-width.spec.js`의 `tapTab`은 탭의 (14, 22)를 누르도록 바뀌어 있었다. 다시 가운데를 누르게 했다(`tab.tap()`).

## 구성

```mermaid
classDiagram
  class TopBar {
    +bar · seg · right (템플릿 ref)
    +aside = inject(topBarAside)
    +fit : from · to · w · scroll
    +measure()
    +watchSizes() ResizeObserver
    +place() 고른 탭 끌어오기
    +slides = narrow 또는 fit.scroll
  }
  class topBarFit {
    <<src/topBarFit.js>>
    +SEG_GAP = 8
    +segBounds(bar, lefts, right)
    +segRoom(from, to, want)
    +segCenter(center, from, to, w)
    +segPlace(center, from, to, want)
  }
  class MainView {
    +chatCenter → --chat-center
    +foldEl (「≡ 프로젝트」 .lbtn)
    +provide(topBarAside, foldEl)
  }
  class TeamLayer {
    +msg-btn 「메시지」
  }
  class appWindow {
    <<src/appWindow.js>>
    +rowOf(document) 스크롤되는 알약은 scrollWidth
    +rowFits(row, insets, width)
  }
  MainView --> TopBar : 안에 그림 · --chat-center · topBarAside
  TopBar --> topBarFit : segBounds · segRoom
  TopBar --> TeamLayer : 오른쪽 묶음 안
  appWindow ..> TopBar : header.top .seg 를 잼
```

```mermaid
sequenceDiagram
  participant W as 창(회전 · 크기 · 언어 · 글꼴)
  participant RO as ResizeObserver
  participant T as TopBar.measure()
  participant F as topBarFit
  participant C as CSS .seg.fit
  participant P as place()
  W->>RO: 머리줄 · 오른쪽 묶음 · Home · 「≡ 프로젝트」 · 탭 크기 바뀜
  RO->>T: measure()
  T->>T: 휴대폰이면 fit = null(CSS 72px 안쪽, 그대로)
  T->>F: segBounds(머리줄, [Home, 「≡ 프로젝트」], 오른쪽 묶음)
  F-->>T: from, to
  T->>F: segRoom(from, to, 탭 폭 합 + 여백)
  F-->>T: w, scroll
  T->>C: --seg-from · --seg-to · --seg-w, class fit (scroll)
  C->>C: left = clamp(from + w/2, --chat-center, to − w/2)
  T->>P: scroll 이 바뀜
  P->>P: 고른 탭을 가운데로, 넘치는 쪽 흐림(more-l · more-r)
```

## 측정(고친 뒤)

같은 시험(F-HTO-00)의 표는 `hto-measure-after.txt`에 있다. 겹치거나 누름을 가져가는 폭은 없다.

| 폭 | 한국어 | 영어 |
|---|---|---|
| 760 | 휴대폰(그대로) | 휴대폰(그대로) |
| 768 | 비킴 [142, 514] | 스크롤 [72, 462], 탭 합 451 · 보이는 폭 390 |
| 800 | 비킴 [174, 546] | 스크롤 [72, 494] |
| 820 | 비킴 | 스크롤 [72, 514](보이는 폭 442) |
| 840~860 | 비킴 | 비킴 [83, 534] · [103, 554] |
| 880~1100 | 가운데(고치기 전과 같음 — 계산으로는 881부터) | 비킴, 1080부터 가운데(계산으로는 1063부터) |

## Risks / Trade-offs

- **영어 768 · 800에서는 「Processes」가 잘려 보인다** → 보이는 부분은 눌러서 열 수 있고(F-HTO-00 · 04), 밀거나 고르면 가운데로 온다. 아이콘 단추 안(B)은 결정 2.
- **탭 알약이 화면 가운데에서 벗어난다(한국어 768~880)** → 채팅 입력창과 가운데가 맞지 않는다. 겹치는 것보다 낫고, 1단계를 할 수 있는 폭에서는 그대로다.
- **스크립트가 재기 전 첫 그림** → `onMounted`에서 바로 재므로 첫 그림 전에 자리가 정해진다. `ResizeObserver`가 없는 브라우저에서는 처음 잰 값을 계속 쓴다.
- **문서 창 위의 탭 알약**(가로 1000 + 문서): 고치기 전처럼 페이지 가운데에 놓여 문서 머리 위에 걸친다. 단추와는 겹치지 않는다(F-HTO-05). 문서 창 머리와 겹치는지는 이 change의 범위 밖이다.

## 시험

- 단위 `server/test/topBarFit.test.js` HTO-U-01~07: 고치기 전 규칙이 겹치는 폭(측정과 같음) · 고친 규칙의 모든 폭 · 사용자 상황 · 회귀(가운데) · 접힌 목록 단추 · 경계 · 설치한 앱 줄 판단.
- Playwright `e2e/tests/feature/header-tabs.spec.js` F-HTO-00~07(자체 스택): 측정 표 · 768 · 800 · 900 · 1000 · 영어 · 접힌 목록 단추 · 1280 · 1440 · 390 · 밤 테마. 고치기 전 코드에서는 F-HTO-00 · 01 · 02 · 04 · 05 · 07이 실패한다.
- 되돌린 F-LLT-03, 그리고 머리줄을 쓰는 이웃 시험(F-NAV · F-HW · F-AW · F-DL · F-HD · F-CT · 스모크 화면 등).
