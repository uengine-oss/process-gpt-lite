# 검증 — drive-sync-consent-scope (2026-12-11 21:27 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(google-connect, project-drive-sync) · design · tasks 를 읽었습니다. 기존 스펙 `google-connect` · `project-drive-sync` · `agent-tools` 와 맞대어 보고, 바뀐 코드(`server/lib/mail.js` · `sheetPanels/gsheet.js` · `routes/googleConnect.js` · `driveSync.js` · 가짜 Google)도 확인했습니다. 원인 탐침, 범위 나누기, 「Drive 올리기 연결」을 보관함에 따로 두는 설계가 요구 · 코드 · 시험과 맞습니다. 모순이나 원칙 위반은 없습니다. 고치면 좋은 것은 문구가 덜 맞춘 곳 몇 개(project-drive-sync 「같은 동의 화면」 · 읽기 대체 경로)와, 앞부터 있던 한계(동의 상태가 서버 메모리에 있음)입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 「원인 가리기 → 고치기」와 델타가 같은 결론 | proposal 「What Changes」 · google-connect ADDED 「Google 이 함께 받지 않는 권한은 한 동의 화면에 묻지 않는다」 · research/google-scope-probe.md A~O | ✅ | — |
| A1-2 | 「두 단추는 기존 Google 연결과 **같은** 동의 화면을 연다」와 바로 뒤 「Drive 에 올리기 허용은 권한만 **따로** 묻는 동의」가 서로 어긋나게 읽힘 | project-drive-sync MODIFIED 「프로젝트 주인이 … 동기화를 켠다」 연결과 범위 셋째 줄 | ⚠️ | 「같은 동의 경로(연결 시작 · 콜백)를 쓰고, 끝나면 그 프로젝트 화면으로 돌아온다」로 고치기 |
| A1-3 | 읽기 토큰의 대체 경로(기본 연결에 드라이브 읽기가 없으면 drive.file 연결로 읽음)가 요구1에만 있고, 요구2는 「읽기와 계정 확인은 기본 연결로」라고만 씀 | project-drive-sync 「동기화를 켠다」 · 「동기화는 켠 사람의 Google 연결로 하고, 토큰은 어디에도 남기지 않는다」 | ⚠️ | 요구2에 대체 경로를 한 구절로 더하거나, 요구1을 가리키기 |
| A1-4 | proposal 은 회귀 E2E 가 「실제 Google 동의 화면이 오류 없이 뜨는지까지」 본다고 하지만, 정기 시험은 가짜 Google 이고 실제 Google 확인은 손으로 한 탐침 1회 | proposal 「What Changes」 · design 결정 5(까닭 적음) | ⚠️ | proposal 문구를 design 결정 5와 맞추기 |
| A2-1 | 취소 · 다른 계정 · 거두어짐 · 기본 연결 없음 · 다른 권한과 함께 · 서버 브라우저 · 다시 허용(항목 하나) · 지우기 흐름이 시나리오로 있음 | google-connect GS-SC-01~09 · project-drive-sync DS-I-25 · DS-I-26 · DS-I-07 | ✅ | — |
| A2-2 | 같은 사람이 두 동의를 거의 동시에 마치는 경우: 항목 하나를 덮어쓰는 것만 정함(「항목은 하나다」), 따로 된 시나리오는 없음 | google-connect ADDED 「다시 허용하면 … 항목은 하나다」 | ⚠️ | 위험이 낮음. 필요하면 「뒤에 온 것이 남는다」 한 줄 |
| A3-1 | 권한은 서버가 확인함(drive_upload 혼자 · here/phone 만 → 400, 기본 연결 없음 → 409, 다른 계정 → 저장 안 함) | `server/routes/googleConnect.js` connect · `gsheet.js` saveGoogleConsent | ✅ | — |
| A3-2 | 여러 대: 동의를 기다리는 상태가 서버 메모리에 있음(앞부터 있던 한계) | design 「여러 사용자 · 여러 대일 때」(바꾸지 않는다고 까닭 적음) · google-connect 「연결은 로그인한 사람에게 붙는다」 | ⚠️ | 이번 범위 밖. 앱 서버를 늘릴 때 Redis 로 옮기는 일을 따로 change 로 |
| A3-3 | 개인정보: 기본 연결을 지우거나 계정을 옮겨도 drive.file 갱신 토큰이 보관함에 남고 Google 쪽에서도 거두지 않음 | design Risks 마지막 항목(까닭 적음) | ⚠️ | 보관함 항목이 보이고 지울 수 있어 받아들일 만함. 기본 연결을 지울 때 안내 한 줄을 고려 |
| A3-4 | 다국어: 보관함 목록에 사이트 이름 `google-drive-file` 이 그대로 보임(영어 · 한국어 이름 없음) | design 결정 2 「google-drive-file · 연결」 · `src/components/SettingsSheet.vue` kindLabel | ⚠️ | 「Google Drive 올리기」 같은 이름을 양쪽 언어로 보이기(화면 손질) |
| A3-5 | 운영 설정 · 환경 변수 변화 없음 | design 결정 6 · 「배포 변화 없음」 | ✅ | — |
| A4-1 | MODIFIED 「Google 연결은 로그인한 계정으로 한 번에 …」가 원문 문장 · 시나리오 9개를 모두 옮기고, 범위 · 시트 쓰기 다시 넣기 · 저장 정보만 바꿈 | openspec/specs/google-connect/spec.md:89-134 대비 | ✅ | — |
| A4-2 | MODIFIED 「에이전트는 사용자 자신의 Google Drive에 …」가 원문을 옮기고 「범위만 추가」를 「따로 된 연결」로 바꿈. 시나리오 9개가 그대로 있음 | google-connect spec.md:258-304 대비 | ✅ | — |
| A4-3 | MODIFIED project-drive-sync 두 요구가 원문 시나리오(F-ADS-01 · DS-I-01/02/18/03 · DS-I-06/07)를 모두 옮김. 다만 DS-I-07 과 DS-I-26 사이에 원문에서는 요구 사이를 나누던 `---` 가 요구 안에 끼어 있음 | 델타 project-drive-sync spec.md:92 | ⚠️ | `---` 를 DS-I-26 뒤로 옮기기(아카이브 때 꼴이 깨지지 않게) |
| A4-4 | 다른 스펙과 부딪침 없음: `agent-tools` 의 「Drive 에 올리기 허용」 단추 계약과 맞음, `서버 브라우저에서 한 번에 연결한다` 와도 맞음(기본 연결만) | openspec/specs/agent-tools/spec.md:57 · google-connect 「서버 브라우저에서 한 번에 연결한다」 | ✅ | — |
| A5-1 | 열린 change `edge-step-condition` 은 Google · Drive · 연결과 겹치지 않음 | openspec/changes/edge-step-condition/** (관련 낱말 없음) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 토큰 갱신을 두 번째로 만들지 않고 기존 `tokenOf` 를 사이트 인자로 넓혀 기본 · 올리기 연결이 같이 씀 | `server/lib/mail.js:100-124` | ✅ | — |
| B1-2 | 동의 판정 · 저장 · 계정 비교는 기존 `consentResult` · `saveGoogleConsent` · `otherAccount`/`sameAccount` 에 갈래만 더함. 보관함은 기존 `putItem`/`deleteItem`(감사 기록 포함)을 씀 | `server/lib/sheetPanels/gsheet.js:304-365` | ✅ | — |
| B1-3 | 화면 · 확인 창 · 오류 코드를 새로 만들지 않음(`drive_upload_scope` · `consent_other_account` · `consent_no_drive_upload` 기존) | design 「재사용」 · `driveSync.js:175,343,367` | ✅ | — |
| B1-4 | Process GPT 본판에 같은 범위 나누기 구현이 있는지 | 이 저장소 밖 | ⚠️ | 확인 못 함 |
| B2-1 | 「올리기 가능」 판정과 실제 쓰기 토큰이 한 규칙(`uploadVia`)을 같이 써서, 같은 상태를 두 곳에서 다루지 않음 | `mail.js:130-146` · `gsheet.js:118` | ✅ | — |
| B2-2 | 올리기 연결 거두어짐(`drive_upload_scope`)과 기본 연결 만료(`google_expired`)를 섞지 않음. `other_account` 는 기본 연결로 먼저 판정해 기존 DS-I-07 계약을 지킴 | `mail.js:113-118` · `driveSync.js:541` · design 결정 4 | ✅ | — |
| B2-3 | 보관함 「항목마다 독립」 계약을 바꾸지 않음(연쇄 삭제 없음, 까닭 적음) | design Risks | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽는 코드가 없음: 판정이 범위 문자열 · OAuth 오류 코드 `invalid_grant` 같은 구조 값뿐 | `mail.js:50,114` · `fake-google.mjs` | ✅ | — |
| B3-2 | design 꼴: Context · Goals/Non-Goals · 고르지 않은 안이 딸린 Decisions · classDiagram · sequenceDiagram 2개(실패 · 다른 길 포함) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 절 · Risks · 결과 | design.md | ✅ | — |
| B3-3 | ADR 머리말의 결정 기록이 `D-MMDD-NN` 꼴이 아니라 「위임 판단」으로만 적힘 | design.md:4 · config.yaml context ADR | ⚠️ | 결정 번호를 매기거나 「위임 판단 — 번호 없음」을 분명히 |
| B3-4 | proposal 「Why」가 내부 함수 · 상수 이름(`googleAuthUrl` · `GOOGLE_SCOPES` · `EXTRA_SCOPES`)과 파일 경로로 코드를 요약함 | proposal.md:19 · config.yaml rules.proposal | ⚠️ | 서비스 · API 수준 문장으로 바꾸기(이름은 design 으로) |
| B3-5 | 공개 저장소: 탐침 기록 · 사진에 계정 주소 · 클라이언트 값이 없음(가렸다고 적음). proposal 에 사용자 화면 녹화의 Drive 링크가 있음 | research/google-scope-probe.md:8 · proposal.md:12 | ⚠️ | 녹화 링크는 내부 보드로 옮기거나 지우기 |
| B4-1 | 요구(기본 범위 · 따로 된 동의 · `include_granted_scopes` 금지 · 시트 쓰기 다시 넣기 · 같은 계정만 · 거두어지면 지움 · 오프라인 갱신 · 보관함 항목)마다 design 결정과 코드 · 시험(tasks 1.1~3.4)이 있음 | design 결정 1~5 · tasks.md | ✅ | — |
| B4-2 | design 결정 4의 「`other_account` 는 기본 연결 계정으로 먼저 판정」이 스펙에는 시나리오로만 드러남(DS-I-07) | design 결정 4 · project-drive-sync DS-I-07 | ⚠️ | 필요하면 요구2에 한 구절. 행동은 기존 계약과 같음 |
| B4-3 | tasks 4.2(영상)가 아직 열려 있음 | tasks.md:19 | ⚠️ | 아카이브 전에 마치기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-11 21:27 · 단계 all · 모델 opus · 130초 · docs=b6e989d421409e78 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
