# ADR: 머리줄 검색은 어느 폭에서나 한 컴포넌트의 돋보기 단추 — 넓은 화면에서는 「메시지」와 프로필 사이

- 상태: 구현 · 2026-12-11
- 결정 기록: 따로 없음. proposal 「물을 것」(「메시지」 단추도 아이콘으로?)은 2026-12-11 PO 가 대시보드에서 proposal 을 승인하며 위임 판단 기본값(검색만 바꾸고, 넓은 폭 전부에 적용)으로 정했다(record.md 「승인」).
- 스펙: `openspec/specs/top-tabs` 「머리줄의 검색 단추는 어느 폭에서나 같은 돋보기 단추다」(추가) · 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」(영어 화면의 스크롤 폭 숫자만 바뀜)
- 이전 change: `header-tabs-no-overlap`(2026-12-09, archive). 그 design.md 결정 2 는 「오른쪽 단추를 아이콘만 남기는 B안」을 고르지 않았다. 이번 change 는 그중 검색 단추만, 그리고 폭에 따라 바꾸는 것이 아니라 모든 폭에서 늘 아이콘으로 둔다(아래 결정 1 · 3).
- 작업 보드: change `landscape-search-icon`

## Context

**2026-12-11 검토자(대시보드):** 「검색은 세로모드로 볼때의 ㅡ 모바일에서 ㅡ 나오던 돋보기 버튼으로...」 — 펼친 휴대폰을 가로로 든 화면의 사진. 머리줄 오른쪽에 「메시지」(사람 아이콘 + 글자) · 「검색」(글자 알약) · 프로필이 있다. 사진 속 단추 크기로 환산하면 CSS 폭 약 924px 이다(물리 1848px).

**지금 코드(`components/TopBar.vue`).**

- 휴대폰(창 폭 ≤ 760, `src/viewport.js` `narrow` — `src/leftColumn.js` `isPhone`)에서는 머리줄 왼쪽 둥근 단추가 검색이다. `<button class="home press" aria-label="페이지와 메일 검색">` 안에 `<Icon name="search" :size="22">`. 모양은 Home 단추와 같은 `.home`(48px 원, `--button-bg` 바탕, `--text-primary` 색, 흐림 8px).
- 그보다 넓으면 오른쪽 묶음(`.right`)에 `<button class="pill-btn" aria-label="페이지와 메일 검색">검색</button>` — 전역 `.pill-btn`(높이 48, 좌우 20px 여백, `--thin-bg` 바탕, `--text-secondary` 글자 — 밤 테마에서 흰색 50%).
- 두 단추는 같은 일을 한다(`app.searchOpen = true` → `MainView` 의 `SearchOverlay`). 모양 · 자리 · 코드가 둘로 나뉘어 있다.
- 휴대폰에서 프로젝트 하나(`프로젝트 목록` ≡)나 진행 중인 일 하나(`닫기` ‹)를 연 동안에는 왼쪽 자리를 그 단추가 쓰고, 검색 단추는 없다. 이번 change 는 이것을 바꾸지 않는다(스펙에 예외로 적음 — 검증 A1-3 · B4-2, 시험 F-LSI-05).

**측정(지금 코드, header-tabs-no-overlap 의 F-HTO-00 표 `openspec/specs/top-tabs/e2e/results/hto-measure-after.json`).** 「검색」 알약은 한국어 65.9px, 영어(「Search」) 87.7px 이다. 오른쪽 묶음(메시지 · 검색 · 프로필, 사이 10px)은 한국어 230px, 영어 282px.

## Goals / Non-Goals

**Goals:**
- 휴대폰보다 넓은 모든 폭(펼친 휴대폰 가로 · 태블릿 · PC)에서 검색 단추가 휴대폰 세로와 같은 돋보기 둥근 단추다.
- 두 자리의 검색 단추가 한 컴포넌트다 — 아이콘 · 이름(「페이지와 메일 검색」) · 풀이(「검색」) · 동작이 어긋날 수 없다.
- 머리줄 겹침 규칙(`top-tabs` 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」)과 그 시험(F-HTO-00~07, HTO-U-01~07)을 그대로 지킨다.

