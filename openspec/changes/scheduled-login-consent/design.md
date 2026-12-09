# ADR: 예약 실행의 로그인은 예약마다 받은 동의로만 하고(동의한 사이트 · 서버 브라우저 · 만료), 되돌릴 수 없는 일은 기한 있는 승인 카드를 기다리며, 채팅에서 시킨 「지금 실행」은 사람이 있는 실행으로 본다

- 상태: 제안 · 2026-12-09 (구현 전 초안 — 독립 검증 `verify.md` 를 받은 뒤 구현한다)
- 결정 기록: 사용자 결정 2026-12-09 「예약마다 동의(추천)」(proposal 「요청」). 그 밖은 위임 판단(proposal 「확인할 것 · 위임 판단」, 아래 결정마다)
- 스펙: `openspec/specs/scheduled-login-consent`(새 능력), `agent-browser` 「사람이 있을 때만 그 사람의 작업으로 실행한다」, `scheduled-task-run-and-telegram` 「이미 있는 예약 작업을 지금 한 번 실행한다」, `guardrails` 「브라우저 에이전트의 가드레일은 정책 엔진의 항목이다」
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
| 회사 상한 | 가드레일 「내 계정으로 하는 작업」(`asPersonMode`), 결정 원장(`recordAudit`) | 설치 스위치 `PRO_SCHEDULE_LOGINS` |
| 재시작 | 작업 카드의 임대와 「끊김 · 다시 하기」(`browserLease.js`) | 없음(그대로) |

**선택하지 않은 재사용:** 회사 스위치 `PRO_BROWSER_TOOL_LOGINS=unattended`를 예약마다로 쪼개는 안 — 그 스위치는 사람이 없는 모든 실행(루틴 · 서버가 만든 턴 포함)에 걸리고, 사이트 · 만료 · 거두기가 없다. 사용자가 고른 「예약마다 동의」와 단위가 다르다.

## Decisions

### 1. 동의는 예약 행의 `state.login` 하나다 — 예약 하나에 동의 하나

동의는 `pro_schedules.state.login = {id, status, sites, labels, signIns, skills, fp, askedAt, answeredAt, until, cardId, threadId, why}`로 둔다. `status`는 `asked` · `granted` · `declined` · `revoked` · `void`이고, 만료는 `granted`이면서 `until`이 지난 것으로 읽는다. 동의한 사람은 예약의 주인(`user_id`)이며, 예약은 회사(`tenant_id`)를 가진다. 답 · 거두기 · 무효는 모두 `where id=$1 and user_id=$2 and state->'login'->>'id'=$3 and state->'login'->>'status'=$4` 꼴의 조건부 갱신이다. 그래서 두 기기 · 두 서버가 같은 카드에 답해도 하나만 바뀌고, 나중 답은 409 `answered`를 받는다. 예약을 지우면 행과 함께 동의도 사라진다.
- `fp`(할 일 지문): 예약의 할 일 — 프롬프트 · 스킬 · 입력(`params`) · 프로세스 — 를 정규화한 JSON 의 sha256 앞 16자리. 실행할 때 지금 예약의 지문과 다르면 그 동의는 `void`가 된다.
- 만료: `until = 답한 때 + min(PRO_SCHEDULE_LOGIN_DAYS, PRO_SCHEDULE_LOGIN_MAX_DAYS)`일.

**고르지 않은 안:** 새 테이블(`pro_schedule_logins`, SQL 081) — 거둔 동의의 이력을 남기고 동의를 따로 셀 수 있다. 하지만 이 기능이 쓰는 것은 예약마다 살아 있는 동의 하나뿐이고, 예약을 지우면 함께 지워져야 하며, 예약마다의 다른 설정(강력 알람 · 텔레그램)도 같은 자리에 있다. 새 테이블은 운영 SQL 단계와 「예약 하나에 하나」를 지키는 부분 유일 색인이 필요하다. 이력이 필요하면 결정 원장 · 실행 기록으로 남긴다(결정 7).

