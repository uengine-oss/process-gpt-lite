# 검증 — artifacts-drive-sync (2026-12-10 14:33 · 단계 A+B)

## 요약
proposal, 스펙 델타 3개(project-drive-sync 새 능력, chat-artifacts · project-room MODIFIED), design, tasks를 읽었습니다. 관련된 기존 스펙(project-room · chat-artifacts · project-thread-delete · file-download · folder-trash)과 바뀐 코드(`driveSync.js` · `driveSyncWorker.js` · `google.js` · `driveOutputs.js` · `folders/trash.js`)도 함께 대조했습니다.

- 지난 검증에서 ❌ 였던 「아카이브 뒤 열기의 동시 받기 상한」은 DS-I-24, `PRO_DRIVE_OPEN_*` 설정, design 「여러 사용자 · 여러 대일 때」에 들어가 해소됐습니다.
- 남은 것은 모두 문서끼리 어긋나는 ⚠️ 입니다. design 결정 11의 앞뒤 문장 엇갈림, tasks 6.1의 설정 개수, `restart` 주소 누락, 상태 `paused`, 「둘이다」인데 셋을 적은 것 등입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 일치하는가 | proposal 「Capabilities」 · 「위임 판단」이 project-drive-sync 요구 10개와 MODIFIED 2개에 하나씩 대응함. Q1~Q4 결정도 같은 말로 반영됨 | ✅ | — |
| A1-2 | 「되살리는 경우는 둘이다」 | project-drive-sync 「아카이브한 프로젝트를 되살린다」 첫 문단이 「둘」이라 하고 세 가지(단추 · 말/포크 · 예약 실행)를 적음 | ⚠️ | 「셋이다」로 고침 |
| A1-3 | `PRO_DRIVE_SYNC=off` 일 때 영구 삭제 | 스펙(「…한 번에 한 서버만 맞춘다」)은 off가 「새로 켜기 · 저절로 맞추기 · 지금 동기화 · 아카이브」를 멈춘다고만 씀. 코드는 영구 삭제(`purgeDue`)도 멈춤(`driveSyncWorker.js:145`) | ⚠️ | off일 때 유예가 지난 서버 사본도 지우지 않는다고 스펙에 한 줄 더함 |
| A2-1 | 흐름이 빠졌는가 | 권한 없음(DS-I-01 · 14) · 두 번 누름/동시(DS-I-05 · 08 · 23) · 실패(DS-I-07 · 12 · 22 · 16 · 21) · 빈 상태(켜기 전 띠, 테이블 없음 DS-I-10) · 상한 · 줄(DS-I-09 · 24) · 「준비 중」이 모두 시나리오로 있음 | ✅ | — |
| A2-2 | 유예 기간 안에 드라이브에서 지운 파일 열기 | 「…드라이브 사본으로 열고 내려받는다」는 유예 안에도 드라이브로 연다고만 씀. 그 파일이 드라이브에서 사라졌을 때 무엇을 보이는지(서버 사본으로 열기 / 「찾지 못했어요」)는 유예 뒤만 정해져 있음(chat-artifacts MODIFIED) | ⚠️ | 유예 안 결과를 한 줄로 정함(구현자가 위임 판단으로 정할 수 있음) |
| A3-1 | 여러 사용자 · 여러 대 · 상한 | 임대(일마다 토큰) · 회사/서버 상한 · 줄 · 받기 상한(DB 잠금) · 테넌트 경계 · 한 대 한계와 확장 길이 스펙과 design에 있음 | ✅ | — |
| A3-2 | 권한 · 개인정보 | 서버 확인(owner_only/404), 계정 주소는 켠 사람에게만, 동기화 파일 목록에 있는 경로만 열기, 토큰 남기지 않음(DS-I-06), 공개 주소 없음 | ✅ | — |
| A3-3 | 설정 · 문서 | 설정 값 14개가 기본값과 함께 `server/.env.example:87-100`, `install/.env.example:118-131`(`DRIVE_*` 접두어), `install/docker-compose.yml`, `install/README.md` 에 있음 | ✅ | — |
| A3-4 | 휴대폰 · 밤 · 영어 | 「휴대폰 · 밤 테마 · 영어 화면에서 읽힌다」, F-ADS-02 · 04 · 05 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | project-room 「프로젝트마다 프로젝트 폴더가 하나 있다」, chat-artifacts 「프로젝트의 산출물은 프로젝트 폴더의 파일이다」 모두 원문 전체와 시나리오(F-PF-01~03 · 33 · 34)를 그대로 두고 문장과 시나리오만 더함 | ✅ | — |
| A4-2 | project-thread-delete와 같은 판정 | 「결과를 계속 쓰는 곳이 있는 프로젝트는 지우지 않는다」의 `busy` · `busy_task` · `scheduled` 를 끝남 판정과 직접 아카이브 거절에 그대로 인용함 | ✅ | — |
| A4-3 | file-download | 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」 — 비공개 사본과 10분 서명 주소로 지킴 | ✅ | — |
| A4-4 | folder-trash와의 관계 | folder-trash 「휴지통 이동과 영구 삭제 시 … 저장소 사본을 보호한다」는 카드가 가리키는 사본을 남김. 아카이브 영구 삭제는 드라이브에 있는 경로의 카드 사본을 지움. 다만 이것은 폴더 휴지통이 아닌 따로 된 길이고, chat-artifacts MODIFIED와 design 결정 9에 예외로 적혀 있음 | ⚠️ | folder-trash 요구에 「프로젝트 아카이브 길은 project-drive-sync를 따른다」는 참조를 한 줄 두면 덜 헷갈림 |
| A4-5 | google-connect | 「에이전트는 사용자 자신의 Google Drive에 파일을 올리고…」와는 별개라고 스펙에 밝힘. 새 범위를 요청하지 않음 | ✅ | — |
| A5-1 | 열린 change와 겹침 | edge-step-condition은 단계 조건 스펙(edge-condition-run · edge-step-condition)만 바꿈. 같은 스펙 · 화면 · API 가 없음 | ✅ | — |
| A5-2 | 짝 change artifacts-download-all | 같은 상자 머리를 쓰고, zip의 아카이브 갈래는 병합 뒤로 미룸(design 결정 13, tasks 6.5, 위임 판단) | ⚠️ | 늦게 병합하는 쪽이 tasks 6.5를 반드시 닫음 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 것을 다시 쓰는가 | design 「재사용」 표: `googleAccessToken` · 점진 동의 `drive_upload` · `driveUpload/driveList/driveRefusal` · `every` + advisory lock · `for update skip locked`(agenda 꼴) · `projectRefusal` · `keepFiledCards/dropStored(except)`(`folders/trash.js:373,398`) · `privateStore` | ✅ | — |
| B1-2 | 드라이브 바이트를 받는 길이 하나인가 | `driveBytes`(`google.js:631`)는 `openDriveOutput` 과 합쳐짐(`driveOutputs.js:83`). 그러나 기존 에이전트 텍스트 읽기가 아직 따로 `alt=media` 와 `export` 를 부름(`google.js:472,483`). 목적(텍스트 추출)이 달라 두 번째 구현이라고 단정하지는 않음 | ⚠️ | 텍스트 읽기의 바이트 받기도 `driveBytes` 로 모으는 일을 후속으로 남김 |
| B2-1 | 상태를 두는 곳 | 동기화 상태는 새 테이블 둘에만 둠. 폴더 행 `settings`(GitHub 동기화)와 겹치지 않음. 까닭은 결정 4의 「고르지 않은 안」에 있음 | ✅ | — |
| B2-2 | 폴더 휴지통 영구 삭제의 계약 | `dropStored` 의 `except` 는 아카이브 길에서만 넘김. 기존 영구 삭제의 회귀 시험은 tasks 4.2에 있음 | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽는가 | `driveSync.js` · `driveSyncWorker.js` 의 `test/includes` 는 UUID · 상태 코드 · 까닭 코드 비교뿐임. 구글 한도는 오류 reason 코드 집합(`driveSync.js:188`)이라 구조로 판단함. `hd` 는 사용자 정보 필드로 읽고 메일 낱말로 짐작하지 않음(`google.js:644`) | ✅ | — |
| B3-2 | design 형식 | ADR 머리말 · Context · Goals · Decisions(결정마다 고르지 않은 안) · classDiagram · sequenceDiagram 2개(실패와 다른 길 포함) · 배포 flowchart · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음 | ✅ | — |
| B3-3 | 무거운 일은 작업 파드에 | 일꾼이 Lite 서버 안에서 돎. 헌법 제5조 예외와 옮길 길을 위임 판단으로 적음(결정 5, proposal) | ⚠️ | 폴더 저장소를 옮기는 change에서 추적 |
| B3-4 | 말로 시작한 되살리기는 회사 상한 밖 | 스펙과 결정 11에 까닭(사람이 기다림)이 있고, 한 프로젝트에 하나는 임대가 지킴 | ⚠️ | 서버마다 동시 되살리기 상한을 두는 것을 고려 |
| B3-5 | 공개 저장소의 이메일 | tasks 6.4에 데모 계정 주소가 그대로 적힘. 시험 계정으로 보임 | ⚠️ | `<데모 계정>` 으로 일반화 |
| B4-1 | design 결정 11이 스스로 엇갈림 | `design.md:260` 이 「말 · 포크 · 예약이 시작한 되살리기는 … 임대를 바로 잡는다」 뒤에 「되살리기는 일꾼 줄에 들어간다」를 그대로 둠(지난 검증 B4-1이 아직 남음) | ⚠️ | 뒤 문장을 「주인 단추의 되살리기는 일꾼 줄에…」로 고침 |
| B4-2 | 「새 폴더로 다시 시작」 주소 | 스펙은 주인 전용 동작으로 적고, classDiagram · 코드에는 `restart` 가 있음. proposal Impact의 API 목록과 design 결정 12의 주소 · 권한 목록에는 빠짐 | ⚠️ | 두 곳에 `POST …/drive-sync/restart` 를 더함 |
| B4-3 | 상태 값 | design 결정 4는 `on · paused · stopped · archived`. classDiagram과 코드(`driveSync.js:30`)는 `on · stopped · archived` | ⚠️ | 결정 4에서 `paused` 를 뺌 |
| B4-4 | tasks와 설정 개수 | tasks 6.1은 「새 설정 값 8개」, 실제는 14개이고 docker-compose 도 해당함(지난 검증 B4-2가 아직 남음) | ⚠️ | 6.1 문구를 고침 |
| B4-5 | 요구와 설계가 하나씩 맞는가 | 켜기 · 맞추기 · 뒤처짐 · 임대 · 상한 · 아카이브(대조 → 한 트랜잭션 표시 → 유예 → 다시 대조 → 영구 삭제) · 열기(상한 · 같은 판 다시 쓰기) · 되살리기 · 끄기가 결정 1~13, tasks 1~5와 하나씩 대응함 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 14:33 · 단계 all · 모델 opus · 113초 · docs=15f15d6f0ac6d933 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
