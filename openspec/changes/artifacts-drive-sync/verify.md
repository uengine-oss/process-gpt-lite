# 검증 — artifacts-drive-sync (2026-12-10 14:29 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개(project-drive-sync 새 능력, chat-artifacts · project-room MODIFIED) · design · tasks를 읽었습니다. 관련 기존 스펙(project-room, chat-artifacts, project-thread-delete, folder-github-sync, google-connect, file-download)과 변경된 코드(`driveSync.js` · `driveSyncWorker.js` · `routes/driveSync.js` · `google.js`)도 함께 대조했습니다.

요구는 촘촘하고, 사용자 결정 Q1~Q4가 모두 반영되어 있습니다. 가장 중요한 지적은 하나입니다. 아카이브 뒤 열기(`GET …/drive-sync/file`)는 앱 서버가 요청마다 최대 50MB를 받는데, 사람별 · 회사별 상한이나 줄이 없습니다. 이는 config 원칙과 어긋납니다. 나머지는 문서끼리 표현이 엇갈리는 수준입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 권한 규칙이 서로 맞는가 | project-drive-sync 「일정에 따라 저절로 맞추고…」의 권한 목록에서 「되살리기」 단추는 주인만, 말 · 포크로 시작하는 되살리기는 함께하는 사람도 할 수 있음. 「아카이브한 프로젝트를 되살린다」와 같은 말 | ✅ | — |
| A1-2 | 개인 계정 막음이 한결같은가 | 「…동기화를 켠다」(개인 계정은 허락 칸 꺼짐), 「…미리 알린 뒤 아카이브한다」(`personal_account` 409), DS-I-18이 같은 말 | ✅ | — |
| A1-3 | 영구 삭제 전 대조와 카드 열기 | chat-artifacts MODIFIED(유예 뒤 드라이브에서 지운 파일은 「찾지 못했어요」), 「아카이브는 드라이브 사본을 대조한 뒤에만…」(파일이 하나라도 없으면 영구 삭제 안 함). 서로 맞음 | ✅ | — |
| A1-4 | proposal API 목록과 스펙 · design의 차이 | proposal Impact의 API 목록에 `restart`(「새 폴더로 다시 시작」)가 없음. design 구조 그림의 Routes에는 있고, 스펙은 「새 폴더로 다시 시작」을 주인만 하는 일로 정함 | ⚠️ | proposal Impact의 API 목록에 `POST …/drive-sync/restart`를 더함 |
| A2-1 | 빠진 흐름(권한 없음 · 두 번 · 동시 · 실패 · 빈 상태) | DS-I-01(권한), DS-I-05(동시에 두 번 누름), DS-I-08(서버가 멈춤), DS-I-20(대조 중 새 파일), DS-I-23(영구 삭제 도중 말), DS-I-16 · 21(되살리기 실패), DS-I-02 · 10(연결 없음 · 테이블 없음) | ✅ | — |
| A2-2 | 휴지통에서 되돌린 뒤 「바뀌지 않은 날」 셈 | 「동기화를 끄고…」에는 휴지통에 있는 동안 아카이브 셈을 멈춘다고만 있음. 되돌린 뒤 날 셈을 이어 가는지, 처음부터 다시 세는지는 적혀 있지 않음(서버 사본 영구 삭제 시계는 「남은 날부터」라고 적혀 있음) | ⚠️ | 둘 중 하나를 스펙 한 줄로 정함 |
| A3-1 | 상한 · 줄 · 여러 대 | 「여러 사람 · 여러 회사 · 여러 서버에서도…」에 서버별 · 회사별 상한, 임대, 지금 한 대라는 사실과 늘릴 때의 길이 있음 | ✅ | — |
| A3-2 | 아카이브 뒤 열기의 자원 상한 | 「아카이브한 프로젝트의 산출물은 드라이브 사본으로 열고 내려받는다」: 앱 서버가 요청마다 최대 50MB를 받아 비공개 사본을 만듦. 동시에 여는 사람 수 · 회사별 상한 · 줄 · 「준비 중」이 없음(config.yaml rules 27 · 52) | ❌ | 열기에도 사람별 · 회사별 동시 수 상한과 걸렸을 때의 안내(또는 같은 md5 사본을 다시 쓰는 규칙)를 요구와 시나리오로 더함 |
| A3-3 | 설정 문서 | 새 설정 11개가 `server/.env.example:87-97`, `install/README.md:203-213`, `install/docker-compose.yml:390-400`에 기본값과 함께 있음 | ✅ | — |
| A3-4 | 토큰 · 계정 주소 · 개인정보 | 「…토큰은 어디에도 남기지 않는다」(DS-I-06). 계정 주소는 켠 사람에게만 보임(DS-I-07) | ✅ | — |
| A3-5 | 휴대폰 · 밤 테마 · 영어 | 「휴대폰 · 밤 테마 · 영어 화면에서 읽힌다」(F-ADS-05) | ✅ | — |
| A4-1 | MODIFIED가 원문을 빠짐없이 옮겼는가 | `openspec/specs/project-room/spec.md:884`와 `chat-artifacts/spec.md:372`의 원문 전체에 아카이브 문장만 덧붙였고, 시나리오 F-PF-01~03 · 33 · 34도 남아 있음 | ✅ | — |
| A4-2 | 지우기 거절 조건 재사용 | project-thread-delete 「결과를 계속 쓰는 곳이 있는 프로젝트는 지우지 않는다」를 인용해 같은 판정을 씀 | ✅ | — |
| A4-3 | 공개 주소를 만들지 않음 | file-download 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」를 따라 비공개 사본과 10분 서명 주소만 씀 | ✅ | — |
| A4-4 | 에이전트 업로드와 구분 | google-connect 「에이전트는 사용자 자신의 Google Drive에 파일을 올리고…」와 별개라고 밝힘. 범위(`drive.readonly`)는 google-connect `:97`과 맞음 | ✅ | — |
| A4-5 | GitHub 동기화와 겹치는가 | folder-github-sync는 「새 폴더」에서 등록하는 폴더만 다루고, 전용 폴더와 겹치지 않음 | ✅ | — |
| A5 | 열린 change와 겹침 | edge-step-condition은 온톨로지 간선 · 단계 규칙만 다룸(`proposal.md` Impact). 같은 스펙 · 화면 · API가 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 드라이브 바이트 받기를 한 길로 모음 | `server/lib/google.js:631` `driveBytes`를 `driveOutputs.js:13`도 import해서 씀. 두 번째 받기 길이 없음 | ✅ | — |
| B1-2 | 변환표가 「한 곳」인가 | `google.js:624` `DRIVE_EXPORT`(Office로 내보내기) 옆에 기존 `google.js:380` `EXPORT`(텍스트 읽기용)가 남아 있음. 쓰임새는 다르지만 design 결정 10의 「변환표 한 곳」과 표현이 다름 | ⚠️ | design에 「텍스트 읽기용 표는 다른 일」이라고 한 줄 적음 |
| B1-3 | 기존 틀 재사용 | design 「재사용」 표: `every.js` · advisory lock · `forEachTenant`, `agenda/fire.js`의 skip-locked 집기, `trash.js`의 `keepFiledCards` · `dropStored`, `projectRefusal`, `googleAccessToken`, 점진 동의 `drive_upload` | ✅ | — |
| B2-1 | 폴더 휴지통 영구 삭제 계약 | `dropStored(except)` 인자는 아카이브 길에서만 줌. 회귀 시험은 tasks 4.2 | ✅ | — |
| B2-2 | 상태를 두 곳에서 다루지 않는가 | 동기화 상태는 `pro_drive_syncs` 하나에만 둠. 폴더 행 `settings`나 프로젝트 행에 두는 안은 까닭과 함께 고르지 않음(design 결정 4) | ✅ | — |
| B2-3 | 상태 값이 문서마다 같은가 | design 결정 4에는 `on · paused · stopped · archived`, 구조 그림 `pro_drive_syncs`에는 `on|stopped|archived` | ⚠️ | `paused`를 쓰는지 정해 둘을 맞춤 |
| B3-1 | 뜻을 코드로 읽지 않음 | `driveSync.js` · `driveSyncWorker.js` · `routes/driveSync.js`를 Grep한 결과, 정규식 · includes는 UUID 형식, 상태 코드, Google 오류 reason 코드(`driveSync.js:188` `QUOTA`)뿐이고 사람 말의 뜻을 읽지 않음. 회사 계정 여부도 메일 낱말이 아니라 `hd`로 가림(`google.js:644`) | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram 2개 · 배포 flowchart · 「여러 사용자 · 여러 대일 때」 절이 모두 있음 | ✅ | — |
| B3-3 | 무거운 일은 작업 파드에 | 일꾼이 Lite 서버 안에서 돎. 「헌법 제5조 예외」와 옮길 길이 위임 판단으로 적혀 있음(design 결정 5, proposal) | ⚠️ | 그대로 두되, 폴더 저장소를 옮기는 change에서 추적 |
| B3-4 | 말 · 포크 · 예약으로 시작한 되살리기가 회사 상한 밖에서 돎 | `driveSync.js:827` `beforeTurn`은 턴을 돌리는 서버에서 임대를 바로 잡고 되살림. 스펙과 design에 까닭(사람이 기다림)이 적혀 있음 | ⚠️ | 묶음(20개 · 60MB) 말고도 서버별 동시 되살리기 상한을 두면 좋음 |
| B3-5 | 공개 저장소의 이메일 | tasks 6.4에 데모 계정 주소(`pro-rt-…@uengine.org`)가 적혀 있음. 시험 계정이라 실제 사람은 아니어 보임 | ⚠️ | 계정 이름을 일반화하거나 `<데모 계정>`으로 바꿈 |
| B4-1 | design 결정 11이 스스로 엇갈림 | 「말 · 포크 · 예약이 시작한 되살리기는 … 임대를 바로 잡는다」 바로 뒤에 「되살리기는 일꾼 줄에 들어간다」가 이어짐. 코드(`beforeTurn` 바로 임대, `requestRestore`는 줄)와 스펙은 앞 문장과 맞음 | ⚠️ | 뒤 문장을 「주인 단추의 되살리기는…」으로 고침 |
| B4-2 | tasks와 설정 개수 | tasks 6.1은 「새 설정 값 8개」, 실제는 11개이고 docker-compose는 빠져 있음 | ⚠️ | tasks 6.1 문구를 고침 |
| B4-3 | 요구와 설계가 하나씩 맞는가 | 켜기 · 맞추기 · 뒤처짐 · 임대 · 아카이브(대조 → 표시 → 유예 → 영구 삭제) · 열기 · 되살리기 · 끄기가 design 결정 1~12와 tasks 1~5에 하나씩 대응함. zip 갈래는 tasks 6.5로 미뤘고 까닭이 있음(결정 13) | ✅ | — |

## 고칠 것
1. (A3-2) 아카이브 뒤 열기 · 내려받기(`GET /api/threads/:id/drive-sync/file`)는 앱 서버가 요청마다 최대 50MB를 받아 비공개 사본을 만듭니다. 그런데 사람별 · 회사별 동시 수 상한과 걸렸을 때의 줄 · 안내가 요구에도 설계에도 없습니다(config.yaml rules 27 · 52 · 60). 아래를 project-drive-sync 요구 · 시나리오와 design 「여러 사용자 · 여러 대일 때」에 더해야 합니다.
   - 사람별 · 회사별 동시 열기 상한
   - 같은 md5 비공개 사본을 다시 쓰는 규칙
   - 상한에 걸렸을 때의 문구

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-10 14:29 · 단계 all · 모델 opus · 112초 · docs=1fb50330fdad8b4b · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
