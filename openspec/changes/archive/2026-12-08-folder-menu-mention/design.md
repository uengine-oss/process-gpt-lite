# ADR: 폴더 · 파일 메뉴의 「언급하기」는 사람 메뉴와 같은 길로 칩을 입력창에 넣는다

- 상태: 제안 · 2026-12-08
- 결정 기록: 별도 기록 없음. 오케스트레이터가 맡긴 판단은 아래 결정 1~5와 7이다(proposal 「확인할 것 · 위임 판단」 포함). 파일 메뉴에도 넣는 것은 사용자 결정이다(2026-12-08 「파일에도 있어야」).
- 스펙: `openspec/specs/chat-artifacts` 「폴더 메뉴의 「언급하기」로 폴더 칩을 입력창에 넣는다」(추가), 「프로젝트의 산출물은 폴더로 본다」 · 「폴더를 끌어다 멘션해서 맡긴다」 · 「폴더 메뉴에서 팀원에게 폴더 링크를 보낸다」(메뉴 목록과 칩 규칙 수정), 「파일 메뉴의 「언급하기」로 파일 칩을 입력창에 넣는다」(추가), 「파일 공유는 파일 메뉴에 있다」 · 「한 턴의 많은 파일은 카드 하나」(메뉴 목록 수정). `openspec/specs/messenger-drop-folder` 「채팅의 파일 카드는 정리 제안을 카드의 메뉴에 두고, 카드에는 점만 보인다」(메뉴 항목 수정)
- 설계 노트: 이 문서
- 작업 보드: change `folder-menu-mention`

## Context

**2026-12-08** 요청: 「여기도 사람처럼 언급하기 컨텍스트 메뉴를」. 태블릿 가로 화면(2000×1510, CSS 폭 약 1000px)에서 산출물 묶음을 펼치고 폴더를 길게 눌러 연 「폴더」 메뉴에는 「열기」와 「팀원에게 공유」만 있었다.

코드로 확인한 내용(짐작과 다른 점은 굵게 표시):

- **사람 메뉴의 「언급하기」**: `PersonMenu.vue`가 `mention`을 내보내면 `ProjectMembers.vue`가 메뉴를 닫고, 부모(`ArtifactStack.vue`)에 `mention`을 올려 묶음 상자를 닫는다. 이어서 `app.mentionPerson = {id, name, thread}`를 둔다. `Composer.vue`는 이 값을 감시하다가 값이 들어오면 곧바로 비우고, 다른 방이면 버리며, 같은 방이면 @칩을 붙인다. 입력창 초점은 터치 화면이 아닐 때만 준다(`if (!coarse) focus()`).
- **폴더 칩**: 컴퓨터에서 폴더 타일을 입력창에 끌어다 놓으면 `Composer.vue`의 놓기 처리기가 `f.thread === app.activeId`인지 확인하고 `app.addFolderRef(f)`를 부른다. 다른 방이면 「그 프로젝트 방의 입력창에 놓아 주세요」라고 알린다. 칩과 함께 보낼 때의 동작은 `src/folderView.js folderSend`가 정한다.
- **짐작과 다른 점 1 — 칩은 원래 하나였다.** `addFolderRef`는 「두 번째 칩이 첫 칩의 자리를 차지한다」는 규칙이라 같은 폴더가 칩 두 개로 쌓일 일은 없었다. 다만 같은 폴더를 다시 넣어도 새 키로 칩을 바꿔 그렸다(화면에서는 칩이 다시 만들어진다). 이번 변경에서는 같은 폴더면 칩을 그대로 둔다.
- **짐작과 다른 점 2 — 사진의 메뉴에 「이 폴더 맡기기」가 없었던 까닭.** proposal은 메뉴를 「열기 · 이 폴더 맡기기 · 팀원에게 공유」로 적었지만, 사진에는 「열기」와 「팀원에게 공유」만 있었다. 「이 폴더 맡기기」는 프로젝트 주인이나 상위 폴더를 맡은 사람에게만 보이므로(`canHand`), 사진 속 사용자는 맡길 수 없는 사람이었다. 그런 사람이 칩을 보내면 폴더를 맡기는 대신 AI에게 묻는다. 그래서 「언급하기」의 보조 글을 `canHand`에 따라 둘로 나눴다(결정 2).
- **짐작과 다른 점 3 — 태블릿 1000에서 묶음 상자는 입력창 위에 뜬다.** 고치기 전 화면(시험 F-FMM-01, 고치기 전 코드)을 보면 상자는 입력창을 가리지 않는다. 그래도 사람 메뉴처럼 상자를 닫는다. 칩이 붙은 입력창과 대화가 함께 보여야 하고, 휴대폰 390에서는 상자가 입력창 근처를 덮기 때문이다.
- **폴더 보기를 쓰는 곳은 두 곳이다.** 입력창 옆 묶음의 상자(`ArtifactStack.vue`, 타일)와 넓은 화면의 오른쪽 목록(`ArtifactList.vue`, 줄)이 같은 `FolderView.vue`와 `FolderMenu.vue`를 쓴다. 따라서 항목 하나만 넣으면 두 곳, 그리고 길게 누르기 · 오른쪽 클릭 · Shift+F10 · ⋯ 모두에 같은 「언급하기」가 나온다. 오른쪽 목록은 입력창 옆에 있어서 닫을 상자가 없다.