**Non-Goals:**
- 「메시지」 단추의 모양(PO 위임 판단: 검색만).
- 검색 창과 검색 결과(`chat-search`).
- 휴대폰 머리줄의 자리(검색은 왼쪽 그대로).

## Decisions

### 1. 검색 단추 컴포넌트 하나(`components/SearchButton.vue`)를 두 자리에서 쓴다

`SearchButton.vue` 는 `<button aria-label="페이지와 메일 검색" title="검색" data-test="topbar-search">` 안에 `<Icon name="search" :size="22">` 하나, 누르면 `app.searchOpen = true`. 모양(48px 원 · `--button-bg` · `--text-primary` · 흐림 8px · 누를 때 줄어듦 `press`)도 컴포넌트가 갖는다 — 지금 휴대폰 단추의 `.home` 모양과 같은 값이다.

- 휴대폰: `TopBar` 왼쪽 자리에 `<SearchButton class="home" />`. (`.home` 은 TopBar 가 Home 단추에 쓰는 모양 규칙이라 휴대폰에서는 컴포넌트의 `.search-btn` 과 함께 붙는다 — 두 규칙의 값이 같아 겹쳐도 모양이 같다. 넓은 화면에서는 `.search-btn` 하나만 붙으므로, 모양을 컴포넌트가 갖는 쪽이 필요하다. 전역 둥근 단추 클래스로 모으는 일은 Home · 메시지 단추까지 바뀌는 범위라 하지 않았다 — 검증 B1-2.) 머리줄 왼쪽 단추를 재는 코드(`topBarFit` 의 `:scope > .home`, 데스크톱 앱 시험의 `header.top button.home`)가 지금처럼 찾는다.
- 넓은 화면: `.right` 안 「메시지」(`TeamLayer`)와 프로필 사이에 `<SearchButton />`. `.home` 클래스를 붙이지 않는다 — 넓은 화면의 `header.top button.home` 은 Home 하나여야 한다(스모크 S-11 · 데스크톱 시험).
- 풀이는 브라우저의 `title` 이다. 머리줄의 「채팅」 탭 풀이(「두 번 누르면 대화 목록」)도 `title` 이고, 영어 화면 번역(`src/i18n/translate.js` — `title` · `aria-label` 을 옮김, 사전에 「검색」 → 「Search」 · 「페이지와 메일 검색」 → 「Search pages and mail」이 이미 있음)이 그대로 옮긴다.

**선택하지 않은 안:**
- 넓은 화면의 `.pill-btn` 에서 글자만 숨기고 CSS 로 원을 만들기 — 모양 정의가 둘로 남아 다시 어긋날 수 있다.
- `TopBar` 안에 같은 `<button>` 을 두 번 쓰고 모양 클래스만 공유 — 이름 · 풀이 · 동작이 두 군데라 같은 이유로 고르지 않았다.

### 2. 「메시지」 단추는 그대로 둔다 (PO 위임 판단)

요청 글이 「…」로 끝나 「메시지」도 아이콘으로 바라는지 확실하지 않았다. proposal 의 기본(검색만)을 PO 가 승인했다. 「메시지」는 읽지 않은 수 배지를 달고 있고, 글자가 있는 유일한 단추로 남는다.

### 3. 폭에 따라 바꾸지 않고 늘 아이콘 — 이전 B안의 걱정은 생기지 않는다

`header-tabs-no-overlap` 결정 2 가 B안(좁을 때만 단추를 아이콘으로)을 고르지 않은 까닭은 (1) 그 폭에서 단추 이름이 사라짐, (2) 글자일 때의 폭을 따로 재 두어야 하는 상태 하나와 경계에서의 깜박임이었다. 이번에는 모든 넓은 폭에서 늘 같은 아이콘이라 (2)가 없다. (1)은 사용자가 휴대폰에서 이미 쓰는 돋보기로 바꾸라는 요청이라 받아들이고, 이름은 `aria-label`, 마우스는 `title` 풀이로 남긴다.

