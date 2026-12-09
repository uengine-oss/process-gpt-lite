# 검증 — scheduled-login-consent (2026-12-10 01:40 · 단계 A+B)

## 요약
proposal · 새 스펙 · MODIFIED 델타 4개 · design을 기존 스펙(agent-browser · browser-handoff · guardrails · scheduled-task-run-and-telegram · agenda-reminders)과 대조했습니다. 구현 코드(`server/lib/scheduleLogins.js` · `server/routes/scheduleLogins.js` · `agent.js` · `browser.js`)와 설정 문서도 함께 봤습니다. 델타는 원래 요구를 빠짐없이 옮겼고, 사람 말의 뜻을 낱말 규칙으로 정하는 새 코드는 없습니다. 주의할 점은 셋입니다. 승인 기한 타이머와 거두기가 한 대에만 기대는 것(설계에 적혀 있음), 회사가 없는 옛 예약 행이 모든 회사에서 보이는 것, 결정 원장에 예약 이름(사람이 쓴 글)이 남는 것입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타가 같은 말을 함 | proposal 「What Changes」 · 「확인할 것 · 위임 판단」 ↔ `scheduled-login-consent` 여섯 요구 | ✅ | — |
| A1-2 | 다시 묻는 순서에 모순 없음(거둔 동의 · 「안 함」은 다시 묻지 않고, 만료 · 지문 바뀜 · 정책이 「묻기」로 바뀜은 한 번 다시 물음) | 「동의는 그 예약 · 그 사람 · 그 사이트에만 붙고…」의 「다시 묻는 순서」, SLC-U-03 · 04 · 07 · 26 | ✅ | — |
| A1-3 | 「지금 실행」이 라우터 모델이 고르면 사람 있음, 낱말 규칙이 고르면 사람 없음으로 갈림 | agent-browser 델타 「사람이 있을 때만…」, design 결정 3, Risks | ⚠️ | 위임 판단으로 까닭이 적혀 있습니다. 후속(낱말 규칙 걷어 내기)을 작업 보드에 올려 두면 좋습니다 |
| A2-1 | 취소 · 기한 지남 · 두 번 답하기 · 동시 답 · 권한 없음 · 예약 지움 · 판정 없음 · 사이트 없음 · 상한에 걸림 흐름이 모두 있음 | SLC-U-02 · 03 · 06 · 08 · 09 · 13 · 15 · 16 · 32, 「설정에서 허락하기」의 사이트 없음 문구 | ✅ | — |
| A2-2 | 요구마다 관찰할 수 있는 결과(카드 문구 · 409 `answered`/`capped` · 404 · `read_only_why` 문구)가 있음 | 새 스펙 전반 | ✅ | — |
| A3-1 | 권한을 서버가 확인함(주인만 · 다른 회사는 404 · 「묻기」 정책을 서버가 다시 읽음) | 「…무효가 있다」의 「주인만」, `scheduleLogins.js` ownSchedule · answer · grant · revoke | ✅ | — |
| A3-2 | 회사가 없는 옛 예약 행(`tenant_id` null)은 어느 회사 주소에서도 주인에게 보임 | `scheduleLogins.js` `coalesce(tenant_id,$3)=$3`(주석 「sql/022」), 스펙 「예약의 회사와 요청의 회사가 다르면 404」 | ⚠️ | 스펙에 「회사가 없는 옛 예약은 그 사람의 것으로 본다」는 예외를 한 줄 적거나, 옛 행의 회사를 채웁니다 |
| A3-3 | 개인정보: 결정 원장 줄에 예약 이름(사람이 쓴 글)이 남아 관리자가 봄. 기존 「기록」 줄은 「입력한 글은 남기지 않는다」 | 새 스펙 「바깥 상한」 · SLC-U-21, guardrails 「…정책 엔진의 항목이다」의 「기록」 정의 | ⚠️ | 카드나 설정에 「예약 이름이 관리자 기록에 보인다」고 밝히거나, 원장에는 예약 id만 남깁니다 |
| A3-4 | 설정 · 문서: 새 환경 변수 4개가 기본값과 함께 `server/.env.example` · `install/.env.example` · `install/README.md` · `install/docker-compose.yml`에 있음 | 각 파일의 `PRO_SCHEDULE_*` | ✅ | — |
| A3-5 | 다국어 · 휴대폰 390 · 밤 테마 | F-SLC-01 · 04, 「설정의 예약된 작업에서…」 | ✅ | — |
| A3-6 | 여러 대: 승인 기한 타이머와 거두기의 작업 멈추기는 그 작업을 쥔 서버에서만 됨 | design 「여러 사용자 · 여러 대일 때」의 「지금 한 대인 부분」 | ⚠️ | 한 대 운영이라는 사실과 늘릴 때의 길이 적혀 있습니다. 작업 파드로 옮기는 단계에 함께 넣습니다 |
| A4-1 | MODIFIED 델타가 원래 요구의 본문과 시나리오를 빠짐없이 옮김 | agent-browser 두 요구(원문 47–94, 303–416), browser-handoff 「보관함의 로그인…」 · 「PC 마다…」, guardrails 「…정책 엔진의 항목이다」, scheduled-task 「이미 있는 예약 작업을 지금 한 번 실행한다」 | ✅ | — |
| A4-2 | agenda-reminders의 「알아보기는 저장된 로그인을 쓰지 않는다」(`PRO_BROWSER_TOOL_LOGINS`와 상관없이)와 부딪치지 않음 | agenda-reminders spec 243 · 268, design Non-Goals | ✅ | — |
| A4-3 | 승인 카드의 「기한 없음」(사람이 있는 작업)과 동의받은 실행의 기한이 구분돼 있음 | agent-browser 델타의 동의받은 실행 바닥, browser-handoff 「서버가 다시 시작돼도…」 | ✅ | — |
| A5-1 | 열린 change edge-step-condition은 온톨로지 간선 · 단계 규칙만 다룸. 같은 스펙 · 화면 · API를 바꾸지 않음 | `openspec/changes/edge-step-condition/proposal.md` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 사이트 읽기 · 판정 서버 · 스킬 팩 · 계정 가드레일 · 결정 원장 · 승인 카드를 다시 씀(두 번째 구현 없음) | `scheduleLogins.js`가 `agentBrowser.namedSites` · `asPersonMode` · `skillPack` · `browserApprovals.recordAudit`(인자만 넓힘)을 부름. `browser.js` `waitForUser(until)` | ✅ | — |
| B1-2 | 동의를 새 테이블이 아니라 `pro_schedules.state.login`에 둠(강력 알람 · 텔레그램과 같은 자리) | design 결정 1 | ✅ | — |
| B1-3 | 「예약의 사이트」를 프로젝트 계획의 사이트와 같은 꼴(`planSitesOf`)로 `siteDecision` · `leaveGate`에 넣음 | design 결정 3, `agentBrowser.startTask`의 `schedPlanOf = SL.planOf` | ✅ | — |
| B2-1 | 같은 상태를 두 곳에서 다루지 않음. 동의는 DB 한 곳에 있고 답 · 거두기는 조건부 갱신(`swap`) | `scheduleLogins.js` swap · answer | ✅ | — |
| B2-2 | `PRO_BROWSER_TOOL_LOGINS`와 새 스위치 `PRO_SCHEDULE_LOGINS`가 함께 있음 | design Non-Goals 「…정리. 이 스위치는 그대로 두고…」, agent-browser 델타 | ⚠️ | 위임 판단으로 적혀 있습니다. 앞의 스위치는 지금 에이전트 작업에서 효과가 없으므로(design Context) 정리할 후속 후보로 둡니다 |
| B3-1 | 사람 말의 뜻을 낱말 규칙으로 읽는 새 코드 없음. 「계정이 필요한가」는 판정 서버 + 스킬 팩 `schedule-login`이 정하고, 호스트 비교는 구조라 규칙으로 봐도 됨 | `scheduleLogins.js` decideNeed · readSites(호스트 문자열 비교만) | ✅ | — |
| B3-2 | 이미 있는 낱말 규칙 `wantsRunNow`에는 로그인 권한을 걸지 않음 | `agent.js:1168` · `:1315–1321` 주석, design 결정 3 「고르지 않은 안 (라)」 | ⚠️ | 이번 change가 만든 것은 아니고, 걷어 내는 일은 후속(라우터 평가와 함께)으로 적혀 있습니다 |
| B3-3 | design 형식: classDiagram · sequenceDiagram 3개 · 「배포 변화 없음」 · 여러 사용자 · 여러 대 절. 그림의 함수는 코드에 있음 | design 「그림」, `scheduleLogins.js` export · `browser.js` consentApproval · consentStop · stopConsented | ✅ | — |
| B3-4 | 승인을 기다리는 브라우저 탭이 앱 서버 안에서 최대 12(72)시간 열려 있음 — 원칙 「무거운 일은 작업 파드」와 맞지 않음 | design 「준비 중」 · Risks, config 설계 원칙 | ⚠️ | 지금 구조(브라우저가 앱 서버 안에 있음)를 이어받은 것이고 한계와 늘리는 길이 적혀 있습니다. 작업 파드로 옮기는 ADR에서 다룹니다 |
| B3-5 | 공개 저장소에 실제 이름 · 비밀값이 없음. 시나리오는 대역 사이트(notes.localhost)와 데모 인물을 씀 | 새 스펙 F-SLC-01 | ✅ | — |
| B4-1 | 요구 여섯 개가 모두 design 결정 1–8과 그림에 대응하고, 요구에 없는 일을 하지 않음 | design 결정 1–8 ↔ 새 스펙 요구 1–6, agent-browser 델타 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 01:40 · 단계 all · 모델 opus · 110초 · docs=2dac425096c06aba · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
