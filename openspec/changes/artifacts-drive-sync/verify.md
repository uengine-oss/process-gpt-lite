# 검증 — artifacts-drive-sync (2026-12-10 13:21 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개(project-drive-sync 신규, chat-artifacts · project-room MODIFIED) · design · tasks를 읽었습니다. 관련 기존 스펙과 이미 작업 트리에 있는 구현(`server/lib/driveSync.js` · `driveSyncWorker.js` · `google.js` · `sql/082_drive_sync.sql` · `routes/driveSync.js`)도 대조했습니다. 요구사항 쪽은 사용자 결정 Q1~Q4가 잘 반영돼 있고 모순이 없습니다. 고칠 것은 설계·구현 쪽에 모여 있습니다.
- **두 번째 받기 길**: design 결정 10은 「`openDriveOutput` 에 갈래를 더해 두 번째 받기 길을 만들지 않는다」라고 정했습니다. 그런데 구현에는 새 함수 `driveBytes` 가 생겼고, `openDriveOutput` 은 그대로입니다.
- **원칙 위반**: 오류 문구를 정규식으로 읽어 까닭을 정합니다.
- **되살리기의 메모리 상한 없음**: 드라이브 폴더 전체를 메모리에 올리고, 일꾼 줄이 아니라 턴 경로에서 바로 돕니다.
- **열기 사본 정리 없음**: 아카이브 뒤 연 파일의 비공개 사본을 지우는 길이 없습니다.
- **문서에 없는 설정 값**: 설정 값 2개가 설계·문서 목록에 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타의 결정(Q1~Q4 · 위임 판단) | proposal 「확인할 것 · 위임 판단」 ↔ project-drive-sync 「…동기화를 켠다」 · 「…한 방향이고…」 · 「…미리 알린 뒤 아카이브한다」 | ✅ | — |
| A1-2 | API 목록에 「새 폴더로 다시 시작」 주소가 없음 | 스펙은 「새 폴더로 다시 시작」을 주인만으로 정함. proposal Impact · design 결정 12 목록에는 `POST …/drive-sync/restart` 가 없음(구현 `routes/driveSync.js:29` 에는 있음). 켜기 요청 안의 `allowArchive` 설정도 목록에 없음 | ⚠️ | proposal · design 주소 목록에 `restart` 와 `allowArchive` 를 더한다 |
| A1-3 | 상태 어휘가 서로 다름 | design 결정 4 는 `on·paused·stopped·archived`, SQL 082와 `driveSync.js:30` 은 `on·stopped·archived` | ⚠️ | design 을 고친다 |
| A1-4 | 끝났는가·대조·유예·영구 삭제 조건 | 「아카이브는 드라이브 사본을 대조한 뒤에만…」 · DS-I-20 · 22 · 23 | ✅ | — |
| A2-1 | 드라이브에서 사람이 Lite 파일 하나만 휴지통에 넣은 경우 | 구현 `driveSync.js:86` 은 다시 만듦. 스펙에는 폴더째 지운 경우(DS-I-04)만 있음 | ⚠️ | 「동기화는 서버에서 드라이브로 한 방향이고…」에 결과와 시나리오를 더한다 |
| A2-2 | 서버에서 지운 파일의 드라이브 사본을 사람이 고쳤던 경우 | 구현 `driveSync.js:98` 은 휴지통에 보내지 않고 남김. 스펙에는 「지워진 파일은 휴지통」만 있음 | ⚠️ | 같은 요구에 예외로 적는다 |
| A2-3 | 맞추는 중에 「동기화 끄기」를 누른 경우 | 구현은 409 `busy`(`driveSync.js:402`). 「동기화를 끄고…」 요구에 없음 | ⚠️ | 결과를 적는다 |
| A2-4 | 「준비 중」 시나리오 | config rules.specs 「작업 파드를 새로 띄울 때(「준비 중」)의 시나리오」. 띠 문구는 있지만 시나리오가 없음. 작업 파드는 없음(위임 판단) | ⚠️ | F-ADS-02 에 「준비 중」 단계를 넣는다 |
| A2-5 | 권한 없음 · 두 번 누르기 · 동시에 · 실패 · 빈 상태 | DS-I-01 · 05 · 08 · 14 · 16 · 21 | ✅ | — |
| A3-1 | 열어 본 아카이브 파일의 비공개 사본을 지우는 길 | 스펙 「아카이브한 프로젝트의 산출물은 드라이브 사본으로…」 · design 결정 10 은 「짧은 기한의 사본」이라 함. 그런데 `privateStore.js` 에 지우기 · 만료가 없고, `driveSync.js:865-868` 은 `drive/…` 키로 넣기만 함. 되살린 뒤나 영구 삭제 뒤에도 남음 | ❌ | 기한과 정리 주체(정리 일꾼 · 되살리기 · 영구 삭제 때 지우기)를 design 과 스펙에 넣는다 |
| A3-2 | 되살리기의 크기 · 파일 수 상한 | 스펙 「아카이브한 프로젝트를 되살린다」에는 파일 하나 50MB 상한만 있음. 폴더 전체 · 파일 수 상한과, 상한에 걸렸을 때의 줄은 없음 | ❌ | 상한과 넘었을 때의 동작(나눠 받기 · 줄)을 요구에 넣는다(B4-2 와 함께) |
| A3-3 | 새 설정 값 문서화 | `server/.env.example` · `install/.env.example` · `install/README.md` 에 `PRO_DRIVE_*` 가 아직 없음. tasks 6.1 로 잡혀 있음 | ⚠️ | 6.1 을 끝낸다(누락된 2개는 B3-3) |
| A3-4 | 토큰 · 계정 주소 · 회사 경계 · 휴대폰 · 밤 테마 · 영어 | DS-I-06 · 07, 「여러 사람 · 여러 회사…」, F-ADS-05 | ✅ | — |
| A3-5 | 공개 저장소의 데모 계정 주소 | tasks 6.4 `pro-rt-drive-sync-a@…` | ⚠️ | 시험 계정이 맞는지 확인하고, 주소는 비밀 · 설정으로 뺀다 |
| A4-1 | MODIFIED 델타가 원래 요구를 빠짐없이 옮겼나 | chat-artifacts 「프로젝트의 산출물은 프로젝트 폴더의 파일이다」(spec.md:371-381), project-room 「프로젝트마다 프로젝트 폴더가 하나 있다」(spec.md:883-898). 원문과 시나리오 F-PF-01~03 · 33 · 34 를 모두 유지하고 덧붙이기만 함 | ✅ | — |
| A4-2 | project-room 델타의 되채우기 계기 | 「말을 보내거나 「포크하기」」만 있음. project-drive-sync 에는 예약 실행도 있음 | ⚠️ | 「예약 실행」을 함께 적는다 |
| A4-3 | 인용한 기존 요구가 실제로 있나 | project-thread-delete 「결과를 계속 쓰는 곳이 있는 프로젝트는 지우지 않는다」, google-connect 「에이전트는 사용자 자신의 Google Drive에…」, file-download 「이미 보유한 주소로만 내려받고…」 모두 있음. 충돌 없음 | ✅ | — |
| A4-4 | 「하위 주제의 새 메시지」 | 하위 주제는 포크 하위 대화(`projectForks.js:3`). `idleFacts` · 표시 트랜잭션은 그 방의 `thread_id` 메시지만 셈(`driveSync.js:459` · `649`) | ⚠️ | 확인 못 함: 하위 주제 메시지의 `thread_id` 를 확인해, 다르면 함께 센다 |
| A5-1 | 열린 change `edge-step-condition` 과 겹침 | 그 change 의 스펙은 edge-condition-run · edge-step-condition 둘. 같은 스펙 · 화면 · API 없음 | ✅ | — |
| A5-2 | 짝 change `artifacts-download-all` | 이 저장소의 `openspec/changes/` 에 없음(다른 작업 트리). design 결정 13 · tasks 6.5 에 병합 순서가 적혀 있음 | ⚠️ | 병합할 때 상자 머리 배치와 zip 갈래를 확인한다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 드라이브 파일 받기가 두 길이 됨 | design 결정 10 · 재사용 표는 「`openDriveOutput` 에 갈래를 더한다(두 번째 받기 길을 만들지 않음)」. 구현은 `google.js:631` 에 새 `driveBytes`(export · alt=media) 를 만들었고, `driveOutputs.js:63-90` 은 자기 fetch 로 받는 그대로임 | ❌ | `openDriveOutput` 이 `driveBytes` 를 쓰도록 합쳐 받기를 하나로 한다. 아니면 design 을 실제에 맞게 바꾸고 기존 길을 걷어 낸다 |
| B1-2 | 기존 모듈 재사용 | `driveUpload` 의 `fileId`(PATCH), `driveRefusal`, `DRIVE_EXPORT` 표 하나, `dropStored({except})` · `keepFiledCards`, `projectRefusal`, `projectFolder` `ensureFor` · `createFor`, `uploadMany`, `privateStore`, `every` · advisory lock | ✅ | — |
| B2-1 | 폴더 휴지통의 기존 영구 삭제 계약 | `dropStored` 의 `except` 는 아카이브 길에서만 줌(`driveSync.js:716`). 회귀 시험은 tasks 4.2 | ✅ | — |
| B2-2 | 상태를 두는 곳 | 프로젝트별 새 테이블. GitHub 동기화(폴더 행 `settings.origin`)와 단위가 달라 겹치지 않음(결정 4) | ✅ | — |
| B2-3 | 「다시 시도」의 권한 | `requestRestore` 는 `again` 값이 있으면 함께하는 사람도 통과(`driveSync.js:447`). 값이 무엇인지 확인하지 않음. 말 보내기로도 되살릴 수 있어 권한이 늘지는 않음 | ⚠️ | `again` 이 실제로 실패한 되살리기 메시지인지 서버가 확인한다 |
| B3-1 | 오류 문구의 뜻을 정규식으로 읽음 | `driveSync.js:168` · `518` `/not connected/.test(e.message)` — 보관함 오류 문구로 `google_not_connected` 를 정함(`mail.js:80` 이 code 없이 던짐). 사용자 원칙 위반 | ❌ | `googleAccessToken` 이 code(예: `google_not_connected`)를 달아 던지게 하고 code 로 가린다 |
| B3-2 | 오류 문구를 정규식으로 바꿔 씀 | `driveSync.js:855` `.replace(/동기화가 멈췄어요/, …)` | ⚠️ | `stopOf` 에 「열기」용 문구 갈래를 두어 문구를 고르게 한다 |
| B3-3 | 문서에 없는 새 설정 값 | `PRO_DRIVE_SYNC_TICK_SEC`(60) · `PRO_DRIVE_SYNC_DAILY_HOURS`(24) (`driveSync.js:50-51`)가 design 「새 설정 값」 · proposal · tasks 6.1 목록에 없음 | ❌ | 두 값을 기본값과 함께 design · proposal · .env.example · install 문서에 넣는다(시험용이면 그렇다고 적는다) |
| B3-4 | 일꾼이 앱 서버 안에서 돎(헌법 제5조) | design 결정 5 · 「여러 사용자 · 여러 대일 때」에 위임 판단 · 예외와 옮길 길이 적혀 있음 | ⚠️ | — |
| B3-5 | design 형식 | classDiagram · sequenceDiagram 2개 · 배포 flowchart · 「여러 사용자 · 여러 대일 때」 · 고르지 않은 안 모두 있음 | ✅ | — |
| B3-6 | 회사 경계 | design 「모든 행에 `tenant_id`」라 했지만 `pro_drive_sync_files` 에는 없음(syncs FK 로만 묶임, `082_drive_sync.sql:60`) | ⚠️ | design 문구를 고치거나 열을 더한다 |
| B3-7 | 에이전트 · 말 해석이 없음 | 동기화 · 아카이브 판정은 서버 규칙(`idleVerdict` · `plan`). 사람 말을 읽는 코드 없음. `stopOf` 의 `googleReasons` 대조는 Google 의 구조화된 까닭 코드라 허용 | ✅ | — |
| B4-1 | 「되살리지 않은 채 턴이 쓰지 않는다(MUST NOT)」 | `agent.js:2464` 은 `beforeTurn` 오류를 `.catch(() => null)` 로 삼켜 턴을 이어 감. `beforeTurn` 안의 `rowOf` 실패도 null 이 됨(`driveSync.js:796`) | ⚠️ | 예상 못 한 오류면 턴을 멈추고 「다시 시도」로 처리한다 |
| B4-2 | 되살리기의 실행 위치와 메모리 | design 결정 11 은 「되살리기는 일꾼 줄에 들어간다」. 구현 `beforeTurn` 은 턴 경로에서 바로 임대를 잡고 `restoreOne` 을 돎(회사 상한 밖). `restoreOne` 은 폴더의 모든 파일 바이트를 `items` 에 모아 한꺼번에 들고 있음(`driveSync.js:740-747`). Risks 「최대 약 100MB」와 어긋남 | ❌ | 파일 단위로 나눠 받아 커밋한다(또는 상한을 둔다). 일꾼 줄 · 회사 상한을 거치게 하거나, design 을 실제 경로와 상한에 맞게 고친다 |
| B4-3 | 요구 ↔ 설계 연결 | 스펙 요구마다 design 결정(1~13)과 tasks(1.x~6.x)가 연결됨. 시험 ID DS-U-01~03 · DS-I-01~23 · F-ADS-01~07 | ✅ | — |

