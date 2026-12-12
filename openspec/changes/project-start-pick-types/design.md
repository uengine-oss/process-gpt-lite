# ADR: 새 프로젝트의 「작업할 지식」은 지식 · 스킬 · 업무 키트를 한 목록으로 — 유형 아이콘 · 유형 고르기, 고른 스킬 · 업무 키트는 읽는 원본

- 상태: 구현 2판 · 2026-12-13. 1판은 고른 스킬 · 업무 키트를 지식과 같은 프로젝트 연결(그 항목의 변형)로 붙였다. 사용자 답(아래)으로 「읽는 원본」으로 바꿨다(구현 뒤에 쓴 설계 — 갈래 A).
- 결정 기록: D-1213-NN. 따로 결정 기록 파일은 없다. 결정 3 · 6-1 은 사용자 결정(2026-12-13, 오케스트레이터가 전함), 결정 1 · 2 · 4 · 6 · 9 는 위임받아 내린 판단, 결정 5 · 7 · 8 은 조사로 정했다. 결정 9 와 결정 10 은 독립 검증(verify.md A4-3 · B1-2)을 받고 더했다.
- 스펙: `openspec/specs/knowledge-types` 「새 프로젝트의 「작업할 지식」에서 지식 · 스킬 · 업무 키트를 고른다」(추가) · 「지식 목록의 탭은 …」 · 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」(수정), `skill-lifecycle` 「메인 스킬에 개선 후보가 저절로 모인다」 · `template-folders` 「템플릿으로 시작하면 그 프로젝트만의 작업 공간이 생긴다」 · `folder-refs` 「참조는 구성하는 폴더의 편집자가 원본을 읽을 수 있을 때 더한다」(수정)
- 설계 노트: 이 파일. 요청 녹화: 2026-12-13 05:53 대시보드(PO — proposal 승인 없이 곧바로 구현), 태블릿 가로 31초
- PR: #287 `feat/project-start-pick-types`(process-gpt-lite)
- 작업 보드: change `lite/project-start-pick-types`
- 앞선 change: `knowledge-types`(PR #271 — 지식 · 스킬 · 업무 키트는 한 항목의 유형). 이 change 는 그 위에서 만들었다.

## Context

**요청(받아쓰기).** 「이렇게 프로젝트를 시작할 때 지식을 고르기가 나오는데 여기에 지금 보면 지식 유형만 나와있어요 · 지식 뿐만 아니라 스킬도 고를 수가 있고 · 워크키트도 선택을 할 수 있어야 돼요 · 여기에 뭐 이렇게 아이콘이 있든지 선택 버튼이 있든지」. 녹화는 태블릿 가로 화면의 새 프로젝트 → 「지식 고르기」 목록이다.

**사용자 답(2026-12-13, 1판의 물을 것 「스킬 프로젝트의 결과물 자리」에).** 「프로젝트는 각 프로젝트별 실제 저장소 폴더가 남는다. 당연히 거기에만 결과가 남는다. 지식이나 스킬이나 워크키트에 대한 변경을 요구할때만 내 변형으로 남고 PR이 된다. 그렇게 예전에 이야기한적이 있다.」 — 1판의 기본값 (가)(결과물도 그 스킬의 프로젝트 변형에)를 뒤집었다.

**지금 코드(1판 전).**

- `FolderAttach.vue` — 새 프로젝트의 「이 프로젝트가 작업할 지식」과 채팅의 「지식 붙이기」가 같은 목록. 목록은 `GET /folders` 뿐이라 스킬이 없고, 줄마다 같은 폴더 아이콘.
- `POST /api/threads` → `TF.projectFolder`(항목 확인) → `TF.linkProject`(`pro_thread_folders` mode `project`; 업무 키트면 `TPL.makeWorkspace` 로 전용 작업 공간). 고른 것이 없으면 `PF.createFor` 가 프로젝트 자체 지식을 만든다(그 방의 턴은 거기 main 에 바로 들어감).
- `folderFrom` — 처음부터 스킬로 만든 항목은 「스킬은 붙일 수 없어요.」 400.
- 참조 자리(`folders/refs.js`) — 관리형 지식이 다른 지식(지식에서 온 스킬 포함)을 읽기만 하는 자리로 둔다. 처음부터 스킬인 항목은 원본이 될 수 없었다(400).
- 채팅의 고쳐 달라는 말(`lib/agent.js` — 스킬은 모델 읽기 `skillMention`, 지식은 이름 판정 `folderFor`)은 그 항목의 변형(스킬은 그 사람의 「내 fork」)에서 일하고 반영 요청이 된다(`folders/work.js`).

## Goals / Non-Goals

**Goals:**
- 「작업할 지식」에 세 유형이 한 목록, 줄마다 유형 아이콘, 「전체 · 지식 · 스킬 · 업무 키트」 고르기.
- 고른 스킬 · 업무 키트는 **읽는 원본**: 프로젝트는 자기 프로젝트 지식에서 일하고 결과물은 거기에만. 원본은 고쳐 달라고 할 때만 그 사람의 변형 · 반영 요청이 된다.
- 권한은 지금과 같다. 태블릿 가로 · 휴대폰 · PC, 밝은 · 밤, 영어.

**Non-Goals:**
- 지식을 고른 프로젝트의 동작(그 지식의 프로젝트 변형 · 「반영」) — 지금처럼 둔다(아래 「Risks」).
- 「이 키트로 일 시작」 · 채팅 확인 카드의 업무 키트 작업 공간 — 지금처럼(스펙 `template-folders`).
- 프로젝트를 만든 뒤 연결 · 참조를 바꾸는 화면, 「내 PC」 CLI 실행의 안내.

## Decisions

### 1. 목록은 화면이 두 목록을 합친다 — `src/projectPick.js` (위임 판단)

`pickRows(folders, skills)` 가 `GET /folders`(지식 · 업무 키트)와 `GET /folders/skills`(스킬)를 줄 목록 하나로 만든다. 줄마다 `type`(knowledge · skill · kit) · `icon` · 이름 · 주소 · 역할(또는 공개 범위). 차례는 탭 차례(지식 → 스킬 → 업무 키트), 유형 안에서는 각 목록의 차례 그대로다. 「업무 키트인가」는 지식 목록과 같은 `isKit`(`templateMark.js`)로 정한다 — 레인이 읽기만 하는 「레인 키트」는 지식이다. 유형 고르기(`rowsOfType`) · 개수(`typeCounts`) · 칩의 말(`chipWord`) · 공개 범위 말(`audienceWord`)도 이 파일에 있다. 화면 없는 순수 함수라 서버 시험(PSP-U)이 그대로 부른다.

두 GET 은 목록을 열 때 동시에 보낸다. 스킬 목록을 읽지 못하면(오류) 빈 목록으로 두고 지식은 그대로 보인다.

고르지 않은 안:
- 서버에 「프로젝트 후보」 GET 하나를 새로 둔다 — 지식 목록 · 스킬 목록의 질의와 권한 계산을 한 번 더 쓰게 된다(재사용 원칙). 두 목록이 이미 지금의 권한대로 걸러져 있어, 화면은 그 위에서 「쓸 수 있는가」만 더 거르면 된다.

### 2. 권한 — 화면은 지금 보이는 것 가운데 쓸 수 있는 것만, 서버는 지금 규칙 그대로 (위임 판단)

- 지식 · 업무 키트: 지금처럼 `CAN_VARY` 역할만.
- 스킬(`skillMayWork`): 내 스킬 · 회사 공유 · 구성원(`member`)이면서 역할이 `CAN_VARY` 이고 공개 범위가 「구성원」이거나 지식에서 온 스킬. 이를 위해 `listSkills` 의 구성원 줄에 그 사람의 역할(`role`)과 `fromKnowledge` 를 실었다(다른 줄 · 다른 필드는 그대로).
- 서버(`folderFrom(..., { project: true })`): 지금처럼 `S.access(need 'runner')`. 처음부터 스킬로 만든 항목이면 `SK.runAccess` 도 본다 — 작성자 · 회사 공유 · 담당자 · 「구성원 공개」의 실행 이상 구성원. 이는 그 스킬의 「내 fork」(사람별 변형)를 만들 수 있는 사람과 같은 판단이다. 그 밖이면 403 「이 스킬은 쓸 수 없어요.」.
- 지식에서 온 스킬은 `knowledge-types` 가 정한 대로 지식일 때처럼(역할만) 둔다. 이 change 에서 그쪽 문을 좁히거나 넓히지 않았다.
- 프로젝트에 함께하는 사람은 프로젝트 지식에서는 지금처럼 일하고, 참조 자리는 `REFS.resolve` 가 읽을 때마다 그 사람의 원본 권한으로 본다(없으면 잠긴 자리). 예전처럼 처음부터 스킬인 항목에 바로 연결된 프로젝트에서는 함께하는 사람의 턴(`folderOpenTo`)이 역할(편집 이상)에 더해 `runAccess` 를 본다(독립 검증 2회차 A2-2).

화면이 숨기는 쪽이 서버보다 좁을 수 있다(예: 「비공개」로 둔 지식에서 온 스킬의 구성원 — 서버는 역할로 받지만, 화면은 「구성원 공개」나 지식에서 온 것이어야 보인다 → 지식에서 온 것이므로 보인다. 담당자는 비공개 스킬을 「스킬」 탭에서도 보지 못하므로 여기서도 보지 못한다). 화면이 서버보다 넓은 경우는 없다 — 시험 PSP-I-01 · 03 · F-PSP-02 · 03.

### 3. 고른 스킬 · 업무 키트는 읽는 원본 — 프로젝트 자체 지식 + 참조 자리 (사용자 결정 2026-12-13)

`TF.linkPicked` 가 `POST /api/threads` 에서 `linkProject` 대신 불린다. 스킬(지식에서 온 스킬 포함)이나 업무 키트면:
1. `PF.createFor` — 고른 것이 없을 때와 같은 프로젝트 자체 지식(그 방의 턴이 main 에 바로 들어감, 목록에 없음, 사람은 프로젝트의 사람).
2. `REFS.add(own, 'owner', user, {source, label})` — 그 지식의 참조 자리(자리 이름 = 스킬 · 키트 이름). 원본의 main 을 읽기만 하고, 읽을 때마다 읽는 사람의 원본 권한을 본다. 자리를 못 만들면(드묾) 경고만 남기고 프로젝트는 자기 지식에서 일한다.
지식이면 `linkProject` 그대로다.

- 고른 항목에는 변형 · 작업 공간 · 커밋이 생기지 않는다. 결과물은 프로젝트 지식에만 남는다 — 사용자 말 「거기에만 결과가 남는다」.
- 원본을 고쳐 달라는 말은 새 길을 만들지 않고 채팅의 길을 그대로 탄다: 스킬은 모델 읽기(`skillMention`)가 「다듬기」로 읽으면 그 사람의 「내 fork」(`folderTurn` → `work.startChatWork`), 지식 · 업무 키트는 이름 판정(`folderFor`)과 고침 판정(`readFolderEdit`)을 거쳐 짧은 변형. 반영 권한이 없는 사람의 것은 반영 요청(개선 후보)이 된다 — 사용자 말 「변경을 요구할때만 내 변형으로 남고 PR이 된다」.
- `refs.add` 의 「처음부터 스킬인 항목은 원본이 될 수 없다」는 **구성하는 지식이 프로젝트 자체 지식일 때만** 풀었다(`S.projectOf`). 다른 지식의 참조 원본은 지금처럼 안 된다(스펙 `knowledge-types` · `folder-refs` 수정).

고르지 않은 안:
- (1판) 지식과 같은 연결 — 그 스킬 · 키트의 프로젝트 변형(키트는 작업 공간)에서 일한다. 결과물이 스킬 저장소의 변형에 쌓이고 「반영」하면 스킬로 들어갈 수 있다. 사용자가 고르지 않았다.
- 프로젝트 지식에 스킬 · 키트 파일을 복사한다 — 원본과 갈라지고, 원본이 바뀌어도 따라가지 않으며, 「고쳐 달라」가 복사본 고침이 된다.
- 프로젝트 하나에 연결 둘(`pro_thread_folders` 에 자체 지식 + 참고 링크) — 그 테이블은 방마다 한 줄(`on conflict (thread_id)`)이고, 막대 · 반영 · 함께하는 사람의 권한을 둘로 나눠야 한다. 참조 자리는 이미 「읽기만, 읽는 사람의 권한」을 지킨다.

### 4. 아직 항목이 없는 설치 스킬은 고를 때 항목을 만든다 (위임 판단)

설치 스킬 가운데 아무도 열지 않은 것(`folder: null`)을 누르면 화면이 `F.openSkill(name)`(= 「스킬」 탭에서 그 스킬을 열 때와 같은 `POST /folders/skills/:name/open` → `ensureSkillFolder`)으로 항목을 만든 뒤, 그 주소를 칩에 둔다. `newProject` 는 `id` 가 없으면 주소(slug)를 `folder` 로 보낸다(`folderFrom` 은 둘 다 받는다). 그 항목이 프로젝트 지식의 참조 자리가 된다. 그 줄에는 잠깐 「여는 중…」이 보이고 목록은 눌리지 않는다. `ensureSkillFolder` 는 이름으로 먼저 찾으므로 두 번 골라도 항목은 하나다(PSP-I-04).

고르지 않은 안: 프로젝트를 만들 때 서버가 이름으로 항목을 만든다 — `POST /api/threads` 에 스킬 이름이라는 세 번째 입력과 그 권한 확인이 더 생긴다. 고른 뒤 프로젝트를 만들지 않으면 항목만 남지만, 그것은 「스킬」 탭에서 한 번 열어 본 것과 같은 상태다.

### 5. 업무 키트도 같은 읽는 원본 — 「이 키트로 일 시작」은 그대로 (사용자 결정에 따름)

새 프로젝트 고르기에서 고른 업무 키트는 결정 3 대로 참조 자리다(작업 공간 없음). 키트의 양식 · 스킬 · 안내는 결정 6 의 안내로 「일하는 방식」이 된다. 업무 키트 화면의 「이 키트로 일 시작」 · 채팅 확인 카드는 이 change 의 고르기 창이 아니어서 지금의 작업 공간을 그대로 쓴다(그 작업 공간도 그 프로젝트만의 것이고 키트에 통째로 반영되지 않으며, 키트 파일은 「원본에 반영 요청」으로만 보낸다). 두 입구를 맞출지는 「Risks」에 남겼다.

### 6. 턴의 「이 프로젝트가 읽는 일하는 방법」 (위임 판단)

프로젝트 자체 지식의 턴 안내(`ownNote` + 참조 자리 안내 `refsHint`)에 `sourceNote` 를 더한다: 그 지식의 참조 자리 가운데 원본이 스킬 · 업무 키트이고 이 사람이 읽을 수 있는 것마다 — 스킬은 「'<자리>/SKILL.md' 를 먼저 읽고 그 방법대로」, 업무 키트는 「CLAUDE.md · .claude/agents · .claude/skills · TEMPLATE.md 가 일하는 방식」 — 그리고 「결과물은 이 프로젝트 지식에, 스킬 · 업무 키트는 읽기만, 고쳐 달라는 요청은 따로 받아 그 사람의 변형 · 반영 요청」. 판단은 원본의 종류(구조)로만 한다. 1판의 「스킬 항목 변형에서 일할 때 SKILL.md 를 먼저」(`skillNote`)는 없앴다 — 그 길로 프로젝트가 스킬에 붙지 않는다.

### 6-1. 결과물 자리 — 프로젝트 지식에만 (사용자 결정 2026-12-13)

1판의 위임 판단 (가)(결과물도 그 스킬 항목의 프로젝트 변형에, 반영할 때 사람이 본다)는 사용자 답으로 뒤집혔다. 결과물은 프로젝트 자체 지식에만 남고(결정 3), 스킬 · 키트는 고쳐 달라고 할 때만 그 사람의 변형으로 반영 요청이 된다. (나)(결과물은 프로젝트 지식, 스킬은 방법으로만)가 사용자 답에 가장 가깝고, 「연결이 둘」이라는 걱정은 참조 자리(한 연결 + 읽기 자리)로 풀었다. (다)(반영 · 후보에서 스킬 파일만 고르기)는 필요 없어졌다 — 결과물이 스킬 쪽에 가지 않는다.

### 7. 아이콘은 한 곳 — `TYPE_ICON`

`src/knowledgeType.js` 에 `TYPE_ICON = { knowledge: 'folder', skill: 'agent', kit: 'branch' }` 를 두고 `TypePick.vue`(지역 상수를 없앰)와 `FolderAttach.vue` 가 같이 읽는다. 색은 지식 목록 · 유형 고르기와 같다(지식 #e2a93b · 연결형 #4a5f9a · 스킬 #7b5cd6 · 업무 키트 #6b4fc8). 유형 고르기 단추에도 같은 작은 아이콘을 둔다. 채팅의 「지식 붙이기」도 같은 줄 그림을 쓰므로 지식 · 업무 키트 줄에 아이콘이 더해진다(유형 고르기 · 스킬은 없음).

### 8. 프로젝트 위의 「읽는 원본」 띠

프로젝트 자체 지식에는 막대가 없다(지금도). 연결 페이로드(`payloadOf`)가 자체 지식의 참조 자리 가운데 스킬 · 업무 키트인 것(`sourcesOf` — 목록에서는 `withFolders` 가 한 번에)을 `sources` 로 싣고, `ProjectFolderBar` 가 그것을 띠로 보인다: 유형 아이콘 · 「스킬」/「업무 키트」 · 자리 이름 · 「읽기만 · 결과물은 이 프로젝트에」. 누르면 그 항목 화면(권한이 없으면 지금처럼 없는 항목). 1판의 「스킬 항목에 바로 연결된 프로젝트의 막대 「스킬」 표시」는 예전 연결을 위해 남겼다.

### 9. 「프로젝트에서」는 프로젝트 방에서 낸 고침 요청 (위임 판단 — 독립 검증 A4-3, 사용자 결정에 맞춤)

스킬의 개선 후보는 반영 요청이 있는 변형을 종류와 함께 보인다. 프로젝트 방에서 스킬을 고쳐 달라고 하면 fork 기능이 켜진 곳(보통)에서는 그 사람의 「내 fork」에 담기고 후보에도 「내 fork」로 오른다 — 사용자 말 「내 변형」 그대로다. fork 기능이 꺼진 곳의 짧은 변형은 `work.startChatWork` 가 프로젝트 방이면 `source.from_project` 를 남기고, `kindOf` 가 「프로젝트에서」로 보인다(예전처럼 스킬에 바로 연결된 프로젝트의 변형도 같은 낱말). 고쳐 달라고 하지 않은 프로젝트는 스킬에 아무것도 남기지 않으므로 후보도 없다.

### 10. 스킬의 공개 범위 말은 한 곳 (독립 검증 B1-2)

「전사 공유 · 구성원 공개 · 내 스킬 · 비공개 — 작성자만 실행」을 `src/knowledgeType.js` 의 `audienceOf` · `audienceWord` 하나로 두고, 「스킬」 탭(`FolderList`)과 「작업할 지식」(`projectPick`)이 같이 읽는다. 스킬 화면 머리의 표시(「전사 공유 스킬」)는 낱말이 달라 그대로 두었다.

## 여러 사용자 · 여러 대일 때

- 새 상태가 없다: 프로젝트 자체 지식(지금 있는 것)과 참조 자리 한 줄(`pro_folder_refs`, 지금 있는 테이블). 권한은 읽을 때마다 DB 로 본다(`REFS.resolve` · `runAccess`, 캐시 없음).
- 읽는 원본 띠의 목록은 방 목록에서 한 질의로 모은다(`sourcesOf` — 방마다 질의하지 않음).
- 고쳐 달라는 요청은 채팅의 길이라 자리 · 동시성 규칙(`folders/seats.js` — fork 하나에 실행 하나, 짧은 변형은 방마다)이 그대로다.
- 무거운 일이 늘지 않는다 — 프로젝트를 만들 때 git 저장소 하나(고른 것이 없을 때와 같음)와 행 하나.

## 그림

구조(지금 코드에 있는 것만):

```mermaid
classDiagram
  class FolderAttach {
    +rows : pickRows(list, skills)
    +pickType : all|knowledge|skill|kit
    +pick(row)
  }
  class projectPick {
    +skillMayWork(k)
    +pickRows(folders, skills, roles)
    +rowsOfType(rows, type)
    +chipWord(chosen)
  }
  class knowledgeType {
    +TYPE_ICON
    +audienceOf(k)
    +audienceWord(k)
  }
  class threadFolders {
    +projectFolder(user, folder)
    +linkPicked(user, thread, folder)
    +linkProject(user, thread, folder)
    +sourcesOf(folderIds)
    -sourceNote(folder, user)
    +prepareProjectWork(user, thread)
    +payloadOf(link, sources)
  }
  class projectFolder {
    +createFor(user, thread)
  }
  class refs {
    +add(folder, role, user, source, label)
    +resolve(folder, rel, user)
    +hint(link, user)
  }
  class work {
    +startChatWork(user, folder, text, threadId)
    +finishChatWork(...)
  }
  class skillForks {
    +kindOf(v) fork|project|...
    +candidates(folder, viewer)
  }
  class pro_thread_folders {
    thread_id
    folder_id
    mode
  }
  class pro_folder_refs {
    folder_id
    slot
    source_folder_id
  }
  FolderAttach --> projectPick
  projectPick --> knowledgeType
  threadFolders --> projectFolder : skill · kit
  threadFolders --> refs : slot
  threadFolders --> pro_thread_folders
  refs --> pro_folder_refs
  work --> skillForks : 반영 요청
  ProjectFolderBar ..> threadFolders : folder.sources
```

배포 변화 없음 — 새 서비스 · 파드 · 작업자 · 외부 의존 · 환경 설정이 없다. Lite BFF 와 화면만 바뀐다.

주 흐름 — 스킬을 고르고 일하기:

```mermaid
sequenceDiagram
  participant 정하윤 as 정하윤(화면)
  participant BFF
  participant DB as Postgres · git
  정하윤->>BFF: POST /api/threads {folder: 견적서-쓰기}
  BFF->>DB: access · runAccess
  alt 쓸 수 없음
    BFF-->>정하윤: 403 — 프로젝트 없음
  else
    BFF->>DB: 프로젝트 · 자체 지식(PF.createFor) · 참조 자리 「견적서-쓰기」
    BFF-->>정하윤: 프로젝트(띠 「스킬 · 견적서-쓰기 · 읽기만」)
    정하윤->>BFF: 첫 말(견적서 써 줘)
    BFF->>DB: 자체 지식 checkout + 안내(참조 자리 · 일하는 방법)
    Note over BFF: 에이전트가 자리/SKILL.md 를 읽고 결과물을 작업 폴더에
    BFF->>DB: 턴 끝 — 자체 지식 main 에 바로(스킬은 그대로)
  end
```

다른 길 — 고쳐 달라고 할 때 · 항목이 없는 설치 스킬:

```mermaid
sequenceDiagram
  participant 김서연 as 김서연(화면)
  participant BFF
  participant DB as Postgres · git
  김서연->>BFF: POST /folders/skills/회사-발표/open (항목이 없을 때)
  BFF->>DB: ensureSkillFolder(이름으로 먼저 찾음)
  김서연->>BFF: POST /api/threads {folder: slug} → 자체 지식 + 참조 자리
  김서연->>BFF: 「회사-발표 스킬의 표지 순서를 고쳐 줘」
  BFF->>BFF: skillMention 이 「다듬기」로 읽음
  BFF->>DB: 김서연의 「내 fork」(fork 꺼진 곳: 짧은 변형 · from_project)
  BFF->>DB: 반영 권한 없음 → 반영 요청(개선 후보 「내 fork」/「프로젝트에서」)
  Note over DB: 스킬 main · 프로젝트 지식은 그대로
```

## 재사용한 것

- 목록: `S.listFolders` · `SK.listSkills`(구성원 줄에 역할 · 지식에서 온 표시만 더함) · `templateMark.isKit` · `knowledgeType.js`(아이콘 표 · 공개 범위 말).
- 연결: `TF.projectFolder` · `folderFrom` · `PF.createFor`(고른 것이 없을 때의 자체 지식) · `REFS.add` · `REFS.resolve` · `refsHint` · `ownNote` · `linkProject`(지식).
- 고침: `skillMention` · `folderFor` · `readFolderEdit` · `work.startChatWork` · `finishChatWork` · `SF.forkFor` · `SK.requestMerge` · `SF.candidates`.

## Risks / Trade-offs

- **지식을 고른 프로젝트는 지금처럼** 그 지식의 프로젝트 변형에서 일하고 「반영」으로 원본에 넣는다. 사용자 말은 「지식이나 스킬이나 워크키트」 모두를 말하지만, 지식 프로젝트의 동작은 이미 여러 스펙(`project-room` 의 「반영」 · 포크 · 넘겨주기 · 드라이브 동기화 등)과 시험이 기대는 것이라 이 change 에서 바꾸지 않았다(위임 판단 — 범위). 지식 프로젝트도 읽는 원본으로 바꾸려면 `project-room` 의 「반영」 · 포크 · 넘겨주기 · 드라이브 동기화 스펙과 함께 고치는 후속 change 로 한다 — 그 필요는 오케스트레이터에게 보고해 사용자가 정한다.
- **업무 키트의 두 입구**: 고르기 창은 읽는 원본, 「이 키트로 일 시작」 · 채팅 카드는 작업 공간. 둘 다 결과물은 그 프로젝트에만 남고 키트는 요청할 때만 바뀌지만 모양이 다르다. 맞출지는 후속으로 정한다.
- 키트의 `.claude` 는 작업 폴더에 펼쳐지지 않고 참조 자리로 읽힌다. 서버 에이전트는 안내대로 도구로 읽지만, 「내 PC」 CLI 가 `.claude` 를 스스로 읽는 일은 이 입구에서는 없다.
- 「내 PC」 CLI 실행의 프로젝트 안내에는 「일하는 방법」 줄이 없다(참조 자리 안내는 지금처럼 있다).

## 결과

- 시험: 단위 PSP-U-01~06, 통합 PSP-I-00~06(개발 DB · git · 저장소), Playwright F-PSP-01~04 · F-TF-01~07(태블릿 가로 1280×800 터치 · 휴대폰 390 밝은 · 밤 · PC 1280 · 영어), 이웃 서버 시험. 결과와 사진은 `e2e/README.md` 187절과 이 폴더 `e2e/results/`.
- 독립 검증 1~4회차(1판)의 고칠 것 · ⚠️ 를 반영했고, 2판은 사용자 답에 맞춰 다시 검증한다.
