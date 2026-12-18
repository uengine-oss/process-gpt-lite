# ADR: 스크롤하는 문서 둘레에 흐림 층을 두지 않고, 보이지 않는 하늘은 그리지 않는다

- 상태: 제안 · 2026-12-19 · 구현 뒤 역으로 씀(갈래 A — 곧바로 구현) · 검수 전
- 결정 기록: 위임 판단(결정 번호 없음 — 사용자 결정이 아니라 녹화 지적을 고치는 구현자의 판단이라 record.md 에 근거를 둠) · [원인 계측과 결정 근거](record.md#원인-계측)
- 스펙: `openspec/specs/office-live-edit` 「채팅 옆 문서 패널은 스크롤하는 동안 계속 보인다」(추가) · `openspec/specs/daily-background` 「보이지 않거나 멈춰도 되는 하늘은 새로 그리지 않는다」(추가) · 「하늘로 돌아가기」(수정) — [변경 요구사항](specs/)
- 설계 노트: 이 문서 · 2026-12-19
- PR: 미개설(검수 요청 때 연다)
- 작업 보드: `lite/doc-panel-scroll-flicker`
- 요청 배경: [2026-12-18 23:31 데스크톱 앱 녹화](proposal.md)

## Context

사용자는 Process GPT Lite 데스크톱 앱(설치판 0.2.13, Electron 45.3.2)의 프로젝트 방 옆에 워드 문서를 열었다. 문서는 「대화와 연결됨」 상태였고, 글꼴 대체 알림이 떠 있었다. 이 문서를 스크롤하자 화면이 심하게 깜빡였다. 사용자 말은 「엄청 껌뻑거리는 현상이 있는데」 · 「와우 거의 쓸 수가 없어요」였다. 화면은 16인치 MacBook Pro 내장 화면(120 Hz)이었고, 배경은 「오늘의 배경」에서 고른 밤 사진이었다.

### 원인 — 무엇을 재서 가렸나

| 후보 | 잰 것 | 결과 |
|---|---|---|
| 패널 · iframe 이 다시 붙거나 다시 불러옴(v-if · key · 연결 문서 다시 불러오기 · 저장 · 폴링) | 스크롤하는 동안 매 프레임(requestAnimationFrame) 패널 요소 · iframe 요소 · iframe 창의 동일성, 패널의 표시 · 보임 · 불투명도 | 바꾸기 전 코드에서도 웹 7,808 · 데스크톱 3,004 프레임 내내 셋 다 같은 것, 숨은 프레임 0 → **아님** |
| 쪽이 튐(편집기가 다시 그려 위치를 잃음) | 매 프레임 상태 줄의 쪽 번호와 스크롤 위치 | 1 → 17 → 3 이 한 쪽씩 순서대로, 둘 이상 뛴 프레임 0 → **아님**. 녹화의 「쪽이 튐」은 빠진 프레임 사이로 본 것 |
| 글꼴 대체로 레이아웃 반복 | 같은 조건(맥에 없는 Calibri · Consolas · Cambria — 편집기가 대체 글꼴 알림)에서 위 두 가지 | 쪽 튐 · 패널 숨음 없음 → **아님** |
| 이음오피스 편집기 안쪽 | 녹화에서 사라진 것의 범위 | 편집기 밖(위 막대)까지 함께 사라짐 → **아님**(이음오피스 저장소 일 없음) |
| **합성(흐림 층)** | 녹화를 60 fps 로 뜯어 영역마다 밝기, 앱 안에서 받은 프레임 | 아래 |

- 녹화: 스크롤한 15초부터 끝까지 992장 가운데 473장(48 %), 1초에 10~47장에서 문서 패널(밝기 240 → 30~50)과 위 막대의 「프로젝트」 알약(250 → 20~35)이 **같은 프레임에** 사라진다. 스크롤하기 전(처음 14초, 840장)에는 2장이다.
- 사라진 프레임에 남은 것은 배경 사진과 가림막, 대화 글, 입력창, 아바타, 사진 출처다. 사라진 것은 문서 패널 전체(머리줄 포함), 패널 뒤 창 전체의 옅은 막, 위 막대의 유리 단추(홈 · 「프로젝트」 · 탭 알약 · 메시지 · 검색)다. 공통점은 `backdrop-filter`(유리)다. 위 막대에서도 유리가 아닌 아바타는 남았다.
- 앱 안에서 받은 프레임(데스크톱 창이 그려 낸 그림 · 웹 화면 캡처)에서는 패널이 빠진 프레임이 바꾸기 전에도 0이었다. Chromium 은 패널을 그려서 넘기고, macOS 화면에 내놓는 단계에서 흐림 층이 빠진다.
- 같은 증상의 보고가 있다. Electron 44 · 45(Chromium 152 · 156) 앱 pingdotgg/t3code #25552 · #29325 · #30759 · #40809 와 Chromium issue 524030512 다. macOS 120 Hz 이상에서 스크롤하는 동안 `backdrop-filter` 층만 한 프레임씩 빠지고 글은 남았다. 창 크기의 큰 흐림을 없애면 멈추거나 크게 줄었고, 60 Hz 로 고정하면 생기지 않았다.

우리 화면에는 이 버그를 부르는 조건이 둘 있었다.
1. **문서 패널이 유리였다.** 패널(`blur(50px)`)이 스크롤하는 문서 iframe 을 감쌌고, 창의 60% 크기였다(1728×998 창에서 928×906). 그 안을 편집기(이음오피스 #fff, ArtCraft #22282f)가 다 칠해 유리는 한 번도 보이지 않았다. 그래도 창 배경을 흐리게 읽는 렌더 패스가 되어 스크롤로 바뀌는 문서를 품었다.
2. **보이지 않는 하늘이 매 프레임 다시 그려졌다.** 하늘은 창 전체 크기의 WebGL 캔버스(`filter: blur(14px)`)다. 사진이 위를 완전히 덮어도 매 프레임 그렸다(데스크톱 앱 3,004 프레임에 3,004번, 웹 7,808에 7,808번). 그래서 창 전체가 매 프레임 바뀐 것으로 잡혀, 위 막대 · 입력창 · 패널의 유리가 모두 매 프레임 흐림을 다시 했다.

## Goals / Non-Goals

- Goals: 스크롤하는 문서를 감싸거나 그 위에 놓인 흐림 층을 없앤다. 덮였거나 멈춰도 되는 하늘은 새로 그리지 않는다. 보이는 모습은 바꾸지 않는다. 웹과 데스크톱 앱이 같은 코드로 고쳐지게 하여 데스크톱 새 판 없이 반영한다.
- Non-Goals: 앱 전체의 유리 디자인을 바꾸지 않는다(위 막대 · 입력창 유리는 사진 위에서 보이는 디자인). 이음오피스 편집기의 렌더링은 건드리지 않는다. Chromium · Electron 자체를 고치거나 판을 올리지 않는다.

## Decisions

### 1. 문서 패널 · 파일 미리 보기 · 문서 위에 뜨는 것에서 유리를 뺀다

채팅 옆 문서 패널과 폴더 화면의 파일 미리 보기는 유리 대신 이전 바탕색(`--regular-solid-bg`)만 쓴다. 안을 편집기가 다 칠하므로 보이는 모습은 같다(둥근 모서리 · 그림자 그대로). 최대화했거나 휴대폰에서 문서 위에 뜨는 대화 다이얼 · 「작업하는 중」 알약 · 답 말풍선도 스크롤하는 문서 바로 위의 흐림 층이라, 유리를 빼고 바탕을 .86~.9 에서 .95~.97 로 올렸다. 휴대폰 시험(F-DS-04)은 바꾸기 전 이 둘(패널 유리 · 다이얼 유리)을 문서 위의 흐림 층으로 잡았다. 시험이 찾기 쉽게 패널 · 미리 보기에 `data-test` 를 붙이고, `.sheet.glass` 로 찾던 기존 시험 7개 파일을 그 이름으로 바꿨다.

**고르지 않은 안**

앱 전체의 유리를 끄는 것은 위 막대 · 입력창처럼 실제로 보이는 유리까지 바꾼다. 조건은 「스크롤하는 문서를 감싸거나 그 위에 놓인 흐림」이고, 그것만 없앴다. 애니메이션 · 전환만 끄는 것은 증상을 숨길 뿐이고 흐림 층은 남는다. 다이얼을 눌러 여는 입력 띠(흐림 + 마스크)는 글을 쓰는 동안만 열리는 디자인이라 남겼다(Risks).

### 2. 하늘은 보이거나 움직임이 보일 때만 새로 그린다

하늘의 상태는 셋이다. `drawing`(그림), `still`(문서 편집기가 열려 있음 — 가진 그림 그대로, 창 크기가 바뀌면 한 번 다시), `covered`(고른 사진 · 단색이 창을 다 덮음 — 그리지 않고 합성에서도 빠지게 숨음)다. 「문서가 열려 있음」은 이음오피스 · ArtCraft 편집기 프레임이 열려 있는 동안 하늘을 붙잡는 것으로 정한다. 그래서 채팅 옆 패널이든 폴더의 파일 미리 보기든 같다. 덮였다가 문서가 열린 채 하늘로 돌아오면 그 자리에서 한 번 그린다(숨은 동안 창 크기가 바뀌었으면 캔버스가 비어 있기 때문이다). 덮개는 사진 · 단색 층을 그리는 쪽이 정한다. 맨 위 층이 보이고 받은 층이 되면, 나타나는 1.2초가 끝난 뒤 덮는다. 움직임 줄이기 설정이면 바로 덮는다. 아니게 되는 순간 곧바로 걷는다. 하늘로 돌아갈 때는 모든 층이 한꺼번에 보이지 않게 되므로, 사진이 흐려지며 빠지는 동안 하늘은 이미 다시 그리고 있다. 다른 사진으로 바꾸는 동안에는 아래 사진이 덮고 있으니 그대로 둔다. 시각을 정한 미리 보기(Home)는 늘 그린다. 창의 색은 사진 · 단색이 있으면 원래 그 색을 쓰므로, 숨은 하늘의 표본은 쓰이지 않는다.

**고르지 않은 안**

하늘을 30 fps 로 낮추면 매 프레임은 아니어도 유리를 다시 계산하는 일이 남는다. 덮였을 때는 그릴 까닭이 없다. 문서가 열려 있을 때 하늘을 숨기면 대화 쪽에 보이던 하늘이 사라져 모습이 바뀐다.

### 3. 데스크톱 앱은 이번에 바꾸지 않는다

고친 것은 모두 서버가 내주는 웹 화면 코드다. 데스크톱 앱은 서버의 화면을 띄우는 창이므로, Lite 를 배포하면 설치된 0.2.13 에도 바로 들어간다. 데스크톱 새 판은 필요 없다.

**고르지 않은 안**

macOS 에서 Chromium 기능 `VSyncAlignedPresentationForScrolling` 을 끄는 스위치. 같은 버그를 Chromium 쪽에서 피한다. 보고된 수치는 손 스크롤 158번에 11번 깜빡이던 것이 126번에 0번이 되었다는 것이다. 그러나 큰 부하에서 목록이 0.1~0.25초씩 비어 보이는 회귀 보고가 있고, 240 Hz 에서는 효과가 없었다는 보고도 있다. 웹(Chrome)에는 쓸 수 없고 새 판 배포가 필요하다. 이 맥에서는 OS 화면을 녹화할 수 없어 효과도 확인할 수 없다. 이번 고침을 반영한 뒤에도 120 Hz 맥에서 깜빡이면 다음 단계로 둔다(record.md 「데스크톱 앱」). Electron 판 올리기는 Chromium 156 에서도 같은 보고가 있어 버전으로 풀리지 않는다.

## 그림

```mermaid
classDiagram
  class App_vue {
    SkyCanvas
    PhotoBackdrop
  }
  class SkyCanvas_vue {
    mode : skyMode(preview, covered, holds > 0)
    hidden : mode == covered
    frame() 그리지 않으면 raf = 0
    resize() still 이면 한 번 draw()
    watch(hidden) 숨음이 풀리고 still 이면 한 번 draw()
  }
  class PhotoBackdrop_vue {
    layers : 사진 · 단색 층
    topShown : topLayer(layers)
    cover : coverWatch(fadeMs, set)
  }
  class skyFrames_js {
    skyMode(preview, covered, still)
    coverWatch(fadeMs, set, timers)
    topLayer(layers)
    covers(layer)
  }
  class stores_sky_js {
    covered : boolean
    holds : number
    setCovered(on)
    hold() → release
  }
  class OfficeEditorFrame_vue {
    onMounted : sky.hold()
  }
  class CraftEditorFrame_vue {
    onMounted : sky.hold()
  }
  class OfficeSheet_vue {
    sheet : 흐림 없음 · data-test office-sheet-panel
  }
  class FilePreview_vue {
    sheet : 흐림 없음 · data-test file-preview-sheet
  }
  class CraftLiveOverlay_vue {
    dial · working · reply : 흐림 없음
    band : 흐림 그대로
  }
  App_vue --> SkyCanvas_vue
  App_vue --> PhotoBackdrop_vue
  App_vue --> OfficeSheet_vue
  OfficeSheet_vue --> CraftLiveOverlay_vue
  OfficeSheet_vue --> OfficeEditorFrame_vue
  FilePreview_vue --> OfficeEditorFrame_vue
  OfficeEditorFrame_vue --> stores_sky_js : hold
  CraftEditorFrame_vue --> stores_sky_js : hold
  SkyCanvas_vue ..> skyFrames_js : skyMode
  PhotoBackdrop_vue ..> skyFrames_js : coverWatch · topLayer · covers
  PhotoBackdrop_vue --> stores_sky_js : setCovered
  SkyCanvas_vue --> stores_sky_js : covered · holds
```

```mermaid
sequenceDiagram
  participant P as 사람
  participant B as PhotoBackdrop
  participant W as coverWatch
  participant S as stores/sky
  participant C as SkyCanvas
  P->>B: 사진을 고름(또는 저장된 사진으로 시작)
  B->>B: 새 층 · 그림을 받으면 shown · loaded
  B->>W: update(covers = true)
  W-->>W: 1.2초(나타나는 동안 하늘은 아래에서 그림)
  W->>S: setCovered(true)
  S->>C: mode = covered → 그리지 않음 · visibility hidden
  P->>P: 옆 문서를 스크롤 — 바뀌는 곳은 문서뿐
  alt 하늘로 돌아감
    P->>B: 「하늘」
    B->>W: update(false) — 모든 층 shown false
    W->>S: setCovered(false) 곧바로
    S->>C: mode = drawing → 다시 보임 · 그림
    opt 문서가 열려 있음(편집기가 hold)
      C->>C: mode = still → 한 번 그려 보이고 멈춤
    end
  else 나타나는 도중에 걷힘 · 사진을 받지 못함
    B->>W: update(false)
    W-->>W: 덮은 적 없음 → 알릴 것 없음(하늘은 계속 그림)
  else 다른 사진으로 바꿈
    B->>W: update(true) — 아래 사진이 계속 덮음
    W-->>W: 그대로 covered
  end
  P->>S: 문서를 엶(편집기 hold, 하늘 배경) → still · 창 크기가 바뀌면 한 번 그림
  P->>S: 문서를 닫음(release) → drawing
```

```mermaid
stateDiagram-v2
  [*] --> drawing
  drawing --> still: 문서를 엶(하늘 배경)
  still --> drawing: 문서를 닫음
  drawing --> covered: 사진 · 단색이 다 들어옴(1.2초 뒤)
  still --> covered: 사진 · 단색이 다 들어옴
  covered --> drawing: 하늘로 돌아감(그 순간) — 문서가 닫혀 있으면
  covered --> still: 하늘로 돌아감 — 문서가 열려 있으면
```

```mermaid
flowchart LR
  subgraph 전[바꾸기 전 — 스크롤하는 한 프레임]
    S1[하늘 WebGL · blur 14px<br/>매 프레임 다시 그림] --> P1[사진 · 가림막]
    P1 --> G1[위 막대 유리 5개<br/>매 프레임 흐림 다시]
    P1 --> V1[패널 유리 blur 50px<br/>창의 60% · 매 프레임 흐림 다시]
    V1 --> D1[문서 iframe 스크롤]
  end
  subgraph 후[바꾼 뒤]
    S2[하늘: covered 숨음 · 그리지 않음] -.-> P2[사진 · 가림막 — 그대로]
    P2 --> G2[위 막대 유리 — 바뀐 것 없음]
    P2 --> V2[패널: 흐림 없음 · 렌더 패스 아님]
    V2 --> D2[문서 iframe 스크롤 — 바뀌는 곳은 여기뿐]
  end
```

배포 변화 없음 — 화면 코드만 바뀐다. 서버 · 작업 파드 · 외부 의존 · 환경 설정은 그대로이고, 데스크톱 앱도 새 판이 필요 없다.

## 여러 사용자 · 여러 대일 때

화면 안의 그리기 규칙만 바뀐다. 서버 · DB · 저장 형식 · API 는 그대로다. 상태(`covered`)는 그 창의 화면 저장소에만 있고 사람마다, 창마다 따로 정해진다. 웹 · 휴대폰 웹 · 데스크톱 앱에 같은 코드가 들어간다. 앱 서버 수나 작업 파드와 상관이 없다.

## Risks / Trade-offs

- macOS 가 실제 화면에 내놓는 프레임은 시험하지 못했다. 이 맥의 시험 프로세스(VS Code 아래)와 설치 앱 모두 화면 기록 권한이 없다(`screencapture` 거부, `getMediaAccessStatus('screen') = denied`). 깜빡임 자체가 사라졌는지는 PO 가 운영 반영 뒤 120 Hz 맥에서 확인한다(tasks 3.6). 남으면 Decision 3 의 스위치가 다음 단계다.
- 위 막대 · 입력창의 유리는 남는다. 사진 · 단색 배경에서는 아래가 바뀌지 않아 스크롤 중 다시 할 일이 없다. 하늘 배경에서 문서를 닫은 상태는 원래대로 하늘이 움직인다.
- 최대화 · 휴대폰에서 다이얼을 눌러 연 입력 띠(흐림 + 마스크)는 그대로다. 글을 쓰면서 문서를 스크롤하는 경우는 시험하지 않았다.
- 문서가 열려 있는 동안 하늘 배경의 밤 · 낮 바뀜과 날씨 변화는 문서를 닫을 때까지 그림에 반영되지 않는다.
- 하늘을 멈추는 기준을 화면(패널)이 아니라 편집기 프레임에 두었다. 편집기를 쓰는 새 화면이 생겨도 따로 할 일이 없다. 대신 편집기가 화면 뒤에 숨은 채 남아 있으면 하늘도 멈춰 있다.

## 결과

- 단위 U-SF-01~04(`server/test/skyFrames.test.js`) 4/4.
- 실제 Lite 화면(웹 Chrome) F-DS-01~05, 이 저장소의 데스크톱 앱 F-DS-10. 자기 스택 · 실제 이음오피스 편집기 · 지어낸 17쪽 표 많은 DOCX(맥에 없는 글꼴)로, 프로젝트 방 옆에 연 문서를 휠로 끝까지 내렸다 올린다. 바꾸기 전(origin/main) 코드는 문서를 감싼 흐림 층(928×906 `blur(50px)`, 휴대폰은 다이얼까지 둘)과 매 프레임 그린 하늘로 실패했다. 바꾼 뒤에는 모두 통과했다. 패널 · 쪽 안정성 결함은 전 · 후 모두 0이다. 수치와 증거는 record.md 「시험」에 있다.
- 같은 휠 560번에 걸린 시간도 줄었다. 데스크톱 앱은 24.7초에서 19.6초, 웹은 화면 캡처를 함께 돌린 상태에서 135초에서 46초였다. 이 값은 계약이 아니라 관찰이다.
