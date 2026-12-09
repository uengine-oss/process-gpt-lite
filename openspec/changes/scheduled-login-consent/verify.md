# 검증 — scheduled-login-consent (2026-12-10 00:43 · 단계 A+B)

## 요약
proposal, 새 능력 스펙, MODIFIED 델타 넷, design(구현 뒤 「결과」 포함), tasks, 앞선 verify.md 를 읽었습니다. 원래 스펙의 같은 요구, 그리고 구현 코드도 함께 맞춰 봤습니다. 코드는 `server/lib/scheduleLogins.js` · `server/routes/scheduleLogins.js` · `agentBrowser.js` · `browser.js` · `agent.js`, 그리고 `skills/schedule-login`, 설치 문서입니다.

앞선 ⚠️ 가운데 대부분은 고쳐졌습니다(회사 경계 404 · `this server …` 문구 · 로그인 호스트 · 거두기 한계 · 상한 문구 · `recordAudit` 넓히기). ❌ 는 없습니다.

남은 것은 ⚠️ 입니다. 크게 셋입니다.
- design 의 기록 값과 「무효(void)」 설명이 구현과 다릅니다.
- 「지금 실행」이 예약의 사이트를 「정한 사이트」로 쓰는데, agent-browser 「사람이 말한 사이트를 정해 둔다」에는 반영되지 않았습니다.
- proposal 의 `turn.auto` 가 아직 남아 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 델타가 같은 말을 하는가 | proposal 「What Changes」 · 「위임 판단」 ↔ 새 스펙 요구 6개 · MODIFIED 4개 | ✅ | 아래가 양쪽에서 같습니다: 동의 범위 · 모델이 고른 지금 실행만 사람 있음 · 「묻기」 (다) · 바깥 상한 · 설정의 지금 실행 단추는 사람 없음 |
| A1-2 | 앞선 A1-3 · A1-4 | 새 스펙 첫 요구(「사람이 카드에서 보고 허락하는 사이트」) · 까닭 `this server does not let scheduled runs sign in`(`scheduleLogins.js` `WHY.off`) | ✅ | 반영됐습니다 |
| A2-1 | 결과 · 시나리오 | SLC-U-01~33 · F-SLC-01~06 | ✅ | 다음 흐름이 다 있습니다: 안 함 · 판정 없음 · 409 answered/capped · 404 · 다른 회사 · 기한 · 취소 · 기다리는 중에 거두기 · 로그인 여럿 · 상한 · 설정에서 허락 |
| A2-2 | 스킬이 없는 사이트의 로그인 호스트 | 새 스펙 「동의가 있는 예약 실행은 …」 끝에서 둘째 단락 · design 결정 5 | ✅ | 앞선 A2-2 가 반영됐습니다 |
| A2-3 | 「지금 실행」 안에서 예약의 사이트 밖 작업의 까닭 | agent-browser 델타 「사람이 있을 때만 …」(예약의 사이트에 머묾) ↔ `agentBrowser.js:404`(`planOnly` 이면 `the project's plan names other sites than this task's …`) | ⚠️ | 예약의 사이트 밖으로 부른 작업이 「프로젝트 계획」 까닭으로 읽기만 합니다. 스펙의 정해진 문구 목록에는 예약용 문구가 없습니다. 문구를 하나 더하거나, 계획 문구를 쓴다고 스펙에 적습니다 |
| A3-1 | 허락 · 거두기 주소의 회사 경계 · 서버 확인 | 새 스펙 「주인만」 · `scheduleLogins.js` `ownSchedule`(user_id · tenant 조건) · `routes/scheduleLogins.js`(auth) | ✅ | 앞선 A3-1 이 반영됐습니다 |
| A3-2 | 회사가 없는 옛 예약 | `ownSchedule` · `list` 의 `coalesce(tenant_id, $3)=$3` ↔ 새 스펙 「예약의 회사와 요청의 회사가 다르면 404」 | ⚠️ | `tenant_id` 가 비어 있는 옛 예약(sql/022 전)은 그 사람이 들어간 어느 회사 주소에서든 보이고 허락됩니다. 스펙에 이 예외를 적거나, 그런 행은 허락하지 않게 합니다 |
| A3-3 | 거두기 · 승인 답이 다른 서버의 작업에 닿는가 | design 「지금 한 대인 부분」(거두기 · 답 모두 적힘, 늘릴 때의 길) | ⚠️ | 위임 판단으로 까닭과 함께 적혀 있습니다. 운영이 한 대라 문제는 없습니다 |
| A3-4 | 설정 문서 · 다국어 · 휴대폰 | `server/.env.example` · `install/.env.example:110-113` · `install/README.md:181-186` · `install/docker-compose.yml:383-386` · 390/1280/밤/영어 시나리오 · 대역 사이트 notes.localhost | ✅ | 환경 변수 넷이 기본값과 함께 문서에 있습니다 |
| A4-1 | MODIFIED 가 원래 요구를 빠짐없이 옮겼나 | agent-browser l.47-94(단락 · 시나리오 6개) · l.303-416(시나리오 13개) ↔ 델타. browser-handoff · scheduled-task-run · guardrails 도 같음 | ✅ | 덧붙이기만 했습니다. 「사람이 없는 실행」 시나리오의 WHEN 은 「로그인 동의가 없는 예약 실행」으로 좁혔는데, 맞는 수정입니다 |
| A4-2 | 정한 사이트의 출처 | agent-browser 「에이전트가 시작한 작업은 사람이 말한 사이트를 정해 둔다」(l.134 — 출처: 사람의 말 · 방 규칙 · 프로젝트 계획) ↔ 델타 「지금 실행」의 「예약이 정해 둔 사이트」 | ⚠️ | 새 출처(예약의 사이트)가 그 요구에 없습니다. 그 요구를 MODIFIED 로 더해 계획과 같은 규칙(머묾 · 다른 작업의 까닭 · 작업 기록)을 적거나, 적어도 교차 참조를 둡니다 |
| A4-3 | 그 밖의 관련 스펙 | agent-browser 「사람이 말한 사이트 밖의 공개 사이트는 카드 없이 연다」(사람이 있는 작업만) · 「계정 도구가 읽는 사이트 …」(사람이 있을 때만) · agenda-reminders(Non-Goal) | ✅ | 부딪치지 않습니다 |
| A5 | 열린 다른 change 와 겹침 | `openspec/changes/edge-step-condition/`(예약 · 브라우저 · 로그인 · 가드레일 낱말 0건) | ✅ | 겹치지 않습니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 모듈을 다시 쓰는가 | `scheduleLogins.js`가 아래를 다시 씁니다: `namedSites` · `asPersonMode` · `judge` · `skillPack` · `browserSkills` · `recordAudit`(인자를 넓힘) · `waitForUser(until)` · `confined`/`leaveGate` · `planSitesOf` 꼴 · `notifyUser` | ✅ | 두 번째 구현이 아닙니다 |
| B1-2 | 새로 만든 것 | 라우트 셋 · 스킬 팩 `skills/schedule-login` · `consentApproval`/`consentStop`/`stopConsented` | ✅ | 동의에만 있는 일이라 같은 일을 하는 기존 구현이 없습니다 |
| B2-1 | 같은 상태를 두 곳에서 다루는가 | 동의 = `pro_schedules.state.login` 하나, 조건부 갱신 `swap` · 이력 = 원장 · 실행 기록 | ✅ | — |
| B2-2 | 일하는 곳 · 사람 있음 판정 | `agentBrowser.js:466-467`(`where: 'server'` · `noVault: false` · `confinedBy: 'consent'`) · `:313-316`(`by` 는 `run_schedule_now` 에서만, `agent.js:1322`) | ✅ | browser-handoff · agent-browser 델타와 같습니다 |
| B3-1 | design 형식 | 머리말 · Context · Goals/Non-Goals · Decisions(「고르지 않은 안」) · classDiagram · sequenceDiagram 3개 · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · Risks · 결과 | ✅ | — |
| B3-2 | 사람 말의 뜻을 정규식으로 읽는가 | `scheduleLogins.js`(정규식은 호스트 · 공백에만) · `browser.js:3598` `/chose: (승인\|Approve)\./`(시스템 카드가 돌려준 보기 이름 = 구조) · `wantsRunNow` 는 `by` 를 싣지 않음(`agent.js:1168-1171`) | ✅ | 로그인 권한이 낱말 규칙에 걸리지 않습니다. 지름길을 걷어 내는 일은 후속(tasks 5.7)에 적혀 있습니다 |
| B3-3 | proposal 에 내부 이름 | proposal 「Why」 `turn.auto` ↔ config rules.proposal | ⚠️ | 세 번 지적했는데 남아 있습니다. 「자동 턴 표시」처럼 바꿉니다 |
| B3-4 | 여러 대 · 서버 메모리 | design 「소유(임대)」 · 「지금 한 대인 부분」(기한 타이머가 메모리에 있음, 옮길 때 `until` 로 다시 걸기) | ⚠️ | 위임 판단과 후속 후보로 적혀 있습니다 |
| B4-1 | 실행 기록 `consent` 값 | design 결정 7(`used · none · expired · void · off_site · capped · guarded`) ↔ design 「결과」 · `agentBrowser.js:572` `consentKind`(`used · none · expired · changed · policy · offSite · off · guarded`) | ⚠️ | design 안에서 두 목록이 다릅니다. 결정 7 을 구현에 맞춥니다 |
| B4-2 | 「무효(void)」 상태 | 새 스펙 「동의는 …」(상태에 무효) · design 결정 1(「지문이 다르면 `void` 가 된다」) ↔ `consentFor` · `reask`(void 를 쓰지 않음 — 다시 묻기로 `asked` 를 쓰거나, 막혔으면 `granted` 와 `changed: true` 로 둠) | ⚠️ | design 결정 1 과 스펙의 상태 목록을 구현대로 고칩니다(무효 = 지문이 바뀐 허락, `changed` 표시). 아니면 구현이 `void` 를 쓰게 합니다 |
| B4-3 | 요구 ↔ 설계 ↔ 작업 | 요구 6개 ↔ design 결정 1~8 · 시퀀스 3개 · tasks 1~5(SLC-U/I/F 연결) | ✅ | tasks 5.5(validate · record · 다시 검증) · 5.6 은 아직 열려 있습니다. 아카이브할 때 `openspec/adr/README.md` 에 한 줄을 더합니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 00:43 · 단계 all · 모델 opus · 144초 · docs=2177ca440fff58ae · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