### 4. 오른쪽 묶음이 좁아진다 — 탭 알약 배치 규칙은 그대로, 숫자만 바뀐다

검색 단추가 48px 가 되어 오른쪽 묶음(「메시지」 왼쪽 → 프로필 오른쪽)이 한국어 230 → 211.9px, 영어 282.4 → 242.7px 이 됐다(F-LSI-02 측정 `e2e/results/lsi-02-widths.txt`). `src/topBarFit.js` 의 규칙은 고치지 않았다(주석의 숫자만) — `TopBar` 의 `ResizeObserver` 가 `.right` 를 재므로 단추 사이 공간이 저절로 넓어진다.

| | 고치기 전(「검색」 글자 알약) | 고친 뒤(돋보기) |
|---|---|---|
| 한국어: 스크롤 | 없음 | 없음 |
| 한국어: 가운데 그대로(8px 띄움) | 881px 부터 | 845px 부터 |
| 한국어: 8px 까지만 비킴 | 865~880 | 829~844 |
| 영어: 스크롤 | 761~854 | 761~815 |
| 영어: 가운데 그대로 | 1089px 부터 | 1011px 부터 |
| 영어: 8px 까지만 비킴 | 1073~1088 | 995~1010 |

- 스펙 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」의 F-HTO-00 · HTO-U-02 숫자(영어 761~854 → 761~815)를 고쳤다.
- 단위 시험 `server/test/topBarFit.test.js` 의 측정값(오른쪽 묶음 폭 ko 212 · en 243)을 새로 잰 값으로 바꿨다. 고치기 전 규칙을 계산하는 HTO-U-01 은 그때의 값(ko_before 230 · en_before 282)을 따로 둔다. HTO-U-02 · 04 의 범위가 위 표대로 바뀌었다.

### 5. 대비는 화면 사진의 화소로 잰다

돋보기는 `--text-primary`(밤 `rgb(245 245 247)` · 낮 `rgb(29 29 31)`)로 그리고, 바탕은 Home 과 같은 `--button-bg`(밤 흰색 8% · 낮 검정 5%) 위에 흐린 하늘 배경이다. 배경 그림에 따라 바탕이 달라지므로 계산값이 아니라 Playwright 화면 사진에서 단추 안 선 화소와 바탕 화소의 명암 대비를 재고(WCAG 상대 휘도), 3:1 이상인지 본다. 잰 배경은 처음 설치한 회사의 기본 하늘 그림이다(사람이 고른 다른 배경 그림은 재지 않았다 — Home · 「메시지」 단추와 같은 바탕이라 그 대비도 같이 따라간다). 지금의 「검색」 글자(`--text-secondary`, 50% 투명)보다 진하다.

## 그림

### 구조

```mermaid
classDiagram
  class TopBar["components/TopBar.vue"] {
    <<module>>
    +narrow : 휴대폰 폭
    +measure() 단추 사이 공간
    +watchSizes() ResizeObserver(.right 포함)
  }
  class SearchButton["components/SearchButton.vue"] {
    <<module>>
    +aria-label 페이지와 메일 검색
    +title 검색
    +click() app.searchOpen = true
  }
  class TeamLayer["components/team/TeamLayer.vue"] {
    <<module>>
    +msg-btn 「메시지」(그대로)
  }
  class Icon["components/Icon.vue"] {
    <<module>>
    +search 돋보기 경로
  }
  class SearchOverlay["components/SearchOverlay.vue"] {
    <<module>>
    +입력 칸에 초점 · Esc 로 닫힘
  }
  class topBarFit["src/topBarFit.js"] {
    <<module>>
    +segBounds() · segRoom() (그대로)
  }
  TopBar --> SearchButton : 휴대폰은 왼쪽(class home), 넓으면 .right 안
  TopBar --> TeamLayer : .right 안
  SearchButton --> Icon : search 22px
  SearchButton ..> SearchOverlay : app.searchOpen (MainView 가 그림)
  TopBar --> topBarFit : .right 폭이 줄면 공간이 넓어짐
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant B as SearchButton
  participant A as app 스토어
  participant M as MainView
  participant O as SearchOverlay
  P->>B: 돋보기를 누름(손가락 · 마우스 · Enter)
  B->>A: searchOpen = true
  A-->>M: 반응
  M->>O: 검색 창을 그림
  O->>O: 입력 칸에 초점
  alt Esc · 바깥 누름
    O->>A: searchOpen = false
  else 결과 고름
    O->>A: find(…) · searchOpen = false
  end
```