**파일 메뉴(사용자 결정 2026-12-08 「파일에도 있어야」).** 폴더 메뉴를 고치는 중에 파일 메뉴(`FileCardMenu.vue`)에도 이 항목이 없다는 것을 확인했고, 사용자가 파일에도 넣기로 정했다. 코드로 확인한 내용:

- 파일 메뉴는 한 컴포넌트다. 채팅의 파일 카드(`Message.vue`)와 묶은 카드의 줄(`FileGroupRow.vue`)이 `FileCardMenu.vue`를 바로 쓰고, 산출물 묶음(`ArtifactStack.vue`) · 오른쪽 목록(`ArtifactList.vue`) · 폴더 보기의 파일은 `FileItemMenu.vue`를 거쳐 같은 메뉴를 쓴다. 따라서 항목 하나를 추가하면 다섯 곳 모두에 표시된다.
- 끌어다 놓기의 파일 칩은 `fileDrag.js`의 `cardItem(msg)` 항목이다. 드롭은 이 항목을 `parsePayload`(→ `validItem`)로 다시 읽고 `app.addFileRefs`로 붙인다. 서버는 칩의 카드를 그 사람의 권한으로 다시 찾아 읽으므로 칩은 방에 매이지 않는다.
- **짐작과 다른 점 4 — 파일 메뉴는 메신저에 나오지 않는다.** 메신저의 파일은 다른 컴포넌트로 그린다. 그래서 「메신저에서는 숨긴다」 같은 규칙이 따로 필요 없고, 입력창이 없는 화면만 따지면 된다(결정 7).
- **짐작과 다른 점 5 — 같은 파일인지 보는 규칙이 두 가지였다.** 드롭 하나 안의 중복은 `same()`(같은 카드 id, 공유 폴더면 같은 폴더 · 경로 · 변형)으로 거르지만, 이미 붙은 칩과 비교할 때는 항목 전체를 JSON으로 견줬다. 같은 카드라도 이름이 바뀌었으면 칩이 둘이 될 수 있었다. 이번에 둘 다 `same()`으로 맞췄다(결정 8).

**재현.** 고치기 전 코드(origin/main 86563107)에서 Playwright F-FMM-01을 돌리면 메뉴 항목이 `["열기…", "이 폴더 맡기기…", "팀원에게 공유…"]`로 나와 실패한다(`openspec/specs/chat-artifacts/e2e/results/folder-menu-mention-before.txt`).

## Goals / Non-Goals

**Goals:**
- 끌어다 놓을 수 없는 휴대폰과 태블릿에서도 폴더 칩을 입력창에 넣는다. 칩을 붙인 뒤의 동작(@사람과 함께면 맡기기, 아무도 없으면 AI에게 묻기)은 끌어다 놓은 칩과 같다.
- 사람 메뉴의 「언급하기」와 같은 이름 · 아이콘 · 동작(메뉴 닫기, 상자 닫기, 터치 화면에서는 초점 주지 않기)을 쓴다.
- 폴더 보기가 있는 모든 곳에서 같은 항목이 나온다.
- 파일 메뉴에도 「열기」 바로 아래에 같은 「언급하기」를 두고, 끌어다 놓은 것과 같은 파일 칩을 붙인다. 같은 파일은 어느 길로 넣어도 칩 하나다.

