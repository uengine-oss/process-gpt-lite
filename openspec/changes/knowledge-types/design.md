# ADR: 새 지식은 파일 구조로 유형이 정해진다 — 지식 · 스킬 · 업무 키트, 업무 키트는 지금의 「템플릿」이다

- 상태: 초안 · 2026-12-10(구현 전 — 독립 검증만). 구현은 folders-to-knowledge · skill-size-no-limit가 main에 들어간 뒤에 시작한다(아래 「열린 change와의 겹침」).
- 결정 기록: D-1210-NN. 사용자 요청은 Context에 그대로 옮겼다. 결정 1 · 3 · 4 · 5 · 6 · 9는 위임받아 내린 판단이고, 결정 2 · 7 · 8 · 10은 조사로 정했다. 사람에게 확인할 사항은 「확인할 것」에 모았다.
- 스펙: `knowledge-types`(ADDED 7), `folder-skills`(MODIFIED 3), `template-folders`(MODIFIED 5), `chat-to-project`(MODIFIED 1)
- 설계 노트: 이 문서
- PR: 없음(가지 `feat/knowledge-types`만 push)
- 작업 보드: change `knowledge-types`(고치는 change: `folder-as-skill`)

## Context

**2026-12-10 08:39** 채팅 요청(원문은 proposal.md). 요지는 다음과 같다. 「새 지식」으로 등록했는데 내용이 스킬이면 「스킬로 등록하시겠습니까?」를 다시 묻지 말고 바로 스킬로 등록한다. `.claude` 아래 에이전트 · 스킬이 든 묶음은 지식도 스킬도 아닌 세 번째 유형이다(예전 이름은 「챔피언 템플릿」 · 「템플릿」). 사용자가 고른 이름은 「업무 키트」다. 탭 순서는 「지식 · 스킬 · 업무 키트 · 휴지통」이다.

### 지금 구현(origin/main aea5e41f — 검토 대상)

| 영역 | 지금 동작 | 검토 대상 |
|---|---|---|
| 폴더 올리기 · 미리 보기 | 컴퓨터의 폴더를 폴더 목록에 놓아 새 폴더로 등록하면 파일을 훑어 미리 보기를 연다. 제외 규칙 · 열쇠 모양 검사 · 한도를 적용한 뒤 새 폴더를 만들고, 묶음 요청으로 올린다. 놓은 폴더의 맨 위에 `SKILL.md`가 있고 체크되어 있으면(`skillOnly`) 폴더는 만들지 않고 스킬 하나만 등록한다. 하위 스킬은 체크하지 않은 상태로 두고, 올린 뒤에 등록할지 묻는다. 폴더 칸에 놓으면 그 폴더에 더한다. | `src/components/folders/FolderDropSheet.vue` · `src/folderDrop.js` · `src/components/folders/FolderList.vue`(놓기 · 「새 폴더」 창) |
| 스킬을 알아보고 묻기 | 색인 과정에서 main에 처음 나타난 `SKILL.md`를 찾으면 띠와 카드 하나로 묻는다. 묻는 상태는 폴더 행의 `settings.skill_offer`에 두고, 행을 잠근 채 바꾼다. 「등록」은 그 하위 폴더를 내 스킬(비공개)로 만든다. 원래 폴더는 남고, 나중에 원래 폴더가 바뀌면 스킬에 개선 후보가 생긴다. 미리 보기에서 체크한 것은 10분 동안 묻지 않는다(`quiet`). 프로젝트 · 스킬 · 연결형 폴더에서는 묻지 않는다. | `server/lib/folders/skillOffer.js` · `src/components/folders/SkillOfferPanel.vue` · `src/skillFind.js`(화면 쪽 같은 판정) · `server/lib/folders/indexer.js`(새 `SKILL.md`를 알림) |
| 스킬 목록 · 「＋ 스킬 추가」 | 설정 › 스킬은 회사 설치본과 내 비공개 스킬을 함께 보여 준다. 「＋ 스킬 추가」(폴더 · ZIP · 채팅)는 미리 보기의 스킬 모드를 사용한다. 폴더 목록의 「스킬」 탭은 스킬 폴더 목록이다. | `src/components/SkillList.vue` · `FolderList.vue`(스킬 탭) |
| 템플릿 폴더 | 소유자가 「템플릿으로 지정」하면 `settings.template = {by, at}`이 생긴다. 목록에 「템플릿」 표시가 붙고, 띠 · 「템플릿으로 시작」으로 전용 작업 공간(변형 `var/t/…`)을 만든다. 「원본에 반영 요청」 · 채팅 추천 · 레인이 읽는 「레인 템플릿」 표시도 있다. 관리형만 지정할 수 있고, 작업 · 프로젝트 폴더는 지정을 거절한다. | `server/lib/folders/templates.js` · `src/components/folders/templateMark.js` · `FolderDetail.vue`(띠 · 지정 · 시작) |
| 챔피언 폴더 · 에이전트 자산 | 데스크톱 앱에서 고른 내 PC 폴더를 미리 보여 준 뒤 관리형 폴더로 올린다(`settings.champion`, 「내 PC 에서 올림」). main이 바뀔 때마다 위치 규칙(`kit-places.json` — 데스크톱과 같은 데이터)으로 에이전트 자산을 찾아 `pro_folder_kit`에 둔다. 폴더 줄에는 자산 수 한 줄, 폴더 화면에는 「에이전트 자산」 탭이 있다. | `server/lib/folders/kit.js` · `kit-places.json` · `src/components/folders/KitTab.vue` · `SourceSheet.vue` · `src/desktopFolders.js` |
| 목록 탭 | 탭은 「폴더 · 스킬 · 휴지통」이고(`?tab=skills` · `?tab=trash`), 폴더 목록에서는 스킬 폴더 · 프로젝트 폴더를 제외한다. | `FolderList.vue` · `server/lib/folders/service.js`(목록) |
| 파일이 나중에 오는 등록 | GitHub 주소는 폴더를 먼저 만들고 가져오기 작업이 파일을 넣은 뒤 다시 색인한다. 내 PC 폴더와 채팅의 「폴더를 올릴까요?」는 폴더를 만든 뒤 데스크톱 앱이 git으로 올린다. 채팅에서 GitHub 주소로 새 폴더를 만드는 경로도 있다. | `server/lib/folders/gitImport.js` · `server/routes/folders.js`(만들기) · `server/lib/localAgents/pcTools.js`(채팅 제안) · `server/lib/chatFolders.js` |

정리하면 다음과 같다. 「스킬 폴더를 새 폴더로 놓으면 스킬 하나만」은 이미 끌어다 놓는 경로에만 구현되어 있다. 사용자가 겪은 경우(GitHub 원천 폴더 「skill-slide-msaschool」 — skill-size-no-limit의 화면 사진)는 파일이 나중에 들어오는 경로이므로, 폴더가 먼저 생기고 띠에서 등록할지 묻는다. `.claude` 묶음은 유형이 아니라 「에이전트 자산」 탭과 「템플릿」 지정으로 나뉘어 있다.

### 열린 change와의 겹침

