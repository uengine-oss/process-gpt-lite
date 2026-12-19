# ADR: 링크 색은 테마 토큰의 두 가족과 0 특이성 전역 규칙으로 정하고, 고정 색 면은 자기 가족을 쓴다

- 상태: 채택 · 2026-12-19
- 결정 기록: 따로 번호(D-MMDD-NN)를 받지 않음 — change 보드 위임 판단(PO 요청 · 결함 수정, proposal 승인 생략, 곧바로 구현 → 스펙 · 설계는 구현 뒤에 맞춤). 기준의 예외(링크 4.5:1 · 본문 7:1)는 스펙 델타에 적음
- 스펙: `openspec/specs/markdown-rendering` 「링크 글씨는 테마의 링크 색으로 그리고, 어느 배경 위에서도 4.5:1 이상으로 읽힌다」(추가), `openspec/specs/daily-background` 「단색 위의 글은 …」 · 「일러스트는 테마의 그림으로 보이고 …」(고침 — 유리 위 글 7:1 에 링크 글씨 예외 4.5:1 을 적음)
- PR: uengine-oss/process-gpt-lite (feat/chat-link-contrast-dark)
- 작업 보드: change `lite/chat-link-contrast-dark`(대시보드 · 결함 수정 · 사용자 원문 「링크 글씨가 거의안보인다」)

## Context

2026-12-19 22:58 휴대폰 화면(`request/Screenshot_20261219_225801_Chrome.jpg`)은 밤 테마에 밤하늘 사진 배경을 쓴 프로젝트 채팅이다. 답 표 안의 「RDF 1.1 Primer」 · 「OWL 2 Primer」 · 「SHACL」 같은 링크가 짙은 파랑으로 그려져, 어두운 유리 위에서 거의 보이지 않는다.

링크 색이 어디서 오는지 따라가 본 결과는 다음과 같다.

| 확인한 것 | 결과 |
|---|---|
| Markdown 을 HTML 로 바꾸는 곳 | `src/safeMarkdown.js` 한 곳. 문서 요소만 남기고 `class` · `style` 같은 속성은 지운다(스펙 markdown-rendering — 옳은 동작). 링크에는 `href` · `title` · `target` · `rel` 만 남는다 |
| 답 말풍선의 스타일 | `Message.vue` `.md` 는 문단 · 목록 · 표 · 코드 · 제목만 꾸미고 링크(`a`)는 꾸미지 않는다 |
| 앱 전체 스타일 | `src/styles/base.css` 에 링크 규칙이 없다 → 브라우저 기본값(`-webkit-link` = `#0000ee`, 방문하면 `#551a8b`) |
| 그 결과(실제 화소, 고치기 전) | 밤 테마 · 휴대폰 · 밤하늘 사진: 잉크 `#0000ee` 와 배경 `#3b3b41` 의 대비 1.18:1(F-CLC-01). 밤 테마의 모든 배경에서 1.0~1.86:1(F-CLC-03 — 가장 나쁜 곳은 눈밭 사진 1.0). 낮 테마는 흰 말풍선이라 9.3:1 로 우연히 읽혔다 |
| Markdown 을 그리는 다른 곳 | 아래 표의 14곳. 링크 색을 정한 곳은 `LocalConversation.vue`(`--color-info`) 하나뿐이고, 나머지는 모두 같은 원인이다 |
| 템플릿에 직접 쓴 `<a>` 51개 | 모두 제 색이 있거나(`--color-info` · `--text-*` · 단추 색) `inherit` 다. 새 전역 규칙의 영향을 받지 않는다 |
| 메일 · 메신저 | 메일 카드와 메신저 메시지는 글을 Markdown 으로 그리지 않고 글자 그대로 보여 준다. 따라서 해당 없음. 산출물 · 지식 문서는 폴더 미리 보기(`FileView`)로 열리며, 아래 표에 들어 있다 |

Markdown 을 그리는 곳과 그 면:

| 곳 | 면 | 링크 가족 |
|---|---|---|
| 답 말풍선 · 문서 카드(`Message.vue`), 흘러나오는 답(`ChatColumn.vue`) | 말풍선 유리 `--bubble-agent-bg`, 문서 카드 안쪽 `--cell-bg` | 테마 |
| 「이미 한 요청」의 팀원 답(`RepeatCard.vue`) | 패널 유리 `.glass` + `--field-bg` | 테마 |
| 메신저의 답 공유 카드(`AnswerRefCard.vue`) · 인스턴스 산출물(`InstanceHeader.vue`) · 양식 값(`FormCard.vue`) · 스킬 시트(`SkillSheet.vue`) · 미션 요약(`MissionList.vue`) · 회사 지도(`OntoSkillView.vue` · `OntoTaskPanel.vue`) · 공개 등급 화면(`ContextView.vue`) | 테마 유리와 그 위의 `--cell-bg` · `--field-bg` | 테마 |
| 내 PC 의 CLI 대화(`LocalConversation.vue`) | `--field-bg` | 테마(따로 칠한 `--color-info` 를 지움) |
| 공유 폴더 · 산출물 · 지식의 Markdown 문서 미리 보기(`files/FileView.vue`) | 테마와 상관없이 흰 종이 `#fff` | **밝은 면** |
| 작업실의 어두운 문서 보기(`FileView.vue` `.dark`) | `#1b1d24` | **어두운 면** |
| ArtCraft 라이브 답(`CraftLiveOverlay.vue`) | 테마와 상관없이 어두운 상자 `rgba(34,38,48,.96)` | **어두운 면** |

## Goals / Non-Goals

- Goals: Markdown 링크를 테마 변수로 그린다. 밝은 · 밤 · 하늘 · 사진 · 일러스트 · 단색 배경 어디에서든 WCAG AA 4.5:1 이상이 되게 한다. 방문한 링크 · 마우스 올림 · 키보드 포커스도 같은 기준을 지킨다. 같은 원인이 있는 다른 곳도 함께 고친다. 계산(단위 시험)과 실제 화소(화면 시험) 두 가지로 확인한다.
- Non-Goals: 배경 사진 자체의 밝기 조정(proposal 범위 밖). 유리 · 가림막 토큰은 바꾸지 않는다. 화면이 이미 색을 정한 카드 단추 · 출처 줄 · 알림 링크도 바꾸지 않는다. 메일 본문을 링크로 바꾸는 일도 하지 않는다.

## Decisions

### 1. 링크 토큰은 두 가족이고, 테마는 자기 가족을 `--link` 으로 쓴다

`base.css` 의 `:root` 에 두 가족을 둔다. 어두운 면 가족 `--link-on-dark` · `-visited` · `-hover`(`#C2E1FF` · `#F0D4FF` · `#E3F1FF`)와 밝은 면 가족 `--link-on-light` · `-visited` · `-hover`(`#093E96` · `#5B2A91` · `#062F75`)다. 밤 테마는 `:root` 에서 `--link` · `--link-visited` · `--link-hover` 를 어두운 면 가족으로 잇고, 낮 테마(`:root[data-theme="light"]`)는 밝은 면 가족으로 잇는다.

고르지 않은 안: `--color-info`(`#A1D0FF` / `#005AD7`)를 그대로 쓰는 안. 이 색은 링크 말고도 상태 점 · 태그 · 단추 글씨에 두루 쓰인다. 게다가 계산해 보면 밤 테마의 패널 유리 + 안쪽 면에서 3.82:1, 낮 테마의 패널 유리 + 안쪽 면에서 2.88:1 이라 기준에 못 미친다. 그렇다고 이 색을 바꾸면 링크가 아닌 곳까지 모두 달라진다.

### 2. 0 특이성(`:where`) 전역 규칙 하나로 모든 링크에 적용한다

```css
:where(a:any-link) { color: var(--link); }
:where(a:visited) { color: var(--link-visited); }
:where(a:any-link:hover) { color: var(--link-hover); text-decoration-thickness: 2px; }
:where(a:any-link:focus-visible) { outline: 2px solid var(--link); outline-offset: 2px; border-radius: 3px; }
```