### 2. 묻는 때와 판정 — 사이트는 지금의 사이트 읽기로, 「계정이 필요한가」는 판정 서버로

예약이 만들어진 직후(`schedule_task` — 프롬프트 예약과 스킬 예약, 프로세스 예약은 빼고), 강력 알람의 판정처럼 기다리지 않고 뒤에서 이렇게 한다.
1. 바깥 상한(결정 6)이 막으면 안내 칩 하나만 붙이고 끝낸다.
2. 예약의 말(사람이 이번에 쓴 말 · 예약 이름 · 할 일)을 지금의 사이트 읽기에 넣어 사이트와 브라우저 스킬을 받는다. 없으면 끝낸다.
3. 판정 서버에 「이 일이 그 사람의 계정 안의 것을 다루는가, 공개 페이지만 읽으면 되는가」를 묻는다(스킬 팩 `schedule-login`: 기준 `prompts/judge.md`, 질문 · 보기, `rules.json` 의 `accountMin` 0.6 · 8초). `account` 가 기준 이상이면 동의를 `asked`로 쓰고 칩 카드를 붙인다. 판정이 오지 않거나 기준 아래면 묻지 않는다(서버 기록에 까닭).
4. 사이트의 로그인 호스트는 그 사이트 스킬의 `metadata.sign_in`에서 가져온다(서버의 데이터).

설정의 「내 계정 로그인 허락하기」는 2번만 하고(판정 없이) 바로 `granted`로 쓴다 — 사람이 직접 누른 것이 동의다.

**고르지 않은 안:** (가) 사이트 읽기가 사이트를 하나라도 찾으면 언제나 묻기 — 「매일 공개 뉴스 요약」 같은 예약마다 카드가 붙는다. 사람이 있는 작업은 말에 사이트가 있으면 그 사람의 브라우저로 일하지만, 그때는 사람이 지켜보고 있다. 예약의 동의는 오래 남는 허락이라, 필요한 때만 묻는다. (나) 사이트가 로그인 호스트를 가진 스킬인지로 정하기 — 서버의 데이터라 규칙으로 봐도 되지만, 스킬이 없는 사이트(그 사람의 은행 · 사내 사이트)에서 계정이 필요한 일을 놓친다. 「필요한지는 모델이 판단한다」(브리프)를 따른다.

### 3. 채팅에서 시킨 「지금 실행」은 사람의 메시지를 싣고 돈다 — 사람이 있는 실행

채팅의 「지금 실행」(말로 시킨 것, 라우터의 `run_schedule_now` 도구로 시킨 것 모두)이 그 턴의 사람 메시지 `{msgId, said}`를 예약 실행에 싣는다. 메시지가 그 사람이 직접 쓴 말일 때만 싣는다(서버가 만든 메시지 · 이어 하기 · 자동 루틴 · 습관 · 파일만 보낸 메시지는 싣지 않는다 — 지금 「그 사람의 말」을 가리는 표시를 그대로 쓴다). 실행의 에이전트가 브라우저 작업을 부르면, 그 작업은 턴 없는 「사람의 요청」 갈래로 사람이 있는 작업이 된다 — 기록에서 찾은 요청(Lite 재시작 뒤)과 같은 길이다. 차이는 둘이다.
- **사이트**: 그 메시지(「일단 지금 바로 한번 해봐」)는 사이트를 말하지 않는다. 그래서 예약이 정해 둔 사이트를 프로젝트 계획의 사이트처럼 「정해 둔 사이트」로 준다 — 동의가 있으면 동의의 사이트, 없으면 예약의 말을 읽은 사이트. 작업은 그 사이트와 로그인 호스트에 머물고(다른 호스트는 카드), 그 사람의 「내 계정으로 하는 작업」 가드레일을 지금처럼 따른다.
- **동작 판정의 말**: 판정은 이번 메시지의 말만 읽는다. 예약의 말은 브라우저 모델의 배경으로만 간다. 그래서 「지우기」는 이번 메시지가 지우라고 하지 않는 한 승인 카드를 띄운다(사용자 결정 「되돌릴 수 없는 일(삭제 등)은 그때마다 승인 카드」).

