# ADR: 스킬 다듬기는 「사람마다 스킬마다 하나인 fork(스킬 폴더의 변형)」에 쌓고, 그 사람의 턴은 서버가 fork 가지에서 읽어 주며, 메인에는 반영 요청 행을 다시 쓴 개선 후보로 모아 파일 단위로 반영한다

- 상태: 채택 · 2026-12-10 — 계획 승인(record.md 「승인」) 뒤 구현했다. 구현 전 독립 검증 5회차에 통과했고, 「물을 것」(결과물 파일의 권한 경계)은 사용자가 (b)로 답했다(12-09). 아래는 구현한 그대로다.
- 결정 기록: D-1209-NN (위임 판단 — proposal 「확인할 것 · 위임 판단」, 아래 「위임 판단」 표)
- 스펙: `openspec/specs/skill-lifecycle` (새 능력 — 이 변경의 `specs/skill-lifecycle/spec.md`)
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite (가지 `feat/skill-fork-lifecycle`, 초안 PR)
- 작업 보드: change `skill-fork-lifecycle`

## Context

2026-12-09 origin/main 에서 확인한 지금의 동작이다(proposal 「Why」 표의 근거).
- 채팅에서 「○○ 스킬 고쳐줘」라고 하면 실행마다 스킬 폴더의 새 변형이 생긴다(검토 대상: `server/lib/folders/work.js` startChatWork · finishChatWork, `server/lib/agent.js` folderTurn). 작성자가 아니면 반영 요청(`resource_pull_requests`)이 저절로 가고, 작성자 · 에이전트 담당자에게 알림이 간다(`server/lib/folders/skills.js` requestMerge).
- 그 사람의 다음 실행은 메인을 쓴다. 작성자 본인의 비공개 스킬만 `/workspace/.pro-skills/<사람>/<스킬>` 사본을 가리킨다. 이 사본은 Lite 서버의 디스크에만 있다.
- 일괄 반영(`server/lib/folders/merge.js`)은 변형을 통째로 합친다. 충돌이 나면 멈추고, 파일마다 한쪽을 고르거나 해결 에이전트에게 맡긴다. 한 변형에서 파일 일부만 고르는 길은 템플릿의 「원본에 반영 요청」(`server/lib/folders/templates.js` propose — 임시 인덱스로 고른 파일만 담은 커밋)에만 있다.
- 스킬을 고치라는 말인지는 `work.js` 의 정규식 `EDIT` · `EDIT_EN`, 「스킬|skill」 낱말, 이름 포함 비교가 먼저 거른다. 모델 판정(`threadFolders.js` readFolderEdit, 스킬 `folder-edit-request`)은 그 뒤에 「폴더를 고치는 일인가」만 다시 본다. 사람 말을 정규식으로 읽지 않는다는 원칙(memory lite-skill-routing, `openspec/config.yaml` 사용자 원칙)에 어긋나고, 작업 중에 지나가며 한 말은 놓친다.
- 반영 요청에는 바뀐 파일과 요약만 있다. 작업자가 그 판으로 만든 결과물을 볼 길은 없다.
- 운영에서는 deepagents 가 Lite 서버와 다른 파드에서 돌고 디스크를 나누지 않는다(`server/lib/roomStore.js` 머리말). 그래서 서버 디스크에 놓은 사본은 에이전트에게 보이지 않을 수 있다.

## Goals / Non-Goals

**Goals:**
- 작업 중에 다듬은 스킬은 그 작업자의 fork 하나(사람마다 스킬마다)에 쌓고, 그 사람의 턴은 반영 전까지 fork 를 따른다. 「메인으로 돌아가기」를 둔다.
- 메인이 바뀌면 fork 에 합치고, 겹치면 알린다.
- 메인 스킬에는 개선 후보를 저절로 모은다. 지금의 반영 요청 행을 다시 쓰고, 옛 변형과 내 PC 노하우도 함께 보인다.
- 스킬 주인은 후보 여럿에서 파일 단위로 골라 반영한다. 고르지 않은 것은 후보로 남고, 다 들어가면 fork 를 정리하고 작업자에게 알린다.
- fork 실행의 결과물은 작업자가 후보 단위로 허락할 때만 검토자에게 보이고, 서버가 매번 확인한다.
- 「스킬을 다듬으라는 말」은 모델이 판정한다. 스킬 쪽의 정규식 관문을 걷어 낸다.
- 서버 여러 대 · 에이전트 파드 여러 개에서 같은 결과를 낸다.

**Non-Goals:**
- 후보끼리 모델이 자동으로 합쳐 새 판을 만드는 것, 스킬 판 번호 · 릴리스 노트 · 되돌리기 화면, 다른 회사 · 마켓플레이스로 퍼뜨리기(proposal 「범위 밖」).
- 내 PC 실행(데스크톱 앱이 스킬 폴더의 main 을 받는 길 — `desktop/src/runner/skills.js`)과 프로세스 단계 실행에 fork 를 넣는 것. 데스크톱 앱을 새로 내야 하므로 후속으로 남긴다.
- 일반 공유 폴더 쪽 말 판정(`work.js` folderMatch 와 `EDIT`, `threadFolders.js` asksChange)과 작성자 비공개 스킬을 고르는 `skills.js` privateSkillFor 의 낱말 비교를 모델 판정으로 바꾸는 것. 폴더 변경안 흐름 전체(F-FO-* · threadFolders 시험)를 다시 짜야 해서 이번 범위를 넘는다. 브리프가 허락한 대로 후속 후보로 기록한다.
- 「스킬 만들어 줘」를 skill-creator 로 보내는 `agent.js` 의 정규식. 이번 기능과 다른 길이며 PR #6(skill-routing)이 다룬다. 다만 판정이 「다듬기」를 문턱 이상으로 고른 말은 그 정규식보다 먼저 fork 다듬기로 보낸다(결정 8).
- 일반 폴더의 「고치는 일인가」 판정(`threadFolders.js` readFolderEdit, 스킬 `folder-edit-request`)과 이번 판정을 하나로 합치는 것. 일반 폴더 쪽 정규식을 걷어 내는 후속 change 에서 두 판정을 한 스킬로 묶는다.

## 재사용 — 새로 만들지 않고 쓰는 것

