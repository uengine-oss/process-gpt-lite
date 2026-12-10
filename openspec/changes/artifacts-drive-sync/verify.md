# 검증 — artifacts-drive-sync (2026-12-10 14:25 · 단계 A+B)

## 요약
proposal, 스펙 델타 3개, design, tasks를 읽고 관련 기존 스펙(`project-room` · `chat-artifacts` · `google-connect` · `file-download` · `project-thread-delete`)과 바뀐 코드(`driveSync.js` · `driveSyncWorker.js` · `routes/driveSync.js` · `google.js` · 설정 문서)를 대조했습니다.

꼭 고쳐야 할 것은 하나입니다. 행 임대를 잡는 코드가 같은 서버 프로세스라면 이미 잡힌 임대도 다시 잡게 되어 있습니다(`driveSync.js:477-479` 의 `or lease_owner=$2`). 그래서 지금 운영처럼 서버가 한 대이면 두 가지가 막히지 않습니다.
- 영구 삭제와 말로 시작한 되살리기가 동시에 돕니다.
- 두 사람이 동시에 보낸 말이 되살리기를 두 번 돌립니다.

스펙의 MUST NOT 「반쯤 지운 저장소에 … 쓰이지 않아야 한다」와 「두 사람이 동시에 되살려도 한 번만」이 지켜지지 않습니다. 지난 검증(13:46)에서 ⚠️로 남긴 문서 어긋남 6건은 아직 그대로입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타가 같은 말을 하는가 | proposal 「확인할 것 · 위임 판단」의 Q1~Q4와 위임 판단이 `project-drive-sync` 「…동기화를 켠다」 · 「…한 방향이고…」 · 「…미리 알린 뒤 아카이브한다」 · 「…되살린다」에 그대로 옮겨져 있음 | ✅ | — |
| A1-2 | 「되살리는 경우는 둘이다」라고 하고 셋을 나열함(주인 단추 · 말/포크 · 예약 실행) | `project-drive-sync` 「아카이브한 프로젝트를 되살린다」 첫 문단(지난 검증 A1-2, 아직 안 고침) | ⚠️ | 「셋이다」로 고치기 |
| A2-1 | 실패 · 권한 없음 · 두 번 · 동시에 · 빈 상태 · 취소 흐름 | DS-I-01~23이 다룸: 연결 · 범위 없음, 계정 다름, 하루 한도, 50MB, 드라이브 폴더 지워짐, 두 번 누르기, 동시에 되살리기, 대조 중 끼어듦, 영구 삭제 중 말 보내기, 미루기와 ✕ | ✅ | — |
| A2-2 | `PRO_DRIVE_ARCHIVE_IDLE_DAYS=0`(저절로 아카이브하지 않음)이 design에만 있고 스펙에는 없음 | design 「배포」 설정 목록 vs 스펙 「오래 바뀌지 않은 프로젝트는…」 | ⚠️ | 스펙에 0의 뜻을 한 줄 더하기 |
| A3-1 | 권한 · 개인정보 | 토큰을 어디에도 남기지 않음(DS-I-06). 계정 주소는 켠 사람에게만 보임. 동기화 파일 목록에 있는 경로만 열고 드라이브 id는 받지 않음(`driveSync.js:880`, DS-I-14). 공개 주소 없이 10분 서명 주소만 씀 | ✅ | — |
| A3-2 | 말 · 포크 · 예약으로 시작한 되살리기에 서버 상한이 없음 | 서버 상한은 일꾼의 `running` 카운터만 셈(`driveSyncWorker.js:138-142`). `beforeTurn`은 회사 상한뿐 아니라 서버 상한도 거치지 않음. 되살리기 하나가 묶음당 최대 60MB를 메모리에 올림(design 결정 11) | ⚠️ | 서버 상한에 넣거나, 상한이 없다는 점과 그 까닭을 design 「여러 사용자 · 여러 대일 때」에 적기 |
| A3-3 | 설정 문서 | 새 값 11개가 `server/.env.example`(11) · `install/README.md`(11) · `install/docker-compose.yml`(11, 예: `PRO_DRIVE_SYNC: ${DRIVE_SYNC:-on}` :390) · `install/.env.example:118-128`에 기본값과 함께 있음 | ✅ | — |
| A4-1 | MODIFIED 델타가 원래 요구를 빠짐없이 옮겼는가 | `chat-artifacts` 「프로젝트의 산출물은 프로젝트 폴더의 파일이다」, `project-room` 「프로젝트마다 프로젝트 폴더가 하나 있다」: 원문(끝 문장 「…영구 삭제하면 함께 지워진다.」 포함)과 F-PF-01~03 · 33 · 34를 그대로 두고 내용만 더함 | ✅ | — |
| A4-2 | 기존 스펙과 충돌하는가 | `google-connect` 「에이전트는 사용자 자신의 Google Drive에 파일을 올리고…」(별개라고 밝힘), `file-download` 「이미 보유한 주소로만 내려받고…」, `project-thread-delete` 「결과를 계속 쓰는 곳이 있는 프로젝트는 지우지 않는다」(같은 판정을 인용) | ✅ | — |
| A5-1 | 열린 다른 change와 겹치는가 | `edge-step-condition`은 산출물 · 드라이브 · 프로젝트 방과 겹치지 않음. 짝 `artifacts-download-all`은 design 결정 13 · tasks 6.5에 병합 순서가 적혀 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 드라이브 호출 · 변환표를 한 곳에서 쓰는가 | `google.js` `driveBytes` · `DRIVE_EXPORT`를 `driveOutputs.js`도 씀. 바이트를 받는 길이 하나뿐 | ✅ | — |
| B1-2 | 정기 실행 · 잠금 · 지우기 부품을 다시 쓰는가 | `forEachTenant`, `pg_try_advisory_lock`(`driveSyncWorker.js:113`), `for update skip locked`(:71), `folders/trash.js` 부품, `privateStore`, `notify` | ✅ | — |
| B1-3 | 서버 식별자를 새로 만듦 | `driveSync.js:227` `SERVER`가 `browserLease.js:30` `SERVER_ID`와 같은 식 | ⚠️ | `SERVER_ID` 가져다 쓰기 |
| B1-4 | design에 옛 이름이 남음 | 결정 11 「`openDriveOutput` 의 변환표(`EXPORT`)」. 실제 이름은 `google.js` `DRIVE_EXPORT`(지난 검증 B1-3) | ⚠️ | 이름 맞추기 |
| B2-1 | 같은 프로세스면 임대를 다시 잡을 수 있어, 한 번에 하나라는 보장이 깨짐 | `takeLease`(`driveSync.js:477-479`)가 `lease_owner=$2`(프로세스마다 하나인 `SERVER`)이면 성공함. `purgeDue`(`driveSyncWorker.js:123`)와 `beforeTurn`(`driveSync.js:830`)이 같은 프로세스에서 돌고, `restoreOne`(:734-736)은 상태만 보고 잠그지 않음. 운영은 서버 1대(스펙 「…한 번에 한 서버만 맞춘다」). DS-I-08 · 23 시험은 프로세스 둘로만 함 | ❌ | 임대 주인을 작업마다 다른 토큰으로 하거나, 같은 주인이면 다시 잡지 못하게 바꾸기. 한 프로세스 안에서 「영구 삭제 중 되살리기」와 「동시에 되살리기 둘」 시험 더하기 |
| B2-2 | 상태 값을 두 가지로 적음 | design 결정 4는 `on · paused · stopped · archived`. SQL `083_drive_sync.sql:52`과 classDiagram은 `on · stopped · archived` | ⚠️ | 결정 4에서 `paused` 빼기 |
| B2-3 | 결정 11 안에서 앞뒤 문장이 다름 | 「말 · 포크 · 예약이 시작한 되살리기는 행 임대를 바로 잡는다」 다음에 「되살리기는 일꾼 줄에 들어간다」(지난 검증 B2-2) | ⚠️ | 「주인 단추의 되살리기만」으로 고치기 |
| B3-1 | 뜻을 정규식 · 낱말로 읽는 코드가 있는가 | `driveRefusal` · `QUOTA`는 Google의 구조화된 `reasons` 코드를 봄. 회사 계정 여부는 `hd`로 판정. `.test` · `includes`는 UUID · 상태 코드에만 쓰임. 에이전트를 쓰지 않음(결정 5) | ✅ | — |
| B3-2 | 권한을 서버가 확인하는가 | `owner_only` 403, 프로젝트 밖은 `projectOf` · `deps.project` 404 | ✅ | — |
| B3-3 | design 형식 · 작업 파드 원칙 | classDiagram, sequenceDiagram 2개, 배포 flowchart, 「여러 사용자 · 여러 대일 때」 절이 있음. 일꾼이 서버 안에서 도는 것은 헌법 제5조 예외로 까닭과 옮길 길을 적음 | ⚠️ | 위임 판단. 폴더 저장소를 옮기는 묶음에서 이전 |
| B3-4 | 공개 저장소에 이메일 주소가 있음 | `tasks.md:43`, `record.md:48`에 데모 계정 주소(지난 검증 B3-5) | ⚠️ | 「데모 계정 a · b」처럼 주소를 빼기 |
| B4-1 | 요구와 설계가 서로 대응하는가 | 스펙 요구 10개가 결정 1~12에 대응함. 요구에 없는 일은 찾지 못함 | ✅ | — |
| B4-2 | `restart`가 주소 목록에 빠짐 | proposal Impact의 `{now,overwrite,archive,postpone,restore}`, design 결정 12 목록. 스펙 「새 폴더로 다시 시작」과 classDiagram에는 있음 | ⚠️ | `POST …/drive-sync/restart` 더하기 |
| B4-3 | 문서의 상태가 실제와 다름 | tasks 6.1 「새 설정 값 8개」(실제 11개). design 「상태: … 구현 중」 · 「결과: 구현 중」인데 tasks는 6.5만 열려 있음 | ⚠️ | 개수와 상태 · 결과 절을 실제에 맞추기 |

## 고칠 것
1. (B2-1) 행 임대가 같은 프로세스에서 다시 잡혀서(`driveSync.js:477-479`), 서버 한 대 운영에서는 두 가지가 동시에 돕니다.
   - 영구 삭제와 말로 시작한 되살리기
   - 두 사람이 동시에 보낸 말로 시작한 되살리기 둘

   이 때문에 스펙 「아카이브는 드라이브 사본을 대조한 뒤에만 하고…」의 MUST NOT과 「아카이브한 프로젝트를 되살린다」의 「한 번만 되살린다」가 지켜지지 않습니다. 고치는 방법은 둘 중 하나입니다.
   - 임대 주인을 작업마다 다른 토큰으로 둡니다.
   - `restoreOne` · `purgeOne` 시작에서 행을 잠근 채 상태 · 진행 표시를 다시 확인합니다.

   어느 쪽이든 한 프로세스 안에서 도는 시험을 더해야 합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-10 14:25 · 단계 all · 모델 opus · 127초 · docs=a67dfb35168009a3 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
