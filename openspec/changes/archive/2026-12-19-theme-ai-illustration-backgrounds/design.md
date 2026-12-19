# ADR: 배경 일러스트는 앱이 코드로 그린 낮 · 밤 한 쌍이고, 사진 층 · 가림막 · 배경 선택 저장을 그대로 쓴다

- 상태: 채택 · 2026-12-19
- 결정 기록: 작업 보드의 위임 판단(PO 요청 — proposal 승인 생략, 곧바로 구현)
- 스펙: `openspec/specs/daily-background` 「Lite 에 들어 있는 일러스트를 배경으로 고를 수 있다」 · 「일러스트는 테마의 그림으로 보이고, 그 위의 글은 WCAG AA 로 읽힌다」 · 「회사 관리자는 인터넷 배경 사진을 끌 수 있다」(고침), `openspec/specs/installed-app-window` 「창의 색은 화면 맨 위의 색을 따른다」(고침)
- 설계 노트: `docs/daily-background/design.md`(사진 · 단색 — 같은 저장 · 그리기 위에 얹음)
- PR: uengine-oss/process-gpt-lite (feat/theme-ai-illustration-backgrounds)
- 작업 보드: change `lite/theme-ai-illustration-backgrounds`(대시보드 피드백 · lite/office-touch-text-select 에서 옮김)

## Context