| 필요한 것 | 다시 쓰는 기존 모듈 · 테이블 | 이번에 더하는 것 |
|---|---|---|
| fork 의 저장 · 가지 · 커밋 | 스킬 폴더의 변형(`pro_folder_variations`, `folders/service.js` createVariation · commitVariation) | 변형의 `source.skill_fork`, 사람마다 하나를 지키는 부분 유일 색인 |
| 다듬기 실행 | `folderTurn` → `startChatWork` · `finishChatWork`, 작업본 자리(`folders/seats.js` withRun · finishRun) | 새 변형 대신 그 사람의 fork 를 고르는 갈래 |
| 개선 후보 · 알림 · 기여 | 반영 요청(`resource_pull_requests`) · `skills.js` requestMerge · afterMerge · `skill_contributions` · `notifications` | fork 갱신 때 요청 제목 · 요약 고치기, 일부 반영 처리 |
| 파일 단위 반영 · 충돌 | 일괄 반영(`merge.js` start · proceed · choose · resolveWithAgent), `MergeSheet.vue` | 고른 파일만 담은 커밋을 반영 단계로 넣기 |
| 고른 파일 커밋 | 템플릿 「원본에 반영 요청」의 임시 인덱스 방식(read-tree · update-index · write-tree · commit-tree) | 그 방식을 공용 도움 함수로 빼서 템플릿과 같이 쓴다 |
| 턴이 fork 파일을 읽기 | MCP `folder_read`(`server/mcp/folders.js` — 서버가 git 에서 읽어 준다, 본문 추출 · 길이 자르기), 폴더 찾기 `S.folderBySlug` · 권한 `S.roleOf`(스킬 폴더: 공유 스킬은 회사 누구나 runner) | 인자 `line: "my-fork"` — 구성원 폴더 목록(catalog)을 거치지 않고 slug 로 스킬 폴더를 찾아 runner 이상 · 부른 사람 자신의 fork 인지 확인한 뒤 fork 가지에서 읽기 |
| 판정 | `server/lib/judge.js`(판정 서버 → LLM), 스킬 팩 `server/lib/skillPack.js`(회사가 고쳐 씀) | 스킬 팩 `skills/skill-refine-request` |
| 결과물 파일 열기 | `server/lib/fileCards.js` openFileCard(카드 주인으로 열기) | 허락 · 검토자 · 그 후보의 실행에 든 카드인지 확인 |
| 카드 · 알림 | `pro_messages` 카드 종류, `notifications` | 카드 종류 `skill_fork_ask`, fork 카드 표시 |

**선택하지 않은 재사용:** 프로젝트 방의 포크(`server/lib/projectForks.js`, `pro_project_forks`)를 그대로 쓰는 안 — 그 작업본은 프로젝트 방 · 하위 방(대화) 한 쌍에 묶여 있다. 병합 요청은 하위 방에서 주인에게 가고, 상태 기계(working → requested → merging)는 「사람이 요청해야 검토가 시작된다」는 흐름이다. 스킬 fork 는 방이 없다. 실행에 저절로 쓰이고, 바뀔 때마다 후보가 저절로 갱신된다. 공통 바탕인 변형 · 자리 · 일괄 반영 · 충돌 길은 두 기능이 같이 쓴다. 일괄 반영이 프로젝트 포크를 화면 반영에서 막는 표시(`source.fork`)와 겹치지 않도록 스킬 fork 는 다른 키(`source.skill_fork`)를 쓴다.

## Decisions

### 1. fork 는 스킬 폴더의 변형 하나다 — 사람마다 스킬마다 하나를 데이터베이스가 지킨다

fork 는 `kind 'person'` 인 변형이고, `source` 에 `{skill_fork: true, use: true|false, outputs: {...}, behind: {...}}` 를 둔다. 같은 스킬 폴더에서 같은 사람(`holder_id`)의 살아 있는 fork(상태 open · ready · conflicted)는 부분 유일 색인(SQL 080)으로 하나만 허락한다. 동시에 만들면 한쪽 insert 가 유일 위반으로 실패하고, 그쪽은 이미 있는 fork 를 다시 읽어 쓴다(만들다 남은 가지는 지운다).
- **다듬기 턴**: 지금처럼 그 실행만의 대화방에서 돈다. 작업본은 `seats.js` 의 「한 번에 한 곳」을 그대로 따른다. 다만 자리 규칙은 같은 사람의 새 서버 실행이 앞 실행의 작업본을 넘겨받게 한다(프로젝트 턴에 맞는 규칙). 그래서 fork 는 시작 전에 자리를 보고, 서버 에이전트 실행이 쥐고 있으면 409 `fork_busy` 로 거절해 채팅에 알린다. fork 를 처음 만든 실행이 자리를 얻지 못하면 그 fork 를 버린다. 다듬기 실행은 실행마다 그 대화방 id 를 `source.room_id` 에 두고, 앞선 방들은 `source.rooms`(최근 20개)에 남긴다. 그래서 「공유 폴더 실행 대화방인가」(work.js folderOfRoom)를 예전 방으로도 알아본다. 서버가 다시 시작되면 지금의 `recoverChatRuns` 가 열린 fork 실행도 마무리한다(fork 는 마지막 실행 시작 시각 `updated_at` 으로 본다).
- **바뀐 것이 없을 때 · 실패 · 멈춤**: `finishChatWork` 는 지금처럼 멈춘 실행도 작업본에 남은 것을 커밋한다(커밋하지 못하면 「따로 남긴 파일」). 실행 전후 fork 머리 커밋을 견주어, 이번에 바뀐 것이 없으면 「이번에는 바뀐 파일이 없어요」라고 알린다. 메인과 견준 차이가 하나도 없는 처음 fork 는 지금처럼 버린다(`S.discard`). 이미 있던 fork 는 버리지 않는다.
- **버리기**: fork 는 그 주인(`holder_id`)만 버린다. 버리기 경로(`POST /api/folders/:slug/variations/:vid/discard`)가 프로젝트 작업본 규칙(`S.projectVariationRule(…, 'discard')`)을 부르는 바로 그 자리에서, `source.skill_fork` 인 변형이고 부른 사람이 주인이 아니면 403 으로 막는다. 지금 그 경로는 runner 면 누구나 남의 변형을 버릴 수 있고, 회사 공유 스킬은 회사 전체가 runner 다. 그래서 막지 않으면 동료가 남의 「내 fork 사용」 · 실행 기록 · 후보를 지울 수 있다. 검토자도 버리지 못한다. 반영하지 않을 후보는 그대로 두면 된다. 주인이 버리면 반영 요청을 `CLOSED` 로 닫고 실행 기록을 지운다.
- **인계**: `folders/handover.js` 는 fork 변형을 409 로 거절한다. 프로젝트 작업본을 거절하는 것(Q14)과 같은 자리에서 한다. 받는 사람에게 이미 fork 가 있으면 유일 색인이 깨지기 때문이고, fork 는 그 사람의 실행에 붙은 것이라 넘길 뜻이 없다.
- **채팅 카드**: `folder_variation` 카드에 `fork: {use, total, created}` 를 붙인다. 화면은 이 카드를 「내 fork 에 담았어요」 카드로 그린다(이번에 바뀐 파일 · fork 전체 파일 수 · 「메인으로 돌아가기」 · 「개선 후보 보기」). 반영 요청은 그 fork 에 하나만 만들고, 다시 바뀌면 제목 · 요약만 고친다(`requestMerge(…, {refresh: true})`).
- **켜고 끄기**: fork 기능은 두 조건이 모두 맞을 때만 켠다. 하나는 SQL 080(`pro_skill_fork_runs` 테이블과 부분 유일 색인)이 있는 것이고, 다른 하나는 회사가 git 공급자 모드(`tenant_git_config`, `skills.js` providerConfigured)가 아닌 것이다. 있는지는 1분 동안 기억하고 다시 본다(`projectForks.js` 의 「테이블이 없으면 예전처럼」과 같은 꼴). 꺼져 있으면 다듬기는 지금 길(실행마다 변형 + 작성자가 아니면 반영 요청)로 가고, fork 안내 · 실행 기록 · 메인 합치기를 하지 않는다. 공급자 모드에서는 process-gpt 의 스킬 저장소와 병합 경로가 가지를 다루므로, Lite 폴더 git 에만 있는 fork 를 그쪽 화면이 통째로 병합해 「고른 파일 반영」을 건너뛰는 일이 없게 한다.