- 브라우저 기본값은 작성자 스타일이 늘 이기므로, 특이성 0 인 규칙으로도 덮인다. 반대로 화면이 자기 링크에 색을 정한 규칙(클래스 하나만 있어도 특이성이 더 높다)은 이 규칙을 이긴다. 그래서 색이 없던 링크(Markdown 의 링크)만 바뀐다.
- 고르지 않은 안 ① Markdown 을 그리는 14곳에 각각 `.md :deep(a)` 를 쓰는 안: 이번 결함은 「한 곳에서 빠뜨림」이 열네 번 반복된 것이다. 새 화면도 같은 실수를 하게 된다.
- 고르지 않은 안 ② `safeMarkdown` 이 링크에 클래스를 붙이는 안: 이 변환기는 남는 속성을 허용 목록으로만 두는 보안 경계다(스펙 markdown-rendering). 거기에 앱이 만든 표시용 속성을 섞지 않는다. 또 전역 규칙은 Markdown 이 아닌 곳의 색 없는 링크에도 같은 기본값을 준다.
- 밑줄은 브라우저 기본값을 그대로 둔다. 링크는 색만이 아니라 밑줄로도 주변 글과 구별된다(WCAG 1.4.1). 마우스를 올리면 밑줄이 2px 로 굵어진다. 키보드로 오면 링크 색의 2px 테두리를 2px 떨어뜨려 그린다(1.4.11 — 3:1 이상, 링크 색 자체가 4.5:1 이상이므로 지켜진다).
- 순서: 방문 규칙은 기본 규칙 뒤에, 마우스 올림 규칙은 그 둘 뒤에 둔다. 그래서 방문한 링크에 마우스를 올려도 마우스 올림 색이 보인다. `:visited` 에서는 색만 바꾼다(브라우저가 방문 기록을 지키려고 다른 속성은 막는다).

### 3. 고정 색 면은 자기 가족을 지역에서 다시 잇는다

흰 종이(`FileView.vue` `.fv`)는 `--link: var(--link-on-light)` 처럼 밝은 면 가족 세 가지를 잇는다. 어두운 보기(`.fv.dark`)와 ArtCraft 라이브 답(`CraftLiveOverlay.vue` `.reply`)은 어두운 면 가족을 잇는다. 사용자 정의 속성은 상속되므로, 그 아래 모든 링크가 전역 규칙을 거쳐 그 면의 가족으로 그려진다. 이것이 없으면 밤 테마에서 흰 종이 위의 링크가 옅은 하늘색(1.3:1)이 되어 새 결함이 생긴다. F-CLC-05 가 이 경우를 지킨다.

### 4. 색은 계산으로 정했다 — 가장 나쁜 합성에서도 4.5:1

`server/test/linkColors.test.js`(LCD-U02)는 다음을 모두 합성해 가장 낮은 대비를 찾는다.

- 유리 아래: ① 사진 · 일러스트 — RGB 큐브(17 간격, 4,096색)를 가림막이 가장 얇은 곳(`SCRIM_LEAST`, 밤 34 % · 낮 20 %)으로 덮은 색, ② 단색 — 그 테마가 그리는 색(`shownColor`, 테마가 까는 베일 포함), ③ 하늘 — 그 테마가 보여 주는 시각의 하늘 팔레트 색(고도 −30°~90° × 구름 × 날씨).
- 유리: 답 말풍선 `--bubble-agent-bg`, 패널 `--regular-bg`.
- 그 위: 없음 · 문서 안쪽 면 `--cell-bg` · 팀원 답 면 `--field-bg`.

가장 어려운 합성은 밤 테마에서 패널 유리 + `--field-bg` 가 흰 사진 위에 놓일 때(`#616163`)와, 낮 테마에서 패널 유리 + `--field-bg` 가 검은 사진 위에 놓일 때(`#b2b2b2`)다. 두 경우를 모두 넘으려면 어두운 면 가족은 상대 휘도 0.72 이상(옅은 하늘색), 밝은 면 가족은 0.06 이하(짙은 파랑)여야 했다. 후보와 그 결과는 다음과 같다.