배포 변화 없음(화면 컴포넌트만 바뀐다).

## 여러 사용자 · 여러 대일 때

화면 안의 모양만 바뀐다. 상태 · 저장 · 서버 · 권한 변화가 없다.

## Risks / Trade-offs

- 넓은 화면에서 「검색」 글자가 사라진다 → 화면 읽기 프로그램 이름과 마우스 풀이로 남긴다. 터치 화면에는 풀이가 없지만 휴대폰 세로에서 이미 같은 단추를 쓴다.
- 오른쪽 묶음이 좁아져 탭 알약이 한국어 829~880px, 영어 816~1088px 에서 예전보다 가운데에 가깝게(영어 816~854 는 스크롤 없이) 놓인다 → 겹침 시험 F-HTO-00(760~1100, 20px 간격 × 한 · 영)을 다시 돌려 확인했다(아래 「결과」).
- 기존 시험이 넓은 화면 검색 단추를 `.right .pill-btn` 으로 찾는다(`e2e/tests/feature/header-tabs.spec.js`) → 새 단추(`[data-test="topbar-search"]`)로 바꿔 겹침 검사에서 빠지지 않게 한다.

## 결과

- 구현: `src/components/SearchButton.vue`(새) · `src/components/TopBar.vue`(두 자리에서 같은 컴포넌트, 넓은 화면의 `.pill-btn` 「검색」 없앰) · `src/topBarFit.js`(주석의 숫자만). 「메시지」 · 검색 창 · 탭 알약 규칙은 그대로.
- 측정(F-LSI-02, `e2e/results/lsi-02-widths.txt`): 9가지 폭 × 한 · 영 모두 48×48 원 · 돋보기 하나 · 글자 없음. 390 · 760 은 머리줄 왼쪽(16px), 761 부터 「메시지」와 프로필 사이(각 10px 간격). 오른쪽 묶음 한국어 211.9px · 영어 242.7px.
- 대비(F-LSI-04, `e2e/results/lsi-04-contrast.txt`): 밤 13.64:1 · 밝은 3.49:1(파란 하늘 배경 위) — 둘 다 3:1 이상, 바탕은 Home 과 같은 `--button-bg`.
- 겹침(F-HTO-00 다시 측정, `e2e/results/hto-measure-after-search-icon.txt`): 760~1100 × 한 · 영에서 겹침 · 가로챔 0. 영어 800 은 스크롤(461/477), 820 부터 스크롤 없음 — 단위 시험의 761~815 와 같다.
- 시험: 단위 25/25(LSI-U-01~02 · HTO-U-01~07 · appWindow · i18n 사전) · Playwright F-LSI-01~05 5/5 · 이웃 34/34(header-tabs F-HTO-00~07 · top-tabs F-NAV-01~04 · search-result-jump F-SRJ-00~07 · left-list-width F-LLT-01~08 · home-dock-width F-HW-01~06) · 스모크 screens 15/15(자체 개발 스택) · `vite build` 통과.
- 시험하지 않은 것: 실제 접는 휴대폰 기기(Chromium 터치 에뮬레이션만), 데스크톱 앱(일렉트론)의 넓은 창 — 휴대폰 폭 자리는 바뀌지 않았고 넓은 화면에서 `header.top button.home` 은 Home 하나 그대로(스모크 S-11).