**선택하지 않은 안:** (a) 새 테이블 `pro_skill_forks` — 변형 · 가지 · 자리 · 반영과 상태를 두 곳에서 맞춰야 한다. (b) 실행마다 짧은 변형(지금) — 사람의 다음 실행이 그 변경을 쓰지 못하고, 후보가 실행 수만큼 흩어진다. (c) 프로젝트 포크 재사용 — 위 「재사용」 절. (d) SQL 이 없을 때 앱의 「먼저 찾고 없으면 만든다」만으로 fork 를 지키기 — 서버 여러 대에서 하나를 보장하지 못하고 실행 기록을 남길 곳도 없다(1차 검증 A1-1).

### 2. 그 사람의 턴은 fork 파일을 서버에서 읽는다 — 사본을 에이전트 디스크에 놓지 않는다

`delegate` 는 그 사람의 사용 중 fork 목록을 읽는다(색인이 있는 한 번의 조회). 안내를 붙이는 턴은 호출 자리로 정한다(4차 검증 B2-3). 붙이는 것은 사람의 메시지로 시작한 턴(턴 문맥에 그 사람의 메시지 id 가 있음 — 메인 채팅 · 프로젝트 방)과 프롬프트 예약 작업의 턴(`divider.scheduleId`)이다. 서버가 조용히 돌리는 실행(`silent` — 프로세스 단계의 에이전트 실행 `ontology/run.js`, 마이닝 작업자 `mining/worker.js`)과 공유 폴더 다듬기 실행 대화방(`pin.folder`)에는 붙이지 않는다. 그래서 프로세스 단계는 지금처럼 메인을 따른다. 스킬을 지정한 예약 작업은 `missions.js` 의 스킬 실행 길로 돌아 `delegate` 를 거치지 않으므로 안내가 가지 않고, 지금처럼 메인을 쓴다(위임 판단). 최근에 바뀐 것부터 `maxForksInTurn`(기본 10)개까지다. 있으면 턴 안내 끝에 fork 마다 이 한 줄을 붙인다: 「스킬 '<이름>' 을 쓸 때는 설치된 판 대신 내 fork 를 따르세요 — `folder_read` (folder `<스킬 폴더>`, line `my-fork`, path `SKILL.md`)로 읽으세요」. `folder_read` 는 `line: "my-fork"` 일 때 지금의 폴더 찾기(구성원 폴더 목록 `catalog` → `readableFolderIds`)를 거치지 않는다. 그 목록은 `pro_folder_members` 의 구성원인 폴더만 담아서, 회사 공유 스킬을 runner 로만 쓰는 작업자 · 담당자에게는 스킬 폴더가 보이지 않기 때문이다(2차 검증 B1-1). 대신 차례로 이렇게 한다.
1. `folder` 인자를 slug 로 보고 `S.folderBySlug` 로 찾는다. 회사(tenant)가 같고 `kind = 'skill'` 이 아니면 「찾지 못했어요」다.
2. `S.roleOf(폴더, 부른 사람)` 가 runner 이상인지 본다(공유 스킬은 회사 누구나 runner, 비공개 스킬은 작성자만). 아니면 「찾지 못했어요」다.
3. 그 폴더에서 `holder_id` 가 부른 사람이고 `source.skill_fork` 가 참인 살아 있는 변형을 찾는다. 없으면 「내 fork 가 없어요 — 메인을 쓰세요」다.
4. 그 변형의 가지에서 `path` 를 읽는다(`S.readBlob`, 경로는 `S.safeRel`). 본문 추출 · 30,000자 자르기는 지금 `folder_read` 와 같은 길을 쓴다.

남의 fork 는 3번에서 걸러지므로 이 길로 닿지 않는다. `line` 이 없으면 지금의 `folder_read`(구성원 폴더의 main)와 똑같다. 에이전트가 어느 파드에서 돌든 Lite 서버의 MCP 로 읽으므로 같은 내용을 받는다. 작성자 비공개 스킬의 안내(privateSkillFor)가 메인 사본을 가리키는 턴에서 그 스킬의 fork 가 사용 중이면, 안내의 경로를 fork 읽기로 바꾼다.

**선택하지 않은 안:** (a) `/workspace/.pro-skills/<사람>/…` 에 fork 사본 놓기(비공개 스킬 방식) — 운영에서는 에이전트 파드가 그 디스크를 보지 못한다. 동시 턴의 덮어쓰기 · 정리도 따로 다뤄야 한다. (b) 그 턴 대화방 폴더에 사본을 씨앗으로 넣기(`roomStore.js` pushRoomDir) — 새 대화는 대화 id 가 라우팅 뒤에 정해진다. 그러면 턴마다 저장소 업로드가 생긴다. (c) deepagents 에 사람별 스킬 설치 — 다른 저장소의 큰 변경이다. (d) 턴 안내에 `SKILL.md` 본문 통째 넣기 — 딸린 파일을 줄 수 없고, 스킬을 쓰지 않는 턴에도 글이 길어진다(프로그레시브 디스클로저와 어긋남).

### 3. fork 실행 기록은 「그 턴이 fork 파일을 읽었다」는 구조 신호로 남긴다

턴 스트림의 `tool_start` 가운데 `folder_read` 이고 `line` 이 `my-fork` 인 호출을 보면, 그 턴을 그 fork 의 실행으로 센다. 도구 이름과 인자로 보는 구조 신호이며, 말의 뜻을 읽지 않는다. 턴이 끝나면 `pro_skill_fork_runs` 에 한 줄을 넣는다(회사 · 변형 · 사람 · 대화 · 답 메시지 id · 파일 카드 id 목록 · 결과 done | failed | stopped). 행은 fork 가 닫힐 때(모두 반영됨 · 버림) 지운다. 열린 fork 의 실행만 남으므로 크기는 열린 fork 수 × 그 fork 를 쓴 턴 수를 넘지 않는다. 행에는 답이나 파일 내용이 없다. 결과 판정은 그 턴의 끝 상태(오류 · 멈춤)를 그대로 쓴다. 답 본문과 파일은 복사하지 않고, 볼 때 메시지에서 읽는다. 그래서 작업자가 지우면 결과물에서도 빠진다.

**선택하지 않은 안:** fork 안내가 간 턴을 모두 세기 — 그 스킬을 쓰지 않은 턴까지 실행 수에 들어간다.

