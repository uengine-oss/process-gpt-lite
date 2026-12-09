# 검증 — skill-fork-lifecycle (2026-12-09 21:34 · 단계 A+B)

## 요약
2차 초안을 읽었습니다(proposal · 스펙 델타 `skill-lifecycle` ADDED 7개 · design · tasks). 그리고 관련 스펙 `variation-seats` · `local-agents` · `template-folders` · `folder-refs`, 재사용한다고 적힌 코드(`mcp/folders.js` · `folders/skills.js` · `work.js` · `merge.js` · `service.js` · `fileCards.js` · `handover.js` · `agent.js`)와 대조했습니다. 1차 검증에서 나온 ❌(SQL 080 이 없을 때) · 물을 것(폴더 권한 (b)) · ⚠️ 대부분이 반영되었습니다.

새로 찾은 가장 중요한 문제는 하나입니다. design 은 「턴이 fork 파일을 읽는 길」로 `folder_read` 에 `line` 인자만 더하면 된다고 합니다. 그런데 지금 `folder_read` 는 사용자가 **구성원(pro_folder_members)인 폴더만** 찾습니다. 그래서 회사 공유 스킬을 runner 권한으로만 쓰는 작업자(예: 윤가람)는 자기 fork 를 읽지 못합니다. 이 기능의 핵심 시나리오인 F-SFL-02 · SFL-I-01 이 이 길에 걸려 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 1차 ❌(SQL 080 이 없을 때 fork 유일성) 해소 | spec 「fork 기능은 데이터베이스가 준비된 서버의 로컬 스킬 폴더에서만 켜진다」 ↔ design 결정 1 「켜고 끄기」 · 「장애」 | ✅ | — |
| A1-2 | proposal 과 스펙의 결과물 정의 | proposal 「결과물 참고」 · spec 「결과물은 허락할 때만」: 둘 다 「답의 앞부분 · 파일 카드 · 끝남/실패」 | ✅ | — |
| A1-3 | 공급자 모드에서 꺼지는 범위가 문서마다 다름 | spec 「fork 기능은 … 켜진다」: 꺼져도 「파일 단위 반영」은 반영 요청이 있는 변형에 그대로 쓴다. design 결정 1 · Risks: 공급자 모드는 「본판 병합이 고른 파일 반영을 건너뛰는 것」 때문에 끈다고 함 | ⚠️ | 공급자 모드에서 옛 후보를 일부만 반영하면 반영 요청이 OPEN 으로 남습니다. 그러면 본판이 가지 전체를 병합할 수 있습니다. 공급자 모드에서도 picks 를 허락하는지, 그때 반영 요청을 어떻게 두는지 한 줄로 맞추세요 |
| A1-4 | 그 밖의 흐름 · 결과 | 요구 1~7, 위임 판단 표 | ✅ | 같은 상황에 다른 결과를 내는 곳 없음 |
| A2-1 | 시나리오가 있는지 | 7개 요구 모두 있음(F-SFL-01~06 · SFL-U-01~16 · SFL-I-01 · SFL-E-01). 실패 · 멈춤(U-11), 인계(U-12), 카드 두 번(U-16), 「지금은 안 함」(U-15)이 더해짐 | ✅ | — |
| A2-2 | fork 를 쓰는 사이에 스킬을 쓸 수 없게 된 경우 | spec 요구 1 · 2: 스킬이 지워짐 · 비공개로 바뀜 · 작업자가 실행 권한을 잃음 · 퇴사했을 때 fork · 「내 fork 사용」 · 후보를 어떻게 하는지 없음(묻는 카드의 409 만 있음) | ⚠️ | 턴 안내에서 빼기 · 후보로 남기는지 닫는지를 정하고 시나리오 하나를 더하세요 |
| A2-3 | 후보가 없을 때 | spec 「개선 후보가 저절로 모인다」: 빈 목록일 때 무엇을 보이는지 없음 | ⚠️ | 화면 문구 한 줄(사소) |
| A3-1 | 실행 수 · 실패 수를 누가 보는지 | spec 「개선 후보」: 목록(실행 수 · 실패 수 포함)은 그 스킬 폴더를 볼 수 있는 사람 모두 봄. 회사 공유 스킬이면 runner = 회사 전체(`service.js` roleOf) | ⚠️ | 작업자의 실행 성패도 결과물의 일부로 볼 수 있습니다. 검토자 · 작업자만 보이게 할지, 위임 판단으로 까닭을 적을지 정하세요 |
| A3-2 | fork 실행 기록이 늘어남 | design 결정 3: 닫힐 때만 지움. 오래 열린 fork 는 턴마다 행이 계속 쌓이고, `maxRuns`(20)는 목록에만 걸림 | ⚠️ | fork 마다 보관할 행 수에 상한을 두세요(예: 최근 N건만 남김) |
| A3-3 | 무거운 자원 · 「준비 중」 | spec 요구 1: 「지금의 채팅 스킬 고치기 실행과 같은 길과 같은 상한, 새 무거운 자원 없음」 | ✅ | — |
| A3-4 | 설정 · 다국어 · 휴대폰 | 새 환경 변수 없음. 상한은 스킬 팩 rules.json. tasks 2.8(한영 사전 · 390 · 밤) | ✅ | — |
| A4-1 | 작업본 자리 규칙 | `variation-seats` 「변형의 작업본은 한 번에 한 곳에만 있다」 · 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」를 따름. fork 인계를 409 로 막는 것은 `template-folders` 「작업 공간은 인계하지 않는다(409)」와 같은 꼴 | ✅ | — |
| A4-2 | 내 PC 실행 · 노하우 | `local-agents` 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」(main) · 「로컬 실행에서 생긴 노하우는 서버로 모이고…」: 바꾸지 않고 「내 PC 노하우」로 보이기만 함 | ✅ | — |
| A4-3 | 고른 파일 커밋을 템플릿과 같이 씀 | `template-folders` 「원본에 반영 요청은 고른 템플릿 파일만 새 변형으로 보낸다」: 보통 파일(100644 · 100755)만 받고 링크 · 하위 저장소는 400(`tpl_not_plain`) ↔ 스킬의 picks 요구에는 이 규칙이 없음 | ⚠️ | 공용 함수를 뺄 때 템플릿의 계약을 지키고, 스킬 picks 에서 링크 · 하위 저장소를 어떻게 하는지 스펙에 적으세요 |
| A4-4 | `folder_read` 계약 | `folder-refs` 스펙의 `folder_read`(main 과 참조 자리 읽기) ↔ 이 change 의 `line: my-fork` 인자 더하기 | ✅ | 부딪치지 않음. MODIFIED 대상 없음 |
| A4-5 | 「포크」라는 낱말이 겹침 | `project-room` · `variation-seats` 「포크한 작업본도 자리가 하나이고…」 ↔ 「내 fork」 | ⚠️ | 위임 판단(띠의 설명 문구로 구분)에 적혀 있음. 화면 시험에서 확인하세요 |
| A5-1 | 열린 change edge-step-condition | 온톨로지 간선 · map 엔진 · sql/047. 같은 스펙 · 화면 · API 없음 | ✅ | — |
| A5-2 | 열린 PR #256(folder-as-skill) · #248 | proposal 「(확인)」 · design Risks에 적혀 있음 | ⚠️ | 먼저 병합된 쪽에 맞춰 다시 검증하세요 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | `folder_read` 로는 runner 가 스킬 폴더를 찾지 못함 | design 「재사용」 · 결정 2(「`line: "my-fork"` 만 더함」) ↔ `mcp/folders.js` readFolderFile → findFolder → `indexer.js` catalog → `service.js` readableFolderIds(`pro_folder_members` 에 있는 폴더만). 스킬 폴더의 구성원은 작성자뿐(`skills.js` ensureSkillFolder). 회사 공유 스킬의 runner · 담당자는 「폴더를 찾지 못했어요」를 받음 | ❌ | fork 읽기 길에서 폴더 찾기를 고치세요. 예: `line: my-fork` 이면 slug 로 폴더를 찾고 `S.access(slug, user, 'runner')` 와 「부른 사람의 fork 인가」로 확인합니다. 이것을 design 결정 2와 그림에 적고, SFL-I-01 에 「작성자가 아닌 runner」를 조건으로 넣으세요 |
| B1-2 | fork = 기존 변형 · 자리 · 일괄 반영 · 반영 요청 | `pro_folder_variations` · `seats.js` · `merge.js` start/choose/resolveWithAgent · `skills.js` requestMerge/afterMerge/canMerge 모두 있음. 프로젝트 포크와 키를 나눔(`merge.js:32` `source.fork` ↔ `source.skill_fork`) | ✅ | — |
| B1-3 | 고른 파일 커밋을 공용 함수로 뺌 | `templates.js` propose 의 임시 인덱스 방식을 뺌(두 번째 구현 아님) | ✅ | 템플릿 회귀(tasks 3.1) 유지 |
| B1-4 | 판정 모듈 · 스킬 팩 | `judge.js` · `skillPack.js` 재사용. 비슷한 `threadFolders.js` readFolderEdit(`folder-edit-request`)가 남음 | ⚠️ | Non-Goals 에 「후속에서 한 스킬로 묶는다」고 적혀 있음 |
| B1-5 | 프로젝트 포크 · 참고 허락을 쓰지 않은 까닭 | `projectForks.js` · `context/refer.js`: 「선택하지 않은 재사용」에 단위 차이가 적혀 있음 | ✅ | — |
| B2-1 | 작성자 본인 fork 의 자기 알림 | design 결정 5(`reviewer_id` 를 비움) ↔ `skills.js:203-212`(트리거가 있으면 reviewer 에게 본판이 알림) | ✅ | 1차 ⚠️ 해소 |
| B2-2 | 여러 대의 메인 합치기 · 겹침 알림 | `service.js:359` serial(프로세스 메모리) → design 결정 4: 조건부 `update-ref` + 조건부 DB 갱신으로 한 번만 | ✅ | — |
| B2-3 | 일부 반영 뒤 바뀐 파일 목록 | design 결정 5(세 점 차이 ∩ 지금 메인과 다른 것) | ✅ | 1차 B2-4 해소 |
| B2-4 | 일부 반영 뒤 상태 | `merge.js:84` 「머리 커밋이 아니면 통째 반영이 아님」 ↔ design 결정 6(ready 로 남음). `variation-seats` 「반영 대기」와 맞음 | ✅ | — |
| B3-1 | design 형식 | ADR 머리말 · Context · Goals · Decisions(고르지 않은 안) · classDiagram · sequenceDiagram(alt 실패 갈래) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과 | ✅ | — |
| B3-2 | 그림에 아직 없는 모듈 | config 「지금 코드에 있는 것만 그린다」 ↔ (새) 표시: `skillForks.js` · `skillMention.js` · `pickCommit.js` · `pro_skill_fork_runs` | ⚠️ | 구현 전 초안이라 (새)로 표시됨. tasks 4.1 에서 실제와 맞추세요 |
| B3-3 | 남는 낱말 · 정규식 관문(사람 말의 뜻) | `work.js:33-35,44` EDIT · EDIT_EN · folderMatch, `skills.js:180` privateSkillFor(「스킬\|skill」 · includes), `agent.js:1110` 스킬 만들기 정규식 | ⚠️ | Non-Goals 에 까닭과 함께 위임됨. 다만 결정 2는 privateSkillFor 의 낱말 비교 결과를 fork 안내에도 쓴다. 이렇게 쓰는 곳을 더 넓히지 않도록 후속 change 이름을 적으세요 |
| B3-4 | proposal 에 내부 함수명 | config rules.proposal(함수명 금지) ↔ proposal 「What Changes」의 「folderFor 의 정규식 관문」 | ⚠️ | 「채팅의 스킬 고치기 관문」처럼 동작으로 바꾸세요 |
| B3-5 | 이 change 의 코드에 새 정규식이 있는지 | design 결정 3(도구 이름 · 인자 = 구조 신호). 아직 구현 코드 없음 | ✅ | 구현 뒤 다시 Grep 하세요 |
| B3-6 | 서버의 권한 확인 · 여러 대 | 결정 5(use 403) · 6(canMerge 403 · 경로 400) · 7(부를 때마다 확인, 폴더 권한 (b)) · 8(카드 404/409, 역할 다시 확인). 상태는 DB · git, 메모리에는 캐시만 | ✅ | — |
| B4-1 | fork 실행 기록의 신호를 받을 수 있는지 | design 결정 3(`tool_start` 의 `line` 인자) ↔ `agent.js:2731,2794-2805` 는 `tool_start` 에서 도구 이름만 읽음. 인자가 스트림에 오는지 확인 못 함 | ⚠️ | 스트림에 인자가 없으면 MCP 쪽(`folder_read` 를 my-fork 로 부른 사람 · 대화)에서 기록하는 길을 고르지 않은 안과 함께 적으세요 |
| B4-2 | 요구와 설계의 대응 | 요구 1~7 ↔ 결정 1~8 · 시퀀스 그림 · tasks 2.1~2.8. 「메인으로 돌아가기」 API · 판정 끄기 · 카드 한 번만이 더해짐(1차 B4-1 · B4-2 해소) | ✅ | — |
| B4-3 | `maxForksInTurn` 이 판정 스킬 팩에 있음 | spec 요구 2 · design 결정 2: 판정 팩(`enabled:false` 로 끌 수 있음)에 턴 안내 상한이 같이 있음 | ⚠️ | 판정을 꺼도 이 상한은 쓰인다고 한 줄로 적으세요(사소) |

## 고칠 것
1. (B1-1) 턴이 fork 파일을 읽는 길(`folder_read` + `line: "my-fork"`)이 지금 폴더 찾기로는 막힙니다. 지금은 구성원(`pro_folder_members`)인 폴더만 찾기 때문에(`mcp/folders.js` findFolder → `indexer.js` catalog → `service.js` readableFolderIds), 회사 공유 스킬을 runner 로 쓰는 작업자와 담당자에게는 스킬 폴더가 보이지 않습니다. design 결정 2 · 재사용 표 · 그림에 스킬 폴더를 찾고 권한을 확인하는 방법을 적으세요. 예: slug 로 찾고 runner 이상인지와 「부른 사람의 fork 인가」를 확인합니다. 그리고 SFL-I-01 · F-SFL-02 가 「작성자가 아닌 runner」로 이 길을 검증하게 하세요.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-09 21:34 · 단계 all · 모델 opus · 177초 · docs=34ba47d5f0d4ca66 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
