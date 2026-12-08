# ADR: 문서 창 머리줄은 실제 너비를 재서 덜 중요한 것부터 줄인다 — 닫기(×)와 이름은 늘 남는다

- 상태: 제안 · 2026-12-08
- 결정 기록: 따로 없음. 오케스트레이터가 맡긴 판단은 아래 결정 1~5에 정리했다.
- 스펙: `openspec/specs/office-live-edit` 「문서 창 머리줄은 어떤 폭에서도 닫기와 이름을 보여 준다」 · `openspec/specs/craft-apps` 「ArtCraft 창의 머리줄도 어떤 폭에서도 닫기와 이름을 보여 준다」
- 설계 노트: 이 문서(2026-12-08 절)
- PR: https://github.com/uengine-oss/process-gpt-lite/pull/239
- 작업 보드: change `office-close-always-visible`

## Context

**2026-12-08** 사용자: 「닫기 버튼이 없다.」 태블릿(가로 화면, CSS 폭 약 1000px)에서 채팅 옆에 PDF를 열었다. 문서 창 머리줄에는 「PDF · ● 연결 끊김 · ○ 대화와 연결됨 · 새 판으로 고쳐요 · ↓ · 공유 · ↑ · 최대화 · 전체 화면」만 보였고, 닫기(×) 단추와 파일 이름은 없었다.

- **창의 폭.** 문서가 채팅 옆에 열리면 창 폭은 `min(960px, 70vw) − 32px`이다. 1000px 화면에서는 668px이다.
- **머리줄의 칸.** `src/components/OfficeEditorFrame.vue`의 `.bar`에는 형식 칸 · 이름 · 저장 배지 · 대화 연결 배지 · 로고 · 내려받기 · 공유 · (가리키기 · 슬라이드 목록) · 리본 · 최대화 · 전체 화면 · 닫기가 한 줄로 있다. 닫기는 맨 끝에 있다.
- **넘친 까닭.** `.tb` · `.badge`가 모두 `flex: none`이라 줄어들지 않고, 창(`.oef`)은 `overflow: hidden`이다. 칸의 너비 합이 창보다 크면 맨 끝의 닫기가 창 밖으로 밀려 잘린다. 줄어들 수 있는 칸은 이름(`min-width: 0`)뿐이라 이름 폭이 먼저 0이 된다.
- **고정 구간 규칙의 한계.** 폭 규칙은 `@container` 520 · 640 · 800 · 960 · 1000뿐이었다. 640~960 구간에서는 저장 배지의 짧은 글(「연결 끊김」), 긴 연결 배지(「대화와 연결됨 · 새 판으로 고쳐요」), 글자가 붙은 「최대화」 · 「전체 화면」이 함께 나온다. 배지 조합마다 길이가 달라 고정된 폭 구간만으로는 넘침을 막을 수 없다. 터치 화면이라 `@media (max-width: 700px)` 로고 규칙도 적용되지 않았다.
- **같은 구조의 다른 창.** `src/components/CraftEditorFrame.vue`(ArtCraft 앱)의 머리줄도 같다. 칸이 모두 `flex: 0 0 auto`이고, 줄이는 규칙은 화면 폭 520px(`@media`)뿐이다. 채팅 옆(1000px 화면에서 608px)에서 「대화와 연결됨」과 「저장 안 됨 · ⌘S 로 저장」이 함께 나오면 닫기가 잘린다. `MediaViewer.vue`의 머리줄은 이름 · 내려받기 · 닫기 셋뿐이고 이름이 `flex: 1; min-width: 0`이라 해당하지 않는다.

## Goals / Non-Goals

**Goals:**
- 닫기는 폭 360~1600 · 어떤 배지 조합에서도 머리줄 안에 보이고 누를 수 있다.
- 이름은 최소 폭(몇 글자 + …)을 확보한다.
- 덜 중요한 것부터 줄인다. 고정 숫자 구간이 아니라 실제 너비를 재서 정하고, 판단 로직은 순수 함수로 분리해 단위 시험을 한다.
- 접힌 단추는 「더 보기(⋯)」에서 그대로 쓸 수 있다. 손가락으로 누르기 쉽고, 바깥을 누르거나 Esc를 누르면 닫힌다.

**Non-Goals:**
- 「연결 끊김」이 왜 떴는지(편집기와 호스트의 연결) — 범위 밖. 시험 중 따로 보이지 않았다.
- 이음오피스 편집기 안쪽(리본 · 미리 보기 패널).
- 배지 문구 자체를 바꾸는 일. 긴 글은 그대로 두고, 짧은 글을 새로 추가한다.

## Decisions

### 1. 판단은 순수 함수 `fitBar`, 측정은 `useBarFit`