| change | 하는 일(그 가지의 문서 기준) | 겹치는 곳 |
|---|---|---|
| `folders-to-knowledge`(proposal만 — 작업 트리 `process-gpt-lite-folders-to-knowledge`, 커밋 전) | 화면 · 안내 · 튜토리얼 · 스펙의 「폴더」를 「지식」으로 바꾼다(영어 Knowledge). 내부 이름(`/api/folders`, `pro_folders`)은 그대로 둔다. | 목록 머리 · 탭 이름 · 「새 폴더」 → 「새 지식」 · 미리 보기 제목 · 사전(ko-en). 이 change에서는 새 문구에 처음부터 「지식」을 쓴다. 스펙 델타의 MODIFIED 원문에 「폴더」 낱말이 섞인 곳은 그 change가 바꾼다. |
| `skill-size-no-limit`(구현 중 — `origin/feat/skill-size-no-limit`, 작업 트리에 미커밋 구현) | 스킬만의 300개 · 8 MB 한도를 없애고, 한 번 올리기 한도(20,000개 · 200 MB)만 남긴다. 「＋ 스킬 추가」를 별도 부품(`SkillAdd.vue`)으로 분리해 폴더 목록(폴더 · 스킬 탭)과 폴더 화면 「올리기 ▾」에도 둔다. 회사 공유 ZIP을 파일에서 보내고, `shareError`를 둔다. | `FolderList.vue` 상단 단추 줄과 탭, `FolderDropSheet.vue`(스킬 칸 · 한도 문구 · `shareError`), `skillOffer.js`(`filesUnder` · `withLimits` 한도 — 이 change의 첫 내용 등록도 그 한도를 쓴다), `FolderDetail.vue`. 그 change의 「폴더 탭에서도 「＋ 스킬 추가」」는 「지식」 · 「스킬」 탭에 두고, 「업무 키트」 탭에는 두지 않는다. |

**구현 차례:** skill-size-no-limit(구현 중) → folders-to-knowledge → knowledge-types. 이 change를 구현할 때는 두 change가 아카이브된 main으로 MODIFIED 원문(`folder-skills` · `template-folders`)을 다시 옮기고 spec-check를 다시 돌린다(tasks 0).

## Goals / Non-Goals

**Goals:**
- 새 지식을 등록할 때 파일 구조로 유형을 정한다(키트 > 스킬 > 지식). 미리 보기가 있는 경로에서는 유형을 보여 주고 사람이 바꿀 수 있게 하며, 파일이 나중에 들어오는 경로에서는 첫 내용이 들어올 때 서버가 정한다.
- 스킬로 정해지면 「스킬로 등록할까요?」를 묻지 않고 바로 내 스킬(비공개)로 등록한다.
- `.claude` 묶음은 유형 「업무 키트」로 둔다. 지금의 「템플릿」 지정을 그대로 업무 키트로 쓴다. 키트 화면에서 구성을 나누어 보여 주고 「이 키트로 일 시작」으로 시작한다.
- 탭은 「지식 · 스킬 · 업무 키트 · 휴지통」 순서로 둔다.
- 이미 있는 지식 가운데 스킬이나 업무 키트 구조인 것을 알려 주고, 사람이 하나씩 고르게 한다.

**Non-Goals:**
- 키트를 회사 밖(마켓플레이스)으로 내보내는 일, 키트 안 에이전트 선언을 Lite 에이전트 설정으로 바꿔 실행하는 일(proposal의 범위 밖).
- 「템플릿」 낱말을 모두 바꾸는 이름 정리. 이번에는 유형이 보이는 곳만 바꾼다(결정 6). 반영 요청 시트 · 알림 · 409 문구 · 작업 공간 화면 · 채팅 추천 카드 · 에이전트 안내 · 프로세스 레인 편집기의 「템플릿 폴더」는 그대로 둔다.
- 스킬을 지식으로 되돌리는 일(스킬 폴더 → 관리형 폴더). 스킬을 지울 때는 기존 경로를 사용한다.
- 새 DB 칸 · 마이그레이션 · 새 서비스.
- 데스크톱 앱 변경. 미리 보기에 필요한 자료(올라갈 항목 · 에이전트 자산)는 앱이 이미 보낸다.

## Decisions

### 1. 판정은 파일 구조로만 한다 — 키트 > 스킬 > 지식, 키트 신호는 맨 위의 에이전트 · 스킬 · 명령 · CLAUDE.md · AGENTS.md (위임 판단)

- **업무 키트 신호**(맨 위에서): `.claude/agents/*.md` · `.claude/skills/*/SKILL.md` · `.claude/commands/**/*.md` · `CLAUDE.md` · `AGENTS.md` · `.codex/skills/*/SKILL.md` · `.agents/skills/*/SKILL.md`. 하나라도 있으면 업무 키트로 판정한다. proposal은 「.claude(또는 같은 꼴의 에이전트 설정 — agents · skills · commands · CLAUDE.md · AGENTS.md)」라고 적었다. Codex의 스킬 자리는 에이전트 자산 찾기에서 이미 「같은 꼴」로 다루고 있어 함께 넣었다.
- **스킬**: 키트가 아니고 맨 위에 `SKILL.md`가 있으면 스킬이다(이름은 `isSkillMd`와 같다 — 대소문자와 끝의 점 · 공백을 가리지 않음).
- **지식**: 나머지는 지식이다. 하위 폴더에만 `SKILL.md`가 있는 「스킬 모음」도 지식이다. 이때는 띠가 묻는다(proposal: 「띠는 지식 안에 스킬이 섞여 있을 때만 남긴다」).
- 실행 설정만 있는 경우(`.claude/settings.json` · `.mcp.json`)나 다른 도구의 지침 · 규칙만 있는 경우(`GEMINI.md` · `.cursor/rules` · Copilot)는 신호로 보지 않는다. 일을 시작하게 해 주는 에이전트 · 스킬이 없기 때문이다. 넣어야 하면 데이터에 한 줄을 더하면 된다.
- 맨 위 `SKILL.md`의 front matter가 맞지 않아도 유형은 스킬로 본다(구조 판정). 등록은 지금처럼 사유를 보여 주고 거절한다.

고르지 않은 안:
- (가) 모델이 내용을 읽고 정한다. 사용자 원칙(「구조로 알 수 있는 것은 규칙으로」)과 proposal(「판단은 파일 이름 · 구조로만」)에 맞지 않는다. 같은 폴더도 판정할 때마다 유형이 달라질 수 있다.
- (나) `.claude/` 폴더가 있기만 하면 키트로 본다. `.claude/settings.json`만 있는 코드 저장소가 모두 키트가 된다.
- (다) 키트 신호가 여러 개일 때만 키트로 본다(예: 에이전트 + 스킬). 기준 숫자가 임의적이고, 사람이 이해하기 어렵다.

### 2. 규칙 데이터는 하나, 읽는 쪽은 둘 — 서버의 새 데이터 파일 `knowledge-types.json`에 두고, 같은 답 시험으로 맞춘다 (조사로 정함 · 검증 B2-1)

