# ADR: 입력창 왼쪽의 「+」 하나에 에이전트 변경 · 파일 첨부 · 패널 등록을 모은다 — 휴대폰의 에이전트 칩 줄을 없앤다

- 상태: 제안 · 2026-12-09
- 결정 기록: 오케스트레이터가 맡긴 판단(「+」의 위치, 기본이 아닌 에이전트의 표시, 넓은 화면에도 같은 방식 적용)은 아래 결정 1 · 4 · 5에 정리했다.
- 스펙: `chat-composer`(새 capability) 「입력창의 「+」 하나로 에이전트 변경 · 파일 첨부 · 패널 등록을 연다」, `turn-plan` 「채팅 아래는 입력창과 그 위 한 줄이다」(수정), `local-agents` 「채팅에서 고르는 에이전트」(수정)
- 설계 노트: 이 문서
- 작업 보드: change `composer-plus-menu`

## Context

**2026-12-09** 사용자(휴대폰 프로젝트 방 사진): 「에이전트 선택 칩이 화면의 높이를 다 잡아먹고 있구나. 지금 입력창 부분의 첨부 클립 아이콘을 그냥 + 버튼으로 바꾸고 에이전트 변경, 파일첨부, 패널등록이 나오게 바꾸자」.

수정 전 입력창(`Composer.vue`, origin/main a8b9f232)의 구성은 다음과 같았다.

