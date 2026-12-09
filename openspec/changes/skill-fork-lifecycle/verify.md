# 검증 — skill-fork-lifecycle (2026-12-10 01:15 · 단계 A+B)

## 요약
proposal, 스펙 델타(skill-lifecycle, ADDED 요구 7개), design, tasks, record를 읽었습니다. 관련 기존 스펙(variation-seats · local-agents · template-folders · project-room)과 구현 코드도 맞대 봤습니다: `skillForks.js` · `skillMention.js` · `seats.js` · `agent.js` · `routes/folders.js`.

- **지난 검증의 ❌ B2-1(메인 합치기가 DB 임대를 거치지 않음)은 고쳐졌습니다.** 지금은 `skillForks.js:182-187` 에서 변형의 DB 임대(`seats.js:416` onDisk → `pro_variation_locks`) 안에서 합칩니다. 자리와 작업본을 다시 확인하고, 조건부 `update-ref` 로 가지를 옮깁니다.
- **새 ❌ 는 없습니다.** 남은 것은 문서 어긋남 ⚠️ 몇 개(묻는 카드의 답 경로 두 개, #248 상태)와 판정 실제 측정(SFL-E-01)입니다. 측정은 권한 · 비용 결정을 기다리고 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 요구끼리 모순 없음 | spec 「내 fork 에 이어서 담는다」(동시에 해도 하나 · 앞 다듬기가 도는 중이면 알림), 「메인이 바뀌면 합친다」(작업본이 펼쳐진 동안은 실행이 끝난 뒤), 「파일 단위 반영」(작업본이 돌아온 뒤)이 서로 맞음 | ✅ | — |
| A1-2 | proposal ↔ 델타 일치 | proposal 「위임 판단」의 내용(예약 작업 · 내 PC · 프로세스 단계는 메인, 판정을 끈 회사, SQL 이 없을 때)이 스펙 SFL-U-18 · U-19 · U-13 · 「모델이 판단한다」와 같은 말을 함 | ✅ | — |
| A1-3 | 공급자 모드에서 후보 · 고른 파일 반영이 어떻게 되는지 불분명 | spec 「fork 기능은 … 켜진다」는 꺼진 동안에도 「후보 목록 · 파일 단위 반영 · 결과물 허락은 그대로」라고 함. 그런데 design 결정 1의 공급자 모드는 「process-gpt 쪽 병합 경로가 가지를 다룬다」. `routes/folders.js:271` 후보 목록은 모드를 보지 않음 | ⚠️ | 공급자 모드에서 `picks` 반영을 Lite git 으로 돌리는지 막는지 스펙에 한 줄 적기 |
| A2-1 | 실패 · 동시 · 두 번 · 권한 없음 · 빈 상태 | 실패 · 멈춤(U-11), 동시(U-02 · U-03), 카드 두 번 답하기(U-16), 403/400(U-08 · U-09 · U-12 · U-17), 바뀐 것 없음(U-01), SQL 없음(U-13)이 다 있음 | ✅ | — |
| A2-2 | 스킬을 쓸 수 없게 된 뒤의 fork | 「쓸 수 없음」은 묻는 카드(409 `skill_gone`)에만 있음. 스킬 폴더가 휴지통에 가거나, 비공개로 바뀌거나, 주인이 실행 권한을 잃었을 때 턴 안내 · 띠 · 후보 · 실행 기록이 어떻게 되는지 없음 | ⚠️ | 「스킬을 쓸 수 없게 되면 턴 안내를 멈추고 후보는 …」 시나리오 하나 더하기 |
| A3-1 | 판정 대기와 비용 | `rules.json`: `timeoutMs` 4000 × 최대 2단계 = 8000ms 인데 `waitMs` 는 6000. 그래서 2단계가 대기 상한에 잘릴 수 있음. 조건에 맞는 채팅 말은 모두 판정 모델을 한 번 부르는데, 사람별 · 회사별 상한은 없고 `enabled` 켜고 끄기만 있음 | ⚠️ | design 「상한」에 기본값의 관계와 「상한 없이 빠른 모델 한 번」이라는 판단 까닭을 적기. SFL-E-01 지연 결과로 기본값 확인 |
| A3-2 | 오래 버려진 fork 정리 | spec 「개선 후보」: 버리기는 주인만 하고, 반영하지 않을 후보는 「그대로 두면 된다」. 열린 fork 와 실행 기록에 기한 · 상한이 없음 | ⚠️ | 보관 기간이나 정리를 「후속 후보」에 적기 |
| A3-3 | 권한 · 개인정보 · 다국어 · 휴대폰 | 결과물은 허락 + 검토자 + 서버 403(U-09). 허락이 폴더 권한을 넓히지 않음(U-14, `skillForks.js:353,391`). 비공개 카드는 뺌(`:370,387`). 본문은 복사하지 않음. 알림은 ko/en. 390 · 밤 테마(F-SFL-07) | ✅ | — |
| A3-4 | 운영 설정 · 문서 | 새 환경 변수 없음. SQL 080 은 `deploy.json` 과 verify SQL 로 반영. SQL 이 없으면 지금 길로 가고 1분마다 다시 봄 | ✅ | — |
| A4-1 | variation-seats 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」 | 스펙 「파일 단위 반영」이 이 요구를 인용하고 따름 | ✅ | — |
| A4-2 | variation-seats 「변형의 「버리기」는 그 변형만 버린다」에 제한이 더해짐 | 기존 요구는 누가 버릴 수 있는지 정하지 않음. 이 change 는 같은 경로 `POST …/variations/:vid/discard` 에 「fork 는 주인만 버림(아니면 403)」, 인계에 「fork 는 409」를 더함. 그런데 proposal 「Modified Capabilities: 없음」 | ⚠️ | proposal 에 「variation-seats 의 버리기 · 인계 경로에 fork 예외가 붙음」을 적거나 MODIFIED 델타 두기 |
| A4-3 | local-agents 「로컬 실행에서 생긴 노하우는 … 스킬에 들어간다」와 반영 권한이 다름 | 그 요구는 「스킬의 작성자나 관리자가 반영」이라고 함. 새 스펙 「파일 단위로 골라 반영」은 「작성자 · 에이전트 담당자」(`skills.js:57` canMerge 에 관리자 없음). 「내 PC 노하우」 후보가 같은 목록에 들어오므로 두 스펙이 다른 사람 범위를 말하게 됨 | ⚠️ | 둘 중 하나로 맞추기. 지금 코드대로면 local-agents 문구를 고치는 MODIFIED 델타나 메모 |
| A4-4 | local-agents 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」 · template-folders 「원본에 반영 요청은 고른 템플릿 파일만 …」 | 내 PC 실행은 지금처럼 메인을 받음. 고른 파일 커밋은 공용 함수(`pickCommit.js`)로 빼서 같이 씀. 계약 변화 없음 | ✅ | — |
| A4-5 | project-room 「누가 무엇을 하나 — 포크 · 병합 요청 · 병합 · 버리기」 | 스킬 fork 는 다른 키(`source.skill_fork`)를 쓰고, 띠에 「프로젝트의 「포크하기」와 달라요」 설명을 둠 | ✅ | — |
| A5-1 | 열린 change 와 겹침 | edge-step-condition 은 간선 조건 · 단계 분류를 다룸. 스킬 · 폴더 · `folder_read` · 채팅 판정과 겹치지 않음(Grep 결과 0건) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 것을 다시 씀 | 변형(`pro_folder_variations`), 자리 · 임대(`seats.js`), 반영 요청(`resource_pull_requests`), 일괄 반영(`merge.js`), `folder_read`, `judge.js`, 스킬 팩, `openFileCard`. 고른 파일 커밋은 `templates.js` 에서 빼서 같이 씀 | ✅ | — |
| B1-2 | 비슷한 판정이 두 개 | 폴더용 `folder-edit-request`(readFolderEdit)와 새 `skill-refine-request`. design Non-Goals 에 「후속 change 에서 한 스킬로 묶는다」고 위임 판단으로 적혀 있음 | ⚠️ | record 「후속 후보」에 남겨 두기 |
| B1-3 | #248 상태 설명이 코드와 다름 | design Risks 는 「#248 판정 모듈은 아직 main 에 없다」고 함. 하지만 `agent.js:1114-1116` 이 이미 `CI.begin`(change craft-intent-by-judge)을 씀 | ⚠️ | design 문장을 지금 상태로 고치기 |
| B2-1 | 메인 합치기 ↔ 작업본 자리(지난 ❌ 를 고쳤는지 확인) | `skillForks.js:182-187`: `SE.onDisk`(DB 임대, `seats.js:411` `pro_variation_locks`) 안에서 `seatOf` 와 `worktree_path` 를 다시 봄. `:219` 조건부 `update-ref`. `:204-205` 조건부 갱신으로 알림은 한 번. variation-seats 「작업본은 한 번에 한 곳」에 맞음 | ✅ | — |
| B2-2 | 프로젝트 포크 · 인계와 책임이 겹치지 않음 | `source.skill_fork` 와 `source.fork` 는 다른 키. 인계 거절은 handover 의 같은 자리(Q14)에서 함 | ✅ | — |
| B3-1 | 새 판정 코드에 낱말 · 정규식이 없음 | `skillMention.js` 전체에 `RegExp` · `.test` · `includes` 0건. 갈림은 확률과 문턱으로만 함. fork 기능이 켜지면 `folderFor(…, {skills:false})`(`agent.js:1172`) | ✅ | — |
| B3-2 | 남은 정규식 관문 | `work.js` 의 `EDIT` · 스킬 낱말(fork 가 꺼진 서버 · 일반 폴더), `agent.js:1145` 스킬 만들기 정규식(PR #6), `privateSkillFor`. 모두 proposal · design 에 위임 판단과 까닭이 있음 | ⚠️ | 후속 change 로 꼭 잡기 |
| B3-3 | 에이전트 답의 뜻을 정규식으로 읽는 줄 | `agent.js:1193` `/오류\|실패\|\(error:/i.test(msg.content?.text)` 가 이 change 가 고친 블록(`:1189-1192` 비공개 스킬 + 내 fork) 안에 있음. 이전부터 있던 줄인지는 확인 못 함(원 저장소는 읽기 범위 밖) | ⚠️ | 이전부터 있던 줄이면 후속 후보에 더하기. 새 줄이면 끝 상태(`stopped` · 오류 표시)로 바꾸기 |
| B3-4 | design 형식 · 서버 권한 | classDiagram, sequenceDiagram(실패 · 다른 길 포함), 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절이 있음. 모든 경로가 서버에서 확인함(`routes/folders.js:130-145` 404/409, `:266-282` `skillOf`, `skillForks.js` 403) | ✅ | — |
| B4-1 | 묻는 카드의 답 경로가 두 가지로 적힘 | design 결정 8 에 `POST /api/skills/fork-ask/:messageId` 와 `POST /api/folders/skills/fork-ask/:messageId` 가 함께 있음. 코드는 `routes/folders.js:130` `/folders/skills/fork-ask/:mid` | ⚠️ | design 의 앞 경로를 뒤 경로로 고치기 |
| B4-2 | 판정 평가 측정이 안 됨 | 스펙 SFL-E-01 은 정확도 · 지연을 변경 기록에 남기라고 함(SHALL). tasks 3.3 미완, record 「권한 결정 대기」 | ⚠️ | 아래 「물을 것」 |
| B4-3 | 요구 ↔ 설계 대응 | 7개 요구가 결정 1~8 과 하나씩 대응함(fork 하나 · 턴 안내와 `line my-fork` · 실행 기록 · 메인 합치기 · 후보 · `picks` · 결과물 허락 · 판정). 설계에만 있는 일은 없음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. **판정 평가(SFL-E-01)를 실제 모델로 돌리는 권한과 비용**
   - 사정: 스펙은 정확도와 지연 측정을 요구합니다(SHALL). 하지만 회사 게이트웨이 키 읽기가 거절되어 tasks 3.3 이 멈춰 있습니다(record.md 23행).
   - (가) 평가용 키와 비용을 허락하고, 병합 전에 측정합니다.
   - (나) 측정 전에 병합하되 스킬 팩 기본값을 `enabled: false` 로 둡니다. 측정한 뒤에 켭니다.
   - (다) 측정을 병합 뒤 후속으로 미루고, 스펙 SFL-E-01 을 「병합 뒤 측정」으로 고칩니다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-10 01:15 · 단계 all · 모델 opus · 145초 · docs=eb901d843e0848f6 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
