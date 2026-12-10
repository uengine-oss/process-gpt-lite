# 검증 — artifacts-drive-sync (2026-12-10 13:36 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개(project-drive-sync 새 능력, chat-artifacts · project-room MODIFIED) · design · tasks를 읽었습니다. 관련 기존 스펙(file-download · folder-trash · project-thread-delete · google-connect · chat-folder-put)과 바뀐 코드(`server/lib/driveSync.js` · `driveSyncWorker.js` · `agent.js` · `projectForks.js` · `driveOutputs.js`)도 대조했습니다. 요구 · 설계 모두 뼈대가 탄탄하고 사용자 결정 Q1~Q4가 반영되어 있습니다. 모순이나 원칙 위반(❌)은 찾지 못했습니다. 다만 세 가지는 고치는 것이 좋습니다.
- 아카이브 판정을 읽지 못하면 턴을 그대로 진행하는 코드(fail-open)
- 문서가 적힌 사실과 다른 곳: `install/.env.example`, `restart` 주소 누락, `paused` 상태, 결정 11 끝 문장
- 아카이브 산출물 내려받기 주소 규칙이 file-download 스펙에 없음

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 스펙 델타 범위 · 결정 일치 | proposal 「Capabilities」 · 「확인할 것」 Q1~Q4 ↔ project-drive-sync 각 요구 | ✅ | — |
| A1 | proposal API 목록에 「새 폴더로 다시 시작」 주소가 없음 | proposal Impact `{now,overwrite,archive,postpone,restore}`. 스펙 「…켠 사람의 Google 연결로 하고…」의 「새 폴더로 다시 시작」(주인만), design 그림 Routes는 `restart` | ⚠️ | proposal · design 결정 12 주소 목록에 `POST …/drive-sync/restart` 추가 |
| A1 | 주인만 할 수 있는 「되살리기」 단추와, 함께하는 사람이 말 · 포크로 시작하는 되살리기 | 「아카이브한 프로젝트를 되살린다」, proposal 위임 판단 | ✅ | 까닭이 위임 판단으로 적혀 있어 모순이 아님 |
| A2 | 요구마다 시나리오와 관찰 가능한 결과가 있음. 권한 없음 · 같은 일 두 번 · 동시 · 실패 · 서버 멈춤 · 경합이 들어 있음 | DS-I-01 · 05 · 08 · 15 · 16 · 20 · 23 | ✅ | — |
| A2 | 유예 기간 안에 드라이브에서 파일이 사라졌을 때 카드 열기 결과가 정해져 있지 않음 | chat-artifacts 델타는 「유예 기간이 지난 뒤」만 정함. 「…드라이브 사본으로 열고 내려받는다」는 「유예 기간 안에도 드라이브 사본으로」 | ⚠️ | 유예 기간 안에는 서버 사본으로 열지, 「찾지 못했어요」로 할지 한 줄 추가 |
| A2 | 이미 켠 프로젝트에 다시 「켜기」를 보낼 때의 결과가 정해져 있지 않음 | 「프로젝트 주인이 … 동기화를 켠다」 | ⚠️ | 같은 상태를 돌려준다(멱등)는 시나리오 한 줄 추가 |
| A3 | 권한 · 개인정보 | 서버 확인, 404/403, 계정 주소는 켠 사람에게만, 파일 행에 있는 경로만, 토큰을 남기지 않음(DS-I-06 · 14) | ✅ | — |
| A3 | 여러 대 · 상한 · 줄 · 「준비 중」 · 테이블 없음 · 기능 끄기 | 「…한 번에 한 서버만 맞춘다」 | ✅ | — |
| A3 | 사람별 상한이 없음(서버 · 회사 상한만 있음) | config.yaml context 「사람별, 회사별, 전체 상한」. design 「상한과 줄」 | ⚠️ | 회사 상한 1과 요청 시각 순서(FIFO)로 대신한다는 까닭을 design에 「위임 판단」으로 적기 |
| A3 | 설정 문서: `install/.env.example`에 `PRO_DRIVE_*`가 하나도 없음 | Grep 결과 server/.env.example · install/README.md · docker-compose.yml 은 11개씩, install/.env.example 은 0개. proposal · design 「모두 … install/.env.example … 에 적었다」 | ⚠️ | 그 파일에도 적거나 문서의 주장을 고치기. tasks 6.1 「8개」도 실제 11개 |
| A3 | 휴대폰 · 밤 테마 · 영어 | 「휴대폰 · 밤 테마 · 영어 화면에서 읽힌다」, F-ADS-02 · 04 · 05 | ✅ | — |
| A4 | MODIFIED 두 델타가 원래 요구를 빠짐없이 옮김 | `specs/project-room` 「프로젝트마다 프로젝트 폴더가 하나 있다」 본문 · F-PF-01~03, `specs/chat-artifacts` 「프로젝트의 산출물은 프로젝트 폴더의 파일이다」 본문 · F-PF-33 · 34가 원문 그대로 남고 덧붙이기만 함 | ✅ | — |
| A4 | 기존 스펙 인용이 맞음 | project-thread-delete 「결과를 계속 쓰는 곳이 있는 프로젝트는 지우지 않는다」, google-connect 「에이전트는 사용자 자신의 Google Drive에 파일을 올리고 폴더를 만든다」(별개라고 밝힘) | ✅ | — |
| A4 | 아카이브 산출물 내려받기 주소가 file-download 규칙에 없음 | file-download 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」는 비공개 카드는 열 때 받은 10분 주소를 쓰지 않고 단추를 누를 때 새로 받으라고 하며, 쓸 주소를 하나씩 정함. 이 change는 「10분 서명 주소」만 말함 | ⚠️ | 내려받기 단추가 `GET …/drive-sync/file` 을 새로 부른다는 것을 델타에 적거나, file-download MODIFIED에 갈래 하나 추가 |
| A4 | 영구 삭제 중 되살리기: 폴더 휴지통은 거절, 이 기능은 최대 90초 기다림 | folder-trash 「영구 삭제 전에 … 삭제 중에는 되살리기를 거절하며…」 ↔ 「아카이브는 … 유예 기간 뒤에 지운다」 | ⚠️ | 대상(폴더 휴지통 / 프로젝트 아카이브)이 달라 충돌은 아님. 다르게 정한 까닭(사람이 기다림)을 design 결정 9에 한 줄 |
| A5 | 열린 change edge-step-condition과 겹침 | 그 change는 온톨로지 간선 · 실행 · sql/047 을 바꿈. 이 change는 산출물 상자 · 드라이브 · sql/082. 같은 스펙 · 화면 · API 없음 | ✅ | 짝 change `artifacts-download-all`(다른 작업 트리)은 결정 13 · tasks 6.5에 병합 순서가 적혀 있음 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 토큰 · 범위 · 동의를 기존 것으로 씀 | `driveSync.js` → `mail.js` `googleAccessToken`, `sheetPanels/gsheet.js` `grantOf`, `EXTRA_SCOPES.drive_upload` | ✅ | — |
| B1 | 드라이브 바이트 받기를 한 곳으로 모음 | `driveOutputs.js:13·83` 이 `google.js` `driveBytes` · `DRIVE_EXPORT` 를 씀(두 번째 받기 길 없음) | ✅ | — |
| B1 | 영구 삭제 · 권한 · 거절 · 알림을 기존 부품으로 씀 | `folders/trash.js` `keepFiledCards` · `dropStored(except)`, `projectFolder.js` `ensureFor` · `purgeFor`, `roomTrash.js` `projectRefusal`, `projectMembers.js` `projectFor`, `notify.js`, `privateStore.js` | ✅ | — |
| B1 | 정기 실행 · 집기 틀을 다시 씀 | `driveSyncWorker.js` 의 `forEachTenant` · `pg_advisory_xact_lock` · `for update skip locked` · `pg_try_advisory_lock`(purge) | ✅ | — |
| B2 | 폴더 휴지통의 기존 영구 삭제 계약을 깨지 않음 | `dropStored` 의 `except` 는 아카이브 길에서만 줌. 회귀 시험 tasks 4.2 | ✅ | — |
| B2 | 상태를 두는 곳이 하나 | `pro_drive_syncs` · `pro_drive_sync_files` 만 씀(폴더 `settings` · 프로젝트 행과 겹치지 않음, 결정 4 「고르지 않은 안」) | ✅ | — |
| B3 | design 형식 | ADR 머리말 · Context · Goals · Decisions(결정마다 고르지 않은 안) · classDiagram · sequenceDiagram 2개 · 배포 flowchart · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음 | ✅ | — |
| B3 | 머리말에 결정 기록 ID(D-MMDD-NN)가 없음 | design 2~4행. tasks 0.1 은 「D-1210-NN 을 남긴다」를 [x]로 표시 | ⚠️ | ID를 넣거나 tasks 표시를 고치기 |
| B3 | 사람 말의 뜻을 정규식 · 낱말로 읽지 않음 | `driveSync.js` 의 `.test` · `includes` 는 UUID · 상태 코드 · 까닭 코드(구조)뿐. `hd` 는 사용자 정보에서 읽고 메일 낱말로 짐작하지 않음(결정 2) | ✅ | — |
| B3 | 무거운 일을 앱 서버 안에서 돌림(헌법 제5조 예외) | 결정 5 · 「지금 한 대인 부분」에 까닭과 작업 파드로 옮길 길이 있음(위임 판단) | ⚠️ | 그대로 두되, 아키텍처 방향 C 묶음에 할 일로 연결 |
| B3 | 권한은 서버가 확인 | 결정 12. 코드 `driveSync.js:315-317` 의 owner 판정, `openArchived` 의 경로 행 확인 | ✅ | — |
| B4 | 요구 → 설계 대응 | 켜기 · 맞추기 · 일정 · 연결 · 임대 · 아카이브 · 대조 · 열기 · 되살리기 · 끄기가 각각 결정 1~12와 그림에 있음 | ✅ | — |
| B4 | 되살리기를 시작하지 못하면 턴이 그대로 진행됨(fail-open) | `driveSync.js:825` `rowOf().catch(() => null)` → 아카이브 판정을 못 하면 null(그대로 진행). `agent.js:2464` 도 `.catch(() => null)`. 스펙 「아카이브한 프로젝트를 되살린다」의 MUST NOT(되살리지 않은 채 턴이 프로젝트 폴더에 쓰지 않음)이 DB 오류 때 깨질 수 있음 | ⚠️ | 판정을 읽지 못하면 턴을 멈추고 「다시 시도」(fail-closed)로 바꾸고, 시험 한 줄 추가 |
| B4 | 결정 11 안에서 앞뒤 말이 다름 | 「말 · 포크 · 예약이 시작한 되살리기는 … 행 임대를 바로 잡는다」 ↔ 같은 문단 끝 「되살리기는 일꾼 줄에 들어간다」. 코드(`beforeTurn`)는 앞 말대로 임대를 바로 잡음 | ⚠️ | 끝 문장을 지우거나 「주인 단추만」으로 고치기 |
| B4 | 상태 값이 문서마다 다름 | 결정 4 는 `on · paused · stopped · archived`, classDiagram · 코드는 `on\|stopped\|archived` | ⚠️ | 결정 4 에서 `paused` 를 빼기 |
| B4 | 예약 실행의 되살리기가 실패하면 그 실행이 「실패」로 남는지 | `agent.js:2465` 는 `{stopped:'drive_restore'}` 를 돌려줌. 예약 실행 기록 쪽에서 이 값을 실패로 남기는지는 확인 못 함 | ⚠️ | DS-I-21 시험이 「실행 실패」 기록까지 단언하는지 확인 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 13:36 · 단계 all · 모델 opus · 161초 · docs=18a49d1cc517c712 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