- `src/barFit.js`의 `fitBar({ width, gap, fixed, items, more, steps })`는 DOM 없이 판단한다. 머리줄 안쪽 폭, 칸 사이 간격, 항상 표시하는 칸의 너비(형식 칸 · 이름 최소 폭 · 빈 간격 · 닫기), 줄일 수 있는 각 칸의 표시 형태별 너비, 「더 보기」 단추 너비를 받는다. 결과는 각 칸의 표시 형태(`full` · `short` · `dot` · `icon` · `menu` · `hide`)와 「더 보기」에 들어갈 칸 목록이다.
- `src/useBarFit.js`는 실제 머리줄을 잰다. 줄일 수 있는 칸에는 `data-fit="<id>"`가 붙어 있다. 각 칸의 표시 형태 클래스(`fit-…`)를 잠깐 바꿔 너비를 읽고 되돌린다. 같은 동기 호출 안에서 끝나므로 화면에 그려지지 않는다. 다음 시점에 너비를 잰다.
  - 머리줄 폭이 바뀔 때(ResizeObserver)
  - 머리줄 안의 글이나 칸이 바뀔 때(MutationObserver — 배지 글, 단추가 생기거나 사라질 때, 영문 화면의 번역)
  - 글꼴을 모두 불러왔을 때
- 화면에 그린 뒤에도 머리줄이 넘치면(한 픽셀의 측정 오차) 넘친 만큼 폭을 좁혀 다시 판단한다.

**선택하지 않은 안:**
- *숫자 구간을 더 잘게 나누기* — 배지 조합과 번역(영문 화면)마다 길이가 달라 어떤 고정 구간도 모든 경우에 맞지 않는다. 이번 결함의 원인이 바로 이것이다.
- *넘치면 한 단계씩 줄이며 다시 그리기(반복)* — 판단이 DOM에 묶여 단위 시험을 할 수 없고, 넓어질 때 되돌리는 시점이 모호하다.
- *머리줄을 가로로 스크롤* — 닫기가 다시 밖으로 나간다.
- *두 줄로 접기* — 문서에 쓸 높이를 줄이고, 편집기 위 요소들(`.glow` · `.opening` · `.ask-veil` 44px)의 위치가 모두 바뀐다.

### 2. 줄이는 순서

`BAR_STEPS` 순서대로 한 단계에서 칸 하나의 표시 형태만 바꾸고, 폭에 맞으면 멈춘다.

1. 장식: 이음오피스 로고, ArtCraft 앱 이름 배지 → 숨김
2. 배지 글 → 짧은 글: 대화 연결 → 연결 상태(다시 연결 중 · 연결 안 됨) → ArtCraft 「저장 안 됨」 → 저장 배지
3. 대화 연결 배지 → 점만: 대화 연결 → 연결 상태
4. 단추 글자 → 아이콘만: 리본 → 가리키기 → 슬라이드 목록 → 전체 화면 → 최대화 → 공유 → 내려받기
5. 「더 보기(⋯)」로 접기: 전체 화면 → 최대화 → 가리키기 → 리본 → 슬라이드 목록
6. 저장 상태 배지 → 점만: ArtCraft 「저장 안 됨」 → 자동 저장 → 저장 배지

- 브리프의 순서(배지 글 → 짧은 글/점 → 단추 글자 → 더 보기)를 따르되, 저장 상태 배지를 점으로 줄이는 단계는 맨 뒤로 옮겼다. 이유는 두 가지다.
  - 저장 상태는 사용자의 조치가 필요한 정보다. 「연결 끊김」은 누르면 다시 여는 단추이고, 「저장 안 됨」은 저장해야 한다는 뜻이다. 단추의 글자보다 중요하다.
  - 기존 스펙도 저장 상태의 글자 표시를 요구한다. chat-doc-save F-CS-07(휴대폰 390 · 밤 테마)은 「저장 안 됨」 짧은 글이 화면 안에 보이는 것을 시험한다. 저장 배지를 단추 글자보다 먼저 점으로 줄이면 이 시나리오가 깨진다.
  - 그래서 사용자 화면(태블릿 1000)에서는 「연결 끊김」이 글로 남는다. 대화 연결 배지는 점이 되고, 리본만 아이콘이 된다(BF-U-02 · F-OC-01).
- 내려받기와 공유는 「더 보기」로 접지 않는다. 아이콘만으로도 작고, 내려받기의 안내 풍선은 단추 아래에 붙는다.
- 한 단계는 해당 칸의 너비가 지금보다 커지지 않을 때만 적용한다. 짧은 글이 긴 글과 같으면(「저장 안 됨」) 짧은 글로 표시하고 다음 단계로 넘어간다. 휴대폰에서 「저장 안 됨」을 `.t-short`로 표시하는 기존 모양을 유지하기 위해서다. 그래서 창이 좁아질수록 적용한 단계 수는 줄지 않는다(BF-U-04 · BF-U-05).
- 이름은 `min(이름 폭, 80px)`을 항상 확보한다. 남은 공간이 넉넉하면 이름 전체를 보여 준다.