설정 화면의 「지금 실행」 단추와 예약 시각의 실행은 싣는 말이 없다 → 사람이 없는 실행(동의가 있으면 결정 4).

**고르지 않은 안:** (가) 예약의 말을 이번 메시지의 말에 합치기 — 예약의 말이 「…지워 줘」를 담고 있어 의도 판정이 삭제를 카드 없이 보낼 수 있다. (나) 「지금 실행」도 동의로만 로그인 — 사람이 지켜보며 막을 수 있는 실행까지 동의를 요구하게 되고, 동의를 거절한 사람은 지금 실행도 못 한다. (다) 「지금 실행」을 사람의 턴 안에서 돌리기 — 예약 실행은 그 예약의 대화로 결과를 보내는 따로 된 턴이고(`chat-thread-list` 「예약 작업과 브리프는 자기 대화에 놓인다」), 사람의 턴에 붙이면 사람이 보던 대화에 결과가 섞인다.

### 4. 동의받은 예약 실행 — 서버 브라우저 · 보관함 · 동의한 사이트에만

예약 실행의 에이전트가 브라우저 작업을 부르면 서버가 그 예약을 찾는다(예약 턴 · 스킬 예약 실행에 예약 id 를 싣는다). 쓸 수 있는 동의(허락 · 만료 전 · 지문 같음 · 결정 6이 막지 않음)가 있고 작업의 사이트(스킬의 사이트 또는 시작 주소의 호스트)가 동의한 사이트이면 「동의받은 예약 실행」으로 연다.
- 서버 브라우저의 그 사람 프로필에서(임시 브라우저가 아니다), 보관함을 쓰도록(`noVault: false`) 연다. 일하는 곳은 언제나 서버다(`where: server`).
- 여전히 「지켜보는 사람이 없는」 작업이다. 로그인 벽 · 일회용 코드 · 고르기 · 이 대화의 파일 고르기 · 올리기 카드처럼 사람을 기다리는 곳은 기다리지 않는다(결정 5). 예외는 되돌릴 수 없는 일의 승인 카드 하나다(결정 4-1).
- 동의한 사이트와 로그인 호스트에 머문다. 규칙 · 승인으로 정한 사이트에 머무는 지금의 문을 쓰되, 동의받은 작업은 묻지 않고 막는다(카드에 답할 사람이 없다). 그 사람의 쿠키가 있는 프로필이라, 동의 밖의 사이트(메일 등)를 읽지 않기 위해서다.
- 판정이 보기 · 자기 작업 공간의 일로 기울면 그대로 한다(회사 「사람이 시킨 동작」 항목). 이 작업이 받은 파일은 동의한 사이트에 올릴 수 있다.
- 작업 카드에는 `consent {scheduleId, sites, until}`을 두고 「읽기만」을 두지 않는다. 카드는 예약의 대화(`context aside`)에 놓는다.
- 동의가 없거나 쓸 수 없거나 사이트가 동의 밖이면 지금처럼 임시 브라우저에서 읽기만 하고, 그 까닭(정해진 문구)을 카드 · 에이전트에 남긴다. 만료 · 지문 바뀜이면 그 예약의 채팅에 동의 칩을 한 번 다시 붙인다(동의가 `asked`가 아닐 때만). 동의 밖의 사이트로는 다시 묻지 않는다(동의의 사이트는 사람의 말에서만 나오게 한다).

#### 4-1. 되돌릴 수 없는 일은 기한 있는 승인 카드 — 그 단계에서 기다린다

