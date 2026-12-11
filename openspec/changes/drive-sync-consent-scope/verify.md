# 검증 — drive-sync-consent-scope (2026-12-11 21:04 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(google-connect, project-drive-sync) · design · tasks · 탐침 기록을 읽었습니다. 관련 기존 스펙(google-connect · project-drive-sync · sheet-panels · agent-tools)과 코드(`server/lib/mail.js` · `sheetPanels/gsheet.js` · `driveSync.js` · `driveWrite.js` · `vault.js` · `mcp/connectors/google.js`)도 대조했습니다.

- **원인과 해법:** 원인 진단(`drive.file`+`youtube.readonly` 동시 요청, `include_granted_scopes` 합침)과 해법(동의를 둘로 나누고 보관함 항목을 따로 둠)은 탐침 근거가 분명합니다. 해법은 기존 동의·저장 경로를 다시 씁니다.
- **❌ 없음:** 막아야 할 모순이나 원칙 위반은 찾지 못했습니다.
- **⚠️ 가장 중요한 것:**
  - Drive 올리기 연결의 갱신이 거절됐을 때 항목을 지우는 일이, 동시에 다시 허용한 새 항목까지 지울 수 있습니다.
  - sheet-panels 스펙에 맞춤 델타가 없습니다.
  - proposal 형식이 config rules에서 벗어납니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 방향이 일치함 | proposal 「What Changes」(기존 연결 기능 줄지 않게) ↔ google-connect ADDED 「Google 이 함께 받지 않는 권한은 한 동의 화면에 묻지 않는다」, GS-SC-02(기본 연결 그대로) | ✅ | — |