| 가족 | 후보 | 가장 나쁜 합성 | 판정 |
|---|---|---|---|
| 어두운 면 | `#A1D0FF`(지금의 `--color-info`) | 3.82 | 탈락 |
| 어두운 면 | `#B4DAFF` | 4.24 | 탈락 |
| 어두운 면 | **`#C2E1FF`** | **4.57** | 채택 |
| 어두운 면 방문 | `#E6D6FF` | 4.54 | 기본 색과 너무 가까워 탈락(LCD-U03) |
| 어두운 면 방문 | **`#F0D4FF`** | **4.58** | 채택 |
| 밝은 면 | `#0B57D0` · `#005AD7` | 3.02 · 2.88 | 탈락 |
| 밝은 면 | `#0A44A0` | 4.23 | 탈락 |
| 밝은 면 | **`#093E96`** | **4.64** | 채택 |
| 밝은 면 방문 | **`#5B2A91`** | **4.54** | 채택 |

이 계산은 50px 흐림 아래 넓은 면이 순수한 흰색 · 검은색인 경우까지 셈하므로, 실제 화면보다 엄격하다. 실제 화소는 F-CLC 시험이 따로 잰다.

### 5. 실제 화소로 잰다

F-CLC 시험은 링크의 첫 줄 상자를 두 번 찍는다. 한 번은 그대로 찍고, 한 번은 글씨 · 밑줄 · 테두리 색만 투명하게 바꿔 찍는다. 두 사진에서 가장 많이 다른 화소(상위 3 %)가 글씨의 잉크이고, 투명하게 찍은 사진의 모든 화소가 그 글씨의 배경이다. 잉크와 가장 나쁜 배경 화소의 대비가 4.5 이상이어야 통과한다. 사진 배경은 시험이 그린 SVG(밤하늘 · 눈밭)를 사진 주소에 대신 돌려주고, 움직임 줄이기로 사진의 천천히 다가오는 움직임을 멈춘다.

## 그림

```mermaid
classDiagram
  class base_css {
    :root --link-on-dark · -visited · -hover
    :root --link-on-light · -visited · -hover
    :root --link = on-dark 가족
    [data-theme=light] --link = on-light 가족
    :where(a:any-link) color --link
    :where(a:visited) color --link-visited
    :where(a:any-link:hover) --link-hover · 밑줄 2px
    :where(a:any-link:focus-visible) 테두리 2px --link
  }
  class safeMarkdown_js {
    문서 요소 · href 만 남김 (바뀌지 않음)
  }
  class Message_vue {
    답 말풍선 · 문서 카드 (테마 가족)
  }
  class FileView_vue {
    .fv 흰 종이 → on-light 가족
    .fv.dark → on-dark 가족
  }
  class CraftLiveOverlay_vue {
    .reply 어두운 상자 → on-dark 가족
  }
  class LocalConversation_vue {
    따로 칠한 --color-info 지움
  }
  safeMarkdown_js <.. Message_vue : v-html
  safeMarkdown_js <.. FileView_vue : v-html
  safeMarkdown_js <.. CraftLiveOverlay_vue : v-html
  safeMarkdown_js <.. LocalConversation_vue : v-html
  base_css <.. Message_vue : 상속된 --link
  base_css <.. FileView_vue : --link 을 자기 가족으로
  base_css <.. CraftLiveOverlay_vue : --link 을 자기 가족으로
```

```mermaid
sequenceDiagram
  participant A as 에이전트 답(Markdown)
  participant M as safeMarkdown
  participant H as 화면(v-html)
  participant C as 스타일 계산
  A->>M: [RDF 1.1 Primer](https://…)
  M->>H: <a href target=_blank rel>…</a> (색 없음)
  H->>C: 링크의 색은?
  alt 화면이 링크에 색을 정했다(클래스 규칙)
    C-->>H: 그 색(특이성이 더 높음)
  else 고정 색 면 안(.fv · .fv.dark · .reply)
    C-->>H: var(--link) = 그 면의 가족
  else 테마 유리 위
    C-->>H: var(--link) = 테마의 가족(밤 #C2E1FF · 낮 #093E96)
  end
  Note over C,H: 방문하면 --link-visited, 마우스 올림은 --link-hover + 밑줄 2px, 키보드 포커스는 2px 테두리
```

```mermaid
flowchart LR
  Q{링크가 놓인 면} -->|테마 유리: 말풍선 · 패널 · 그 위 안쪽 면| T{테마}
  T -->|밤| D["어두운 면 가족<br/>#C2E1FF · 방문 #F0D4FF · 올림 #E3F1FF"]
  T -->|낮| L["밝은 면 가족<br/>#093E96 · 방문 #5B2A91 · 올림 #062F75"]
  Q -->|흰 종이: 문서 미리 보기| L
  Q -->|어두운 상자: 작업실 어두운 보기 · ArtCraft 라이브 답| D
```

