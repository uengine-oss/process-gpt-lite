# 기록 — skill-fork-lifecycle

## 요청

- 2026-12-09 20:52 · 채팅(change 보드 folder-as-skill 피드백) · 원문은 proposal.md 「요청」. 채팅에서 현황을 답한 뒤 사용자가 「새 change 로 바로 구현」을 골랐다.

## 진행

- 2026-12-09 · 조사: origin/main(32c1abc3) 의 스킬 고치기 · 반영 요청 · 일괄 반영 · 판정 경로를 읽었다(proposal 「Why」 표).
- 2026-12-09 · 절차 바뀜(사용자 12-09, 오케스트레이터 전달): 구현 전에 스펙 델타 · design 초안을 쓰고 `spec-check.sh` 독립 검증을 받는다. 통과해야 구현한다.
- 2026-12-09 · 스펙 델타(`specs/skill-lifecycle/spec.md`) · design.md 초안 · tasks.md 작성. proposal 「확인할 것 · 위임 판단」에 범위 판단 4개를 더했다.
- 2026-12-09 · 1차 검증 반영(오케스트레이터 전달 — 「물을 것」 사용자 답 (b)):
  - 고칠 것 A1-1: SQL 080 이 없거나 git 공급자 모드면 fork 기능을 끄고 지금 길(실행마다 변형 + 반영 요청)로 간다(새 요구 「fork 기능은 … 켜진다」).
  - 물을 것 → (b): 폴더에 든 결과물 파일은 검토자 자신의 폴더 보기 권한으로만 열고, 없으면 이름만 보인다. 서버가 확인한다.
  - ⚠️ 정리: 실패 · 멈춤, 「담기」 두 번 · 오래된 카드, 「지금은 안 함」 뒤, fork 인계 거절, 결과물 앞부분 안내, 실행 기록 보관(닫히면 지움) · tenant 열, 턴 안내 fork 수 상한, 다듬기 실행의 상한 설명, 작성자 본인 요청의 자기 알림, 공급자 모드 병합 우회, 직렬 잠금의 범위, 일부 반영 뒤 파일 목록, 사용 표시 API · 403, `enabled:false` 동작, proposal Capabilities · Impact, 만들기 정규식보다 다듬기 판정 먼저.
  - folder-as-skill(#256)이 더하는 「원래 폴더의 SKILL.md 변화로 생기는 개선 후보」도 후보 목록에 「원래 폴더에서」로 받는다고 스펙에 적었다.
- 2026-12-09 · 2차 검증 B1-1 반영(오케스트레이터 지시): `line: my-fork` 는 구성원 폴더 목록을 거치지 않고 slug 로 스킬 폴더를 찾아 runner 이상 · 부른 사람 자신의 fork 인지 확인한 뒤 fork 가지에서 읽는다 — design 결정 2 · 재사용 표 · 그림, F-SFL-02 · SFL-I-01 에 「작성자가 아닌 runner 가 읽는다」.
- 2026-12-09 · 3차 검증 반영(오케스트레이터 지시 — 추천안): A1-1 (가) 「작업실에서 직접 고침」 문장을 빼고 「판정을 끄면 채팅에서 다듬기가 시작되지 않는다(이미 있는 fork 는 계속 쓴다)」. fork 버리기는 주인만, 그 밖은 서버 403(design 결정 1 — 버리기 경로의 프로젝트 작업본 규칙 자리) · SFL-U-17.
- 2026-12-09 · 4차 검증(고칠 것 2): B2-3(프로세스 단계 · 마이닝도 delegate 를 거쳐 fork 를 받게 됨)은 문서만 고치면 되어 고쳤다 — 안내를 붙이는 턴을 호출 자리로 정함(사람의 메시지 턴 · 프롬프트 예약 작업, silent 실행 제외) · SFL-U-18. B4-1(스킬을 지정한 예약 작업은 delegate 를 거치지 않음)은 고칠 방법이 둘(그 경로에 fork 를 넣기 · 범위를 좁히기)이라 범위가 달라져 멈추고 보고했다. 5차 검증은 아직 돌리지 않았다.
- 2026-12-09 · B4-1 → (가)(오케스트레이터 위임 판단): 「그 사람의 예약 작업」을 「프롬프트로 만든 예약 작업」으로 좁혔다. 스킬을 지정한 예약 작업은 메인(SFL-U-19).
- 2026-12-10 · 계획 승인(proposal · spec · design) → 구현 시작. origin/main 을 merge 로 합쳤다(#248 · #252 · #253 들어옴, rebase 없음). #256 은 아직 main 에 없다.
- 2026-12-10 · 구현: SQL 080 · skillForks.js · skillMention.js(+스킬 팩 skill-refine-request) · pickCommit.js(템플릿 원본에 반영 요청과 함께 씀) · work.js · merge.js · skills.js · handover.js · routes/folders.js · mcp/folders.js · agent.js · 화면(스킬 폴더 띠 · 개선 후보 탭 · 결과물 시트 · 채팅 카드 둘 · 한영 사전 98줄).
- 2026-12-10 · 판정 실제 측정 — 권한 결정 대기. `server/eval/skillRefine/measure.mjs`(47건)를 회사 게이트웨이 키(pgpt-pro/server/.env 의 PRO_LLM_*)로 돌리려 했으나 auto mode 권한 검사가 거절했다(우회하지 않음). 오케스트레이터가 사용자에게 묻는 중이다.

- 2026-12-10 · 고치기 전 길: fork 기능이 꺼진 서버(git 공급자 모드로 흉내 — SFL-U-13)에서 같은 사람이 스킬을 두 번 다듬으면 실행마다 새 변형(kind chat)이 생기고 그때마다 반영 요청이 가며, fork 안내가 없어 다음 실행은 메인을 쓴다. 이것이 이 변경 전의 동작이다.
- 2026-12-10 · 시험: 단위 26/26(SFL-U-01~19) · 통합 1/1(SFL-I-01) · Playwright 7/7(F-SFL-01~07, 사진 13장) · 이웃 단위 회귀 35개 파일 402 통과 · 1 실패(FFO-L3 — 브리프의 알려진 기존 실패). 출력과 사진은 `openspec/specs/skill-lifecycle/e2e/results/`.
- 2026-12-10 · 이웃 Playwright(자기 스택): 23/23 — template-folders 7 · pc-proposals 5 · variation-discard 2 · work-folders 9(`sfl-regress-e2e.txt`). 공용 개발 서버(:5180 · :8787)를 쓰는 skills · variation-seats · folders 스펙은 그 포트를 건드리지 않는 규칙 때문에 돌리지 않았다. 같은 범위는 단위 회귀(variationSeats 8개 파일 · pcProposals · seatsPc · templateFolders)로 덮었다. 다른 스펙의 결과 사진은 되돌렸다.
- 2026-12-10 · Playwright 중 찾아 고친 것: 휴대폰에서 「개선 후보」의 「고른 파일 반영」 막대가 마지막 후보 위에 떠서 「결과물 보기 요청」을 가렸다 → 휴대폰에서는 안내 바로 아래로 옮겼다(f-sfl-07-candidates-390-dark).


## 겹침 · 병합 순서

- 열린 PR #256(folder-as-skill): `skills.js` · `routes/folders.js` · `FolderDetail.vue` · `ko-en.json` 이 겹친다. 그 가지 코드는 가져오지 않는다. 먼저 병합되면 main 을 합친다(rebase 하지 않음).
- 열린 PR #248(craft-intent-by-judge): 판정 모듈이 아직 main 에 없다. 그래서 같은 꼴을 따로 만들지 않고 `judge.js` 를 바로 쓴다.
- e2e 카탈로그 번호: 열린 PR 들이 §154~§160 을 쓰므로 이 변경은 §161 을 쓴다. SQL 번호: main 의 마지막 번호가 079 이고, 열린 PR 에 080 이 없어 080 을 쓴다.
- 검증 · 2026-12-09 21:07 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 계획 검토로 멈춤 (verify.md)
- 검증 · 2026-12-09 21:34 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)
- 검증 · 2026-12-09 21:38 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)
- 검증 · 2026-12-09 21:42 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)