동의받은 작업의 동작 판정은 사람이 있는 작업과 같은 판정을 쓰되 세 가지를 바꾼다.
- 회사 항목을 읽되, 결제 · 장보기 · 보내기 · 게시 · 되돌릴 수 없는 일 · 확실하지 않은 동작은 항목이 「허용」 · 「기록」이어도 「묻기」로 본다(「차단」은 그대로). 동의는 되돌릴 수 없는 일을 허락하지 않았다.
- 판정에 사람의 말을 넣지 않고, 의도 판정과 둘째 질문을 하지 않는다. 이 실행에 사람의 말이 없다.
- 「묻기」면 승인 카드를 띄워 그 단계에서 기다리되 기한(`PRO_SCHEDULE_APPROVAL_HOURS`, 기본 12)을 둔다. 지금의 승인 카드와 같은 카드이며, Home 카드와 휴대폰 알림이 간다(지금은 사람이 없는 작업이면 알림을 보내지 않는다 — 동의받은 작업은 보낸다). 승인 → 그 단계에서 그 동작을 하고 이어 간다. 취소 → 하지 않는다. 기한 → 카드를 「기한이 지나 건너뛰었어요」로 닫고, 그 동작은 하지 않았다고 모델에 알리며, 그 사람에게 건너뜀 알림을 보낸다.

**고르지 않은 안:** (가) 승인 카드를 띄운 뒤 작업을 끝내고, 승인하면 작업을 새로 이어 가기(다시 하기와 같은 길) — 브라우저를 오래 잡지 않지만, 이어 간 작업이 「승인한 그 동작」을 알아보려면 화면이 바뀐 뒤 다시 판정해야 한다(의도 판정이 모델에 달림). 지금의 「그 단계에서 기다림」은 승인 한 번으로 바로 그 동작을 한다. 기다리는 동안 자리는 이미 놓는다. (나) 동의 범위에 「지우기까지」를 두기 — 사용자 결정(「되돌릴 수 없는 일은 그때마다 승인 카드」)과 다르다.

### 5. 로그인이 풀렸거나 2단계 인증이면 멈추고 알린다

로그인 벽: 보관함의 로그인을 먼저 넣는다(지금과 같다). 넣을 로그인이 없거나, 사이트가 받지 않거나, 사람 확인이 나오면 동의받은 작업은 기다리지 않고 `failed · need: login`(또는 `captcha`)으로 끝낸다. 일회용 코드: 메일함에서 2분 찾고(지금과 같다), 없으면 같은 방식으로 끝낸다. 끝날 때 그 사람에게 「<예약>: <사이트>에 로그인하지 못해 멈췄어요 …」 알림을 한 번 보낸다(같은 작업에서 두 번 보내지 않는다).

**고르지 않은 안:** 지금의 사람이 없는 작업처럼 모델에게 「다른 길로 하라」는 힌트만 주기 — 로그인 없는 공개 화면으로 일을 마친 척할 수 있다(사용자 사례: 소개 화면만 보고 끝). 동의받은 작업은 그 사이트의 내 계정 일이므로 멈추는 것이 맞다.

### 6. 바깥 상한 — 설치 스위치와 회사 가드레일, 실행마다 다시 본다

- 설치 스위치 `PRO_SCHEDULE_LOGINS`: `consent`(기본) · `off`. `off`면 묻지도 쓰지도 않는다(이미 있는 동의는 지우지 않는다). 이 서버의 모든 회사에 걸린다.
- 회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」을 동의한 사이트들에서 읽는다(가장 엄한 것): 「차단」 → `off`와 같다. 「묻기」 → 동의 카드가 그 물음이다(예약 실행마다 다시 묻지 않는다). 「기록」 → 동의받은 작업이 시작할 때마다 결정 원장에 한 줄. 「허용」 → 그대로.
- 묻는 때(결정 2), 허락하는 때(주소 — 409 `capped`), 실행할 때(결정 4) 세 번 본다. 설정 화면은 막은 까닭을 보여 주고 「허락하기」를 감춘다.

