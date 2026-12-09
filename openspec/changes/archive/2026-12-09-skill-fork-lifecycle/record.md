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

- 2026-12-10 · 구현 뒤 검증(spec-check 6회차 통과 → 결과 절을 채운 뒤 7회차): 고칠 것 1 · 물을 것 1.
  - 고칠 것 B2-1(메인 합치기가 변형의 자리 임대를 거치지 않음)은 범위 · 권한 · 비용이 그대로라 고쳤다: 합치기를 변형의 디스크 임대(seats onDisk, DB) 안에서, 자리가 비어 있을 때만 한다. 시험 SFL-U-05b 를 더했다(단위 27/27). Playwright 7/7 다시 통과(한 번은 사진 찍는 사이 페이지가 다시 읽혀 F-SFL-04 가 흔들렸고, 다시 돌려 통과).
  - 물을 것(판정 실제 측정의 권한 · 비용)은 오케스트레이터가 사용자에게 묻고 있는 것과 같다 — 답을 기다린다.

- 측정 · 12-10 · 오케스트레이터 실행(사용자 허락) · 46/47 — 판정 평가 SFL-E-01(`server/eval/skillRefine/measure.mjs`, 47건 1회). 모델 frentis-ai-model. 종류별로 refine 10/10 · mention 7/8 · none 12/12 · similar 6/6 · mixed 8/8 · authoring-like 3/3. 다듬기를 놓친 것 0건, 관계없는 말을 다듬기로 본 것 0건. 지연은 가운데값 2,408 ms, 95번째 값 4,239 ms(두 단계를 합친 값). 결과는 `openspec/specs/skill-lifecycle/e2e/results/sfl-e-01-eval.txt` 에 있다.
  - 틀린 1건: m02 「회의록 정리 스킬이 매번 담당자를 빼먹네… 아무튼 오늘 회의록 정리해 줘」(기대 mention, 결과 none 0.72). 스킬을 어떻게 바꾸라는 말 없이 불만만 말한 문장이라, 언급인지 아닌지가 사람이 봐도 갈린다. 틀린 쪽은 「묻지 않음」이다. fork 가 생기거나 일이 다른 길로 새지 않고, 평소 처리만 된다. 그래서 판정 지시와 평가 세트는 고치지 않는다(다시 측정할 일 없음). 놓쳐도 그 사람은 「… 다듬어」라고 다시 말하면 된다.
  - 지연: 판정은 턴의 다른 읽기와 나란히 시작하고 `waitMs`(6초)까지만 기다린다. 95번째 값(4.2초)이 그 안에 든다.
