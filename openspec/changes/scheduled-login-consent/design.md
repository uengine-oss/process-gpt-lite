# ADR: 예약 실행의 로그인은 예약마다 받은 동의로만 하고(동의한 사이트 · 서버 브라우저 · 만료), 되돌릴 수 없는 일은 기한 있는 승인 카드를 기다리며, 채팅에서 시킨 「지금 실행」은 사람이 있는 실행으로 본다

- 상태: 채택 · 2026-12-10 (구현함 — 2026-12-09 계획 승인(proposal · spec · design) 뒤 구현하고, 스펙 · 설계를 구현에 맞췄다. 아래 「결과」)
- 결정 기록: 사용자 결정 2026-12-09 「예약마다 동의(추천)」(proposal 「요청」), 사용자 결정 2026-12-09 「묻기 가드레일에서는 동의가 그 답 — 카드에 정책 · 원장 한 줄」(검증 물을 것 1의 (다)), 오케스트레이터 위임 판단 2026-12-09(검증 B3-3 — 모델이 고른 지금 실행만). 그 밖은 위임 판단(proposal 「확인할 것 · 위임 판단」, 아래 결정마다)
- 스펙: `openspec/specs/scheduled-login-consent`(새 능력), `agent-browser` 「사람이 있을 때만 그 사람의 작업으로 실행한다」 · 「에이전트가 시작한 작업은 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 사람의 승인 카드를 거친다」, `browser-handoff` 「PC 마다 동의한 작업만 그 PC 로 간다」 · 「보관함의 로그인으로 로그인 벽을 넘는다」, `scheduled-task-run-and-telegram` 「이미 있는 예약 작업을 지금 한 번 실행한다」, `guardrails` 「브라우저 에이전트의 가드레일은 정책 엔진의 항목이다」
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite#(초안 PR 번호는 열 때 적는다)
- 작업 보드: change `scheduled-login-consent`

## Context

2026-12-09 origin/main(294e3fc4)에서 확인한 지금의 동작이다.