**고르지 않은 안:** 「묻기」 가드레일이면 실행마다 작업 카드에서 다시 묻기 — 예약 실행에는 답할 사람이 없어 매번 멈춘다. 가드레일의 「묻기」가 지키려는 것은 「그 사람이 모르게 그 사람으로 일하지 않는다」이고, 동의 카드가 사이트 · 범위 · 만료를 밝혀 그것을 지킨다. 회사마다 설치 스위치를 두는 안 — 회사마다의 상한은 이미 가드레일 항목이 사이트 범위까지 갖고 있다.

### 7. 기록 — 실행 기록과 결정 원장

브라우저 작업의 실행 기록(`pro_run_journal`, `browser_task`)에 `consent`(`used` · `none` · `expired` · `void` · `off_site` · `capped` · `guarded`)를 남긴다. 「기록」 가드레일이면 결정 원장에도 남긴다. 동의 카드의 답 · 거두기는 동의의 `answeredAt` · `status`에 남고 서버 기록에 한 줄을 남긴다.

### 8. 화면

- 채팅 칩 `loginAsk`: 강력 알람 질문 칩과 같은 꼴(아이콘 열쇠, 글, 단추 둘, 답한 뒤 한 줄). 다른 기기에서 답하면 메시지 갱신 이벤트로 같이 바뀐다.
- 작업 카드: 동의받은 작업은 「예약 허락으로 내 계정 사용 · <사이트>」 한 줄. 승인 카드는 기한(「<시각>까지 답하지 않으면 건너뛰어요」)을 보여 준다.
- 설정 › 예약된 작업: 행의 「로그인 허락」 표시, 자세히의 「내 계정 로그인」 칸(상태 · 사이트 · 만료 · 범위 한 줄 · 거두기 / 허락하기 / 막은 까닭). 한영 사전(`src/i18n/ko-en.json`)에 문구를 더한다.

## 그림

### 구조