- 규칙은 서버의 새 데이터 파일 `server/lib/folders/knowledge-types.json` 하나(`kit` 신호 글롭 목록 · `skill` 맨 위 이름 · 차례)에 둔다. 글롭의 뜻과 맞추기(맨 위에 고정, `**` = 0개 이상의 폴더, 대소문자 · 끝의 점 무시)는 에이전트 자산 찾기(`kit.js matchGlob`)와 같게 하고, 서버는 그 함수를 그대로 쓴다.
- `kit-places.json`에는 넣지 않는다. 그 파일은 데스크톱 앱 사본과 같아야 한다는 계약(시험 CH-U-08 · 데스크톱 `sync.test.js`, 스펙 `champion-folders` 「데스크톱 앱의 미리 보기와 같은 데이터」)이 있어서, 고치면 데스크톱 사본도 함께 내야 한다. 유형 판정은 데스크톱이 하지 않으므로 서버 쪽 파일 하나로 충분하다.
- 키트 신호는 모두 「맨 위에 고정」된 글롭이다. 에이전트 자산 위치의 `**/CLAUDE.md`(어느 깊이든)와 달리, 신호의 `CLAUDE.md` · `AGENTS.md`는 맨 위 파일만 센다(검증 B2-2 — KT-U-01 (카)).
- 서버는 첫 내용 판정(결정 4)과 기존 지식에 대한 제안(결정 9)에 같은 함수를 쓴다. 입력은 경로 목록이다.
- 화면은 `GET /folders/upload-rules`(미리 보기가 이미 받는 규칙)에 실려 오는 `types`로 판정한다. 화면에는 gitignore 꼴의 `globRe`(`src/folderDrop.js`)가 이미 있다. 그러나 앵커 규칙이 다르고 대소문자 · 끝의 점을 접지 않는다. 그래서 먼저 그것을 옵션으로 넓혀 쓸 수 있는지 보고, 안 되면 서버 `matchGlob`을 옮긴 작은 함수를 둔다(검증 B1-4). `skillFind.js`가 서버의 `skillOffer`와 같은 답을 내는지 시험하는 것(FSK-U-08)과 같은 방식으로, 같은 구조 표(KT-U-01)를 양쪽에 넣어 같은 결과가 나오는지 확인한다(KT-U-02).
- 데스크톱 앱은 바꾸지 않는다. 앱이 보내는 미리 보기의 에이전트 자산(경로)과 올라갈 항목(맨 위 이름)을 화면이 같은 함수에 넣는다.

고르지 않은 안: 판정을 서버 API 하나로만 하고 화면이 경로 목록을 보낸다. 놓은 폴더가 크면 경로만으로도 수만 줄이 되고, 미리 보기 화면에는 이미 파일 목록이 있다.

### 3. 유형은 새 칸 없이 지금 있는 것으로 나타낸다 — 지식 = 관리형 폴더, 업무 키트 = 「템플릿」 지정, 스킬 = 스킬 폴더 (위임 판단)

| 유형 | 저장 | 목록 |
|---|---|---|
| 지식 | `pro_folders.kind` `managed` · `linked`, 템플릿 지정 없음 | 「지식」 탭 |
| 업무 키트 | `kind` `managed` + `settings.template = {by, at, auto?}`(지금 그대로, `auto`는 등록할 때 정한 표시) | 「업무 키트」 탭 |
| 스킬 | `kind` `skill`(스킬 폴더 — 공개 범위 · 설치 · fork · 개선 후보) | 「스킬」 탭 |

- 업무 키트가 곧 「템플릿」이다. 사용자는 「템플릿이라고 하기보다는 뭐라고 표현할까 … 그것도 하나의 타입으로」라고 했고, 지금의 템플릿 기능(일 시작 · 전용 작업 공간 · 반영 요청)이 키트의 쓰임이다. 그래서 지정 기록 · 권한 · 작업 공간 규칙(`template-folders`)을 그대로 쓰고, 보이는 이름만 바꾼다.
- `.claude`가 없는 기존 템플릿(예: 양식 · `TEMPLATE.md`만 있는 「제안서 템플릿」)도 업무 키트 탭으로 옮겨 표시한다. 사람이 키트로 지정했기 때문이다.
- 결과적으로 「템플릿 지정이 있는 관리형 폴더」의 수와 「업무 키트」의 수는 언제나 같다. DB 마이그레이션은 없다.

고르지 않은 안:
- (가) `pro_folders`에 `type` 칸을 새로 둔다. 마이그레이션이 필요하고, 「템플릿」 지정과 「키트」 유형이라는 두 개념이 남아 서로 어긋날 수 있다.
- (나) 키트를 `settings.kit`처럼 따로 두고, 템플릿 지정은 「일 시작」 권한으로 남긴다. 사용자가 없애려던 「템플릿 / 키트」 두 이름이 그대로 남는다.

### 4. 어디서 판정하나 — 파일을 화면이 가진 길은 미리 보기에서, 파일이 나중에 오는 길은 첫 내용에서 서버가 (위임 판단)

- **미리 보기 길**(지식 목록이나 「새 지식」 창에 폴더 놓기): 화면이 판정하고, 사람이 고른 유형으로 등록한다. 스킬이면 지금의 스킬 등록(`POST /folders/skills/import`)을 쓰고 지식은 만들지 않는다. 키트면 `POST /folders {…, type: 'kit'}` — 서버가 만들 때 지정 기록을 둔다. 지식이면 지금 그대로다.
- **나중에 오는 길**(GitHub 주소 · 내 PC 폴더 · 채팅의 폴더 제안 · 채팅에서 GitHub 주소로 만들기): 만들기 요청은 `type`(`auto` · `knowledge` · `kit` · `skill`)을 받는다. `kit`이면 만들 때 유형을 지정하고, `knowledge`이면 아무것도 하지 않는다. `auto` · `skill`이면 폴더 행에 `settings.type_auto = {state: 'pending', want, by, at}`을 둔다. 색인 과정에서 main에 첫 내용이 들어온 것을 확인하면(가져오기 · 첫 올리기 뒤의 다시 색인), 같은 처리 과정에서 **묻기 전에** 판정하고 적용한다(결정 5). 적용이 끝나면 `type_auto.state`를 `done`으로 바꾸고 결과(`kit` · `skill` · `knowledge` · 실패 사유)를 남긴다.
- 「새 지식」 창의 GitHub 주소는 미리 보기가 없으므로 「내용을 보고 정하기(기본) · 지식으로 두기」 두 가지만 둔다. 내 PC 폴더 · 채팅 카드는 앱이 보낸 미리 보기로 예상 유형을 보여 준다. 사람이 고른 것이 `type`이 된다. 예상 그대로면 `auto`를 보내 서버가 실제 첫 내용으로 다시 확인하게 한다.
- 시스템이 스스로 만드는 폴더(프로젝트 자체 · 메일 일 작업 · 패널 앱 데이터 · 정리 · 내 PC 기본)와 빈 「새 지식」에는 `type_auto`를 두지 않는다.
- 첫 내용이 아직 없으면(빈 저장소 · 가져오기 실패 · 데스크톱이 아직 올리는 중) `pending`으로 남는다. 화면은 지금의 가져오기 · 올리기 상태를 그대로 보인다. 「내용을 보고 유형을 정하는 중…」은 첫 내용이 들어온 뒤 적용이 끝날 때까지만 보인다. 나중에 내용이 처음 들어올 때(다시 받기 · 첫 올리기 · 사람이 직접 올린 파일) 정한다(검증 A2-3).

