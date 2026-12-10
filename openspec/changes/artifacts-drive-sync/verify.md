# 검증 — artifacts-drive-sync (2026-12-10 13:46 · 단계 A+B)

## 요약
proposal, 스펙 델타 3개(새 능력 `project-drive-sync`, MODIFIED `project-room` · `chat-artifacts`), design, tasks를 읽었습니다. 관련 기존 스펙(`google-connect` · `file-download` · `project-thread-delete`)과 바뀐 코드(`server/lib/driveSync.js` · `driveSyncWorker.js` · `routes/driveSync.js` · `google.js` · `driveOutputs.js`, 설정 문서)도 함께 대조했습니다. 요구끼리의 모순, 기존 스펙과의 충돌, 원칙 위반은 찾지 못했습니다. 다만 문서 몇 곳이 구현과 어긋나 있습니다. design 결정 11 안의 앞뒤 문장, proposal의 API 목록, tasks의 설정 개수와 체크 상태가 그렇습니다. 모두 ⚠️ 수준입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타의 일치 | proposal 「확인할 것 · 위임 판단」의 Q1~Q4와 위임 판단이 스펙 「…동기화를 켠다」 · 「…한 방향이고…」 · 「…미리 알린 뒤 아카이브한다」 · 「…되살린다」에 그대로 옮겨져 있음 | ✅ | — |
| A1-2 | 「되살리는 경우는 둘이다」인데 실제 목록은 셋(주인 단추 · 말/포크 · 예약 실행) | `project-drive-sync` 「아카이브한 프로젝트를 되살린다」 첫 문단 | ⚠️ | 「셋이다」로 고치기 |
| A1-3 | 권한 표와 개별 요구의 일치 | 「일정에 따라…」의 주인만 / 프로젝트의 사람 / 그 밖 404, 「동기화를 끄고…」의 `archived` 409 | ✅ | — |
| A2-1 | 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시에 · 취소 흐름 | DS-I-01~23: 연결 · 범위 없음, 계정 다름, 하루 한도, 50MB, 폴더가 지워짐, 두 번 누르기, 동시에 되살리기, 대조 중 끼어듦, 영구 삭제 중 말 보내기, 미루기와 ✕ 닫기 | ✅ | — |
| A2-2 | 「구글 하루 한도 … 다음 날 첫 차례」의 「다음 날」 기준 시각(회사 시간대 / UTC)이 정해지지 않음 | 「여러 사람 · 여러 회사 · 여러 서버…」 마지막 문단 | ⚠️ | 기준(예: 멈춘 때 + 24시간)을 한 줄로 적기 |
| A3-1 | 권한 · 개인정보 | 토큰을 어디에도 남기지 않음(DS-I-06), 계정 주소는 켠 사람에게만, 목록에 있는 경로만 열고 드라이브 id는 받지 않음(DS-I-14), 공개 주소 없이 10분 서명 주소만 | ✅ | — |
| A3-2 | 여러 대 · 상한 · 줄 · 「준비 중」 · 테이블 없음 · 기능 끄기 | 「…한 번에 한 서버만 맞춘다」(임대, `PRO_DRIVE_SYNC_PARALLEL` · `COMPANY_PARALLEL` · `FILES_PER_RUN`, 503 `drive_sync_unavailable`, `PRO_DRIVE_SYNC=off` 예외) | ✅ | — |
| A3-3 | 저장 공간 정리 · 휴대폰 · 밤 테마 · 영어 | 비공개 사본 `PRO_DRIVE_OPENED_HOURS`, 「휴대폰 · 밤 테마 · 영어 화면에서 읽힌다」 F-ADS-05 | ✅ | — |
| A3-4 | 켠 사람이 회사를 떠난 뒤의 아카이브 사본 | design Risks 첫 줄: Workspace 관리자가 넘겨받는 것으로 줄임(사용자 결정 Q1) | ⚠️ | 결정된 위험이라 그대로 둡니다. Lite에서 다른 계정으로 다시 잇는 길은 후속으로 적어 두면 좋음 |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | `openspec/specs/project-room/spec.md` 「프로젝트마다 프로젝트 폴더가 하나 있다」, `openspec/specs/chat-artifacts/spec.md` 「프로젝트의 산출물은 프로젝트 폴더의 파일이다」: 원문과 시나리오 F-PF-01~03 · 33 · 34를 그대로 두고 문장과 시나리오만 더함 | ✅ | — |
| A4-2 | 기존 스펙과의 충돌 | `google-connect` 「에이전트는 사용자 자신의 Google Drive에 파일을 올리고 폴더를 만든다」(`drive.file`만 씀, 별개라고 밝힘), `file-download` 「이미 보유한 주소로만 내려받고…」(공개 주소 없음), `project-thread-delete` 「결과를 계속 쓰는 곳이 있는 프로젝트는 지우지 않는다」(같은 판정을 인용) | ✅ | — |
| A5-1 | 열린 다른 change와 겹침 | `edge-step-condition`은 `edge-condition-run` · `edge-step-condition` 스펙만 바꾸고, 산출물 · 드라이브 · 프로젝트 방과 겹치지 않음. 짝 change `artifacts-download-all`은 아직 열려 있지 않으며, design 결정 13 · tasks 6.5에 병합 순서가 적혀 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 드라이브 호출 재사용 | `google.js`를 넓혔고(`driveBytes` · `driveMeta` · `driveChildren` · `driveTrash` · `googleUserInfo` · `DRIVE_EXPORT`), `driveOutputs.js:13,27,83`이 `driveBytes` · `DRIVE_EXPORT`를 씀. 바이트를 받는 길과 변환표가 하나뿐 | ✅ | — |
| B1-2 | 정기 실행 · 잠금 · 줄 · 지우기 · 알림 재사용 | `driveSyncWorker.js`: `forEachTenant`, `pg_advisory_xact_lock` · `pg_try_advisory_lock`, `for update skip locked`. `driveSync.js`가 `folders/trash.js` · `projectFolder.js` · `roomTrash.js` · `notify.js` · `privateStore.js`를 불러 씀 | ✅ | — |
| B1-3 | design의 옛 이름 | 결정 11에 「`openDriveOutput` 의 변환표(`EXPORT`)」라고 적혀 있으나, 실제로는 `google.js` `DRIVE_EXPORT` 한 곳에 있음 | ⚠️ | 결정 11의 이름을 `DRIVE_EXPORT`로 맞추기 |
| B2-1 | 상태를 두는 곳 · 책임 겹침 | 새 테이블 2개(`082_drive_sync.sql`). 폴더 행 `settings`와 섞지 않은 까닭이 결정 4에 있음. 폴더 휴지통 `purge`는 부르지 않고 부품만 씀(결정 9). `dropStored(except)` 회귀 시험은 tasks 4.2 | ✅ | — |
| B2-2 | design 결정 11 안의 앞뒤 모순 | 「말 · 포크 · 예약이 시작한 되살리기는 … 행 임대를 바로 잡는다」라고 한 뒤, 같은 문단 끝에서 「되살리기는 일꾼 줄에 들어간다」라고 함. 스펙은 앞 문장과 같음 | ⚠️ | 끝 문장을 「주인 단추의 되살리기만 일꾼 줄에 들어간다」로 고치기 |
| B2-3 | 상태 값 표기가 둘 | design 결정 4는 `on · paused · stopped · archived`, classDiagram은 `on\|stopped\|archived` | ⚠️ | 구현에 있는 값 하나로 맞추기 |
| B3-1 | 뜻을 정규식 · 낱말로 읽는 코드 | `driveSync.js`의 `.test` · `includes`는 UUID · 상태 코드 · 대조 까닭 코드에만 쓰임. `driveRefusal`은 Google의 구조화된 `reasons` 코드를 봄. 회사 계정 여부는 메일 낱말이 아니라 `hd`로 판정(`google.js` `googleUserInfo`). 에이전트 · 말 해석을 쓰지 않음(결정 5) | ✅ | — |
| B3-2 | 서버의 권한 확인 | `driveSync.js:236,326,371`에 `owner_only`, 프로젝트 밖은 404(`projectOf`). 화면에서 감추는 것에 기대지 않음 | ✅ | — |
| B3-3 | design 형식과 여러 대 절 | classDiagram, sequenceDiagram 2개(실패 · 다른 길 포함), 배포 flowchart, 「여러 사용자 · 여러 대일 때」 절이 있음. 서버 안 일꾼은 헌법 제5조 예외로 까닭과 옮길 길을 적음(결정 5) | ⚠️ | 위임 판단으로 적혀 있음. 폴더 저장소를 옮기는 묶음에서 작업 파드로 이전 |
| B3-4 | 설정 문서 | 새 값 11개가 `server/.env.example` · `install/README.md` · `install/docker-compose.yml`에 각 11개, `install/.env.example:118-128`에 기본값과 함께 있음. tasks 6.1에는 「8개」로 적혀 있음 | ⚠️ | tasks 6.1을 11개로 고치기 |
| B3-5 | 공개 저장소의 이메일 | `tasks.md:43`, `record.md:46`에 데모 계정 주소 `pro-rt-drive-sync-a@uengine.org`가 있음(시험 계정이고 행은 지웠다고 기록됨) | ⚠️ | 「데모 계정 a · b」처럼 주소를 빼고 적기 |
| B4-1 | 요구와 설계의 대응 | 스펙 요구 10개가 결정 1~12에 모두 대응함. 설계에만 있고 요구에 없는 일은 찾지 못함 | ✅ | — |
| B4-2 | proposal의 API 목록에 `restart`(「새 폴더로 다시 시작」)가 빠짐 | proposal Impact의 `{now,overwrite,archive,postpone,restore}`, design classDiagram의 Routes에는 `restart` 있음 | ⚠️ | proposal · design 결정 12의 주소 목록에 `POST …/drive-sync/restart` 더하기 |
| B4-3 | 문서 상태와 구현 상태의 어긋남 | design 「상태: 제안 · 구현 중」 · 「결과: 구현 중」, tasks 0.2 · 5.2 · 6.3 · 6.4가 열림. 그런데 커밋 22c10007은 「F-ADS-01~07 통과」 | ⚠️ | tasks 체크와 design 상태 · 결과를 실제에 맞추기(6.3에서 할 일) |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 13:46 · 단계 all · 모델 opus · 106초 · docs=8509770e10351de1 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