**Non-Goals:**
- 메신저(1:1 대화) 입력창에 폴더나 파일을 넣는 일. 폴더 칩은 이 방의 AI 대화 입력창에만 붙고, 파일 메뉴는 메신저에 나오지 않는다.
- 칩을 여러 개 받는 일. 폴더 칩은 지금처럼 한 번에 하나다.

## Decisions

### 1. 사람 메뉴와 같은 길: 상점 신호 → 입력창이 받아 칩을 붙인다

`FolderView.vue`의 `mention(f)`는 메뉴를 닫고, 부모에 `mention`을 올리고(묶음 상자가 닫힘), `app.mentionFolder = {thread, path, name}`를 둔다. `Composer.vue`의 감시자가 이 값을 받아 곧바로 비우고, 이 방의 폴더면 `app.addFolderRef`로 칩을 붙인다. 감시자는 `app.mentionPerson`의 바로 아래에 같은 모양으로 둔다.

- 버린 안: `FolderView.vue`가 `app.addFolderRef`를 직접 부르고 상자만 닫는다. 칩은 붙지만 「터치 화면이면 초점을 주지 않는다」는 판단은 입력창(`coarse`)만 안다. `app.focusTick`은 터치 화면에서도 초점을 준다. 다른 방을 처리하는 로직도 입력창의 놓기 처리기와 분리된다. 사람 메뉴와 같은 길을 쓰면 판단이 입력창 한 곳에 모인다.

### 2. 자리 · 말씨: 「열기」 바로 아래, 맡길 수 있는지에 따라 보조 글이 다르다

항목은 「열기」와 「이 폴더 맡기기」 사이에 둔다(proposal 위임 판단, 사람 메뉴에서도 첫 동작이다). 이름은 「언급하기」, 아이콘은 사람 메뉴와 같은 `at`이다. 보조 글은 다음과 같다.

| 이 사람 | 보조 글 | 칩을 보내면 |
|---|---|---|
| 그 폴더를 맡길 수 있음(`canHand`: 주인 · 상위 폴더를 맡은 사람, 아직 아무도 맡지 않은 폴더) | 입력창에 이 폴더를 넣어요 · @사람과 함께 보내면 맡겨요 | @사람이 있으면 채워진 「이 폴더 맡기기」, 없으면 AI에게 묻기 |
| 맡길 수 없음(참여자 · 이미 누가 맡은 폴더) | 입력창에 이 폴더를 넣어요 · 보내면 AI에게 이 폴더의 파일로 물어요 | AI에게 묻기(@사람과 함께면 칩이 까닭을 말하고 보내지 않음 — 기존 규칙) |

맡길 수 없는 사람에게도 항목을 숨기지 않는다. 사진 속 사용자가 바로 그런 경우였다. 처음 보조 글(「… 그 사람에게 맡겨요」)은 태블릿 1000에서 「요」 한 글자만 다음 줄로 넘어가서 「@사람과 함께 보내면 맡겨요」로 줄였다.

### 3. 같은 폴더는 처음 칩 그대로, 다른 폴더는 바꾼다

`withFolderRef(refs, item, key)`(`src/folderView.js`, 순수 함수)가 칩 목록을 정한다. 같은 방 · 같은 경로의 칩이 이미 있으면 받은 배열을 그대로 돌려준다(새 칩도 새 키도 없음). 다른 폴더면 그 폴더 칩 하나로 바꾼다. `app.addFolderRef`는 돌려받은 배열이 바뀌었을 때만 상태를 바꾼다. 끌어다 놓기도 같은 함수를 쓰므로 두 길의 규칙이 같다.

### 4. (위임 판단) 다른 방의 폴더 — 메뉴에서는 생기지 않고, 생기면 알린다

- 확인한 것: 폴더 보기는 프로젝트 방과 그 하위 방의 산출물에서만 보이고(`foldersFor(scope)`), 보이는 파일은 현재 화면에 표시된 방의 프로젝트에 속한다. 칩의 방도 `app.activeId`다. 그래서 메뉴를 연 순간에는 폴더의 방과 입력창의 방이 늘 같다.
- 생길 수 있는 경우: 메뉴가 열린 동안 화면의 방이 바뀔 때(안드로이드 뒤로 가기, 알림으로 다른 방 열기)뿐이다. 이를 위해 메뉴를 열 때의 방을 `menu.thread`로 잡아 두고, 칩에도 그 방을 싣는다.
- 그때의 동작: 항목은 숨기지 않는다. `folderMention(f, activeId)`가 `'elsewhere'`를 돌려주면 입력창은 칩을 붙이지 않고 「그 프로젝트 방의 입력창에만 넣을 수 있어요」라고 알린다(끌어다 놓기의 「그 프로젝트 방의 입력창에 놓아 주세요」와 같은 말씨). 화면에서 이 경우를 재현할 방법이 없어 단위 시험(F-FMM-51)으로만 확인했다.