사용자는 office-touch-text-select 구현 설명 영상(https://youtu.be/9bAs1V7xc2I, 일부 공개)의 배경을 「아마 그려넣은듯한 일러스트」, 「ai로 그려넣은 이미지」로 보고, 그 그림을 테마에서 고르게 해 달라고 했다(proposal). 먼저 그 그림이 무엇인지 확인했다.

| 확인한 것 | 결과 |
|---|---|
| 영상 장면 | 일부 공개 영상 두 편을 `yt-dlp` 로 받아 10초 · 8초 간격으로 장면을 뽑았다. 구현 설명 영상은 대부분 흰 슬라이드이고, 시험 사진을 확대한 장면의 둘레에 짙은 남색 하늘과 별이 보인다. 데모(GaQJ5OPsPHE)에는 Lite 화면 전체가 나온다. 별이 뜬 밤하늘 아래 두 겹의 어두운 산이 있고, 오른쪽 아래 구석에 출처 「Night over the ridge · Jiho Kang · CC0 · Wikimedia Commons」가 보인다. |
| 그 출처 | 지어낸 것이다. office-touch 의 record.md 「## 영상」에 「대역: 배경 사진 사이트(지어낸 밤 SVG)」라고 적혀 있다. 시험의 세계 `e2e/lib/docScroll.js` 가 Wikimedia Commons 를 흉내 낸 가짜 사진 사이트를 127.0.0.1 에 띄우고, 사진 한 장을 요청받으면 `nightPhoto(w, h)` 가 그린 SVG 를 돌려준다. 그 사진을 사람의 배경으로 저장하면서 제목 · 작가 · 라이선스도 지어 붙였다. |
| 만든 방법 | 이미지 생성 모델이 아니다. 코딩 에이전트가 시험 코드로 쓴 SVG 다. 남색 그라데이션 하늘(`#070b1d → #26315c`), 격자 규칙(`(i·97) mod w`, `(i·53) mod 0.55h`)으로 놓은 흰 별 140개, 꺾은선 산(`#141a30`)과 곡선 산(`#0b0f1f`)으로 되어 있다. 그 위에 Lite 사진 배경의 밤 가림막이 덮여 영상의 색이 되었다. 처음 들어온 커밋은 `1cdd994c`(2026-12-19, doc-panel-scroll-flicker)이다. |
| 라이선스 | 이 저장소의 코드다(Process GPT License — Apache-2.0 + Commons Clause). 외부 모델 · 서비스 · 사진의 약관이 끼어 있지 않다. 「CC0 · Wikimedia Commons」라는 출처는 실제가 아니므로 Lite 의 그림에는 붙이지 않는다. |
| 구현 설명 영상 틀 · Lite 배경 사진 기능 | 슬라이드는 흰 바탕이라 그림이 없다. 녹화 때 배경 사진 기능의 길(배경 저장 → 사진 층 → 가림막 → 구석 출처)은 실제 Lite 코드였고, 그림만 대역이었다(서버의 사진 사이트 주소를 가짜 사이트로 돌려 둠). |

이미 있던 배경 기능은 Home 날짜 · 날씨 패널의 「오늘의 배경」이다. 하늘(기본), 그날의 사진(회사 스위치로 끌 수 있음), 단색(12-03)을 고를 수 있다. 선택은 사람마다 하나만 서버에 저장되고, 화면은 사진 · 단색을 하늘 위의 층으로 그린다. 테마(자동 · 낮 · 밤)는 설정 › 시스템 설정에서 고른다.

## Goals / Non-Goals

- Goals: 그 그림을 Lite 배경으로 고를 수 있다. 밝은 테마 · 밤 테마용 그림을 묶어 제공한다. 사람별로 저장하고, 휴대폰 · 밤 테마에서도 글자 대비(WCAG AA)를 지킨다. 기존 테마 · 배경 기능 위에 얹는다. 「테마에서」 고를 수 있다.
- Non-Goals: 사용자가 그림을 직접 생성하는 기능(proposal 범위 밖). 붓 그림 같은 AI 래스터 그림 만들기 — 이 change 에서는 필요하지 않았다. 원하면 결정 1 의 표로 사용자에게 묻고(비용 · 약관 승인), 하기로 하면 새 change 로 한다. 회사가 그림을 올리는 기능.

## Decisions

### 1. 그림은 새로 생성하지 않고, 그 그림과 같은 방식(코드로 그린 SVG)으로 그린다
사용자가 좋다고 한 그림 자체가 코드로 그린 SVG 였다. 그 그림을 「능선」의 밤 그림으로 옮기고, 같은 방식으로 낮 그림과 세 쌍(바다 · 숲 · 도시)을 더 그렸다. 비용이 없고, 라이선스는 이 저장소의 것이며, 색을 코드가 정하므로 대비를 계산으로 보장할 수 있다.

고르지 않은 안 — 외부 · 로컬 이미지 생성(사용자 승인 필요 — 외부 생성 서비스는 비용과 약관 때문에 먼저 묻는 원칙). 붓 그림 같은 래스터 그림을 원하면 쓸 방법이다(가격은 2026-12-19 공개 자료 기준, 쓰기 전에 다시 확인).

| 방법 | 비용 | 라이선스 · 약관 | 메모 |
|---|---|---|---|
| 지금처럼 코드로 그린 SVG 를 더 그림 | 없음 | 이 저장소의 코드 | 평평한 그림체만 된다. 대비를 계산으로 보장한다(가장 안전함). |
| 이 맥에서 FLUX.1 [schnell] 로 생성 | 전기료 · 시간(한 장에 수십 초 ~ 몇 분) | 모델 · 출력 모두 Apache-2.0(상업 사용 가능) | 모델 파일을 받아야 한다(20GB 남짓). 낮 · 밤 쌍을 맞추기 어렵다. 그림마다 화소 대비를 재고 가림막을 맞춰야 한다. |
| OpenAI 이미지 API(gpt-image 계열) | 1024×1024 한 장 약 $0.01 ~ $0.17(품질별, gpt-image-1 공식 값 · 2026-10 종료, 후속 모델 값은 다시 확인) | 출력의 권리는 사용자에게 넘어온다(OpenAI 약관) | 결제 · 키 승인이 필요하다. |
| Higgsfield 등 생성 서비스 | 요금제별 | 서비스 약관마다 다름 | 먼저 묻는다. |

그 밖에 고르지 않은 안: 영상 장면을 잘라 PNG 로 넣기 — 가림막이 이미 덮인 색이고, 해상도가 영상 크기에 묶이며, 낮 그림이 없다.

### 2. 일러스트는 낮 그림 · 밤 그림 한 쌍이고, 테마가 둘 가운데 하나를 고른다
요청이 「밝은 · 밤 테마용으로 묶어」다. 쌍으로 두면 「자동」 테마는 하늘처럼 해를 따라 그림을 바꾸고, 사용자가 테마를 바꿔도 고른 그림은 그대로다. 일러스트는 테마를 정하지 않는다.

고르지 않은 안 — 한 장짜리 그림이 테마를 정한다(단색의 「자동」처럼). 밤 테마를 고른 사람이 낮 그림을 고르면 그림에 덧씌우기를 해 망가지거나, 사람이 고른 테마가 바뀐다. 쌍이면 둘 다 생기지 않는다.

### 3. 그림은 브라우저가 창 모양에 맞춰 그리고, 사진 층 · 가림막을 그대로 쓴다
- 브라우저가 SVG 를 그려 `data:` 주소로 `<img>` 에 넣는다. 서버 · CDN · 파일은 없고, 인터넷에서 받는 것도 없다. 그림 하나는 1~15KB 의 글이다.
- 넓은 창(가로 ÷ 세로 ≥ 0.8)에는 3:2(1920×1280 — 영상의 그림과 같은 비율), 좁고 긴 창에는 세로(1080×1920), 칸에는 184×124 로 따로 그려 덮는다. 같은 크기는 한 번만 그린다. 별 · 반딧불의 개수는 넓이에 비례하고, 크기는 화소 단위 그대로다.
- 배경 층(`PhotoBackdrop`)의 사진 층 하나로 그린다. 다 그려진 뒤 1.2초 동안 나타나고, 사진과 같은 가림막을 깐다. 다 들어오면 하늘은 숨는다. 창 모양만 바뀌면 같은 층에서 그림만 바꾸고, 테마가 바뀌면(해가 짐) 새 층이 위에 나타난다. 구석 출처는 없다.
- 창의 색(설치 앱 · 데스크톱 앱)은 그 그림의 맨 위 색을 「색이 있는 사진」으로 넘겨 사진과 같은 규칙으로 정한다.

고르지 않은 안 — `public/` 에 SVG 파일로 둔다: 창 모양마다 파일이 따로 있어야 하고, 시험이 색을 읽으려면 파일을 따로 읽어야 한다. 넓은 그림 하나를 휴대폰에서 잘라 쓴다: 산이 화면을 덮는다(세로 화면에 3:2 의 가운데 약 26%). 가림막 없이 그린다: 영상의 모습이 가림막을 덮은 모습이었고, 위 막대 · 입력창 둘레를 짙게 하는 규칙도 사진과 같아야 한다.

### 4. 글자 대비는 그림의 색을 정할 때 계산으로 보장하고, 화면 화소로 다시 잰다
그림이 쓰는 모든 색이 가림막이 가장 옅은 곳(밤 34% · 낮 20%)에서도 테마 글자와 4.5:1 이상, 유리 패널 글과 7:1 이상이 되게 색을 골랐다. 그라데이션은 5%마다 보고, 반투명한 점은 그보다 먼저 그려진 모든 색 위에, 그 위에 한 번 더 겹쳐 본다. 시험이 SVG 글에서 색을 직접 읽는다(U-ART-02). 화면에서도 글을 감추고 배경의 모든 화소를 잰다(F-ART-01~04).
- 영상의 별을 그대로 쓰면 가림막을 지나도 3.0:1 이다. 그래서 「능선」 밤 그림의 가장 밝은 별만 0.79 → 0.55 로 흐리게 했다(4.66:1). 나머지(하늘 · 산의 색과 모양, 별의 자리 · 크기)는 영상의 그림과 같다(U-ART-04 가 `docScroll.js` 의 함수를 읽어 견준다).
- 처음 그린 숲의 반딧불은 서로 겹칠 수 있었다(두 겹이면 4.19:1). 격자 칸마다 하나씩 두어 겹치지 않게 하고 달을 조금 어둡게 했다.

고르지 않은 안 — 사진처럼 가림막에만 맡긴다: 사진은 무엇이 올지 몰라 그렇게 하지만, 일러스트는 색을 우리가 정하므로 계산으로 보장할 수 있다. 영상의 별을 그대로 둔다: 화면 제목이 별 위에 놓이면 AA 에 못 미친다.

### 5. 선택은 사진 · 단색과 같은 한 칸에 이름으로 저장하고, 서버는 이름만 안다
`PUT /api/background {illustration}` 으로 사진 · 단색과 같은 사람별 배경 칸에 `{illustration, at}` 을 저장한다(새 SQL 없음). 서버는 자기 이름 목록에 있는 이름만 받고, 다른 값이나 색 · 사진과 함께 온 요청은 400 으로 거절한다. 단색처럼 바꿀 때까지 두고, 회사의 「인터넷 배경 사진」 스위치와 상관없다(인터넷에서 아무것도 받지 않음). 저장 순서(한 번에 하나 · 가장 새 선택만 기다림 · 실패하면 서버가 확인한 선택으로)는 단색 때 만든 것을 그대로 쓴다.

고르지 않은 안 — 그림 SVG 자체를 저장한다: 화면이 보낸 그림을 서버가 믿어야 하고(스크립트 · 바깥 주소), 판이 바뀌어도 옛 그림이 남는다. 브라우저 저장소에 둔다: 기기마다 값이 달라진다. 스위치가 일러스트도 끈다: 스위치는 사진 사이트에 묻는 것을 끄는 것이다.

### 6. 고르는 곳은 Home 「오늘의 배경」과 설정 › 시스템 설정 › 테마 아래, 같은 칸 하나
요청이 「테마에서 선택」이다. 테마를 바꾸는 자리 바로 아래 「배경 일러스트」에서 고르고(「하늘로」 단추 포함), 배경을 고르는 기존 자리(Home)에는 사진 띠와 단색 사이에 「일러스트」 줄을 둔다. 칸은 한 컴포넌트로 두 곳이 같이 쓴다. 테마 설명과 관리 화면 설명에 일러스트를 넣었고, 새 문구는 영어 사전에 넣었다.

고르지 않은 안 — 사진 띠 안에 섞기: 사진 띠는 그날의 추천이고 회사 스위치로 사라진다. Home 에만 두기: 테마 설정에서 찾을 수 없다.

## 그림

```mermaid
classDiagram
  class illustrations_js {
    <<module>>
    ILLUSTRATIONS : ridge · coast · forest · city
    SCRIM_LEAST : dark 0.34 · light 0.2
    artSrc(id, theme, size) data URL
    artTop(id, theme) hex
    activeArt(pref) id or null
    sizeFor(w, h) wide or tall
  }
  class background_store {
    <<module>>
    pref : photo · color · illustration
    art() id or null
    pickArt(id)
    enqueue() / settle()
  }
  class IllustrationTiles_vue {
    <<module>>
    backToSky : boolean
  }
  class PhotoBackdrop_vue {
    <<module>>
    layers : photo · solid · art
    want() photo, solid or art
  }
  class appWindow_js {
    <<module>>
    windowColorOf()
    topColor()
  }
  class sky_store {
    <<module>>
    isDay : theme or sun
  }
  class background_route {
    <<service>>
    PUT /api/background
    GET /api/background
  }
  class prefs_js {
    <<module>>
    cleanArt(id)
    artPrefOf()
    activeArt(pref)
  }
  class illustration_ids {
    <<module>>
    ILLUSTRATION_IDS
  }
  class pro_profile {
    <<table>>
    user_id
    background : jsonb
  }
  IllustrationTiles_vue --> background_store : pickArt
  IllustrationTiles_vue --> illustrations_js : tile pictures
  IllustrationTiles_vue --> sky_store : theme
  PhotoBackdrop_vue --> background_store : art
  PhotoBackdrop_vue --> sky_store : theme
  PhotoBackdrop_vue --> illustrations_js : artSrc
  appWindow_js --> illustrations_js : artTop
  background_store --> background_route : PUT illustration
  background_route --> prefs_js
  prefs_js --> illustration_ids
  prefs_js --> pro_profile : savePref
  illustration_ids .. illustrations_js : same names (U-ART-01)
```

```mermaid
sequenceDiagram
  actor P as 사람
  participant T as IllustrationTiles
  participant B as background store
  participant D as PhotoBackdrop
  participant API as PUT /api/background
  participant DB as pro_profile.background
  P->>T: 「능선」 누름
  T->>B: pickArt('ridge')
  B->>B: pref = {illustration:'ridge'} (바로 보임)
  B-->>D: art = 'ridge'
  D->>D: 테마 → 밤 그림, 창 모양 → 넓은 그림<br/>그림 층 + 가림막, 다 들어오면 하늘 숨김
  B->>API: {illustration:'ridge'} (한 번에 하나 · 가장 새 것만 기다림)
  alt 이름이 목록에 있고 다른 값과 함께 오지 않음
    API->>DB: {illustration:'ridge', at}
    API-->>B: 200 {pref}
  else 모르는 이름 · 색이나 사진과 함께 옴
    API-->>B: 400 (저장 안 함)
    B->>B: 서버가 마지막으로 확인한 선택으로 · 한 줄 알림
    B-->>D: 앞의 배경
  else 저장 실패 · 30초 넘게 답 없음
    B->>B: 서버가 마지막으로 확인한 선택으로 · 한 줄 알림
  end
  opt 그 사이 더 누름
    B->>B: 앞의 기다림은 건너뜀, 가장 새 선택만 보냄
  end
```

```mermaid
flowchart TD
  A["보일 배경"] --> B{"사진을 골랐나 (미리 보기 포함)"}
  B -- 예 --> P["사진 층 + 가림막 + 구석 출처"]
  B -- 아니오 --> C{"단색 (색 고르기 창이 움직이는 색 포함)"}
  C -- 예 --> S["단색 층 (테마가 덧씌움)"]
  C -- 아니오 --> D{"이 앱이 아는 일러스트"}
  D -- 아니오 --> K["하늘"]
  D -- 예 --> E["테마: 낮이면 낮 그림, 밤이면 밤 그림 (자동은 해)"]
  E --> F["창 모양: 가로/세로 ≥ 0.8 이면 1920×1280, 아니면 1080×1920"]
  F --> G["그림 층 + 가림막 (출처 없음), 다 나타나면 하늘 숨김"]
```

배포 변화 없음 — 새 서비스 · 파드 · 외부 의존 · 환경 설정 · SQL 이 없다(그림은 브라우저가 그리고, 저장은 기존 배경 칸을 쓴다).

## 여러 사용자 · 여러 대일 때

상태는 한 사람의 배경 칸(사람별 행 하나)뿐이다. 그림은 각 브라우저가 그리므로 서버 · 파드에는 그림도 캐시도 없다. 앱 서버가 여럿이어도, 사람이 많아도 그대로 동작한다. 회사 스위치와 무관하므로 회사마다 다른 설정도 없다. 사람마다 저장 요청은 한 번에 하나다(화면의 저장 줄).

## Risks / Trade-offs

- [그림 코드가 두 벌(영상의 그림 `docScroll.js` 와 앱의 「능선」)] → U-ART-04 가 시험 파일의 함수를 읽어 모양 · 색 · 별 자리를 견준다. 시험의 가짜 사진 사이트는 「사진」을 흉내 내는 것이라 앱 모듈에 기대지 않게 두었다.
- [이름 목록이 화면 · 서버 두 곳, 가림막 값이 JS · CSS 두 곳] → U-ART-01(이름) · U-ART-03(CSS 의 가장 옅은 값)이 같은지 맞춰 본다.
- [평평한 그림체 — 「AI 그림」을 기대한 사람에게는 단순해 보일 수 있음] → 결정 1 의 방법 · 비용 · 라이선스를 보고하고, 래스터 그림도 같은 목록에 넣을 수 있게 했다(그리는 함수 대신 파일 주소 · 화소 대비 시험).
- [가림막 CSS 를 바꾸면 계산의 전제가 바뀜] → U-ART-03 이 실패한다.
- [다른 판의 앱이 저장한 모르는 이름] → 하늘을 보여 주고, 저장된 값은 지우지 않는다(F-ART-07).

## 결과

- 달라진 것: Home 「오늘의 배경」에 「일러스트」 줄, 설정 › 시스템 설정 › 테마 아래 「배경 일러스트」. 네 쌍(능선 · 바다 · 숲 · 도시)의 낮 · 밤 그림. 「능선」 밤 그림이 영상의 그림이다.
- 시험: 단위 U-ART-01~07, 화면 상태 U-ART-11~14, 통합 I-ART-01, 화면 F-ART-01~08(PC 1280 밤 · 낮 · 설정 · 휴대폰 390 · 돌리기 · 자동 테마 · 회사 스위치 · 영어 · 모르는 이름 · 움직임 줄이기). 배경 화소의 가장 낮은 대비 — 밤 능선 5.16 · 낮 바다 9.60 · 밤 숲 6.74 · 휴대폰 밤 도시 6.73 · 자동 숲 낮 8.46 / 밤 6.63. 회귀 F-BG-01~15 통과(자기 스택).
- 지켜볼 것: 실제 휴대폰 · 데스크톱 앱에서의 모습(시험하지 않음), 사용자가 붓 그림 같은 래스터 그림을 원하는지(결정 1).