고르지 않은 안:
- (가) GitHub 주소를 넣을 때 GitHub API로 맨 위 목록을 받아 미리 판정한다. 인증 없는 API는 서버 IP 하나당 시간당 60회로 제한되며, 이 한도를 회사들이 함께 쓴다. 지금도 저장소 정보 조회는 「없어도 되는 것」으로 다룬다. 비공개 저장소는 토큰이 필요하고, 가져온 뒤의 실제 내용과 어긋날 수도 있다. 미리 판정은 나중에 덧붙일 수 있지만, 마지막 판단은 어차피 첫 내용으로 해야 한다.
- (나) 가져오기가 끝난 뒤 「이 저장소는 스킬이에요 — 스킬로 바꿀까요?」를 묻는다. 사용자가 군더더기라고 한 바로 그 단계다.

### 5. 나중에 오는 길에서 스킬로 정해지면 — 맨 위를 내 스킬로 바로 등록하고, 지식은 그 스킬의 숨은 「원천」으로 둔다 (위임 판단)

- 적용은 지금의 「폴더에서 등록」(`registerFrom`, 하위 폴더 `''` = 맨 위)을 그대로 쓴다. 등록하는 사람은 `type_auto.by`(만든 사람 — 새 폴더라 유일한 소유자)다. 비공개로 등록하고, 회사 공유는 하지 않는다. 검사 · 이름 규칙 · 같은 이름 거절(409)과 한도는 그 함수 그대로다. skill-size-no-limit가 들어가면 한도는 한 번 올리기 한도다.
- 등록에 성공하면 폴더에 `settings.skill_source = {name, slug, at}`을 둔다. 「원래 폴더는 일반 공유 폴더로 남는다」(`folder-skills` 「선택한 하위 폴더만 스킬 폴더가 되고…」)의 예외이므로, 그 요구를 MODIFIED로 고쳐 이 경우를 적는다. 원천은 다음과 같이 다룬다.
  - 지식 목록 · 찾기 · 고르기에서 제외한다. 목록 조건은 `project`와 같은 방식이다. 단, 그 스킬 폴더가 존재할 때만 제외한다. 스킬이 지워지거나 휴지통에 가면 원천은 저절로 다시 보인다. 상태를 따로 맞추지 않고, 조건 하나로 처리한다.
  - 스킬 화면의 「원천」 줄(GitHub 주소 · 내 PC 폴더 이름 · 「원천 열기」)에서 연다. 원천 화면에는 「이 지식은 스킬 「<이름>」의 원천이에요 — 지식 목록에는 보이지 않아요 · 바뀌면 스킬에 개선 후보가 생겨요 · 「지식 목록에도 두기」」 띠가 있다.
  - 원천은 구성원이 더해져도 모든 사람의 지식 목록에서 빠진다(목록 조건은 사람이 아니라 폴더에 걸린다). 숨은 원천은 업무 키트로 바꿀 수 없다(400 — 먼저 「지식 목록에도 두기」). 목록에 다시 둔 원천은 띠로 등록한 보통 지식처럼 키트로 바꿀 수 있다. 다만 맨 위 전체가 스킬이므로 새 `SKILL.md`는 계속 묻지 않는다(위임 판단 — 검증 A2-4 · A1-5).
  - 「찾기」에서 빠진다는 것은 화면의 찾기(목록 위 검색)와 지식 고르기를 말한다. 에이전트의 문서 찾기(스펙 `folder-find-open` — 구성원인 모든 폴더)는 지금처럼 원천도 찾는다(검증 A1-3).
  - 동기화(GitHub 받기 · 내 PC 「지금 올리기」)와 휴지통은 지금 그대로다. 바뀌면 `skill_offer.registered['']` 덕분에 개선 후보가 생긴다(지금 있는 `noticeChanged`). 새 `SKILL.md`는 묻지 않는다.
- 같은 색인 과정에서 `noticeAdded`가 맨 위를 묻지 않도록, 판정 단계가 맨 위를 「미리 보기에서 고른 것」과 같은 `quiet`로 표시한 뒤 등록한다.
- 사람이 등록 전에 미리 보기를 보지 못했으므로, 스크립트 · 실행 파일 · 자동 실행 설정(front matter의 실행 키)이 있으면 그 안내(미리 보기 · 띠와 같은 문구)를 등록 알림과 스킬 화면에 보여 준다. 비공개 등록은 지금도 이 안내만 보여 주고 따로 확인을 받지 않는다. 회사 공유는 지금처럼 두 번째 확인(실행 설정이 있으면 그 문구)을 거친다.
- 실패하면(같은 이름 · front matter · 한도 · 편집자 아님) 지식으로 남기고 `type_auto.error`를 둔다. 띠가 「스킬로 바로 등록하지 못했어요 — <까닭>」과 함께 묻는다. 같은 이름이면 띠의 다른 이름 입력란 · 「새 내용으로 바꾸기」를 그대로 쓴다.

고르지 않은 안:
- (가) 가져온 폴더를 지우고 스킬만 남긴다. 「GitHub 와 동기화」와 내 PC 「계속 맞춤」이 끊긴다. 사용자가 겪은 경우가 바로 동기화 폴더다.
- (나) 스킬 폴더 자체를 GitHub와 동기화한다. 스킬 main은 주인이 반영하는 자리(개선 후보 · fork · 회사 설치본)라서, 바깥 원천이 main을 바로 바꾸면 그 흐름과 충돌한다.
- (다) 원천을 숨기지 않고 지식 목록에도 둔다. 그러면 지식과 스킬이 둘 다 생기는데, 사용자가 「폴더를 등록하면서 스킬을 같이 등록하는 상황」이라고 지적한 바로 그 모습이다. 숨기지 않으려면 「지식 목록에도 두기」로 고를 수 있다.

### 6. 업무 키트 = 「템플릿」 — 이번 이름 정리의 범위, 챔피언 폴더 · 에이전트 자산과의 관계 (위임 판단)

