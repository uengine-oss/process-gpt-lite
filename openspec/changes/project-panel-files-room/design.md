# ADR: 프로젝트 패널은 칸을 접고, 산출물이 남는 높이를 쓴다

- 상태: 제안 · 2026-12-09
- 결정 기록: 별도 기록 없음. 사용자가 「보통 어떻게 하면 되려나?」라며 방식을 맡겼다. 맡긴 내용은 아래 결정 1~6에 정리했다(proposal 「확인할 것 · 위임 판단」 포함).
- 스펙: `openspec/specs/chat-artifacts` 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고 산출물이 남는 높이를 쓴다」(추가), `openspec/specs/project-room` 「방 사람 모두가 보는 것 — 각자의 비공개 카드는 그 사람에게만」(사람 칸 안내를 ⓘ로 접는 것만 수정)
- 설계 노트: 이 문서
- 작업 보드: change `project-panel-files-room`

## Context

**2026-12-08 20:03** 화면 녹화(22초)와 함께 받은 말: 「그럼 이 산출물 패널 보면 이게 너무 좁아, 이거 너무 작아. 이거 어떻게 하면 좋을까? 이런 걸 좀 접을 수 있게 하면 좋을까? 이 UI를 어떤 식으로 하면 이 산출물 폴더를 좀 크게 … 이거 어떻게 보통 하면 되려나?」 녹화에는 PC의 넓은 화면에서 연 프로젝트 방이 보였다. 오른쪽 패널에 「프로젝트 원칙」(두 줄 카드) · 「마일스톤 2」 · 「사람 3」(세 줄과 긴 안내 두 단락) · 「산출물 59」(찾기 칸)가 차례로 쌓여 있었고, 산출물은 맨 아래에 한두 줄만 보였다.

코드로 확인한 내용(짐작과 다른 점은 굵게 표시):

- 오른쪽 패널은 `ArtifactList.vue` 하나다. `position: absolute; top: 84px; max-height: calc(100% - 112px)`인 세로 flex 상자다. 원칙 줄 · `ProjectMilestones.vue` · `ProjectMembers.vue`는 `flex: none`이다. 산출물 줄(`.rows`)만 `flex: 1; min-height: 0`이다. 그래서 산출물은 이미 「남는 높이」를 쓰고 있었다. 다만 위 세 칸이 늘 펼쳐져 있어서 남는 높이가 거의 없었다.
- 입력창 옆 묶음 상자(`ArtifactStack.vue`)에도 같은 칸들이 있다. 이 상자는 `max-height: 56dvh`이고 **상자 전체가 스크롤된다**. 그래서 산출물이 눌리지는 않고 아래로 밀릴 뿐이다.
- 접은 상태를 기억하는 기존 방식은 `src/artifactScope.js` `readFolded · saveFolded`(`pgl-artifact-list`)와 `src/folderView.js` `readView · saveView`(`pgl-artifact-view`)다. 순수 함수가 `localStorage`를 읽고 쓰고, `stores/app.js`가 상태와 동작(`foldArtifacts` · `setArtifactView`)을 갖는다. 이번 변경도 같은 방식으로 만든다.
- **짐작과 다른 점 1 — 1280 폭에서는 오른쪽 목록이 나오지 않는다.** `artifactLayout`은 왼쪽 칸(420) + 목록(300) + 채팅(592) = **1312px** 이상일 때만 목록을 놓는다. 프로젝트 방에는 왼쪽 프로젝트 목록이 늘 열려 있으므로 1280×800에서는 묶음 상자가 나온다. 그래서 브리프에 나온 높이 세 개(800 · 900 · 1117)는 목록이 나오는 폭(1440 · 1728)에서 쟀고, 1280×800은 묶음 상자 시험(F-PPF-08)으로 봤다. 사용자의 녹화에도 목록이 보였으므로 1312px보다 넓은 창이었다.
- **짐작과 다른 점 2 — 「사람」 아래 안내 중 하나는 스펙이 요구하는 문구다.** 「누가 맡겼든 AI가 이 방에 가져온 내용은 … 방 사람 모두가 봐요.」는 `project-room` 「방 사람 모두가 보는 것」이 「사람」 바로 아래에 보이라고 정한 문구다. 문구는 그대로 두었다. 처음에는 보이고, 사람이 ⓘ로 접을 수 있게 했다. 이 부분만 스펙을 수정한다(결정 5).
- **짐작과 다른 점 3 — 패널 안의 「줄」을 세는 선택자.** 마일스톤(`ul.rows`)과 사람(`div.rows`)도 `rows` 클래스를 쓴다. 시험에서 산출물 줄을 셀 때는 패널의 바로 아래 자식인 `.rows`만 본다(`[data-testid="artifact-list"] > .rows`).

