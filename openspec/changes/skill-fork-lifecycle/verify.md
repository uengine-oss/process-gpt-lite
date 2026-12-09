# 검증 — skill-fork-lifecycle (2026-12-09 21:38 · 단계 A+B)

## 요약
다시 고친 초안을 읽었습니다(proposal · 스펙 델타 `skill-lifecycle` ADDED 7개 · design · tasks · 앞의 verify.md). 그리고 관련 스펙 `variation-seats` · `local-agents` · `template-folders`, 재사용한다고 적힌 코드(`mcp/folders.js` · `folders/service.js` · `folders/skills.js` · `work.js` · `merge.js` · `handover.js` · `fileCards.js` · `judge.js` · `routes/folders.js` · `agent.js`)와 맞춰 보았습니다. 2차 검증의 ❌(runner 가 `folder_read` 로 fork 를 읽지 못함)는 결정 2로 해소되었습니다.

새로 찾은 ❌ 는 두 가지입니다.
- **fork 버리기에 권한 경계가 없습니다.** 지금 서버는 runner 면 누구나 남의 변형을 버릴 수 있습니다. 회사 공유 스킬에서는 회사 전체가 runner 이므로 동료가 남의 fork 를 버릴 수 있습니다.
- **스펙이 지키지 못할 길을 약속합니다.** 「fork 는 스킬 폴더의 작업실에서 사람이 직접 고칠 수 있다」고 하지만, 지금 스킬 폴더의 변형은 작업실에서 열리지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 판정을 끈 뒤의 길이 지킬 수 없음 | spec 「스킬을 다듬으라는 말인지는 모델이 판단한다」 · design 결정 8: `enabled:false` 여도 「fork 는 스킬 폴더의 작업실에서 사람이 직접 고칠 수 있다」 ↔ `server/routes/folders.js:541` openHere 는 `folder.kind !== 'managed'` 면 400(「이 폴더의 변형은 작업실에서 열 수 없어요」), PC 자리도 같음(:568). design 에는 스킬 폴더 작업실을 여는 결정이 없음 | ❌ | 그 문장을 빼고 「판정을 끄면 다듬기는 채팅에서 시작하지 않는다」로 줄이세요. 아니면 fork 주인에게 스킬 폴더 작업실을 여는 결정 · 시나리오를 더하세요 |
| A1-2 | 공급자 모드에서 꺼지는 범위 | spec 「fork 기능은 … 켜진다」(꺼져도 파일 단위 반영은 씀) ↔ design 결정 1 · Risks(공급자 쪽 병합이 고른 파일 반영을 건너뛸 수 있어 끔) | ⚠️ | 2차 A1-3 그대로입니다. 공급자 모드에서 옛 후보에 picks 를 허락하는지, 그때 반영 요청을 어떻게 두는지 한 줄로 맞추세요 |
| A1-3 | proposal ↔ 스펙 | 흐름 1~5 · 결과물 정의 · 권한 (b) · SQL 없으면 지금 길 — 서로 같은 말 | ✅ | — |
| A2-1 | 시나리오 | 7개 요구 모두 있음(F-SFL-01~06 · SFL-U-01~16 · SFL-I-01 · SFL-E-01). 실패 · 멈춤 · 동시 · 두 번 · 403/404/409 포함 | ✅ | — |
| A2-2 | 남의 fork 버리기 | spec 「개선 후보」: 「fork 를 가진 사람이 버리기하면 …」만 있음 ↔ `routes/folders.js:722-728`: discard 는 `S.access(…,'runner')` + `visibleTo`(템플릿 작업 공간만 숨김, `service.js:764`)만 확인. 공유 스킬은 회사 누구나 runner(`service.js:100`). 인계(SFL-U-12) · 사용 표시(403)는 막았는데 더 파괴적인 버리기는 열려 있음. 버리면 실행 기록도 지움(결정 3) | ❌ | 누가 fork 를 버릴 수 있는지 정하세요(예: fork 주인만, 또는 주인과 검토자 · 검토자가 버리면 주인에게 알림). 다른 사람은 서버가 403. 시나리오를 하나 더하세요 |
| A2-3 | 스킬을 쓸 수 없게 된 뒤의 fork | 스킬이 지워짐 · 비공개로 바뀜 · 실행 권한 잃음 · 퇴사 때 턴 안내 · 후보가 어떻게 되는지 없음(`folder_read` 는 roleOf 로 걸러짐) | ⚠️ | 2차 A2-2 그대로입니다. 안내에서 빼는지, 후보로 남기는지 한 줄 적으세요 |
| A2-4 | 후보가 없을 때 화면 | spec 「개선 후보」 | ⚠️ | 빈 목록 문구(사소) |
| A3-1 | 실행 수 · 실패 수를 누가 보는가 | spec 「개선 후보」: 목록은 스킬 폴더를 볼 수 있는 사람 모두 = 공유 스킬이면 회사 전체. 결과물은 허락할 때만 보이는데 성패 수는 늘 보임 | ⚠️ | 위임 판단으로 까닭을 적거나, 검토자 · 작업자에게만 보이게 하세요 |
| A3-2 | fork 실행 기록이 늘어남 | design 결정 3: fork 가 닫힐 때만 지움. `maxRuns`(20)는 목록에만 걸림 | ⚠️ | fork 마다 남길 행 수에 상한을 두세요 |
| A3-3 | 무거운 자원 · 여러 대 · 설정 · 다국어 | spec 요구 1(같은 길 · 같은 상한) · 새 환경 변수 없음 · tasks 2.8(한영 · 390 · 밤) | ✅ | — |
| A4-1 | 작업본 자리 규칙 | `variation-seats` 「변형의 작업본은 한 번에 한 곳에만 있다」 · 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」 · 「반영 대기」(일부 반영 뒤 ready)를 따름 | ✅ | — |
| A4-2 | 내 PC 실행 | `local-agents` 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」(main) — 바꾸지 않고 위임 판단으로 남김 | ✅ | — |
| A4-3 | 고른 파일 커밋 공용화 | `template-folders` 「원본에 반영 요청은 고른 템플릿 파일만 새 변형으로 보낸다」(보통 파일만, 링크 · 하위 저장소 400 `tpl_not_plain`, `templates.js:248`) ↔ 스킬 picks 에는 이 규칙이 없음 | ⚠️ | 스킬 picks 에서 링크 · 하위 저장소를 어떻게 다루는지 적으세요 |
| A4-4 | 기존 스펙의 채팅 스킬 고치기 | 기존 스펙에 해당 요구 없음(Grep 「스킬 고치」 · 「실행마다 변형」 없음). MODIFIED 대상 없음 — proposal 「Modified Capabilities: 없음」과 맞음 | ✅ | — |
| A4-5 | 「포크」 낱말이 겹침 | `variation-seats` 「포크한 작업본도 자리가 하나이고…」 · `project-room` ↔ 「내 fork」 | ⚠️ | 위임 판단(띠 설명 문구)에 적혀 있음. 화면 시험에서 확인하세요 |
| A5-1 | 열린 change edge-step-condition | 온톨로지 간선 · map 엔진 · sql/047 · MapGraph 화면 — 같은 스펙 · 화면 · API 없음 | ✅ | — |
| A5-2 | 열린 PR #256 · #248 | proposal 「(확인)」 · design Risks 에 적힘 | ⚠️ | 먼저 병합된 쪽에 맞춰 다시 검증하세요 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | fork 읽기 길(2차 ❌ 해소) | design 결정 2: slug → `S.folderBySlug`(`service.js:49`) → `S.roleOf` runner(`service.js:87-101`, 공유 스킬은 회사 누구나 runner) → 내 fork 가지 → `S.readBlob`(`:628`) · `S.safeRel`(`:377`). 지금 `findFolder` 가 구성원 폴더만 찾는 문제(`mcp/folders.js:90-105`)를 피해 감 | ✅ | — |
| B1-2 | fork = 기존 변형 · 자리 · 일괄 반영 · 반영 요청 | `createVariation` · `commitVariation` · `discard`(`service.js:834,1314,1375`), `merge.js` start/choose/resolveWithAgent, `skills.js` canMerge/requestMerge/afterMerge(`:57,198,226`). 프로젝트 포크와 키를 나눔(`merge.js:32,49` `source.fork` ↔ `source.skill_fork`) | ✅ | — |
| B1-3 | 고른 파일 커밋 · 결과물 열기 · 판정 · 테이블 확인 | `templates.js:229-265` 임시 인덱스를 공용으로 뺌. `fileCards.js:56,74-87` openFileCard 가 이미 「공유 폴더로 정리된 카드는 본인의 viewer 권한」. `judge.js:126` · `skillPack.js`. `projectForks.js:180` NO_TABLE_MS 60초 꼴 | ✅ | 두 번째 구현이 아님. 템플릿 회귀(tasks 3.1)는 유지하세요 |
| B1-4 | 판정 두 개가 남음 | `threadFolders.js` readFolderEdit(`folder-edit-request`) ↔ 새 `skill-refine-request` | ⚠️ | Non-Goals 에 「후속에서 한 스킬로 묶는다」가 적혀 있음 |
| B2-1 | 반영 요청 갱신 · 작성자 본인 알림 | `skills.js:200-201`: 열린 요청이 있으면 그대로 돌려줌(제목 · 요약을 고치지 않음), `:203` reviewer = 늘 작성자 ↔ design 결정 5(제목 · 요약 갱신, 본인 fork 면 reviewer 비움) | ✅ | 바꿀 점이 design 에 적혀 있음 |
| B2-2 | 일부 반영 뒤 반영 요청 | `skills.js:237-238` afterMerge 는 반영된 변형의 요청을 무조건 MERGED 로 닫음 ↔ design 결정 6(남은 차이가 없을 때만 MERGED) | ⚠️ | afterMerge 를 일부 반영에서도 부르므로, 이 조건을 바꾸는 일을 재사용 표 「일부 반영 처리」에 명시하고 시험(F-SFL-05)으로 확인하세요 |
| B2-3 | 여러 대의 메인 합치기 · 겹침 알림 | `service.js:359` serial(프로세스 메모리) → 결정 4: 조건부 `update-ref` + 조건부 DB 갱신 | ✅ | — |
| B2-4 | 버리기 권한이 변형 규칙과 겹침 | `routes/folders.js:722-728` discard(runner 누구나) ↔ fork 의 주인 전용 규칙(사용 표시 403 · 인계 409). `service.js:73` projectVariationRule 처럼 fork 전용 규칙을 두는 곳이 design 에 없음 | ❌ | (A2-2 와 같은 일) design 결정 1에 fork 버리기 권한 확인을 두는 곳(예: 프로젝트 포크 규칙과 같은 자리)을 적으세요 |
| B3-1 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · Decisions(고르지 않은 안) · classDiagram · sequenceDiagram(alt 실패 갈래) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과 | ✅ | — |
| B3-2 | 그림에 아직 없는 모듈 | (새) 표시: `skillForks.js` · `skillMention.js` · `pickCommit.js` · `pro_skill_fork_runs` | ⚠️ | 구현 전 초안입니다. tasks 4.1 에서 실제와 맞추세요 |
| B3-3 | 남는 낱말 · 정규식 관문 | `work.js:33-35,43-46` EDIT · EDIT_EN · 「스킬\|skill」, `skills.js:180` privateSkillFor(includes) — 스킬 쪽은 걷어 내고 일반 폴더 · 비공개 스킬 고르기는 까닭과 함께 후속 | ⚠️ | 위임 판단으로 적혀 있음. 후속 change 이름을 적으세요 |
| B3-4 | proposal 에 내부 함수명 | config rules.proposal ↔ proposal 「What Changes」의 「folderFor 의 정규식 관문」 | ⚠️ | 「채팅의 스킬 고치기 관문」처럼 동작으로 바꾸세요 |
| B3-5 | 실행 기록 신호 · 서버 권한 확인 | 결정 3은 도구 이름과 인자를 보는 구조 신호, 말의 뜻은 읽지 않음. 결정 5~8 은 403 · 400 · 404 · 409 를 서버가 확인. 상태는 DB · git 에 둠 | ✅ | 구현 뒤 새 정규식이 없는지 다시 Grep 하세요 |
| B4-1 | 실행 기록 신호를 받을 수 있는가(2차 ⚠️ 해소) | `agent.js:2794-2810` `tool_start` 에서 `j.input` 을 읽음 → `line: my-fork` 인자를 볼 수 있음 | ✅ | — |
| B4-2 | 요구와 설계의 대응 | 요구 1~7 ↔ 결정 1~8 · 시퀀스 그림 · tasks 2.1~2.8. 다만 「판정을 끄면 작업실에서 직접 고침」(A1-1)과 「fork 버리기 권한」(B2-4)은 설계에 없음 | ⚠️ | 위 ❌ 둘을 고치면 맞습니다 |
| B4-3 | `maxForksInTurn` 이 판정 팩에 있음 | spec 요구 2 · 결정 2: 판정 팩은 `enabled:false` 로 끌 수 있음 | ⚠️ | 판정을 꺼도 이 상한은 쓰인다고 한 줄 적으세요(사소) |

