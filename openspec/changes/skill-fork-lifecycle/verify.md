# 검증 — skill-fork-lifecycle (2026-12-10 00:53 · 단계 A+B)

## 요약
proposal · 스펙 델타(skill-lifecycle, ADDED 7개 요구) · design · tasks를 읽고, 관련 기존 스펙(variation-seats · local-agents · template-folders)과 구현 코드(`skillForks.js` · `skillMention.js` · `work.js` · `agent.js` · `routes/folders.js` · `mcp/folders.js`)를 맞대 봤습니다. 요구 사이의 모순은 없고, 기존 모듈 재사용과 모델 판정 전환도 원칙에 맞습니다.

가장 큰 지적은 메인을 fork에 합치는 코드(`syncMain`)입니다. 이 코드는 변형 작업본의 DB 임대를 잡지 않습니다. 기대는 것은 서버 메모리 잠금(`S.serial`)과, 미리 읽어 둔 변형 행의 작업본 자리 값뿐입니다. 그래서 서버가 여러 대일 때 다른 서버의 다듬기 실행이 같은 fork 가지를 펼친 사이에 그 가지를 옮길 수 있습니다. 이는 variation-seats 계약에 어긋납니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 요구끼리 모순 없음 | spec 「내 fork 에 이어서 담는다」(동시에 만들어도 하나 · 앞 실행이 도는 중이면 409 알림) ↔ 「메인이 바뀌면 합친다」(실행 중이면 끝난 뒤) ↔ 「파일 단위 반영」(작업본이 돌아온 뒤). 서로 맞음 | ✅ | — |
| A1-2 | proposal ↔ 델타 일치 | proposal 「What Changes」 · 「위임 판단」(예약 작업 · 내 PC · 판정을 끈 회사)이 스펙의 SFL-U-18 · U-19 · 「모델이 판단한다」와 같은 말을 함 | ✅ | — |
| A1-3 | 공급자 모드에서의 후보 · 고른 파일 반영 | spec 「fork 기능은 … 켜진다」: 꺼져도 「개선 후보 목록 · 파일 단위 반영 · 결과물 허락은 그대로」. design 결정 1: 공급자 모드에서는 process-gpt 쪽 병합 경로가 가지를 다룸 | ⚠️ | 공급자 모드에서도 `picks` 반영이 Lite 폴더 git으로 도는지, 아니면 막는지 스펙에 한 줄 적기 |
| A2-1 | 시나리오 · 실패 흐름 | 실패 · 멈춤(U-11), 동시(U-02 · U-03), 두 번 답하기(U-16), 권한 없음(U-08 · U-09 · U-17), 빈 변경(U-01), SQL 없음(U-13)이 모두 있음 | ✅ | — |
| A2-2 | 스킬이 사라지거나 권한을 잃은 뒤의 fork | spec에서 「스킬이 지금 쓸 수 없음」은 묻는 카드(409 `skill_gone`)에만 있음. 다음 경우의 동작이 없음: 스킬 폴더가 휴지통에 감, 스킬이 비공개로 바뀜, 주인이 실행 권한을 잃음(fork 사용 표시 · 후보 · 실행 기록은 어떻게 되나) | ⚠️ | 「스킬을 쓸 수 없게 되면 턴 안내를 멈추고, 후보는 …」 시나리오 한 줄 더하기 |
| A3-1 | 판정 대기로 늦어지는 턴 | `skillMention.js` 기본값은 `waitMs` 6000, 단계마다 `timeoutMs` 4000 × 최대 2단계. 해당 조건의 채팅 말은 모두 최대 6초까지 라우팅 전에 기다림. 2단계가 대기 상한에 잘릴 수 있음 | ⚠️ | 스펙이나 design에 대기 상한의 기본값과 그 관계(2×timeout > waitMs일 때의 동작)를 적고, SFL-E-01 지연 결과로 기본값을 확인하기 |
| A3-2 | 오래 버려진 fork 정리 | spec 「개선 후보」: 버리기는 주인만, 「반영하지 않을 후보는 그대로 두면 된다」. 실행 기록은 열린 fork 수에 따라 늘어나는데, 열린 fork에는 기한이나 상한이 없음 | ⚠️ | 오래 쓰지 않은 fork의 보관 기간이나 정리를 후속 후보로 적기 |
| A3-3 | 권한 · 개인정보 · 휴대폰 | 결과물은 허락 + 검토자 + 서버 403(U-09), 폴더 권한은 넓히지 않음(U-14), 비공개 카드는 뺌, 390 · 밤 테마(F-SFL-07), ko/en 알림 문구(`skillForks.js:192`) | ✅ | — |
| A4-1 | variation-seats 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」 | 스펙 「파일 단위 반영」이 이 요구를 인용하고 따름 | ✅ | — |
| A4-2 | variation-seats 「변형의 「버리기」는 그 변형만 버린다」 | 기존 요구는 누가 버릴 수 있는지를 정하지 않음. 이번 change가 같은 경로(`POST …/variations/:vid/discard`)에 「fork는 주인만, 아니면 403」을 더함. Modified 없이 ADDED로만 둠 | ⚠️ | proposal 「Modified Capabilities」에 「variation-seats의 버리기 경로에 fork 예외가 붙음」을 적거나, variation-seats에 MODIFIED 델타 두기 |
| A4-3 | local-agents 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」 · template-folders 「원본에 반영 요청은 고른 템플릿 파일만 새 변형으로 보낸다」 | 둘 다 실제로 있는 요구. 이번 change는 내 PC를 메인 그대로 두고, 고른 파일 커밋을 공용 함수로 나눠 같이 씀. 계약 변화 없음 | ✅ | — |
| A5-1 | 열린 change와 겹침 | edge-step-condition은 간선 조건 · 단계 분류 · `pro_edge_conditions`를 다룸. 스킬 · 폴더 · 채팅 판정과 겹치지 않음. 열린 PR #256 · #248과의 겹침은 proposal 「확인」에 적혀 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 새 저장소를 만들지 않고 다시 씀 | 변형(`pro_folder_variations`) · 자리(`seats.js`) · 반영 요청(`resource_pull_requests`) · 일괄 반영(`merge.js`) · `folder_read` · `judge.js` · 스킬 팩. 고른 파일 커밋은 `templates.js`에서 `pickCommit.js`로 빼서 같이 씀 | ✅ | — |
| B1-2 | 비슷한 판정이 두 개 | 일반 폴더의 「고치는 일인가」(`threadFolders.js` readFolderEdit, 스킬 `folder-edit-request`)와 새 `skill-refine-request`. design Non-Goals에 「후속 change에서 한 스킬로 묶는다」고 위임 판단으로 적혀 있음 | ⚠️ | 후속 후보 목록(record.md)에 남아 있는지만 확인 |
| B1-3 | #248 상태 설명이 실제 코드와 다름 | design Risks: 「PR #248의 판정 모듈은 아직 main에 없어 `judge.js`를 바로 쓴다」. 하지만 `agent.js:47`이 이미 `craftIntent.js`를 import하고 `agent.js:1114`에 「change craft-intent-by-judge」가 있음 | ⚠️ | design 문장을 지금 상태(같은 `judge.js`를 씀)로 고치기 |
| B2-1 | 메인을 fork에 합칠 때 작업본 자리 · 임대를 거치지 않음 | `skillForks.js:169` `if (v.worktree_path)`는 미리 읽은 행 값만 봄. `:178` `S.serial`은 서버 메모리 잠금임. `:202` 조건부 `update-ref`는 「가지가 움직였나」만 막고, 다른 서버가 같은 머리로 작업본을 막 펼친 경우는 막지 못함. 이때 작업본 아래에서 가지가 옮겨져, 실행 끝의 커밋이 메인에서 합친 내용을 되돌릴 수 있음. variation-seats 「변형의 작업본은 한 번에 한 곳에만 있다」(디스크 작업은 여러 서버에 걸쳐서도 변형마다 하나씩, DB 임대)와 config 원칙(한 프로세스 메모리에 기대지 않음)에 어긋남 | ❌ | 합치기를 그 변형의 자리 임대 안에서 하기. 자리 행이 「보관 중」인지 임대를 쥔 채로 확인한 뒤 `update-ref`. 또는 자리 행에 조건을 건 DB 갱신으로 순서를 지킴. 이 경쟁을 재현하는 단위 시험 하나 더하기 |
| B2-2 | 프로젝트 포크 표시와 겹치지 않음 | design 「선택하지 않은 재사용」: 스킬 fork는 `source.skill_fork`, 프로젝트 포크는 `source.fork`. 인계 거절은 `handover.js`의 Q14와 같은 자리 | ✅ | — |
| B3-1 | 새 판정 코드에 낱말 · 정규식이 없음 | `skillMention.js` 전체: 뜻은 `judge.js` 확률과 스킬 팩 문턱으로만 정함. `agent.js:1120-1140`은 판정 결과로 갈림. fork가 켜지면 `folderFor(…, {skills:false})`(`agent.js:1172`)라 스킬 낱말 관문을 건너뜀 | ✅ | — |
| B3-2 | 남은 정규식 관문 | 두 곳에 남아 있음. 모두 proposal · design에 범위와 까닭이 위임 판단으로 적혀 있음 | ⚠️ | 후속 change로 꼭 잡기 |
| | | · `work.js:35-37,52-54` `EDIT`/`EDIT_EN` · `/스킬\|skill/` — fork가 꺼진 서버 · 일반 폴더 | | |
| | | · `agent.js:1145` 스킬 만들기 정규식 — PR #6 | | |
| B3-3 | design 형식 · 설정 · 권한 | classDiagram · sequenceDiagram(실패 · 다른 길 포함) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 절이 있음. 새 환경 변수 없음. 모든 경로가 서버에서 403/400을 확인함(`routes/folders.js:271-282`, `skillOf(req, 'runner')`) | ✅ | — |
| B3-4 | ADR 머리말 빈칸 | design 머리말 「결정 기록: D-1209-NN」의 번호가 비어 있음 | ⚠️ | 아카이브할 때 번호 채우기 |
| B4-1 | 묻는 카드 답 경로가 두 가지로 적힘 | design 결정 8에 `POST /api/skills/fork-ask/:messageId`와 `POST /api/folders/skills/fork-ask/:messageId`가 함께 나옴. 코드는 `routes/folders.js:130` `/folders/skills/fork-ask/:mid` | ⚠️ | design의 앞 경로를 뒤 경로로 고치기 |
| B4-2 | 「모델이 판단한다」의 평가 측정이 아직 안 됨 | 스펙 SFL-E-01은 「정확도 · 지연을 변경 기록에 남긴다」(SHALL). tasks 3.3은 미완(「권한 결정 대기」), design 「결과」도 「실제 모델로 재는 일은 권한 결정을 기다린다」 | ⚠️ | 측정 뒤 record.md에 결과를 적고 3.3을 닫기(아래 「물을 것」) |
| B4-3 | 요구 ↔ 설계 대응 | 7개 요구가 각각 결정 1~8과 대응함: fork 하나, 턴 안내 · `folder_read line my-fork`, 실행 기록, 메인 합치기, 후보, `picks`, 결과물 허락, 판정. 설계에만 있고 요구에 없는 일은 없음 | ✅ | — |