**재현.** 고치기 전 코드(origin/main `09ad5da1`)로 같은 방(원칙 · 마일스톤 2 · 사람 3 · 산출물 36)을 열면, 1440×800에서 산출물 줄이 **하나도 온전히 보이지 않는다**(아래 표). 사용자의 화면과 같다.

## Goals / Non-Goals

**Goals**
- 낮은 노트북 화면(1440×800)에서도 산출물이 6줄 이상 보인다.
- 원칙 · 마일스톤 · 사람은 머리를 한 번 눌러 접고 편다. 접힌 줄에는 무엇이 있는지 요약이 남는다.
- 사람마다 고른 상태를 기억하고, 한 번에 산출물을 크게 볼 수 있다.
- 키보드 · 화면 읽기 프로그램으로도 같은 일을 한다. 밤 테마와 아이콘 띠(rail)에서 깨지지 않는다.

**Non-Goals**
- 패널 폭을 끌어 바꾸는 손잡이는 만들지 않는다(proposal 「범위 밖」).
- 산출물 목록의 정렬 · 묶음 · 폴더 보기 동작은 바꾸지 않는다.
- `MainView.vue` · `src/leftColumn.js`는 건드리지 않는다. 같은 시각에 `left-list-tablet-width`가 그곳을 고친다.

## Decisions

### 1. 흔한 방식 셋 가운데 「접는 칸 + 남는 높이 + 크게 보기」

| 방식 | 좋은 점 | 고르지 않은 까닭 |
|---|---|---|
| **접는 칸(아코디언) + 주 목록이 남는 높이** — 고름 | 원칙 · 마일스톤 · 사람을 계속 한눈에 볼 수 있다. 접은 칸은 머리 한 줄(요약)만 차지한다. 파일 탐색기 · 메일 앱의 옆 칸이 흔히 쓰는 방식이다 | — |
| 탭(원칙 · 마일스톤 · 사람 · 산출물) | 산출물 탭은 패널 전체를 쓴다 | 다가오는 마일스톤 · 함께하는 사람을 산출물과 함께 볼 수 없다. 탭을 오가느라 누르는 횟수가 는다 |
| 크기 조절 손잡이(칸 사이를 끌어 높이 조절) | 사람이 원하는 높이로 정한다 | 터치 화면에서 쓰기 어렵고, 사람이 직접 높이를 맞춰야 한다. 높이를 저장해도 화면 높이가 바뀌면 다시 어긋난다 |

여기에 「크게 보기」 단추 하나를 더했다. 세 칸을 한 번에 접고, 다시 누르면 누르기 전으로 돌아간다. 산출물만 보고 싶을 때 단추 하나로 바꿀 수 있다.

### 2. 기본값: 원칙 펼침 · 마일스톤 펼침 · 사람 접힘

원칙은 방의 목적이라 늘 보이는 것이 좋다. 마일스톤은 다가오는 날짜라서 자주 본다. 사람은 자주 바뀌지 않고, 펼치면 세 줄과 안내 두 단락이 나와 높이를 가장 많이 차지한다. 그래서 사람만 접어 둔다. 접어도 머리에 인원수 · 얼굴 · 「대화방」 · 「초대」가 남는다.

**높이별 산출물 줄 수**(오른쪽 목록에 온전히 보이는 줄, 같은 방: 원칙 · 마일스톤 2 · 사람 3 · 산출물 36 = 폴더 3 + 맨 위 파일 26, 문서 창 없음, 밝은 테마)

| 화면 | 고치기 전 | 고친 뒤(기본값 + 높이 규칙) | 기본값만(원칙 · 마일스톤을 펼쳐 고정) | 크게 보기 |
|---|---|---|---|---|
| 1440×800 | **0줄** | **6줄**(마일스톤이 높이 규칙으로 접힘) | 4줄 | 7줄 |
| 1440×900 | 2줄 | 6줄(아무것도 저절로 접히지 않음) | 6줄 | — |
| 1728×1117 | 6줄 | 10줄 | 10줄 | — |

