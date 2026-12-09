# 설계 — 산출물 묶음을 입력 상자 바로 위로 (pile-lower-more-room)

## 배경

#249(composer-plus-menu)로 휴대폰 입력창 위의 에이전트 칩 줄(36px)이 사라졌다. 그런데 대화가 보이는 높이는 프로젝트 방에서 516 → 516px(+0)으로 그대로였다. 산출물 묶음(「산출물 · 원칙」 아이콘, `ArtifactStack`)이 입력 상자 위 60px(`boxTop + 12 + 38 + 10`)에 떠 있었기 때문이다. 이 높이는 알림 한 줄(38px)이 떠도 묶음이 움직이지 않도록 정한 값이다(PR #119 검토 — 「턴과 함께 오가는 줄이 묶음을 움직이지 않게」). 당시에는 휴대폰 입력창 위에 칩 줄이 항상 있었으므로 `footTop + 10`(126px)과 큰 차이가 없었다. 칩 줄이 사라진 지금은 알림이 없을 때도 50px을 비워 두는 셈이다. 대화 목록은 묶음 위(`pileRoom` = 묶음 자리 + 묶음 크기 + 32px, 그리고 12px)에서 끝나므로 대화도 더 아래로 내려오지 못했다.

사용자(2026-12-09 16:17, #249 검수 피드백): 「그래 그렇게 하고 산출물 다이얼도 좀 아래로 내려주면 산출물 보는 높이가 좀더 확보될거 같다.」

## 목표 · 지킬 것 · 범위 밖

- 목표: 휴대폰 · 좁은 화면(묶음이 입력창 위에 뜨는 `above`)에서 묶음을 입력 상자 바로 위로 내려 대화가 보이는 높이를 늘린다(프로젝트 방에서 +36px 이상).
- 지킬 것
  1. 턴의 진행 줄 때문에 묶음이 오르내리지 않는다(PR #119).
  2. 마지막 카드의 단추가 묶음 밑에 깔리지 않는다(2026-11-28 — 확인 카드의 「만들기」).
  3. 입력 상자 · 「+」 · 마이크 · ■ · 보내기를 가리지 않는다.
- 범위 밖: 넓은 화면의 `beside`(입력창 옆) 자리, 묶음 안의 내용과 펼친 모양, 묶음이 없는 화면의 목록 아래 최소 여백(130px — 「범위 밖에서 찾은 것」).

## 새 자리 규칙 (`src/artifactScope.js` `pilePlace`)

| 경우 | 묶음 아래 끝(화면 아래에서) | 고치기 전 |
|---|---|---|
| 알림이 없고, 상자 위에 아무것도 없음 | `boxTop + 10` (휴대폰 90px) | `max(boxTop + 60, footTop + 10)` (140px) |
| 상자 바로 위에 한 줄(받아쓰기 · 진행 알약)이 있음 | 그대로 `boxTop + 10` — 해당 줄은 묶음 왼쪽에서 끝남 | 140px(줄 36px를 포함) |
| 상자 위에 다른 요소가 있음(첨부 칩 · 멘션 · 보내지 못한 글 · 맡길 폴더 줄 등) | `max(그것의 위 + 36, footTop) + 10` | `max(boxTop + 60, footTop + 10)` |
| 알림이 떠 있음 | 위 값과 `footTop + 12 + 알림 높이 + 10` 중 큰 값 | 같음(한 줄 알림은 140px 안) |
| 넓은 화면(입력창 오른쪽 여유 ≥ 묶음 + 48px) | `beside`, 30px — 그대로 | 같음 |

`pileRoom`(목록이 마지막 카드 아래에 비우는 높이)의 식은 그대로다(`bottom + size + 32`). 다만 묶음이 내려온 만큼 함께 줄어들고, 알림 때문에 묶음이 올라가 있는 동안에는 함께 커진다.

### 결정 1 — 알림이 없으면 입력 상자 바로 위(10px)

알림 한 줄 자리를 항상 비워 두지는 않는다. 10px은 상자 위의 다른 요소를 피할 때 두는 간격과 같다. 묶음 이름(「산출물 · 원칙」, 22px)은 상자에 가깝고, 누를 수 있는 묶음(48px)은 상자 윗변에서 32px 위에서 시작한다. 따라서 상자 윗변을 누른 손가락이 묶음에 닿지 않는다.

### 결정 2 — 상자 바로 위 한 줄은 위로 비키지 않고 옆으로 비킨다

진행 알약과 받아쓰기 상태(`Composer.vue` `.agentrow`)는 턴 · 받아쓰기와 함께 나타나고 사라진다. 묶음이 이 줄 위로 비키면 턴마다 36px씩 오르내린다(PR #119가 막은 동작). 따라서 이 줄이 묶음 왼쪽에서 끝나게 한다. 줄의 오른쪽 여백은 `clear` = 묶음 오른쪽 거리 − 입력창 오른쪽 거리 + max(묶음 폭, 묶음 이름 폭) + 8px이다(`ChatColumn`의 `--pile-clear` → `.agentrow { margin-right: max(6px, var(--pile-clear)) }`). 휴대폰 390에서 이 줄이 쓰는 폭은 묶음 이름 폭만큼 줄어든다. 진행 알약의 글은 원래 말줄임표로 줄여 표시하고, 받아쓰기가 멈춘 이유는 줄을 바꿔 표시한다. 여러 줄로 표시되어도 묶음은 움직이지 않는다.

묶음 이름의 폭은 측정해서 쓴다. 영문 화면의 「Outputs · Principles」는 묶음(48px)보다 훨씬 넓다. `ArtifactStack`이 ResizeObserver로 자신의 폭을 `width`로 알리고, `MainView`가 그 값을 `pilePlace`에 넘긴다.

### 결정 3 — 상자 위에 다른 요소가 있으면 그 위로, 한 줄 자리까지

첨부 칩 · 멘션 · 보내지 못한 글 같은 줄은 입력창 폭 전체를 쓰고, 오른쪽 끝에 단추가 있기도 하다(「다시 보내기 · 입력창에 넣기 · 지우기」). 따라서 묶음은 그 위로 이동한다. 이 줄들은 상자 바로 위 한 줄(진행 알약)이 나타나면 36px 위로 밀린다. 따라서 묶음은 그 한 줄 자리(36px)까지 비워 둔다: `max(rest + 36, footTop) + 10`(`rest` = 상자 바로 위 한 줄을 뺀 입력창의 위 끝, `ChatColumn`이 `foot.row`로 측정한다). 그러면 턴이 시작되거나 끝나도 묶음은 그대로다.

### 결정 4 — 알림은 뜰 때만 비키고, 목록도 따라간다

알림이 떠 있는 동안에만 알림 위로 비킨다(`footTop + 12 + 알림 높이 + 10`). 알림이 사라지면(9초 뒤 또는 다른 화면으로 이동하면) 원래 자리로 돌아온다. 목록 아래 여백도 묶음의 위치에 따라 커지므로, 알림이 떠 있는 동안에도 마지막 카드의 단추가 묶음 밑에 깔리지 않는다.

- 대가: 맨 아래에 붙어 있던 대화가 알림이 떠 있는 동안 묶음이 올라간 만큼(한 줄 알림이면 50px) 위로 올라갔다가 돌아온다. 알림은 일이 있을 때만 뜬다(대화를 옮김 · 보내지 못함 · 폴더 작업 등). 턴마다 뜨지는 않는다. 두 줄 알림은 고치기 전에도 이렇게 움직였다.
- 비교한 다른 안: 목록 여백이 알림을 따라가지 않게 하는 것이다. 그러면 알림이 떠 있는 9초 동안 마지막 카드의 오른쪽 아래(단추 자리)가 묶음 밑에 깔릴 수 있다. 이는 2026-11-28 사례와 같은 상황이므로 선택하지 않았다.

### 결정 5(위임 판단) — 오른쪽 아래 구석 그대로, 높이만 낮춘다

proposal의 위임 판단대로 묶음을 입력 상자 오른쪽 끝 위에 두고 높이만 낮췄다. 입력 상자 옆으로 옮기는 안(상자 폭을 묶음 + 8px만큼 줄이고 묶음을 상자 높이에 둠)을 같은 화면에 그려 측정했다(F-PLR-01, `plr-01-alt-beside-box-light.png` — 시험에서 스타일로 그린 그림이며 앱에는 없다).

| 휴대폰 390×844 프로젝트 방 | 글 칸 폭 | 대화가 보이는 높이 |
|---|---|---|
| 선택한 안 — 오른쪽 아래 구석, 상자 바로 위 | 270px | 566px |
| 비교한 안 — 상자 옆(상자 폭 −56px) | 214px (−56, −21%) | 618px (+52 — 목록이 묶음 자리를 비우지 않아도 됨) |

상자 옆에 두면 대화가 52px 더 보인다. 그러나 글 칸이 5분의 1 넘게 좁아지고(360에서는 더 좁다), 「+」 메뉴 시트 · 첨부 칩 · 받아쓰기 줄처럼 입력창 폭을 기준으로 배치되는 요소들의 폭도 함께 줄어든다. 따라서 proposal의 판단대로 선택하지 않았다. 대화 높이를 더 늘릴지는 「사람이 확인할 것」으로 남긴다(record.md).

## 전후 높이 (같은 시험 F-PLR-01 · 02를 고치기 전 코드와 고친 코드에서 실행, 답을 쓰지 않을 때, 목록 맨 아래)

| 화면 | 묶음 아래 끝 · 위 끝 | 대화 목록의 끝(아래 여백) | 대화가 보이는 높이 |
|---|---|---|---|
| 휴대폰 390×844 프로젝트 방(산출물 3) — 고치기 전 → 후 | 140 · 215 → **90 · 165** | 232 → **182** | 516 → **566 (+50)** |
| 휴대폰 390×844 채팅(산출물 2) — 고치기 전 → 후 | 140 · 215 → **90 · 165** | 232 → **182** | 516 → **566 (+50)** |
| 휴대폰 360×780 프로젝트 방 — 고치기 전 → 후 | 140 · 215 → **90 · 165** | 232 → **182** | 452 → **502 (+50)** |
| 휴대폰 360×780 채팅 — 고치기 전 → 후 | 140 · 215 → **90 · 165** | 232 → **182** | 452 → **502 (+50)** |
| 1100 프로젝트 방(큰 묶음 64px) — 고친 뒤 | 90 · 182 | 198 | 506 |
| 1280 · 1600 (입력창 옆 · 오른쪽 목록) | 그대로(입력창 옆 30px · 목록) | 그대로 | 그대로 |

- 수치의 단위는 px이며 화면 아래에서 잰 값이다. 입력 상자 윗변은 어느 휴대폰에서나 80px이다. 값은 `openspec/specs/chat-artifacts/e2e/results/plr-00-before-0{1,2}-heights.json` · `plr-0{1,2}-heights.json`에 있다.
- 목표(+36px, #249가 입력창에서 줄인 높이)보다 14px 더 늘었다. 묶음이 없는 채팅은 그대로다(목록 아래 최소 130px — 「범위 밖에서 찾은 것」).
- 알림이 떠 있는 동안(두 줄 알림 61px)의 묶음 위치는 고치기 전과 같다(묶음 아래 끝이 알림 윗변에서 10px 위). 답을 쓰는 동안(진행 알약 줄)에는 묶음이 고치기 전 140px, 고친 뒤 90px에서 움직이지 않는다. 받아쓰기가 멈춘 이유가 두 줄로 표시될 때는 고치기 전 코드에서 묶음이 2px 올라갔다(F-PLR-05 실패). 고친 코드에서는 움직이지 않는다.

## 구성

```mermaid
classDiagram
  class artifactScope_js["src/artifactScope.js (고침)"] {
    +pilePlace(gutter, footTop, boxTop, rowH, noticeH, small, width) mode·size·right·bottom·clear
    +pileRoom(place, keyboard) number
    PILE_GAP = 10
    ROW = 36
    PILE_AIR = 8
  }
  class ChatColumn["ChatColumn.vue (고침)"] {
    +measureFoot() foot: top·box·row·gutter·notice
    +asideRoom(foot) → --aside-room
    +asideClear(foot) → --pile-clear
  }
  class MainView["MainView.vue (고침)"] {
    pileW
    +pileAt(foot)
    +pileRoomAt(foot)
    +pileClearAt(foot)
  }
  class ArtifactStack["ArtifactStack.vue (고침)"] {
    place
    emit width
  }
  class Composer["Composer.vue .agentrow (고침)"] {
    margin-right: max(6px, var(--pile-clear))
  }
  ChatColumn --> MainView : #aside slot(foot) · asideRoom · asideClear
  MainView --> artifactScope_js : pilePlace · pileRoom
  MainView --> ArtifactStack : place
  ArtifactStack --> MainView : width
  ChatColumn --> Composer : --pile-clear (CSS 변수)
```

## 흐름 — 턴이 시작될 때 · 알림이 뜰 때

```mermaid
sequenceDiagram
  participant P as 사람
  participant C as Composer(.agentrow)
  participant CC as ChatColumn
  participant M as MainView
  participant A as artifactScope.pilePlace
  participant S as ArtifactStack
  P->>C: 메시지 보내기 → 턴 시작
  C->>C: 진행 알약 줄이 상자 바로 위에 나타남(오른쪽 끝 = --pile-clear)
  C-->>CC: ResizeObserver → measureFoot() (row 36)
  CC->>M: asideRoom(foot) · asideClear(foot)
  M->>A: pilePlace({ footTop 116, boxTop 80, rowH 36, … })
  A-->>M: bottom 90 (그대로), clear
  M-->>S: place 같음 → 묶음은 움직이지 않음
  Note over CC,S: 알림이 뜨면
  CC->>CC: watch(app.notice) → measureFoot() (notice 높이)
  CC->>M: asideRoom(foot)
  M->>A: pilePlace({ noticeH })
  A-->>M: bottom = footTop + 12 + noticeH + 10
  M-->>S: 묶음이 알림 위로(0.2초)
  M-->>CC: pileRoom 커짐 → 목록 아래 여백 커짐(맨 아래 유지)
  Note over CC,S: 알림이 가면 입력 상자 바로 위로 돌아옴
```

## 시험

- 단위 `server/test/chatArtifacts.test.js` 15/15 — AS-U-05 · 05b(새 값), PLR-U-01~05(알림 없음 · 진행 알약과 받아쓰기 줄 · 알림 · 상자 위 다른 요소와 자판 · 넓은 화면 그대로).
- Playwright `e2e/tests/feature/pile-lower-more-room.spec.js` F-PLR-01~07 7/7(자체 스택, 대역 모델 · deepagents · 음성 인식, 알림은 `app.notice`). 고치기 전 코드(origin/main 5804c1e, `PLR_BEFORE=1`)에서는 7개 모두 실패한다(01~04 · 06은 상자와의 간격 60px, 05는 멈춘 이유가 두 줄로 표시될 때 묶음이 2px 올라감, 07은 `--pile-clear` 없음).
- 이웃 시험: composer-plus-menu 7/7 · chat-artifacts 8/8(F-AS-06을 새 위치에 맞게 고침) · answer-share-project 13/13(F-CP-04 포함) · compact-composer 10/10(F-CC-05는 기존 실패) · stack-plan-share-menu 9/9(F-SPL-04 · 08은 기존 실패). `vite build` 통과.
- 시험하지 않은 것: 실제 휴대폰(안드로이드 Chrome · iOS Safari)의 자판 · 받아쓰기, 영문 화면에서 진행 알약이 줄어든 모습(영문 묶음 이름의 폭은 F-SPL-04 사진에서 확인).

## 위험 · 대가

- 알림이 떠 있는 동안 맨 아래의 대화가 묶음과 함께 올라갔다가 돌아온다(결정 4).
- 휴대폰에서 진행 알약과 받아쓰기 줄이 쓰는 폭이 묶음 이름 폭만큼 줄었다. 진행 알약의 글에는 더 빨리 말줄임표가 붙는다.
- 상자 위에 첨부 칩 등이 있을 때는 그 위로 한 줄 자리(36px)를 더 비운다. 그동안은 고치기 전보다 묶음 위치가 높을 수 있다.
- `--pile-clear`는 `ChatColumn` 안의 입력창에만 적용된다(CSS 변수의 상속). 휴대폰 홈의 입력창과 열린 앱 위의 입력창에는 묶음이 없으므로 0이다.

## 범위 밖에서 찾은 것

- 묶음이 없는 채팅의 목록 아래 최소 여백은 여전히 130px이다(`ChatColumn.vue` `.msgs` — `max(130px, footTop + 18px, …)`). 이 값은 입력창(80px) 위에 한 줄 알림이 떴을 때의 높이(80 + 12 + 38 = 130)와 같다. 알림이 없을 때 이 여백을 줄이면 채팅에서도 대화가 32px 더 보인다. 다만 이는 묶음이 아닌 목록 여백 규칙이므로 이번 change에서는 바꾸지 않았다.
