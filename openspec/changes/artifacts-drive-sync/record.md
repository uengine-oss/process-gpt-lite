# 기록 — artifacts-drive-sync

## 요청

- 2026-12-10 10:28 · 채팅 · 원문은 proposal.md 「요청」. 바로 앞 요청 `artifacts-download-all`(산출물 zip 내려받기)과 함께 나왔다.

## 사람이 확인할 것

- 진짜 구글 계정 점검(design 「확인 못 한 것」): 공유 드라이브로 옮긴 폴더에 계속 쓰기, 올린 파일의 MD5, 옛 연결의 범위 추가 뒤 동작.

## 겹침 · 병합 순서

- `artifacts-download-all`(작업 트리 `process-gpt-lite-artifacts-download-all`, 초안 전): 같은 산출물 상자 머리(`ArtifactStack.vue` · `ArtifactList.vue`). 그 가지는 가져오지 않는다. 늦게 병합하는 쪽이 머리 배치를 맞춘다.
- `delete-intent-approve-once`(검수 중 #261): SQL 081 을 쓴다. `handover-intent`(#265)가 main 에 병합되며 082 를 차지했고, 084 는 `away-auto-reply` 가 쓴다 → 이 change 는 083.
- e2e/README 절 번호: 다른 작업 트리가 163~166 을 쓴다. 구현 때 빈 번호를 다시 확인한다.

## 진행

- 2026-12-10 · 조사: origin/main(aea5e41f)의 사람별 Google 연결과 범위(`drive.file` 이미 기본 · 옛 연결은 「Drive 에 올리기 허용」), 드라이브 호출(올리기 · 폴더 · 목록 — 내용 바꾸기 · 휴지통 · MD5 없음), 본판 회사 드라이브 연결(읽기만), 프로젝트 전용 폴더(git · 서버 디스크), 산출물 목록(카드), GitHub 동기화(등록한 사람 · 일정 없음), 정기 작업 틀(every + advisory lock), 폴더 · 프로젝트 휴지통, 지우기 원칙(처음 한 번 묻기)을 읽었다(design 「Context」).
- 2026-12-10 · 초안: 새 능력 `project-drive-sync` 스펙, MODIFIED `chat-artifacts` · `project-room`, design.md(결정 13 · 그림 · 여러 대 · 확인 못 한 것 · 사용자가 정할 것 4), tasks.md, proposal 의 Capabilities · Impact · 범위 밖 · 위임 판단.
- 검증 · 2026-12-10 10:47 · 단계 A+B · 고칠 것 1 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 1차 검증의 ❌ A1-2(여러 서버 이어 맞추기를 무조건 약속)를 스스로 고침: 요구 본문에 「지금은 폴더 저장소를 보는 한 대만 · 공유 저장소로 옮기면 여러 대」를 적고 DS-I-08 전제를 「같은 저장소를 보는 서버」로 바꿨다. 문서만 고쳤고 범위 · 권한 · 비용은 그대로다. 같은 차례에 ⚠️(계정 주소는 켠 사람에게만 · 열기는 동기화 파일 행의 경로만 · 템플릿 프로젝트 제외 · `PRO_DRIVE_SYNC=off` 와 구글 하루 한도 · Home 카드 ✕ · 대조 실패 다시 하기와 알림 · 아카이브 뒤 드라이브 폴더가 사라짐 · 휴지통 동안 시계 멈춤 · 되살리기 범위와 구글 형식 변환 · 말로 시작한 되살리기 실패 · 주소마다 권한 · 기존 집기 틀과 `openDriveOutput` 재사용 · 폴더 휴지통 회귀)를 정리했다.
- 2026-12-10 · 검증 「물을 것」 1 의 보기 (다)(개인 Gmail 이면 아카이브 막기)를 Q1 추천안에 합쳤다: 아카이브는 회사 Workspace 계정(구글 사용자 정보의 회사 도메인 `hd`)으로 켠 동기화에서만(DS-I-18). 사용자 답을 받으면 확정한다.
- 검증 · 2026-12-10 10:52 · 단계 A+B · 고칠 것 1 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 2차 검증의 새 ❌ A1-3(스펙 「범위는 drive.file 만」 ↔ 되살리기 · 대조가 drive.readonly 로 읽음)을 스스로 고침: 「쓰기는 drive.file, 읽기는 drive.file + 기본 범위의 drive.readonly」로 적고, drive.readonly 가 없는 연결의 되살리기(Lite 가 만든 파일만 · 알림) 시나리오를 DS-I-15 에 더했다. 문서만 고쳤고 범위 · 권한 · 비용은 그대로다(새 범위 없음).
- 검증 · 2026-12-10 11:07 · 단계 A+B · 고칠 것 2 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 3차 검증의 새 ❌ 둘을 스스로 고침: A1-2 되살린 뒤 「드라이브에서 온 파일」(사람이 넣은 것 · 구글 형식)은 Lite 가 바꾸거나 휴지통에 보내지 않고, 바뀌거나 변환된 것은 Lite 사본으로 새로 올림(DS-I-19, design 결정 11). A2-2 아카이브 표시 트랜잭션에서 대조한 커밋 = 지금 main · 새 메시지 없음 · 바쁘지 않음을 다시 확인하고 어긋나면 미룸(DS-I-20, design 결정 9). 문서만 고쳤고 범위 · 권한 · 비용은 그대로다.
- 검증 · 2026-12-10 12:48 · 단계 A+B · 고칠 것 1 · 물을 것 2 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 4차 검증의 새 ❌ A2-2(아카이브 뒤 예약 실행이 되살리기 없이 턴을 돌 수 있음)를 스스로 고침: 보기 (가) — 예약 실행 등 서버가 시작하는 턴도 먼저 되살리고, 실패하면 그 실행을 실패로 남김(DS-I-21, design 결정 11). 이미 위임 판단인 「말을 보내면 되살림」과 같은 규칙이라 범위 · 권한 · 비용은 그대로다. 이 고침은 아직 다시 검증하지 않았다(사용자 답을 반영한 뒤 함께 돌린다).
- 2026-12-10 · 구현 전 멈춤: 사용자가 정할 것 Q1~Q4 를 오케스트레이터에게 보고. 답을 받기 전에는 구현하지 않는다.
- 2026-12-10 · 사용자 결정(오케스트레이터가 채팅에서 물어 전달 — 사용자가 고른 보기이고 사용자 원문은 아님): Q1 가(켠 사람의 내 드라이브, 아카이브는 회사 Workspace 계정일 때만 · 개인 Gmail 이면 동기화만) · Q2 가(서버 → 드라이브 한 방향) · Q3 가(켤 때 한 번 허락 → 30일 변화 없음 · 열린 작업 없음 → 7일 전 알림(미루기) → 크기 · MD5 대조가 맞을 때만 아카이브, 30일 유예 뒤 서버 삭제, 되살리기 · 방에 말하면 자동 되살림) · Q4 가(60분). design 「사용자 결정」 · 결정 2 · 3 · 6 · 8, proposal 위임 판단 줄에 반영. 오케스트레이터 지시: 맥 과부하라 무거운 시험은 한 번에 하나씩, artifacts-download-all 이 병합 전이면 tasks 6.5 는 미룸.
- 검증 · 2026-12-10 13:06 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 5차 검증(사용자 결정 반영본)의 ❌ A1-3(영구 삭제 직전 확인의 결과가 정해지지 않음)을 스스로 고침: 직전 대조(폴더 · 모든 파일 · 크기 · MD5)가 다르거나 하지 못하면 지우지 않고 다음 차례에 다시, 까닭이 바뀔 때만 알림(DS-I-22). 같은 차례에 구현 조사로 정한 것: Home 카드는 시트로 연결(미루기 · 지금 아카이브는 시트), 「다시 시도」는 되살린 뒤 이어서 말하라고 알림, 카드 사본은 그 방이 가리키는 것만 지움(dropStored exceptThread) · 채팅에서 정리한 카드는 사본 되찾기, 드라이브에서 지운 파일의 카드 문구(chat-artifacts). 문서만 고쳤다.
- 검증 · 2026-12-10 13:10 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 6차 검증의 ❌ 둘을 고침(구현과 함께): A1 영구 삭제는 드라이브 사본에 있는 경로의 카드 사본만 지우고 아카이브 전에 지워진 파일의 카드 사본은 남김(카드는 만든 때의 내용을 엶) · A2 영구 삭제도 동기화 행 임대를 잡고(purging) 되살리기 · 턴은 그 임대를 기다림(DS-I-23). 범위 · 권한 · 비용은 그대로다.
- 검증 · 2026-12-10 13:21 · 단계 A+B · 고칠 것 5 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 구현: SQL 083(처음엔 082 로 만들었다가 번호를 옮김 — 개발 DB 에 두 번 적용 · verify), `server/lib/driveSync.js` · `driveSyncWorker.js` · `routes/driveSync.js`, `google.js`(내용 바꾸기 · 메타 · 목록 · 휴지통 · 바이트 · 사용자 정보 hd · 변환표 하나), `driveOutputs.js` 는 `driveBytes` 를 씀, `mail.js` 토큰 오류에 code, `folders/trash.js` `dropStored(except)`, 턴 · 포크 · 카드 열기의 아카이브 갈래, 화면 `DriveSyncBand.vue`(상자 · 오른쪽 목록) · 되받기 실패 칩 · 한영 사전, 가짜 구글 드라이브 대역, 설정 11개 문서.
- 2026-12-10 · 7차 검증(구현 일부를 본 것)의 ❌ 다섯을 구현과 문서로 고침: 드라이브 받기 길 하나(`driveBytes` — `openDriveOutput` 도 씀) · 오류 문구 정규식 대신 code · 설정 값 문서 · 되살리기 묶음(20개 · 60MB, 묶음마다 커밋)과 턴의 되살리기가 회사 줄을 서지 않는다는 것 · 열어 본 비공개 사본 정리(24시간 · 되살리면 모두).
- 2026-12-10 · 시험: 단위 `driveSync.test.js` 7/7, 통합 `driveSync.integration.test.js` 5/5(DS-I-01~23 — 개발 DB · 진짜 git · 가짜 구글), 이웃 시험 driveWrite · google · driveSearch 29/29 · meetingTeamFixes 7/7.
- 검증 · 2026-12-10 13:36 · 단계 A+B · 통과 (verify.md)
- 2026-12-10 · 화면 시험 F-ADS-01~07 6/6(자체 스택 · 가짜 구글, 사진 `openspec/specs/project-drive-sync/e2e/results/` 11장 — 직접 열어 봄: 영어 시트의 「Folders」 → 「Drive folder」, 「Archived on …」 → 「Will be archived on …」 를 고침). 이웃 회귀 folderTrash 28/28 · projectForks · projectFolder · roomTrash 29/29.
- 2026-12-10 · SQL 번호 옮김(오케스트레이터 지시): `handover-intent`(#265)가 main 에 병합되며 `082_handover_intents.sql` 을 차지해, 이 change 의 `082_drive_sync.sql` 을 `083_drive_sync.sql` 로 옮겼다(verify · deploy.json · design · tasks · proposal · CHANGELOG · 설치 문서 · 코드 주석 · 단위 시험). 084 는 `away-auto-reply` 가 쓴다. origin/main 을 합쳤다(rebase 없음).

## 영상

- 데모(대역 — 구글 드라이브는 가짜 구글의 드라이브 대역이고 그 폴더 내용을 작은 시연용 화면으로 보여 줌, 모델 · 에이전트(deepagents)도 대역. Lite 서버 · 화면 · 일꾼 · 개발 DB · git · 저장소는 실제. 아카이브 유예 기간은 시연을 위해 바로 지나가게 함): https://youtu.be/K_pbybt5XVI (1:45, 일부 공개). 정하윤(가상)이 「가나정밀 설비 제안」에서 「구글 드라이브와 동기화」를 켜면 드라이브에 같은 경로의 파일 셋이 생긴다. 회의록이 들어오자 띠가 「드라이브보다 앞선 파일 1개」를 보이고, 「지금 동기화」로 맞춘다. 「지금 아카이브」 확인 창 → 「아카이브됨 · 드라이브 사본으로 열어요」, 표지 카드는 드라이브 사본(비공개 주소)으로 열린다. 서버 사본을 지운 뒤 말을 보내면 「드라이브에서 산출물을 되받는 중이에요」 다음에 답이 온다.
  - 장면 사진: `openspec/specs/project-drive-sync/e2e/results/artifacts-drive-sync-demo-ko-frame-01~06.webp`(01 켠 뒤 · 02 앞선 파일 1개 · 03 확인 창 · 04 아카이브됨 · 05 드라이브 사본으로 연 표지 · 06 되받은 뒤 답)
  - 데모 계정 `pro-rt-drive-sync-a@uengine.org` · `-b@uengine.org`와 회사 `drive-sync-demo`의 행은 녹화 뒤 삭제했다.
- 구현 설명: https://youtu.be/v4ZHLnmBi6A (3:17, 일부 공개) — 요청, 사용자가 고른 네 가지, 구성 · 흐름(그림 두 장), 독립 검증에서 고친 것 · 새로 정한 것, 저장 모양(SQL 082), 실제 화면(F-ADS 사진), 시험 결과와 시험하지 않은 것, 맺음. 대역 없음(그림 · 시험 사진만). 영상의 「저장되는 모양」 장면에는 「SQL 082」로 나오지만, 뒤에 번호를 083 으로 옮겼다(아래 진행).
- 제작 파일 삭제 · 2026-12-10 13:46 · 지운 곳 8곳 · 약 101MB — `pgpt-pro/demo/product/artifacts-drive-sync-demo-ko/` · `artifacts-drive-sync-explain-ko/`, `pgpt-pro/demo/explain/`의 `diagrams/artifacts-drive-sync-ko-*.html` · `extra/artifacts-drive-sync-ko-*.png` · `narration/artifacts-drive-sync-ko/` · `preview/artifacts-drive-sync-ko/` · `out/00-artifacts-drive-sync-ko.*` · `scripts/artifacts-drive-sync-ko.json`. 업로드 뒤 두 링크 모두 oEmbed 200 을 확인했다. git 이 추적하는 시험 사진 · 장면 · 기록은 남겼다.

## PR

- 초안 PR [#268](https://github.com/uengine-oss/process-gpt-lite/pull/268) — 영상 · 기록을 push 한 뒤 검수 요청
- 검증 · 2026-12-10 13:46 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-10 13:48