| A1-2 | 「로그인 계정으로 다시 연결」이 기본 범위만 묻는 것과, 같은 계정이면 시트 쓰기를 다시 넣는 것이 서로 부딪치지 않음 | google-connect MODIFIED 「Google 연결은 로그인한 계정으로 한 번에 하고…」 본문(`login_hint` = 연결된 계정일 때만 넣음) ↔ GS-SC-03 | ✅ | — |
| A1-3 | 새 연결은 올리기 권한을 한 번 더 받아야 함(11-30 의도인 「한 번에」보다 한 단계 늘어남) | design 「Risks」 1번째, MODIFIED 「업로드 범위가 없다」(새 연결도 처음에는 없다) | ⚠️ | 까닭이 design에 적혀 있습니다(지금은 그 한 번의 연결도 막혀 있음). proposal 「What Changes」에도 한 줄 적으면 PO가 보기 쉽습니다 |
| A1-4 | proposal에 코드 요약 문장이 있고 Capabilities · Impact 절이 없음 | proposal 「Why」 2번째 항목(`server/lib/mail.js` `googleAuthUrl` …), `openspec/config.yaml` rules.proposal, `schemas/spec-driven-lite/schema.yaml` proposal 절 | ⚠️ | 코드 요약은 design으로 옮기기. Capabilities(Modified: google-connect · project-drive-sync)와 Impact(`POST /api/auth/google/connect` · 보관함 · 동기화 띠) 절 추가 |
| A2-1 | 실패 · 취소 · 빈 상태 · 권한 흐름 | GS-SC-04(다른 계정) · 06(거절) · 08(거두어짐) · 09(기본 연결 없음 · 다른 권한과 함께 · 서버 브라우저), DS-I-26 | ✅ | — |
| A2-2 | 같은 일을 두 번 · 동시에 할 때 | GS-SC-07(다시 허용하면 항목 하나로 바꿈) | ⚠️ | 갱신 거절(`invalid_grant`)로 항목을 지우는 순간, 다른 탭이나 서버에서 막 다시 허용해 저장한 새 항목까지 지울 수 있습니다. 「거절된 갱신 토큰과 같은 항목일 때만 지운다」를 요구나 design에 적기 |
| A2-3 | 회사 OAuth 클라이언트가 바뀌어 Drive 올리기 연결을 갱신할 수 없을 때 | design 결정 2(`invalid_grant`만 정함). 코드에서는 기본 연결이 같은 상황을 `google_expired`로 처리함(`server/lib/mail.js` 84-85행) | ⚠️ | 올리기 연결이 이때 `drive_upload_scope`인지 `google_expired`인지 한 줄로 정하기 |
| A3-1 | 보안 · 개인정보 | ADDED(토큰은 보관함 밖에 남기지 않음), MODIFIED(새 항목도 같은 종류의 정보를 봉투 암호화로 보관), 회사 · 클라이언트 함께 저장 | ✅ | — |
| A3-2 | 저절로 지우는 일의 감사 기록 | design 결정 2(`invalid_grant`면 항목 삭제). `vault.js` `deleteItem`은 감사 기록을 남김 | ⚠️ | 자동 삭제도 `deleteItem` 경로로 해서 감사 기록(누가 · 까닭)이 남는다고 적기 |
| A3-3 | 여러 대 · 운영 설정 | design 「여러 사용자 · 여러 대일 때」(동의 상태는 서버 메모리 — 기존 한계로 적혀 있음). 새 환경 변수 없음 | ⚠️ | 이미 적힌 기존 한계라 그대로 둬도 됩니다(sheet-panels에도 같은 기록) |
| A4-1 | MODIFIED가 원래 시나리오를 빠짐없이 옮김 | google-connect 두 요구(시나리오 9개 · 9개), project-drive-sync 「…동기화를 켠다」(5개+DS-I-25), 「…토큰은 어디에도 남기지 않는다」(2개+DS-I-26) | ✅ | — |
| A4-2 | sheet-panels 「시트 쓰기 권한은 따로 허용받는다」와 계약이 어긋남 | 그 요구는 「`scopes`는 정해진 이름(`sheets`)만 받는다」 · 「기존 범위에 추가(이전 허용 범위 유지)」라고 하는데, 이 change는 `drive_upload`를 함께 보내면 400이고 `include_granted_scopes`를 쓰지 않고 시트 쓰기를 직접 넣음 | ⚠️ | sheet-panels MODIFIED 델타를 더해 허용하는 이름(`sheets` · `drive_upload`, 함께 보내면 400)과 「직접 다시 넣어 유지」를 맞추기 |
| A4-3 | 델타 안의 구분선 | project-drive-sync 델타 92행 `---`가 DS-I-07과 DS-I-26 사이(같은 요구 안)에 있음 | ⚠️ | 지우기. 아카이브 병합 뒤 요구 경계가 헷갈립니다 |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/edge-step-condition`(edge-condition-run · edge-step-condition)은 같은 스펙 · 화면 · API를 건드리지 않음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 동의 판정과 저장을 다시 씀 | `server/lib/sheetPanels/gsheet.js` `consentResult` · `saveGoogleConsent`(이미 `drive_upload` 갈래 있음), `googleAccount.js` 49행 `consent_no_drive_upload` · `consent_other_account` | ✅ | — |
| B1-2 | 토큰 갱신 · 보관함 · 감사를 다시 씀 | `server/lib/mail.js` `googleAccessToken`(사이트만 받게 넓힘), `vault.js` `putItem` · `listItems`(종류와 사이트로 거르지 않음을 확인) | ✅ | — |
| B1-3 | 동기화와 에이전트 쓰기의 토큰 주입 | `driveSync.js` 213행 `deps.token`, `driveWrite.js` `{token: d.token}`, `google.js` `gapi({token})`. 이미 있는 주입점을 둘(쓰기 · 읽기)로 나눔 | ✅ | — |
| B2-1 | 같은 상태를 두 곳에서 다룸 | 기본 연결(`google`)과 Drive 올리기(`google-drive-file`) 항목. 「같은 계정일 때만 쓴다」로 판정을 `grantOf` 한 곳에 모음(design 결정 2) | ✅ | `getSecret(...,'oauth',vaultSite)`를 직접 읽는 곳(`mcp/connectors/google.js` 25 · 48행, `mailCard.js` 112행)은 기본 연결용이라 그대로 둬도 됩니다. 구현 때 쓰기 경로가 이곳을 거치지 않는지만 확인하기 |
| B2-2 | 기존 계약 유지 | 동기화 읽기는 기본 연결의 `drive.readonly`(앞 change 결정 11). `other_account`는 기본 연결 계정으로 판정 | ✅ | — |
| B3-1 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · Decisions(「선택하지 않은 안」) · classDiagram · sequenceDiagram 2개 · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과 | ✅ | — |
| B3-2 | 「지금 코드에 있는 것만 그린다」 | classDiagram의 `driveFileToken` · `driveReadToken` · `deps.readToken`은 아직 코드에 없음(`driveSync.js`에는 `deps.token`만 있음) | ⚠️ | 구현 전 초안이라는 표시가 있고 tasks 4.1로 맞춘다고 했으니, 구현 뒤 그림을 코드와 맞추기 |
| B3-3 | 뜻을 정규식 · 낱말로 읽는 코드 | 판정 근거가 범위 문자열과 OAuth 오류 코드(`invalid_grant`) 같은 구조뿐임 | ✅ | — |
| B3-4 | 여러 사용자 · 회사 · 상한 | 상태는 보관함(DB), 항목에 회사 · 클라이언트를 둠, 사람마다 갱신 토큰 하나 더(Google 한도 100에 비해 작음) | ✅ | — |
| B4-1 | 요구와 설계의 일치 | 결정 1~4 ↔ ADDED 각 항목 · DS-I-25 · DS-I-26 | ✅ | — |
| B4-2 | tasks의 시험 연결 | tasks 1.3은 `grantOf` 수준. DS-I-26(띠 · 시트에 「Drive 에 올리기 허용」, 다시 허용하면 다음 차례에 이어서)을 확인하는 흐름 시험이 따로 없음 | ⚠️ | 3.1에 DS-I-26 · DS-I-07(처음 계정으로 돌아오면 올리기 연결을 다시 씀)을 더하기 |
| B4-3 | 허용한 뒤의 실제 Google 동작은 확인 못 함 | 탐침은 동의 단추를 누르지 않음(`research/google-scope-probe.md`). `drive.file`을 따로 허용한 계정이 그 뒤 기본 연결(YouTube 포함)을 다시 받을 때 열리는지는 탐침 D(반대 방향)로만 짐작함 | ⚠️ | 시험 계정으로 3.4에서 「올리기 허용 → 다시 연결」을 실제로 한 번 확인하기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-11 21:04 · 단계 all · 모델 opus · 181초 · docs=281de91b26c89d00 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
