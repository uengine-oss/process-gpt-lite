# 검증 — skill-fork-lifecycle (2026-12-10 00:40 · 단계 A+B)

## 요약
proposal, 스펙 델타(`skill-lifecycle` ADDED 7개), design, tasks, record, 앞 회차 verify.md 를 읽었습니다. 구현된 코드도 문서와 맞춰 보았습니다: `skillForks.js` · `skillMention.js` · `work.js` · `agent.js` · `routes/folders.js` · `skills.js`. 문서와 코드는 대체로 일치하고, 원칙을 어긴 곳(뜻을 정규식으로 읽기 · 서버 메모리 상태 · 화면에서만 막는 권한)은 찾지 못했습니다.

남은 것은 모두 ⚠️ 입니다. 가장 중요한 것은 셋입니다.
- 스펙이 요구하는 평가 측정(SFL-E-01)이 아직 기록되지 않았습니다. 측정은 사용자의 권한 결정을 기다리는 중입니다.
- tasks.md 와 design 「결과」 절이 구현을 따라가지 못했습니다.
- design 안에서 묻는 카드 API 경로가 두 가지로 적혀 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 스펙 ↔ design 일관성 | 흐름 1~5, 결과물 권한 (b), SQL · 공급자 모드에서 끔, 버리기 · 사용 표시는 주인만, 예약 작업 범위(프롬프트 예약은 fork, 스킬 지정 예약은 메인) — 세 문서가 같은 말을 함 | ✅ | — |
| A1-2 | 공급자 모드에서 꺼지는 범위 | 스펙 「fork 기능은 … 켜진다」(꺼져도 파일 단위 반영 · 결과물 허락은 쓸 수 있음) ↔ design Risks(공급자 쪽 병합이 고른 파일 반영을 건너뜀) | ⚠️ | 앞 회차부터 남은 지적입니다. 공급자 모드에서 옛 후보에 `picks` 를 허락하는지 한 줄로 정하세요 |
| A1-3 | 묻는 카드에 답할 사람 | 스펙 「그 대화의 사람뿐」 ↔ 코드 `routes/folders.js:136` 는 카드의 `by`(말을 보낸 사람)만 받음 | ⚠️ | 스펙을 「말을 보낸 사람뿐」으로 좁혀 코드와 맞추세요(프로젝트 방에는 한 대화에 여러 사람이 있음) |
| A2-1 | 시나리오 | 7개 요구 모두 시나리오가 있음(F-SFL-01~07 · SFL-U-01~19 · SFL-I-01 · SFL-E-01). 실패 · 멈춤 · 동시 · 두 번 · 403/404/409/400 을 다룸 | ✅ | — |
| A2-2 | 나간 사람의 fork | 버리기는 주인만 할 수 있어서, 퇴사자의 fork · 후보 · 실행 기록은 남음(선례: `project-room` 「누가 무엇을 하나 — 포크 · 병합 요청 · 병합 · 버리기」) | ⚠️ | 위임 판단 한 줄과 시나리오를 더하세요 |
| A2-3 | 판정을 건너뛰는 경우 | 스펙은 5가지(첨부 · 패널 앱 · 만드는 중 · 스킬 없음 · fork 꺼짐) ↔ 코드 `agent.js:1120` 는 `noFolder` · `composed` · `habitId` 도 건너뜀 | ⚠️ | 습관 · 서버가 만든 말 · 홈 카드도 판정하지 않는다고 스펙에 적으세요 |
| A2-4 | 후보가 없을 때 화면 | 스펙 「개선 후보」에 빈 목록 문구가 없음 | ⚠️ | 사소합니다. 문구를 적으세요 |
| A3-1 | 실행 · 실패 수가 공개됨 | `skillForks.js` candidates 는 폴더를 볼 수 있는 사람 모두에게 `runs` 를 내림. 결과물은 허락할 때만 보이는데 실행 수는 늘 보임 | ⚠️ | 까닭을 위임 판단으로 적거나, 작업자 · 검토자에게만 내리세요 |
| A3-2 | fork 실행 기록 행에 상한 없음 | `recordRun` 은 행을 계속 쌓음. fork 가 닫힐 때만 지우고, `maxRuns`(20)는 목록에만 걸림 | ⚠️ | fork 마다 최근 N건만 남기세요 |
| A3-3 | 평가 측정이 기록되지 않음 | 스펙 「… 모델이 판단한다」의 「평가 세트로 정확도와 지연을 재서 변경 기록에 남긴다」 · SFL-E-01 ↔ record.md:23 「판정 실제 측정 — 권한 결정 대기」. `server/eval/skillRefine/cases.json` · `measure.mjs` 는 있음 | ⚠️ | 측정 권한이 정해지면 돌려서 record.md 에 남기세요. 병합하기 전에 꼭 해야 합니다 |
| A3-4 | 서버 권한 · 여러 대 · 설정 · 다국어 · 휴대폰 | 403/400/404/409 를 서버가 확인함(`setUse` · `discardRule` · `seeOutputs` · `checkPicks` · fork-ask). 새 환경 변수 없음. F-SFL-07(390 · 밤). 알림 · 판정 문구는 `L()` 로 한영 둘 다 있음 | ✅ | — |
| A4-1 | 작업본 자리 규칙 | `variation-seats` 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」를 인용하고 따름 | ✅ | — |
| A4-2 | 일괄 반영 시트의 버리기 | `variation-seats` 「변형의 「버리기」는 그 변형만 버린다」 ↔ fork 는 주인만 버림(`routes/folders.js:774` 403) | ⚠️ | 시트에서 남의 fork 「버리기」 단추를 숨기거나 403 문구를 보이세요. 서버는 이미 막고 있습니다 |
| A4-3 | 고른 파일 커밋의 링크 · 하위 저장소 | `template-folders` 「원본에 반영 요청은 고른 템플릿 파일만 새 변형으로 보낸다」(링크 · 하위 저장소는 400) ↔ 스킬 `picks` 에는 이 규칙이 없음. 공용 함수는 `pickCommit.js` | ⚠️ | 스킬 쪽에서 그 규칙을 어떻게 다루는지 적으세요 |
| A4-4 | MODIFIED 없음 | 채팅 스킬 고치기를 정한 기존 요구가 없음. `local-agents` 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」는 그대로 둠 | ✅ | — |
| A4-5 | 대신 돌린 턴 · 옮긴 턴 | `room-rules` 는 「예약 · 루틴 · 습관이 대신 돌린 턴」과 「팀원의 말을 옮긴 턴」을 따로 셈 ↔ 이 스펙은 루틴 · 옮긴 턴에서 fork 를 쓰는지 말하지 않음(`noteApplies` personTurn) | ⚠️ | 루틴 · 옮긴 턴에서 누구의 fork 를 쓰는지 한 줄로 정하세요 |
| A5-1 | 열린 change edge-step-condition | 온톨로지 간선 · map 엔진을 다룸. 같은 스펙 · 화면 · API 가 없음 | ✅ | — |
| A5-2 | 열린 PR #256 | proposal 「(확인)」 · record 「겹침」 · design Risks 에 적혀 있음. #256 은 아직 main 에 없음 | ⚠️ | 먼저 병합된 쪽에 맞춰 다시 검증하세요 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | fork 는 기존 변형 · 자리 · 일괄 반영 · 반영 요청 위에 섬 | `skillForks.js` forkFor → `S.createVariation`. 후보 = `resource_pull_requests` 행. `skills.js` afterMerge 가 `skillForks.afterMerge` 를 부름. `source.skill_fork` 와 `source.fork` 는 키가 다름 | ✅ | — |
| B1-2 | 고른 파일 커밋 · fork 읽기 · 결과물 열기 · 판정 | `pickCommit.js` 를 템플릿과 같이 씀. `folder_read line my-fork` 를 더함. `openFileCard` · `S.publishBlob` · `judge.js` · `skillPack.js` 를 씀 | ✅ | 두 번째 구현이 아닙니다 |
| B1-3 | 판정이 두 개 | `folder-edit-request` ↔ `skill-refine-request` | ⚠️ | Non-Goals · record 후속 후보에 「한 스킬로 묶는다」가 적혀 있습니다 |
| B2-1 | 일부 반영 뒤 반영 요청 | `skills.js:242` 는 `status === 'merged'` 일 때만 MERGED 로 닫음. fork 가 일부 반영으로 비면 `skillForks.afterMerge` → `closed` 가 닫음 | ✅ | — |
| B2-2 | 일부 반영으로 비어 닫힌 fork 의 홈 알림 | `skills.js:244` 는 `whole` 일 때만 알림을 읽음 처리함. 그 뒤 `skillForks.afterMerge` 에서 merged 가 된 fork 의 알림은 남음 | ⚠️ | 닫을 때도 알림을 정리하세요(사소) |
| B2-3 | 여러 대의 메인 합치기 · 겹침 알림 | `syncMain`: 조건부 `update-ref`(`:202`), `behind.main` 이 다를 때만 하는 조건부 갱신(`:187`) | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는지 | `skillMention.js` 는 모델 2단계 판정이고, 정규식은 공백 · 제어문자 · front matter(형식)에만 씀. `work.js:54` 의 「스킬 · skill」 낱말 관문은 `{skills: !ready()}`(`agent.js:1172`)로 fork 가 꺼진 서버에서만 돎 | ✅ | — |
| B3-2 | 남은 낱말 관문 | `work.js:35-37` `EDIT` · folderMatch(일반 폴더), `agent.js:1145` 스킬 만들기 정규식 | ⚠️ | 까닭과 함께 위임 판단 · Non-Goals(PR #6) · 후속 후보에 적혀 있습니다. 후속 change 이름을 정해 적으세요 |
| B3-3 | 여러 대 · 상태 위치 | 상태는 DB · git 에 있음. `ready()` · `describe` 는 1분 캐시뿐. 유일성은 부분 유일 색인, 카드 답은 조건부 갱신(`routes/folders.js:143`) | ✅ | — |
| B3-4 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · Decisions(고르지 않은 안) · classDiagram · sequenceDiagram(alt) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과 | ✅ | — |
| B3-5 | proposal 에 내부 함수명 | config `rules.proposal` ↔ 「What Changes」의 「folderFor 의 정규식 관문」 | ⚠️ | 「채팅의 스킬 고치기 낱말 관문」처럼 동작 이름으로 바꾸세요 |
| B4-1 | 요구 ↔ 설계 ↔ 코드 대응 | 요구 1~7 ↔ 결정 1~8 ↔ `skillForks.js` · `skillMention.js` · routes. 시험은 `server/test/skillForks.test.js` · `e2e/tests/feature/skill-fork.spec.js` | ✅ | — |
| B4-2 | design 안의 API 경로가 두 가지 | 결정 8 은 `POST /api/skills/fork-ask/:messageId`(:131)와 `POST /api/folders/skills/fork-ask/:messageId`(:133)를 함께 적음. 코드는 뒤의 것(`routes/folders.js:130`) | ⚠️ | :131 을 고치세요 |
| B4-3 | 문서가 구현을 따라가지 못함 | design 상태 줄은 「구현한 그대로다」인데 「결과」 절이 비어 있고 시험 ID 범위도 옛것(~10 · ~06). tasks.md 는 0.1 밖에 모두 미완료인데, 커밋 95a19e56 은 Playwright · deploy.json · CHANGELOG 까지 끝냄 | ⚠️ | tasks 체크와 design 「결과」(바꾼 파일 · 시험 ID · 판정 측정 · 후속)를 채우세요 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 00:40 · 단계 all · 모델 opus · 120초 · docs=b30d1be7064bbea6 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