- **사람이 있는지**는 에이전트 턴의 표시로 정한다(검토 대상: `server/lib/agentBrowser.js` 사람 있음 판정). 사람이 쓴 메시지에 답하는 턴만 사람이 있는 턴이다. 예약 실행의 턴은 사람의 메시지를 받은 턴이 아니어서(「not the person's message」), 스킬 예약은 턴이 아닌 실행으로 등록돼서(「a scheduled run」) 읽기만 한다.
- **「지금 실행」 결함**: 채팅에서 「일단 지금 바로 한번 해봐」라고 하면 그 예약을 지금 한 번 돌리는데, 그 실행은 사람의 턴 밖에서 새 턴으로 돈다(검토 대상: `server/lib/agent.js` 예약 지금 실행 → `server/lib/missions.js`). 그래서 사람이 쓴 말이 실행에 닿지 않고, 예약 시각의 실행과 똑같이 「사람이 없는 실행」이 된다. 사용자의 화면 사진이 이 경우다(NotebookLM 소개 화면 `notebook.google.com/trynow`만 봄).
- **사람이 없는 실행의 브라우저**: 에이전트가 시작한 사람이 없는 작업은 언제나 저장된 것이 없는 임시 브라우저에서 돈다. 회사 스위치 `PRO_BROWSER_TOOL_LOGINS=unattended`는 작업의 「보관함을 쓰지 않음」 표시만 끄는데, 임시 브라우저가 그 표시를 다시 켜므로 에이전트 작업에서는 지금 아무 효과가 없다(검토 대상: `server/lib/browser.js` 작업 시작). 동작 판정도 사람이 없으면 「보기만」 외에는 모두 하지 않는다.
- **보관함 · 메일 코드**: 사람이 없는 작업이라도 보관함을 쓰도록 표시되면, 로그인 벽에서 보관함의 로그인을 먼저 넣고, 일회용 코드는 사람이 연결한 메일함에서 2분 동안 찾으며, 실패하면 사람을 기다리지 않고 메모를 남긴다(같은 파일 로그인 벽 · 일회용 코드 처리). 이 길은 지금 쓰이지 않을 뿐 이미 있다.
- **예약 하나의 설정**: 강력 알람(`state.alarm`) · 텔레그램(`state.channels`)처럼 예약마다의 설정은 예약 행의 `state`(jsonb)에 둔다. 예약을 만든 뒤 강력 알람이 필요한지 판정 서버(judge)와 스킬 팩(`skills/alarm-level`)으로 묻고 채팅에 질문 칩을 붙이는 길이 있다(검토 대상: `server/lib/alarms.js`). 예약의 말 · 입력을 고치는 화면이나 주소는 지금 없다(회사 프로세스 지도의 타이머만 입력을 바꾼다).
- **승인 카드**: 사람이 있는 에이전트 작업은 동작마다 판정하고, 물어야 하면 작업 카드 옆에 승인 카드를 띄워 그 단계에서 기다린다. 기다리는 동안 서버의 브라우저 자리는 놓고, 카드와 기다리는 상태는 데이터베이스의 카드에 있다. 서버가 다시 시작되면 카드는 「끊김 · 다시 하기」가 된다(아카이브 `2026-12-03-browser-task-lease`). 기다림에는 기한이 없다.

## Goals / Non-Goals

**Goals:**
- 사람이 예약마다 한 번 「이 예약은 내 계정으로 이 사이트에 로그인해도 된다」고 동의하면, 그 예약의 실행만 그 사이트에서 그 사람의 로그인으로 일한다(사용자 결정).
- 동의는 예약 · 사람 · 사이트 · 범위 · 만료로 묶이고, 거두거나 예약을 지우거나 할 일이 바뀌면 쓰이지 않는다.
- 되돌릴 수 없는 일은 동의가 있어도 그때마다 승인 카드를 기다리고, 기한이 지나면 건너뛰었다고 알린다.
- 채팅에서 사람이 직접 시킨 「지금 실행」은 사람이 있는 실행이 된다.
- 회사 설정(설치 스위치)과 회사 가드레일이 바깥 상한이다.
- 상태는 데이터베이스에 둔다. 서버가 여러 대여도 같은 결과를 낸다.

**Non-Goals:**
- 결제 정보를 사람 없이 넣는 일, 다른 사람 · 팀 공용 계정의 금고를 쓰는 일, 사람의 PC 브라우저로 예약을 실행하는 일(proposal 「범위 밖」).
- 출장 준비의 「알아보기」(`agenda-reminders`)는 동의 대상이 아니다. 지금처럼 읽기만 한다.
- 회사가 「묻지 않고 하는 자동」으로 정한 루틴(후행 습관의 자동 실행)과 프로세스 단계의 브라우저 작업. 이번에는 사람이 만든 예약만 다룬다.
- 동의받은 예약 실행이 기다리는 승인을 다른 서버가 이어받는 일. 브라우저가 앱 서버 안에서 도는 한, 기다리는 작업은 그 작업을 연 서버에 있다(아래 「여러 사용자 · 여러 대일 때」).
- 예약 실행의 에이전트 턴이 먼저 끝난 뒤 브라우저 작업이 끝날 때 에이전트에게 다시 넘기는 일(이어 하기). 결과는 작업 카드에 남는다.
- `PRO_BROWSER_TOOL_LOGINS`의 정리. 이 스위치는 그대로 두고, 동의 길과 섞지 않는다.

## 재사용 — 새로 만들지 않고 쓰는 것

| 필요한 것 | 다시 쓰는 기존 모듈 · 데이터 | 이번에 더하는 것 |
|---|---|---|
| 동의의 저장 | 예약 행 `pro_schedules.state`(강력 알람 · 텔레그램과 같은 자리) | `state.login` 하나, 조건부 갱신 |
| 예약의 사이트 찾기 | 에이전트 작업의 사이트 읽기(`agentBrowser.js` namedSites — 빠른 모델, 두 번까지) | 예약의 말을 넣어 부르기 |
| 「계정이 필요한가」 판정 | 판정 서버 · LLM(`judge.js`), 회사가 고치는 스킬 팩(`skillPack.js`), 강력 알람의 판정 틀(`alarms.js`) | 스킬 팩 `skills/schedule-login` |
| 동의 카드 | 채팅 칩 카드(`Message.vue`의 강력 알람 질문 칩과 같은 꼴) | 칩 `loginAsk` 와 답하는 주소 |
| 사람이 있는 실행 | 턴 없는 「사람의 요청」 길(`agentBrowser.js` pendingRequest 로 찾은 요청과 같은 갈래) | 예약 실행에 사람의 메시지(`by`)를 싣기 |
| 예약이 정해 둔 사이트 | 프로젝트 계획의 사이트(`planSitesOf` — 그 사이트에 머물기 · 로그인 호스트) | 같은 꼴의 「예약의 사이트」 |
| 로그인한 브라우저 | 서버 브라우저 프로필 · 보관함의 로그인 먼저 · 메일의 일회용 코드(`browser.js`, `vault.js`, `mailCode.js`) | 동의받은 작업에서 임시 브라우저를 쓰지 않기 |
| 사이트에 머물기 | 규칙 · 승인으로 정한 사이트에 머무는 문(`leaveGate` · 페이지가 저절로 간 호스트 되돌리기) | 동의받은 작업은 묻지 않고 막기 |
| 되돌릴 수 없는 일 | 동작 판정 · 회사 가드레일 항목(`effectGate`, `browserApprovals.js`) · 승인 카드(`waitForUser`) | 동의받은 작업의 항목 바닥(묻기), 카드 기한 |
| 알림 | Home 카드 · 휴대폰 알림(`askPerson.js`, `notify.js`) | 동의받은 작업의 승인 · 건너뜀 · 로그인 실패 알림 |
| 회사 상한 | 가드레일 「내 계정으로 하는 작업」(`asPersonMode`), 결정 원장(`recordAudit`) | 설치 스위치 `PRO_SCHEDULE_LOGINS`, `recordAudit` 에 결정 · 상태 · 승인한 사람 인자(넓히기 — 새 함수 아님) |
| 기다림의 기한 | 사람을 기다리는 카드(`waitForUser`) | 인자 `until`(그때 답이 없으면 `EXPIRED`) |
| 주소 | 라우트 모듈 꼴(`routes/*.js`) | `routes/scheduleLogins.js` 세 주소 |
| 재시작 | 작업 카드의 임대와 「끊김 · 다시 하기」(`browserLease.js`) | 없음(그대로) |

**선택하지 않은 재사용:** 회사 스위치 `PRO_BROWSER_TOOL_LOGINS=unattended`를 예약마다로 쪼개는 안 — 그 스위치는 사람이 없는 모든 실행(루틴 · 서버가 만든 턴 포함)에 걸리고, 사이트 · 만료 · 거두기가 없다. 사용자가 고른 「예약마다 동의」와 단위가 다르다.

## Decisions

### 1. 동의는 예약 행의 `state.login` 하나다 — 예약 하나에 동의 하나

동의는 `pro_schedules.state.login = {id, status, sites, labels, signIns, skills, fp, guard, askedAt, answeredAt, until, cardId, threadId, why}`로 둔다(`guard`: 카드가 보인 회사 정책 — 결정 6). 목록 주소는 요청이 들어온 회사(`tenant_id`)의 그 사람 예약만 읽는다. `status`는 `asked` · `granted` · `declined` · `revoked` · `void`이고, 만료는 `granted`이면서 `until`이 지난 것으로 읽는다. 동의한 사람은 예약의 주인(`user_id`)이며, 예약은 회사(`tenant_id`)를 가진다. 답 · 거두기 · 무효는 모두 `where id=$1 and user_id=$2 and state->'login'->>'id'=$3 and state->'login'->>'status'=$4` 꼴의 조건부 갱신이다. 그래서 두 기기 · 두 서버가 같은 카드에 답해도 하나만 바뀌고, 나중 답은 409 `answered`를 받는다. 예약을 지우면 행과 함께 동의도 사라진다.
- `fp`(할 일 지문): 예약의 할 일 — 프롬프트 · 스킬 · 입력(`params`) · 프로세스 — 를 정규화한 JSON 의 sha256 앞 16자리. 실행할 때 지금 예약의 지문과 다르면 그 동의는 `void`가 된다.
- 만료: `until = 답한 때 + min(PRO_SCHEDULE_LOGIN_DAYS, PRO_SCHEDULE_LOGIN_MAX_DAYS)`일.

**고르지 않은 안:** 새 테이블(`pro_schedule_logins`, SQL 081) — 거둔 동의의 이력을 남기고 동의를 따로 셀 수 있다. 하지만 이 기능이 쓰는 것은 예약마다 살아 있는 동의 하나뿐이고, 예약을 지우면 함께 지워져야 하며, 예약마다의 다른 설정(강력 알람 · 텔레그램)도 같은 자리에 있다. 새 테이블은 운영 SQL 단계와 「예약 하나에 하나」를 지키는 부분 유일 색인이 필요하다. 이력이 필요하면 결정 원장 · 실행 기록으로 남긴다(결정 7).

### 2. 묻는 때와 판정 — 사이트는 지금의 사이트 읽기로, 「계정이 필요한가」는 판정 서버로

예약이 만들어진 직후(`schedule_task` — 프롬프트 예약과 스킬 예약, 프로세스 예약은 빼고), 강력 알람의 판정처럼 기다리지 않고 뒤에서 이렇게 한다.
1. 예약의 말(사람이 이번에 쓴 말 · 예약 이름 · 할 일)을 지금의 사이트 읽기에 넣어 사이트와 브라우저 스킬을 받는다. 없으면 끝낸다.
2. 판정 서버에 「이 일이 그 사람의 계정 안의 것을 다루는가, 공개 페이지만 읽으면 되는가」를 묻는다(스킬 팩 `schedule-login`: 기준 `prompts/judge.md`, 질문 · 보기, `rules.json` 의 `accountMin` 0.6 · 8초). 판정이 오지 않거나 기준 아래면 묻지 않는다(서버 기록에 까닭).
3. 바깥 상한(결정 6)이 그 사이트들에서 막으면 카드 대신 안내 칩 하나만 붙이고 끝낸다. 그래서 공개 페이지만 읽는 예약에는 안내 칩도 붙지 않는다(구현하며 순서를 바꿈 — 초안은 상한을 먼저 보아 모든 예약에 칩이 붙을 수 있었다).
4. 막지 않으면 동의를 `asked`로 쓰고 칩 카드를 붙인다. 사이트의 로그인 호스트는 그 사이트 스킬의 `metadata.sign_in`에서 가져온다(서버의 데이터).
5. 그 사이트들의 「내 계정으로 하는 작업」이 「묻기」이면 카드에 그 정책 한 줄을 넣고, 동의에 `guard: 'ask'`(카드가 보인 정책)를 적는다(결정 6).

설정의 「내 계정 로그인 허락하기」는 2번만 하고(판정 없이) 바로 `granted`로 쓴다 — 사람이 직접 누른 것이 동의다. 5번도 카드와 같다: 「묻기」 회사이면 단추 곁에 정책 줄을 보이고, 허락할 때 서버가 그 회사의 정책을 다시 읽어 `guard: 'ask'` 를 저장하고 결정 원장에 한 줄을 남긴다(결정 6). 그래서 설정으로 준 허락도 다시 묻기 고리에 빠지지 않고, 정책을 밝히지 않은 허락이 되지도 않는다.

**고르지 않은 안:** (가) 사이트 읽기가 사이트를 하나라도 찾으면 언제나 묻기 — 「매일 공개 뉴스 요약」 같은 예약마다 카드가 붙는다. 사람이 있는 작업은 말에 사이트가 있으면 그 사람의 브라우저로 일하지만, 그때는 사람이 지켜보고 있다. 예약의 동의는 오래 남는 허락이라, 필요한 때만 묻는다. (나) 사이트가 로그인 호스트를 가진 스킬인지로 정하기 — 서버의 데이터라 규칙으로 봐도 되지만, 스킬이 없는 사이트(그 사람의 은행 · 사내 사이트)에서 계정이 필요한 일을 놓친다. 「필요한지는 모델이 판단한다」(브리프)를 따른다.

### 3. 채팅에서 시킨 「지금 실행」은 사람의 메시지를 싣고 돈다 — 사람이 있는 실행

채팅의 「지금 실행」 가운데 라우터 모델이 `run_schedule_now` 도구를 고른 것만 그 턴의 사람 메시지 `{msgId, said}`를 예약 실행에 싣는다(오케스트레이터 위임 판단, 검증 B3-3). 같은 「지금 실행」을 낱말 규칙(`wantsRunNow` — 2026-11-21 휴대폰 검토에서 라우터가 「곧바로 … 실행해 봐」를 새 예약으로 읽은 회귀를 막으려고 생긴 지름길)이 고르면 메시지를 싣지 않는다. 그 실행은 사람이 없는 실행이다(동의가 있으면 결정 4). 낱말 규칙의 판단에 로그인 권한을 걸지 않기 위해서다. 사용자 사례의 「일단 지금 바로 한번 해봐」는 그 낱말 규칙에 걸리지 않고(「실행 · 돌려」가 없다) 라우터가 고른다. 낱말 규칙을 걷어 내는 일은 후속으로 둔다(라우터 평가와 2026-11-21 회귀 시험을 함께 다시 봐야 한다). 메시지가 그 사람이 직접 쓴 말일 때만 싣는다(서버가 만든 메시지 · 이어 하기 · 자동 루틴 · 습관 · 파일만 보낸 메시지는 싣지 않는다 — 지금 「그 사람의 말」을 가리는 표시를 그대로 쓴다). 실행의 에이전트가 브라우저 작업을 부르면, 그 작업은 턴 없는 「사람의 요청」 갈래로 사람이 있는 작업이 된다 — 기록에서 찾은 요청(Lite 재시작 뒤)과 같은 길이다. 차이는 둘이다.
- **사이트**: 그 메시지(「일단 지금 바로 한번 해봐」)는 사이트를 말하지 않는다. 그래서 예약이 정해 둔 사이트를 프로젝트 계획의 사이트처럼 「정해 둔 사이트」로 준다 — 동의가 있으면 동의의 사이트, 없으면 예약의 말을 읽은 사이트. 작업은 그 사이트와 로그인 호스트에 머물고(다른 호스트는 카드), 그 사람의 「내 계정으로 하는 작업」 가드레일을 지금처럼 따른다.
- **구현의 길**: 「예약의 사이트」는 프로젝트 계획의 사이트와 같은 결과 꼴(`planSitesOf` 의 names · sites · signIns)로 만들어 같은 사이트 결정과 머무는 문(`leaveGate`)에 넣는다. 따로 된 판정 길을 만들지 않는다.
- **동작 판정의 말**: 판정은 이번 메시지의 말만 읽는다. 예약의 말은 브라우저 모델의 배경으로만 간다. 그래서 「지우기」는 이번 메시지가 지우라고 하지 않는 한 승인 카드를 띄운다(사용자 결정 「되돌릴 수 없는 일(삭제 등)은 그때마다 승인 카드」).

- **범위**: 사람이 있는 실행으로 보는 것은 그 「지금 실행」 한 번이다. 메시지는 그 실행(예약 턴 · 스킬 예약 실행 등록)에 실려 그 실행이 도는 동안만 있다. 그래서 기록에서 찾은 요청의 30분(`PRO_BROWSER_PENDING_MS`)과 「요청을 끝낸 줄」은 쓰지 않는다 — 라우터가 먼저 남긴 「지금 바로 한 번 실행할게요」가 그 줄로 읽혀 실행을 끝내지 않는다. 실행이 끝난 뒤 같은 대화의 다른 실행은 메시지가 없다. 멈추기는 작업 카드의 멈추기다. 그 실행 도중에 Lite 가 다시 시작되면 메시지는 사라진다 — 그 뒤 그 실행의 에이전트가 부르는 작업은 사람이 없는 실행이다(동의가 있으면 결정 4).

설정 화면의 「지금 실행」 단추와 예약 시각의 실행은 싣는 말이 없다 → 사람이 없는 실행(동의가 있으면 결정 4).

**고르지 않은 안:** (가) 예약의 말을 이번 메시지의 말에 합치기 — 예약의 말이 「…지워 줘」를 담고 있어 의도 판정이 삭제를 카드 없이 보낼 수 있다. (나) 「지금 실행」도 동의로만 로그인 — 사람이 지켜보며 막을 수 있는 실행까지 동의를 요구하게 되고, 동의를 거절한 사람은 지금 실행도 못 한다. (라) 낱말 규칙으로 고른 지금 실행에도 메시지를 싣기 — 사람 말의 뜻을 정규식으로 정한 판단에 로그인 권한이 걸린다(검증 B3-3). (다) 「지금 실행」을 사람의 턴 안에서 돌리기 — 예약 실행은 그 예약의 대화로 결과를 보내는 따로 된 턴이고(`chat-thread-list` 「예약 작업과 브리프는 자기 대화에 놓인다」), 사람의 턴에 붙이면 사람이 보던 대화에 결과가 섞인다.

### 4. 동의받은 예약 실행 — 서버 브라우저 · 보관함 · 동의한 사이트에만

예약 실행의 에이전트가 브라우저 작업을 부르면 서버가 그 예약을 찾는다(예약 턴 · 스킬 예약 실행에 예약 id 를 싣는다). 쓸 수 있는 동의(허락 · 만료 전 · 지문 같음 · 결정 6이 막지 않음)가 있고 작업의 사이트(스킬의 사이트 또는 시작 주소의 호스트)가 동의한 사이트이면 「동의받은 예약 실행」으로 연다.
- 서버 브라우저의 그 사람 프로필에서(임시 브라우저가 아니다), 보관함을 쓰도록(`noVault: false`) 연다. 일하는 곳은 언제나 서버다(`where: server`, 카드의 `where.why: 'consent'` — 사람이 고른 「서버」(`asked`)와 구분한다). PC 설정이 「모두」여도 PC 로 보내지 않는다 — `browser-handoff` 「PC 마다 동의한 작업만 그 PC 로 간다」에 MODIFIED 로 적는다(1차 검증 A4-2).
- 여전히 「지켜보는 사람이 없는」 작업이다. 로그인 벽 · 일회용 코드 · 고르기 · 이 대화의 파일 고르기 · 올리기 카드처럼 사람을 기다리는 곳은 기다리지 않는다(결정 5). 예외는 되돌릴 수 없는 일의 승인 카드 하나다(결정 4-1).
- 동의한 사이트와 로그인 호스트에 머문다. 규칙 · 승인으로 정한 사이트에 머무는 지금의 문을 쓰되, 동의받은 작업은 묻지 않고 막는다(카드에 답할 사람이 없다). 그 사람의 쿠키가 있는 프로필이라, 동의 밖의 사이트(메일 등)를 읽지 않기 위해서다.
- 판정이 보기 · 자기 작업 공간의 일로 기울면 그대로 한다(회사 「사람이 시킨 동작」 항목). 이 작업이 받은 파일은 동의한 사이트에 올릴 수 있다. 동의한 사이트가 여럿이면(노트 서비스 + 드라이브) 한 작업이 그 사이 호스트를 오가며 내려받고 올린다 — 머무는 범위는 동의한 사이트 전부와 그 로그인 호스트다.
- 작업 카드에는 `consent {scheduleId, sites, until}`을 두고 「읽기만」을 두지 않는다. 카드는 예약의 대화(`context aside`)에 놓는다.
- 동의가 없거나 쓸 수 없거나 사이트가 동의 밖이면 지금처럼 임시 브라우저에서 읽기만 하고, 그 까닭(정해진 문구)을 카드 · 에이전트에 남긴다. 만료 · 지문 바뀜 · 정책 뒤 「묻기」이면 그 예약의 대화에 동의 칩을 한 번 다시 붙인다(동의가 `asked` 이면 붙이지 않는다. 사람이 거둔 · 「안 함」 동의는 다시 묻지 않는다 — 사람이 고른 것이 먼저다).
- 재시작 뒤 「다시 하기」로 이어 간 카드는 사람이 있는 작업이다: 카드의 사이트(동의한 사이트)에 머물고, 판정에 넣는 말은 없으며, 되돌릴 수 없는 일은 회사 항목대로(기본 묻기), 기한은 없다(지금의 이어 가기 길 그대로). 동의 밖의 사이트로는 다시 묻지 않는다(동의의 사이트는 사람의 말에서만 나오게 한다).

#### 4-1. 되돌릴 수 없는 일은 기한 있는 승인 카드 — 그 단계에서 기다린다

이 바닥은 `agent-browser` 「에이전트가 시작한 작업은 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 사람의 승인 카드를 거친다」에 MODIFIED 로 적는다(1차 검증 A4-3 — 그 요구의 「자동이면 카드 없이」가 동의받은 실행에 걸리지 않게).

동의받은 작업의 동작 판정은 사람이 있는 작업과 같은 판정을 쓰되 세 가지를 바꾼다.
- 회사 항목을 읽되, 결제 · 장보기 · 보내기 · 게시 · 되돌릴 수 없는 일 · 확실하지 않은 동작은 항목이 「허용」 · 「기록」이어도 「묻기」로 본다(「차단」은 그대로). 동의는 되돌릴 수 없는 일을 허락하지 않았다.
- 판정에 사람의 말을 넣지 않고, 의도 판정과 둘째 질문을 하지 않는다. 이 실행에 사람의 말이 없다. 다만 카드에서 승인한 바로 그 동작의 다음 누름(그 동작 자신의 확인 창)은 지금처럼 의도 판정의 「확인」으로 읽는다(`approvedOnCard` — 그 한 번, 같은 사이트, 같은 항목). 이것이 없으면 지우기 하나에 카드가 둘 뜬다(구현하며 더함).
- 판정에서 「사람이 시킨 동작」(`asked`)은 이 실행에서 묻는 갈래로 본다(`keyModes` 의 `noAsked`) — 말이 없으니 그 판정은 맞을 수 없다.
- 「묻기」면 승인 카드를 띄워 그 단계에서 기다리되 기한(`PRO_SCHEDULE_APPROVAL_HOURS`, 기본 12)을 둔다. 기한은 카드에 `until` 로 남고, 작업 카드는 「<시각>까지 답하지 않으면 이 단계는 건너뛰어요」 한 줄을 보인다. 지금의 승인 카드와 같은 카드이며, Home 카드와 휴대폰 알림이 간다(지금은 사람이 없는 작업이면 알림을 보내지 않는다 — 동의받은 작업은 보낸다). 승인 → 그 단계에서 그 동작을 하고 이어 간다. 취소 → 하지 않는다. 기한 → 카드를 「기한이 지나 건너뛰었어요」로 닫고, 그 동작은 하지 않았다고 모델에 알리며, 그 사람에게 건너뜀 알림을 보낸다.

**고르지 않은 안:** (가) 승인 카드를 띄운 뒤 작업을 끝내고, 승인하면 작업을 새로 이어 가기(다시 하기와 같은 길) — 브라우저를 오래 잡지 않지만, 이어 간 작업이 「승인한 그 동작」을 알아보려면 화면이 바뀐 뒤 다시 판정해야 한다(의도 판정이 모델에 달림). 지금의 「그 단계에서 기다림」은 승인 한 번으로 바로 그 동작을 한다. 기다리는 동안 자리는 이미 놓는다. (나) 동의 범위에 「지우기까지」를 두기 — 사용자 결정(「되돌릴 수 없는 일은 그때마다 승인 카드」)과 다르다.

### 5. 로그인이 풀렸거나 2단계 인증이면 멈추고 알린다

로그인 벽: 보관함의 로그인을 먼저 넣는다(지금과 같다). 넣을 로그인이 없거나, 그 사이트 로그인이 여럿이라 고를 수 없거나(지금의 사람이 없는 작업은 첫 번째를 말없이 고른다 — 동의받은 작업은 그 사람의 계정을 짐작하지 않는다), 지난번에 거부된 로그인뿐이거나, 사이트가 받지 않거나, 사람 확인이 나오면 동의받은 작업은 기다리지 않고 `failed · need: login`(또는 `captcha`)으로 끝낸다. 일회용 코드: 메일함에서 2분 찾고(지금과 같다), 없으면 같은 방식으로 끝낸다. 끝날 때 그 사람에게 「<예약>: <사이트>에 로그인하지 못해 멈췄어요 …」 알림을 한 번 보낸다(같은 작업에서 두 번 보내지 않는다). 알림은 「채팅에서 그 사이트의 일을 한 번 직접 맡겨 로그인한 뒤, 그 로그인을 보관함에 저장하면 다음 예약 실행이 써요」라고 안내한다 — 「지금 실행」을 안내하지 않고, 그 작업이 서버에서 돌든 PC 에서 돌든 맞는 말(보관함)로 쓴다(4차 검증 A1-3: 사람의 작업은 PC 앱이 켜져 있으면 PC 에서 돌 수 있어, 서버 프로필에 로그인이 남는다고 약속할 수 없다). 낱말 규칙으로 고른 지금 실행은 사람이 없는 실행이라(결정 3), 안내를 따라 써도 같은 실패가 되풀이될 수 있기 때문이다(2차 검증 A1-2).

로그인을 다른 호스트에서 받는 사이트는 그 사이트의 브라우저 스킬이 `sign_in` 으로 그 호스트를 적어야 동의의 로그인 호스트가 된다. 적지 않은 사이트가 로그인을 다른 호스트로 보내면 그 호스트는 허락하지 않은 사이트라 열지 않고(결정 4), 작업은 로그인하지 못한 채 메모와 결과에 그 까닭을 남기고 끝난다 — 쿠키가 있는 프로필에서 허락하지 않은 곳을 열지 않는 쪽을 골랐다.

이 동작은 `browser-handoff` 「보관함의 로그인으로 로그인 벽을 넘는다」에 MODIFIED 로 적는다(그 요구의 고르기 · 고침 · 직접 로그인 카드를 동의받은 작업은 띄우지 않는다).

**고르지 않은 안:** 지금의 사람이 없는 작업처럼 모델에게 「다른 길로 하라」는 힌트만 주기 — 로그인 없는 공개 화면으로 일을 마친 척할 수 있다(사용자 사례: 소개 화면만 보고 끝). 동의받은 작업은 그 사이트의 내 계정 일이므로 멈추는 것이 맞다.

### 6. 바깥 상한 — 설치(서버) 스위치와 회사 가드레일, 실행마다 다시 본다

- 설치 스위치 `PRO_SCHEDULE_LOGINS`: `consent`(기본) · `off`. `off`면 묻지도 쓰지도 않는다(이미 있는 동의는 지우지 않는다). 이 서버의 모든 회사에 걸린다.
- 회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」을 동의한 사이트들에서 읽는다(가장 엄한 것): 「차단」 → `off`와 같다. 「묻기」 → 동의 카드가 그 물음이다(사용자 결정 12-09 (다) — 예약 실행마다 다시 묻지 않는다). 그 대신 카드에 그 정책을 밝혀 적고(동의에 `guard: 'ask'`), 허락할 때마다 결정 원장(`pro_policy_decisions`, 「내 계정으로 하는 작업」 정책 — 설정 › 정책·가드레일 › 결정 원장에서 관리자가 모든 사람의 줄을 본다)에 「<사이트>: 예약 「<이름>」의 내 계정 로그인 허락」 한 줄을 남긴다. 그 줄의 결정은 「기록」(`allow_audit`)이 아니라 「승인 필요」(`require_approval`)이고, 상태는 승인됨(`approved`, 승인한 사람 = 그 사람, 승인한 때 = 허락한 때)이다 — 원장에서 「묻기에 그 사람이 카드로 답했다」로 읽힌다. 「기록」 회사의 줄은 지금의 「기록」 줄과 같다(`allow_audit`). 정책을 적지 않은 동의(허락한 뒤 회사가 「묻기」로 바꿈 — `guard` 가 `ask` 가 아님)는 쓰지 않고, 그 뒤 처음 도는 실행이 정책을 적은 카드로 한 번 다시 묻는다. 「기록」 → 허락할 때 한 줄, 동의받은 작업이 시작할 때마다 또 한 줄. 「허용」 → 그대로.
- 묻는 때(결정 2), 허락하는 때(주소 — 409 `capped`, 그리고 「묻기」인지 다시 읽어 `guard` · 원장 줄을 정한다 — 카드로 허락하든 설정으로 허락하든 같다), 실행할 때(결정 4) 세 번 본다. 설정 화면은 막은 까닭을 보여 주고 「허락하기」를 감춘다. 「묻기」 회사의 설정 칸은 「허락하기」 곁에 카드와 같은 정책 줄을 보인다.

**고르지 않은 안:** (나) 「묻기」를 「차단」처럼 다루기 — 관리자가 「허용」 · 「기록」으로 바꿀 때까지 아무도 예약 실행에 로그인할 수 없다. (가) 정책을 적지 않고 동의 카드만 — 관리자가 모르는 사이 「묻기」가 한 번의 허락으로 채워진다. 사용자는 (다)를 골랐다. 「묻기」 가드레일이면 실행마다 작업 카드에서 다시 묻기 — 예약 실행에는 답할 사람이 없어 매번 멈춘다. 가드레일의 「묻기」가 지키려는 것은 「그 사람이 모르게 그 사람으로 일하지 않는다」이고, 동의 카드가 사이트 · 범위 · 만료를 밝혀 그것을 지킨다. 회사마다 설치 스위치를 두는 안 — 회사마다의 상한은 이미 가드레일 항목이 사이트 범위까지 갖고 있다.

### 7. 기록 — 실행 기록과 결정 원장

브라우저 작업의 실행 기록(`pro_run_journal`, `browser_task`)에 `consent`(`used` · `none` · `expired` · `void` · `off_site` · `capped` · `guarded`)를 남긴다. 결정 원장에는 「묻기」 · 「기록」 가드레일에서 허락할 때 한 줄, 「기록」 가드레일에서 동의받은 작업이 시작할 때마다 한 줄을 남긴다(기존 「기록」 줄과 같은 모양 — 사이트와 무엇, 입력한 글은 없음). 동의 카드의 답 · 거두기는 동의의 `answeredAt` · `status`에 남고 서버 기록에 한 줄을 남긴다.

### 8. 화면

- 채팅 칩 `loginAsk`: 강력 알람 질문 칩과 같은 꼴(아이콘 열쇠, 글, 단추 둘, 답한 뒤 한 줄). 다른 기기에서 답하면 메시지 갱신 이벤트로 같이 바뀐다.
- 작업 카드: 동의받은 작업은 「예약 허락으로 내 계정 사용 · <사이트>」 한 줄. 승인 카드는 기한(「<시각>까지 답하지 않으면 건너뛰어요」)을 보여 준다.
- 설정 › 예약된 작업: 행의 「로그인 허락」 표시, 자세히의 「내 계정 로그인」 칸(상태 · 사이트 · 만료 · 범위 한 줄 · 거두기 / 허락하기 / 막은 까닭). 한영 사전(`src/i18n/ko-en.json`)에 문구를 더한다.

## 그림

### 구조

구현한 뒤의 모양이다. (새)는 이 변경으로 생긴 것이다.

```mermaid
classDiagram
  class pro_schedules {
    <<table>>
    id
    user_id
    tenant_id
    prompt
    skill
    params
    state.login (새)
  }
  class scheduleLogins {
    <<module 새>>
    afterSchedule(userId, threadId, s, text)
    readSites(s, text)
    decideNeed(text, name, prompt, sites)
    capOf(sites)
    answer(user, scheduleId, consentId, answer)
    grant(user, scheduleId)
    revoke(user, scheduleId)
    list(user)
    consentFor(userId, scheduleId, sk, startUrl)
    planOf(userId, scheduleId)
    reask(s, why)
    fingerprint(s)
    swap(userId, scheduleId, next, from)
  }
  class scheduleLoginRoutes {
    <<route 새>>
    getLogins()
    postLogin()
    postRevoke()
  }
  class alarms {
    <<module>>
    afterSchedule()
    decideAlarm()
  }
  class judge { <<module>> judge() }
  class skillPack { <<module>> skillPack(name) }
  class agentBrowser {
    <<module>>
    resolveCaller()
    namedSites()
    siteDecision()
    asPersonMode()
    startTask()
  }
  class browser {
    <<module>>
    runBrowserTaskNow(consent 새)
    effectGate()
    consentFloor(modes) 새
    consentApproval() 새
    consentStop() 새
    stopConsented(userId, scheduleId) 새
    leaveGate()
    waitForUser(until 새)
    atWall()
    pickItem()
  }
  class agent {
    <<module>>
    schedule_task
    runScheduleNowTurn(by 새)
    delegate(schedule 새)
  }
  class missions {
    <<module>>
    runMission(opts.by 새)
    runPromptSchedule()
    runMissionAs()
  }
  class mailOut { <<module>> asAgentRun(schedule 새) callingTurn() }
  class browserApprovals { <<module>> approvalPolicy() recordAudit(decision, status, approvedBy 새) }
  class MissionList { <<vue>> 내 계정 로그인 칸 (새) }
  class Message { <<vue>> loginAsk 칩 (새) }
  agent --> scheduleLogins : 예약을 만든 뒤
  agent --> missions : 지금 실행 + by
  missions --> agent : delegate(schedule)
  missions --> mailOut : 스킬 예약 실행 등록
  scheduleLogins --> pro_schedules : state.login 조건부 갱신
  scheduleLogins --> agentBrowser : namedSites · asPersonMode
  scheduleLogins --> judge
  scheduleLogins --> browserApprovals : 허락 줄 (recordAudit)
  scheduleLogins --> skillPack : schedule-login
  agentBrowser --> scheduleLogins : consentFor
  agentBrowser --> browser : runBrowserTask(consent)
  browser --> browserApprovals : 회사 항목 · 원장
  MissionList --> scheduleLoginRoutes : 목록 · 허락 · 거두기
  scheduleLoginRoutes --> scheduleLogins
  scheduleLogins ..> browser : revoke → stopConsented
  Message --> scheduleLoginRoutes : POST login
  alarms ..> judge : 같은 판정 틀
```

### 흐름 — 예약을 만들고 동의한다

```mermaid
sequenceDiagram
  participant P as 사람(채팅)
  participant A as agent.js schedule_task
  participant SL as scheduleLogins (새)
  participant AB as agentBrowser namedSites
  participant J as judge (schedule-login)
  participant DB as pro_schedules
  P->>A: 「매월 1일 … 노트 백업하고 지워 줘」
  A->>DB: 예약 만들기
  A-->>P: 「예약됨 · 노트 정리」 칩
  A-)SL: afterSchedule (기다리지 않음)
  SL->>AB: 예약의 말 → 사이트 · 스킬
  alt 사이트 없음
    SL-->>SL: 끝 (기록)
  else 사이트 있음
    SL->>J: 계정이 필요한가
    alt account ≥ 0.6
      SL->>SL: capOf (PRO_SCHEDULE_LOGINS · 가드레일)
      alt 막힘
        SL-->>P: 안내 칩 「예약 실행은 로그인하지 않아요」
      else 열림
        SL->>DB: state.login = asked (guard)
        SL-->>P: loginAsk 칩 「허락」 · 「안 함」 (묻기면 회사 정책 줄)
        P->>SL: POST /api/schedules/:id/login {grant}
        SL->>DB: asked → granted (조건부, until)
        opt 가드레일 묻기 · 기록
          SL->>SL: recordAudit 「예약 로그인 허락」 (관리자가 결정 원장에서 봄)
        end
        alt 이미 답함
          SL-->>P: 409 answered (남은 답 표시)
        end
      end
    else 판정 없음 · 기준 아래
      SL-->>SL: 묻지 않음 (기록)
    end
  end
```

### 흐름 — 예약 시각의 실행

```mermaid
sequenceDiagram
  participant C as 예약 시계
  participant M as missions
  participant AG as 에이전트(deepagents)
  participant AB as agentBrowser startTask
  participant SL as scheduleLogins consentFor
  participant B as browser
  participant P as 사람(Home · 휴대폰)
  C->>M: fireSchedule
  M->>AG: delegate(schedule: {id, trigger: cron})
  AG->>AB: browser_task(skill: 노트 서비스)
  AB->>SL: consentFor(사람, 예약, 스킬 · 시작 주소)
  alt 쓸 수 있는 동의 + 동의한 사이트
    AB->>B: run(consent, 서버 프로필, noVault false, confined)
    B->>B: 로그인 벽 → 보관함 로그인
    alt 로그인 실패 · 로그인 여럿 · 코드 없음
      B-->>P: 「로그인하지 못해 멈췄어요」 알림
      B-->>AG: failed · need login
    else 로그인됨
      B->>B: 목록 읽기 · 내려받기 (판정: 보기 · 자기 작업 공간)
      B->>B: 「삭제」 판정 → 되돌릴 수 없는 일
      B-->>P: 승인 카드 + Home · 알림 (기한)
      alt 승인
        P->>B: 승인
        B->>B: 그 단계에서 삭제 → 이어 감
      else 취소
        B->>B: 하지 않음
      else 기한 지남
        B-->>P: 「기한이 지나 건너뛰었어요」 알림
      else 서버 재시작
        B-->>P: 카드 「끊김 · 다시 하기」 (사람이 누르면 사람이 있는 작업으로)
      end
      B-->>AG: 결과
    end
  else 동의 없음 · 만료 · 지문 바뀜 · 정책 뒤 묻기 · 동의 밖 · 막힘
    AB->>B: run(임시 브라우저, 읽기만, readOnlyWhy)
    opt 만료 · 지문 바뀜 · 정책 뒤 묻기
      SL-->>P: 동의 칩 다시 (한 번)
    end
  end
```

### 흐름 — 채팅의 「지금 실행」

```mermaid
sequenceDiagram
  participant P as 사람(채팅)
  participant A as agent.js runScheduleNowTurn
  participant M as missions runMission(manual)
  participant AG as 에이전트
  participant AB as agentBrowser startTask
  participant B as browser
  P->>A: 「일단 지금 바로 한번 해봐」 (typed)
  alt 라우터 모델이 run_schedule_now 를 고름
    A->>M: runMission(by: {msgId, said})
  else 낱말 규칙 wantsRunNow 가 고름
    A->>M: runMission(by 없음) → 사람이 없는 실행(동의가 있으면 동의받은 실행)
  end
  M->>AG: delegate(schedule: {id, trigger: manual, by})
  AG->>AB: browser_task
  AB->>AB: by → 사람의 요청(사람이 있는 작업)
  AB->>AB: 예약의 사이트(동의 · 없으면 예약의 말 읽기) = 정해 둔 사이트
  AB->>AB: 가드레일 「내 계정으로 하는 작업」
  alt 차단
    AB->>B: 읽기만
  else 허용 · 기록 · 묻기(시작 카드)
    AB->>B: run(own, said: 이번 메시지, confined: 예약의 사이트)
    B->>B: 「삭제」 → 승인 카드(기한 없음, 지금과 같다)
  end
  opt 서버가 만든 메시지 · 파일만
    A->>M: by 없이 → 사람이 없는 실행
  end
```

### 배포

배포 변화 없음. 새 서비스 · 파드 · 외부 의존은 없다. 새 SQL 도 없다. 새 환경 변수 네 개(`PRO_SCHEDULE_LOGINS` · `PRO_SCHEDULE_LOGIN_DAYS` · `PRO_SCHEDULE_LOGIN_MAX_DAYS` · `PRO_SCHEDULE_APPROVAL_HOURS`)는 기본값이 있어 운영 설정을 바꾸지 않아도 된다(`.env.example` · `install/README.md` · `install/docker-compose.yml`).

## 여러 사용자 · 여러 대일 때

- **상태를 두는 곳**: 동의는 데이터베이스의 예약 행에 있다. 모든 서버가 같은 동의를 읽고, 답 · 거두기 · 무효 · 다시 묻기는 조건부 갱신이라 두 서버가 동시에 해도 하나만 된다. 동의를 메모리에 캐시하지 않는다(작업마다 한 번 읽는다).
- **예약 실행**: 예약 시계는 지금처럼 한 곳에서 돈다(pg_cron 또는 `PRO_CRON_MODE=server`의 한 대). 실행 하나는 그 실행을 받은 서버가 끝까지 돈다(지금과 같다).
- **브라우저 · 상한 · 줄**: 동의받은 작업도 지금의 상한을 그대로 쓴다. 에이전트 작업의 사람마다 상한(`PRO_BROWSER_AGENT_TASKS`, 기본 2)에 걸리면 거절(까닭은 에이전트에게), 브라우저 자리(사람별 `PRO_BROWSER_PARALLEL` · 서버 전체 `PRO_BROWSER_PARALLEL_ALL` · 열린 작업 `PRO_BROWSER_OPEN_ALL`)에 걸리면 줄(카드에 까닭). 승인을 기다리는 동의 작업은 지금의 기다리는 작업처럼 사람별 두 상한에 들고 서버 전체 자리에는 들지 않으며, 그 사람의 다른 작업은 같은 브라우저의 다른 탭에서 돈다. 다음 예약 시각에 앞 실행의 카드가 열려 있으면 그 카드는 기한까지 두고 새 실행은 같은 상한을 따른다. 예약 실행은 자리를 미리 잡지 않는다.
- **소유(임대)**: 기다리는 승인 카드는 그 작업을 연 서버가 쥔다(작업 카드의 `held` 임대, 30초마다). 카드의 기다리는 상태 · 기한은 카드에 있다. 그 서버가 죽거나 다시 시작되면 다음 서버가 카드를 「끊김 · 다시 하기」로 바꾸고, 사람이 「다시 하기」를 누르면 그 사람이 있는 작업으로 이어 간다. 기한 타이머는 그 서버의 메모리에 있어, 끊긴 카드는 기한 알림을 보내지 않는다(끊김 알림이 대신 간다).
- **지금 한 대인 부분**: 승인 카드의 답과 거두기(그 예약의 동의받은 작업 멈추기)는 그 작업을 쥔 서버에서만 작업에 닿는다(거두기 자체 — 동의의 상태 — 는 데이터베이스라 어느 서버에서든 된다). 운영은 지금 Lite 파드 하나라 문제가 없다. 앱 서버를 늘리면 브라우저를 작업 파드로 옮기는 단계(작업 카드 임대 ADR 의 다음 단계)에서 답을 주인 서버로 넘기는 길을 함께 둔다. 이 변경은 그 길에 새 상태를 더하지 않는다. 그 단계에서는 기다리는 카드의 기한 타이머를 카드에 남은 `until` 로 다시 건다(지금은 그 서버의 메모리).
- **「준비 중」**: 브라우저가 앱 서버 안에서 돌아 작업 파드를 띄우는 시간이 없다. 작업 파드로 옮기면 동의받은 작업도 다른 작업과 같은 「준비 중」을 보인다.
- **여러 회사**: 동의는 그 예약의 회사에서만 쓰인다(예약 실행은 그 예약의 회사 안에서 돈다). 가드레일도 그 회사의 것을 읽는다.

## Risks / Trade-offs

- [그 사람의 쿠키가 있는 프로필에서 사람 없이 돈다] → 동의한 사이트 · 로그인 호스트에 묶고, 다른 호스트는 묻지 않고 막는다. 되돌릴 수 없는 일 · 보내기 · 게시 · 결제는 언제나 카드. 결제 정보는 넣지 않는다.
- [판정이 계정이 필요한 예약을 놓친다] → 설정의 「허락하기」로 사람이 직접 준다. 판정 기준은 회사가 스킬 팩으로 고친다.
- [승인 카드를 기다리며 브라우저 탭을 오래 쥔다] → 자리는 놓는다. 기한 기본 12시간(최대 72). 재시작이면 끊김으로 정직하게 보인다.
- [예약의 말이 바뀌어도 사이트가 같으면 지문 때문에 다시 묻는다] → 지금은 예약의 말을 고치는 길이 없어 드물다. 다시 묻는 것은 안전한 쪽이다.
- [「지금 실행」이 예약의 사이트에 묶인다] → 이번 메시지가 다른 사이트를 말하면 그 사이트도 지금처럼 그 사람의 사이트가 된다(사이트 읽기는 이번 메시지도 읽는다 — `agent-browser` 델타에 적었다).
- [승인을 기다리는 동의 작업 둘이 그 사람의 에이전트 작업 상한(2)을 기한까지 채운다] → 그동안 그 사람이 채팅에서 맡기는 에이전트의 브라우저 작업은 거절되고, 거절 문구가 「사람의 승인을 기다리는 작업도 셉니다」라고 말한다. 승인 · 취소하면 바로 풀린다. 지켜보다 잦으면 동의 작업을 따로 세는 상한을 둔다(후속 후보).
- [같은 「지금 실행」이 말에 따라 사람 있음 · 없음으로 갈린다(낱말 규칙의 지름길)] → 낱말 규칙의 판단에 로그인을 걸지 않는 쪽을 골랐다. 지름길을 걷어 내는 후속에서 하나로 맞춘다.
- [「묻기」 회사에서 한 번의 허락이 오래 간다] → 카드가 정책을 밝히고, 허락마다 관리자의 결정 원장에 남으며, 만료(기본 90일)가 있다.
- [같은 시각의 예약들이 승인을 기다리며 서버의 열린 작업 자리(`PRO_BROWSER_OPEN_ALL`, 기본 12)를 기한까지 차지한다] → 지금의 기다리는 작업과 같은 규칙이며, 그동안 새 작업은 까닭과 함께 줄을 선다. 기한(기본 12시간)이 상한이다. 운영에서 자리가 모자라면 기한을 줄이거나 열린 작업 상한을 늘린다(실행 기록 `consent` · `ask` 행으로 지켜본다).
- [거두기 · 막기가 이미 도는 작업에 닿는 때] → 거두기는 그 예약의 동의받은 작업을 멈추고 열린 승인 카드를 닫는다. 설치 설정 · 가드레일은 다음 작업부터(되돌릴 수 없는 일의 항목은 동작마다) 적용한다.
- [열린 PR #254(web-answer-evidence)가 `agentBrowser.js` · `browser.js` 를 고친다] → 그 가지 코드는 가져오지 않는다. 먼저 병합되면 main 을 합친다.

## 결과

구현(2026-12-10)에서 바꾼 것 — 검토 대상:
- 서버: 새 `server/lib/scheduleLogins.js`(동의의 묻기 · 답 · 허락하기 · 거두기 · 목록 · 다시 묻기 · 쓸 수 있는지 · 예약의 사이트), `server/routes/scheduleLogins.js`(주소 셋), 스킬 팩 `skills/schedule-login`. `server/lib/agentBrowser.js`(예약 실행을 찾고 · `by` → 사람의 요청 갈래 · 동의받은 실행의 인자 · 읽기만의 까닭 · 에이전트 안내 · 「기록」 줄), `server/lib/browser.js`(`consent` 인자 — 서버 프로필 · 보관함 · 서버만 · 머물기, 동작 판정의 바닥 `consentFloor` · `noAsked`, 기한 있는 승인 `consentApproval` · `waitForUser until`, 로그인 멈춤 `consentStop` · `endWith`, 거두기 `stopConsented`, 올리기는 허락한 사이트로만), `server/lib/agent.js`(예약을 만든 뒤 묻기, `run_schedule_now` 의 `by`, `delegate` 의 `schedule`), `server/lib/missions.js` · `server/lib/mailOut.js`(실행에 예약 · `by` · 대화를 싣기), `server/lib/browserApprovals.js`(`recordAudit` 결정 · 상태 · 승인한 사람).
- 화면: `Message.vue` 동의 칩 · 막힘 칩, `TaskCard.vue` 「예약 허락으로 내 계정 사용」 · 「서버 브라우저 · 예약 허락」 · 기한 줄, `MissionList.vue` 「내 계정 로그인」 칸 · 목록 표시, 한영 사전.
- 설정 · 문서: `server/.env.example` · `install/.env.example` · `install/docker-compose.yml` · `install/README.md` 「예약 실행의 내 계정 로그인」.
- 데이터: SQL 없음. 동의는 `pro_schedules.state.login`.

시험(2026-12-10, 이 작업 트리 · 개발 DB · 실제 Chromium, BFF 는 `NODE_PATH` 로 `word-extractor`):
- 단위 `server/test/scheduleLogins.test.js` 16/16 — SLC-U-01 · 02 · 04 · 07 · 10~14 · 19~24 · 26 · 28 · 31
- DB `server/test/scheduleLogins.integration.test.js` 6/6 — SLC-U-03 · 05~09 · 21 · 25 · 29 · 33 · 다시 묻기
- 통합 `server/test/scheduleLogins.browser.e2e.mjs` 3/3 — SLC-I-01 · 02(SLC-U-15 · 16 · 32) · 03(SLC-U-17 · 18 · 27 · 30)
- 화면 `e2e/tests/feature/scheduled-login-consent.spec.js` F-SLC-01~06 6/6(1280 · 390 · 밤 · 영어), 고치기 전 기록 F-SLC-00(origin/main 코드: `readOnlyWhy: not the person's message`, 로그인 화면에서 멈춤)
- 이웃: 단위 `agentBrowser` 46 · `agentBrowser-room-rule` 21 · `browserIntent` 42 · `guardrails` 25 · `alarms` · `browser-vault` · `vault` · `agentBrowserGuard` · `scheduleTicker` 모두 통과(`scheduleTenant.integration` 은 개발 DB 에 회사 `ohsy` 가 없어 시작 전에 실패 — 이 변경과 무관). 화면 `agent-browser` 20/20 · `browser-intent` 13/13 · `guardrails` 4/4 · `agenda-reminders` 10/10 · `browser-vault-wall` 4/4 · `schedules` 2/2(F-SC-01 은 회사 스킬이 없어 건너뜀). `vault-connectors` 3개는 이 작업 트리로 띄운 BFF 에서 보관함 주소가 사람 id 를 받지 못해 실패 — 보관함 주소 · 로그인은 이 변경이 고치지 않았다. `vite build` 통과.

지켜볼 기록: 실행 기록 `browser_task` 의 `consent`(`used` · `none` · `expired` · `changed` · `policy` · `offSite` · `off` · `guarded`) · `run_now`, `consent_stop` · `consent_skip` 행, 서버 기록 `[schedule-login]` · `[agent-browser] start … by the schedule's permission`, 결정 원장의 「예약 「…」의 내 계정 로그인 허락」 줄.

후속 후보: 낱말 규칙 「지금 실행」 지름길 걷어 내기(라우터 판단으로), 동의 작업을 따로 세는 상한(기다리는 카드가 에이전트 작업 상한을 채울 때), 작업 파드로 옮길 때 기한 타이머를 카드의 `until` 로 다시 걸기, PC 브라우저로 예약 실행(범위 밖).