## 재사용한 것

- `src/safeMarkdown.js` 는 그대로 둔다(보안 경계 — 허용 목록을 바꾸지 않는다).
- 대비 계산은 `src/sky/solid.js`(`contrast` · `over` · `shownColor` — 단색 배경의 WCAG 계산)를 쓴다. 가림막의 가장 얇은 값은 `src/sky/illustrations.js` `SCRIM_LEAST` 를, 하늘 색은 `src/sky/palette.js` `computePalette` 를 그대로 쓴다. 새 계산기는 만들지 않는다.
- 화면 시험은 `e2e/lib/localStack.js`(이 작업 트리의 BFF · Vite)를 쓴다. 화소 대비를 재는 방식은 `illustration-background.spec.js` 의 「모든 화소의 대비」를 링크 한 줄 상자에 맞게 고친 것이다.

## 여러 사용자 · 여러 대일 때

CSS 만 바뀐다. 서버 · 데이터베이스 · 상태 · 설정이 바뀌지 않으므로 회사 · 사람 · 대수에 따라 다를 것이 없다. 웹 · 설치한 앱 · 데스크톱 앱 · 안드로이드 앱(WebView)이 같은 번들을 쓰므로 함께 바뀐다. 배포 절차는 그대로다(프런트 이미지만 새로 만들어짐 · 운영 SQL 없음).

배포 변화 없음 — 새 서비스 · 환경 변수 · SQL · 게이트웨이 경로가 없고, 프런트 이미지가 평소처럼 새로 만들어질 뿐이다.

## Risks / Trade-offs

- 밤 테마의 링크 색이 옅어서(`#C2E1FF`) 흰 본문 글자와 색 차이가 작다. 대신 밑줄이 있어 링크임을 알 수 있다. 어두운 유리 위에서 더 짙은 파랑을 쓰면 밝은 사진 위의 패널에서 4.5:1 을 지키지 못한다(결정 4 의 표).
- 링크 글씨의 기준은 4.5:1 이고, 유리 위 본문 글자의 7:1(스펙 daily-background)보다 낮다. 색이 있는 글씨로는 가장 나쁜 합성에서 7:1 을 낼 수 없어(밤 테마에서는 흰색에 가까워져 링크가 본문과 구별되지 않음) 스펙 델타에 예외로 적었다. 실제 화면의 측정값은 6.84~12.92 다.
- 전역 규칙은 색이 정해지지 않은 모든 링크에 적용된다. 템플릿의 `<a>` 51개를 모두 확인했고, 색 없는 것은 없었다. 앞으로 화면이 링크 색을 따로 정하지 않으면 테마 색이 기본값이 된다. 이것은 의도한 동작이다. 반대로 Markdown 화면이 링크 색을 따로 칠하면 LCD-U06 이 막는다(테마 토큰과 `inherit` 만 허용).
- Shadow DOM(A2UI 단계 화면)과 틀(iframe — 이음오피스 · 패널 앱 · 메일 원문 보기)에는 전역 규칙이 닿지 않는다. 그 안의 링크는 각자의 문서가 그린다. 이번 범위 밖이며, 화면에서 결함은 찾지 못했다.
- 계산은 순수한 흰색 · 검은색 면을 가정하므로 엄격하다. 그만큼 색이 옅어지거나 짙어졌다. 실제 화소 측정(F-CLC)이 계산보다 넉넉하게 나오는 것은 이 때문이다.

## 결과

- 단위 LCD-U01~06: 고치기 전 6/6 실패 → 고친 뒤 6/6 통과.
- 화면 F-CLC-01~05: 고치기 전 작업 트리(origin/main)에서 F-CLC-01 · 02 · 03 · 04 가 실패했다(밤 테마 링크 1.0~1.86:1). F-CLC-05 는 통과했다(흰 종이 위의 `#0000ee` 는 9.4:1). 고친 뒤에는 5/5 가 통과한다. 수치는 record.md 「시험」과 `openspec/specs/markdown-rendering/e2e/results/clc-metrics.json` 에 있다.