### 3. 닫기는 맨 끝에 두고, 그래도 넘치면 그 위에 그린다

- 닫기와 「더 보기」는 `position: sticky; right: 0`(「더 보기」는 닫기 폭 + 간격만큼 왼쪽)이고 배경이 불투명하다. 측정 오차로 줄이 넘쳐도 아래에 있는 칸만 잘리고, 닫기는 항상 머리줄 안에 남는다.
- 머리줄(`.bar`)에 `overflow: hidden`을 두어 넘친 칸이 창 밖으로 그려지지 않게 한다.

### 4. 「더 보기」 메뉴(`src/components/BarMenu.vue`)

- 머리줄 아래 오른쪽에 뜬다(`.oef` 안, `top: 48px`). 전체 화면일 때도 해당 요소 안에 있어 메뉴가 보인다.
- 줄 높이 44px(손가락 크기), 아이콘 · 이름 · 켜짐 상태(✓)를 표시한다. 항목을 고르면 머리줄 단추와 같은 기능을 실행하고 닫힌다. 전체 화면은 누름 이벤트 안에서 바로 호출한다(사용자 동작 필요).
- 닫히는 시점: 바깥 누르기(문서 위에는 투명한 막을 둔다 — 편집기 iframe 안의 누름 이벤트가 이 페이지로 전달되지 않기 때문), Esc(초점은 ⋯ 단추로 돌아감), 초점이 편집기로 들어갈 때(window blur).
- ↑ ↓ Home End로 항목 간에 초점을 옮긴다(`src/menuKeys.js`). 메뉴가 뜨면 첫 항목에 초점이 간다.
- 문서 창 메뉴는 밝은 고정색(머리줄처럼 밤 테마에서도 밝음), ArtCraft 창 메뉴는 그 머리줄처럼 어둡다.

### 5. 꼴은 CSS 클래스 하나로

