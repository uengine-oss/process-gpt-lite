# 검증 — skill-fork-lifecycle (2026-12-09 21:42 · 단계 A+B)

## 요약
proposal · 스펙 델타(`skill-lifecycle` ADDED 7개) · design · tasks · 앞 회차 verify.md 를 읽었습니다. 관련 스펙(`variation-seats` · `project-room` · `local-agents` · `template-folders`)과 코드(`routes/folders.js` · `folders/skills.js` · `work.js` · `missions.js` · `ontology/run.js` · `agent.js`)도 맞춰 보았습니다. 3차 검증의 ❌ 두 가지는 해소되었습니다. fork 버리기는 이제 주인만 할 수 있고(SFL-U-17 · 결정 1), 판정을 끈 뒤의 「작업실에서 직접 고침」 약속은 빠졌습니다(결정 8).

새로 찾은 ❌ 는 「fork 를 쓰는 턴」의 범위가 스펙과 설계에서 어긋나는 것입니다. 설계는 「`delegate` 를 거치는 모든 턴」에 fork 안내를 붙입니다. 그런데 스킬을 지정한 예약 작업은 `delegate` 를 거치지 않아 fork 를 받지 못합니다. 거꾸로 프로세스 단계의 에이전트 실행은 `delegate` 를 거치므로 fork 를 받게 됩니다. 스펙은 앞의 것에는 fork 를, 뒤의 것에는 메인을 약속합니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 3차 ❌ 해소: 판정을 끈 뒤 | spec 「스킬을 다듬으라는 말인지는 모델이 판단한다」(`enabled:false` → 채팅에서 다듬기 시작 안 함 · 있는 fork 는 계속 씀) ↔ design 결정 8 · 위임 판단 표 | ✅ | — |
| A1-2 | 공급자 모드에서 꺼지는 범위 | spec 「fork 기능은 … 켜진다」(꺼져도 파일 단위 반영 · 결과물 허락은 씀) ↔ design 결정 1 · Risks(공급자 쪽 병합이 고른 파일 반영을 건너뛸 수 있어 끔) | ⚠️ | 2 · 3차에서 지적한 것이 그대로 남아 있습니다. 공급자 모드에서 옛 후보에 `picks` 를 허락하는지 한 줄로 맞추세요 |
| A1-3 | proposal ↔ 스펙 | 흐름 1~5 · 결과물 정의 · 권한 (b) · SQL 없으면 지금 길 · 버리기는 주인만 — 서로 같은 말을 함 | ✅ | — |
| A2-1 | 시나리오 | 7개 요구 모두 있음(F-SFL-01~06 · SFL-U-01~17 · SFL-I-01 · SFL-E-01). 실패 · 멈춤 · 동시 · 두 번 · 403/404/409 포함 | ✅ | — |
| A2-2 | 3차 ❌ 해소: 남의 fork 버리기 | spec 「개선 후보」의 버리기 문단 · SFL-U-17 ↔ `routes/folders.js:725` 의 `projectVariationRule(…,'discard')` 자리에서 403(결정 1) | ✅ | — |
| A2-3 | 작업자가 회사를 나가거나 스킬 권한을 잃은 뒤의 fork | 버리기가 주인만 되므로, 퇴사자의 fork · 실행 기록 · 후보는 아무도 치우지 못하고 남음. 선례로 `project-room` 「누가 무엇을 하나 — 포크 · 병합 요청 · 병합 · 버리기」는 참여자가 나가면 주인이 병합하거나 버릴 수 있게 함 | ⚠️ | 「나간 사람의 fork 는 검토자가 버릴 수 있다」처럼 한 줄을 위임 판단으로 정하고, 시나리오를 하나 더하세요 |
| A2-4 | 묻는 카드에 답할 사람 | spec: 「그 대화의 사람뿐」. 프로젝트 방은 여러 사람이 한 대화에 있음 | ⚠️ | 「말을 보낸 사람뿐」으로 좁히세요 |
| A2-5 | 후보가 없을 때 화면 | spec 「개선 후보」에 빈 목록 문구가 없음 | ⚠️ | 빈 목록 문구를 적으세요(사소) |
| A3-1 | 실행 수 · 실패 수를 누가 보는가 | 목록은 스킬 폴더를 볼 수 있는 사람 모두(공유 스킬이면 회사 전체). 결과물은 허락할 때만 보이는데 성공 · 실패 수는 늘 보임 | ⚠️ | 까닭을 위임 판단으로 적거나, 검토자 · 작업자에게만 보이게 하세요 |
| A3-2 | fork 실행 기록이 계속 늘어남 | design 결정 3: fork 가 닫힐 때만 지움. `maxRuns`(20)는 목록에만 걸림 | ⚠️ | fork 마다 남길 행 수에 상한을 두세요 |
| A3-3 | 무거운 자원 · 여러 대 · 설정 · 다국어 | spec 요구 1(같은 길 · 같은 상한) · 새 환경 변수 없음 · tasks 2.8(한영 · 390 · 밤) | ✅ | — |
| A4-1 | 작업본 자리 규칙 | `variation-seats` 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」 · 「반영 대기」를 따름 | ✅ | — |
| A4-2 | 일괄 반영 시트의 버리기 | `variation-seats` 「변형의 「버리기」는 그 변형만 버린다」(일괄 반영 시트에서도 버리기를 보냄) ↔ fork 는 주인만 버림 | ⚠️ | 시트에서 남의 fork 는 버리기 단추를 끄거나 403 문구를 보이도록 tasks 2.8 에 적으세요 |
| A4-3 | 고른 파일 커밋 공용화 | `template-folders` 「원본에 반영 요청은 고른 템플릿 파일만 새 변형으로 보낸다」(링크 · 하위 저장소 400) ↔ 스킬 `picks` 에는 이 규칙이 없음 | ⚠️ | 링크 · 하위 저장소를 어떻게 다루는지 적으세요 |
| A4-4 | 기존 스펙의 채팅 스킬 고치기 · 내 PC | 채팅 스킬 고치기를 정한 기존 요구가 없음. `local-agents` 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」는 바꾸지 않음. MODIFIED 없음 | ✅ | — |
| A4-5 | 「포크」 낱말이 겹침 | `project-room` · `variation-seats` 「포크한 작업본…」 ↔ 「내 fork」 | ⚠️ | 위임 판단(띠의 설명 문구)으로 적혀 있습니다. 화면 시험에서 확인하세요 |
| A5-1 | 열린 change edge-step-condition | 온톨로지 간선 · map 엔진 · MapGraph — 같은 스펙 · 화면 · API 없음 | ✅ | — |
| A5-2 | 열린 PR #256 · #248 | proposal 「(확인)」 · design Risks 에 적힘 | ⚠️ | 먼저 병합된 쪽에 맞춰 다시 검증하세요 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | fork = 기존 변형 · 자리 · 일괄 반영 · 반영 요청 | `service.js` createVariation · commitVariation · discard, `merge.js`, `skills.js:198` requestMerge · `:226` afterMerge, 키를 나눔(`source.fork` ↔ `source.skill_fork`) | ✅ | — |
| B1-2 | fork 읽기 · 고른 파일 커밋 · 결과물 열기 · 판정 | `folder_read` 에 `line` 인자를 더함(새 도구가 아님) · `templates.js` 임시 인덱스를 공용으로 뺌 · `fileCards.js` openFileCard · `judge.js` · `skillPack.js` | ✅ | 두 번째 구현이 아닙니다. 템플릿 회귀(tasks 3.1)는 유지하세요 |
| B1-3 | 판정 두 개가 남음 | `threadFolders.js` readFolderEdit(`folder-edit-request`) ↔ 새 `skill-refine-request` | ⚠️ | Non-Goals 에 「후속에서 한 스킬로 묶는다」가 적혀 있습니다 |
| B2-1 | 반영 요청 갱신 · 작성자 본인 알림 | `skills.js:201` 열린 요청이 있으면 그대로 돌려줌 · `:203` 검토자는 늘 작성자 · `:189` 트리거 확인 ↔ 결정 5(제목 · 요약 갱신, 본인 fork 면 검토자 비움) | ✅ | 바꿀 점이 design 에 적혀 있습니다 |
| B2-2 | 일부 반영 뒤 반영 요청 | `skills.js:237-238` afterMerge 는 요청을 무조건 MERGED 로 닫음 ↔ 결정 6(남은 차이가 없을 때만 MERGED. 옛 후보에도 같은지는 적혀 있지 않음) | ⚠️ | 재사용 표의 「일부 반영 처리」에 afterMerge 조건 변경을 적고, 옛 후보에도 같게 적용하세요(F-SFL-05 로 확인) |
| B2-3 | 프로세스 단계 실행이 fork 를 받게 됨 | design 결정 2: 「`delegate`(서버 에이전트에게 맡기는 모든 턴, 공유 폴더 다듬기 실행 대화방은 빼고)」에 fork 안내를 붙임 ↔ `server/lib/ontology/run.js:629` 프로세스 단계의 에이전트 실행이 `delegate` 를 부름(`mining/worker.js:76,139,155` 도 마찬가지). spec 요구 2 「프로세스 단계에서 에이전트가 하는 실행은 … 메인을 받는다」와 부딪침 | ❌ | 안내를 붙이는 턴을 「사람이 보낸 채팅 · 프로젝트 방 턴과 그 사람의 예약 작업」으로 명시하고, 프로세스 단계 · 마이닝 같은 일괄 실행은 빼는 조건(호출 자리 또는 인자)을 결정 2에 적으세요. 시험도 하나 더하세요 |
| B2-4 | 여러 대의 메인 합치기 · 겹침 알림 | `service.js` serial(프로세스 메모리) → 결정 4: 조건부 `update-ref` + 조건부 DB 갱신 | ✅ | — |
| B3-1 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · Decisions(고르지 않은 안) · classDiagram · sequenceDiagram(alt 실패 갈래) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과 | ✅ | — |
| B3-2 | 남는 낱말 · 정규식 관문 | `work.js:33-35,44-46` EDIT · EDIT_EN · 「스킬\|skill」, `skills.js:180` privateSkillFor(includes). 스킬 쪽은 걷어 내고, 일반 폴더 · 비공개 스킬 고르기 · SQL 이 없는 서버는 까닭과 함께 후속으로 둠 | ⚠️ | 위임 판단으로 적혀 있습니다. 후속 change 이름을 적으세요 |
| B3-3 | proposal 에 내부 함수명 | config `rules.proposal` ↔ proposal 「What Changes」의 「folderFor 의 정규식 관문」 | ⚠️ | 「채팅의 스킬 고치기 관문」처럼 동작으로 바꾸세요 |
| B3-4 | 실행 기록 신호 · 서버 권한 확인 · 상태 위치 | 결정 3은 도구 이름 · 인자라는 구조 신호를 봄. 결정 1 · 5~8 은 403 · 400 · 404 · 409 를 서버가 확인. 상태는 DB · git 에 둠 | ✅ | 구현 뒤 새 정규식이 없는지 다시 Grep 하세요 |
| B3-5 | 그림에 아직 없는 모듈 | (새) 표시: `skillForks.js` · `skillMention.js` · `pickCommit.js` · `pro_skill_fork_runs` | ⚠️ | 구현 전 초안입니다. tasks 4.1 에서 실제 코드와 맞추세요 |
| B4-1 | 스킬을 지정한 예약 작업은 fork 를 받지 못함 | spec 요구 2 · proposal 위임 판단: 「그 사람의 예약 작업」은 fork 를 씀 ↔ `server/lib/missions.js:364-392`: 스킬 예약 작업은 `delegate` 를 거치지 않고 `streamAgent` 로 `/${s.skill}` 을 지정하거나 `privateSkillFor` 사본을 씀. cli-agent 는 `gitSkills` 로 폴더의 메인을 받음. design 결정 2 · 3(안내 · `tool_start` 실행 기록)은 `delegate` 만 다룸 | ❌ | 결정 2 · 3에 스킬 예약 작업 경로(안내를 붙이는 곳 · 실행 기록을 남기는 곳 · cli-agent 는 메인을 받는다는 위임 판단)를 더하세요. 아니면 스펙 · proposal 에서 「예약 작업」을 「프롬프트 예약 작업만」으로 좁히세요 |
| B4-2 | 나머지 요구와 설계의 대응 | 요구 1 · 3~7 ↔ 결정 1 · 4~8 · 시퀀스 그림 · tasks 2.1~2.8 | ✅ | — |
| B4-3 | `maxForksInTurn` 이 판정 팩에 있음 | spec 요구 2 · 결정 2. 판정 팩은 `enabled:false` 로 끌 수 있음 | ⚠️ | 판정을 꺼도 이 상한은 쓰인다고 한 줄 적으세요(사소) |