### 5. 초점: 사람 메뉴와 같다

터치 화면(`pointer: coarse`)에서는 입력창에 초점을 주지 않는다. 화면 자판이 바로 올라와 칩과 대화를 가리지 않게 하려는 것이다. 컴퓨터에서는 초점을 줘서 바로 이어 쓸 수 있게 한다(사람 메뉴와 끌어다 놓기도 이렇게 한다).

### 6. 파일도 같은 길: `app.mentionFile` → 입력창이 드롭과 같은 함수로 붙인다

`FileCardMenu.vue`의 `mention()`은 메뉴를 닫고, `mention`을 올리고(`FileItemMenu.vue`가 넘겨 `ArtifactStack.vue`가 상자를 닫는다), `app.mentionFile = {item}`을 둔다. 항목은 `mentionItem(msg) = validItem(cardItem(msg))`로 만든다. 그 카드를 끌었을 때 드롭이 읽는 항목과 같다(단위 F-FMM-52). `Composer.vue`의 감시자가 받아 곧바로 비우고 `app.addFileRefs([item])`를 부른 뒤, 터치 화면이 아니면 초점을 준다. 드롭도 같은 `addFileRefs`를 쓰므로 칩의 모양 · 확인(「확인하는 중…」) · 보낼 때의 동작이 같다.

- 다른 방 알림은 두지 않는다. 파일 칩은 방에 매이지 않고(서버가 그 사람의 권한으로 카드를 찾는다), 다른 방의 파일 카드를 끌어다 놓아도 지금처럼 붙는다.
- 버린 안: 메뉴가 `app.addFileRefs`를 직접 부른다. 초점 판단에 필요한 정보(`coarse`)는 입력창만 알고, 입력창이 둘(오버레이)일 때 어느 쪽에서 처리할지도 입력창이 판단한다. 폴더와 같은 이유로 신호를 쓴다.

### 7. (위임 판단) 입력창이 없는 화면에서는 항목을 숨긴다

받을 입력창이 없는 화면이 있다. 병합되었거나 버린 작업본의 방은 읽기만 하는 곳이라 대화 입력창이 없다. 이런 곳에서는 「언급하기」를 **숨긴다**. 끌어다 놓아도 받을 입력창이 없어 동작을 수행할 수 없다. 누른 뒤에 「여기서는 넣을 수 없어요」라고 알리는 것보다 처음부터 항목을 숨기는 편이 덜 헷갈린다. 알림을 보여 주는 방식을 택하면 메뉴의 두 번째 자리에 항상 쓸 수 없는 항목이 남는다.

- 판단 근거: 입력창(`Composer.vue`, 오버레이가 아닌 것)이 붙을 때 `app.composers`를 하나 늘리고, 떨어질 때 줄인다. 메뉴는 `app.composers > 0`이고 항목을 만들 수 있을 때(`mentionItem`이 null이 아님)만 「언급하기」를 보여 준다.
- 폴더 메뉴는 이 규칙이 필요 없다. 폴더 보기는 입력창이 있는 프로젝트 방 화면에만 나온다.

### 8. 같은 파일은 칩 하나: `freshItems`가 `same()`으로 거른다

`freshItems(refs, items)`(`src/fileDrag.js`, 순수 함수)가 새로 붙일 항목을 고른다. 이미 붙은 칩과 `same()`으로 같은 것(같은 카드 id, 공유 폴더면 같은 폴더 · 경로 · 변형)은 빼고, 칩이 총 10개를 넘지 않도록 제한한다. `app._addFileRefs`가 이 함수를 쓰므로 드롭 · 「언급하기」 · 다시 채우기가 같은 규칙을 따른다. `src`가 없는 항목(만들어지지는 않지만 저장된 것일 수 있다)은 예전처럼 적힌 그대로 같을 때만 같은 것으로 본다(단위 F-FMM-53).

## 그림

### 구조

