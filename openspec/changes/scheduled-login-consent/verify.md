# 검증 — scheduled-login-consent (2026-12-09 22:11 · 단계 A+B)

## 요약
proposal, 새 능력 스펙, MODIFIED 델타 넷(agent-browser · browser-handoff · scheduled-task-run-and-telegram · guardrails), design, tasks, 앞선 verify.md(22:09)를 읽었습니다. 원래 스펙의 같은 요구, 그리고 관련 코드(`agentBrowser.js` · `browserApprovals.js` `recordAudit` · `scheduleIntent.js` · `server/config.js` 의 회사 판별)와도 맞춰 봤습니다.

앞선 ❌ 하나는 고쳐졌습니다. browser-handoff 델타와 SLC-U-12 의 AND 가 이제 「동의가 없는 예약 실행의 작업은 서버 임시 브라우저에서 읽기만」이라고 적습니다. 새로 나온 ❌ 는 없습니다.

남은 것은 ⚠️ 입니다.
- 앞선 ⚠️ 가운데 반영되지 않은 것: 거두기가 다른 서버의 작업에 닿는지, 기다리는 카드가 에이전트 작업 상한을 쥐는 문제, proposal 의 `turn.auto`.
- 새로 찾은 것: 허락 주소가 회사 경계를 따로 확인하지 않음, `recordAudit` 를 넓혀야 함.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 델타가 같은 말을 하는가 | proposal 「What Changes」 · 「위임 판단」 ↔ 새 스펙 요구 6개 · MODIFIED 4개(Capabilities 목록과 델타 폴더가 같음) | ✅ | 동의 범위 · 모델이 고른 지금 실행만 사람 있음 · 「묻기」 (다) · 바깥 상한이 양쪽에서 같다 |
| A1-2 | 앞선 ❌ A1-3(동의 없는 예약 실행이 PC 로 감) | browser-handoff 델타 「PC 마다 동의한 작업만 그 PC 로 간다」 셋째 항목 · SLC-U-12 AND ↔ agent-browser 「사람이 있을 때만 …」(PC 브라우저 안 씀) | ✅ | 반영됨 |
| A1-3 | 「동의의 사이트는 사람의 말에서만」 | 새 스펙 「동의가 있는 예약 실행은 …」 끝 단락 · design 결정 4 끝 ↔ 첫 요구(「예약의 말(사람이 쓴 말과 예약의 할 일)」) · design 결정 2-2(예약 이름 · 할 일도 읽음) | ⚠️ | 할 일은 라우터 모델이 쓴 글이다(앞선 A1-4 그대로). 「사람이 카드에서 보고 허락한 사이트」로 말을 맞춘다 |
| A1-4 | 설치 스위치의 까닭 문구 | 새 스펙 「설치 설정과 회사 가드레일이 바깥 상한이다」(`off` = 서버 전체) ↔ 까닭 `the company does not let scheduled runs sign in` | ⚠️ | 서버 설정인데 「company」라고 적힌다. 「this server does not let …」처럼 가드레일의 까닭과 따로 둔다 |
| A2-1 | 결과 · 시나리오 | SLC-U-01~33 · F-SLC-01~06(안 함 · 판정 없음 · 409 answered/capped · 404 · 다른 회사 목록 · 기한 · 취소 · 기다리는 중에 거두기 · 로그인 여럿 · 상한 · 설정에서 허락) | ✅ | 취소 · 실패 · 두 번 답하기 · 권한 없음 흐름이 다 있다 |
| A2-2 | 스킬이 없는 사이트의 로그인 호스트 | 새 스펙 「동의는 …」(로그인 호스트 = 스킬이 적어 둔 곳) · 「동의한 사이트와 그 사이트의 로그인 호스트에만 머문다」 | ⚠️ | 앞선 A2-3 이 반영되지 않았다. 스킬이 없는 사이트가 다른 호스트에서 로그인을 받으면 그 호스트가 막혀 멈춘다. 그때의 결과(멈춤 알림의 까닭)를 한 줄 적는다 |
| A3-1 | 허락 · 거두기 주소의 회사 경계 | 새 스펙 「주인만」(404) · `GET /api/schedule-logins` 는 지금 회사만 ↔ `POST /api/schedules/:id/login` 은 회사 확인을 말하지 않음. 정책 · 원장은 요청이 들어온 회사로 읽고 씀(`server/config.js:32` `tenantId` · `browserApprovals.js:96` `recordAudit` tenant 기본값) | ⚠️ | 같은 사람이 다른 회사 주소로 허락하면 그 회사의 정책을 읽고 그 회사 원장에 남는다(실행할 때 다시 봐서 쓰이지는 않는다). 「예약의 회사와 요청의 회사가 다르면 404」를 요구 · 시나리오에 더한다 |
| A3-2 | 거두기가 다른 서버의 작업에 닿는가 | 새 스펙 「거두기」(작업을 멈추고 카드를 닫음) ↔ design 「지금 한 대인 부분」(승인 답만 적음) | ⚠️ | 앞선 A3-2 가 아직 반영되지 않았다. 거두기도 작업을 쥔 서버에서만 닿는다는 한계를 적고, 늘릴 때 넘기는 길에 넣을 일로 둔다 |
| A3-3 | 기다리는 카드가 에이전트 작업 상한을 쥔다 | 새 스펙 상한 단락(기다리는 작업이 `PRO_BROWSER_AGENT_TASKS` 에 든다) · SLC-U-13 ↔ design Risks(`PRO_BROWSER_OPEN_ALL` 만 다룸) | ⚠️ | 앞선 A3-3 이 아직 반영되지 않았다. 기다리는 카드가 둘이면 그 사람이 채팅에서 시키는 에이전트 작업도 최대 12시간 거절된다. Risks 와 거절 문구(「승인 카드에 답하면 …」)에 적는다 |
| A3-4 | 설정 문서 · 다국어 · 휴대폰 · 공개 저장소 | proposal Impact(환경 변수 넷 · 기본값) · tasks 5.4 · 390/1280/밤/영어 시나리오 · 대역 사이트 notes.example · 데모 인물 | ✅ | — |
| A4-1 | MODIFIED 가 원래 요구를 빠짐없이 옮겼나 | agent-browser l.47-94 · l.303~ ↔ 델타(본문 · 시나리오 그대로, 단락 · 바닥 항목만 더함) · browser-handoff l.393-430 · scheduled-task-run l.6-20 · guardrails l.8-26 | ✅ | 덧붙이기만 했고, 지운 문장은 없다 |
| A4-2 | 관련 스펙과 부딪치는가 | agenda-reminders(Non-Goal로 따로 둠) · agent-browser 「정해 둔 사이트」(계획의 사이트와 같은 틀) · guardrails 「내 계정으로 하는 작업」 시나리오 | ✅ | — |
| A5 | 열린 다른 change 와 겹침 | `openspec/changes/edge-step-condition/`(예약 · 브라우저 · 로그인 · 가드레일 낱말 0건) | ✅ | 겹치지 않는다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 다시 쓴다고 적은 모듈이 있는가 | `agentBrowser.js` `asPersonMode` l.264 · `namedSites` l.735 · `planSitesOf` l.834, `browser.js` `leaveGate` l.3747 · `waitForUser` l.4349, `alarms.js` `afterSchedule` l.89, `scheduleIntent.js` `wantsRunNow` l.18 | ✅ | 전부 있다. 두 번째 구현이 아니다 |
| B1-2 | 「묻기」 회사의 원장 줄을 `recordAudit` 로 | design 결정 6(결정 `require_approval` · 상태 `approved` · 승인자 = 그 사람) ↔ `browserApprovals.js:102-106`(`'allow_audit'` · `'executed'` · `approver: null` 고정) | ⚠️ | 지금 함수로는 그 줄을 쓸 수 없다. 재사용 표의 「이번에 더하는 것」에 「`recordAudit` 에 결정 · 상태 · 승인자 인자」를 적는다(새 함수가 아니라 넓히기로) |
| B1-3 | 동의 저장을 예약 행 `state` 에 | design 결정 1 · 강력 알람 · 텔레그램과 같은 자리(앞선 B1-2: `state` 갱신은 키 단위 병합) | ✅ | — |
| B2-1 | 같은 상태를 두 곳에서 다루는가 | design 결정 1(동의 = `state.login` 하나, 이력 = 원장 · 실행 기록) · 결정 7 | ✅ | — |
| B2-2 | 일하는 곳의 결정 | design 결정 4 `where.why: 'consent'` ↔ browser-handoff 델타(고친 셋째 항목) · 시퀀스 「임시 브라우저」 | ✅ | 이제 셋이 같다 |
| B3-1 | design 형식 | 머리말 · Context · Goals/Non-Goals · Decisions(「고르지 않은 안」) · classDiagram · sequenceDiagram 3개 · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · Risks | ✅ | 구현 전 초안이라 그림에 「(새)」 표시가 있다. tasks 5.5 에서 지금 코드에 맞춘다 |
| B3-2 | 사람 말의 뜻을 정규식으로 읽는 길 | `scheduleIntent.js` `wantsRunNow`(이미 있음) · design 결정 3 · proposal 위임 판단(B3-3) · tasks 5.7 | ⚠️ | 로그인 권한을 정규식에 걸지 않았다. 걷어 내는 일은 까닭과 함께 후속으로 적혀 있다. 새 판단은 judge · 스킬 팩 `schedule-login` 이 한다 |
| B3-3 | proposal 에 내부 이름 | proposal 「Why」 `turn.auto` ↔ config rules.proposal | ⚠️ | 두 번 지적했는데 남아 있다. 「자동 턴 표시」처럼 쓴다 |
| B3-4 | 여러 대 · 서버 메모리 | design 「소유(임대)」(기한 타이머가 서버 메모리, 끊긴 카드는 끊김 알림으로 대신) · proposal 위임 판단(서버 메모리에서 단계를 쥠) | ⚠️ | 위임 판단으로 까닭과 함께 적혀 있다. 작업 파드로 옮길 때 기한을 카드(DB)의 `until` 로 다시 거는 일을 그 단계의 할 일로 적어 두면 좋다 |
| B4-1 | 요구가 설계에 다 들어 있나 | 요구 6개 ↔ design 결정 1~8 · 시퀀스 3개 · tasks 의 SLC-U 연결 | ✅ | — |
| B4-2 | 설계가 요구에 없는 일을 하는가 | design 결정 7(`consent` 기록 값) · 결정 8(화면) | ✅ | 요구의 까닭 문구 · 화면과 맞다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-09 22:11 · 단계 all · 모델 opus · 102초 · docs=a372b2559956fc19 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