- **에이전트 칩**(`ComposerAgent.vue`): 입력창 상자의 폭이 460px보다 좁으면(휴대폰, 메신저를 붙인 PC — `tight`) 입력창 위 한 줄(`.agentrow`)의 오른쪽에, 넓으면 입력창 안의 보내기 옆에 있었다. 휴대폰에서는 답을 쓰지 않을 때도 이 줄이 항상 36px(칩 30 + 간격 6)를 차지했다.
- **클립**(`ComposerClip.vue`): 입력창 안의 글 칸 오른쪽에 있었다. 폴더를 붙일 수 있는 곳에서는 「파일 첨부」 · 「폴더 붙이기」가 있는 작은 메뉴를 열었다.
- **새 패널 ＋**: 채팅에서만 보였다. 보내기 단추와 같은 자리를 사용해(`v-else-if`) 글을 쓰면 사라졌고, ■가 있는 동안과 ■가 사라진 뒤 1초(`PLUS_HOLD_MS`) 동안은 보이지 않았다. ■를 누르려던 손가락 아래에 ＋가 바로 나타나지 않게 하려는 것이었다(PR #119 검토).
- ■ · 🎤 · 보내기의 위치 규칙(주석에 남은 사용자 결정): 🎤는 항상 맨 끝에 있고, 보내기는 🎤 옆에 나타나며 🎤 자리를 차지하지 않는다. ■는 🎤 바로 왼쪽에 있다. 받아쓰기가 없는 브라우저에서는 보내기가 ■ 오른쪽에 나타난다.

## Goals / Non-Goals

**Goals:**
- 입력창 위의 에이전트 칩 줄을 없앤다. 그 줄에는 진행 알약과 받아쓰기 상태만 남는다.
- 클립 · 에이전트 칩 · 새 패널 ＋를 「+」 메뉴 하나로 모은다. 각 항목은 원래 단추가 보이던 곳에서만 보인다.
- ■ · 🎤 · 보내기의 위치 규칙을 유지한다. 「+」를 누른 손가락 아래에 메뉴 항목이 오지 않게 한다.
- 메뉴를 열어도 휴대폰 자판이 올라오지 않는다. 키보드와 화면 낭독기로도 사용할 수 있다.
- 휴대폰 390에서 대화가 보이는 높이를 측정해 수정 전과 비교한다.

**Non-Goals:**
- 에이전트 목록의 내용과 선택 규칙(스펙 `local-agents`).
- 끌어다 놓기 · 붙여 넣기로 첨부하기, 폴더 목록(`FolderAttach.vue`) 자체.
- 산출물 더미의 위치와 대화 목록의 아래 여백(아래 「잰 높이」와 「범위 밖에서 찾은 것」).

## Decisions

### 1. 「+」는 입력창의 첫 단추(글 칸 왼쪽)에 둔다 — 클립 자리가 아니다

- proposal은 「+」를 클립 자리(글 칸 오른쪽, 🎤 왼쪽)에 두되, 왼쪽으로 옮길지는 사진을 보고 정하도록 맡겼다. 왼쪽으로 정했다.
- 이유: 오른쪽 단추 묶음(보내기 · ■ · 🎤)은 나타났다 사라진다. 상자가 오른쪽에 붙어 있으므로 「+」를 그 묶음 왼쪽에 두면 묶음이 바뀔 때마다 「+」가 밀린다.
  - 턴이 끝나 ■가 사라지면 「+」가 ■ 자리로 밀려 들어온다. ■를 누르려던 손가락이 「+」를 누르게 된다. PR #119 검토에서 새 패널 ＋에 1초 지연(`PLUS_HOLD_MS`)을 둔 것과 같은 상황이다.
  - 보내기를 누른 직후 보내기가 사라지면, 두 번 누를 때 두 번째 누름이 「+」에 닿는다.
  - 글 칸 왼쪽에 두면 「+」는 어떤 경우에도 움직이지 않는다. ■가 사라진 자리는 글 칸이 넓어지면서 채운다(F-CC-03: ■ 자리 아래는 `TEXTAREA`). 🎤 · ■ · 보내기의 규칙은 한 줄도 바꾸지 않았다.
- 휴대폰 채팅 앱(ChatGPT · Claude · Gemini · 카카오톡)도 첨부 「+」를 입력창 왼쪽에 둔다. 사진의 클립 자리(오른쪽)에서 옮겼으므로 사용자가 처음 볼 때 위치가 달라졌음을 알아챌 수 있다. 「사람이 확인할 것」에 적었다.
- `PLUS_HOLD_MS` · `plusHeld` · `plusShown`(1초 지연 장치)은 삭제했다. 「+」가 움직이지 않으므로 필요 없다. ■가 있는 동안 「패널 등록」을 숨기는 규칙은 유지했다(결정 3).

**선택하지 않은 안:**
- *클립 자리(오른쪽)에 그대로 두기* — 위 두 경우에 「+」가 손가락 아래로 들어온다. 1초 지연 장치를 「+」 전체에 적용하면 답을 쓰는 동안이나 직후에는 파일 첨부도 할 수 없게 된다(수정 전에는 클립이 항상 있었다).

### 2. 메뉴는 입력창 위에 연다 — 휴대폰은 입력창 폭의 시트, 넓은 화면은 「+」 위의 작은 메뉴

- 메뉴(`ComposerPlus.vue` `.pmenu`)와 에이전트 목록(`ComposerAgent.vue` `.menu`)은 입력창 상자(`.box`, `position: relative`)를 기준으로 `bottom: calc(100% + 8px)`에 놓는다. 휴대폰(창 760px 이하, `narrow`)에서는 `left: 0; right: 0`으로 상자와 폭을 맞추고, 항목 높이는 52px로 한다. 넓은 화면에서는 `left: 0`에 폭 260px(목록 300px)로 놓고, 항목 높이는 44px로 한다.
- 상자 위에 열리므로 「+」를 가리지 않는다. 「+」를 누른 손가락 아래에는 항목이 없다(F-CPL-02: 모든 항목이 「+」와 겹치지 않고, 「+」 중앙의 요소는 「+」 자신이다). 열린 동안 「+」는 45도 회전해 ×가 되고, 다시 누르면 닫힌다.
- 상자를 기준으로 배치했기 때문에 자판이 오르내리거나 글 칸이 커져도 함께 움직인다. 위치를 측정하지 않는다. 수정 전 휴대폰 목록은 `position: fixed`로 칩의 위치를 측정해 배치했다.
- `.box`는 `backdrop-filter`를 쓰므로 그 안의 `fixed`는 화면이 아니라 상자를 기준으로 잡힌다. 따라서 `absolute`로 상자를 기준 삼는 편이 맞다. 메뉴 배경은 수정 전 클립 메뉴와 같은 `--regular-solid-bg`(.96)이다.
- 산출물 더미(`ArtifactStack`, `.col` 안 z-index 8)는 입력창 영역(`.foot`, z-index 6) 위에 그려진다. 첫 실행에서 더미가 휴대폰 시트의 오른쪽 위를 덮었고(F-CPL-02 첫 사진), 폴더 목록의 「닫기」도 더미 아래에 가려졌다(F-CPL-04 첫 실행: `astack … intercepts pointer events`). 수정 전에는 폴더 목록이 칩 줄 위에 있어 36px 높았으므로 「닫기」가 더미에 닿지 않았다. 이제 입력창의 메뉴(「+」 메뉴 · 에이전트 목록 · 폴더 목록)가 열려 있는 동안 `ChatColumn.vue`의 `.foot:has(.pmenu, .ca .menu, [data-testid="folder-picker"])`를 z-index 9로 올린다.

**선택하지 않은 안:**
- *화면 아래에 붙는 시트 + 가림막(파일 메뉴 `FileCardMenu.vue`와 같은 모양)* — 시트 아래쪽이 입력창과 「+」를 덮어 마지막 항목이 「+」를 누른 손가락 아래에 온다. 이를 막으려면 연 직후 일정 시간 동안 누름을 무시하는 장치가 필요하다. 입력창 위에 여는 시트는 그런 장치 없이도 겹치지 않는다.
- *메뉴가 열린 동안 더미 숨기기* — 입력창이 `MainView`의 더미 상태를 알아야 한다. CSS 한 줄(`:has`)로 쌓임 순서만 바꾸는 편이 변경 범위가 작다.

### 3. 항목이 보이는 곳 = 원래 단추가 보이던 곳 — 자리 때문에 생긴 조건만 뺐다

| 항목 | 수정 전 단추와 조건 | 현재 조건(`src/composerPlus.js`) |
|---|---|---|
| 에이전트 변경 | 에이전트 칩: `agentKey` — overlay · 새 패널 만들기 · 방 없음(새 프로젝트)이면 없음, 채팅 본 스레드 · 내 프로젝트에만 표시 | `agentKeyOf` 유지(같은 키 — `keyOf`) |
| 파일 첨부 | 클립: `!panelMode` | 동일 |
| 폴더 붙이기 · 폴더 고르기 | 클립 메뉴: `!overlay && !instance && (새 프로젝트 \|\| 채팅 \|\| 자기 폴더 없는 프로젝트)` | `folderOffer` 유지(새 프로젝트는 「폴더 고르기」) |
| 패널 등록 | 새 패널 ＋: `!overlay && mode === 'chat'`이면서 보내기가 없고(`v-else-if`) ■가 없으며 ■가 사라진 뒤 1초가 지났을 때 | `!overlay && mode === 'chat' && !panelMode && !(■ · 멈추는 중)` |

- 뺀 조건은 두 가지다. 「보내기가 없을 때」는 보내기와 ＋가 같은 자리를 사용해서 생긴 조건이었다. 「■가 사라진 뒤 1초」는 손가락 아래로 들어오지 않게 하려던 조건이었다. 메뉴 항목에는 이런 자리 문제가 없으므로 둘 다 필요 없다. 글을 쓰다가 「패널 등록」을 누르면 그 글이 패널 설명이 된다(새 패널 만들기도 같은 글 칸을 사용한다).
- 유지한 조건은 「■가 있는 동안 없음」이다. 스펙 `turn-plan`에 「■가 있는 동안 「새 패널 만들기」(＋)는 보이지 않는다」로 적혀 있었다. 답을 쓰는 동안 패널 만들기를 시작하는 흐름은 이 change에서 새로 시험하지 않았다.
- 새 패널 만들기 중에는 메뉴에 남는 항목이 없으므로 「+」도 표시하지 않는다(취소는 왼쪽 「↶」).
- 항목이 「파일 첨부」 하나뿐인 곳(인스턴스 화면 · 열린 앱 위 입력창)에서도 「+」는 메뉴를 연다. 고치기 전 클립은 폴더 항목이 없으면 파일 고르기 창을 바로 열었으므로, 이곳에서는 누름이 한 번 늘었다. 「+」가 어디서나 같은 방식으로 동작하도록 했다.
- 단위 시험 CPL-U-03은 수정 전 단추 조건을 그대로 옮겨 적은 함수(`oldChip` · `oldClip` · `oldFolder` · `oldPanel`)와 새 메뉴를 열한 곳에서 비교한다.

### 4. 기본이 아닌 에이전트는 「+」 오른쪽 위의 점과 「+」의 이름으로 표시한다

- 칩이 사라지면 「지금 누구에게 보내는지」가 화면에서 사라진다. 그래서 기본이 아닌 에이전트를 선택하면 「+」 오른쪽 위에 8px 점을 둔다. 사용할 수 있는 내 PC의 CLI는 초록(`--color-success`), PC 앱이 꺼져 메시지가 PC를 기다리는 경우는 주황(`--color-attention`)이다. 칩의 점 색과 같다.
- 「+」의 이름(`aria-label` · `title`)은 「추가 메뉴」이고, 기본이 아닌 에이전트를 선택하면 「추가 메뉴 · 에이전트 Claude Code · 내 PC」다. 메뉴의 「에이전트 변경」 오른쪽에는 항상 현재 에이전트(「기본」 · 「Claude Code · 내 PC」)가 보인다.
- PC 앱이 꺼져 메시지가 기다리는 중이면 이름 끝에 그 까닭을 붙인다(「… — PC 앱이 꺼져 있어요」). 칩의 이름도 그 까닭을 읽어 주었다.
- 에이전트의 머리글자(「C」)를 넣는 안은 선택하지 않았다. 36px 원 안에 「+」와 글자를 함께 두면 둘 다 작아지고, Claude Code와 Codex의 머리글자가 같은 「C」다.

### 5. 넓은 화면도 같은 「+」 — 입력창 안의 칩도 없앤다

- 사용자의 말은 휴대폰 화면을 두고 한 것이지만 「입력창 부분」 전체에 대한 요청으로 해석했다. 넓은 화면에서도 칩 · 클립 · ＋를 같은 「+」로 바꿨다. 폭에 따라 칩이 안팎으로 이동하던 규칙(`TIGHT_PX` · `tight` · `chipRow`, 2026-11-25 「좁아질때 에이전트 설정 등 너무 많이 차지하는」)과 상자 폭을 측정하던 `ResizeObserver`도 없어졌다. 좁아진 PC 입력창에서도 안내 문구는 한 줄에 들어간다(F-CA-09).

### 6. 판단은 순수 함수로 처리하고, 목록 컴포넌트는 그대로 쓴다

- `src/composerPlus.js`: `agentKeyOf` · `folderOffer` · `plusItems` · `plusMark` · `agentTitle` · `plusName`. 화면과 상태 저장소 없이 node에서 시험한다(`server/test/composerPlus.test.js`).
- `src/chatAgentKey.js`: `keyOf` · `isLocal`을 `chatAgent.js`(서버 호출 — `api.js`의 `import.meta.env`)에서 분리했다. `chatAgent.js`는 이를 그대로 다시 내보낸다.
- `ComposerAgent.vue`: 칩 단추와 `row` 모드, 위치를 측정하던 `measure()`를 삭제했다. 목록 · 선택 규칙 · 안내 줄(PC 앱 · 새 버전 · 이 컴퓨터 연결)은 그대로이고, `show()`로 열린다. 닫히면 포커스는 「+」(`from`)로 이동한다. 루트 요소(`data-test="chat-agent"`)는 `display: contents`로 남아 `data-agent` · `data-off` · `data-title`을 가진다.
- `ComposerClip.vue`는 삭제했다. 그 메뉴는 「+」 메뉴의 「파일 첨부」 · 폴더 항목으로 옮겼다.

## 구조

```mermaid
classDiagram
  class Composer {
    <<components/Composer.vue>>
    agentKey = agentKeyOf(store)
    plusList = plusItems(agentKey, overlay, panelMode, mode, folder, busy)
    onPlus(files | folder | panel)
    .agentrow only for dictation · progress pill
    .box: ComposerPlus · textarea · send · stop · mic
  }
  class ComposerPlus {
    <<components/ComposerPlus.vue>>
    + button aria-haspopup=menu, data-mark on|off
    .pmenu role=menu — sheet on a phone, 260px menu otherwise
    show(last) · close(back) · tap() · onMenuKey()
    pick(agent) → ComposerAgent.show()
    pick(files|folder|panel) → emit pick
  }
  class ComposerAgent {
    <<components/ComposerAgent.vue>>
    props chatKey, sheet, from
    show() · close(refocus) · pick(agent)
    root data-agent · data-title
  }
  class composerPlus_js {
    <<src/composerPlus.js>>
    agentKeyOf(at) key|null
    folderOffer(at) attach|pick|null
    plusItems(at) items
    plusMark(key, agent, info) on|off|null
    plusName(mark, title)
  }
  class chatAgent_js {
    <<src/chatAgent.js>>
    chatAgents · refreshAgents · choose
    agentFor(key) · agentInfo(id)
  }
  class chatAgentKey_js {
    <<src/chatAgentKey.js>>
    keyOf(thread, conv) · isLocal(agent)
  }
  class ChatColumn {
    <<components/ChatColumn.vue>>
    .foot z 6, z 9 while a composer menu is open
  }
  Composer --> composerPlus_js : 항목
  Composer --> ComposerPlus : items, agentKey
  ComposerPlus --> ComposerAgent : show()
  ComposerPlus --> composerPlus_js : 점 · 이름
  ComposerPlus --> chatAgent_js : agentFor
  ComposerAgent --> chatAgent_js : 목록 · 고르기
  composerPlus_js --> chatAgentKey_js
  chatAgent_js --> chatAgentKey_js
  ChatColumn --> Composer
```

## 흐름 — 휴대폰 프로젝트 방에서 에이전트를 바꾸고 파일을 붙인다

```mermaid
sequenceDiagram
  actor P as 윤가람(휴대폰 390)
  participant C as Composer.vue
  participant X as ComposerPlus.vue
  participant A as ComposerAgent.vue
  participant S as chatAgent.js
  participant B as 서버 /local-agents/chat
  Note over C: plusList = 에이전트 변경 · 파일 첨부 · 폴더 붙이기(프로젝트 — 패널 등록 없음)
  P->>X: 「+」 누르기
  X-->>P: 입력창 위 시트(입력창 폭), 「+」는 ×, 포커스는 첫 항목(입력창 아님 — 자판 안 올라옴)
  P->>X: 「에이전트 변경」
  X->>A: show()
  A->>B: GET /local-agents/chat?key=방
  B-->>A: 기본 · Claude Code · Codex(윤가람의 맥)
  A-->>P: 입력창 위 목록 시트, 포커스는 지금 에이전트(기본)
  P->>A: 「Claude Code · 내 PC」
  A->>S: choose(방, claude-code)
  S->>B: PUT /local-agents/chat/choice
  A->>X: 닫힘 · 포커스는 「+」
  X-->>P: 「+」 오른쪽 위 초록 점, 이름 「추가 메뉴 · 에이전트 Claude Code · 내 PC」
  P->>X: 「+」 › 「파일 첨부」
  X->>C: emit pick(files)
  C->>C: picker.click() — 같은 누름에서 파일 고르기 창
  C-->>P: 첨부 칩(입력창에 포커스 없음)
  Note over X: ■가 있는 동안에도 「+」는 그 자리 — 패널 등록만 메뉴에서 빠진다(채팅)
```

## 측정한 높이(휴대폰 390×844, 답을 쓰지 않을 때)

같은 시험(F-CPL-01)을 수정 전 코드(origin/main a8b9f232를 꺼낸 작업 트리, `CPL_BEFORE=1`)와 수정 후 코드에서 실행했다. 숫자의 단위는 px이며, 화면 아래를 기준으로 측정했다.

| | 입력창 영역(맨 위까지) | 산출물 더미 윗변 | 대화 목록의 끝(아래 여백) | 대화가 보이는 높이 |
|---|---|---|---|---|
| 프로젝트 방(산출물 3, 더미 있음) — 수정 전 | 116 | 207 | 232 | 516 |
| 프로젝트 방 — 수정 후 | **80 (−36)** | 207 | 232 | 516 (+0) |
| 채팅(더미 없음) — 수정 전 | 116 | — | 134 | 614 |
| 채팅 — 수정 후 | **80 (−36)** | — | 130 | 618 (+4) |

- 입력창 영역은 칩 줄만큼(36px) 줄었다. 대화를 위로 올려 읽을 때 칩에 가려졌던 36px 영역이 보인다.
- 그러나 **대화 목록이 끝나는 위치는 거의 그대로다.** 기존의 두 가지 규칙 때문이다.
  - 산출물 더미는 입력창 위에 한 줄 알림(38px)이 나타나도 움직이지 않도록 상자 위 60px(`boxTop + 12 + 38 + 10`)에 떠 있다(`src/artifactScope.js` `pilePlace`, PR #119 검토 「the row coming with a turn and going with it does not move the pile」). 목록은 더미 위에서 끝난다. 사진의 방(산출물 31개)이 이 경우다. 칩은 이 확보된 영역 안에 있었으므로 칩을 없애도 그 영역이 비어 있을 뿐, 대화가 내려오지는 않는다.
  - 더미가 없는 채팅에서는 목록의 아래 여백이 `max(130px, 입력창 영역 + 18px)`이다(`ChatColumn.vue` `.msgs`). 116+18=134였던 값이 130까지만 줄어든다.
- 대화가 실제로 36px 더 내려오게 하려면 이 두 규칙을 바꿔야 한다. 이 change의 범위(입력창의 단추)를 벗어나고, PR #119의 결정(알림이 와도 더미가 움직이지 않음)과 충돌하므로 「사람이 확인할 것」으로 남긴다.

## 범위 밖에서 발견한 사항

- 위 「잰 높이」의 두 규칙(더미의 알림 자리 확보, 목록 아래 여백 최소 130px).
- 휴대폰 프로젝트 방 첫 화면의 「답이나 파일을 길게 누르면 …」 안내 카드가 시트 윗부분 뒤로 비쳐 보인다(시트 배경 .96, 수정 전 메뉴들과 같음).

## 시험

- 단위 `server/test/composerPlus.test.js` CPL-U-01~06(6/6): 선택할 수 있는 곳 · 폴더 · 열한 곳의 메뉴 = 수정 전 단추 · 순서와 이름 · 점 · 이름.
- Playwright `e2e/tests/feature/composer-plus-menu.spec.js` F-CPL-01~07(자체 스택, 내 PC는 데스크톱 앱 실행기 + 가짜 CLI). 수정 전 코드에서 F-CPL-01은 「칩 줄 없음」에서 실패한다(`record.md`).
- 기존 시험 수정: compact-composer F-CC-01~05 · 07, chat-agent-picker F-CA-01 · 02 · 04~09 · 13, chat-agent-desktop, pc-proposals, voice-dictation F-VD-01 · 06, messenger-file-mention F-FM-10 — 칩 · 클립 대신 「+」를 쓴다. F-CC-03의 「＋는 잠시 뒤에 돌아옴」은 「■ 자리에 단추가 오지 않고 「+」는 그대로, 메뉴에 패널 등록이 돌아옴」으로 바꿨다.

## Risks / Trade-offs

- 에이전트를 바꾸는 데 필요한 누름이 한 번 늘었다(칩 → 「+」 › 에이전트 변경). 대부분 「기본」을 그대로 쓴다는 proposal의 판단에 따른 대가다.
- 「+」가 사진의 클립 자리(오른쪽)에서 왼쪽으로 이동했다(결정 1).
- 메뉴가 열려 있는 동안 입력창 영역이 산출물 더미 위로 올라온다(z-index 9). 메뉴가 닫히면 원래대로 돌아간다.
- `:has()`를 지원하지 않는 브라우저(Safari 15.3 이하 · Chrome 104 이하)에서는 더미가 메뉴 오른쪽 위를 덮을 수 있다. 앱의 다른 곳(`.foot:has(.attn)`)에서도 이미 `:has()`를 쓴다.