- **이번에 바꾸는 낱말**(유형을 보여 주고, 고르고, 시작하는 곳): 목록 탭 · 줄 표시(「템플릿」 → 「업무 키트」), 지식 화면의 표시와 띠 머리, 유형 메뉴(「템플릿으로 지정」 · 「지정 풀기」 → 「업무 키트로 바꾸기」 · 「지식으로 바꾸기」), 시작 단추(「템플릿으로 시작」 → 「이 키트로 일 시작」), 새 프로젝트 칩, 작업 공간 막대의 첫 낱말, 레인 템플릿 띠의 안내 문구. 스펙은 `template-folders`의 해당 요구 다섯과, 같은 막대를 적은 `chat-to-project` 「템플릿을 고르면 「템플릿으로 시작」과 같은 전용 작업 공간에서 시작한다」를 MODIFIED로 고친다(검증 A4-2). 그 요구의 카드 문구(「… 템플릿 「…」으로 시작해요」)는 추천 카드 낱말이라 그대로 둔다. 다른 요구에 적힌 「템플릿으로 시작」 등은 같은 동작을 가리킨다고 R1에 적었다.
- **그대로 두는 것**: `TEMPLATE.md` · API `template` 필드 · 가지 `var/t/…`, 반영 요청 시트 · 알림 · 409 문구 · 작업 공간 화면의 「템플릿 파일」 · 채팅 추천 카드 · 에이전트 안내(사람에게 보이지 않음), 프로세스 레인 편집기의 「템플릿 폴더」와 지식 줄의 「레인 템플릿」. 이 낱말들은 folders-to-knowledge처럼 이름만 바꾸는 별도 change에서 다루는 것이 맞다고 보고, 「확인할 것」 1로 묻는다.
- **챔피언 폴더**(「내 PC 에서 올림」)는 출처 표시이지 유형이 아니다. 내 PC에서 올린 것도 지식 · 키트 · 스킬(원천) 어느 것이든 될 수 있다. 사용자의 「챔피언 템플릿」은 「내 PC에서 올린 `.claude` 묶음」을 뜻했고, 이제 그것은 「내 PC 에서 올림」 표시가 붙은 업무 키트다.
- **에이전트 자산** 탭은 그대로 둔다(플랫폼별 전체 목록). 업무 키트의 띠는 같은 자료(`pro_folder_kit`)를 에이전트 · 스킬 · 지침 · 참고 지식으로 묶어 요약하고, 「모두 보기」로 그 탭을 연다.

고르지 않은 안: 「템플릿」 낱말을 모든 화면 · 스펙(`chat-to-project` 25곳, `local-agents` 11곳, `process-map-formal` 34곳 등)에서 이번에 바꾼다. 유형 change의 범위를 넘고, folders-to-knowledge의 낱말 정리와 같은 요구를 양쪽에서 고치게 된다.

### 7. 키트 안의 스킬은 묻지 않는다 — 키트로 시작한 일에서 쓰이고, 따로 꺼내려면 메뉴로 (조사로 정함)

- 키트 안의 `.claude/skills/*`는 「이 키트로 일 시작」이 만드는 작업 공간에 그대로 들어간다. 서버 에이전트는 안내로, 내 PC CLI는 `.claude`를 스스로 읽어서 쓴다(`template-folders` 「프로젝트의 「내 PC」 CLI 도 작업 공간에서 일한다」). 그래서 키트에서는 「스킬로 등록할까요?」를 묻지 않는다(`noticeAdded`가 키트를 건너뜀).
- 따로 스킬로 꺼내는 것(proposal의 「선택」)은 지금의 지식 메뉴 「스킬로 등록」(모든 `SKILL.md`)으로 한다. 미리 보기의 「키트 안의 스킬」 체크도 같은 일이다. 꺼낸 스킬의 원천은 그 키트이므로, 키트가 바뀌면 개선 후보가 생긴다(지금 그대로).
- 지식이 키트로 바뀌는 순간 묻던 질문은 닫는다. 카드 결과에 「업무 키트로 바뀜」을 더한다.

### 8. 유형 바꾸기 — 지식 ↔ 키트는 지금의 지정 권한(소유자) 그대로 (조사로 정함)

- 「업무 키트로 바꾸기」 · 「지식으로 바꾸기」는 지금의 `PATCH /folders/:slug {template}`이다. 소유자만 할 수 있고(403), 관리형만 바꿀 수 있으며 작업 · 프로젝트 폴더는 거절한다(400) — `templateSettings` 그대로다. 화면은 ⋯ 메뉴로 옮긴다.
- 원천의 「지식 목록에도 두기」는 소유자만 할 수 있다. `skill_source`에 `listed: true`를 둔다(PATCH, 서버가 소유자를 확인한다).
- 지식 → 스킬은 지금의 「스킬로 등록」이다. 편집자 이상이 할 수 있고, 지식은 남는다. 스킬 → 지식은 이번 범위 밖이다.

### 9. 이미 있는 것의 제안 — 목록 응답의 `suggest`, 색인된 위치로만, 소유자에게만, 「지식으로 두기」는 행에 (위임 판단)

- `GET /folders`의 지식마다 `suggest: 'kit' | 'skill' | null`을 싣는다. 판정은 결정 2의 함수에 `pro_folder_kit` 경로(키트 신호는 모두 에이전트 자산 위치다)와 `pro_folder_files`에 있는 맨 위 `SKILL.md`를 넣어 한다. 파일은 읽지 않는다. 목록 한 번에 쿼리 두 개다(지금 `kitCounts`와 같은 꼴).
- 대상은 다음 조건을 모두 만족하는 지식이다: 보는 사람이 소유자다. 관리형이다. 업무 키트 · 작업 · 프로젝트 · 원천이 아니다. `skill_offer.registered['']`가 없다. `settings.type_kept`가 없다.
- 「지식으로 두기」는 `settings.type_kept = {by, at}`로 남긴다(소유자, PATCH). 행에 저장하므로 앱 서버가 몇 대여도 결과가 같다.
- 화면: 「지식」 탭 위 한 줄과 「살펴보기」 시트. 바꾸기는 결정 8, 등록은 지금의 띠(`all`)를 연다.

고르지 않은 안: 처음 배포할 때 한꺼번에 바꾼다. proposal의 「한 번에 바꾸지 않고 사람이 고른다」와 다르다.

### 10. 목록 탭 — `?tab=kits`를 더하고, 놓기는 세 탭에서 (조사로 정함)

- 탭은 「지식(쿼리 없음) · 스킬(`skills`) · 업무 키트(`kits`) · 휴지통(`trash`)」이다. 지식과 키트는 같은 목록 응답을 나눠 보여 준다(요청 하나).
- 폴더 끌어다 놓기는 지금 「폴더」 탭에서만 받는다. 이를 지식 · 스킬 · 키트 탭으로 넓힌다. 유형은 탭이 아니라 미리 보기에서 정한다.
- 영어: Knowledge · Skills · Work Kits · Trash, 「Work kit」 표시, 「Start work with this kit」, 「Make it a work kit」 · 「Make it knowledge」.

## 그림

### 구조

