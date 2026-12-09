# 검증 — skill-fork-lifecycle (2026-12-09 21:07 · 단계 A+B)

## 요약
proposal · 스펙 델타(`skill-lifecycle`, ADDED 7개 요구) · design · tasks 를 읽었습니다. 이어서 관련 스펙(`variation-seats` · `local-agents` · `mail-card-actions` · `project-room`)과 재사용 대상으로 든 코드(`skills.js` · `work.js` · `merge.js` · `templates.js` · `judge.js` · `fileCards.js` · `mcp/folders.js` · `service.js`)를 대조했습니다. 재사용 계획과 그림 형식은 대체로 좋습니다.

가장 중요한 지적은 하나입니다. design 「장애」 절은 SQL 080 이 없을 때 fork 유일성을 앱의 「먼저 찾고 없으면 만든다」로만 지킨다고 합니다. 이는 스펙의 「서버 여러 대에서도 데이터베이스가 하나를 보장한다」와 정면으로 어긋납니다.

그 밖에 사람이 정해야 할 것이 하나 있습니다. 결과물 파일을 「작업자 이름으로」 열면, 검토자에게 권한이 없는 폴더의 파일까지 열립니다. 이 권한 경계는 문서만으로 정할 수 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | fork 유일성: 스펙과 설계의 장애 동작이 서로 다름 | spec 「…내 fork 에 이어서 담는다」(「데이터베이스가 하나를 보장한다」, SFL-U-02) ↔ design 「여러 사용자 · 여러 대일 때 › 장애」(「SQL 080 이 아직 없으면 … 앱의 「먼저 찾고 없으면 만든다」만으로 지킨다」, 실행 기록도 남기지 않음) | ❌ | SQL 080 이 없으면 fork 만들기를 멈추거나(지금처럼 실행마다 변형) 503 으로 알린다고 스펙 · 설계를 맞춘다. 실행 기록 생략(「fork 를 쓴 턴은 기록한다」 SHALL 위반)도 같은 줄에서 정리 |
| A1-2 | 결과물의 내용이 proposal 과 스펙에서 다름 | proposal 「결과물 참고」(「대화 요약」) ↔ spec 「결과물은 허락할 때만」(「답의 앞부분」) | ⚠️ | 한쪽 말로 통일(설계는 답 앞 1500자) |
| A1-3 | 그 밖의 흐름 · 결과 | proposal 「What Changes」와 스펙 요구 1~7, 위임 판단 7개 | ✅ | 같은 상황에 다른 결과를 낸 곳 없음 |
| A2-1 | 시나리오 유무 | 7개 요구 모두 시나리오가 있음(F-SFL-01~06, SFL-U-01~10, SFL-I-01, SFL-E-01) | ✅ | — |
| A2-2 | 다듬기 실행이 실패 · 멈춤일 때 | spec 「내 fork 에 이어서 담는다」는 「바뀐 파일 없음」만 정함 | ⚠️ | 처음 fork 의 실패 · 멈춤(fork 를 남기는지), 이어 쌓기의 실패를 시나리오로 정함 |
| A2-3 | 「담기」를 두 번 누름 · 오래된 카드 | spec 「모델이 판단한다」(`skill_fork_ask` 카드) | ⚠️ | 두 번째 「담기」는 이미 시작됨으로 답하고, 권한 · 스킬이 사라진 카드는 거절한다고 정함 |
| A2-4 | 「지금은 안 함」 뒤의 요청 상태 | spec 「결과물은 허락할 때만」(「같은 검토자의 요청이 열려 있으면…」) | ⚠️ | 거절하면 요청이 닫히는지, 다시 요청할 수 있는지 정함 |
| A2-5 | fork 변형을 인계(이어받기)할 때 | `variation-seats` 「반영 · 버리기 · 인계는…」, design 결정 1(holder_id 부분 유일 색인) | ⚠️ | 받는 사람에게 이미 fork 가 있으면 색인 위반이 남. 인계를 막을지 합칠지 정함 |
| A3-1 | 결과물의 개인정보 | spec 「결과물」: 비공개 카드만 뺌. 답 앞 1500자에는 메일 · 고객 내용이 들어갈 수 있음 | ⚠️ | 허락 카드에 「답 앞부분이 보인다」를 미리 보이고, 범위를 문서에 적음 |
| A3-2 | 실행 기록의 보관 · 정리 | design `pro_skill_fork_runs`: 보관 기간 · 정리 없음, 테이블에 tenant_id 도 없음 | ⚠️ | 보관 기간(또는 fork 를 닫을 때 정리)과 회사 열을 적음 |
| A3-3 | 턴 안내 길이의 상한 | design 결정 2: 사용 중인 fork 를 모두 턴 안내에 붙임, 사람마다 fork 수 상한 없음 | ⚠️ | 안내에 넣을 fork 수의 상한(또는 이 말에서 고른 스킬만)을 적음 |
| A3-4 | 무거운 실행의 상한 · 「준비 중」 시나리오 | config rules.specs(상한 · 「준비 중」 시나리오) | ⚠️ | 다듬기 실행은 지금의 채팅 변경 길을 그대로 탄다고 한 줄 적음(새 상한 없음의 까닭) |
| A3-5 | 설정 · 다국어 · 휴대폰 | design 「새 환경 변수 없음」, 상한은 스킬 팩 rules.json · tasks 2.8(한영 사전 · 390 · 밤) | ✅ | — |
| A4-1 | 작업본 자리 규칙과의 관계 | `variation-seats` 「변형의 작업본은 한 번에 한 곳에만 있다」 · 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」를 인용해 따름 | ✅ | — |
| A4-2 | 내 PC 노하우의 반영 요청 | `local-agents` 「로컬 실행에서 생긴 노하우는 서버로 모이고 …」 · 「로컬 실행도 서버의 스킬…」: 바꾸지 않고 「내 PC 노하우」로만 보임 | ✅ | — |
| A4-3 | 일부 반영 뒤 상태 | `variation-seats` 「반영이 끝날 때 가지가 앞서 있으면 「반영 대기」」 ↔ design 결정 6(일부는 ready 로 남음) | ✅ | 서로 맞음 |
| A4-4 | 「포크」라는 낱말이 겹침 | `project-room` · `variation-seats` 「포크한 작업본도 자리가 하나이고…」 ↔ 「내 fork」 | ⚠️ | 위임 판단(띠의 설명 문구로 구분)에 적혀 있음. 화면 시험에서 확인 |
| A4-5 | 지금 동작(실행마다 변형)을 정한 스펙 | Grep 결과, 채팅 스킬 고치기를 정한 기존 스펙 요구가 없음 → MODIFIED 대상 없음 | ✅ | — |
| A4-6 | 스키마 형식 | schema.yaml proposal: Capabilities · Impact 절이 필요한데 proposal 에 없음. 「Why」 표에 함수명(`folderTurn` · `SK.requestMerge` …)이 들어 있음 | ⚠️ | New Capabilities `skill-lifecycle` · Impact(화면 · API) 절을 더하고, 함수명은 design 으로 옮김 |
| A5-1 | 열린 change edge-step-condition | 온톨로지 간선 · map 엔진 · sql/047, 이 change 와 겹치는 스펙 · 화면 · API 없음 | ✅ | — |
| A5-2 | 열린 PR #256(folder-as-skill) | proposal 「(확인)」 · design Risks: `skills.js` · `routes/folders.js` · `FolderDetail.vue` 가 겹침 | ⚠️ | 이미 적혀 있음. 먼저 병합된 쪽에 맞춰 다시 검증 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | fork = 기존 변형 · 자리 · 일괄 반영 · 반영 요청 재사용 | `pro_folder_variations` · `seats.js` · `merge.js` start/choose/resolveWithAgent · `skills.js` requestMerge/afterMerge/canMerge (모두 있음) | ✅ | — |
| B1-2 | 고른 파일 커밋을 공용 함수로 뺌 | `templates.js:229` propose 의 read-tree · update-index · write-tree · commit-tree | ✅ | 두 번째 구현이 아니라 추출. 템플릿 회귀 시험(tasks 3.1) 유지 |
| B1-3 | fork 파일 읽기 | `mcp/folders.js:32` folder_read 에 `line` 인자를 더함(지금은 main 만 읽음) | ✅ | 도구 설명의 「기준본(main)」 문구도 함께 고침 |
| B1-4 | 판정 | `judge.js` judge · `skillPack.js` 재사용, 새 스킬 팩 `skill-refine-request` | ⚠️ | 비슷한 일을 하는 `threadFolders.js:80` readFolderEdit(`folder-edit-request`)가 남음. 둘의 경계(스킬 ↔ 일반 폴더)를 위임 판단으로 적었으나, 후속에서 하나로 합칠 계획을 적어 둠 |
| B1-5 | 프로젝트 포크 · 참고 허락을 쓰지 않은 까닭 | `projectForks.js` · `context/refer.js`: 「고르지 않은 안」에 단위 차이가 적혀 있음 | ✅ | — |
| B2-1 | 자기 반영 요청에 자기가 알림을 받음 | `skills.js:211`: process-gpt 트리거(`feedback_merge_request_notification_trigger`)가 있으면 reviewer(=작성자)에게 본판이 알림. 작성자 본인 fork 는 requester = reviewer | ⚠️ | 확인 못 함. 본인 fork 에서 트리거가 자기에게 알리지 않는지 확인하고, 알린다면 reviewer 를 비우는 등으로 막음 |
| B2-2 | 계속 움직이는 가지를 가리키는 반영 요청 | `resource_pull_requests.branch_name` = fork 가지(커밋이 계속 쌓임). design 결정 5: 「process-gpt 쪽 화면이 이미 이 행을 읽는다」 | ⚠️ | 확인 못 함. 본판 화면에서 그 요청을 승인 · 병합할 때 가지 전체가 들어가 고른 파일 반영을 우회하지 않는지 확인 |
| B2-3 | 「폴더 직렬 잠금」의 범위 | `service.js:359` serial 은 한 프로세스 메모리의 Map | ⚠️ | design 「소유와 동시성」에 한 서버 안에서만 막는다고 밝힘. 여러 대의 안전은 조건부 `update-ref` 와 「겹침 알림 한 번」을 조건부 DB 갱신(`source.behind` 비교)으로 지킨다고 적음 |
| B2-4 | 일부 반영 뒤 바뀐 파일 목록 | design 결정 6: 반영된 파일이 빠지려면 결정 4의 메인 합치기가 필요한데, 다듬기가 자리를 가진 동안에는 미룸 | ⚠️ | 그동안 반영된 파일이 후보 목록에 남는 문제. 목록 계산을 「fork 와 메인의 차이」 대신 「반영 기록 제외」로 하거나, 그 사이 동작을 스펙에 적음 |
| B2-5 | 결과물 파일을 작업자 이름으로 엶 | `fileCards.js:45-53,74-87`: 프로젝트 폴더 · 정리된 폴더의 카드는 작업자의 폴더 권한으로 엶 | ⚠️ | 「사람에게 물을 것 1」로 넘김 |
| B3-1 | design 형식 | classDiagram · sequenceDiagram(alt 실패 갈래) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 절 · 결정마다 고르지 않은 안 | ✅ | — |
| B3-2 | 그림에 아직 없는 모듈 | config 「지금 코드에 있는 것만 그린다」 ↔ (새) 모듈(`skillForks.js` · `skillMention.js` · `pickCommit.js` · `pro_skill_fork_runs`), Grep 결과 없음 | ⚠️ | 구현 전 초안이라 (새)로 표시돼 있음. 구현 뒤 tasks 4.1 에서 실제와 맞춤 |
| B3-3 | 남는 정규식 관문(사람 말의 뜻) | `work.js:33-35,44` EDIT · EDIT_EN, `skills.js:180` privateSkillFor, `agent.js:1110` 스킬 만들기 정규식(판정보다 먼저 돎) | ⚠️ | Non-Goals 에 까닭과 함께 위임됨. 다만 `agent.js:1110` 이 「…스킬 … 작성」 꼴의 다듬기 말을 skill-creator 로 먼저 가져갈 수 있음 → 평가 세트(SFL-E-01)에 그런 말을 넣어 확인 |
| B3-4 | 이 change 의 코드에 새 정규식이 있는지 | design 결정 3(도구 이름 · 인자 = 구조 신호), Grep `skill_fork|my-fork` 결과 코드 없음 | ✅ | 아직 구현 전. 구현 뒤 다시 Grep |
| B3-5 | 서버의 권한 확인 | design 결정 6(canMerge 403 · 경로 400) · 결정 7(부를 때마다 네 가지 확인) | ✅ | — |
| B4-1 | 「메인으로 돌아가기」 · 「다시 쓰기」 API | spec 요구 2(403) ↔ design 에는 `setUse()` 만 있고 경로 · 권한 확인 문구가 없음 | ⚠️ | 경로와 「가진 사람만(403)」을 결정 1 또는 5에 적음 |
| B4-2 | 판정을 끄면 다듬기도 멈춤 | design 「비용」(`enabled:false` 면 채팅에서 다듬기가 시작되지 않음), 스펙에 없음 | ⚠️ | 스펙 「모델이 판단한다」에 이 동작을 더하거나, 끄면 「다듬기」 단추 같은 다른 길을 둠 |
| B4-3 | 나머지 요구와 설계의 대응 | 요구 1~7이 결정 1~8 · 시퀀스 그림 · tasks 2.2~2.8 에 각각 이어짐 | ✅ | — |

