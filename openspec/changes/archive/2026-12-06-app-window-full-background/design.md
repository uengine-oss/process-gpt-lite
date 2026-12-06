# ADR: 설치 앱 창은 제목 줄 영역을 앱에 넘겨(Window Controls Overlay) 데스크톱 앱처럼 배경을 창 맨 위까지 깔고, 창의 색은 화면 맨 위의 색을 따른다

- 상태: 제안 · 2026-12-06
- 결정 기록: 위임 판단 6건(아래 결정 1~6 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `openspec/specs/installed-app-window`(새 능력) 「설치 앱 창은 제목 줄을 숨기고 앱 배경을 창 맨 위까지 쓸 수 있다」 · 「위 메뉴 줄은 창 단추를 비켜 같은 줄에 놓이고, 빈 곳을 잡아 창을 옮긴다」 · 「단추 사이가 좁으면 화면을 단추 아래로 내리고, 배경은 단추 밑까지 깐다」 · 「창의 색은 화면 맨 위의 색을 따른다」 · 「데스크톱 앱과 보통 브라우저 탭은 바뀌지 않는다」
- 설계 노트: 이 문서(작은 변경이라 `docs/` 설계 노트는 따로 두지 않음)
- PR: uengine-oss/process-gpt-lite (feat/app-window-full-background)
- 작업 보드: 2026-12-05 23:03 채팅 요청

## Context

2026-12-05 23:03 사용자 질문: 「일렉트론 버전에서 저 타이틀바가 붙는것은 언제부터인가? 전체 배경으로 깔렸던 원래대로 원복하라.」 함께 붙인 화면은 폴더 목록이었다. 맨 위에 짙은 남색 띠가 있었고, 그 띠에 신호등 · 「Process GPT Lite」 · 열쇠 · 돋보기 · 퍼즐 · ⋮ 가 있었다. 앱의 연두색 배경은 그 띠 아래에서 시작했다.

확인한 사실:

- **이 창은 일렉트론이 아니다.** 열쇠(비밀번호) · 돋보기(확대) · 퍼즐(확장) · ⋮(앱 메뉴)는 Chrome 이 설치 앱(PWA) 창에 그리는 단추다. 일렉트론 창에는 이 단추들이 없다.
- **일렉트론은 바뀐 적이 없다.** 데스크톱 앱은 첫 커밋 0f3204be(2026-11-24 13:11)부터 다음과 같다. `git log -S titleBarStyle -- desktop/` 와 `-S titleBarOverlay` 모두 이 커밋 하나만 나온다.
  - `desktop/src/main.js` 의 `titleBarStyle: 'hidden'`(142행)
  - 맥은 신호등을 위 메뉴 줄 안 (20, 27)에 둔다(`trafficLightPosition`, 39 · 144행).
  - Windows · Linux 는 투명한 `titleBarOverlay` 를 쓴다.
  - 그 뒤 `desktop/src/main.js` 를 고친 커밋 가운데 창 틀을 건드린 것은 없다. 12-02 4d5b059f 는 숨은 브라우저 창만 고쳤다.
- **설치 앱 창은 처음부터 Chrome 제목 줄이 있었다.**
  - 매니페스트는 0443401c(2026-11-18 23:34, 「설치형 웹앱 · 웹 푸시 …」)에 생겼다. 그때부터 `"display": "standalone"` 만 있고 `display_override` 가 없다. 그래서 Chrome 은 자기 제목 줄을 그린다.
  - 제목 줄의 색은 매니페스트의 `theme_color` #0a0f24 와 `index.html` 의 `<meta name="theme-color" content="#0a0f24">` 이다. 이 메타는 첫 공개 커밋 91186710(2026-10-24)부터 있었다.
  - 그 색은 어두운 하늘의 맨 위 색이라, 밝은 하늘이나 연두색 단색 위에서는 다른 색의 띠로 보인다.
  - cf438875(2026-11-24 13:35)는 컴퓨터의 Home 에 「앱 설치」 카드를 띄우기 시작했다. 사람이 설치 앱 창을 쓰게 된 것은 그 무렵부터일 가능성이 높다.
- 그러니 「원래대로」는 이렇게 읽었다. 일렉트론 앱에서 보던 「배경이 창 맨 위까지」를 설치 앱 창에서도 같게 만든다.
- 데스크톱 앱 배치(`src/styles/desktop.css`)는 `html.pgl-desktop` 아래에서만 돈다. 이 파일에는 이미 다음이 있다.
  - 위 메뉴 줄을 창 단추 옆으로 비키는 규칙(`--pgl-tb-left` · `--pgl-tb-right`)
  - 빈 곳을 끄는 띠(`body::before` · `app-region: drag`)
  - 설정 ✕ · 로그인 · 메신저 열 · 작업실 머리줄의 비킴

## Goals / Non-Goals

**Goals:**
- Chrome · Edge 설치 앱 창에서 제목 줄을 숨기면(Window Controls Overlay), 앱 배경이 창 맨 위까지 깔리고 위 메뉴 줄이 Chrome 단추를 비켜 같은 줄에 놓인다. 빈 곳을 끌어 창을 옮긴다. 데스크톱 앱의 배치 규칙을 그대로 쓴다.
- 창이 좁아 위 메뉴 줄이 단추 사이에 안 들어가면 단추 아래로 내린다. 배경은 단추 밑까지 깐다.
- 창의 색(theme-color)은 화면 맨 위에 보이는 색이다. 제목 줄을 숨기지 않았거나 이 방식을 모르는 브라우저에서도 제목 줄이 배경과 이어져 보인다.
- 데스크톱 앱(일렉트론)과 보통 브라우저 탭의 배치는 그대로 둔다.

**Non-Goals:**
- 제목 줄을 숨기도록 화면 안에서 안내하는 카드. Chrome 은 이 선택을 사람에게 맡긴다. 앱이 대신 켤 수 있는 API 는 없다.
- 일렉트론 창의 색이나 배치를 바꾸는 일. 일렉트론은 theme-color 를 쓰지 않는다.
- 사진 배경의 맨 위를 화소 단위로 재는 일. 사진은 다른 출처의 그림이라 화소를 읽을 수 없다. 대표 색과 막(scrim)으로 근사한다.
- 브라우저 탭의 Chrome 탭 줄 색. 데스크톱 Chrome 탭은 theme-color 를 쓰지 않는다.

## Decisions

### 1. 매니페스트에 `display_override: ["window-controls-overlay"]`, 켜는 것은 사람이 Chrome 의 ˄ 로 한 번

매니페스트에 표시 방식 우선순위 `window-controls-overlay` 를 넣는다. 이 방식을 모르는 브라우저와 모바일은 `display: standalone` 을 쓴다. Chrome 은 이 값을 본 설치 앱의 제목 줄에 「제목 표시줄 숨기기」(˄)를 둔다. 처음 상태는 제목 줄이 보이는 쪽이다(Chromium Intent to Ship: 「opens by default in standalone mode with a full width title bar, the user can toggle」). 한 번 누르면 Chrome 이 그 앱에 대해 기억한다. 이미 설치한 창은 Chrome 이 매니페스트 바뀜을 다시 읽은 뒤(앱을 열 때, 하루 한 번 정도) ˄ 가 생긴다.

**선택하지 않은 안:** `display: "fullscreen"` — 신호등과 ⋮ 까지 사라지고 창을 옮기거나 닫을 수 없다. / `minimal-ui` — 제목 줄이 오히려 커진다. / 화면 안 안내 카드 — 매니페스트를 아직 다시 읽지 않은 창에서는 없는 단추를 가리키게 된다. 그래서 이번에는 넣지 않고 보고에서 사람에게 알린다.

### 2. 데스크톱 앱의 배치 규칙을 같이 쓴다 — `html:is(.pgl-desktop, .pgl-wco)`

`src/appWindow.js` 의 `watchWindowControls` 는 `navigator.windowControlsOverlay` 가 보일 때만 `<html>` 에 다음을 붙인다.
- `pgl-wco`
- 단추가 있는 쪽 표시 `pgl-wco-l` · `pgl-wco-r`
- 단추 자리 값 `--pgl-tb-left` · `--pgl-tb-right` · `--pgl-tb-h`. 값은 `getTitlebarAreaRect()` 의 빈 곳 x · 너비 · 높이로 정한다.

다음 때마다 다시 정하고, 한 프레임에 한 번만 한다.
- `geometrychange`
- `resize` — 제목 줄을 숨기거나 보이면 창 높이가 바뀐다.

`desktop.css` 의 공통 규칙은 선택자만 `html:is(.pgl-desktop, .pgl-wco)` 로 넓혔다. 비키기 · 끄는 띠 · 설정 ✕ · 언어 바꾸기 · 작업실 머리줄이 여기 든다. `:is()` 의 우선순위는 그 안의 클래스 하나와 같아서, 데스크톱 앱 쪽 규칙의 우선순위는 그대로다. 운영체제마다 다른 규칙(`pgl-os-darwin` 의 로그인 52px · 메신저 열 44px)은 데스크톱 앱 것으로 두었다. 설치 앱에는 「단추가 있는 쪽」으로 같은 값을 새로 썼다. Chrome 은 맥에서 양쪽에 단추를 두기 때문이다.

데스크톱 앱에는 `html.pgl-desktop` 이 있다. 이때 이 감시는 아무것도 하지 않는다. 일렉트론의 Windows `titleBarOverlay` 도 `visible` 을 말하지만, 자리는 preload 가 준다.

**선택하지 않은 안:** CSS `env(titlebar-area-*)` 만으로 — DevTools 흉내(시험)는 JS API 를 바꾸지 않는다. 또 「단추가 있는 쪽」 · 「좁음」 판단에는 JS 가 필요하다. 값은 JS 에서 한 군데로 읽는다. / 설치 앱 전용 CSS 를 따로 — 데스크톱 앱과 같은 일을 두 벌로 고치게 된다.

### 3. 안 들어가면 화면을 단추 아래로 내린다(stack) — 휴대폰 배치 300px · 넓은 배치는 실제 자리로

맥 Chrome 의 단추는 왼쪽 86px, 오른쪽 117px(확장 아이콘이 있으면 200px 안팎)이다. 데스크톱 앱보다 넓다. 둘 중 하나면 `pgl-wco-stack` 을 붙인다.
- 휴대폰 배치(760px 이하)에서 빈 곳이 `MIN_ROW` 300px 보다 좁다. 둥근 단추 둘과, 탭 두 개가 보이는 알약 164px 가 들어가야 한다.
- 넓은 배치에서 가운데 알약이 Home 단추나 오른쪽 묶음과 8px 안으로 가까워진다(`rowFits`). 알약의 가로 위치(`--chat-center`)는 비킴과 상관없다. 그래서 같은 측정으로 비킴과 stack 사이를 오가며 흔들리지 않는다.

stack 에서는 다음과 같이 한다.
- `.stage > .page` 를 단추 높이만큼 내린다. 하늘 캔버스는 `.stage` 에 그대로 있어 단추 밑까지 깔린다.
- 비킴 값은 0 으로 둔다.
- 끄는 띠는 단추 띠 높이로 줄인다.
- 메신저 열은 단추 아래에서 시작한다.

위 메뉴 줄의 내용은 화면 이동이나, 옆에 문서 · Home 을 여는 일로 바뀐다. 그래서 오버레이가 켜져 있는 동안 0.8초마다 다시 잰다(측정 셋).

**선택하지 않은 안:** 데스크톱 앱처럼 좁아도 비키기만 — 520px · 오른쪽 200px 에서 알약이 98px 가 되어 탭 하나도 다 보이지 않았다(화면 확인). / 넓은 배치는 그대로 두기 — 900px · 오른쪽 200px 에서 알약과 「메시지」가 겹쳤다(화면 확인). / 알약을 빈 곳 가운데로 옮기기 — 900px 에서는 여전히 겹친다.

### 4. 창의 색 = 화면 맨 위의 색, 하늘은 캔버스가 그린 맨 위 띠를 잰다

`topColor` 는 다음 순서로 고른다.
- 사진: 대표 색 위에 그 테마의 맨 위 막(어두움 rgba(6 8 18 / .58), 밝음 rgba(248 249 252 / .5))을 씌운 색
- 단색: `shownColor`(테마가 막을 씌운 색)
- 하늘: 표본

로그인 전 · 공개 화면은 하늘이다. App.vue 의 `photoHere` 와 같은 조건이다.

하늘 표본은 이렇게 잰다.
- `SkyCanvas` 가 그린 직후 1초에 한 번 `readPixels` 로 맨 위 40 CSS px 띠를 읽는다.
- 캔버스는 1.08배로 보여 위 3.7% 는 화면 밖이므로, 그만큼 빼고 읽는다.
- 단추가 놓이는 양 끝 12% 의 평균을 쓴다. 가운데의 해 · 달은 뺀다.
- `stores/sky.js` 의 `top` 에 넣되, 채널마다 3 보다 크게 달라질 때만 넣는다.

처음에는 표본이 없다. 그때는 데스크톱 앱과 같은 테마별 하늘 맨 위 값(#0a0f24 · #4670ad)을 쓴다.

**선택하지 않은 안:** 하늘의 zenith 값(계산) — 셰이더의 구름 · 밤 바닥 · 비네트 때문에 화면 맨 위와 달랐다. 어두운 하늘에서 화면은 #1b2139 인데 zenith 는 #0a0f24 였다(probe 측정). / 고정 #0a0f24 유지 — 사용자가 본 남색 띠 그대로다. / 테마별 고정 두 색 — 단색 · 사진 배경과 어긋난다.

### 5. 지난 색을 기억해 첫 화면 전에 쓴다

`setThemeColor` 는 바뀐 색을 `localStorage['pgl-window-color']` 에 둔다. `main.js` 의 `restoreThemeColor()` 는 앱을 마운트하기 전에 그 색을 메타에 넣는다. `index.html` 의 기본값 #0a0f24 와 매니페스트의 `theme_color` · `background_color` 는 그대로 둔다. 처음 설치할 때의 시작 화면과 기억이 없는 첫 실행에만 쓰인다.

**선택하지 않은 안:** `index.html` 에 인라인 스크립트 — 첫 칠하기가 조금 빨라질 뿐이다. 반면 CSP · nginx `sub_filter` 쪽 확인이 늘어난다.

### 6. 일렉트론 · 브라우저 탭은 배치를 바꾸지 않는다, 색만 따른다

일렉트론에서는 감시가 물러난다. theme-color 는 일렉트론이 쓰지 않는다. 보통 브라우저 탭에서는 오버레이가 보이지 않으니 표시가 붙지 않는다. theme-color 가 화면 맨 위 색을 따르는 것은 탭에서도 같다. 휴대폰 Chrome 주소 막대 · iOS 상태 표시줄 · Safari 탭 막대가 화면과 이어진다. 바뀌는 것은 이것뿐이고, 의도한 쪽이다.

## 그림

### 구조

```mermaid
classDiagram
  class Manifest["public/manifest.webmanifest"] {
    <<config>>
    display standalone
    display_override window-controls-overlay
    theme_color #0a0f24
  }
  class AppWindow["src/appWindow.js"] {
    <<module>>
    +overlayInsets(rect, width) insets
    +rowFits(row, insets, width) bool
    +rowOf(document) row
    +watchWindowControls(window) stop
    +topColor(solid, photo, sky, theme) hex
    +windowColorOf(me, route, bg, sky) hex
    +averageColumns(pixels, width, ranges) hex
    +setThemeColor(hex) bool
    +restoreThemeColor() bool
  }
  class DesktopCss["src/styles/desktop.css"] {
    <<stylesheet>>
    html.pgl-desktop 또는 .pgl-wco 공통 비키기 · 끄는 띠
    html.pgl-wco-l · -r 로그인 · 메신저 열
    html.pgl-wco-stack 화면 내리기
  }
  class SkyStore["src/stores/sky.js"] {
    <<store>>
    top hex
    +setTop(hex)
  }
  class SkyCanvas["src/sky/SkyCanvas.vue"] {
    <<component>>
    -sampleTop(ts)
  }
  class BgStore["src/stores/background.js"] {
    <<store>>
    photo
    color
  }
  class Main["src/main.js"] {
    <<module>>
    restoreThemeColor · watchWindowControls 시작
    windowColorOf 감시 → setThemeColor
  }
  class Preload["desktop/src/preload.js"] {
    <<electron>>
    html.pgl-desktop
    --pgl-tb-left · --pgl-tb-right
  }
  Main --> AppWindow : 시작 · 색 감시
  SkyCanvas --> SkyStore : 맨 위 띠 표본(1초)
  AppWindow ..> SkyStore : top · isDay 읽음
  AppWindow ..> BgStore : photo · color 읽음
  AppWindow --> DesktopCss : html 표시 · 자리 값
  Preload --> DesktopCss : html 표시 · 자리 값(일렉트론)
  AppWindow ..> Preload : pgl-desktop 이면 물러남
  Manifest ..> AppWindow : Chrome 이 오버레이를 켬
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant C as Chrome 설치 앱 창
  participant W as appWindow.js
  participant D as desktop.css
  participant S as SkyCanvas · stores
  C->>W: 앱 시작(main.js)
  W->>C: theme-color = 기억한 색(restoreThemeColor)
  P->>C: 제목 줄의 ˄ (제목 표시줄 숨기기)
  C->>W: geometrychange · resize (visible, 빈 곳 rect)
  alt 데스크톱 앱(html.pgl-desktop)
    W-->>W: 아무것도 하지 않음(preload 의 자리)
  else 오버레이가 보임
    W->>W: overlayInsets · rowOf · rowFits
    alt 단추 사이에 들어감
      W->>D: html.pgl-wco(-l · -r), --pgl-tb-left · -right · -h
      D-->>P: 위 메뉴 줄이 단추를 비켜 같은 줄, 빈 곳 = 끄는 띠
    else 좁거나 겹침
      W->>D: html.pgl-wco-stack, 비킴 0
      D-->>P: 화면이 단추 아래로, 하늘은 맨 위까지, 단추 띠 = 끄는 띠
    end
    loop 0.8초마다(오버레이가 켜진 동안)
      W->>W: 다시 잼(화면 이동 · 문서 · Home)
    end
  else 오버레이가 안 보임(제목 줄을 다시 보임 · 전체 화면 · 탭)
    W->>D: 표시 · 자리 값을 모두 뺌
  end
  loop 1초마다
    S->>S: 하늘 맨 위 띠 표본 → sky.top(채널 3 넘게 바뀔 때만)
  end
  S->>W: windowColorOf(사진 · 단색 · 하늘)
  W->>C: theme-color(바뀔 때만) + 기억
  C-->>P: 제목 줄 · 단추 밑 바탕이 화면 맨 위 색
```

### 배포

배포 변화 없음. 브라우저 화면(정적 빌드)과 매니페스트만 바뀐다. 서버 · 데이터베이스 · 데스크톱 앱 빌드는 그대로다.

## 여러 사용자 · 여러 대일 때

상태는 모두 그 기기의 브라우저 안에 있다.
- `<html>` 표시
- `localStorage['pgl-window-color']`
- 하늘 표본

서버에 남는 것은 없다. 배경 선택은 원래대로 `pro_profile.background` 에 있고, 이번 변경에서 바뀌지 않았다. 같은 사람이 여러 기기를 쓰면 각 기기가 자기 화면 맨 위의 색을 잰다. 0.8초 측정과 1초 표본은 그 창 하나의 일이다. 표본은 2px 띠 하나를 `readPixels` 로 읽고, 측정은 요소 셋의 `getBoundingClientRect` 다. 탭이 가려지면 rAF 가 멈추고 표본도 멈춘다.

## Risks / Trade-offs

- [사람이 ˄ 를 눌러야 켜진다] → Chrome 이 정한 방식이다. 보고에서 사람에게 알리고, 켜지 않아도 결정 4로 제목 줄이 화면 맨 위 색이 된다.
- [이미 설치한 창은 Chrome 이 매니페스트를 다시 읽어야 ˄ 가 생긴다] → 앱을 다시 열면 보통 하루 안에 읽는다. 급하면 앱을 지우고 다시 설치한다.
- [실제 맥 Chrome 의 단추 크기 · 바탕은 시험에서 흉내 낸 것] → 자리는 브라우저가 알려 주는 `getTitlebarAreaRect()` 로 정한다. 고정값을 쓰지 않으므로 다른 크기여도 맞는다. 흉내는 DevTools 가 그리는 맥 모양(86 · 117 · 40)이다.
- [밝은 하늘에서는 단추 밑 바탕과 옆 하늘 사이에 이음매가 조금 보인다] → 한 색으로 두 모서리를 맞추는 한계다. 측정값은 어두움 9~10, 밝음 29~33(255 중)이다. 단색 · 사진 배경은 이음매가 없거나 근사값이다.
- [넓은 배치에서 겹침 판단은 0.8초마다 잰다] → 문서를 열어 알약이 옮겨 가면 1초 안에 내려간다. 그동안 잠깐 겹칠 수 있다.
- [stack 에서 `position: fixed` 인 시트(미디어 보기 등)의 맨 위 단추] → `.page` 를 내려도 고정 위치 요소는 그대로다. 미디어 보기의 ✕ 는 Chrome 단추와 겹칠 수 있다. 일렉트론 Windows 에서도 같은 자리이며, 남은 일로 둔다.

## 결과

- 제목 줄을 숨긴 설치 앱 창에서는 하늘 · 단색 · 사진이 창 맨 위까지 깔린다. 위 메뉴 줄은 신호등과 ⋮ 를 비켜 같은 줄에 놓이고, 빈 곳을 끌어 창을 옮긴다.
- 좁은 창(390 · 520)과 겹치는 넓은 창(900 · 오른쪽 200)은 단추 아래로 내린다.
- 창의 색은 화면 맨 위의 색이다. 단색 세이지에서 이음매 차이는 3 이하다.
- 시험:
  - 단위 `server/test/appWindow.test.js` U-AW-01~13
  - Playwright `e2e/tests/feature/app-window.spec.js` F-AW-01~10
  - 일렉트론 회귀 `e2e/tests/desktop/desktop.spec.js` D-01~04 · D-11
- 화면 증거: `openspec/changes/app-window-full-background/e2e/results/`
- 지켜볼 것: 실제 맥 Chrome 에서 ˄ 를 누른 뒤의 단추 폭(확장 아이콘 수), 밝은 하늘의 이음매.