```mermaid
classDiagram
  class FolderMenu["src/components/FolderMenu.vue"] {
    <<component>>
    props folder · from · handed · canHand
    emit close · open · mention · hand · share · room
    언급하기 (열기 바로 아래, 보조 글은 canHand 따라)
  }
  class FolderView["src/components/FolderView.vue"] {
    <<component>>
    menu : folder · from · thread
    onHold(f) · onMore(f)
    mention(f)
    emit leave · mention
  }
  class ArtifactStack["src/components/ArtifactStack.vue"] {
    <<component>>
    open (묶음 상자)
    FolderView mention 받으면 open = false
  }
  class ArtifactList["src/components/ArtifactList.vue"] {
    <<component>>
    오른쪽 목록 (닫을 상자 없음)
  }
  class Composer["src/components/Composer.vue"] {
    <<component>>
    watch app.mentionPerson
    watch app.mentionFolder
    watch app.mentionFile
    composers 하나 늘리고 줄이기
    folderChips · submit()
  }
  class app["src/stores/app.js"] {
    <<store>>
    mentionPerson
    mentionFolder
    mentionFile
    composers
    folderRefs · fileRefs
    addFolderRef(item)
    addFileRefs(items)
  }
  class folderView["src/folderView.js"] {
    <<module>>
    withFolderRef(refs, item, key) refs
    folderMention(f, activeId) chip · elsewhere · null
    folderSend(folder, chips, text, items)
  }
  class FileCardMenu["src/components/FileCardMenu.vue"] {
    <<component>>
    canMention (항목이 있고 app.composers 가 1 이상)
    mention()
    emit close · open · mention
  }
  class FileItemMenu["src/components/FileItemMenu.vue"] {
    <<component>>
    emit close · open · mention
  }
  class fileDrag["src/fileDrag.js"] {
    <<module>>
    cardItem(msg) · validItem(x) · same(a, b)
    mentionItem(msg) item
    freshItems(refs, items, max) items
  }
  FolderView *-- FolderMenu : 메뉴
  ArtifactStack *-- FolderView : layout grid
  ArtifactList *-- FolderView : layout rows
  FolderView ..> app : mentionFolder = thread · path · name
  Composer ..> app : 받아서 비움 · addFolderRef
  Composer ..> folderView : folderMention · folderSend
  app ..> folderView : withFolderRef
  FileItemMenu *-- FileCardMenu : 묶음 · 목록 · 폴더 보기의 파일
  FileCardMenu ..> fileDrag : mentionItem
  FileCardMenu ..> app : mentionFile = item
  Composer ..> app : 받아서 비움 · addFileRefs
  app ..> fileDrag : freshItems
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  actor G as 윤가람 (태블릿)
  participant FV as FolderView
  participant FM as FolderMenu
  participant AS as ArtifactStack
  participant S as app 상점
  participant C as Composer
  G->>FV: 「설비점검」 길게 누르기
  FV->>FM: menu = {folder, from: null, thread: activeId}
  G->>FM: 「언급하기」
  FM-->>FV: emit mention
  FV->>FV: menu = null (메뉴 닫힘)
  FV-->>AS: emit mention → open = false (상자 닫힘)
  FV->>S: mentionFolder = {thread, path: 설비점검, name}
  S-->>C: watch mentionFolder
  C->>S: mentionFolder = null
  C->>C: folderMention(f, activeId)
  alt 'chip' (이 방의 폴더)
    C->>S: addFolderRef(f) → withFolderRef (같은 폴더면 그대로)
    C->>C: 터치 화면이 아니면 입력창에 초점
  else 'elsewhere' (메뉴가 열린 동안 방이 바뀜)
    C->>S: notice 「그 프로젝트 방의 입력창에만 넣을 수 있어요」
  end
  G->>C: @정 → 정하윤 · 「이번 주까지 정리해 주세요」 · 보내기
  C->>C: folderSend → {handover: {path, to: 정하윤, note}}
  C->>S: handoverSheet (채워진 「이 폴더 맡기기」)
```

### 흐름 — 파일