- 2026-12-10 · origin/main 을 다시 합쳤다(#250 mining-admin-project-cases — CHANGELOG · 한영 사전 충돌은 main 의 사전 위에 이 change 의 항목을 다시 넣어 풀었다). 단위 27/27 다시 통과. 초안 PR uengine-oss/process-gpt-lite#258.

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
- 검증 · 2026-12-10 00:53 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 01:15 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 01:18 · 단계 A+B · 통과 (verify.md)

## 영상

- 구현 설명: https://youtu.be/ir9hOdgQHuY (3:08, 일부 공개) — 요청(사용자 원문 슬라이드) → 변경 전후 흐름(실행마다 새 변형 · 다음 실행은 메인 · 변형은 통째로만 반영 · 낱말 목록 검사) → 구성도(새로 만든 skillMention.js · skillForks.js · pickCommit.js · 스킬 팩 skill-refine-request, 새 테이블은 SQL 080 의 실행 기록 하나) → MCP folder_read(line my-fork) → 판단 순서(두 단계) → 내 fork 의 생애주기 → 새로 정한 사항 · 설계와 달라진 점 표(fork_busy 를 자리 인계보다 먼저 · 메인 병합은 디스크 임대 안에서 · 폴더 안의 결과물은 검토자 자신의 폴더 권한 적용 · 예약 작업은 프롬프트 예약만 · SQL 080 이 없으면 기능 비활성화) → 실제 화면(F-SFL 사진) → 시험 · 실행하지 않은 항목 → 맺음. 대역 없이 그림과 시험 사진만 사용했다.
- 데모: 제작하지 못했다 — 12-10 02:04~03:55 에 다섯 번 녹화했지만, 다섯 번 모두 공용 개발 DB(supabase-db :54322)가 복구 모드에 들어가 연결이 끊겼다(UTC 17:06 · 17:40 · 18:28 · 18:42 · 18:55). 첫 시도는 초기 견적(812원) → 다듬기 → 「내 fork 에 담았어요」 → 같은 견적이 fork 를 따라 1,000원(folder_read line my-fork · fork 실행 done)으로 바뀌는 단계까지 진행됐다. 2~5번째 시도는 다듬기 요청을 보낸 뒤 서버가 응답하지 못했다. 같은 코드의 Playwright F-SFL-01~07 은 00:40~01:15 에 통과했고, 첫 시도 전 6시간 동안 복구 모드는 없었다. 녹화 당시 이 맥은 부하 평균 100~280(Docker VM CPU 800% 이상), 데이터 디스크 사용률 100%(남은 공간 11.7 GiB)였다. DB 로그에 원인을 나타내는 항목이 없어 원인은 확인하지 못했다 — 제품 결함으로 단정하지 않는다. 데모에 쓰려던 대역은 모델 · deepagents(시험 F-SFL 과 같은 규칙)이고, 판정에 사용하는 실제 모델의 정확도는 SFL-E-01 46/47 이다.
- 원본 폴더: `pgpt-pro/demo/explain/`(slug `skill-fork`, 업로드 폴더 `pgpt-pro/demo/product/skill-fork-explain-ko/`) · 데모 스크립트 `pgpt-pro/demo/product/skill-fork-demo-ko/`(record.mjs · sections.json · cut.json · upload.json · cleanup.mjs · NOTES.md — 다시 녹화할 때 사용한다)
- 시험 사진: `openspec/specs/skill-lifecycle/e2e/results/f-sfl-*.png` 13장(설명 영상에 담긴 실제 화면). 이번에는 Playwright 를 다시 실행하지 않았다. 녹화 중 검증 항목은 첫 시도에서 3개가 통과했다(초기 견적 812원 · fork 생성과 메인 유지 · fork 를 따른 견적 1,000원 + folder_read my-fork + 실행 기록 done).
- 데모 계정 `pro-rt-skill-fork-a|b@uengine.org` 과 회사 `skill-fork-demo` 의 행은 시도마다 삭제했다(남은 행 0).

- 제작 파일 삭제 · 2026-12-10 03:59 · 지운 곳 10곳 · 약 68MB
  - 지운 곳(구현 설명 `skill-fork`): `pgpt-pro/demo/explain/` 의 `diagrams/skill-fork-*.html` 4개 · `extra/skill-fork-*.png` 11개 · `narration/skill-fork/` · `preview/skill-fork/` · `out/00-skill-fork.*` 4개 · `scripts/skill-fork.json`, 업로드 폴더 `demo/product/skill-fork-explain-ko/`, `chapters/capture/yt/product-skill-fork-explain-ko-*.png` 3개(업로드 단계 사진), 데모 녹화 실패 판의 `demo/product/skill-fork-demo-ko/rec/`, scratchpad 의 실패 판 기록 · 확인용 프레임 · 나레이션 초안. 녹화용 빌드 `sfl-rec-dist` 와 폴더 사본 `sfl-rec-root-*` 는 녹화 스크립트가 판마다 지웠다. 설명 영상은 올린 뒤 oEmbed 200 으로 열리는 것을 확인했다.
  - 남긴 것: 데모는 아직 올리지 못해, 녹화 스크립트(`demo/product/skill-fork-demo-ko/` 의 record.mjs · sections.json · cut.json · upload.json · cleanup.mjs · NOTES.md)를 다시 찍을 때 쓰도록 남겼다. git 이 추적하는 시험 사진과 공용 도구(explain.py · lib/)는 건드리지 않았다.

- 데모 영상 — 12-10 공용 개발 DB 재시작(맥 부하 · 디스크 가득)으로 못 만듦, 디스크 · 부하가 정상이 되면 남긴 스크립트로 다시 찍음(사용자 결정 12-10: 검수 요청은 지금, 데모는 나중에)

## 영상 요청

- 영상 · 2026-12-10 03:57 · 못 만듦 · 데모만 못 만듦 — 녹화 5번 모두 공용 개발 DB(supabase-db)가 복구 모드에 들어가 끊김(원인 미확인, 부하 100~280 · 디스크 100%). 구현 설명은 올림(ir9hOdgQHuY). 데모 스크립트는 pgpt-pro/demo/product/skill-fork-demo-ko 에 남김

## 검수 요청

- 검수 요청 · 2026-12-10 06:39