## 고칠 것
1. (A1-1) 스펙 「스킬을 다듬으라는 말인지는 모델이 판단한다」와 design 결정 8은 판정을 끈 회사에서 「fork 는 스킬 폴더의 작업실에서 사람이 직접 고칠 수 있다」고 약속합니다. 그런데 지금 서버는 스킬 폴더의 변형을 작업실 · PC 에서 열지 않습니다(`server/routes/folders.js:541,568`, `kind !== 'managed'` → 400). design 에도 이 길을 여는 결정이 없습니다. 다음 가운데 하나를 고르세요.
   - 그 문장을 빼고, 판정을 끄면 다듬기가 채팅에서 시작하지 않는다고만 적는다.
   - fork 주인에게 스킬 폴더 작업실을 여는 결정과 시나리오를 더한다.
2. (A2-2 · B2-4) fork 버리기에 권한 경계가 없습니다. 지금 버리기는 runner 면 누구나 됩니다(`routes/folders.js:722-728`, `service.js:764` visibleTo). 회사 공유 스킬은 회사 전체가 runner 이므로, 동료가 남의 fork 를 버릴 수 있습니다. 그러면 그 사람의 「내 fork 사용」 · 실행 기록 · 후보가 함께 사라집니다. 인계(409)와 사용 표시(403)는 막아 두었으니 버리기도 같은 수준으로 맞추세요.
   - 누가 버릴 수 있는지 스펙에 정한다(예: fork 주인만, 또는 주인과 검토자 · 검토자가 버리면 주인에게 알림).
   - 서버가 403 으로 막는 곳을 design 결정 1에 적는다.
   - SFL-U 시나리오를 하나 더한다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-09 21:38 · 단계 all · 모델 opus · 152초 · docs=062746bf6dc7e2a6 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