## 고칠 것
1. (A1-1) SQL 080 이 없을 때 fork 유일성을 앱의 「먼저 찾고 없으면 만든다」로만 지키고 실행 기록을 남기지 않는 설계는, 스펙의 「데이터베이스가 하나를 보장한다」 · 「fork 를 쓴 턴은 기록한다」와 어긋납니다. SQL 이 없으면 fork 기능을 멈추고 지금 길(실행마다 변형)로 간다는 식으로 design 과 spec 을 맞춰야 합니다.

## 사람에게 물을 것
1. **결과물 파일의 권한 경계** — 작업자의 fork 실행이 프로젝트 폴더 파일 카드나 공유 폴더로 정리된 카드를 만들었으면, 작업자 이름으로 여는 지금 설계로는 그 폴더의 구성원이 아닌 검토자도 그 파일을 봅니다(`fileCards.js` cardFor · openFileCard).
   - (a) 작업자의 허락만으로 엽니다. 허락이 곧 공유입니다.
   - (b) 검토자에게도 그 폴더의 보기 권한이 있어야 열고, 없으면 이름만 보입니다.
   - (c) 그런 카드는 결과물에서 아예 뺍니다.

판정: 고칠 것 1 · 물을 것 1

<!-- spec-check · 2026-12-09 21:07 · 단계 all · 모델 opus · 214초 · docs=1130b7fbab453278 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