## 고칠 것
1. **두 번째 받기 길(B1-1)**: 드라이브 파일 받기를 하나로 합칩니다. `openDriveOutput` 이 `driveBytes` 를 쓰게 하거나, design 결정 10 · 재사용 표를 실제 구현에 맞게 고치고 중복을 없앱니다.
2. **오류 문구 정규식(B3-1)**: `/not connected/` 로 오류 문구를 읽지 않게 합니다. 보관함 오류에 code 를 달고 code 로 가립니다.
3. **설정 값 누락(B3-3)**: `PRO_DRIVE_SYNC_TICK_SEC` · `PRO_DRIVE_SYNC_DAILY_HOURS` 를 기본값과 함께 design · proposal · 설치 문서에 적습니다.
4. **되살리기의 메모리 · 실행 위치(A3-2 · B4-2)**: 되살리기가 폴더 전체를 메모리에 모으지 않게 하고(나눠 받기 · 상한), 일꾼 줄 · 회사 상한과 맞추거나 design 과 스펙을 실제에 맞춥니다.
5. **열기 사본 정리(A3-1)**: 아카이브 뒤 열어 본 파일의 비공개 사본을 지우는 길(기한 · 정리 주체)을 design · 스펙 · 구현에 넣습니다.

## 사람에게 물을 것
없음

판정: 고칠 것 5 · 물을 것 0

<!-- spec-check · 2026-12-10 13:21 · 단계 all · 모델 opus · 165초 · docs=ed48bc586f7ba9af · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
