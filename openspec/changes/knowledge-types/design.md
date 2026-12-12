# ADR: 지식 · 스킬 · 업무 키트는 한 항목의 유형이다 — 파일 구조로 정하고 그 자리에서 바꾸며, 「템플릿」은 「업무 키트」라고 부른다

- 상태: 2판 · 2026-12-10. 1판(사본 스킬 + 숨은 원천)은 사용자 답(12-10)을 반영해 바뀌었다. 선행 change skill-size-no-limit(#260, 2a86e31)와 folders-to-knowledge(#264, 7e4680b)가 main에 들어가, 이 가지에 origin/main(ea211135)을 merge하고 MODIFIED 원문을 그 main에서 다시 옮겼다(tasks 0). 이제 구현한다.
- 결정 기록: D-1210-NN. 사용자가 내린 결정 셋(키트 판정 기준 · 한 항목 모델 · 낱말 전부)은 Context에 원문 그대로 옮겼다. 결정 1 · 2 · 10은 사용자 결정, 결정 14는 사용자가 고른 안(오케스트레이터 설명), 결정 4 · 5 · 6 · 7 · 9 · 12는 위임받아 내린 판단, 결정 3 · 8 · 11 · 13은 조사로 정했다.
- 스펙: `knowledge-types`(ADDED 11), `folder-skills`(MODIFIED 5), `folder-github-sync`(MODIFIED 1 — 받기 권한), `skill-lifecycle`(MODIFIED 3 — fork를 만드는 사람 · 지식에서 온 스킬은 편집자 이상도 반영), `folder-refs`(MODIFIED 2 — 지식에서 온 스킬은 참조 원본 · 참조 자리를 지식처럼), `champion-folders`(MODIFIED 1 — 지식에서 온 스킬은 폴더째 올리기를 받음), `knowledge-naming`(MODIFIED 1 — 「이번에 그대로 두는 이름」을 업무 키트로 정리), 그리고 낱말을 바꾸는 MODIFIED — `template-folders` 10 · `chat-to-project` 5 · `process-map-formal` 8 · `local-agents` 5 · `project-room` 4 · `thread-to-project` 3(과 본 스펙의 SHALL 없던 요구 하나의 문단 순서) · `variation-seats` 2 · `chat-artifacts` 1 · `folder-trash` 1 · `mail-card-actions` 1 · `project-drive-sync` 1
- 설계 노트: 이 문서
- PR: 없음(가지 `feat/knowledge-types`만 push)
- 작업 보드: change `knowledge-types`(고치는 change: `folder-as-skill`)

## Context

**2026-12-10 08:39** 채팅 요청(원문은 proposal.md). 「새 지식」으로 등록했는데 내용이 스킬이면 다시 묻지 말고 바로 스킬로 한다. `.claude` 묶음은 세 번째 유형이고, 이름은 「업무 키트」다. 탭 순서는 「지식 · 스킬 · 업무 키트 · 휴지통」이다.

**2026-12-10 사용자 답(오케스트레이터 전달)** — 1판 초안에서 확인할 사항에 대한 답이다.
1. 업무 키트 기준: `.claude/agents` · `skills` · `commands`(와 Codex 스킬 자리)가 있을 때만 키트로 본다. 맨 위에 `CLAUDE.md`나 `AGENTS.md` 하나만 있으면 지식이다.
2. 원본 지식 처리: 「어차피 스킬이던 기존 폴더 ㅡ 지식이던 같은 방식으로 저장관리되는것리 아니었던가. 그냥 타입만 바뀌는 구조로 생각을 했다」. 즉 지식 · 스킬 · 업무 키트는 같은 항목이고 유형만 다르다. 스킬로 정해지면 사본을 만들고 원본을 숨기는 것이 아니라, 그 항목의 유형이 스킬로 바뀐다. 「원본이 바뀌면 개선 후보」는 필요한 곳(지식 안의 하위 스킬)에만 남긴다. 이미 있는 것(「skill-slide-msaschool」)도 같은 규칙으로, 주인에게 「유형을 스킬로 바꿀까요」를 제안한다. 기존 사본 스킬과의 호환 방안과 마이그레이션 방안을 적는다. fork는 그 스킬 항목의 사람별 변형이다.
3. 「템플릿」 낱말: 이번 change에서 모두 「업무 키트」로 바꾼다. 반영 요청 · 알림 · 채팅 추천 · 레인 편집기 등 남아 있는 모든 곳이 대상이다.

### 지금 구현(origin/main aea5e41f — 검토 대상)

| 영역 | 지금 동작 | 검토 대상 |
|---|---|---|
| 항목(폴더) | `pro_folders` 한 행 = 저장소 하나 + 구성원(`pro_folder_members`) + 변형(`pro_folder_variations`). `kind`는 `managed` · `linked` · `skill`(검사 제약 sql/008). | `server/lib/folders/service.js` |
| 스킬 항목 | `kind='skill'` + `settings.skill_name`, 이름 · 공개 범위 · 작성자는 `pro_skill_visibility`(PK 회사 + 이름, `folder_id`). 스킬 찾기는 `kind='skill' and settings->>'skill_name'`. main을 실행이 읽는 곳에 맞추는 일(`materialize`: 비공개는 작성자 사본 `/workspace/.pro-skills/…`, 회사 공유는 설치본)을 반영 뒤(`afterMerge`)에 한다. 반영 권한은 작성자와 그 스킬을 쓰는 에이전트의 담당자(`canMerge`). 역할은 구성원 역할 + 작성자(owner) + 담당자(editor) + 회사 공유면 모두 runner(`roleOf`). | `server/lib/folders/skills.js` · `service.js roleOf` |
| 스킬이라서 막는 것 | 폴더째 올리기(파일 하나 올리기는 편집자 이상이면 지금도 된다 — `service.js upload`는 연결형만 막는다), 작업실 · PC 작업본 열기, 다른 폴더의 참조 원본 되기, 폴더 휴지통(「스킬 화면에서 관리」), 지식 목록(스킬은 스킬 목록에서). 반영 · 반영 요청 · 검증은 스킬 전용 경로가 따로 있다. | `routes/folders.js`(올리기 · 작업실 · 반영) · `refs.js` · `trash.js` · `service.js listFolders` |
| 「내 fork」 | 스킬 항목의 변형 하나(kind `person`, `source.skill_fork`), 사람별로 스킬마다 하나(부분 유일 색인 sql/080). 반영 뒤 열린 fork에 main을 합친다. | `server/lib/folders/skillForks.js` |
| 지식 안의 스킬 | 새 `SKILL.md`를 띠 · 카드로 묻고, 고른 하위 폴더(맨 위 포함)를 **사본 스킬 항목**으로 만든다(`registerFrom` → 새 `kind='skill'` 행). 원래 폴더의 그 자리가 바뀌면 사본 스킬에 개선 후보를 만든다(`noticeChanged` → `proposeFromSource`, 관리형 폴더에서만). | `server/lib/folders/skillOffer.js` · `SkillOfferPanel.vue` |
| 미리 보기 | 지식 목록에 놓은 폴더의 맨 위가 스킬이면 지식은 만들지 않고 스킬 항목 하나만 만든다(`skillOnly` → `POST /folders/skills/import`). | `FolderDropSheet.vue` · `src/skillFind.js` |
| 템플릿 | 관리형 폴더의 `settings.template`(지정 · 소유자), 「템플릿으로 시작」 → 작업 공간(변형 `var/t/…`), 반영 요청 · 채팅 추천 · 레인 「템플릿 폴더」 · 「레인 템플릿」 표시. 화면 · 서버 문구와 스펙 열 곳에 「템플릿」 낱말이 있다. | `templates.js` · `templateMark.js` · `src/components/ontology/*` · `ProjectFolderBar.vue` 등 |
| 에이전트 자산 | 위치 규칙(`kit-places.json` — 데스크톱 사본과 같아야 함, 시험 CH-U-08)으로 찾아 `pro_folder_kit`에 둔다. | `kit.js` · `KitTab.vue` |
| GitHub · 내 PC | GitHub 동기화의 「받기」는 편집자 이상(`gitSync` `may.pull`), 내 PC 「지금 올리기」는 그 PC 사용자의 밀어 넣기. 둘 다 main을 바로 바꾸고, 그 뒤 색인한다. | `gitSync.js` · `gitImport.js` · `sources.js` · `pushCheck.js` |

정리하면, 스킬은 이미 「폴더 한 행 + 이름 · 공개 범위 기록」으로 저장된다. 「사본 스킬」은 지식 안의 스킬을 등록할 때 새 행을 만들면서 생긴다. 그러므로 「유형만 바뀌는 구조」는 같은 행의 `kind` · `settings`와 공개 범위 기록을 바꾸면 된다. 새 저장 구조는 필요 없다.

### 앞서 들어간 change와의 겹침(병합됨)

| change | 하는 일 | 겹치는 곳 |
|---|---|---|
| `skill-size-no-limit`(#260 병합 · 2a86e31) | 스킬만의 300개 · 8 MB 한도를 없애고 한 번에 올리는 한도만 남긴다. 「＋ 스킬 추가」를 부품으로 떼어 지식 목록 · 지식 화면에도 둔다. 회사 공유 ZIP을 파일에서 보낸다. | `FolderList.vue` 머리 · 탭, `FolderDropSheet.vue`, `skillOffer.js` 한도, `FolderDetail.vue`. 유형을 스킬로 바꿀 때 만드는 비공개 사본의 크기 한도는 그 change의 한도다. 「＋ 스킬 추가」는 「지식」 · 「스킬」 탭에만 두고, 「업무 키트」 탭에는 두지 않는다. |
| `folders-to-knowledge`(#264 병합 · 7e4680b) | 화면 · 안내 · 튜토리얼 · 스펙의 「폴더」를 「지식」으로 바꿨다(스펙 `knowledge-naming`). 「템플릿 폴더 · 챔피언 폴더 · 프로세스 폴더」는 이 change로 미뤘고, 남은 「폴더」 글을 고정 목록 시험(KNW-U-01 — `server/test/fixtures/knowledge-folder-words.json`)으로 지킨다. | 같은 화면 문구 · 사전 · 고정 목록. 이 change는 고정 목록의 「이번에 그대로 두는 이름」 글(44개)을 업무 키트 이름으로 바꾸고 그 까닭을 없앤다(`knowledge-naming` MODIFIED). 「챔피언 폴더」는 진짜 폴더(내 PC 폴더) 뜻이면 「진짜 폴더」 까닭으로 옮긴다. 새 문구는 「지식」을 쓴다. |

**구현 차례:** skill-size-no-limit → folders-to-knowledge → knowledge-types. 두 change가 들어간 main을 이 가지에 merge했고(rebase 없음), MODIFIED 원문(스펙 열다섯 곳)을 그 main에서 다시 옮겨 spec-check를 다시 돌렸다(tasks 0).

## Goals / Non-Goals

**Goals:**
- 지식 · 스킬 · 업무 키트를 한 항목의 유형으로 다룬다. 유형을 바꿔도 주소 · 이력 · 구성원 · 원천 동기화 · 변형은 이어진다.
- 새 지식을 등록할 때 파일 구조로 유형을 정한다(키트 > 스킬 > 지식). 미리 보기가 있는 경로는 화면이, 파일이 나중에 오는 경로는 첫 내용이 들어올 때 서버가 정한다.
- 등록한 뒤에도 유형을 바꾸고(지식 ↔ 키트, 지식 → 스킬), 되돌린다(스킬 → 지식). 바꿀 수 없는 상태를 정한다.
- 이미 있는 지식 중 스킬 · 키트 구조인 항목을 소유자에게 제안한다.
- 「템플릿」 낱말을 사람에게 보이는 모든 곳에서 「업무 키트」로 바꾼다.

**Non-Goals:**
- 지식 안의 하위 폴더에 있는 스킬을 떼어 새 항목으로 옮기는 일. 지금처럼 사본 등록 + 개선 후보로 둔다(결정 7).
- 이미 있는 「지식 + 사본 스킬」 쌍을 저절로 합치는 일(결정 9).
- 회사에 공유한 스킬을 지식으로 되돌리는 일(회사 설치를 해제하는 경로가 지금 없다 — 결정 5).
- 키트를 마켓플레이스로 내보내는 일, 키트 안 에이전트 선언을 Lite 에이전트 설정으로 바꿔 실행하는 일(proposal의 범위 밖).
- 새 DB 칸 · 마이그레이션 · 새 서비스, 데스크톱 앱 변경.

## Decisions

### 1. 한 항목, 유형만 다르다 — 유형은 지금 있는 칸으로 나타내고, 바꾸기는 같은 행을 바꾼다 (사용자 결정)

| 유형 | 같은 행에서 무엇으로 나타내나 | 목록 |
|---|---|---|
| 지식 | `kind` `managed`(또는 `linked`), 템플릿 지정 없음 | 「지식」 탭 |
| 업무 키트 | `kind` `managed` + `settings.template = {by, at, auto?}`(지금 그대로) | 「업무 키트」 탭 |
| 스킬 | `kind` `skill` + `settings.skill_name` + `pro_skill_visibility` 한 줄(`folder_id` = 이 행) | 「스킬」 탭 |

- 유형을 바꿀 때는 그 행의 `kind` · `settings`와 공개 범위 한 줄을 하나의 거래 안에서 바꾼다. 저장소 · 구성원 · 변형 · `settings.origin`(GitHub) · `settings.champion`(내 PC) · 색인은 건드리지 않는다. 그래서 주소(slug)도 그대로다. 스킬을 찾는 곳은 slug가 아니라 `settings.skill_name`을 보므로 문제없다.
- 스킬 쪽 장치(목록 · 역할 · 반영 권한 · fork · 반영 뒤 사본 맞추기 · 막는 경로)는 모두 `kind='skill'`을 본다. 그래서 `kind`를 바꾸면 그 장치들이 바뀐 항목에도 그대로 적용된다. 두 번째 「이건 스킬인가」 판정을 만들지 않는다.

고르지 않은 안:
- (가) 1판: 사본 스킬 항목을 만들고 원래 지식은 숨은 원천으로 둔다. 사용자가 「그냥 타입만 바뀌는 구조」라고 했고, 항목이 둘이 되어 숨김 · 개인정보 · 개선 후보 같은 문제가 뒤따른다.
- (나) `kind`는 `managed`로 두고 `settings.type = 'skill'`로 스킬을 표시한다. 위의 스킬 장치 수십 곳(`kind === 'skill'`)에 두 번째 판정을 넣어야 하고, 하나라도 빠지면 반영 권한에 허점이 생긴다.
- (다) `pro_folders.type` 칸을 새로 둔다. 마이그레이션이 필요하고, `kind`와 같은 뜻을 담은 칸이 둘이 된다.

### 2. 판정은 파일 구조로만 — 키트 신호는 맨 위의 `.claude/agents` · `skills` · `commands`와 Codex 스킬 자리 (사용자 결정)

- 업무 키트 신호(맨 위에서): `.claude/agents/*.md` · `.claude/skills/*/SKILL.md` · `.claude/commands/**/*.md` · `.codex/skills/*/SKILL.md` · `.agents/skills/*/SKILL.md`. 하나라도 있으면 키트다. 맨 위 `SKILL.md`가 함께 있어도 키트다.
- 스킬: 키트가 아니고 맨 위에 `SKILL.md`가 있으면 스킬이다(이름은 `isSkillMd`와 같다 — 대소문자 · 끝의 점 · 공백 무시).
- 지식: 나머지는 지식이다. `CLAUDE.md` · `AGENTS.md` · `GEMINI.md`처럼 지침 파일만 있는 코드 · 문서 저장소도 지식이다(사용자 결정).
- 규칙 데이터는 서버의 새 파일 `server/lib/folders/knowledge-types.json` 하나에 둔다(키트 신호 글롭 · 맨 위 스킬 이름 · 순서). 글롭을 비교할 때는 에이전트 자산 찾기(`kit.js matchGlob`)를 그대로 쓴다. `kit-places.json`에는 넣지 않는다. 그 파일은 데스크톱 사본과 같아야 한다는 계약(시험 CH-U-08)이 있어서, 넣으면 데스크톱 사본도 함께 배포해야 한다.
- 화면은 `GET /folders/upload-rules`에 실려 오는 `types`로 판정한다. 화면의 gitignore 형식 `globRe`(`src/folderDrop.js`)의 옵션을 확장해 쓸 수 있는지 먼저 확인하고, 안 되면 `matchGlob`을 옮긴 작은 함수를 둔다. 같은 구조 표(KT-U-01)를 양쪽에 넣어 같은 결과가 나오는지 시험한다(KT-U-02 — `skillFind.js` ↔ `skillOffer`의 FSK-U-08과 같은 방식).

고르지 않은 안: 1판의 「맨 위 `CLAUDE.md` · `AGENTS.md` 하나만 있어도 키트」. 가져온 코드 저장소 대부분이 키트가 되어 「지식」 탭에서 빠지고 업무 키트 추천에 섞인다.

### 3. 어디서 판정하나 — 미리 보기 경로는 화면이, 파일이 나중에 오는 경로는 첫 내용에서 서버가 (조사로 정함)

- **미리 보기 경로**(지식 목록이나 「새 지식」 창에 폴더 놓기): 화면이 판정하고 사람이 고른다. 스킬이면 지금의 `POST /folders/skills/import`가 스킬 유형의 항목 하나를 만든다(지식 항목은 만들지 않는다 — 이것도 「한 항목」이다). 키트면 `POST /folders {…, type: 'kit'}`로, 서버가 만들 때 지정 기록을 둔다.
- **나중에 오는 경로**(GitHub 주소 · 내 PC 폴더 · 채팅 제안 · 채팅의 GitHub 만들기): 생성 요청이 `type`(`auto` · `knowledge` · `kit` · `skill`)을 받는다. `kit`이면 만들 때 지정하고, `knowledge`이면 아무것도 하지 않는다. `auto` · `skill`이면 행에 `settings.type_auto = {state: 'pending', want, by, at}`를 둔다. 색인 과정에서 main에 첫 내용이 들어온 것을 확인하면, 같은 처리 과정에서 **묻기 전에** 판정하고 적용한다. 스킬이면 결정 4의 「유형을 스킬로 바꾸기」를 그 항목에 그대로 쓴다. 끝나면 `type_auto.state`를 `done`으로 바꾸고 결과(`kit` · `skill` · `knowledge` · 실패 사유)를 남긴다.
- 첫 내용이 아직 없으면(빈 저장소 · 가져오기 실패 · 데스크톱이 아직 올리는 중) `pending`으로 남는다. 화면에는 지금의 가져오기 · 올리기 상태를 보여 준다. 「내용을 보고 유형을 정하는 중…」은 첫 내용이 들어온 뒤 적용이 끝날 때까지만 보인다.
- 시스템이 스스로 만드는 폴더와 빈 「새 지식」에는 `type_auto`를 두지 않는다.

고르지 않은 안: GitHub 주소를 넣을 때 GitHub API로 맨 위 목록을 받아 미리 판정한다. 인증 없는 API 상한(서버 IP당 시간당 60회)을 회사들이 함께 쓰고, 비공개 저장소는 토큰이 필요하다. 최종 판단은 결국 첫 내용으로 해야 한다.

### 4. 지식 → 스킬(「유형을 스킬로 바꾸기」) — 소유자가, 조건을 갖춘 지식만, 한 거래로 (위임 판단)

**누가:** 그 지식의 소유자. 바꾼 사람이 작성자(`pro_skill_visibility.author_id`)가 되고, 공개 범위는 「구성원」이다(`visibility`는 `private` + 항목의 `skill_audience = 'members'` — 결정 14). 첫 내용을 적용할 때는 등록한 사람(새 항목의 유일한 소유자)이 바꾼 사람이다. 편집자에게는 띠에 「유형은 소유자가 바꿔요」만 보인다. 유형은 모든 구성원에게 영향을 주므로 소유자만 바꾼다.

**조건과 거절**

| 조건 | 거절 | 까닭 |
|---|---|---|
| 소유자다 | 403 | 위 |
| 관리형이고, 작업 폴더 · 프로젝트 자체 지식 · 연결형이 아니다 | 400 `not_managed` | 연결형은 서버 디스크의 저장소이고, 작업 · 프로젝트 폴더는 해당 작업에 속한다 |
| 업무 키트가 아니다 | 409 `kit` | 키트의 작업 공간 규칙(`var/t/…`)과 스킬 규칙이 한 항목에 겹치지 않게, 먼저 「지식으로 바꾸기」 |
| main 맨 위에 front matter가 유효한 `SKILL.md` | 400 `no_skill_md` · `no_front` · `no_description` | 스킬 설치 · 실행이 맨 위 `SKILL.md`를 읽는다(`folder-skills`와 같은 검사) |
| 스킬 이름이 사용 중이지 않다(회사 스킬 · 모든 사용자의 비공개 스킬) | 409 `name_taken` | 이름의 중복은 공개 범위 표의 PK가 막는다. 다른 이름을 받으면 `skill_name`만 그 이름이고 `SKILL.md`는 그대로다(지금 `importSkill`의 이름 바꾸기와 같다) |
| (조건 아님) 쓰는 곳 — 붙은 대화 · 일하는 프로젝트 · 회의 자료 · 다른 지식의 참조 자리 · 프로세스 레인 · 열린 작업본 | 없음 | 사용자 12-12 「타입이 바뀐다고 그 본질이 바뀌는게 없어야 한다. 영향이 없어야 한다.」 — 유형은 이름표라 쓰는 곳을 떼거나 막지 않고, 바뀐 뒤에도 그대로 동작하게 한다(아래 「쓰는 곳은 그대로」). 1판 · 2판의 409 `referenced` · `attached` · `open_seats`는 없앴다 |
| 휴지통에 없다 | 404 | |
| 크기가 스킬 등록 한도 안이다 | 413 | 비공개 사본을 만든다 |


**순서(한 거래 + 뒤처리):** 행을 잠그고 조건을 다시 확인한 뒤 → 이름을 지금의 `visibility(name)`으로 확인한다(공개 범위 표뿐 아니라 이 표가 생기기 전에 설치된 회사 스킬 — `tenant_skills` · 설치 폴더 — 도 본다) → `pro_skill_visibility`에 (이름, private, 작성자, `folder_id`) 한 줄을 넣는다(그사이 다른 요청이 같은 이름을 넣었으면 PK가 409 — 검증 B2-1) → `kind='skill'`, `settings.skill_name`, `settings.skill_audience = 'members'`를 쓰고 `skill_offer.pending`을 비우며, 열린 카드를 「스킬로 바뀌어 묻지 않아요」로 닫는다 → 거래를 끝낸 뒤 `materialize`로 작성자의 실행용 사본을 만든다(구성원의 사본은 그 사람이 쓸 때 — 결정 14)(실패하면 행에 `settings.skill_copy = 'stale'`를 남기고, 다음 반영 · main 이동의 후속 처리나 10분 정리 틀이 다시 만든다 — 사람 말을 읽어 스킬을 고르는 `privateSkillFor`에 기대지 않는다, 검증 B3-2).

**쓰는 곳은 그대로(사용자 결정 12-12):** 유형을 바꿔도 그 항목을 쓰던 곳은 떼거나 막거나 복사하거나 다른 곳을 가리키게 하지 않는다. `pro_thread_folders`(대화 · 프로젝트, 프로젝트의 변형) · 회의 자료 · `pro_folder_refs` · 레인의 `folders` · `pro_variation_seats`와 변형의 행은 그대로이고, 바뀐 뒤에도 똑같이 동작하도록 「관리형만」 보던 확인을 스킬 유형까지 넓혔다. 참조 자리의 원본 읽기와 그 항목이 가진 자리(`refs.js` — `KEEPS_SLOTS`), 레인의 업무 키트 보내기와 그 git 읽기(`localAgents/steps.js` · `devices.js gitAccess`), PC 작업본 · 남은 작업본의 git 토큰 확인(`devices.js seatAccess` · `leftAccess` — `SERVED`), 작업본 연결(`seatLink.js`)이 그것이다. 대화 · 프로젝트의 연결과 회의 자료는 종류를 보지 않고 읽으므로 그대로 동작한다. 스킬 main은 반영 권한이 있는 사람만 바꾼다는 규칙(결정 6)은 그대로다 — 작업본은 자기 변형에 올리고, main에는 반영으로만 들어간다. 스킬에 필요한 것(공개 범위 줄 · 실행용 사본)은 옆에 더한다. 처음부터 스킬로 만든 항목에서는 새로 붙이기 · 새 참조 원본 되기 · 새 작업본 열기가 지금 규칙 그대로(하지 않음)다. 지식에서 온 스킬은 이것들도 지식일 때처럼 한다(「바뀐 뒤」).
- 고르지 않은 안(12-12 물을 것의 보기): (가) 다른 사람의 대화 · 일하는 프로젝트가 있으면 막기(2판 구현), (나) 대화 연결만 시스템이 떼고 알리기, (다) 확인 뒤 프로젝트 연결까지 떼기. 사용자는 셋 모두 아니고 「영향이 없어야 한다」를 골랐다. 같은 까닭으로 1 · 2판의 「참조됨 · 열린 작업본이면 막기」도 없앴다(막는 것도 영향이다).

**바뀐 뒤:** 구성원 행은 그대로이고, 역할은 `roleOf`대로 구성원 역할 + 작성자 + 담당자다. 반영 · 반영 요청 · 검증은 스킬 경로를 쓴다. 「내 fork」는 그 스킬을 실행에서 쓰는 사람이 쓴다 — 비공개면 작성자, 회사에 공유했으면 회사 사람들이다(스펙 `skill-lifecycle` 그대로). 비공개 스킬의 다른 구성원은 fork를 만들지 않고, 고칠 내용은 보통 변형으로 낸다. 지식에서 온 스킬(`settings.from_knowledge`)은 지식이 하던 일을 모두 그대로 한다 — 대화 · 프로젝트에 붙이기(`threadFolders.js`), 작업본 열기 · 작업실(`routes/folders.js` 작업실 · PC 열기, `seats.js canMain`, 화면 `writesMain`), 폴더째 올리기(`routes/folders.js files/batch` · `service.js uploadMany`) · main에 바로 쓰기 · 반영(결정 6 — 편집자 이상), 참조 원본 되기(`refs.js`), 회의 자료 · 멘션(`meetings/materials.js` · `fileRefs.js`), 레인의 업무 키트(`ontology/lanes.js`) (사용자 결정 12-12 「영향이 없어야 한다」 · (나)). 다른 것은 「스킬」 탭에 보이는 것과 항목 휴지통 대신 「지식으로 되돌리기」로 다루는 것뿐이다(`trash.js`는 스킬 항목을 지우지 않는다 — 공개 범위 기록 · 사본 정리가 「지식으로 되돌리기」에 있다). 처음부터 스킬인 항목은 지금처럼 이 경로들을 막는다. 확인 창에 「스킬이 되면 달라지는 것」으로 적는다. 열린 일반 변형은 남는다. 그 지식의 하위 폴더를 사본 스킬로 등록해 둔 경우에는 계속 개선 후보를 받는다(`noticeChanged`의 관리형 조건을 「관리형 또는 스킬」로 넓힌다).

**구성원과 공개 범위:** 바꾼 스킬의 공개 범위는 「구성원」이다(결정 14 — 사용자가 고른 안). 작성자와 그 항목의 실행 이상 구성원의 실행 · 「내 fork」가 이 스킬을 쓴다. 지금 `listSkills`는 비공개 스킬을 작성자에게만 보여 주므로, 「스킬」 탭에 **내가 구성원인 스킬 항목**도 보이게 넓힌다(「구성원 공개」 · 「비공개 — 작성자만 실행」).

고르지 않은 안: 편집자도 바꿀 수 있게 한다(지금 띠 등록은 편집자도 했다). 지금 띠 등록은 사본을 만들어 원래 항목을 바꾸지 않았다. 지금은 모든 구성원의 항목이 바뀌므로 소유자만 바꾼다.

### 5. 스킬 → 지식(「지식으로 되돌리기」) — 작성자가, 비공개이고 다른 데서 쓰지 않을 때만 (위임 판단)

- 조건: 작성자다(403). 회사에 공유하지 않았다 — 「비공개」 · 「구성원」(409 `shared` — 회사 공유는 deepagents 설치본 · `tenant_skills` · 담당자 연결을 만들고, 이를 해제하는 경로가 지금 없다). 살아 있는 「내 fork」와 열린 반영 요청이 없다(409 `live_forks` — 구성원의 fork 포함. fork는 스킬 규칙의 변형이라, 지식이 되면 어디에도 반영할 수 없다). `agent_skills`에 이 이름을 쓰는 에이전트가 없다(409 `in_use`).
- 순서: 행 잠금 → 공개 범위 줄 삭제 → `kind='managed'`, `skill_name` 지움, `settings.type_kept = {by, at, from: 'skill'}`(제안에 다시 나오지 않게) → 비공개 사본 지움. 이름은 비워져 다른 스킬이 쓸 수 있다. `skill_contributions` 같은 이름 기준 기록은 이력으로 남긴다.
- 처음부터 스킬로 만든 항목(놓기 · ZIP · 채팅의 「스킬 만들어줘」)도 같은 조건으로 되돌릴 수 있다. 맨 위에 `SKILL.md`가 있는 지식이 된다.

### 6. 스킬 항목의 main이 반영 밖의 경로로 바뀔 때 — 지식에서 온 스킬은 지식일 때처럼, 처음부터 스킬인 항목은 반영 권한만, 뒷일은 반영과 같게 (사용자 결정 12-12 (나))

한 항목 모델에서는 GitHub 동기화 · 내 PC 「지금 올리기」가 스킬에서도 이어진다(사용자 답). 2판은 스킬의 main을 실행이 읽는다는 까닭으로 main에 바로 쓰는 모든 경로를 반영 권한이 있는 사람(작성자 · 담당자)으로 좁혔다. 12-12 사용자는 「타입이 바뀐다고 그 본질이 바뀌는게 없어야 한다. 영향이 없어야 한다」에 이어 물을 것에 (나)를 골랐다 — 지식에서 바뀐 스킬은 편집자의 main 쓰기를 그대로 둔다.

- **범위(사용자 답 12-12 — 「지식이었던 적이 없는 스킬은 지금 규칙」):** 놓기 미리 보기에서 「스킬」로 고르면 지식 항목이 생기지 않고 스킬 항목만 생기므로(첫 요구) 처음부터 스킬이다. GitHub · 내 PC · 채팅 제안은 지식 항목으로 등록된 뒤 첫 내용에서 그 항목이 스킬이 되므로 지식에서 온 스킬이다. 사람이 놓기에서 「지식」으로 올린 뒤 유형을 바꾼 것도 그렇다. 길마다 무엇이 생기는지가 다르므로 규칙도 그것을 따른다.
- **지식에서 온 스킬의 표시:** 지식이 스킬로 바뀔 때(유형 바꾸기 · 첫 내용 판정 — 둘 다 `toSkill`) 항목 행에 `settings.from_knowledge = {by, at}`를 남기고, 지식으로 되돌리면 지운다. 처음부터 스킬로 만든 항목(놓기 · ZIP · 채팅 · 하위 폴더 사본 · 내 PC 스킬 제안)에는 없다. 판단은 `service.js fromKnowledge` · `writesAsKnowledge` 한 곳이다.
- **반영 권한(`skills.js canMerge`):** 작성자 · 담당자에 더해, 지식에서 온 스킬은 그 항목의 편집자 이상 구성원(소유자 · 편집자)도 반영 권한을 가진다 — 지식일 때 반영하던 사람이 그대로 반영한다. main에 바로 쓰는 모든 경로(파일 올리기 · 지우기 · 되살리기 · 편집기 저장 · main 작업실 · GitHub 받기 · 내 PC 올리기)는 지금처럼 한 곳의 확인(`skills.js assertMainWrite` — `canMerge`)을 거치므로, 이 한 줄로 지식일 때와 같아진다. 실행 설정을 켜는 기준(결정 14 — 반영 권한)도 따라서 편집자에게는 켜고, 실행 구성원에게만 끈다.
- **관리형만 보던 쓰기 경로:** 폴더째 올리기(`service.js uploadMany`), 대화에서 넣기(`fileRefs.js dropInto`), 편집기 저장 가능 표시(`fileRefs.js` `canEdit`), 문서 정리(`filing.js`), 메일 첨부의 편집 가능 표시(`mailAttachments.js`)는 `writesAsKnowledge`로 넓혔다. 화면은 같은 표시(`from_knowledge`)로 「올리기 ▾」 · 놓기 칸을 보인다(`FolderDetail` `writesMain`).
- **처음부터 스킬인 항목:** 지금 규칙 그대로 — main에 바로 쓰는 일은 반영 권한이 있는 사람만, 다른 사람은 403(`skill_main`)이고 변형으로 낸다. 폴더째 올리기 · 대화에서 넣기는 하지 않는다. 반영 권한이 없는 편집자에게 편집기는 보기 전용으로 열린다.
- 지금 내 PC 동기화의 권한 확인은 관리형 항목만 받았다(`sources.js` · `localAgents/devices.js`). 그대로 두면 스킬이 되는 순간 「지금 올리기」 · 받기가 끊기므로, 두 확인을 「관리형 또는 스킬」로 넓히고, 스킬 항목이면 밀어 넣기(push)는 `canMerge`로, 받기(읽기)는 역할로 확인한다. 스킬 항목의 출처(`settings.champion`) 행과 PC 쪽 연결은 바꾸기 전후로 그대로다(검증 B2-1).
- main이 이 경로로 바뀌면, 색인 과정에서 main 이동을 확인할 때 반영 후 처리 가운데 반영 요청 기록을 뺀 부분을 똑같이 한다. 곧 `materialize`(비공개 사본 · 구성원 사본 · 회사 설치본 맞추기)와 열린 fork에 main 합치기(`skillForks`)다. 개선 후보는 만들지 않는다(같은 항목이므로 — 사용자 답).

고르지 않은 안: (가) 2판대로 스킬 main은 작성자 · 담당자만(12-12 물을 것의 보기 — 사용자가 고르지 않음). (다) 바꿀 때 소유자가 편집자를 반영 권한자로 올릴지 고른다(같음). 동기화가 들어오면 바로 반영하지 않고 개선 후보로 쌓기(1판 · folder-as-skill 결정 2의 방식 — 사용자 답 「같은 항목의 변형 · 반영으로 된다」와 맞지 않음).

### 7. 지식에 섞인 스킬(하위 폴더의 `SKILL.md`) — 지금 흐름 그대로, 맨 위만 유형 바꾸기로 (위임 판단 — 단순한 쪽)

- 지식은 지식으로 남는다. 하위 폴더의 `SKILL.md`는 지금처럼 띠 · 카드로 묻고, 고른 하위 폴더를 **사본 스킬 항목**으로 등록한다. 원래 지식의 그 자리가 바뀌면 사본 스킬에 개선 후보를 만든다(folder-as-skill 결정 2는 이 경우에만 남는다).
- 맨 위(`dir ''`)는 사본으로 등록하지 않는다. 띠 · 메뉴 「스킬로 등록」 · 미리 보기에서 맨 위는 「유형을 스킬로 바꾸기」(결정 4, 소유자)로 보인다.

고르지 않은 안:
- (나) 하위 폴더를 떼어 새 스킬 항목으로 옮긴다(지식에서는 그 파일을 지움). 지식의 파일이 바뀌고, 다른 구성원의 변형 · 참조와 부딪친다. 되돌리기도 어렵다.
- (다) 하위 스킬 띠를 없애고, 사람이 「＋ 스킬 추가」로 따로 올리게 한다. 12-09에 사용자가 요청해 만든 기능(「스킬이 포함된 폴더입니다…」)을 없앤다.

### 8. folder-as-skill · skill-fork-lifecycle(병합됨)과 맞물림 (조사로 정함)

| 개념(그 change의 말) | 이 change 뒤 |
|---|---|
| 「스킬 폴더」(`kind='skill'`) | 「스킬 유형의 항목」. 같은 행 · 같은 장치다. 지식에서 바뀐 것은 `settings.from_knowledge` 표시 하나로 구별한다 — 지식이 하던 일(붙이기 · 작업본 · 참조 원본 · 편집자 이상의 main 쓰기와 반영)을 그대로 하고, 처음부터 스킬로 만든 것은 지금 스킬 규칙이다(결정 4 · 6, 사용자 결정 12-12). |
| 띠 · 카드로 묻고 하위 폴더를 등록 | 하위 폴더는 그대로 사본 등록. 맨 위는 「유형을 스킬로 바꾸기」로 바뀐다. |
| 원래 폴더가 바뀌면 개선 후보(결정 2) | 하위 폴더 사본에만 남는다. 이 change 전에 맨 위를 사본으로 등록한 것도 호환을 위해 남긴다(결정 9). 같은 항목은 변형 · 반영과 결정 6이 대신한다. |
| 미리 보기의 「이 폴더 자체가 스킬」(`skillOnly`) | 같다 — 스킬 유형의 항목 하나를 만든다. |
| 「＋ 스킬 추가」 · 같은 이름 409 · 새 내용으로 바꾸기 | 같다. 유형 바꾸기에서는 같은 이름이면 다른 이름만 받는다(바꿀 항목이 이미 있으므로 「새 내용으로 바꾸기」는 없다). |
| 「내 fork」 = 스킬 폴더의 사람별 변형 | 같다 — 스킬 항목의 사람별 변형. 지식에서 바뀐 스킬에도 같은 색인과 유일 조건이 적용된다. fork를 만드는 사람은 「그 스킬을 실행에서 쓰는 사람」이고, 공개 범위 「구성원」이면 실행 이상 구성원이 여기에 든다. `skill-lifecycle`의 두 요구(fork를 만드는 사람 · 자기 fork를 읽는 사람)를 MODIFIED로 고친다(결정 14). 되돌리기는 살아 있는 fork가 있으면 막는다(결정 5). |
| 반영 권한(`canMerge`) · 반영 뒤 사본 맞추기 · fork에 main 합치기 | 같다(처음부터 스킬인 항목). 지식에서 온 스킬은 그 항목의 편집자 이상 구성원도 `canMerge`(결정 6 — 사용자 결정 12-12 (나)), 그래서 `skill-lifecycle` 「스킬 주인은 후보 여럿에서 파일 단위로 골라 메인에 반영한다」를 MODIFIED로 고친다. 다만 `skill-lifecycle` 「메인이 바뀌면 fork 에 메인을 합치고…」의 계기는 지금 「반영」이다. 이 change의 `knowledge-types` 요구 「스킬 항목의 main이 반영 밖의 경로로 바뀔 때도…」가 그 계기에 「받기 · 내 PC 올리기 · 바로 쓰기로 main이 움직일 때」를 더한다(합치는 방법 · 겹침 알림은 그 요구 그대로). 아카이브할 때 `skill-lifecycle` 요구에 한 구절로 옮긴다(검증 A4-2). |

`skill-lifecycle` 스펙은 fork를 만드는 사람 · 자기 fork를 읽는 사람의 두 요구를 MODIFIED로 고친다(결정 14 — 공개 범위 「구성원」). fork 합치기의 계기(반영 밖의 main 이동)를 더하는 일은 `knowledge-types` 요구가 정하고, 아카이브할 때 그 요구에 한 구절로 옮긴다(tasks 6.2).

### 9. 호환 · 마이그레이션 — DB 스키마는 그대로, 데이터는 사람이 바꿀 때만 (위임 판단)

1. **이미 있는 스킬 항목**(`kind='skill'` — 놓기 · ZIP · 채팅 · 설치본에서 만든 것, 하위 폴더 사본): 바꿀 것이 없다. 이미 「스킬 유형의 항목」이다.
2. **맨 위를 사본으로 등록해 둔 쌍**(지식의 `skill_offer.registered['']` + 사본 스킬의 `settings.from = {slug, dir: ''}`): 저절로 합치지 않는다. 두 항목의 구성원 · 공개 범위(회사 공유일 수 있음) · fork · 이력이 다를 수 있어서, 합치면 어느 한쪽을 잃는다. 개선 후보는 지금처럼 이어진다. 제안(결정 12)에서도 빼서 「유형을 스킬로 바꾸기」로 같은 이름이 둘 생기지 않게 한다. 지식 쪽이 더는 필요 없으면 사람이 휴지통에 넣는다(그러면 후보도 멈춘다). 「하나로 합치기」는 필요하면 후속 change로 한다.
3. **맨 위에 `SKILL.md`가 있는 보통 지식**(사용자 사례 「skill-slide-msaschool」 — 한도에 막혀 등록되지 않았다): 소유자에게 「유형을 스킬로 바꿀까요?」를 제안한다(띠 · 「살펴보기」).
4. **DB:** 스키마 변경이 없다. `kind` 검사 제약은 이미 `skill`을 허용하고, `pro_skill_visibility.folder_id`도 있다. 바꾸기 · 되돌리기는 행 하나와 공개 범위 한 줄만 고친다. 일괄 데이터 이전은 없다. 배포 순서도 자유롭다(새 서버만 이 동작을 한다).
5. **slug:** 지식에서 바뀐 스킬은 `skill-…` 꼴이 아닌 원래 slug를 쓴다. 스킬을 이름으로 찾는 곳은 모두 `settings.skill_name`을 보고, 처음 열 때 스킬 항목을 만드는 `ensureSkillFolder`도 이름으로 먼저 찾으므로 중복으로 생기지 않는다.

### 10. 「템플릿」 → 「업무 키트」, 사람에게 보이는 곳 전부 (사용자 결정)

- 대응표와 바꾸지 않는 것은 스펙 `knowledge-types` 마지막 요구에 있다. 핵심은 다음과 같다. 「템플릿」 → 「업무 키트」, 「템플릿으로 지정」 · 「지정 풀기」 → 「업무 키트로 바꾸기」 · 「지식으로 바꾸기」, 「템플릿으로 시작」 → 「이 키트로 일 시작」, 「레인 템플릿」 → 「레인 키트」, 레인의 「템플릿 폴더」 → 「업무 키트」, 영어 Template → Work kit.
- 스펙: 해당 낱말이 있는 요구 41개를 열한 곳에서 MODIFIED로 고친다(병합 뒤 main 기준 — `project-drive-sync`와 `local-agents`의 새 요구 하나가 더해졌다). 원문에서 기계적으로 낱말 · 조사만 바꾸고(이름 · 코드 · 인용은 보호), 사람이 바뀐 줄을 모두 읽어 확인했다. 각 스펙의 Purpose 문단은 델타로 바꿀 수 없으므로 아카이브할 때 같은 대응표로 고친다(tasks 6.2).
- 다른 뜻의 「템플릿」은 바꾸지 않는다. `desktop-app`의 macOS 「템플릿 이미지」(아이콘 형식)와 `office-live-edit`의 문서 이름 「회의록 템플릿」이 그렇다.
- 코드: 화면 문구(지식 목록 · 지식 화면 · 작업 공간 막대와 화면 · 반영 요청 시트 · 새 프로젝트 · 채팅 추천 카드 · 프로세스 지도의 레인 시트 · 시뮬레이션 · 단계 패널), 서버 문구(`templates.js`의 409 · 400 · 알림, 채팅 추천, 에이전트 · CLI 안내), 영어 사전, 튜토리얼 · 제품 소개다. 안쪽 이름(`TEMPLATE.md`, `template` 필드, `var/t/…`, 작업 폴더의 `템플릿/<이름>` 경로, 스펙 이름)은 바꾸지 않는다. 경로를 바꾸면 이미 꺼낸 작업 폴더 · CLI 안내와 어긋나기 때문이다.

고르지 않은 안: 1판의 「유형이 보이는 곳만 이번에 바꾸고 나머지는 별도 change로」. 사용자가 이번에 모두 바꾸기로 했다.

### 11. 키트 안의 스킬은 묻지 않는다 (조사로 정함)

키트 안의 `.claude/skills/*`는 「이 키트로 일 시작」이 만드는 작업 공간에 그대로 들어간다. 서버 에이전트는 안내로, 내 PC CLI는 `.claude`를 스스로 읽어서 쓴다. 그래서 키트에서는 묻지 않는다(`noticeAdded`가 키트를 건너뜀). 따로 꺼내려면 메뉴 「스킬로 등록」으로 사본 스킬 항목을 만든다(결정 7과 같은 사본 흐름). 지식이 키트나 스킬로 바뀌면 묻던 질문을 닫고, 카드 결과에 「유형이 바뀜」을 더한다.

### 12. 이미 있는 것의 제안 — 목록 응답의 `suggest`, 소유자에게만 (위임 판단)

- `GET /folders`의 지식마다 `suggest: 'kit' | 'skill' | null`을 싣는다. 판정은 결정 2의 함수에 `pro_folder_kit` 경로(키트 신호는 모두 에이전트 자산 위치다)와 `pro_folder_files`의 맨 위 `SKILL.md`를 넣어 한다. 파일은 읽지 않는다. 에이전트 자산 색인은 폴더마다 500개에서 끊기므로, 키트 신호는 `pro_folder_files`에서도 신호 경로만 따로 확인한다.
- 대상: 보는 사람이 소유자다. 관리형이다. 업무 키트 · 연결형 · 시스템이 만든 폴더가 아니다. `type_kept`가 없다. 맨 위를 사본으로 등록한 쌍이 아니다(결정 9).
- 등록할 때 고른 「지식으로 두기」도 같은 `type_kept`를 남긴다(제안 · 띠 모두 없음).
- 「유형을 스킬로 바꾸기」는 결정 4다. 바꿀 수 없으면 그 사유(`name_taken` · `no_description` 등)를 그 줄에 보인다. 「지식으로 두기」는 `settings.type_kept`(PATCH, 소유자)로 남긴다.

### 14. 공개 범위 「구성원」 — 지식에서 바꾼 스킬은 그 항목의 구성원이 실행 · fork에서 쓴다 (사용자가 고른 안)

1판 검증의 물을 것(구성원이 있는 지식이 비공개 스킬이 되면 구성원의 실행이 못 쓴다)에 사용자가 「구성원도 실행에서 씀」을 골랐다(오케스트레이터 설명, 12-10). 「같은 항목에 유형만 바뀐다」는 사용자 말과 맞는 안이다.

- **나타내는 곳(하위 호환):** `pro_skill_visibility.visibility`는 `private`로 두고, 스킬 항목 행에 `settings.skill_audience = 'members'`를 더한다. 새 값(`members`)을 공개 범위 표에 넣으면 검사 제약을 바꾸는 SQL이 필요하다. 그리고 롤링 배포 중 옛 서버가 그 행을 「비공개가 아님」으로 읽어 회사 설치본 자리로 맞출 위험이 있다(`materialize`는 `private`이 아니면 설치 폴더로 쓴다). 지금 방식이면 옛 서버는 작성자만 쓰는 비공개로 다루므로 넓어질 일이 없고, SQL도 필요 없다.
- **누가 쓰나:** 작성자 + 그 항목의 실행(runner) 이상 구성원. 매 실행마다 서버가 DB(구성원 · 역할 · `skill_audience`)로 확인한다. 보기 권한 구성원은 목록에서만 본다. `roleOf`는 지금도 구성원 역할을 돌려주므로, 실행 · fork 확인에 「공개 범위가 `members`이거나 회사 공유이거나 작성자」 조건을 더한다. 공개 범위가 「비공개」로 바뀐 항목의 구성원은 역할이 있어도 fork · 실행에서 쓰지 못한다.
- **실행이 읽는 사본(구성원별):** 작성자의 비공개 스킬과 같은 자리(`/workspace/.pro-skills/<사람>/<이름>`)를 구성원마다 쓴다. 사본은 그 사람의 실행이 이 스킬을 실행 안내 목록에 넣을 때 만들거나 맞춘다(`skills.js memberSkillsNote` → `memberCopy` — 그 사람 자리에 없거나 적어 둔 main 커밋이 지금 main과 다를 때만). main이 움직일 때 구성원 사본을 한꺼번에 다시 복사하지 않는다. 구성원에서 빠지거나 · 보기로 내려가거나 · 공개 범위가 「비공개」가 되거나 · 회사에 공유하거나 · 지식으로 되돌리면 그 사본을 지운다(구성원 변경 경로에서 곧바로, 놓친 것은 10분 정리 틀이 지운다). 실행하지 않는 구성원의 사본은 만들지 않으므로, 저장 공간은 「이 스킬이 실행 안내 목록에 들어간 구성원 수(한 사람에 최근 20개까지) × 스킬 크기」다.
- **무게 · 동시성(12-12 — 지식에서 온 스킬은 편집자도 main에 바로 쓰므로 main이 자주 움직인다):** main 이동 한 번에 곧바로 복사하는 것은 작성자 사본(비공개) 또는 회사 설치본 하나뿐이다(`materialize` — 항목마다 색인 실행은 서버에서 한 번에 하나, 도중에 온 변경은 끝난 뒤 한 번 더 — `indexer.js reindexSoon`). 구성원 사본은 쓸 때 맞추므로, main이 열 번 움직여도 그 사이 쓴 사람의 사본만 그 사람의 실행 앞에서 한 번 복사된다. 복사는 같은 자리 옆에 다 쓴 뒤 이름 바꾸기로 바꾼다(`copyTo` — 실행이 반쯤 쓴 사본을 읽지 않는다). 크기는 스킬 등록 한도(한 번 올리기 한도) 안이다. 고르지 않은 안: 항목별 임대로 구성원 사본을 한꺼번에 맞추기(쓰지 않는 사람의 사본까지 매번 복사한다).
- **스킬을 고르는 방법(검증 B3-1):** 구성원의 실행은 사람 말을 낱말로 읽어 스킬을 고르지 않는다. 실행 안내에 「이 사람이 쓸 수 있는 「구성원」 스킬」 목록(이름 · 설명 · 사본 경로, 최근에 바뀐 순 20개까지)을 넣고, 쓸지는 모델이 정한다. 설치된 회사 스킬을 모델이 고르는 것과 같은 방식이다. 사람이 `/<이름>`으로 부르면(구조로 아는 것) 그 스킬을 먼저 쓰라고 적는다. 목록은 `agent.js`의 fork 안내(`SF.noteApplies` — 그 사람의 사용 중 fork를 실행 안내에 넣는 자리) 옆에 같은 꼴로 둔다. 작성자가 자기 비공개 스킬을 부르는 지금 방법(`privateSkillFor` — 낱말 읽기)은 이 change에서 넓히지 않고 그대로 두며, 열린 PR #6(스킬 기반 라우팅)이 바꾼다. 사본은 목록에 넣을 때 그 사람 자리에 없거나, 사본에 적어 둔 main 커밋과 지금 main이 다를 때만 다시 만든다(턴마다 복사하지 않음).
- **실행 설정:** 반영 권한이 없는 구성원(지식에서 온 스킬에서는 실행 구성원)의 실행에서는 스킬의 실행 설정을 켜지 않는다. 업무 키트(템플릿) 작업 공간에서 키트를 고칠 수 없는 사람의 CLI 실행 규칙(`template-folders`)과 같은 장치를 쓴다. 작성자 · 담당자의 실행은 켠다.
- **fork:** `skill-lifecycle`의 fork 조건(「실행 이상」)을 「그 스킬을 실행에서 쓸 수 있는 사람」으로 고친다(MODIFIED 둘). 회사 공유 · 비공개에서는 지금과 같고, 「구성원」에서는 실행 이상 구성원이 더해진다.
- **바꾸기:** 작성자만 「비공개」 ↔ 「구성원」을 오간다(`PATCH /folders/:slug {skillAudience}`, 다른 사람 403). 회사에 공유한 뒤에는 돌아가지 않는다(결정 5와 같은 까닭).

고르지 않은 안:
- (가) 작성자만 쓴다(1판 기본) — 사용자가 고르지 않았다.
- 구성원 모두에게 미리 사본을 만든다 — 쓰지 않는 사람의 사본까지 「구성원 수 × 크기」만큼 쌓이고, 구성원이 바뀔 때마다 복사한다.
- 스킬마다 공용 사본 하나를 두고 구성원에게 그 경로를 알린다 — 저장은 적지만, 사람별 경로로 실행을 나누는 지금의 사본 규칙과 어긋나 구성원에서 빠진 사람의 실행을 경로로 가를 수 없다.
- 공개 범위 표에 `members` 값을 새로 둔다 — 위 하위 호환 문제.

### 13. 목록 탭과 유형 메뉴 (조사로 정함)

- 탭은 「지식(쿼리 없음) · 스킬(`skills`) · 업무 키트(`kits`) · 휴지통(`trash`)」이다. 지식과 키트는 같은 목록 응답을 나눠 보여 준다. 스킬 탭은 `GET /folders/skills`에 「내가 구성원인 스킬 항목」을 더한다(결정 4).
- 폴더 놓기는 지식 · 스킬 · 키트 탭에서 받는다.
- 항목 화면 ⋯ 메뉴의 「유형」: 지식에서는 「업무 키트로 바꾸기」 · 「유형을 스킬로 바꾸기」, 키트에서는 「지식으로 바꾸기」, 스킬에서는 「지식으로 되돌리기」. 쓸 수 없는 항목은 사유와 함께 흐리게 표시한다.

## 그림

### 구조

```mermaid
classDiagram
  class Folder {
    <<pro_folders 한 행 = 한 항목>>
    kind managed | linked | skill
    settings.template (by · at · auto)  업무 키트
    settings.skill_name · skill_audience(members) 새로 만듦  스킬
    settings.type_auto (state · want · by · at · result · error) 새로 만듦
    settings.type_kept (by · at · from) 새로 만듦
    settings.member_copies 새로 만듦  구성원 사본의 main 커밋
    index_state.head 새로 만듦  색인이 읽은 main 커밋
    settings.skill_offer (pending · registered · quiet)
    settings.origin(GitHub) · champion(내 PC)
  }
  class Visibility {
    <<pro_skill_visibility>>
    skill_name PK · visibility · author_id · folder_id
  }
  class TypeRules {
    <<knowledge-types.json 새로 만듦>>
    kit 신호 글롭(맨 위) · skill 맨 위 이름 · 순서
  }
  class KnowledgeType {
    <<folders/knowledgeType.js 새로 만듦>>
    typeOf(paths) · settingsFor(user, type)
    setType(folder, user, to) → toSkill 결정 4 · toKnowledge 결정 5 · kitOn · kitOff
    applyFirst(folder, files) type_auto 차지 → 적용
    suggestions(rows) · typeOfferFor(folder, user, role)
    sweep() 10분 정리 틀
  }
  class Skills {
    <<folders/skills.js>>
    materialize · afterMerge · canMerge · listSkills(+구성원) 고침
    assertMainWrite · runAccess · memberCopy · pruneMemberCopies · memberSkillsNote 새로 만듦
  }
  class SkillForks {
    <<folders/skillForks.js>>
    fork = 스킬 항목의 사람별 변형
    main 이동 → fork 에 합치기
  }
  class SkillOffer {
    <<folders/skillOffer.js>>
    noticeAdded 하위 폴더만 · 키트 · 스킬 건너뜀
    registerFrom(dir ≠ '') 사본
    noticeChanged → proposeFromSource 사본에만
  }
  class Templates {
    <<folders/templates.js>>
    templateSettings · setTemplate(= 업무 키트로 바꾸기)
    startProject(= 이 키트로 일 시작)
  }
  class Indexer {
    <<folders/indexer.js reindex>>
    applyFirst 고침 — 묻기 전
    스킬 main 이동 → materialize · fork 합치기 고침
    index_state.head 고침 — 읽은 main 커밋
  }
  class GitSync {
    <<folders/gitSync.js · sources.js>>
    받기 · 지금 올리기 — 스킬이면 canMerge 고침
  }
  Folder --> Visibility : 스킬이면 한 줄
  KnowledgeType --> TypeRules
  KnowledgeType --> Folder : kind · settings
  KnowledgeType --> Visibility
  KnowledgeType --> Skills : materialize
  KnowledgeType --> Templates : 지정 기록
  Indexer --> KnowledgeType
  Indexer --> SkillOffer
  Indexer --> Skills
  Indexer --> SkillForks
  GitSync --> Skills : canMerge
  class FolderDetail {
    <<src/components/folders/FolderDetail.vue>>
    유형 메뉴 · TypeChange 확인 창 고침
    indexBehind 새로 만듦 — main 이 index_state.head 보다 앞서면 2분 동안 다시 읽기
  }
  FolderDetail ..> Indexer : index_state.head
```

### 흐름 — GitHub 주소로 새 지식, 첫 내용에서 같은 항목이 스킬이 된다

```mermaid
sequenceDiagram
  actor P as 윤가람
  participant UI as 「새 지식」 창 · 항목 화면
  participant R as BFF
  participant G as gitImport 작업
  participant I as indexer.reindex
  participant K as knowledgeType
  participant DB as pro_folders · pro_skill_visibility
  P->>UI: 주소 · 「내용을 보고 정하기」 · 동기화 · 가져오기
  UI->>R: POST /folders/github {url, mode: sync, type: auto}
  R->>DB: 행 만들기(kind managed, origin, type_auto pending)
  R->>G: 작업 시작(받기 자리)
  G->>I: 받기 끝 → reindex(같은 작업 안)
  I->>K: applyFirst(folder, files)
  K->>DB: 행 잠금 — pending → running
  K->>K: typeOf(files) → skill
  K->>DB: 거래: visibility(private, 윤가람, folder_id) · kind skill · skill_name · type_auto done
  K->>K: materialize → 윤가람의 비공개 사본
  I->>I: noticeAdded — 스킬이라 묻지 않음
  G-->>G: 받기 자리 놓기
  UI->>R: GET /folders/:slug
  R-->>UI: kind skill · origin(sync)
  UI-->>P: 같은 화면이 스킬로 · 「스킬로 정했어요 — … · GitHub 와 계속 맞춰요」
```

### 흐름 — 유형 바꾸기 · 되돌리기와 거절

```mermaid
sequenceDiagram
  actor O as 소유자 · 작성자
  participant UI as 항목 화면 ⋯ 「유형」
  participant R as POST /folders/:slug/type
  participant K as knowledgeType
  participant DB as DB
  O->>UI: 유형을 스킬로 바꾸기(이름)
  UI->>R: {to: skill, name}
  R->>K: toSkill
  K->>DB: 행 잠금 · 조건 다시 보기
  alt 소유자 아님
    K-->>UI: 403
  else 키트 · 이름 겹침
    K-->>UI: 409 kit · name_taken
  else 맨 위 SKILL.md 없음 · front matter
    K-->>UI: 400 no_skill_md · no_description
  else 통과
    K->>DB: visibility 한 줄 · kind skill · 질문 닫기
    K->>K: materialize
    K-->>UI: 같은 항목이 스킬(스킬 탭으로)
  end
  O->>UI: 지식으로 되돌리기
  UI->>R: {to: knowledge}
  R->>K: toKnowledge
  alt 회사 공유 · 살아 있는 fork · 에이전트가 씀
    K-->>UI: 409 shared · live_forks · in_use
  else 통과
    K->>DB: visibility 삭제 · kind managed · type_kept
    K->>K: 비공개 사본 지우기
    K-->>UI: 같은 항목이 지식(지식 탭으로)
  end
```

### 흐름 — 스킬 항목의 main이 반영 밖에서 바뀐다

```mermaid
sequenceDiagram
  actor E as 편집자 정하윤
  actor A as 작성자 윤가람
  participant S as gitSync 받기
  participant I as indexer.reindex
  participant SK as skills · skillForks
  E->>S: 받기
  S->>S: canMerge 확인(지식에서 온 스킬 — 편집자 이상 · 처음부터 스킬 — 작성자 · 담당자만, 아니면 403)
  A->>S: 받기
  S->>S: canMerge 확인 → main 앞감기
  S->>I: reindex
  I->>SK: materialize(비공개 사본 · 회사 설치본)
  I->>SK: 열린 fork 에 main 합치기
  Note over I: 개선 후보는 만들지 않음(같은 항목)
```

### 흐름 — 폴더를 놓아 새 지식으로(미리 보기 경로)

```mermaid
sequenceDiagram
  actor P as 윤가람
  participant D as 미리 보기(FolderDropSheet)
  participant T as 화면 typeOf
  participant R as BFF
  P->>D: 폴더 놓기
  D->>T: typeOf(경로, rules.types)
  T-->>D: kit · skill · knowledge + 근거
  alt 업무 키트
    D->>R: POST /folders {type: kit} → 올리기
  else 스킬
    D->>R: POST /folders/skills/import → 스킬 항목 하나
  else 지식
    D->>R: POST /folders → 올리기(하위 SKILL.md 는 띠로)
  end
```

### 배포

배포 방식은 바뀌지 않는다. 새 서비스 · 파드 · 작업자 · SQL이 없다. 환경 설정은 기본값이 있는 `PRO_TYPE_STALE_MS`(첫 내용 판정을 이어받기까지의 시간, 기본 10분) 하나뿐이고, 운영에서 따로 정하지 않아도 된다(`server/.env.example` · `install/README.md`에 적음). 새 데이터 파일(`knowledge-types.json`)은 서버 이미지에 함께 들어간다. 데스크톱 앱과 그 `kit-places.json` 사본은 바뀌지 않는다.

```mermaid
flowchart LR
  PR[이 PR 병합] --> IMG[서버 이미지 — knowledge-types.json 포함]
  IMG --> POD[BFF 파드 그대로 · 새 서비스 없음]
  ENV["PRO_TYPE_STALE_MS(선택, 기본 10분)"] -.-> POD
  POD --> DB[(DB — 스키마 그대로 · settings JSON 안)]
  HP[홈페이지 가지 publish/knowledge-types] --> SITE[튜토리얼 · 제품 소개]
```

### API(바뀌는 것만)

| 경로 | 바뀌는 것 |
|---|---|
| `POST /api/folders` · `POST /api/folders/github` · 채팅의 폴더 만들기 · 채팅 제안 「올리기」 | `type`(`knowledge` · `kit` · `auto` · `skill`). `kit`은 만들 때 지정, `auto` · `skill`은 `type_auto` |
| `POST /api/folders/:slug/type` 새로 | `{to: 'skill', name?}` · `{to: 'knowledge'}` · `{to: 'kit'}`. 403 · 400(`not_managed` · `no_skill_md` · `no_front` · `no_description`) · 409(`kit` · `name_taken` · `shared` · `live_forks` · `in_use`) — 쓰는 곳(대화 · 프로젝트 · 참조 자리 · 레인 · 작업본)으로는 거절하지 않는다 · 413 |
| `PATCH /api/folders/:slug` | `skillAudience: 'members' | 'private'`(스킬 항목 · 작성자만, 결정 14), `template`(지금 그대로 — 키트 ↔ 지식), `typeKept: true`(소유자) |
| `GET /api/folders` | 지식마다 `suggest`(소유자에게만) |
| `GET /api/folders/:slug` | `type_auto`(상태 · 결과 · 까닭) · `type_kept` · `suggest`(소유자) · `typeOffer`(맨 위 `SKILL.md` 제안 — 소유자 · 편집자), 스킬이면 `skill`(이름 · 공개 범위 · 작성자 · `canMerge`). `index_state.head`(색인이 읽은 main 커밋) |
| `GET /api/folders/skills` | 내가 구성원인 비공개 스킬 항목을 더한다(`member: true`) |
| `POST /api/folders/:slug/github/pull` · 내 PC의 main 밀어 넣기 · `POST /api/folders/:slug/files` · 편집기 저장 · 대화에서 넣기 | 스킬 항목이면 `canMerge`가 아니면 403(main에 바로 쓰는 경로 전부). 지식에서 온 스킬은 편집자 이상도 `canMerge`(지식일 때처럼), 처음부터 스킬인 항목은 작성자 · 담당자만 |
| `GET /api/folders/upload-rules` | `types`(판정 규칙) |

### 구현 위치

(구현 전에는 「검토 대상(구현 위치 후보)」였다 — 실제로 고친 곳과 같다. 이웃 고침: `filing.js` · `merge.js` · `rooms.js` · `sending.js` · `threadFolders.js` · `trash.js` · `mailFollow.js` · `projectForks.js` · `agent.js` · `localAgents/chat.js` · `steps.js` · `ontology/simulate.js` · `routes/pcProposals.js`, 데스크톱 `runner.js` · `tools.js`(낱말만), 스킬 `chat-to-project`(낱말만), 화면 `TypeChange.vue` · `TypePick.vue` 새로.)

서버: 새 `server/lib/folders/knowledge-types.json` · 새 `knowledgeType.js` · `indexer.js` · `skillOffer.js`(`noticeAdded` 하위 폴더만 · 키트 · 스킬 건너뜀, 맨 위는 제안, `noticeChanged` 조건) · `skills.js`(`listSkills` 구성원, main 이동 후 처리) · `skillForks.js` · `service.js`(`createFolder` · `listFolders` · `suggest`) · `templates.js`(지정 기록 `auto`, 문구) · `gitImport.js` · `gitSync.js` · `sources.js`(출처 확인 — 관리형 또는 스킬) · `localAgents/devices.js`(git 토큰 확인 — 관리형 또는 스킬, 스킬 push는 `canMerge`) · `pushCheck.js` · `refs.js` · `ontology/lanes.js`(참조 확인) · `chatFolders.js` · `localAgents/pcTools.js` · `routes/folders.js` · `secrets.js pageRules`. 화면: 새 `src/knowledgeType.js` · `FolderList.vue` · `FolderDropSheet.vue` · `SourceSheet.vue` · 채팅의 폴더 제안 카드 · `FolderDetail.vue`(키트 띠 · 유형 메뉴 · 확인 창) · `SkillOfferPanel.vue` · `SkillList.vue` · `templateMark.js` · `ProjectFolderBar.vue` · `VariationView.vue` · `ProposeSheet.vue` · `FolderAttach.vue` · `ProjectOfferCard.vue` · `ConversationMoveSheet.vue` · `src/components/ontology/*` · `src/i18n/ko-en.json`.

## 여러 사용자 · 여러 서버 환경

- **상태를 두는 곳.** 유형은 행(`kind` · `settings`)과 공개 범위 표에 있다. 판정 진행은 `settings.type_auto`에 있다. 서버 메모리에 남는 상태는 없다.
- **유형 바꾸기의 동시성.** 바꾸기 · 되돌리기는 행을 잠근 거래 안에서 조건을 다시 확인하고 바꾼다. 이름은 거래 안에서 `visibility(name)`으로 확인하고, 동시에 같은 이름을 넣으면 공개 범위 표의 PK가 막는다. 그래서 두 서버에 동시에 온 요청도 하나만 바뀌고, 다른 하나는 409다. 비공개 사본(파일)은 거래 밖에서 만든다. 만드는 도중 멈추면 `settings.skill_copy = 'stale'`이 남고, 다음 반영 · main 이동의 후속 처리나 10분 정리 틀이 다시 맞춘다.
- **첫 내용 적용(한 번만).** 행 잠금 거래에서 `type_auto.state`를 `pending` → `running {server, at}`으로 바꾼 쪽만 적용한다. 다른 서버는 `running`을 보고 건너뛴다. 10분 넘게 끝나지 않으면 이어받는다. 이어받는 곳은 둘이다. 하나는 10분마다 회사별로 실행되는 정리 틀(내 PC 제안 정리 `startSweeper`와 같은 틀)이고, 다른 하나는 그 항목의 단건 읽기(`GET /folders/:slug`)다. 목록 읽기에서는 이어받지 않는다. 이어받은 쪽은 행이 이미 스킬이면 기록만 마친다.
- **무게와 상한.** 스킬로 바꾸는 과정에서 부하가 큰 부분은 비공개 사본 만들기(`git archive` → 복사)다. 크기는 스킬 등록 한도로 제한한다. 현재 동시 처리 상한은 서버별로 적용된다. GitHub 경로는 적용을 가져오기 작업의 마지막 단계로 두고, 적용이 끝난 뒤에 받기 자리(`PRO_FOLDERS_IMPORT_PARALLEL`, 기본 2)를 놓는다. 내 PC · 채팅 경로는 skill-size-no-limit의 사람별 「올리는 중」 자리(한 사람이 한 서버에서 둘)를 함께 쓰고, 자리가 없으면 미뤘다가 정리 · 열기 때 한다. 이 자리는 서버 메모리라서 한 사람의 동시 적용은 「서버 수 × 2」까지 늘 수 있다. 앱 서버를 늘릴 때 Redis 임대로 바꾼다(폴더 올리기와 같은 한계). 회사별 새 상한은 두지 않는다. 띠 등록 · 「＋ 스킬 추가」도 회사별 상한이 없고, 회사별 상한은 skill-size-no-limit의 후속 「skill-upload-company-cap」에서 함께 정한다. 가져오기 작업 자체가 앱 서버에서 돌므로(지금 구현), 작업 파드로 옮길 때 이 적용도 함께 옮긴다.
- **제안 목록.** 목록 요청마다 DB로 계산한다. 캐시가 없으므로 서버마다 답이 같다(KT-I-08). 목록 한 번에 쿼리 둘이다.
- **파드 장애.** 바꾸기 거래 안에서 멈추면 거래가 취소되어 아무것도 바뀌지 않는다. 거래 뒤 사본 만들기에서 멈추면 사본만 늦게 생긴다. 첫 내용 적용 중에 멈추면 10분 뒤 이어받는다.

## Risks / Trade-offs

- **지식에서 온 스킬과 처음부터 스킬인 항목이 다르게 동작한다.** 지식에서 온 스킬은 지식의 일을 모두 그대로 하고(붙이기 · 작업본 · 폴더째 올리기 · 참조 원본 · 편집자의 main 쓰기와 반영), 처음부터 스킬인 항목은 지금 스킬 규칙이다. 두 쪽을 가르는 것은 `settings.from_knowledge` 하나이며, 「지식으로 되돌리기」가 지운다. 항목 휴지통은 어느 쪽이든 스킬에서 하지 않는다(되돌린 뒤 지운다).
- **구성원 사본의 저장 공간.** 공개 범위 「구성원」 스킬은 그 스킬을 실행 안내 목록에 넣은 구성원(실행한 구성원, 한 사람에 최근 20개까지)마다 실행용 사본을 둔다(결정 14). 큰 스킬을 많은 구성원이 실행하면 공간이 늘어난다. 실행하지 않는 구성원에게는 만들지 않고, 빠지면 지운다. 더 줄여야 하면 공용 사본(고르지 않은 안)이나 회사별 상한을 후속으로 둔다.
- **편집자가 실행 내용을 바로 바꾼다.** 지식에서 온 스킬은 편집자 이상이 main에 바로 쓰므로(사용자 결정 12-12 (나)), 그 스킬을 쓰는 실행의 내용도 편집자의 저장으로 바로 바뀐다. 처음부터 스킬인 항목은 지금처럼 작성자 · 담당자만 바꾼다.
- **사본 쌍이 남는다.** 이 change 전에 맨 위를 사본으로 등록한 쌍은 둘로 남는다(결정 9).
- **회사에 공유한 스킬은 되돌릴 수 없다.** 회사 설치를 해제하는 경로가 생기면 그때 허용한다.
- **낱말 정리의 양.** 스펙 열한 곳과 화면 · 서버 문구가 함께 바뀐다. folders-to-knowledge도 같은 문구를 바꾸므로, 두 change가 들어간 뒤 원문을 다시 옮긴다(tasks 0).

## 확인할 것

1판에서 확인할 사항 셋은 사용자 답(12-10)으로 확정됐다 — 키트 판정 기준(결정 2), 원본 처리(결정 1 · 4 · 7 · 9), 낱말 범위(결정 10). 이 판에서 새로 정한 위임 판단 가운데 사람이 다르게 볼 수 있는 것은 다음과 같다.
- 유형 바꾸기는 소유자만 한다(편집자는 제안만 본다 — 결정 4).
- 회사에 공유한 스킬은 지식으로 되돌리지 않는다(결정 5).
- 이미 있는 「지식 + 사본 스킬」 쌍은 합치지 않는다(결정 9).
- (정해짐) 구성원이 있는 지식이 스킬이 되면 구성원의 실행 · fork에서도 쓴다 — 사용자가 고른 안(오케스트레이터 설명, 12-10) 「구성원도 실행에서 씀」. 공개 범위 「구성원」(결정 14).
- (정해짐 12-12 (나)) 지식에서 온 스킬은 편집자 이상이 지식일 때처럼 main에 쓰고 반영한다(결정 6). 처음부터 스킬인 항목은 작성자 · 담당자만.

## 결과

구현했다. 최초 구현은 커밋 f72cd688(12-10)이며, 12-12에 main을 병합한 뒤 시험을 마치면서 아래 내용을 더했다. 나머지는 결정 1~14대로다.

- **새로 올린 항목의 화면이 색인에 맞춰 다시 읽는다(시험에서 찾은 결함).** 폴더를 놓아 올리면 화면은 바로 열리지만, 색인은 업로드 후 잠시 뒤에 실행된다(`reindexSoon`). 그래서 업무 키트의 구성, 「스킬이 포함된 지식입니다」 띠, 맨 위 `SKILL.md` 제안은 새로 고침을 해야 보였다(F-KT-08이 30초 안에 띠를 찾지 못함). 이제 색인은 자신이 읽은 main 커밋을 `index_state.head`에 남긴다. 화면은 main(이력의 첫 커밋)이 이 커밋보다 앞서 있으면 4초마다 다시 읽는다. 화면을 연 뒤 2분이 지나면 멈춘다. 이 표시는 DB에 저장되므로 어느 서버가 응답해도 같다. 예전 항목처럼 `head`가 없으면 앞선 것으로 보지 않는다.
  - 선택하지 않은 안: 서버 메모리의 「색인 대기」 표시(서버가 여러 대이면 다른 서버는 알 수 없다), 화면의 파일 수와 색인한 파일 수 비교(참조 자리의 파일이 섞여 맞지 않는다), 정해 둔 횟수만 다시 읽기(느린 서버에서는 놓친다).
- **판정 사례를 데이터로 뒀다.** KT-U-01 · KT-U-02가 같은 `server/test/knowledge-types-cases.json`(15건)을 읽는다. 사례를 추가할 때는 코드를 고치지 않고 줄만 더한다.
- **관련 시험의 기대를 고쳤다.** F-SSN-01은 14 MB 스킬을 지식 맨 위에 두고 띠로 등록했다. 이제 맨 위 `SKILL.md`는 묻지 않고 유형 제안으로 이어지므로(결정 7) 하위 폴더에 두었다. F-DR-02 · F-GH-04 · F-TF-03은 folders-to-knowledge(#264) 이후 main에도 남아 있던 「폴더」 기대 문구를 고쳤다.
- **(12-12 사용자 결정) 유형은 이름표 — 쓰는 곳에 영향이 없다.** 「타입이 바뀐다고 그 본질이 바뀌는게 없어야 한다. 영향이 없어야 한다.」 2판이 막던 409 `attached` · `referenced` · `open_seats`를 없애고, 쓰던 곳이 바뀐 뒤에도 그대로 동작하게 했다(결정 4 「쓰는 곳은 그대로」). 거절 응답에서 볼 수 없는 자리를 수로만 보이던 처리(spec-check 17:57)도 쓸 곳이 없어 걷었다.
- **(12-12 사용자 결정 (나)) 지식에서 온 스킬의 편집자는 지식일 때처럼 쓴다.** `settings.from_knowledge` 표시와 `canMerge`의 편집자 이상 구성원, `writesAsKnowledge`로 넓힌 쓰기 경로(결정 6). 처음부터 스킬인 항목은 지금 규칙이다. 시험 KT-I-04 · KT-I-12 · KT-I-16 · SA-I-02 · F-KT-10(편집자의 올리기 · 대화에서 넣기).
- **DB 스키마 · 설정 · 운영 SQL은 없다.** `deploy.json`에는 홈페이지 튜토리얼 가지(`publish/knowledge-types`)만 있다.

시험 결과는 record.md 「구현」 절과 e2e/README 182절에 있다.

## 결정 기록에 옮길 문장

- D-1210-NN(사용자 결정): 지식 · 스킬 · 업무 키트는 한 항목(`pro_folders` 한 행)의 유형이다. 유형 바꾸기는 같은 행의 `kind` · `settings`와 공개 범위 한 줄을 바꾸고, 저장소 · 구성원 · 원천 · 변형은 이어진다.
- D-1210-NN(사용자 결정): 업무 키트 신호는 맨 위의 `.claude/agents` · `skills` · `commands`와 Codex 스킬 자리다. `CLAUDE.md` · `AGENTS.md`만 있으면 지식이다.
- D-1210-NN(사용자 결정): 「템플릿」 낱말은 사람에게 보이는 모든 곳에서 「업무 키트」로 바꾼다. 안쪽 이름은 그대로 둔다.
- D-1210-NN(위임 판단): 「유형을 스킬로 바꾸기」는 소유자가 하고, 조건(관리형 · 키트 아님 · 맨 위 `SKILL.md` · 이름)을 거래 안에서 확인한다. 그 항목을 쓰는 곳(대화 · 프로젝트 · 참조 자리 · 레인 · 작업본)은 조건이 아니다(사용자 결정 12-12). 되돌리기는 비공개 · fork 없음 · 에이전트가 쓰지 않음 조건을 갖춘 경우에만 작성자가 한다.
- D-1212-NN(사용자 결정 (나)): 지식에서 온 스킬(`settings.from_knowledge`)은 편집자 이상이 지식일 때처럼 main에 쓰고 반영한다(`canMerge`에 편집자 이상 구성원). 처음부터 스킬인 항목의 main은 반영 권한이 있는 사람(작성자 · 담당자)만 바로 쓴다. 어느 쪽이든 후속 처리(사본 맞추기 · fork 합치기)는 반영과 같다.
- D-1210-NN(사용자가 고른 안 — 오케스트레이터 설명): 지식에서 바꾼 스킬의 공개 범위는 「구성원」이다. 작성자와 실행 이상 구성원의 실행 · fork가 쓰고, 사본은 구성원별로 그 사람의 실행 안내 목록에 처음 넣을 때 만든다. 반영 권한이 없는 구성원의 실행에서는 실행 설정을 켜지 않는다.
- D-1210-NN(위임 판단): 이미 있는 사본 쌍은 합치지 않고, 맨 위 `SKILL.md`가 있는 지식은 소유자에게 「유형을 스킬로 바꿀까요」를 제안한다. DB 스키마는 바꾸지 않는다.