### 4. 메인이 바뀌면 작업본 없이 git 에서 fork 에 메인을 합친다

`skills.js` afterMerge(반영 뒤 한 번)와 fork 다듬기 시작 전에 `git merge-tree --write-tree <fork> <main>` 으로 합친 트리를 만든다. 겹침이 없으면 `commit-tree`(부모: fork 머리 · 메인 머리)와 조건부 `update-ref`(그사이 fork 가 움직였으면 이번 합치기를 그만둔다) 로 fork 가지를 옮긴다. 합치기는 그 변형의 디스크 임대(`seats.js` onDisk — 다듬기 실행이 작업본을 꺼낼 때 잡는 것과 같은, 데이터베이스에 둔 임대) 안에서, 임대를 쥔 채로 자리(`pro_variation_seats`)가 비어 있고 작업본이 없을 때만 한다. 작업본이 펼쳐져 있으면 합치지 않고 그 실행의 끝에서 다시 시도한다(시험 SFL-U-05b). 임대를 잠깐(5초) 기다려도 얻지 못하면 다음 기회로 미룬다. 한 서버 안의 같은 폴더 git 쓰기는 폴더의 직렬 잠금(`S.serial`) 안에서 한다. 여러 서버 사이에서는 임대와 함께 두 가지가 더 지킨다. 하나는 조건부 `update-ref`(옛 fork 머리가 그대로일 때만 옮김)이고, 다른 하나는 조건부 DB 갱신이다(구현 뒤 검증 B2-1). 겹치면 fork 는 그대로 두고, `source.behind.main` 이 이번 메인 머리와 다를 때만 `source.behind = {main, files, at}` 를 적는다. 그 갱신이 한 줄을 바꾼 서버만 작업자에게 알린다. 그래서 같은 메인 머리에 대한 알림은 여러 대에서도 한 번이다. fork 가 다듬기 실행에 자리를 내준 동안에는 합치지 않고, 그 실행의 끝(finishChatWork)에서 다시 시도한다.

**선택하지 않은 안:** 통합용 작업 폴더(`merge.js` 의 `.integrate`)를 fork 마다 꺼내 합치기 — 사람 수만큼 디스크와 시간이 들고 작업본 자리와 엇갈린다.

### 5. 개선 후보는 스킬 폴더의 살아 있는 변형을 반영 요청 행과 함께 보여 준다