```mermaid
classDiagram
  class TypeRules {
    <<knowledge-types.json 새로>>
    kit 신호 글롭(맨 위 고정)
    skill 맨 위 이름
    order kit · skill · knowledge
  }
  class KitPlaces {
    <<kit-places.json — 그대로(데스크톱 사본과 같음)>>
    places[] 에이전트 자산 위치
    matchGlob(kit.js)
  }
  class KnowledgeType {
    <<서버 folders/knowledgeType.js 새로>>
    typeOf(paths) → kit · skill · knowledge + 근거
    applyFirst(folder) type_auto 차지 → 적용 → done
    suggestOf(kitRows, topFiles)
  }
  class PageType {
    <<화면 src/knowledgeType.js 새로>>
    typeOf(paths, rules.types) 같은 답(KT-U-02)
  }
  class Indexer {
    <<folders/indexer.js reindex>>
    discoverKit(files)
    KnowledgeType.applyFirst 새로 — 묻기 전에
    skillOffer.noticeAdded · noticeChanged
  }
  class SkillOffer {
    <<folders/skillOffer.js>>
    noticeAdded 키트 · 원천 건너뜀 새로
    registerFrom(folder, user, dir '')
    closeCard 「업무 키트로 바뀜」 새로
  }
  class Templates {
    <<folders/templates.js>>
    templateSettings · setTemplate (= 업무 키트로 바꾸기)
    startProject (= 이 키트로 일 시작)
  }
  class Service {
    <<folders/service.js>>
    createFolder(type) 새로 kit → template · auto → type_auto
    listFolders 원천 빼기 · suggest 새로
  }
  class GitImport {
    <<folders/gitImport.js>>
    startImport(type) 새로
    job 끝 → reindex
  }
  class Page {
    <<src>>
    FolderList 탭 지식·스킬·업무 키트·휴지통 · 제안 줄
    FolderDropSheet 유형 고르기
    SourceSheet · 채팅 카드 예상 유형
    FolderDetail 업무 키트 띠(구성) · 유형 메뉴 · 원천 띠
  }
  class Folder {
    <<pro_folders.settings>>
    template {by, at, auto}
    type_auto {state, want, by, at, result, error}
    skill_source {name, slug, at, listed}
    type_kept {by, at}
    skill_offer {pending, registered, quiet, …}
  }
  KnowledgeType --> TypeRules
  KnowledgeType --> KitPlaces : matchGlob
  PageType --> TypeRules : GET /folders/upload-rules
  Indexer --> KnowledgeType
  KnowledgeType --> SkillOffer : registerFrom · quiet
  KnowledgeType --> Templates : 지정 기록
  KnowledgeType --> Folder
  Service --> KnowledgeType : suggestOf
  GitImport --> Service : createFolder(type)
  Page --> Service
  Page --> PageType
```

### 흐름 — 폴더를 놓아 새 지식으로(미리 보기 길)

```mermaid
sequenceDiagram
  actor P as 윤가람
  participant L as 지식 목록(FolderList)
  participant D as 미리 보기(FolderDropSheet)
  participant T as 화면 typeOf
  participant R as BFF /api/folders
  P->>L: 폴더 놓기
  L->>D: walk → plan(맨 위 기준 경로)
  D->>T: typeOf(plan 경로, rules.types)
  T-->>D: kit(에이전트 1 · 스킬 2 · 지침 1)
  D-->>P: 「업무 키트예요 — …」 · [지식|스킬(꺼짐)|업무 키트●]
  alt 업무 키트
    P->>D: 올리기
    D->>R: POST /folders {name, type: kit}
    R-->>D: 폴더(template {by: 윤가람, at})
    D->>R: POST /folders/:slug/files/batch …
    Note over R: reindex — 키트라 noticeAdded 건너뜀
  else 스킬(맨 위 SKILL.md)
    P->>D: 스킬로 등록
    D->>R: POST /folders/skills/import (스킬 파일)
    R-->>D: 스킬 폴더(내 스킬)
  else 지식
    P->>D: 올리기
    D->>R: POST /folders · batch (지금 그대로)
    Note over R: 하위 SKILL.md → 띠 · 카드로 묻기
  end
```

### 흐름 — GitHub 주소로 새 지식, 첫 내용에서 서버가 정한다

```mermaid
sequenceDiagram
  actor P as 윤가람
  participant UI as 「새 지식」 창 · 지식 화면
  participant R as BFF
  participant G as gitImport 작업
  participant I as indexer.reindex
  participant K as knowledgeType.applyFirst
  participant O as skillOffer
  P->>UI: 주소 · 유형 「내용을 보고 정하기」 · 가져오기
  UI->>R: POST /folders/github {url, mode, type: auto}
  R->>R: createFolder(origin, type_auto pending)
  R-->>UI: 폴더(가져오는 중)
  R->>G: 작업 시작(지금 그대로)
  G->>I: 끝나면 reindex(folder)
  I->>K: applyFirst(folder, files)
  K->>K: 행 잠금 — pending → running(서버, 시각)
  K->>K: typeOf(files) → skill
  K->>O: quiet[''] · registerFrom(folder, 윤가람, dir '')
  O-->>K: 스킬 「가나정밀-발표-템플릿」(비공개)
  K->>K: 행 잠금 — skill_source · type_auto done(skill)
  I->>O: noticeAdded — 원천이라 건너뜀
  UI->>R: GET /folders/:slug (가져오기 끝 확인)
  R-->>UI: skill_source {slug}
  UI-->>P: 스킬 화면 · 「스킬로 등록했어요 — … · 원천은 GitHub 에서 계속 받아요」
```

### 흐름 — 실패와 다른 길

```mermaid
sequenceDiagram
  participant I as indexer.reindex
  participant K as applyFirst
  participant O as skillOffer
  participant UI as 지식 화면
  alt 같은 이름 · front matter · 한도 · 편집자 아님
    K->>O: registerFrom
    O-->>K: 409 name_taken · 400 · 413 · 403
    K->>K: type_auto done(knowledge, error)
    I->>O: noticeAdded — 맨 위를 묻는다(지금 흐름)
    UI-->>UI: 「스킬로 바로 등록하지 못했어요 — 같은 이름…」 + 다른 이름 · 새 내용으로 바꾸기
  else 두 서버가 동시에 색인
    K->>K: 서버 A 차지(running) · 서버 B는 running 을 보고 건너뜀
    Note over K: running 이 10분 넘게 끝나지 않으면 다음 색인이 이어받음
  else 업무 키트로 정해짐
    K->>K: template {by, at, auto: true} · done(kit)
    I->>O: noticeAdded — 키트라 건너뜀
  else 「지식으로 두기」
    Note over K: type_auto 없음 — 판정하지 않음
  else 원천이 바뀜(GitHub 받기 · 지금 올리기)
    I->>O: noticeChanged → 스킬에 개선 후보(지금 그대로)
  else 스킬이 지워짐 · 휴지통
    Note over UI: 목록 조건이 스킬을 못 찾음 → 원천이 지식 탭에 다시 보임
  end
```

### 배포

배포 방식에는 변화가 없다. 새 서비스 · 파드 · 작업자 · 환경 설정 · SQL이 없다. 상태는 `pro_folders.settings`의 JSON 키(`type_auto` · `skill_source` · `type_kept`, `template.auto`)에만 저장한다. 데스크톱 앱도 바꾸지 않는다. 새 데이터 파일(`knowledge-types.json`)은 서버 이미지에 함께 들어간다. 데스크톱 앱의 `kit-places.json` 사본은 바뀌지 않는다.

### API(바뀌는 것만)