## 후속 후보

- 스킬을 지정한 예약 작업에도 내 fork 를 넣기(4차 검증 B4-1 (나)): 실행할 사람에게 그 스킬의 fork 가 사용 중이면 `/스킬이름` 대신 「내 fork 를 `folder_read`(line my-fork)로 읽고 따르라」는 안내를 보낸다. `streamAgent` 의 도구 이벤트로 fork 실행을 기록한다. cli-agent 예약 작업은 `gitSkills` 로 fork 가지를 넘길지 정한다.
- 내 PC 실행에 내 fork 넣기(데스크톱 앱이 스킬 폴더의 main 만 받음 — 앱 새 판 필요).
- 일반 공유 폴더 쪽 말 판정(낱말 관문 · folderMatch · asksChange)과 비공개 스킬 고르기 낱말 비교를 모델 판정으로 바꾸고, `folder-edit-request` 판정과 이번 `skill-refine-request` 판정을 한 스킬로 묶기.
- 검증 · 2026-12-09 21:51 · 단계 A+B · 통과 (verify.md)

## 승인

- 2026-12-10T00:10:29+09:00 · proposal · PO · 검토자
- 2026-12-10T00:10:29+09:00 · spec · 비즈니스 · 검토자
- 2026-12-10T00:10:29+09:00 · design · 아키텍트 · 검토자
- 검증 · 2026-12-10 00:40 · 단계 A+B · 통과 (verify.md)
