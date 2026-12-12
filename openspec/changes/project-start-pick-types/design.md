# ADR: 새 프로젝트의 「작업할 지식」 — 업무 키트 하나는 프로젝트의 바탕, 지식 · 스킬 여럿은 참조, 결과물은 프로젝트에만

- 상태: 구현 3판 · 2026-12-13 (구현 뒤에 쓴 설계 — 갈래 A). 1판은 고른 하나를 지식과 같은 프로젝트 연결(그 항목의 변형)로 붙였다. 2판은 사용자 답으로 스킬 · 업무 키트를 「읽는 원본」으로 바꿨다. 3판은 PO 피드백으로 업무 키트는 하나(프로젝트 지식에 바탕으로 깔림), 지식 · 스킬은 여럿(참조 · 짧은 목록과 필요할 때 읽기)으로 바꿨다.
- 결정 기록: D-1213-NN. 따로 결정 기록 파일은 없다. 결정 3 · 5 · 6 · 6-1 · 11 은 사용자 · PO 결정(2026-12-13, 오케스트레이터가 전함), 결정 1 · 2 · 4 · 9 · 12 는 위임받아 내린 판단, 결정 7 은 조사로 정했다. 결정 8 의 권한 거르기 · 9 · 10 은 독립 검증(verify.md)을 받고 더했다.
- 스펙: `openspec/specs/knowledge-types` 「새 프로젝트의 「작업할 지식」에서 업무 키트 하나와 지식 · 스킬 여럿을 고른다」(추가) · 「지식 목록의 탭은 …」 · 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」(수정), `project-room` 「프로젝트마다 프로젝트 폴더가 하나 있다」 · `template-folders` 「템플릿으로 시작하면 그 프로젝트만의 작업 공간이 생긴다」 · `folder-refs` 「참조는 구성하는 폴더의 편집자가 원본을 읽을 수 있을 때 더한다」 · `skill-lifecycle` 「메인 스킬에 개선 후보가 저절로 모인다」(수정)
- 설계 노트: 이 파일. 요청 녹화: 2026-12-13 05:53 대시보드(PO — proposal 승인 없이 곧바로 구현), 태블릿 가로 31초
- PR: #287 `feat/project-start-pick-types`(process-gpt-lite)
- 작업 보드: change `lite/project-start-pick-types`
- 앞선 change: `knowledge-types`(PR #271 — 지식 · 스킬 · 업무 키트는 한 항목의 유형). 이 change 는 그 위에서 만들었다.

## Context

**요청(받아쓰기).** 「이렇게 프로젝트를 시작할 때 지식을 고르기가 나오는데 여기에 지금 보면 지식 유형만 나와있어요 · 지식 뿐만 아니라 스킬도 고를 수가 있고 · 워크키트도 선택을 할 수 있어야 돼요 · 여기에 뭐 이렇게 아이콘이 있든지 선택 버튼이 있든지」. 녹화는 태블릿 가로 화면의 새 프로젝트 → 「지식 고르기」 목록이다.

**사용자 답(2026-12-13, 1판의 물을 것 「스킬 프로젝트의 결과물 자리」에).** 「프로젝트는 각 프로젝트별 실제 저장소 폴더가 남는다. 당연히 거기에만 결과가 남는다. 지식이나 스킬이나 워크키트에 대한 변경을 요구할때만 내 변형으로 남고 PR이 된다. 그렇게 예전에 이야기한적이 있다.」

**PO 피드백(2026-12-13 08:05, 대시보드 — 받아쓰기 낱말: 스킨=스킬, 디베이젼트 · divant=deepagents, 「억세스에서 프로그레스 디스 클로저」=progressive disclosure).** 「그 스킬은 언제든지 업무를 수행하던 그런 상황 속에서 라우터에 의해서 불려져서 사용될 수 있어 그래서 직접 지정하지 않아도 사용될 수 있고 업무 키트나 스킬 이런 것들 다 이제 참조라고 볼 수 있는데 업무 키트는 템플릿에 가깝지 그러니까 일을 하는 스킬과 지식이 통째로 들어있는 일을 디베이젼트가 밑바닥에 깔고 갈 수 있는 바탕이란 말이지 그렇기 때문에 업무 키트는 업무 템플릿은 한 개만 선택할 수 있고 이 divant가 동작하는 그 프로젝트의 구조가 된다는 특징이고 지식과 스킬은 하나 이상이 선택될 수 있고 특히 지식과 스킬은 언제든지 업무 중에 디베이전트가 추가로 … progressive disclosure 를 통해서 가져올 수 있는 그런 상황이 될 거야」

**지금 코드(이 change 전).**

- `FolderAttach.vue` — 새 프로젝트의 「이 프로젝트가 작업할 지식」과 채팅의 「지식 붙이기」가 같은 목록. 목록은 `GET /folders` 뿐이라 스킬이 없고, 줄마다 같은 폴더 아이콘, 하나만 고른다.
- `POST /api/threads {folder}` → `TF.projectFolder`(확인) → `TF.linkProject`(`pro_thread_folders` mode `project`; 업무 키트면 `TPL.makeWorkspace` 로 키트 저장소의 전용 작업 공간). 고른 것이 없으면 `PF.createFor` 가 프로젝트 자체 지식을 만든다(그 방의 턴은 거기 main 에 바로 들어감).
- `folderFrom` — 처음부터 스킬로 만든 항목은 「스킬은 붙일 수 없어요.」 400.
- 참조 자리(`folders/refs.js`) — 관리형 지식이 다른 지식을 읽기만 하는 자리. 처음부터 스킬인 항목은 원본이 될 수 없었다(400). 턴에는 자리 목록만 안내되고(`refsHint`), 내용은 `folder_files` · `folder_read` 로 필요할 때 읽는다.
- 스킬 목록 안내(`memberSkillsNote` 등): 「- '<이름>': <설명> — <SKILL.md 자리>」 목록을 주고 맞으면 그 SKILL.md 를 읽게 한다.
- 채팅의 고쳐 달라는 말(`lib/agent.js` — 스킬은 모델 읽기 `skillMention`, 지식은 이름 판정 `folderFor`)은 그 항목의 변형(스킬은 그 사람의 「내 fork」)에서 일하고 반영 요청이 된다(`folders/work.js`).

## Goals / Non-Goals

**Goals:**
- 「작업할 지식」에 세 유형이 한 목록, 줄마다 유형 아이콘, 「전체 · 지식 · 스킬 · 업무 키트」 고르기.
- 업무 키트는 **하나**, 프로젝트 지식에 **바탕으로 깔림**. 지식 · 스킬은 **여럿**, **참조**(짧은 목록 + 필요할 때 읽기). 고르지 않은 스킬 · 지식도 그대로 쓰임.
- 결과물은 프로젝트 지식에만. 원본은 고쳐 달라고 할 때만 그 사람의 변형 · 반영 요청이 된다.
- 권한은 지금과 같다. 태블릿 가로 · 휴대폰 · PC, 밝은 · 밤, 영어.

**Non-Goals:**
- 예전처럼 한 항목(`folder`)을 보내 지식에서 일하는 프로젝트(API · 다른 길) — 지금처럼 둔다(결정 12).
- 업무 키트 화면의 「이 키트로 일 시작」 · 채팅 확인 카드의 작업 공간 — 지금처럼(스펙 `template-folders`).
- 프로젝트를 만든 뒤 바탕 · 참조를 바꾸는 화면, 「내 PC」 CLI 실행의 안내.

## Decisions

### 1. 목록은 화면이 두 목록을 합친다 — `src/projectPick.js` (위임 판단)

`pickRows(folders, skills)` 가 `GET /folders`(지식 · 업무 키트)와 `GET /folders/skills`(스킬)를 줄 목록 하나로 만든다. 줄마다 `type`(knowledge · skill · kit) · `icon` · 이름 · 주소 · 역할(또는 공개 범위). 차례는 탭 차례(지식 → 스킬 → 업무 키트), 유형 안에서는 각 목록의 차례 그대로다. 「업무 키트인가」는 지식 목록과 같은 `isKit`(`templateMark.js`)로 정한다 — 레인이 읽기만 하는 「레인 키트」는 지식이다. 유형 고르기(`rowsOfType`) · 개수(`typeCounts`) · 고르기(`togglePick` — 결정 11) · 칩의 말(`chipWord`) · 보내는 모양(`picksBody`)도 이 파일에 있다. 화면 없는 순수 함수라 서버 시험(PSP-U)이 그대로 부른다. 두 GET 은 목록을 열 때 동시에 보내고, 스킬 목록을 읽지 못하면 빈 목록으로 둔다.

고르지 않은 안: 서버에 「프로젝트 후보」 GET 을 새로 둔다 — 지식 목록 · 스킬 목록의 질의와 권한 계산을 한 번 더 쓰게 된다.

### 2. 권한 — 화면은 지금 보이는 것 가운데 고를 수 있는 것만, 서버는 지금 규칙 그대로 (위임 판단)

- 업무 키트: 그 키트로 일을 시작할 수 있는 역할(실행 이상 — 「이 키트로 일 시작」과 같음). 서버는 `folderFrom(need 'runner')` + `TPL.isTemplate`(아니면 400).
- 지식: 참조로 읽기만 하므로 보기 이상(스펙 `folder-refs` 「원본 구성원(보기 이상)」과 같음). 서버 `folderFrom(need 'viewer')`.
- 스킬(`skillMayWork`): 내 스킬 · 회사 공유 · 구성원이면서 역할이 실행 이상이고 공개 범위가 「구성원」이거나 지식에서 온 스킬. 이를 위해 `listSkills` 의 구성원 줄에 그 사람의 역할과 `fromKnowledge` 를 실었다. 서버는 실행 이상(`S.access(…, 'runner')`)과, 처음부터 스킬로 만든 항목이면 `SK.runAccess`(작성자 · 회사 공유 · 담당자 · 「구성원 공개」의 실행 이상 구성원 — 「내 fork」를 만들 수 있는 사람과 같은 판단)를 본다. 그 밖이면 403.
- 참조는 20개까지(`MAX_PICKS`) — 넘으면 400.
- 프로젝트에 함께하는 사람은 프로젝트 지식에서는 지금처럼 일하고, 참조 자리는 `REFS.resolve` 가 읽을 때마다 그 사람의 원본 권한으로 본다. 예전처럼 처음부터 스킬인 항목에 바로 연결된 프로젝트(결정 12)에서는 함께하는 사람의 턴(`folderOpenTo`)이 역할(편집 이상)에 더해 `runAccess` 를 본다(독립 검증 2회차 A2-2).

화면이 서버보다 넓은 경우는 없다 — 시험 PSP-I-01 · 03 · F-PSP-02 · 03.

### 3. 새 프로젝트는 언제나 자기 프로젝트 지식 — 업무 키트는 깔고, 지식 · 스킬은 참조 자리 (사용자 · PO 결정 2026-12-13)

`POST /api/threads {kit, refs}` → `TF.projectPicks`(확인 — 거절이면 프로젝트를 만들지 않음) → `TF.linkStart`:
1. `PF.createFor` — 고른 것이 없을 때와 같은 프로젝트 자체 지식(그 방의 턴이 main 에 바로 들어감, 목록에 없음, 사람은 프로젝트의 사람).
2. 업무 키트가 있으면 `PF.seedFromKit` — 결정 5.
3. 지식 · 스킬마다 `REFS.add(own, 'owner', user, {source, label})` — 참조 자리(자리 이름 = 이름, 키트 파일과 겹치면 번호). 원본의 main 을 읽기만 하고, 읽을 때마다 읽는 사람의 원본 권한을 본다.

- 고른 항목의 원본에는 변형 · 작업 공간 · 커밋이 생기지 않는다. 결과물은 프로젝트 지식에만 남는다 — 사용자 말 「거기에만 결과가 남는다」.
- 원본을 고쳐 달라는 말은 새 길을 만들지 않고 채팅의 길을 그대로 탄다: 스킬은 모델 읽기(`skillMention`)가 「다듬기」로 읽으면 그 사람의 「내 fork」(`folderTurn` → `work.startChatWork`), 지식 · 업무 키트는 이름 판정(`folderFor`)과 고침 판정(`readFolderEdit`)을 거쳐 짧은 변형. 반영 권한이 없는 사람의 것은 반영 요청(개선 후보)이 된다 — 사용자 말 「변경을 요구할때만 내 변형으로 남고 PR이 된다」.
- `refs.add` 의 「처음부터 스킬인 항목은 원본이 될 수 없다」는 **구성하는 지식이 프로젝트 자체 지식일 때만** 풀었다(`S.projectOf`). 다른 지식의 참조 원본은 지금처럼 안 된다.

고르지 않은 안:
- (1판) 고른 하나와 같은 연결 — 그 항목의 프로젝트 변형(키트는 작업 공간)에서 일한다. 결과물이 원본 저장소의 변형에 쌓인다. 사용자가 고르지 않았다.
- (2판) 업무 키트도 참조 자리로 — 키트의 `.claude` 가 작업 폴더에 펼쳐지지 않아 「밑바닥에 깔고 가는 바탕」이 되지 못한다. PO 가 고치게 했다.
- 프로젝트 하나에 연결 여럿(`pro_thread_folders` 에 줄 여럿) — 그 테이블은 방마다 한 줄(`on conflict (thread_id)`)이고, 막대 · 반영 · 함께하는 사람의 권한을 나눠야 한다. 참조 자리가 이미 「읽기만, 읽는 사람의 권한」을 지킨다.
- 지식 · 스킬 파일을 프로젝트 지식에 복사 — 원본과 갈라지고, 원본이 바뀌어도 따라가지 않는다.

### 4. 아직 항목이 없는 설치 스킬은 고를 때 항목을 만든다 (위임 판단)

설치 스킬 가운데 아무도 열지 않은 것(`folder: null`)을 누르면 화면이 `F.openSkill(name)`(= 「스킬」 탭에서 그 스킬을 열 때와 같은 `POST /folders/skills/:name/open` → `ensureSkillFolder`)으로 항목을 만든 뒤, 그 주소로 고른다(`picksBody` 는 id 가 없으면 주소를 보내고 서버 `folderFrom` 은 둘 다 받는다). 그 줄에는 잠깐 「여는 중…」. `ensureSkillFolder` 는 이름으로 먼저 찾으므로 두 번 골라도 항목은 하나다(PSP-I-04).

고르지 않은 안: 프로젝트를 만들 때 서버가 이름으로 항목을 만든다 — `POST /api/threads` 에 입력과 권한 확인이 하나 더 생긴다.

### 5. 업무 키트는 하나 — 프로젝트 지식에 바탕으로 깔린다 (PO 결정 2026-12-13)

`PF.seedFromKit(own, kit, user)` 가 키트 main 의 지금 판을 `git archive` 로 꺼내(링크는 버림, 서버의 `.gitattributes` 는 프로젝트 지식의 것) 프로젝트 지식에 한 커밋으로 깐다. 키트의 참조 자리도 같은 자리 · 이름으로 더한다(이 사람이 원본을 읽을 수 없어 더할 수 없는 자리는 기록에만 남기고 뺀다). 어디서 왔는지(`settings.kit` = 키트 id · 주소 · 이름 · 판 · 결과물 자리 — `TEMPLATE.md` 의 outputs)를 남긴다. 그래서 서버 에이전트(deepagents)의 작업 폴더에 키트의 CLAUDE.md · `.claude/agents` · `.claude/skills` · TEMPLATE.md · 양식이 그대로 있다 — PO 말 「밑바닥에 깔고 갈 수 있는 바탕 … 프로젝트의 구조」(「내 PC」 실행은 「Risks」).

- 하나만: 키트는 프로젝트의 구조라 둘을 겹쳐 깔 수 없다. 고르기 창에서 라디오, 서버도 `kit` 하나만 받는다.
- 깔린 파일은 그 프로젝트의 것이다(위임 판단 — 독립 검증 7회차 물을 것): 템플릿의 사본이라 프로젝트의 사람(주인 · 수락한 참여자)이 읽고 고친다. 키트의 구성원이 아닌 참여자도 그렇다. 키트의 참조 자리는 사본이 아니라 자리라서 지금처럼 읽는 사람의 원본 권한대로다. 참여자에게 키트 파일을 숨기려면(초대할 때 경고 · 파일도 권한대로) 후속 change 로 한다.
- 실행 설정은 키트를 고칠 수 있는 사람만(독립 검증 8회차 A3-1): 키트를 고칠 수 없는 사람(실행 구성원)이 고르면 키트의 실행 설정 파일(`.claude/settings.json` 등 — `localAgents/chat.js` `RUN_SETTINGS`, 데스크톱이 끄는 것과 같은 목록)은 깔지 않고, 머리말에 실행 키가 있는 파일(`kit.js` `frontRuns`)은 `settings.kit.runsOff` 에 남긴다 — 작업 공간에서 「내 PC」 실행이 그것을 끄는 규칙(스펙 `template-folders`)과 같은 뜻이다. 지금 「내 PC」 실행은 프로젝트 자체 지식에서 일하지 않으므로(`localAgents/chat.js folderFor`) 머리말 실행 키가 켜지는 길은 없다. 그 길이 생기면 `runsOff` 를 읽어 끈다.
- 깔지 못하면 프로젝트를 만들지 않는다: `linkStart` 가 자체 지식을 지우고(`PF.dropOwn`) 409 `kit_seed` 를 던지면 `POST /api/threads` 가 방을 지우고 그 까닭을 돌려준다 — 화면은 보낸 글을 입력창에 돌려놓는다. `git archive` 는 파일로 먼저 받아(파이프가 git 의 실패를 숨기지 않게) 판이 없으면 실패로 본다.
- 키트 자체는 바뀌지 않는다: 프로젝트 안에서 깔린 양식을 고치는 것은 그 프로젝트의 일이다. 키트를 고쳐 달라는 말은 결정 3 의 채팅 길(키트의 짧은 변형 · 반영 요청)로 간다.
- 업무 키트 화면의 「이 키트로 일 시작」 · 채팅 확인 카드는 이 change 의 고르기 창이 아니어서 지금의 작업 공간을 그대로 쓴다(「Risks」).

고르지 않은 안: 키트의 작업 공간(변형) — 결과물이 키트 저장소의 가지에 남는다(사용자 말과 다름). 참조 자리 — 결정 3 의 (2판).

### 6. 턴은 짧은 목록을 받고 필요할 때 읽는다 — progressive disclosure (PO 결정)

프로젝트 자체 지식의 턴 안내 = `ownNote`(작업 폴더 · 파일 목록) + 참조 자리 안내(`refsHint` — 자리 이름과 원본만, 이미 있는 짧은 목록) + `sourceNote`:
- 바탕 키트: 「작업 폴더의 CLAUDE.md · .claude · TEMPLATE.md 를 따라, 결과물은 '<outputs>/' 아래」.
- 고른 스킬: 스킬 목록과 같은 꼴(`memberSkillsNote` 의 「- '<이름>': <설명> — <SKILL.md 자리>」) — 자리는 프로젝트 지식의 참조 자리 `'<자리>/SKILL.md'`, 읽는 길은 지금의 `folder_read`. 설명은 항목의 설명(SKILL.md 의 description). 본문은 넣지 않는다.
- 고른 지식: 「[이 프로젝트가 고른 지식] '<자리>' … 필요할 때 folder_files · folder_read 로」.
- 고르기는 먼저 쓰라는 뜻일 뿐: 「고르지 않은 스킬도 지금처럼 쓸 수 있어요」 · 「다른 지식도 지금처럼 찾아 읽을 수 있어요」. 설치된 회사 스킬 · 내 비공개 스킬 · 구성원 스킬과 라우터 · 스킬 읽기 · 지식 찾기는 하나도 바꾸지 않았다 — PO 말 「직접 지정하지 않아도 사용될 수 있고」(PSP-I-04 가 고르지 않은 구성원 스킬이 스킬 목록에 그대로인 것을 본다).
- 결과물은 이 프로젝트 지식에, 원본은 읽기만, 고쳐 달라는 요청은 따로.

판단은 원본의 종류(구조) · 권한으로만 하고 사람의 말을 읽지 않는다. 1판의 `skillNote` 는 없앴다.

고르지 않은 안: 고른 스킬의 SKILL.md 본문을 안내에 넣기 — 많이 고를수록 매 턴이 길어지고, 「필요할 때 가져온다」는 PO 말과 다르다. 새 목록 형식 · 새 읽기 도구 — 지금의 목록 꼴과 `folder_read` 로 된다.

### 6-1. 결과물 자리 — 프로젝트 지식에만 (사용자 결정 2026-12-13)

1판의 위임 판단 (가)(결과물도 그 스킬 항목의 프로젝트 변형에, 반영할 때 사람이 본다)는 사용자 답으로 뒤집혔다. 결과물은 프로젝트 자체 지식에만 남고(결정 3), 원본은 고쳐 달라고 할 때만 그 사람의 변형으로 반영 요청이 된다. 1판의 (나)가 사용자 답에 가장 가깝고, 「연결이 둘」이라는 걱정은 참조 자리(한 연결 + 읽기 자리)로 풀었다. (다)는 필요 없어졌다.

### 7. 아이콘은 한 곳 — `TYPE_ICON`

`src/knowledgeType.js` 에 `TYPE_ICON = { knowledge: 'folder', skill: 'agent', kit: 'branch' }` 를 두고 `TypePick.vue`(지역 상수를 없앰)와 `FolderAttach.vue` 가 같이 읽는다. 색은 지식 목록 · 유형 고르기와 같다(지식 #e2a93b · 연결형 #4a5f9a · 스킬 #7b5cd6 · 업무 키트 #6b4fc8). 채팅의 「지식 붙이기」도 같은 줄 그림을 쓰므로 지식 · 업무 키트 줄에 아이콘이 더해진다.

### 8. 프로젝트 위의 띠 — 바탕과 참조, 보는 사람의 권한대로

프로젝트 자체 지식에는 막대가 없다(지금도). 연결 페이로드(`payloadOf`)가 `kit`(바탕 키트 이름 · 주소 — `settings.kit`)와 `sources`(자체 지식의 참조 자리 — `sourcesOf`, 목록에서는 `withFolders` 가 한 질의로)를 싣고, `ProjectFolderBar` 가 띠로 보인다: 「업무 키트 · <이름> · 바탕」, 참조마다 유형 아이콘 · 「지식」/「스킬」 · 이름, 「참조는 읽기만 · 결과물은 이 프로젝트에」. 참조는 `sourcesFor` 가 보는 사람의 원본 권한으로 거른다(검증 5회차 A4-3 — 스펙 `folder-refs` 의 잠긴 자리와 같음): 읽을 수 없으면 `{slot, label, locked}` 만(유형 · 주소 없음). 보는 사람이 없는 페이로드는 프로젝트 주인의 보기로 만들고, 방 알림의 구성원 사본은 `memberView` 가 모두 잠근다(구성원 자신의 보기는 자기 프로젝트 목록에서 온다).

### 9. 「프로젝트에서」는 프로젝트 방에서 낸 고침 요청 (위임 판단 — 독립 검증 A4-3)

스킬의 개선 후보는 반영 요청이 있는 변형을 종류와 함께 보인다. 프로젝트 방에서 스킬을 고쳐 달라고 하면 fork 기능이 켜진 곳(보통)에서는 그 사람의 「내 fork」에 담기고 후보에도 「내 fork」로 오른다 — 사용자 말 「내 변형」 그대로다. fork 기능이 꺼진 곳의 짧은 변형은 `work.startChatWork` 가 프로젝트 방이면 `source.from_project` 를 남기고, `kindOf` 가 「프로젝트에서」로 보인다(예전처럼 스킬에 바로 연결된 프로젝트의 변형도 같은 낱말). 고쳐 달라고 하지 않은 프로젝트는 스킬에 아무것도 남기지 않으므로 후보도 없다.

### 10. 스킬의 공개 범위 말은 한 곳 (독립 검증 B1-2)

「전사 공유 · 구성원 공개 · 내 스킬 · 비공개 — 작성자만 실행」을 `src/knowledgeType.js` 의 `audienceOf` · `audienceWord` 하나로 두고, 「스킬」 탭(`FolderList`)과 「작업할 지식」(`projectPick`)이 같이 읽는다.

### 10-1. 참조 자리의 이름은 고른 항목의 이름 (위임 판단 — 독립 검증 8회차 물을 것)

`folder-refs` 는 이름을 주지 않으면 「참조 N」으로 둔다. 고르기 창에서 고른 지식 · 스킬은 그 이름을 자리 이름으로 쓴다 — 고른 사람이 그 이름을 붙인 자리로 본다(참조를 더할 때 이름을 주는 것과 같다). 자리 이름은 프로젝트의 모든 사람에게 보이지만, 원본을 읽을 수 없는 사람에게는 이름만 잠긴 채 보이고 유형 · 주소 · 내용은 없다(결정 8). 고르지 않은 안: 「참조 N」 — 고른 사람에게도 안내 · 띠가 「참조 1 · 참조 2」가 되어 무엇을 골랐는지 알 수 없다. 이름을 고치는 칸 — 고르기를 무겁게 한다(자리 이름은 프로젝트 지식 화면에서 지금처럼 바꿀 수 있다).

### 11. 고르기 창 — 키트는 라디오, 지식 · 스킬은 체크, 「완료」 (PO 결정)

`togglePick`(순수 함수): 키트는 하나 — 다른 키트는 바꾸고 같은 키트는 뺀다. 지식 · 스킬은 누를 때마다 넣고 뺀다. 창은 고르는 동안 열려 있고, 아래 「업무 키트 1 · 참조 N」 · 「완료」. 칩은 고른 것마다(키트 「· 바탕」, 지식 · 스킬 「· 참조」, ×로 빼기)와 「＋ 더 고르기」. 「＋ 새 지식」은 없앴다 — 새 프로젝트는 언제나 자기 프로젝트 지식이 있어서, 이름만 지어 빈 공유 지식을 만들고 그 변형에서 일하던 길은 사용자 말(결과물은 프로젝트에만)과 맞지 않는다(위임 판단).

### 12. 예전 한 항목 요청(`folder`)은 남긴다 (위임 판단)

화면은 더는 `folder` 를 보내지 않지만, 지식 하나를 보내 그 변형에서 일하는 프로젝트를 만드는 요청은 다른 시험 · 길(드라이브 동기화 · 참조 · 메일 · 멘션 시험 등)이 쓰고 `project-room` 의 「반영」 · 포크 · 넘겨주기가 기댄다. 그래서 그 모양은 지금처럼 받고(`linkPicked` → `linkProject`), 스킬 · 키트가 오면 새 길(`linkStart`)로 보낸다.

## 여러 사용자 · 여러 대일 때

- 새 상태가 없다: 프로젝트 자체 지식(지금 있는 것), 참조 자리 줄(`pro_folder_refs`, 지금 있는 테이블), 자체 지식의 `settings.kit` 한 칸. 권한은 읽을 때마다 DB 로 본다(`REFS.resolve` · `runAccess` · `sourcesFor`, 캐시 없음).
- 띠의 참조 목록은 방 목록에서 한 질의로 모은다(`sourcesOf`).
- 키트 깔기는 프로젝트를 만들 때 한 번 — `git archive` 하나와 커밋 하나, 색인은 뒤에서(지금 「새 지식」 올리기와 같은 무게). 키트가 아주 크면 첫 응답이 그만큼 늦는다.
- 고쳐 달라는 요청은 채팅의 길이라 자리 · 동시성 규칙(`folders/seats.js`)이 그대로다.

## 그림

구조(지금 코드에 있는 것만):

```mermaid
classDiagram
  class FolderAttach {
    +rows : pickRows(list, skills)
    +pickType : all|knowledge|skill|kit
    +pick(row) togglePick
  }
  class projectPick {
    +skillMayWork(k)
    +pickRows(folders, skills, roles)
    +togglePick(picks, row)
    +picksBody(picks)
    +chipWord(chosen)
  }
  class knowledgeType {
    +TYPE_ICON
    +audienceOf(k)
    +audienceWord(k)
  }
  class threadFolders {
    +projectPicks(user, kit, refs)
    +linkStart(user, thread, kit, refs)
    +linkPicked(user, thread, folder)
    +sourcesOf(folderIds)
    +sourcesFor(list, viewer)
    -sourceNote(folder, user)
    +prepareProjectWork(user, thread)
    +payloadOf(link, sources, viewer)
  }
  class projectFolder {
    +createFor(user, thread)
    +seedFromKit(own, kit, user)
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
  class pro_folders {
    settings.project
    settings.kit
  }
  FolderAttach --> projectPick
  projectPick --> knowledgeType
  threadFolders --> projectFolder : 자체 지식 · 키트 깔기
  threadFolders --> refs : 참조 자리
  threadFolders --> pro_thread_folders
  projectFolder --> pro_folders
  refs --> pro_folder_refs
  work --> skillForks : 반영 요청
  ProjectFolderBar ..> threadFolders : folder.kit · folder.sources
```

배포 변화 없음 — 새 서비스 · 파드 · 작업자 · 외부 의존 · 환경 설정이 없다. Lite BFF 와 화면만 바뀐다.

주 흐름 — 업무 키트 하나와 참조 둘로 시작해 일하기:

```mermaid
sequenceDiagram
  participant 김서연 as 김서연(화면)
  participant BFF
  participant DB as Postgres · git
  김서연->>BFF: POST /api/threads {kit: 영업 키트, refs: [회의록-정리, 견적 안내]}
  BFF->>DB: projectPicks — 키트 실행 이상 · 지식 보기 이상 · 스킬 실행 이상(+runAccess)
  alt 거절
    BFF-->>김서연: 403 · 400 — 프로젝트 없음
  else
    BFF->>DB: 프로젝트 · 자체 지식(createFor) · 키트 main 깔기(seedFromKit, settings.kit) · 참조 자리 둘
    BFF-->>김서연: 프로젝트(띠 「업무 키트 · 바탕」 · 「스킬 · 지식 · 참조는 읽기만」)
    김서연->>BFF: 첫 말
    BFF->>DB: 자체 지식 checkout + 안내(바탕 키트 · 짧은 목록: 참조 자리 · 스킬 이름 · 설명 · SKILL.md 자리)
    Note over BFF: 에이전트가 필요할 때 folder_read 로 읽고(고르지 않은 스킬도 그대로), 결과물을 작업 폴더에
    BFF->>DB: 턴 끝 — 자체 지식 main 에 바로(키트 · 원본은 그대로)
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
  김서연->>BFF: POST /api/threads {refs: [slug]} → 자체 지식 + 참조 자리
  김서연->>BFF: 「회사-발표 스킬의 표지 순서를 고쳐 줘」
  BFF->>BFF: skillMention 이 「다듬기」로 읽음
  BFF->>DB: 김서연의 「내 fork」(fork 꺼진 곳: 짧은 변형 · from_project)
  BFF->>DB: 반영 권한 없음 → 반영 요청(개선 후보 「내 fork」/「프로젝트에서」)
  Note over DB: 스킬 main · 프로젝트 지식은 그대로
```

## 재사용한 것

- 목록: `S.listFolders` · `SK.listSkills`(구성원 줄에 역할 · 지식에서 온 표시만 더함) · `templateMark.isKit` · `knowledgeType.js`(아이콘 표 · 공개 범위 말).
- 프로젝트: `TF.folderFrom` · `PF.createFor`(고른 것이 없을 때의 자체 지식) · `REFS.add` · `REFS.resolve` · `refsHint` · `ownNote` · `linkProject`(예전 한 항목 지식) · `TPL.infoOf` · `TPL.outputsOf`(키트의 결과물 자리).
- 읽기: 스킬 목록 꼴(`memberSkillsNote`) · `folder_files` · `folder_read`.
- 고침: `skillMention` · `folderFor` · `readFolderEdit` · `work.startChatWork` · `finishChatWork` · `SF.forkFor` · `SK.requestMerge` · `SF.candidates`.

## Risks / Trade-offs

- **예전 한 항목 요청의 지식 프로젝트**는 지금처럼 그 지식의 변형에서 일한다(결정 12). 화면에서는 더 만들 수 없지만 API 로는 만들 수 있다. 없앨지는 그 요청을 쓰는 길을 옮기는 후속 change 에서 정한다.
- **업무 키트의 두 입구**: 고르기 창은 바탕(프로젝트 지식), 「이 키트로 일 시작」 · 채팅 카드는 작업 공간. 둘 다 결과물은 그 프로젝트에만 남고 키트는 요청할 때만 바뀌지만 모양이 다르다. 맞추는 일은 후속으로 한다(위임 판단 — 범위).
- 깔린 키트는 그 순간의 판이다. 키트가 나중에 바뀌어도 프로젝트의 바탕은 따라가지 않는다(템플릿의 뜻). 따라가게 할지는 후속.
- **「내 PC」 CLI 실행은 범위 밖이다**: 프로젝트 자체 지식의 프로젝트에서 「내 PC」 실행은 지금처럼 그 사람의 개인 작업 자리에서 돈다(`localAgents/chat.js folderFor` — 자체 지식이면 `personalWhere`). 그래서 그 실행은 깔린 키트 · 참조 자리 · 결과물 자리를 받지 않는다. 바탕 프로젝트의 「내 PC」 실행을 프로젝트 지식에서 돌리는 일(그때 `runsOff` 로 키트의 실행 설정을 끈다)은 후속 change 로 한다. 「이 키트로 일 시작」의 작업 공간 프로젝트는 지금처럼 작업 공간에서 돈다(스펙 `template-folders` 수정).
- 참조가 많으면 안내 목록이 길어진다 — 20개 상한, 본문은 넣지 않음.

## 결과

- 시험: 단위 PSP-U-01~07, 통합 PSP-I-00~06(개발 DB · git · 저장소), Playwright F-PSP-01~04 · F-TF-01~07(태블릿 가로 1280×800 터치 · 휴대폰 390 밝은 · 밤 · PC 1280 · 영어), 이웃 서버 시험. 결과와 사진은 `e2e/README.md` 187절과 이 폴더 `e2e/results/`.
- 독립 검증 1~5회차의 고칠 것 · ⚠️ 를 반영했고, 3판(PO 피드백)으로 다시 검증한다.