후보는 스킬 폴더의 변형 가운데 상태가 open · ready · conflicted 이고, fork 이거나 반영 요청(`source.pr_id`)이 있는 것이다. 종류는 fork · 옛 후보 · 내 PC 노하우(`source.local_job`)다. fork 가 처음 바뀌면 `requestMerge` 가 반영 요청 행을 만들고 한 번 알린다. 받는 사람은 작성자 · 담당자이고 본인은 빠진다. 이미 열린 요청이 있으면 그 행의 제목 · 요약만 고치고 알리지 않는다. 작성자 본인의 fork 도 같은 길이다. 목록의 실행 수는 `pro_skill_fork_runs` 를 변형별로 센다. 바뀐 파일은 「후보가 갈라진 뒤 바꾼 파일(세 점 차이) 가운데 지금 메인의 내용과 다른 것」이다. 일부 반영 뒤 메인 합치기가 그 fork 의 다듬기 실행이 끝나기를 기다리는 동안에도, 이미 메인에 들어간 파일은 목록에서 바로 빠진다(1차 검증 B2-4).
- **작성자 본인 fork 의 반영 요청**은 `reviewer_id` 를 비운다. process-gpt 의 알림 트리거(`feedback_merge_request_notification_trigger`)가 검토자에게 알리므로, 비워 두면 작성자가 자기 요청 알림을 받지 않는다. 담당자에게는 지금처럼 Lite 가 알린다.
- **다른 기능이 만든 반영 요청**: 후보 목록은 스킬 폴더의 살아 있는 변형 가운데 `source.pr_id` 가 있는 것을 만든 길과 상관없이 받는다. 「옛 후보」(실행마다 변형), 「내 PC 노하우」(`source.local_job`), 「원래 폴더에서」(folder-as-skill #256 이 원래 폴더의 `SKILL.md` 변화로 만드는 변형 + 반영 요청 — 그 변경이 정하는 출처 표시)가 여기에 든다.
- **사용 표시 API**: `POST /api/folders/:slug/skill/fork/use {use: bool, variation?}` 다. `variation` 이 없으면 부른 사람 자신의 fork 를 바꾼다. 있으면 그 변형이 fork 이고 `holder_id` 가 부른 사람일 때만 받는다(아니면 403 `fork_not_yours`, fork 가 없으면 404). 한 문장 갱신이다.
- **목록에서 빠지는 것**: 바뀐 파일이 하나도 남지 않은 fork 는 후보로 보이지 않는다. 반영으로 비면 그 자리에서 「반영됨」으로 닫힌다(결정 6). 경로 `GET /api/folders/:slug/skill/candidates`(지금의 `/candidates` 는 연결형 폴더의 가지 후보라 겹치지 않게 다른 경로를 쓴다). fork 를 「버리기」하면 그 반영 요청을 `CLOSED` 로 닫는다.

**선택하지 않은 안:** 후보만의 새 테이블 — 반영 요청 · 알림 · 기여 · process-gpt 쪽 화면이 이미 이 행을 읽는다.

### 6. 파일 단위 반영은 「고른 파일만 담은 커밋」을 일괄 반영 단계로 넣는다

`POST /api/folders/:slug/merge` 에 `picks: {<변형 id>: [경로…]}` 를 더한다. 고른 경로가 그 후보의 바뀐 파일 전부가 아니면, 서버가 갈라진 지점(merge-base(메인, 후보))의 트리에 후보 머리의 그 파일들(지운 파일은 지움)만 얹은 커밋 P 를 만든다. 임시 인덱스 방식은 템플릿 「원본에 반영 요청」과 같은 공용 도움 함수를 쓴다. 통합 단계는 그 변형의 가지 대신 P 를 합친다. git 의 세 갈래 합치기가 메인의 다른 변경을 살리고, 겹치면 지금의 충돌 길(파일마다 한쪽 · 해결 에이전트)로 간다. 반영이 끝난 뒤의 처리는 이렇다.
- 일괄 반영은 지금처럼 「합친 커밋이 그 가지의 머리가 아니면 통째 반영이 아니다」로 본다. 그래서 일부만 고른 후보는 ready 로 남는다. 그 뒤 4번의 메인 합치기로 반영된 파일이 fork 와 같아져 바뀐 파일 목록에서 빠진다.
- 남은 차이가 없으면(모든 파일이 들어감) 그 fork 를 merged 로 닫고 반영 요청도 `MERGED` 로 닫는다. 작업자에게 「반영됐어요」를, 일부면 「… 나머지 M개는 후보로 남아요」를 알린다. 기여 기록은 반영된 후보마다 남긴다.
- 반영 권한(`canMerge`)과 「고른 경로가 그 후보의 바뀐 파일인가」는 서버가 확인한다(403 · 400).

**선택하지 않은 안:** (a) 통합 작업 폴더에서 `git checkout <후보> -- <파일>` 로 덮어쓰기 — 그사이 메인에 들어간 같은 파일의 다른 변경을 지운다. (b) 템플릿 propose 처럼 메인 위에 바로 세 갈래 합치기를 해 놓고 겹치면 거절하기 — 스킬은 지금의 충돌 해결 화면을 써야 한다(브리프).

### 7. 결과물 허락은 후보(변형) 하나의 표시이고, 서버가 읽을 때마다 확인한다 — 폴더에 든 파일은 검토자 자신의 폴더 권한으로만

허락은 변형의 `source.outputs = {shared: bool, at, by, asks: [{by, name, at, state: open|declined, notified_at}]}` 에 둔다. 한 문장의 `source || …` 갱신이라 서버 여러 대에서도 마지막 결정이 남는다.
- **결과물 목록** `GET /api/folders/:slug/skill/candidates/:vid/outputs`: 부를 때마다 부른 사람이 작업자인지, 아니면 검토자(`canMerge`)이면서 `shared` 가 참인지 본다. 아니면 403 이다. 목록은 그 후보의 `pro_skill_fork_runs` 최근 `maxRuns`(20)건이다. 건마다 언제 · 결과 · 답 앞 1500자 · 파일 카드(이름 · 열 수 있는지)를 담는다. 비공개 카드(`content.private`)는 빼고, 지워진 메시지는 건너뛴다.
- **파일 열기** `GET …/outputs/files/:msgId`: 위의 확인에 더해 그 카드가 그 후보의 실행 기록에 있는지 본다(아니면 403). 그다음은 카드가 어디 있느냐로 갈린다(사용자 결정 12-09, 「물을 것」 답 (b)). 허락은 폴더 권한을 넓히지 않는다.
  - 폴더에 들지 않은 대화방 카드는 작업자를 카드 주인으로 하여 `openFileCard` 로 연다. 허락이 곧 그 카드의 공유다.
  - 폴더에 든 카드는 검토자 자신의 권한으로 연다. 프로젝트 폴더의 파일(`content.projectFile`)과 공유 폴더로 정리된 카드(`content.copyGone.why = 'filed'`)가 여기에 든다. `S.access(<그 폴더>, 검토자, 'viewer')` 가 통과할 때만, 그 폴더의 지금 파일을 `fileCards.js` 의 폴더 읽기 길로 연다. 통과하지 못하면 403 이다. 목록에는 그 카드를 `{name, locked: true}` 로 내려 「폴더 권한이 없어 열 수 없어요」로 보인다.
- **요청** `POST …/outputs/ask` 은 검토자만 부른다. 같은 검토자의 열린 요청이 있으면 그대로 두고 알리지 않는다. 「지금은 안 함」(`POST …/outputs/decline`, 작업자만) 뒤에는 새 요청을 받는다. 알림은 같은 검토자에게 하루 한 번(`notified_at`)까지 보낸다.
- **켜기 · 끄기** `POST …/outputs/share {shared}` 는 작업자만 부른다(아니면 403). 켜는 화면에는 「검토자에게 이 후보로 돈 실행의 답 앞부분과 파일 이름이 보여요」를 먼저 보인다. 켜면 열린 요청은 닫힌다.

**선택하지 않은 안:** (a) 팀 맥락 공유의 「참고 요청 · 허락」(`lib/context/refer.js`)을 쓰는 안 — 그 허락은 대화 단위이고 단위가 다르다. 후보 하나에 붙은 실행만 보여야 한다(proposal 위임 판단). (b) 폴더에 든 파일도 작업자 이름으로 열기 — 허락이 폴더 권한을 넓힌다(사용자가 고르지 않음). (c) 폴더에 든 카드는 결과물에서 빼기 — 무엇을 만들었는지도 보이지 않는다(사용자가 고르지 않음).

### 8. 판정은 스킬 팩 `skill-refine-request` 와 `judge.js` 로 두 단계, 턴의 다른 읽기와 나란히

`handleTurn` 이 시작될 때 판정을 띄우고, 지금 「스킬 만들기」 정규식과 folderFor 를 부르는 자리 바로 앞에서 결과를 기다린다(최대 `waitMs`). 그래서 「스킬 … 작성」처럼 만들기와 닮은 다듬기 말도, 판정이 다듬기를 문턱 이상으로 고르면 skill-creator 로 가지 않는다.
- 1단계는 「이 말이 아래 스킬 가운데 하나를 고치거나 다듬는 것에 대한 말인가 — 그렇다면 어느 스킬, 아니면 none」이다. 보기는 none 과 스킬마다 하나씩이다. 스킬은 최대 `maxSkills` 개이고, 내 fork 가 있는 것 · 내 것 · 최근에 바뀐 것을 먼저 넣는다.
- 2단계는 1단계가 문턱 이상으로 스킬을 골랐을 때만 묻는다. 「지금 다듬으라고 시키는가(refine) · 작업 중에 지나가며 그렇게 바뀌어야겠다고 말했는가(mention) · 스킬을 고치는 말이 아닌가(other)」다.
- 대부분의 말은 1단계 한 번이다.
- 판정 실패 · 시간 초과 · 문턱 미달 · 목록 밖 스킬이면 판정이 없는 것으로 보고 일반 대화로 간다.
- 다듬기면 fork 다듬기(folderTurn)로 간다.
- 언급이면 평소 처리를 그대로 하고, 그 턴의 맨 앞에 `skill_fork_ask` 카드를 남긴다. 「담기」는 `POST /api/skills/fork-ask/:messageId` 로 같은 말을 그 스킬의 fork 다듬기 턴으로 다시 돌린다. `handleTurn` 의 `skillFork` 인자는 판정 없이 그 스킬로 간다.
- 일반 폴더 쪽(folderMatch → readFolderEdit)은 판정이 스킬을 고르지 않았을 때 지금 그대로 돈다.
- 묻는 카드(`skill_fork_ask` — `{skill, folder, said: 사람 메시지 id, by, forkAsk: {state}}`)의 답은 `POST /api/folders/skills/fork-ask/:messageId {answer: 'yes'|'no'}` 로 받는다. 카드 메시지의 `content.forkAsk.state` 를 `pending` 에서 바꾸는 조건부 갱신 한 문장이다. 「담기」는 그 사람의 메시지 그대로 `runTurn({again: true, skillFork: {skill}})` 을 다시 돌린다. 바꾼 줄이 없으면 409 「이미 답한 카드예요」(`answered`)다. 카드의 `by` 가 부른 사람이 아니면 404 다. 「담기」 때 그 스킬을 다시 찾아 그 사람의 역할(`S.roleOf` 실행 이상)을 확인한다. 없으면(또는 fork 기능이 꺼졌으면) 409 「이 스킬은 지금 쓸 수 없어요」(`skill_gone`)이고 카드는 그대로 둔다.
- 서버의 오류 응답은 이 기능의 코드(`fork_*` · `skill_*` · `pick_*` · `outputs_*` · `answered` · `folder_locked`)를 `code` 로 함께 돌려준다. 화면은 이 코드로 답을 고른다.
- 스킬 팩 `enabled: false` 면 판정을 띄우지 않는다. 채팅의 말로는 다듬기가 시작되지 않고, 묻는 카드도 없다. 이미 있는 fork 는 그대로 쓴다(스펙에 적음). 지금 스킬 폴더의 변형은 작업실 · PC 에서 열리지 않으므로(`routes/folders.js` 작업실 열기는 `managed` 폴더만), 판정을 끈 회사에서 fork 를 더 다듬는 길은 없다. 이것은 회사가 고른 동작이다. fork 기능이 꺼진 서버(결정 1)에서는 판정 대신 지금 길(folderFor)을 그대로 탄다.

**선택하지 않은 안:** (a) 보기를 「스킬마다 다듬기 · 언급」으로 한 번에 묻기(2N+1 보기) — 판정 서버의 글자 보기 수(26)를 넘기 쉽다. (b) 지금 정규식 뒤에 판정을 붙이기 — 원칙 위반이고, 지나가며 한 말을 놓친다. (c) 결정 엔진 `decide.js` choose(첫 글자 확률) — 이웃 판정 `craftIntent`(#248)와 같은 `judge.js` 를 써서 판정 서버 · LLM 대체 · 실행 기록 꼴을 맞춘다.

## 위임 판단(proposal 이후 이 설계에서 정한 것)

| 항목 | 정한 것 | 까닭 |
|---|---|---|
| 「그 사람의 실행」의 범위 | 그 사람이 서버 에이전트에게 맡긴 턴(채팅 · 프로젝트 방 · 그 사람이 프롬프트로 만든 예약 작업). 내 PC · 프로세스 단계 · 마이닝은 메인 | 내 PC 는 데스크톱 앱이 main 만 받는다. 앱을 새로 내야 하므로 후속 |
| 스킬을 지정한 예약 작업 | 메인(오케스트레이터 위임 판단 12-09, 4차 검증 B4-1 (가)) | `missions.js` 의 스킬 실행 길은 `delegate` 를 거치지 않는다(`/스킬이름` 고정 · 비공개 사본 · cli-agent `gitSkills`). 무인 실행이라 메인이 예측하기 쉽다. 그 길에 fork 를 넣는 일은 후속 |
| 메인으로 돌아간 뒤 다시 다듬기 | fork 를 다시 쓴다 | 다듬는 것은 쓰려고 하는 일이다 |
| 언급 카드와 그 말의 처리 | 말은 평소처럼 처리하고 카드만 더한다 | 「이번 견적서 마무리해 줘」 같은 일이 함께 든 말을 잃지 않는다 |
| 옛 후보도 파일 단위로 | 고를 수 있다 | 같은 반영 길이라 따로 막을 까닭이 없다 |
| 일반 폴더 · 비공개 스킬 고르기 정규식 | 이번에 두고 후속 | 폴더 변경안 흐름 전체의 회귀 위험(Non-Goals) |
| 화면 낱말 | 「내 fork」(사용자 원문 「Fork」, 브리프) | 프로젝트 방의 「포크하기 · 작업본」과 다르다는 것을 띠의 설명 문구로 구분한다 |
| 결과물 파일의 권한 경계 | **사용자 결정(12-09) (b)**: 폴더에 든 파일은 검토자 자신의 폴더 보기 권한으로만 열고, 없으면 이름만 | 허락이 폴더 권한을 넓히지 않는다 |
| SQL 080 이 없는 서버 · git 공급자 모드 | fork 기능을 끄고 지금 길 | 유일성 · 실행 기록을 데이터베이스가 지킬 수 없고, 공급자 쪽 병합이 고른 파일 반영을 건너뛸 수 있다 |
| fork 인계 | 409 로 거절 | 받는 사람의 fork 와 겹치고, fork 는 그 사람의 실행에 붙은 것이다 |
| fork 버리기 | 주인만, 그 밖은 403(오케스트레이터 지시 12-09, 3차 검증 추천안) | 버리면 그 사람의 사용 · 실행 기록 · 후보가 사라지므로 인계 · 사용 표시와 같은 수준으로 막는다 |
| 판정을 끈 회사(`enabled:false`) | 채팅에서 다듬기가 시작되지 않고, 이미 있는 fork 는 계속 쓴다(오케스트레이터 지시 12-09, 3차 검증 (가)) | 스킬 폴더 작업실을 새로 여는 것은 범위를 늘린다 |
| fork 실행 기록 보관 | fork 가 닫힐 때 지움 | 열린 후보의 결과물만 볼 수 있으므로 닫힌 뒤에는 쓸 곳이 없다 |
| 「지금은 안 함」 뒤 | 요청을 닫고 다시 요청할 수 있게, 알림은 검토자마다 하루 한 번 | 작업자의 거절을 존중하면서 나중에 다시 물을 길을 둔다 |

## 그림

이번 변경에서 만드는 모듈 · 테이블에는 (새)를 붙인다. 나머지는 지금 코드에 있는 것이다.

### 구조

```mermaid
classDiagram
  class Agent["lib/agent.js"] {
    <<module>>
    handleTurn(skillFork)
    folderTurn()
    delegate()
  }
  class Mention["lib/skillMention.js (새)"] {
    <<module>>
    begin(store, user, text)
    settle(started, waitMs)
    readSkillMention(text, skills) kind·skill·p
  }
  class Judge["lib/judge.js"] {
    <<module>>
    judge(state, question, options)
  }
  class Pack["skills/skill-refine-request (새)"] {
    <<skill>>
    rules.json
    prompts/*.md
  }
  class Forks["lib/folders/skillForks.js (새)"] {
    <<module>>
    ready()
    forkFor(folder, user) · forkOf()
    setUse() · discardRule() · handoverRule() · closed()
    noteApplies() · turnNote(user) · readForkFile()
    recordRun(forkIds, turn)
    syncMain(folder, v) · syncAll(folder)
    candidateFiles() · candidates(folder, viewer)
    shareOutputs() · askOutputs() · declineOutputs()
    outputs() · openOutput()
    checkPicks() · pickCommit() · afterMerge()
  }
  class Work["lib/folders/work.js"] {
    <<module>>
    startChatWork() · finishChatWork()
  }
  class Skills["lib/folders/skills.js"] {
    <<module>>
    canMerge() · requestMerge() · afterMerge()
  }
  class Merge["lib/folders/merge.js"] {
    <<module>>
    start(ids, policy, picks)
    proceed() · choose() · resolveWithAgent()
  }
  class Pick["lib/folders/pickCommit.js (새, templates.js 에서 뺌)"] {
    <<module>>
    commitEntries(repo, parent, entries)
    commitWithFiles(repo, parent, from, paths)
    entryOf() · PLAIN
  }
  class Tpl["lib/folders/templates.js"] {
    <<module>>
    propose()
  }
  class McpFolders["mcp/folders.js"] {
    <<module>>
    folder_read(folder, path, line)
  }
  class Service["lib/folders/service.js"] {
    <<module>>
    folderBySlug(slug)
    roleOf(folder, user)
    readBlob(folder, ref, path)
  }
  class Variation["pro_folder_variations"] {
    <<table>>
    source.skill_fork
    source.use
    source.outputs
    source.behind
    source.pr_id
  }
  class Runs["pro_skill_fork_runs (새)"] {
    <<table>>
    tenant_id
    variation_id
    user_id
    thread_id
    message_id
    file_ids
    status
  }
  class PR["resource_pull_requests"] {
    <<table>>
    status OPEN·MERGED·CLOSED
  }
  Agent --> Mention : 턴 시작에 띄움
  Mention --> Judge
  Mention --> Pack : 기준
  Agent --> Work : 다듬기 턴
  Work --> Forks : fork 고르기 · 실행 뒤 합치기
  Agent --> Forks : 턴 안내 · 실행 기록
  McpFolders --> Forks : line my-fork 읽기(slug → roleOf runner → 내 fork 가지)
  McpFolders --> Service : folderBySlug · roleOf · readBlob
  Forks --> Variation
  Forks --> Runs
  Forks --> Skills : 후보 = 반영 요청
  Skills --> PR
  Merge --> Pick : 고른 파일 커밋(refs/picks)
  Tpl --> Pick : 원본에 반영 요청
  Merge --> Skills : afterMerge
  Skills --> Forks : syncMain · 정리 · 알림
```

### 흐름 — 다듬기 · 실행 · 반영 · 결과물

```mermaid
sequenceDiagram
  participant W as 윤가람(작업자)
  participant L as Lite 서버
  participant J as 판정(judge.js)
  participant D as deepagents
  participant G as 스킬 폴더 git
  participant O as 한도윤(주인)
  W->>L: 「견적서 쓰기 스킬 단가 반올림을 이렇게 다듬어」
  L->>J: 1단계 어느 스킬 · 2단계 refine/mention/other
  alt refine (문턱 이상)
    L->>G: 내 fork 찾기 또는 만들기(부분 유일 색인) · 메인 합치기
    L->>D: 다듬기 턴(그 실행만의 대화방, fork 작업본)
    D-->>L: 끝
    L->>G: fork 가지에 커밋
    L->>L: 반영 요청 없으면 만들고 주인 · 담당자에게 한 번 알림
    L-->>W: 「내 fork 에 담았어요 · 메인으로 돌아가기」
  else mention
    L-->>W: 평소 답 + 「내 fork 에 담을까요?」 카드
  else other · 문턱 미달 · 판정 실패
    L-->>W: 평소 답(묻지 않음)
  end
  W->>L: 다음 견적 요청
  L->>D: 턴 + 「'견적서 쓰기' 는 내 fork 를 따르세요(folder_read line my-fork)」
  D->>L: folder_read(folder 스킬 slug, line my-fork, SKILL.md)
  L->>L: slug 로 스킬 폴더 · roleOf runner 이상 · 부른 사람 자신의 fork 인지
  alt 모두 맞음(작성자가 아닌 runner 도)
    L->>G: fork 가지에서 읽기
  else 권한 없음 · 내 fork 없음
    L-->>D: 찾지 못했어요 · 내 fork 가 없어요 — 메인을 쓰세요
  end
  D-->>L: 답 · 파일
  L->>L: fork 실행 기록(끝남/실패/멈춤)
  O->>L: 개선 후보 열기 · 결과물 보기 요청
  L-->>W: 「한도윤 님이 결과물을 보고 싶어 해요」
  W->>L: 함께 보이기
  O->>L: 결과물 목록
  L->>L: 검토자 · 허락 확인
  alt 허락 있음
    L-->>O: 답 앞부분 · 파일 카드(폴더에 든 것은 O 의 폴더 권한이 없으면 이름만)
    O->>L: 파일 열기
    L->>L: 그 후보의 실행 기록에 있는 카드인가 · 폴더에 들었으면 O 의 보기 권한
    alt 대화방 카드 · 폴더 권한 있음
      L-->>O: 파일
    else 폴더 권한 없음
      L-->>O: 403
    end
  else 허락 없음 · 거둠 · 검토자 아님
    L-->>O: 403
  end
  O->>L: SKILL.md 만 골라 반영(picks)
  L->>L: canMerge 확인(아니면 403) · 경로 확인(아니면 400)
  L->>G: 갈라진 지점 + 고른 파일 = 커밋 P → 통합에서 P 합치기
  alt 겹침
    L-->>O: 멈춤 — 파일마다 한쪽 · 해결 에이전트(지금 화면)
  else 깨끗함
    L->>G: 메인 앞으로 · 열린 fork 마다 메인 합치기
    L-->>W: 「반영됐어요(파일 1개) · 나머지 1개는 후보로 남아요」
  end
```

### 배포

배포 변화 없음. 새 서비스 · 파드 · 외부 의존 · 환경 변수는 없다. 데이터베이스에는 SQL `080_skill_forks.sql` 이 더해진다(운영 반영은 `deploy.json`, 운영 SQL 은 이 PR 에서 돌리지 않는다).

## 여러 사용자 · 여러 대일 때

- **상태를 두는 곳**: 상태는 모두 데이터베이스와 스킬 폴더의 git 에 있다. fork 는 변형 행과 가지에, 사용 여부 · 허락 · 겹침은 변형의 `source` 에, 실행은 `pro_skill_fork_runs` 에, 후보는 반영 요청 행에 있다. 서버 메모리에는 판정 결과(그 턴 동안만)와 스킬 팩 캐시(30초)만 둔다.
- **소유와 동시성**:
  - 사람마다 스킬마다 fork 하나는 부분 유일 색인이 지킨다.
  - fork 작업본은 지금의 자리(`seats.js`, 회차 · 임대)가 한 곳만 허락한다.
  - 메인 합치기는 변형의 디스크 임대(데이터베이스) 안에서, 작업본이 없을 때만 한다. 그래서 다른 서버가 작업본을 펼친 동안에는 가지를 옮기지 않는다. 조건부 `update-ref` 가 그사이 움직인 fork 를 덮지 않고, 겹침 알림은 조건부 DB 갱신으로 한 번만 보낸다. 폴더의 직렬 잠금(`S.serial`)은 한 서버 안의 git 쓰기 순서만 맞춘다.
  - 묻는 카드의 답 · 사용 표시 · 허락 · 요청은 각각 조건부 한 문장 갱신이다.
  - 일괄 반영은 지금처럼 폴더마다 하나다(진행 중이면 409).
  - 허락 · 사용 표시는 한 문장 갱신이다.
- **에이전트 파드**: fork 파일은 Lite 서버의 MCP(`folder_read`)로 읽으므로, 에이전트가 어느 파드에서 돌아도 같다. 다듬기 실행은 지금처럼 저장소(roomStore)를 거쳐 작업본을 주고받는다.
- **상한**:
  - fork 는 사람마다 스킬마다 하나다.
  - 판정의 스킬 목록은 `maxSkills`(기본 24), 말은 `textChars`(1500), 단계마다 `timeoutMs`, 턴이 기다리는 시간은 `waitMs` 까지다.
  - 한 턴의 fork 안내는 `maxForksInTurn`(기본 10)개까지다.
  - fork 실행 기록은 열린 fork 의 것만 남는다(닫히면 지움).
  - 다듬기 실행은 지금의 채팅 스킬 고치기 실행과 같은 길이다(deepagents 턴 하나). 새 작업 파드나 새 줄은 없고, 지금의 턴 상한을 따른다.
  - 결과물 목록은 후보마다 최근 실행 `maxRuns`(20)개, 답은 앞 1500자까지다.
  - 고르는 경로는 한 번에 200개까지다.
  - 결과물 요청은 같은 검토자의 열린 요청이 있으면 다시 알리지 않는다.
- **비용**: 판정은 채팅의 말마다(조건에 맞을 때) 빠른 모델을 한 번 부른다. 스킬을 고른 말만 한 번 더 부른다. 회사는 스킬 팩 `enabled: false` 로 끌 수 있다. 끄면 스킬 다듬기도 채팅에서 시작하지 않는다.
- **장애**:
  - 판정이 없으면 일반 대화로 간다.
  - SQL 080 이 아직 없으면 fork 기능 전체가 꺼지고 지금 길(실행마다 변형 + 반영 요청)로 간다. 1분마다 다시 보고, SQL 을 적용하면 다시 켜지 않아도 켜진다.
  - 다듬기 실행 중에 서버가 다시 시작되면 지금의 `recoverChatRuns` 가 fork 에 담는다.
- **늘고 줄 때**: 앱 서버를 늘려도 위 상태가 모두 공유 저장소에 있으므로 같은 결과를 낸다. 스킬 폴더 git 이 놓인 디스크는 지금의 공유 폴더와 같다(이 변경이 바꾸지 않는다).

## Risks / Trade-offs

- [판정이 말마다 모델을 부른다] → 턴의 다른 읽기와 나란히 띄운다. 기다림 상한을 두고, 스킬이 없거나 첨부가 있는 말은 부르지 않는다. 평가 세트로 지연을 재서 record.md 에 남긴다.
- [에이전트가 안내를 따르지 않고 설치된 판을 쓸 수 있다] → 안내는 그 스킬을 쓸 때마다 fork 를 먼저 읽으라고 말한다. 실제로 읽었는지는 실행 기록이 보여 준다(읽지 않은 턴은 세지 않는다).
- [고른 파일 커밋은 갈라진 지점 기준이다] → 메인이 그 파일을 바꿨으면 세 갈래 합치기에서 겹침으로 멈춘다. 그때는 사람이 고른다. 메인의 변경을 말없이 지우지 않는다.
- [결과물 파일을 작업자 이름으로 연다] → 폴더에 들지 않은 대화방 카드만 작업자 이름으로 연다. 폴더에 든 파일은 검토자 자신의 폴더 권한으로 읽는다(사용자 결정 (b)). 그 후보의 실행에 기록된 카드만, 비공개 카드는 빼고, 허락은 매번 확인한다.
- [답 앞부분에 고객 · 메일 내용이 들어갈 수 있다] → 허락 전에 무엇이 보이는지 화면이 먼저 말한다. 허락은 후보 하나에 한정되고 언제든 거둘 수 있다.
- [process-gpt 화면에서 그 반영 요청을 병합] → 로컬 모드에서는 본판에 Lite 폴더의 가지가 없다. 공급자 모드에서는 fork 기능을 끈다(결정 1). 본판의 병합 경로가 Lite 의 고른 파일 반영을 건너뛰는 일은 없다.
- [열린 PR #256(folder-as-skill)과 `skills.js` · `routes/folders.js` · `FolderDetail.vue` · `ko-en.json` 이 겹친다] → 그 가지 코드를 가져오지 않는다. 먼저 병합된 쪽 위에 main 을 합친다(rebase 하지 않음). `SkillList.vue` 는 건드리지 않는다. PR #248(craft-intent-by-judge)의 판정 모듈은 아직 main 에 없어 `judge.js` 를 바로 쓴다.

## 결과

- **구현 위치**: 새 모듈은 `server/lib/folders/skillForks.js` · `server/lib/skillMention.js` · `server/lib/folders/pickCommit.js` · 스킬 팩 `skills/skill-refine-request` · SQL `080_skill_forks.sql` 이다. 고친 곳은 `work.js` · `merge.js` · `skills.js` · `templates.js`(공용 커밋 함수로) · `handover.js` · `routes/folders.js` · `mcp/folders.js` · `agent.js` 이다. 화면은 `src/components/skills/*` 4개와 `FolderDetail.vue` · `MergeSheet.vue` · `Message.vue` · `NotificationCard.vue` · 한영 사전이다.
- **시험**:
  - 단위 SFL-U-01~19 · 05b: 27건 통과(`server/test/skillForks.test.js` 19 · `skillMention.test.js` 8)
  - 통합 SFL-I-01: 1건 통과
  - Playwright F-SFL-01~07: 7건 통과
  - 이웃 단위 회귀: 35개 파일 402건 통과, 1건 실패(FFO-L3 — 알려진 기존 실패). 템플릿 「원본에 반영 요청」(templateFolders 27건)을 포함한다.
  - 이웃 Playwright: 23건 통과(template-folders · pc-proposals · variation-discard · work-folders).
  - 사진 · 출력은 `openspec/specs/skill-lifecycle/e2e/results/` 에 있다.
- **고치기 전 길**: fork 기능이 꺼진 서버의 동작(SFL-U-13)이 「실행마다 새 변형 · 다음 실행은 메인」을 그대로 보여 준다.
- **판정 실제 측정(SFL-E-01)**: 평가 세트 47건(`server/eval/skillRefine`)을 12-10 실제 모델(frentis-ai-model)로 쟀다. 사용자가 허락했고 오케스트레이터가 실행했다. 결과는 46/47 이다. 다듬기를 놓친 것과 관계없는 말을 다듬기로 본 것은 0건이고, 지연은 가운데값 2,408 ms · 95번째 값 4,239 ms 다(두 단계 합, 턴 기다림 상한 6초 안). 틀린 1건은 불만만 말한 문장을 「관계없음」으로 본 것이다. 이때는 묻지 않을 뿐 일이 다른 길로 새지 않아, 기준은 고치지 않았다(record.md).
- **지켜볼 것**: 판정이 말마다 부르는 빠른 모델의 지연(턴은 `waitMs` 까지만 기다림), 에이전트가 안내대로 fork 를 읽는 비율(fork 실행 수와 안내가 간 턴 수의 비), 메인과 겹친 fork 의 수.
- **후속 후보**: record.md 「후속 후보」 — 스킬을 지정한 예약 작업 · 내 PC 실행에 fork, 일반 폴더 판정을 모델로 바꾸고 두 판정 스킬을 하나로.