| 경로 | 바뀌는 것 |
|---|---|
| `POST /api/folders` | `type`(`knowledge` · `kit` · `auto` · `skill`)을 받는다. `kit`은 만들 때 유형을 지정하고(만든 사람 = 소유자), `auto` · `skill`은 `type_auto`를 둔다. 없으면 지금처럼 지식이다 |
| `POST /api/folders/github`(가져오기) · 채팅의 폴더 만들기 · 채팅의 폴더 제안 「올리기」 | `type`을 받아 위와 같이 처리한다 |
| `GET /api/folders/search` | 원천을 결과에서 뺀다. 빼는 곳은 이 경로(라우트)다. 공용 찾기 함수와 공용 읽기 범위(회의 자료 · 온톨로지 · 에이전트 카탈로그가 함께 씀)는 바꾸지 않으므로, 에이전트의 문서 찾기에는 원천이 그대로 나온다(검증 B2-1) |
| `GET /api/folders` | 원천을 뺀다. 지식마다 `suggest`를 싣는다(보는 사람이 소유자일 때만) |
| `GET /api/folders/:slug` | `type_auto`(상태 · 결과 · 까닭), `skill_source`를 싣는다. 스킬 폴더에는 그 원천 `{slug, name, origin}`을 싣는다(원천을 볼 수 있는 사람에게만) |
| `PATCH /api/folders/:slug` | `template`(지금 그대로 — 업무 키트로 바꾸기 / 지식으로 바꾸기), `typeKept: true`, `sourceListed: true`. 모두 소유자만 할 수 있다(403) |
| `GET /api/folders/upload-rules` | `types`(판정 규칙)를 싣는다 |

### 검토 대상(구현 위치 후보)

서버: 새 `server/lib/folders/knowledge-types.json` · 새 `server/lib/folders/knowledgeType.js` · `indexer.js`(reindex 차례) · `skillOffer.js`(`noticeAdded` 건너뜀 · `closeCard` 결과) · `service.js`(`createFolder` · `listFolders` · `publicFolder`) · `templates.js`(지정 기록 `auto`) · `gitImport.js` · `chatFolders.js` · `localAgents/pcTools.js` · `routes/folders.js` · `secrets.js pageRules`. 화면: 새 `src/knowledgeType.js` · `FolderList.vue` · `FolderDropSheet.vue` · `SourceSheet.vue` · 채팅의 폴더 제안 카드 · `FolderDetail.vue`(키트 띠 · 유형 메뉴 · 원천 띠 · 스킬 화면 「원천」 줄) · `templateMark.js` · `ProjectFolderBar.vue`(막대 첫 낱말) · 새 프로젝트의 폴더 고르기 칩 · `src/i18n/ko-en.json`.

## 여러 사용자 · 여러 서버 환경

- **상태를 두는 곳.** 유형과 판정 상태는 모두 폴더 행(`pro_folders.settings`)에 있다. 화면의 미리 보기 판정은 해당 요청의 화면 안에서 끝난다. 서버 메모리에 남는 상태는 없다.
- **한 번만 적용(소유).** 첫 내용 적용은 폴더 행을 잠근 거래(transaction) 안에서 `type_auto.state`를 `pending` → `running {server, at}`으로 바꾼 쪽만 한다. 이는 지금 `skill_offer`를 바꾸는 방식(행 잠금)과 같다. 스킬 등록(커밋 · 사본)은 잠금 밖에서 하고, 끝나면 다시 잠가 `done`과 `skill_source`를 쓴다. 다른 서버의 색인은 `running`을 보고 건너뛴다. `running`이 10분 넘게 끝나지 않으면(서버가 멈춤) 이어받는다. 다시 색인을 실행하는 경로는 둘이다. 하나는 10분마다 회사별로 실행되는 정리 절차다(내 PC 제안 정리와 같은 절차 — 멈춘 `running`을 찾아 다시 색인을 실행한다). 다른 하나는 그 지식 화면을 여는 단건 읽기(`GET /folders/:slug`)다. 목록 읽기에서는 이어받지 않는다(읽기 경로에 무거운 일을 섞지 않음 — 검증 B4-2). 배경 작업을 끈 설치(`PRO_BACKGROUND=0`)에서는 후자만 사용한다. 이어받은 쪽은 먼저 그 이름의 스킬이 이 폴더를 원천으로 이미 만들어졌는지 확인하고, 만들어졌으면 기록만 마친다. 스킬 폴더는 생겼지만 출처 기록을 쓰기 전에 멈춘 경우(스킬 만들기와 출처 쓰기 사이)도 있다. 이때는 「같은 이름 · 작성자가 `type_auto.by` · 출처 기록 없음 · `type_auto.at` 뒤에 만들어짐」이면 이 적용이 만든 스킬로 보고 출처와 원천 기록을 이어 쓴다. 그 밖의 같은 이름은 지금처럼 409(지식으로 남음)다(검증 B2-2). 이름의 중복은 DB 유일 키로 막는다. 따라서 스킬이 둘 생기지 않는다(KT-I-03).
- **무게와 상한.** 첫 내용 등록은 지금 띠의 「등록」과 같은 일(파일을 읽어 스킬 폴더 커밋 · 비공개 사본)을 색인 과정에서 한다. 크기는 스킬 등록 한도(skill-size-no-limit 뒤 한 번 올리기 한도 200 MB)로 묶이고, 넘으면 등록에 실패해 지식으로 남는다. 지금 있는 동시 상한은 사람별이 아니라 서버별이다. GitHub 받기는 서버마다 동시에 `PRO_FOLDERS_IMPORT_PARALLEL`(기본 2)개이고, 나머지는 줄을 선다(검증 A1-2 — 「사람별 가져오기 상한」은 없다). 그래서 이 change는 다음처럼 묶는다(위임 판단).
  - GitHub 길: 첫 내용 적용을 가져오기 작업의 마지막 단계로 두고, 적용이 끝난 뒤에 가져오기 자리를 놓는다(지금은 색인을 기다리지 않고 자리를 놓는다). 그래서 한 서버에서 동시에 도는 스킬 등록은 그 서버의 받기 자리 수를 넘지 않는다.
  - 내 PC · 채팅 제안 길: 첫 올리기 뒤 색인에서 적용하되, skill-size-no-limit가 두는 사람별 「올리는 중」 자리(한 사람이 한 서버에서 무거운 요청 둘)를 함께 쓴다. 자리가 차 있으면 적용을 미루고(`pending` 유지 · 화면은 「내용을 보고 유형을 정하는 중…」), 10분 정리나 그 지식을 열 때 다시 한다. 이 change는 그 change가 main에 들어간 뒤에 구현하므로(tasks 0.1) 새 상한 장치를 만들지 않는다.
  - 사람별 · 회사별 새 상한은 두지 않는다. 같은 크기의 일(띠 등록 · 「＋ 스킬 추가」 · 폴더 올리기)도 회사별 상한이 없다. 회사별 상한은 skill-size-no-limit의 후속 「skill-upload-company-cap」에서 함께 정한다.
  - 가져오기 작업 자체가 앱 서버에서 실행되므로(지금 구현 — 한 대 운영), 작업 파드로 옮길 때 이 적용도 함께 옮긴다. 적용 단계는 행의 상태만 보므로, 어느 작업자가 처리해도 결과는 같다.