## 고칠 것
1. **(B4-1) 스킬 예약 작업이 fork 를 받지 못합니다.** 스펙 요구 「그 사람의 이후 실행은 반영 전까지 내 fork 를 쓰고 …」와 proposal 위임 판단은 「그 사람의 예약 작업」도 fork 를 쓴다고 약속합니다. 그런데 스킬을 지정한 예약 작업은 `delegate` 를 거치지 않습니다(`server/lib/missions.js:364-392`, `streamAgent` · `privateSkillFor` · cli-agent `gitSkills` = 메인). design 결정 2 · 3은 `delegate` 의 안내와 실행 기록만 다룹니다. 다음 가운데 하나를 고르세요.
   - 그 경로에 fork 안내와 실행 기록을 넣는 결정과 시험을 더한다.
   - 스펙 · proposal 에서 예약 작업의 범위를 좁힌다.
2. **(B2-3) 프로세스 단계 실행이 fork 를 받게 됩니다.** design 결정 2는 「`delegate` 를 거치는 모든 턴」에 fork 안내를 붙입니다. 그런데 프로세스 단계의 에이전트 실행(`server/lib/ontology/run.js:629`)과 마이닝 작업자(`server/lib/mining/worker.js`)도 `delegate` 를 부릅니다. 그래서 스펙의 「프로세스 단계에서 에이전트가 하는 실행은 … 메인을 받는다」를 어기게 됩니다. 안내를 붙이는 턴을 호출 자리나 인자로 명시하고, 프로세스 단계가 메인을 받는지 확인하는 시험을 더하세요.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-09 21:42 · 단계 all · 모델 opus · 137초 · docs=a7e9e247276c0e40 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