기본값만으로는 1440×800에서 4줄이라 목표(6줄)에 모자란다. 기본값을 「마일스톤도 접힘」으로 바꾸면 높은 화면에서도 마일스톤이 늘 접힌다. 그래서 기본값은 그대로 두고, 높이가 모자랄 때만 접는 규칙(결정 3)을 더했다.

이 표는 Playwright F-PPF-01이 자체 스택(개발 DB)에서 잰 값이다(2026-12-09, `openspec/specs/chat-artifacts/e2e/results/project-panel-files-room-rows.json`, 고치기 전 값은 origin/main `09ad5da1` 작업 트리에서 같은 시험을 돌려 얻었다 — `project-panel-files-room-before.txt`). 로컬 Supabase(Docker)가 멈춰 있던 동안(12-08 18:58께부터, 맥 디스크 부족) 화면 대역 BFF로 먼저 잰 값(`project-panel-files-room-standin.txt`)과 같다.

### 3. 높이 규칙: 사람이 고르지 않은 칸만, 사람 → 마일스톤 → 원칙 순서로, 필요한 만큼

- 패널에서 높이를 잰다(`ArtifactList.vue measure`). 패널이 쓸 수 있는 높이(`offsetParent` 높이 − 위 84 − 아래 28), 각 칸의 펼친 높이 · 접은 높이(마지막으로 본 값), 산출물에 필요한 높이(첫 줄 위치 + 6줄, 파일이 적으면 그만큼)를 구한다.
- 접을 칸을 고른다(`src/panelFolds.js autoFolds`, 순수 함수). 기본값 상태에서 시작해, 남는 높이가 필요한 높이보다 적으면 사람 → 마일스톤 → 원칙 순서로 하나씩 접는다. 사람이 펼치거나 접은 칸(`chosen`)은 건너뛴다. 지금 초점이 들어 있는 칸(더하기 · 고치기 중인 마일스톤)도 사람이 고른 것처럼 본다.
- 다음 경우에 높이를 다시 잰다: 산출물 상자(`.rows`)와 패널이 놓인 자리(`offsetParent`)의 크기가 바뀔 때(`ResizeObserver`), 창 크기가 바뀔 때, 고른 것 · 파일 수 · 보기 방식이 바뀔 때, 다른 방으로 갈 때. 접을 칸은 「지금 화면」이 아니라 「기본값 + 기억한 높이」를 기준으로 고른다. 그래서 접은 뒤 다시 재도 결과가 같다(흔들리지 않음). 창이 높아지면 접었던 칸이 다시 펼쳐진다.
- 사람의 선택이 6줄보다 먼저다. 1440×800에서 마일스톤이 저절로 접힌 뒤 사람이 마일스톤을 펼치면, 원칙이 대신 접혀도 5줄이다(마일스톤 두 줄이 원칙 카드보다 높다 — F-PPF-09). 사람이 펼친 칸을 다시 접지는 않는다.
- 이 규칙은 오른쪽 목록에만 쓴다(`app.panelAuto`, 저장하지 않음). 묶음 상자는 상자 전체가 스크롤되므로 쓰지 않는다.

### 4. 기억: 사람마다(브라우저마다) 한 벌, 방마다 따로 두지 않는다

`pgl-panel-folds` = `{ chosen: { plan | milestones | members: 'open' | 'folded' }, big: 크게 보기 전의 chosen | null, notes: 'shown' | 'hidden' }`. 사람이 머리를 누른 칸만 `chosen`에 남는다. 그래서 기본값이 나중에 바뀌어도 사람이 고른 것은 그대로다. 방마다 따로 두지 않은 까닭은 「사람 칸은 늘 접어 둔다」 같은 습관은 방보다 사람에 따라 다르기 때문이다. 기존 `pgl-artifact-list` · `pgl-artifact-view`도 같다.

### 5. 「사람」 안내는 ⓘ로 접는다(처음에는 보인다)