(새)는 이번에 더하는 것이다. 나머지는 지금 코드에 있다.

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
    answer(userId, scheduleId, consentId, yes)
    grant(userId, scheduleId)
    revoke(userId, scheduleId)
    list(userId)
    consentFor(userId, scheduleId, sk, startUrl)
    reask(s, why)
    capOf(sites)
    fingerprint(s)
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
    leaveGate()
    waitForUser(until 새)
    atWall()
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
  class browserApprovals { <<module>> approvalPolicy() recordAudit() }
  class MissionList { <<vue>> 내 계정 로그인 칸 (새) }
  class Message { <<vue>> loginAsk 칩 (새) }
  agent --> scheduleLogins : 예약을 만든 뒤
  agent --> missions : 지금 실행 + by
  missions --> agent : delegate(schedule)
  missions --> mailOut : 스킬 예약 실행 등록
  scheduleLogins --> pro_schedules : state.login 조건부 갱신
  scheduleLogins --> agentBrowser : namedSites · asPersonMode
  scheduleLogins --> judge
  scheduleLogins --> skillPack : schedule-login
  agentBrowser --> scheduleLogins : consentFor
  agentBrowser --> browser : runBrowserTask(consent)
  browser --> browserApprovals : 회사 항목 · 원장
  MissionList --> scheduleLogins : /api/schedule-logins
  Message --> scheduleLogins : /api/schedules/:id/login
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
  SL->>SL: capOf (PRO_SCHEDULE_LOGINS · 가드레일)
  alt 막힘
    SL-->>P: 안내 칩 「예약 실행은 로그인하지 않아요」
  else 열림
    SL->>AB: 예약의 말 → 사이트 · 스킬
    alt 사이트 없음
      SL-->>SL: 끝 (기록)
    else 사이트 있음
      SL->>J: 계정이 필요한가
      alt account ≥ 0.6
        SL->>DB: state.login = asked
        SL-->>P: loginAsk 칩 「허락」 · 「안 함」
        P->>SL: POST /api/schedules/:id/login {grant}
        SL->>DB: asked → granted (조건부, until)
        alt 이미 답함
          SL-->>P: 409 answered (남은 답 표시)
        end
      else 판정 없음 · 기준 아래
        SL-->>SL: 묻지 않음 (기록)
      end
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
    alt 로그인 실패 · 코드 없음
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
  else 동의 없음 · 만료 · 지문 바뀜 · 동의 밖 · 막힘
    AB->>B: run(임시 브라우저, 읽기만, readOnlyWhy)
    opt 만료 · 지문 바뀜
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
  A->>M: runMission(by: {msgId, said})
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
- **브라우저 · 상한 · 줄**: 동의받은 작업도 지금의 브라우저 자리(서버마다) · 사람마다의 에이전트 작업 수(`PRO_BROWSER_AGENT_TASKS`, 기본 2) · 줄을 그대로 쓴다. 예약 실행은 자리를 미리 잡지 않는다. 자리가 없으면 카드에 「줄 서 있어요」.
- **소유(임대)**: 기다리는 승인 카드는 그 작업을 연 서버가 쥔다(작업 카드의 `held` 임대, 30초마다). 카드의 기다리는 상태 · 기한은 카드에 있다. 그 서버가 죽거나 다시 시작되면 다음 서버가 카드를 「끊김 · 다시 하기」로 바꾸고, 사람이 「다시 하기」를 누르면 그 사람이 있는 작업으로 이어 간다. 기한 타이머는 그 서버의 메모리에 있어, 끊긴 카드는 기한 알림을 보내지 않는다(끊김 알림이 대신 간다).
- **지금 한 대인 부분**: 승인 카드의 답은 그 작업을 쥔 서버에서만 작업에 닿는다. 운영은 지금 Lite 파드 하나라 문제가 없다. 앱 서버를 늘리면 브라우저를 작업 파드로 옮기는 단계(작업 카드 임대 ADR 의 다음 단계)에서 답을 주인 서버로 넘기는 길을 함께 둔다. 이 변경은 그 길에 새 상태를 더하지 않는다.
- **「준비 중」**: 브라우저가 앱 서버 안에서 돌아 작업 파드를 띄우는 시간이 없다. 작업 파드로 옮기면 동의받은 작업도 다른 작업과 같은 「준비 중」을 보인다.
- **여러 회사**: 동의는 그 예약의 회사에서만 쓰인다(예약 실행은 그 예약의 회사 안에서 돈다). 가드레일도 그 회사의 것을 읽는다.

## Risks / Trade-offs

- [그 사람의 쿠키가 있는 프로필에서 사람 없이 돈다] → 동의한 사이트 · 로그인 호스트에 묶고, 다른 호스트는 묻지 않고 막는다. 되돌릴 수 없는 일 · 보내기 · 게시 · 결제는 언제나 카드. 결제 정보는 넣지 않는다.
- [판정이 계정이 필요한 예약을 놓친다] → 설정의 「허락하기」로 사람이 직접 준다. 판정 기준은 회사가 스킬 팩으로 고친다.
- [승인 카드를 기다리며 브라우저 탭을 오래 쥔다] → 자리는 놓는다. 기한 기본 12시간(최대 72). 재시작이면 끊김으로 정직하게 보인다.
- [예약의 말이 바뀌어도 사이트가 같으면 지문 때문에 다시 묻는다] → 지금은 예약의 말을 고치는 길이 없어 드물다. 다시 묻는 것은 안전한 쪽이다.
- [「지금 실행」이 예약의 사이트에 묶인다] → 이번 메시지가 다른 사이트를 말하면 그 사이트도 지금처럼 그 사람의 사이트가 된다(사이트 읽기는 이번 메시지도 읽는다).
- [열린 PR #254(web-answer-evidence)가 `agentBrowser.js` · `browser.js` 를 고친다] → 그 가지 코드는 가져오지 않는다. 먼저 병합되면 main 을 합친다.

## 결과

(구현 뒤에 쓴다 — 바꾼 것, 시험 ID · 통과 수, 지켜볼 기록.)