## 고칠 것
1. **B2-1** — `syncMain`이 fork 가지를 옮길 때 그 변형의 자리 임대를 거치지 않습니다. 기대는 것은 서버 메모리 잠금과 미리 읽은 작업본 자리 값뿐입니다. 그래서 서버 여러 대에서는 다른 서버의 다듬기 작업본 아래에서 가지가 바뀌어, 메인에서 합친 내용이 실행 끝의 커밋으로 되돌려질 수 있습니다. 이는 variation-seats 「변형의 작업본은 한 번에 한 곳에만 있다」와 어긋납니다. 고칠 방법: 합치기를 자리 임대 안에서 하거나 자리 행 조건으로 막고, 경쟁 시험을 더합니다.

## 사람에게 물을 것
1. **판정 평가(SFL-E-01)를 실제 모델로 돌리는 권한 · 비용** — 스펙은 정확도 · 지연 측정을 요구합니다(SHALL). 하지만 회사 게이트웨이 키 읽기가 거절되어 tasks 3.3이 멈춰 있습니다. 고를 수 있는 안은 셋입니다.
   - (가) 평가용 키 · 비용을 허락하고 병합 전에 측정합니다.
   - (나) 측정 전에 병합하되, 스킬 팩 기본값을 `enabled: false`로 두고 측정한 뒤에 켭니다.
   - (다) 측정은 병합 뒤 후속으로 미루고, 스펙의 SFL-E-01을 「병합 뒤 측정」으로 고칩니다.

판정: 고칠 것 1 · 물을 것 1

<!-- spec-check · 2026-12-10 00:53 · 단계 all · 모델 opus · 136초 · docs=8c14bd07cd745f8c · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