```mermaid
sequenceDiagram
  autonumber
  actor G as 윤가람 (태블릿)
  participant FM as FileCardMenu
  participant AS as ArtifactStack
  participant S as app 상점
  participant C as Composer
  G->>FM: 「점검표.md」 길게 누르기 (FileItemMenu 가 띄움)
  FM->>S: app.composers 1 이상인지 확인
  alt 입력창이 있음
    FM->>FM: 「언급하기」를 「열기」 바로 아래에 보여 줌
  else 입력창이 없음 (읽기만 하는 작업본의 방)
    FM->>FM: 항목을 보여 주지 않음
  end
  G->>FM: 「언급하기」
  FM-->>AS: emit mention → open = false (상자 닫힘)
  FM->>FM: 메뉴 닫힘
  FM->>S: mentionFile = {item: mentionItem(msg)}
  S-->>C: watch mentionFile
  C->>S: mentionFile = null
  C->>S: addFileRefs([item]) → freshItems (같은 파일이면 그대로)
  C->>C: 터치 화면이 아니면 입력창에 초점
  G->>C: @정 → 정하윤 · 보내기
  C->>C: fileFolder → 그 파일이 든 폴더 설비점검/라인1
  C->>S: handoverSheet (채워진 「이 폴더 맡기기」, 끌어 온 파일 이름)
```

### 배포

배포 관련 변경은 없다. 환경 변수, k8s 값, SQL, 서버 코드는 바뀌지 않고 화면 코드만 바뀐다.

## 사용자와 서버가 여러 개일 때

- 새 상태는 브라우저 한 탭의 화면 상태(`app.mentionFolder` · `app.mentionFile`은 받자마자 비움, `app.composers`는 그 탭의 입력창 수)뿐이다. 서버 호출이나 저장되는 값이 없어 사용자 수와 서버 수에 영향이 없다.

## Risks / Trade-offs

- **[입력창이 화면에 없을 때 「언급하기」]** → 신호는 다음 변경 때까지 남는다(감시자는 값이 바뀔 때만 실행된다). 사람 메뉴의 `mentionPerson`과 같은 성질이고, 폴더 보기는 입력창이 있는 방 화면에만 있어 실제로는 생기지 않는다.
- **[맡길 수 있는지 목록이 아직 안 왔을 때]** → `canHand`가 거짓이라 보조 글이 「AI에게 물어요」 쪽으로 보인다. 메뉴는 목록이 온 뒤에 다시 그려진다. 보낼 때는 입력창이 그 시점의 목록으로 다시 판단한다(기존 규칙).
- **[`app.composers` 셈이 어긋날 때]** → 입력창이 붙고 떨어질 때 늘리고 줄이며, 0 아래로는 내려가지 않는다. 어긋나도 결과는 항목이 보이거나 숨는 것뿐이다. 보였는데 받을 입력창이 없으면 신호는 남지만 쓰이지 않는다. 감시자는 값이 바뀔 때만 실행되므로 나중에 붙은 입력창이 옛 신호로 칩을 붙이지 않는다(`mentionPerson` · `mentionFolder`와 같다).
- **[이름이 바뀐 카드]** → 같은 카드로 보므로 칩은 처음 이름 그대로 남는다. 서버는 보낼 때 카드 id로 지금의 파일을 읽는다.

## 결과

- **고친 코드.** `FolderMenu.vue`(항목 · `mention` 내보내기), `FolderView.vue`(메뉴를 연 방 기억 · `mention(f)` · `mention` 올리기), `ArtifactStack.vue`(상자 닫기), `Composer.vue`(`mentionFolder` 감시자), `stores/app.js`(`mentionFolder` · `addFolderRef`가 `withFolderRef` 사용), `src/folderView.js`(`withFolderRef` · `folderMention`), `FileCardMenu.vue`(항목 · `canMention` · `mention()`), `FileItemMenu.vue`(`mention` 넘기기), `Composer.vue`(`mentionFile` 감시자 · `app.composers`), `stores/app.js`(`mentionFile` · `composers` · `_addFileRefs`가 `freshItems` 사용), `src/fileDrag.js`(`mentionItem` · `freshItems`), `src/i18n/ko-en.json`(새 글귀 5개).
- **시험.** 단위 F-FMM-50~53(`server/test/folderView.test.js`, 12/12), Playwright F-FMM-01~08(8/8, 고치기 전 코드에서 F-FMM-01 실패), 이웃 묶음 F-PFH-E01~E12(13/13, E07의 메뉴 목록 기대값에 「언급하기」 추가) · F-CM-01~04(6/6). 자세한 것은 `record.md`.
- **관찰할 것.** 실제 태블릿 기기(사파리 · 안드로이드 크롬)에서 길게 누르기 → 「언급하기」 → 자판이 올라오지 않는지 확인한다(시험은 Chromium 터치 에뮬레이션).