proposal은 「처음 몇 번만 보이게」와 「ⓘ 안으로」 두 방식을 제안했다. 「처음 몇 번」은 몇 번째인지 세는 기준(방을 연 횟수? 칸을 편 횟수?)이 모호해 시험 결과가 일정하지 않을 수 있다. 그래서 **사람이 ⓘ로 접기 전까지는 칸을 펼칠 때마다 보이고, 접으면 ⓘ로 다시 보게** 했다. 문구는 그대로다. 방 사람 모두가 본다는 안내(스펙 문구)는 처음 펼칠 때 반드시 한 번은 보이고, 초대 시트 · 초대 카드의 같은 안내는 바뀌지 않는다. 기본값으로 사람 칸이 접혀 있으므로 안내도 평소에는 자리를 차지하지 않는다.

### 6. 묶음 상자도 같은 머리 · 같은 기억

마일스톤 · 사람의 머리는 각 컴포넌트(`ProjectMilestones.vue` · `ProjectMembers.vue`) 안에 있다. 그래서 오른쪽 목록과 묶음 상자에 같은 머리가 보인다. 두 곳 모두 `app.panelFolds`를 읽는다. 원칙은 상자에서 원래처럼 카드 한 줄(누르면 원칙 보기)이라 접지 않는다. 칩의 「마일스톤 보기」(`app.milestonesFocus`)는 접힌 마일스톤 칸을 펼친다. 사람이 연 것으로 보고 `chosen`에 남긴다.

### 7. 키보드 · 화면 읽기

- 머리는 `<button aria-expanded aria-controls>`, 내용은 `v-show`(`display: none`)라 접힌 칸의 내용은 읽히지 않는다. 버튼 안에 버튼이 들어가지 않도록 「더하기」 · 「대화방」 · 「초대」 · ⓘ는 머리 버튼 옆의 형제로 둔다.
- 「크게 보기」는 `aria-pressed`이고 이름(「크게 보기」)은 바뀌지 않는다. 눌린 동안 진한 색이다. 상태는 `title`로 알린다.
- 사람 머리의 얼굴 요약은 `aria-hidden`이다(머리 이름은 「사람 3」). 다 들어가지 않는 얼굴은 반쪽으로 잘리지 않고 숨는다(줄바꿈된 둘째 줄을 감춤).

## 그림

### 구조

```mermaid
classDiagram
  class ArtifactList {
    <<component · 오른쪽 목록>>
    planFolded
    big
    measure()
    bigToggle()
  }
  class ProjectMilestones {
    <<component · list · pile>>
    folded
    summary 「12. 19.(토) D-10」
    toggleFold()
  }
  class ProjectMembers {
    <<component · list · pile>>
    folded
    faces
    notesShown
    toggleFold()
  }
  class ArtifactStack {
    <<component · 묶음 상자>>
  }
  class AppStore {
    <<stores/app.js>>
    panelFolds
    panelAuto
    setPanelFold(key, folded)
    toggleBigFiles(keys)
    setPanelNotes(shown)
  }
  class panelFolds {
    <<src/panelFolds.js · 순수>>
    DEFAULT_FOLDED
    AUTO_ORDER
    MIN_FILE_ROWS = 6
    readPanelFolds(storage)
    savePanelFolds(state, storage)
    foldedOf(key, chosen, auto)
    choosePanelFold(state, key, folded)
    toggleBigFiles(state, keys)
    autoFolds(room, need, sections, chosen)
  }
  class localStorage {
    <<브라우저>>
    pgl-panel-folds
  }
  ArtifactList --> ProjectMilestones : place list
  ArtifactList --> ProjectMembers : place list
  ArtifactStack --> ProjectMilestones : place pile
  ArtifactStack --> ProjectMembers : place pile
  ArtifactList --> AppStore : panelAuto 를 씀
  ProjectMilestones --> AppStore : 읽고 setPanelFold
  ProjectMembers --> AppStore : 읽고 setPanelFold · setPanelNotes
  ArtifactList ..> panelFolds : autoFolds · foldedOf
  AppStore ..> panelFolds : choose · toggleBig · read · save
  panelFolds ..> localStorage
```

### 흐름 — 방을 열 때와 「크게 보기」