- **「올리는 중」 자리는 서버 메모리다.** 내 PC · 채팅 길이 함께 쓰는 사람별 자리는 지금 서버마다 메모리에 있다. 그래서 한 사람의 동시 등록은 「서버 수 × 2」까지 늘 수 있다. 앱 서버를 늘릴 때는 이 자리를 공유 저장소(Redis)의 임대로 바꾼다. 폴더 올리기 · skill-size-no-limit와 같은 한계이고, 같은 때 함께 바꾼다(검증 B3-2).
- **제안 목록.** 목록 요청마다 DB(`pro_folder_kit` · `pro_folder_files` · `settings`)로 계산한다. 캐시가 없으므로 서버마다 답이 같다(KT-I-08). 목록을 한 번 조회할 때 쿼리 둘을 실행한다.
- **파드 장애.** 적용 도중에 서버가 멈추면 `running`이 남는다. 10분 뒤 이어받으므로 사람에게는 「내용을 보고 유형을 정하는 중…」이 조금 더 오래 표시될 뿐이다. 스킬 등록 도중 멈췄을 때 남는 이름 예약은 지금 folder-as-skill의 정리(다음 등록 때 지움)를 따른다.

## Risks / Trade-offs

- **숨은 원천.** 사람이 GitHub 동기화 폴더를 지식 목록에서 찾지 못할 수 있다. 스킬 화면의 「원천」 줄 · 원천 띠 · 「지식 목록에도 두기」로 접근 경로를 남긴다. 원천을 숨기지 않는 쪽이 낫다면 「확인할 것」 2로 고른다.
- **키트 신호가 넓다.** 맨 위 `CLAUDE.md`나 `AGENTS.md` 하나만 있는 코드 저장소도 업무 키트가 된다. proposal을 따랐다. 사람이 「지식으로 바꾸기」로 되돌릴 수 있고, 데이터 한 줄로 좁힐 수 있다(「확인할 것」 3).
- **기존 템플릿의 자리 이동.** `.claude`가 없는 기존 템플릿도 「업무 키트」 탭으로 옮겨 간다. 사람이 지정한 결과를 그대로 존중한 것이며, 「지식으로 바꾸기」로 되돌릴 수 있다.
- **낱말이 섞이는 기간.** 결정 6의 범위 밖 낱말(반영 요청 · 알림 · 작업 공간 화면 · 추천 카드)은 이름을 바꾸는 change가 반영될 때까지 「템플릿」으로 남는다.
- **에이전트 자산 목록의 상한.** 색인된 에이전트 자산은 폴더마다 500개에서 끊긴다(지금 구현). 자산이 아주 많은 지식은 이미 있는 것의 제안(결정 9)에서 키트 신호를 놓칠 수 있다. 제안은 맨 위 신호 위치만 보므로, 구현할 때는 파일 목록(`pro_folder_files`)에서 신호 경로를 따로 확인한다(검증 B2-2).
- **원천 띠와 비공개 스킬.** 원천의 다른 구성원에게 남의 비공개 스킬 이름이 보이지 않도록, 띠와 응답은 스킬을 볼 수 있는 사람에게만 이름을 준다(검증 A3-2).
- **겹치는 change.** 같은 파일을 세 change가 고친다. 이 change를 마지막에 구현하고 MODIFIED 원문을 그때의 main으로 다시 옮긴다.

## 확인할 것(사람에게 물을 것 후보)

1. **「템플릿」 낱말 정리 범위.** (기본 — 이 문서) 유형이 보이는 곳만 이번에 바꾸고, 나머지(반영 요청 · 알림 · 작업 공간 화면 · 채팅 추천 · 레인 「템플릿 폴더」)는 이름만 바꾸는 별도 change에서 처리한다. / (다른 안) 이번에 모두 바꾼다 — 스펙 여럿(`template-folders` 10개 요구 · `chat-to-project` · `local-agents` · `process-map-formal`)을 함께 고친다.
2. **파일이 나중에 오는 길에서 스킬이 되면 원천을 숨길지.** (기본) 숨긴다 — 스킬만 보이고, 동기화 · 개선 후보는 이어진다. / (다른 안) 숨기지 않는다 — 지식과 스킬이 둘 다 보인다(묻기만 없어짐). 이미 있는 스킬 구조의 지식(사용자 사례 「skill-slide-msaschool」 포함)은 어떻게 할지도 함께 묻는다(검증 물을 것 2). (기본) 「살펴보기 › 스킬로 등록」 뒤에도 지식으로 남긴다 — 다른 구성원이 있을 수 있어서다. / (다른 안) 「살펴보기」의 스킬 판정에서 등록하면 이미 있는 것도 숨은 원천으로 둔다(「지식 목록에도 두기」로 되돌림). / (다른 안) 새 등록도 숨기지 않고 묻는 단계만 없앤다.
3. **키트 신호의 문턱.** (기본, proposal) 맨 위 `CLAUDE.md` · `AGENTS.md` 하나만 있어도 키트다. / (다른 안) `.claude/agents` · `.claude/skills` · `.claude/commands`(와 Codex 스킬 자리)가 있을 때만 키트로 보고, `CLAUDE.md` · `AGENTS.md`만 있으면 지식으로 둔다.

## 결과

구현 전이다. 구현 뒤 tasks 6.1에서 그림을 실제 코드에 맞추고(지금 그림의 「새로」 표시는 계획이다 — 검증 B3-3), 시험 결과와 측정값을 이 절에 적는다.

## 결정 기록에 옮길 문장

- D-1210-NN(위임 판단): 새 지식의 유형은 파일 구조로만 정한다. 우선순위는 업무 키트 > 스킬 > 지식이다. 키트 신호는 맨 위의 `.claude/agents` · `.claude/skills` · `.claude/commands` · `CLAUDE.md` · `AGENTS.md` · Codex 스킬 자리이고, 스킬은 맨 위 `SKILL.md`다.
- D-1210-NN(위임 판단): 업무 키트는 지금의 「템플릿」 지정이다(새 칸 없음). 이번에는 유형이 보이는 곳의 낱말만 「업무 키트」로 바꾼다.
- D-1210-NN(위임 판단): 미리 보기가 있는 경로에서는 화면이 판정하고 사람이 고른다. 파일이 나중에 들어오는 경로에서는 첫 내용을 기준으로 서버가 한 번 판정한다(행 잠금 확보 · 10분 이어받기).
- D-1210-NN(위임 판단): 파일이 나중에 들어오는 경로에서 스킬이 되면 맨 위를 내 스킬로 바로 등록하고, 지식은 숨은 원천으로 남긴다. 원천의 동기화 · 개선 후보는 이어진다.
- D-1210-NN(조사): 키트 안의 스킬은 묻지 않는다. 키트로 시작한 일의 작업 공간에서 쓰이고, 따로 꺼내려면 메뉴 「스킬로 등록」을 쓴다.
- D-1210-NN(위임 판단): 이미 있는 지식은 목록 응답의 `suggest`로 소유자에게 알리고, 하나씩 바꾸게 한다. 「지식으로 두기」는 행에 남긴다.