- 배지: `.t-long`(긴 글) · 짧은 글 · `i`(점). `fit-short`이면 짧은 글, `fit-dot`이면 22px 원 안의 점만 보인다. 배지의 `title`에는 전체 뜻이 남는다.
- 짧은 글의 자리: 저장 배지는 예전처럼 `.t-short` 칸이다. 이번에 짧은 글을 새로 단 배지(대화 연결 · 다시 연결 · 연결 안 됨 · ArtCraft 대화 연결 · 「저장 안 됨」)는 `data-short` 속성에 두고 `::after { content: attr(data-short) }`로 그린다. 그래서 페이지의 글(textContent)은 예전과 같은 긴 글이다. 배지 글을 그대로 견주는 기존 시험(open-doc-live-edit · open-doc-apply-in-office의 `toHaveText`)이 그대로 통과하고, 영문 화면은 `src/i18n/translate.js`가 번역하는 속성에 `data-short`를 더해 짧은 글도 번역한다. 처음에는 짧은 글도 `.t-short` 칸으로 달았는데, main(#237)을 합친 뒤 F-OAP-02가 「대화와 연결됨 · 새 판으로 고쳐요새 판으로」를 받아 실패해 이렇게 바꿨다.
- 단추: `fit-icon`이면 글자(`.lb`, 내려받기 · 공유의 글 span)를 숨기고 30px 원형으로 그린다. 최대화 · 전체 화면에는 `title`과 아이콘을 붙였다(전체 화면에는 원래 아이콘이 없어 네 모서리 아이콘 `fullscreen` · `fullscreen-exit`를 더했다).
- 내려받기 단추의 「≤640px 컨테이너면 글자 숨김」 규칙은 머리줄 안에서 `fit-full`일 때 덮어쓴다. 표시 여부는 머리줄에서 판단한다.
- 예전 `@container` 640 · 800 · 960 · 1000 규칙과 `@media 700` 로고 규칙은 지웠다. `@container 520`(ArtCraft는 `@media 520`)은 간격 · 여백만 좁힌다.

## 바뀐 파일과 흐름

```mermaid
classDiagram
  class barFit {
    +BAR_STEPS
    +NAME_LEAST = 80
    +fitBar(width, gap, fixed, items, more, steps) Plan
    +formsOf(steps) Map
    +nameLeast(natural, least) number
  }
  class useBarFit {
    +forms ref
    +menu ref
    +nameMin ref
    +fit(id) string
    -measure(bar) Measured
    -update()
  }
  class BarMenu {
    +items
    +anchor
    +dark
    +close()
  }
  class OfficeEditorFrame {
    -bar ref
    -liveWords
    -FOLDED
    -moreItems
  }
  class CraftEditorFrame {
    -bar ref
    -FOLDED
    -moreItems
  }
  class DownloadButton
  class ShareButton
  useBarFit --> barFit : fitBar
  OfficeEditorFrame --> useBarFit
  CraftEditorFrame --> useBarFit
  OfficeEditorFrame --> BarMenu : 접힌 단추
  CraftEditorFrame --> BarMenu : 접힌 단추
  OfficeEditorFrame --> DownloadButton : data-fit=download
  OfficeEditorFrame --> ShareButton : data-fit=share
```

```mermaid
sequenceDiagram
  participant Bar as 머리줄(.bar)
  participant RO as ResizeObserver / MutationObserver
  participant U as useBarFit
  participant F as fitBar(순수)
  participant V as Vue 그리기
  participant M as BarMenu
  RO->>U: 폭이 바뀜 · 배지 글이 바뀜
  U->>Bar: 칸마다 fit-… 클래스를 잠깐 바꿔 너비 읽기
  U->>F: width · gap · fixed · items · more
  F-->>U: forms · menu · fits
  U->>V: forms(칸마다 fit-…) · menu · 이름 최소 폭
  V->>Bar: 클래스 갱신(그리기 전)
  U->>Bar: 그린 뒤 scrollWidth > clientWidth 이면
  U->>F: 넘친 만큼 좁혀 다시
  Note over Bar: 닫기 · 더 보기는 sticky — 넘쳐도 머리줄 안
  Bar->>M: ⋯ 누름 → 접힌 단추 목록
  M-->>Bar: 고름 · Esc · 바깥 누르기 → 닫힘
```

## 새로 정한 것 · 설계와 달라진 것

| 항목 | 정한 것 | 까닭 |
|---|---|---|
| 이름 최소 폭 | 80px(이름이 더 짧으면 그 폭) | 한글 14px 굵은 글 4~5자 + … |
| 대화 연결 배지 짧은 글 | 「연결됨」 · 「새 판으로」 · 「AI 수정 중」 | 점 앞에 한 단계를 더 둔다. 전체 뜻은 `title` |
| 다시 연결 · 연결 안 됨 짧은 글 | 「다시 연결 중」 · 「연결 안 됨」 | 사전에 있던 말을 다시 씀 |
| 자동 저장 배지 | 짧은 글 없이 점만 | 「자동 저장」은 이미 짧다 |
| 내려받기 · 공유 | 「더 보기」로 접지 않음 | 아이콘만으로 30px, 내려받기 안내 풍선이 단추에 붙음 |
| 최대화 · 전체 화면 | 휴대폰 폭에서도 숨기지 않고 자리가 없으면 「더 보기」로 | 예전에는 520px 이하에서 아예 숨겼다. 휴대폰에서도 슬라이드를 전체 화면으로 볼 수 있다 |
| 머리줄 배경 | `#fff`(문서 창) · `#2b323a`(ArtCraft) | sticky 닫기가 덮을 때 밑 칸이 비치지 않게 |

## Risks / Trade-offs

- **[측정 비용]** 측정할 때는 칸 수 × 표시 형태 수(문서 창 약 25번)만큼 레이아웃을 읽는다. `.oef`는 `container-type: inline-size`(레이아웃 범위 제한)라 재계산 범위가 창 안으로 제한된다. 창 너비가 바뀌는 0.25초 동안 프레임마다 한 번씩 잰다.
- **[같은 너비]** 표시 형태별 너비가 같으면 그 단계는 적용하지만 너비는 줄지 않으므로 다음 단계로 간다. 예를 들어 「저장 안 됨」은 짧은 글(같은 글)로 바뀐 뒤 필요하면 점이 된다.
- **[점만 남은 저장 배지]** 모든 단추를 접고도 모자라는 아주 좁은 폭(측정한 배지 조합에서는 없음)에서만 저장 배지가 점만 남는다. 터치 화면에는 `title`이 보이지 않으므로, 눌렀을 때 실행하는 기능(다시 열기)은 그대로 두고 색으로 상태를 알린다. 폭별로 어떻게 줄었는지는 `openspec/specs/office-live-edit/e2e/results/oc-forms.json`에 있다.
- **[다른 가지와 겹침]** PR #237(open-doc-apply-in-office, 12-08 병합 — main 003ea2b7을 이 가지에 합침)은 `OfficeEditorFrame.vue`를 바꾸지 않는다(`OfficeSheet.vue` · `CraftLiveOverlay.vue`만). 머리줄에 새 단추를 더하지 않으므로 줄이는 순서에 넣을 것도 없다. 다만 그 시험 F-OAP-02가 대화 배지의 글을 그대로 견주어, 짧은 글을 `data-short`로 옮겼다(결정 5). 진행 중인 keep-file-name-on-edit은 내려받기 이름을 다룬다. 머리줄의 `DownloadButton` 줄(`data-fit` · `:class`)에서 겹칠 수 있다.