```mermaid
sequenceDiagram
  autonumber
  actor P as 윤가람
  participant L as ArtifactList
  participant M as ProjectMilestones · ProjectMembers
  participant S as app store
  participant F as panelFolds.js
  participant B as localStorage
  P->>L: 프로젝트 방 열기(1440×800)
  L->>S: panelAuto = [] (다른 방)
  S->>F: readPanelFolds (앱 시작 때 한 번)
  F->>B: pgl-panel-folds
  M-->>L: 그려짐 — 원칙 · 마일스톤 펼침, 사람 접힘(기본값)
  L->>L: measure() — 남는 높이 · 칸 높이 · 산출물 6줄 높이
  L->>F: autoFolds(room, need, sections, chosen)
  F-->>L: ['milestones']
  L->>S: panelAuto = ['milestones']
  M-->>P: 「마일스톤 2 · 12. 19.(토) D-10」 한 줄, 산출물 6줄
  P->>M: 사람 머리 누름
  M->>S: setPanelFold('members', false)
  S->>F: choosePanelFold → chosen.members = 'open'
  S->>B: 저장
  L->>F: autoFolds(…) → ['milestones', 'plan'] (사람은 펼친 채)
  P->>L: 「크게 보기」
  L->>S: toggleBigFiles()
  S->>F: big = 지금 chosen, chosen = 셋 다 접힘
  S->>B: 저장
  P->>L: 「크게 보기」 다시
  S->>F: chosen = big, big = null
  L->>F: autoFolds(…) → 누르기 전과 같은 접힘
```

### 배포

화면 코드만 바뀐다. 환경 변수, k8s 값, SQL, 서버 코드는 바뀌지 않는다.

## 사용자와 서버가 여러 개일 때

새 상태는 브라우저 한 곳의 화면 상태(`localStorage`의 `pgl-panel-folds`, 탭 안의 `app.panelAuto`)뿐이다. 서버를 호출하거나 서버에 값을 저장하지 않는다. 따라서 사용자 수와 서버 수에 영향을 주지 않는다. 같은 사람이 다른 기기에서 열면 그 기기의 기본값부터 시작한다.

## Risks / Trade-offs

- **[칸 높이를 아직 모를 때]** → 방을 열면 기본값으로 한 번 표시하고 높이를 잰 뒤 접는다. 낮은 화면에서는 마일스톤이 잠깐 펼쳐졌다가 접힐 수 있다. 다른 방으로 가거나 처음 열 때만 생긴다.
- **[접힌 채 내용이 바뀐 칸]** → 마일스톤이 높이 규칙으로 접힌 동안 날짜가 늘면 펼친 높이는 마지막으로 잰 값이다. 다음에 펼쳐질 때 다시 잰다. 그에 따라 보이는 줄 수가 한두 줄 달라진다.
- **[스펙 문구인 안내를 접게 한 것]** → 처음 펼칠 때는 반드시 보이고, 초대 시트 · 초대 카드의 안내는 그대로다. `project-room` 스펙을 함께 고쳤다.
- **[1280 폭]** → 그 폭에서는 원래 묶음 상자가 나오므로 이번 높이 규칙을 쓰지 않는다. 상자는 전체가 스크롤되고, 마일스톤 · 사람 머리로 접을 수 있다.

## 결과

- **고친 코드.** `src/panelFolds.js`(새 파일, 순수 규칙), `stores/app.js`(`panelFolds` · `panelAuto` · `setPanelFold` · `toggleBigFiles` · `setPanelNotes`), `ArtifactList.vue`(원칙 머리 · 「크게 보기」 · 높이 재기), `ProjectMilestones.vue` · `ProjectMembers.vue`(머리 · 요약 · ⓘ), `Icon.vue`(`info`), `src/i18n/ko-en.json`(새 문구 4개). `MainView.vue` · `leftColumn.js`는 건드리지 않았다.
- **시험.** 단위 PPF-U-01~07 7/7(`server/test/panelFolds.test.js`). Playwright F-PPF-01~09 9/9(`e2e/tests/feature/project-panel-files-room.spec.js`, 고치기 전 코드에서 F-PPF-01 실패 — 0줄). 이웃 묶음 F-PM · F-PFH · F-PMS · F-ME 39/39, F-SPL 9/11(04 · 08은 main 에서도 실패). 기존 시험 `project-members.spec.js` · `project-folder-handover.spec.js`는 사람 칸의 줄을 쓰므로 시작할 때 사람 칸을 펼친 채로 둔다. 자세한 것은 `record.md`.
- **관찰할 것.** 사람들이 사람 칸을 얼마나 펼치는지, 「크게 보기」를 쓰는지. 패널 폭 조절이 필요한지는 이 change를 써 본 뒤 사용자에게 묻는다(proposal).
