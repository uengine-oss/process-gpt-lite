# ADR: 내 PC 에서만 알 수 있는 일은 기본 에이전트가 그 사람의 PC 의 CLI 에 넘겨 답한다 — 읽기는 자동, 바꾸는 일은 카드

- 상태: 구현 완료(검수 대기) · 2026-12-10 — 검증 4차 통과 뒤 구현, 이 문서를 구현에 맞췄다
- 근거: 사용자가 붙여 넣은 Lite 답(2026-12-09)과 「내 pc 시리얼 넘버 확인했나?」(2026-12-10) — proposal.md 「요청」. 위임 판단: 「읽기 전용은 자동, PC 를 바꾸는 일은 카드」(proposal 「확인할 것 · 위임 판단」)
- 스펙: `local-agents` ADDED 「내 PC 에서만 알 수 있는 일은 기본 에이전트가 그 사람의 PC 의 CLI 에 넘겨 답한다」
- 겹치는 change: `delete-intent-approve-once`(작업 트리 process-gpt-lite-delete-intent-approve-once, main 에 아직 없음) — 아래 결정 4 · record.md 「겹침」
- 결정 기록: 검증(08:37 · 08:44)의 「사람에게 물을 것」 둘에 사용자가 추천안을 골랐다 — 사용자가 고른 안(오케스트레이터 설명), 2026-12-10: (1) 회사 가드레일은 내 PC 에 쓰지 않고 카드와 CLI 의 「권한 확인」 설정만 쓴다(안 다 — 관리자 통제가 필요해지면 「내 PC 에서 하는 일」 항목을 따로), (2) 묻지 않는 읽기는 장치 정보와 사람이 말한 경로만, 비밀 파일은 읽지 않고 필요하면 멈추고 말하거나 카드로 묻는다, 비밀값은 서버 대화에 올리지 않는다(안 나). 그 밖은 위임 판단(proposal)
- PR: (초안 PR 을 열면 적는다) · 작업 보드: change my-pc-handoff

## Context — 원인

12-10 origin/main(aea5e41f)에서 확인했다. 운영 DB 는 보지 않았다(브리프 「하지 말 것」). 그래서 그 메시지가 어느 길로 「기본」에 닿았는지는 코드로 좁힌 데까지만 말한다.

1. **이 메시지는 「기본」(서버)으로 갔다.** 「내 PC」 에이전트로 보낸 메시지는 서버의 라우터 · 에이전트를 부르지 않는다(`server/index.js` postMessage 854–864 → `lib/localAgents/chat.js` send). 그런데 붙여 넣은 답은 Gmail · 드라이브 · 공유 폴더를 뒤진 서버 에이전트(deepagents)의 답이다. 그 답이 「이 방에서 「내 PC」 에이전트(Claude Code·Codex)를 쓰고 계시니」라고 말할 수 있었던 까닭은 이 방에 앞선 「내 PC」 실행의 흔적이 있었기 때문이다. 에이전트는 매 턴 「이 방의 최근 결과물」(`lib/roomOutputs.js` originOf 97 — `Claude Code · 내 PC`, `lib/agent.js` 2596 outputsNoteFor)과 방의 파일 후보(`lib/browserFiles.js` 27 — 「이 방에서 내 PC 의 CLI 에이전트(Claude Code · Codex)가 만든 파일」)를 받는다.
   - 화면이 「기본」으로 보내는 길은 코드에 셋 있다. (가) 에이전트 선택은 대화마다 따로다. 메인 채팅 전체 보기 · 맥락으로 나눈 대화 하나하나 · 프로젝트가 각각 따로 기억한다(`src/composerPlus.js` agentKeyOf, `src/stores/app.js` send — 보낸 화면의 열쇠로 고른 것이 없으면 'default'). (나) 실행 카드의 「기본으로 다시 보내기」(`src/components/LocalRunCard.vue` 177)는 같은 말을 「기본」으로 보낸다. (다) 켜진 PC 가 그 CLI 를 알리지 않으면 고른 CLI 대신 「기본」으로 간다(`src/chatAgent.js` agentFor).
   - 세 길 모두 사람이 그 화면에서 보고 있던 선택(「+」의 점과 이름)을 따른 것이다. 「방의 선택을 무시한」 결함은 찾지 못했다. 대화에서 「내 PC」를 골라 둔 메시지는 지금도 그 CLI 로 간다 — 시험 MPH-U-12 · MPH-I-02 가 지킨다.
2. **라우터에는 PC 로 가는 도구가 없다 — 이것이 고칠 원인이다.** 「기본」 턴의 앞단 라우터(`lib/agent.js` routeTurn, ROUTER_TOOLS)는 예약 · 브라우저 작업 · 알림 · 패널 · 프로세스 · 메일 · 프로젝트 · 가드레일 도구만 가진다. 「노트북 시리얼 넘버」는 어느 도구에도 맞지 않아 DELEGATE 로 서버 에이전트에게 갔다. 서버 에이전트는 Gmail · 드라이브 · 폴더 같은 서버 쪽 도구만 가진다. 그래서 「직접 읽어 올 수 없어요 + 사람이 하세요」로 끝났다. 서버에서 사람의 PC 로 일을 넘기는 길은 프로세스 단계(steps.js)와 사람이 고른 채팅 실행(chat.js)뿐이다. 서버가 스스로 넘기는 길은 없었다.
3. **PC 꺼짐은 원인이 아니다.** PC 가 꺼져 있어도 「내 PC」로 고른 메시지는 서버로 가지 않고 PC 를 기다린다(`chat.js` stateText 'queued'). 붙여 넣은 답에는 PC 상태가 없다 — 서버 에이전트는 PC 가 켜졌는지 모른다.

## Goals / Non-Goals

**Goals**
- 「기본」 턴에서 그 사람의 PC 에서만 얻을 수 있는 것이 필요하면, Lite 가 스스로 그 PC 의 CLI 에 넘기고 결과를 받아 답한다. 넘길지는 라우터 모델이 정한다.
- 읽기는 묻지 않는다. 바꾸기는 카드로 한 번 묻는다. 지우기는 delete-intent-approve-once 의 판단 차례(지금 main 에 있는 만큼)를 따른다.
- PC 가 꺼져 있으면 알리고, 켜지면 이어서 한다 — 지금의 대기(로컬 작업 큐)를 쓴다.
- 답에 어느 PC 에서 무엇으로 얻었는지 남긴다.

**Non-Goals**
- 다른 사람의 PC 로 넘기기(proposal 「범위 밖」).
- 데스크톱 앱이 없는 사람에게 설치를 권하는 흐름(지금 안내 그대로).
- 데스크톱 앱 바꾸기. 새 판을 내야 하는 일은 하지 않는다 — 서버와 웹만 바꾼다.
- 서버 에이전트(deepagents)에게 PC 도구 주기(공통 MCP · k8s 설정이 필요하다 — 아래 「고르지 않은 안」).
- 승인 기억(「다음부터 묻지 않기」) — delete-intent-approve-once 가 main 에 들어오면 함께 맞춘다(record.md 「겹침」).

## Decisions

### 1. 라우터 도구 「내 PC 에 맡기기」(`my_pc`) — 판단은 모델이

`lib/agent.js` ROUTER_TOOLS 에 도구 하나를 더한다. 인자는 넷이다.
- `goal`: CLI 에게 넘길 일. 앞말을 몰라도 알 수 있게 쓴다.
- `effect`: `read` · `change` · `delete` 중 하나. 읽기만, PC 를 바꿈(설치 · 설정 · 파일 쓰기 · 옮기기), 지움.
- `private_files`: 일에 비밀 파일(키 · 인증서 · 토큰 · `.env` · 비밀번호 저장소 · 브라우저 데이터 · 홈의 숨김 폴더)이 필요한지.
- `asked`: 지우기일 때만 쓴다. 사람이 이번 말로 바로 그 지우기를 시켰는지.
- `ack`: 다른 도구와 같은 짧은 응답. 쓰지 않는다 — 결정 5.

도구 설명이 고르는 기준을 말한다. 장치 정보 · 그 PC 의 파일 · 명령 결과 · 설치된 앱, 또는 그 PC 에서 할 일. 메일 · 캘린더 · 드라이브 · 공유 폴더 · 웹 · 문서는 서버의 일이라고 적는다. 사람의 말을 낱말 · 정규식으로 읽는 코드는 없다.

**언제 주나** (`routerToolOffered({ pc })`):
- 라우터의 시스템 글에 그 사람의 PC 한 줄이 있을 때만 준다. 한 줄은 `lib/localAgents/handoff.js` routerHint 가 만든다(PC 이름 · CLI · 켜짐 / 꺼짐).
- 그 한 줄은 다음 조건을 모두 채울 때만 만든다.
  - 연결을 해제하지 않은 기기가 있다.
  - 그 기기가 채팅 실행을 하는 CLI 를 알렸다(`chat.js` availability).
  - 메시지가 그 사람이 직접 친 말이다(handleTurn 의 typed · composed · habitId · auto · handback · again).
  - 「기본으로 다시 보내기」로 온 말이 아니다(`noPc`).
- 다른 힌트처럼 HINT_MS(1.5초) 안에 못 구하면 그 턴에는 빠진다.

라우터가 6초 안에 답하지 않으면 판정(toolWanted)을 한 번 더 한다. 그 판정의 「지금 도구가 할 일」 보기에 「내 PC 에서 하는 일(그 PC 의 장치 정보 · 파일 · 명령)」을 더한다.

### 2. 넘기기는 「내 PC」 채팅 실행의 길을 그대로 쓴다

`lib/localAgents/handoff.js` 를 새로 만든다. 다음은 `chat.js` 의 것을 그대로 쓴다.
- 로컬 작업 kind `'chat'`(`pro_local_jobs`)
- 그 사람의 데스크톱으로만 가는 큐(jobs.js route · freeLinks)
- 대화형 CLI 터미널(relay)
- 실행 카드(`cardOf` · LocalRunCard)
- 턴마다의 답(`reply` → `answer`)
- 꺼짐 대기 · 「기본으로 다시 보내기」

달라지는 것만 job 의 `chat` 에 둔다.
- `key`: `<대화 열쇠>#pc`. 같은 대화에서 넘긴 일은 넘기기용 세션 하나로 이어진다. 이 세션은 사람이 고른 「내 PC」 대화의 세션과 섞이지 않는다.
- 폴더: 늘 그 사람의 「내 PC 에이전트 작업」 폴더(`personalFolder`). 프로젝트 방에서도 그렇다 — 프로젝트 변형의 자리(seats.js)를 PC 로 가져가지 않는다. PC 일은 프로젝트 파일 일이 아니다.
- `handoff: { effect, goal, approved }`: 카드 · 답의 표시와 CLI 에게 줄 글에 쓴다.
- 방의 계획 · 규칙: 넘기지 않는다. `chat.js` 의 roomOf · withRoom · roomNow 를 넘긴 실행에서는 건너뛴다(스펙 「프로젝트 방의 계획과 규칙은 「내 PC」의 CLI에도 전달된다」는 사람이 고른 「내 PC」 대화의 것이다). PC 의 일이지 그 방의 일이 아니고, 규칙의 일(링크 → NotebookLM)로 바뀌지 않게 하려는 것이다.
- 프롬프트: 번들 스킬 프롬프트 `local-handoff`(`skills/process-discovery/prompts/local-handoff.md`, 회사가 고칠 수 있음).
  - local-chat 과 달리, 이 일이 그 PC 자체에 대한 일이라 작업 폴더 밖(시스템 정보 · 사람이 말한 경로)을 봐도 된다고 말한다.
  - 효과마다 규칙을 둔다. 읽기면 아무것도 바꾸지 않는다. 허락받은 바꾸기 · 지우기면 그 일만 한다.
  - 답 끝에는 「확인한 곳: <PC> · <명령>」 한 줄을 쓰게 한다.

같은 대화의 넘기기 세션이 아직 열려 있을 수 있다(턴 뒤 기다리는 중 · 실행 중). 그러면 send 처럼 그 세션에 이어 넣는다(steer). PC 를 기다리는 중이면 기다리는 일에 덧붙인다.

### 3. 어느 CLI · 어느 PC

`pcFor(user, threadId)`: `chat.js` availability 를 읽어 정한다.
1. 켜진 PC 가 실행할 수 있는 CLI 중에서 이 대화의 마지막 채팅 실행이 쓴 것을 고른다. 없으면 Claude Code, 그다음 Codex.
2. 켜진 PC 가 없으면 마지막으로 알린 CLI 와 그 PC 이름을 고른다(실행은 기다린다).
3. 켜진 PC 가 있어도 그 CLI 를 돌릴 수 없으면 넘기지 않는다. 실행 꺼짐 · 0.2.2 전 앱 · 그 CLI 없음이 그렇다. 이때는 도구를 주지 않는다 — 기다려도 그 PC 는 받지 못하기 때문이다.

### 4. 읽기 · 바꾸기 · 지우기 — 판단 차례

```mermaid
flowchart TD
  R[라우터 모델: my_pc] --> E{effect}
  E -->|read| GO{그 PC 의 「실행 전에 묻기」?}
  GO -->|아니오| RUN[바로 넘김]
  GO -->|예| CARD
  E -->|change · 모름| CARD[카드로 한 번 묻기]
  E -->|read · 비밀 파일 필요| CARD
  E -->|delete| A{"사람이 이번에 직접 친 말이<br/>바로 그 지우기를 시켰나? (asked)"}
  A -->|예| GO
  A -->|아니오| CARD
  CARD -->|「내 PC 에서 하기」| GO2[허락받은 일로 넘김]
  CARD -->|「그만두기」| DECL[하지 않았어요]
```

- **읽기**: 묻지 않는다(위임 판단). 단, 그 사람의 데스크톱이 「실행 전에 묻기」(`prefs.ask`)를 켜 두었으면 읽기도 카드로 한 번 묻는다(결정 4-1).
- **바꾸기**(설치 · 설정 · 파일 쓰기 · 옮기기, 효과를 모를 때 포함): 넘기기 전에 카드로 한 번 묻는다(위임 판단). 설치 · 설정은 새 프로그램과 권한을 PC 에 남긴다. 그 효과를 사람이 미리 다 보기 어려워서, 사람이 시킨 말이어도 한 번 묻는다.
- **읽기 · 비밀 파일**(`private_files`): 카드로 한 번 묻는다(사용자 선택 (2) — 결정 11).
- **지우기**: delete-intent-approve-once 의 차례(차단 → 의도 → 승인 기억 → 묻기) 가운데 이 기능에 맞는 것을 따른다.
  - 차단: 쓰지 않는다. 회사 가드레일은 브라우저 에이전트의 것이고, 내 PC 는 그 사람의 기기다(사용자 선택 (1)). `guardrails` 스펙과 설정 화면은 그대로다. 관리자 통제가 필요해지면 「내 PC 에서 하는 일」 항목을 따로 만든다(안 나 — 범위 밖).
  - ① 의도: 사람이 이번에 직접 친 말이 바로 그 지우기를 시켰으면(라우터 모델의 `asked`, 그리고 턴이 그 사람이 직접 친 말일 때) 묻지 않는다. 사용자 원칙(D-1210-01, 12-10 07:41)이다: 「작업 자체가 분명하게 사용자 의도가 삭제를 유도하고 있다면 그거는 가드레일이 무시돼야 돼」.
  - 승인 기억: main 에 없다. delete-intent-approve-once 가 들어오면 같은 기억을 쓰도록 맞춘다(record.md 「겹침」).
  - ② 그 밖: 카드로 한 번 묻는다. 「처음 하는 작업에서는 당연히 가드레일이 삭제에 대해서 멈추는 건 필요하지」.
- 카드에서 허락한 뒤 그 실행 안에서 Lite 는 다시 묻지 않는다. CLI 가 스스로 묻는 것은 그 사람의 「권한 확인」 설정(desktop 0.2.12 — auto · edits · ask)대로 실행 카드에서 묻는다. 지금 그대로다.

#### 4-1. 데스크톱의 「실행 전에 묻기」

데스크톱 러너는 kind `chat` 실행에는 「실행 전에 묻기」를 묻지 않는다(`desktop/src/runner/runner.js` 348 — `job.kind !== 'chat'`). 사람이 고른 「내 PC」 메시지는 「그 사람이 방금 자기 채팅에서 보낸 것」이기 때문이다(스펙 「채팅에서 고르는 에이전트」). 넘긴 일은 사람이 고른 실행이 아니다. 그래서 그 면제를 쓰지 않는다. 데스크톱을 바꾸지 않고(새 판 없이) 서버가 지킨다:
- 그 사람의 PC 설정을 읽는다. 켜진 PC 는 링크의 `prefs.ask`(hub.js), 꺼진 PC 는 기기 행이 마지막으로 알린 설정(`pro_local_devices`, devices.js prefsOf)이다.
- `ask` 이면 읽기도 「내 PC 에서 할까요?」 카드로 먼저 묻는다(판단 차례에서 「바로 넘김」을 「카드」로 바꾼다).
- 시스템 창 대신 채팅 카드로 묻는다. 휴대폰에서도 답할 수 있고, PC 가 꺼져 있어도 물을 수 있다.
- 카드에서 허락한 실행은 데스크톱이 다시 묻지 않는다(kind chat). 한 번만 묻는다.


### 5. 말하는 글은 서버가 쓴다

넘기기의 첫 말은 라우터 모델의 ack 를 쓰지 않는다. `handoff.js` 가 PC 상태에 맞춰 쓴다(한 · 영). change_guardrail 과 같은 까닭이다 — 모델은 PC 가 켜졌는지 모르고, 카드가 뜨는지도 모른다.
- 켜짐 · 넘김: 「내 PC(<PC>)의 <CLI>에게 알아봐 달라고 했어요 — 답이 오면 여기에 올려요」(바꾸기 · 지우기는 「맡겼어요」)
- 꺼짐 · 넘김: 「내 PC(<PC>)가 꺼져 있어요 — 켜지면 <CLI>에게 맡겨 이어서 답할게요」
- 카드: 카드 자체가 답이다(「내 PC 에서 할까요?」)

### 6. 카드 「내 PC 에서 할까요?」 — 메시지 kind `pc_handoff`

내용은 `{ state: 'pending' | 'starting' | 'started' | 'declined' | 'expired' | 'gone' | 'failed', effect, private, goal, said, agent, label, device, online, conv?, jobId? }` 이다.
- 답하는 주소: `POST /api/local-agents/handoffs/:msgId { choice: 'go' | 'no' }` (`server/routes/localAgents.js`).
- 카드를 받은 사람만 답한다. 그 방이 그 사람의 것이 아니거나 카드의 사람이 아니면 404 다.
- 한 번만 답한다. `update pro_messages … where content->>'state'='pending' returning` 으로 잡는다. 여러 서버 · 두 기기에서 동시에 눌러도 하나만 통과하고, 나머지는 409 다.
- 바뀐 카드는 `message` 사건으로 그 사람의 모든 화면에 간다.
- 「내 PC 에서 하기」를 누르면 그때의 PC 로 다시 정한다(pcFor) — 카드가 떴을 때와 PC 상태가 다를 수 있다. 꺼져 있으면 결정 7 처럼 기다린다.
- 기한: 24시간(위임 판단 — PC 제안 카드의 1시간은 서버에 올려 둔 파일 때문이고, 이 카드는 남는 것이 없어 하루를 준다). 지난 카드를 누르면 `expired` 로 닫고(「오래된 카드예요 — 다시 말해 주세요」) 실행은 만들지 않는다.
- 누른 때 맡길 PC 가 없으면(pcFor 가 null — 연결 해제 · CLI 없음) `gone` 으로 닫는다(「지금 맡길 PC 가 없어요」).
- 상한: 한 사람에게 `pending` 카드는 10장까지(PC 제안 카드의 PENDING_MAX 와 같은 수). 넘으면 카드를 만들지 않고 「답을 기다리는 내 PC 카드가 많아요 — 먼저 답해 주세요」라고 말한다. 기다리는 실행은 대화마다 넘기기 세션 하나로 이어지므로(결정 2) 따로 상한을 두지 않는다.
- 화면: 새 `src/components/PcHandoffCard.vue`. 휴대폰 390 · PC 1280 · 밤 테마 · 영어 모드(i18n 사전)를 본다.

### 7. PC 가 꺼져 있으면 — 지금의 대기

`pro_local_jobs` 는 `offline 'wait'`, 상태 `queued` 로 남는다(chat.js send 와 같다). PC 의 링크가 오면 jobs.js 가 그 사람의 큐를 보낸다(route · onLink). 실행 카드는 지금 문구 「PC 앱이 꺼져 있어요 — 켜지면 <CLI>에게 보내요 …」를 그대로 쓴다. 새 대기 방식은 만들지 않는다.

### 8. 답에 남기는 것

`chat.js` answer 가 넘긴 실행의 답에 `localAgent.device`(job.device_name)와 `localAgent.handoff: true` 를 더한다. 화면(Message.vue)은 넘긴 답에만 「Claude Code · 내 PC(<PC>) · Lite 가 넘김」을 보인다. 사람이 고른 「내 PC」 답의 표시(「Claude Code · 내 PC」)는 그대로다. CLI 의 답 끝 「확인한 곳: …」은 프롬프트로 시킨다 — 모델이 빠뜨릴 수 있다. 그래도 PC 이름은 표시에 남는다.

### 9. 「기본으로 다시 보내기」는 다시 넘기지 않는다

`LocalRunCard.vue` fallback → `app.send(…, { agent: 'default', noPc: true })` → 요청 본문 `noPc` → `runTurn({ noPc })` → handleTurn → routeTurn 에서 도구와 PC 한 줄을 빼고 묻는다. 사람이 PC 대신 서버를 고른 것이다. 넘기기 → 꺼짐 → 다시 보내기 → 다시 넘기기의 고리도 막는다.

### 10. 대화에서 고른 에이전트는 그대로

바꾸지 않는다. 「내 PC」로 고른 메시지는 지금처럼 `chat.js` send 로 가고, 라우터는 읽지 않는다. 시험으로 지킨다(MPH-U-12 · MPH-I-02).

### 11. 묻지 않는 읽기의 범위 · 비밀값 (사용자 선택 (2))

- **묻지 않는 읽기**: 장치 정보(시리얼 넘버 · 모델 · OS 버전 · 디스크 · 배터리 · 네트워크 · 설치된 앱)와 사람이 말한 경로(그 아래 포함)만. CLI 에게 넘기는 규칙(프롬프트 `local-handoff`)에 적는다: 홈의 숨김 폴더 · 키 · 인증서 · 토큰 · `.env` · 비밀번호 저장소 · 브라우저 데이터는 읽지 않는다. 일하다 필요해지면 읽지 않고 멈추고, 무엇이 왜 필요한지 말한다 — 사람이 다시 말하면 라우터가 `private_files` 로 카드를 띄운다.
- **넘기기 전에 아는 경우**: 라우터 모델이 `private_files` 로 고르면 읽기여도 카드로 한 번 묻는다. 카드는 비밀 파일을 읽는 일임을 밝힌다. 허락받은 실행의 규칙은 「허락받은 그 파일만 읽고, 값은 답에 쓰지 않는다」다.
- **비밀값은 대화에 올리지 않는다**: 모든 넘기기의 규칙에 「비밀값(키 · 토큰 · 비밀번호 · `.env` 의 값)은 답에 쓰지 않는다 — 있는지 · 어느 파일인지만」을 적는다. 서버는 넘긴 실행의 답을 대화에 올리기 전에 `lib/folders/secrets.js` 의 SHAPES(폴더 올리기가 쓰는 키 · 토큰의 형식 — PEM 개인 키 머리, 공급자 토큰의 앞머리와 길이) 전부(block · check)에 맞는 글을 「[가림: <모양 id>]」로 바꾼다. 형식만 보는 것이라 낱말 규칙 원칙에 걸리지 않는다(헌법 「구조로 알 수 있는 것은 규칙으로 봐도 된다」). 모양에 없는 비밀(평범한 비밀번호)은 CLI 의 규칙에 기댄다 — 「한계」.
- 가리는 곳(넘긴 실행만): 답 메시지(`chat.js` answer), 실행 카드 「대화」로 중계되는 항목(`relay.js` — 종류의 `open` 이 `{ mask: true }` 를 돌려주면 그 세션의 tx 항목 글을 가려서 받는다), 실행이 끝날 때 남기는 화면 · 대화(`chat.js` wireChat exit — screen · transcript). 함수는 하나다: `lib/folders/secrets.js` maskShapes.
- 가리지 않는 곳: 실시간 터미널 바이트(그 사람의 PC 화면을 그 사람에게만 그대로 보여 준다 — 조각마다 끊겨 와서 형식이 둘로 나뉠 수 있고, 남지 않는다), CLI 가 첫 메시지 전에 기다리는 화면을 판정 모델에 보내는 줄(`startWait.js` — CLI 가 아무것도 읽기 전이다).
- 사람이 고른 「내 PC」 대화의 답 · 대화는 바꾸지 않는다(그 사람이 고른 CLI 와의 대화다).
- 넘긴 실행의 카드 · 터미널 · 대화는 그 사람만 본다. 넘긴 실행은 늘 「내 PC 에이전트 작업」 폴더(mode personal)에서 돌아 `chat.canSee` 가 보낸 사람만 허락한다 — 프로젝트 방의 다른 사람에게도 보이지 않는다.

## 결과 (구현)

| 곳 | 바뀐 것 |
|---|---|
| `server/lib/localAgents/handoff.js` (새) | pcFor · routerHint · decide · handoverWords · handOff · confirm · 카드 상한(10) · 기한(24시간) |
| `server/lib/agent.js` | ROUTER_TOOLS `my_pc` · `routerToolOffered({ pc })` · `pcOffered` · routeTurn 의 PC 한 줄(`pc`) · TOOL_OPTIONS · handleTurn `noPc` · 처리기 `case 'my_pc'`(모델의 ack 대신 서버의 말) |
| `server/lib/localAgents/chat.js` | `send({ handoff })` → `sendRun`(받은 메시지 · 열쇠 `…#pc` · 내 폴더 · 방의 부분 없음), prepare · carryOver 의 넘기기 갈래, answer 의 가리기 · `localAgent.handoff/device`, cardOf `handoff`, 종류 `open` 의 `{ mask }` · 끝날 때 남기는 화면 가리기 |
| `server/lib/localAgents/relay.js` | 세션 `mask` — tx 항목의 글을 가려서 받음 |
| `server/lib/folders/secrets.js` | `maskShapes` — SHAPES 전부(block · check) + PEM 블록 통째로 |
| `server/routes/localAgents.js` · `server/index.js` | `POST /local-agents/handoffs/:msgId` · 요청 본문 `noPc` |
| `skills/process-discovery/prompts/local-handoff.md` (새) | 넘김 글(말 · 할 일 · 지킬 것 · 답의 「확인한 곳」) |
| `src/components/PcHandoffCard.vue` (새) · `Message.vue` · `LocalRunCard.vue` · `src/stores/app.js` · `src/i18n/ko-en.json` | 카드 · 넘긴 답의 표시 · 실행 카드 「Lite 가 넘긴 일」 · 「기본으로 다시 보내기」의 `noPc` · 영어 사전 |

설계와 달라진 것: 카드 상태에 `failed`(누른 뒤 넘기지 못함 — 까닭을 카드에)가 더해졌다. 그 밖은 결정 1~11 그대로다.

## 고르지 않은 안

- **서버 에이전트(deepagents)에게 PC 도구를 MCP 로 주기**: 공통 MCP 목록(process-gpt-k8s COMMON_MCP_SERVERS)을 바꾸는 운영 설정이 필요하다. 그 에이전트가 쓰다 만 턴이 PC 결과를 기다리는 동안 턴을 쥐고 있어야 한다. 라우터 한 곳이면 PC 가 꺼졌을 때도 지금의 대기로 이어진다.
- **새 job kind(한 번 묻고 끝나는 헤드리스 실행)**: 데스크톱 앱에 새 판이 필요하다. 대화형 터미널 · 실행 카드 · 권한 묻기 · 꺼짐 대기를 다시 만들어야 한다. 브리프는 「이미 있으면 다시 쓴다」고 했다.
- **사람이 고른 「내 PC」 대화의 세션에 넣기**: 프로젝트 방이면 그 세션은 프로젝트 변형에서 돌아 자리를 가져간다. 사람이 「기본」을 고른 대화에 그 사람이 고르지 않은 세션이 생긴다.
- **넘긴 결과를 서버 모델이 다시 써서 답하기**: 턴 하나를 더 써서 PC 의 결과를 고쳐 쓸 수 있다(지어낸 값 · 빠진 값). CLI 의 말을 그대로 올리고 PC 이름을 붙인다.
- **바꾸기도 「사람이 시켰으면 묻지 않기」**: 위임 판단은 바꾸기를 카드로 묻는다. 사람이 바꾸면 결정 4 의 바꾸기 줄만 고치면 된다.
- **낱말로 PC 일을 알아보기(「시리얼」 · 「내 PC」)**: 원칙 위반이다(no-regex). 라우터 모델이 정한다.

## 다시 쓰는 것

`chat.js`(availability · personalFolder · cardOf · reply/answer · fallback · note · 큐), `jobs.js`(route · steer · 꺼짐 대기), `relay.js`(터미널), `LocalRunCard.vue`(실행 카드), `lib/folders/secrets.js` SHAPES(키 · 토큰의 형식 — 폴더 올리기와 같은 목록, 답 가리기), `lib/agent.js` routeTurn · ROUTER_TOOLS · routerToolOffered · TOOL_OPTIONS, 번들 프롬프트(`skills/process-discovery/prompts/*` — `discovery.prompt`), i18n 사전(`src/i18n/ko-en.json`).

## 여러 사람 · 여러 대

- 넘긴 일은 그 사람의 job 행이다(`pro_local_jobs`, 회사 · 사람 열쇠). 그 사람의 데스크톱으로만 간다(jobs.js freeLinks). 다른 사람의 PC · 다른 회사로는 가지 않는다.
- 카드의 답은 DB 의 조건부 update 하나로 잡는다. 서버가 여러 대여도 한 번만 넘긴다.
- PC 의 켜짐은 그 서버가 가진 링크(hub.js)로 본다. 서버가 여러 대면, 넘기는 서버가 그 PC 의 링크를 갖지 않을 수 있다. 그때 job 은 queued 로 남고, 링크를 가진 서버의 sweep(`PRO_LOCAL_AGENT_TICK_MS`)이 보낸다. 지금 chat.js 와 같은 한계다. 문구는 「꺼져 있어요」로 나올 수 있다. 고치려면 링크의 켜짐을 공유 저장소(DB 의 기기 행 · 임대 시각)에 두어야 한다 — 이 change 의 범위가 아니고, 로컬 에이전트 전체의 일이다.
- 라우터 힌트는 턴마다 availability 를 읽는다(DB 한 번 + 메모리). HINT_MS 를 넘기면 그 턴에서 빠진다.

## 한계 · 위험

- 카드를 잡은 뒤(`starting`) 넘기기 전에 서버가 멈추면 카드가 `starting` 에 남는다. 다시 누를 수 없고, 같은 말을 다시 보내면 새 카드가 뜬다 — 드문 일이라 따로 되돌리지 않는다.
- 답을 기다리는 카드 수는 `pro_messages` 에서 `kind` · `content->>'user'` · 하루로 센다(카드를 띄울 때만). 색인이 없어 메시지가 아주 많은 설치에서는 느릴 수 있다 — 그때는 부분 색인(`kind='pc_handoff'`)을 둔다.
- 여럿이 쓰는 프로젝트 방에서 넘긴 일의 답(PC 정보)은 서버 에이전트의 답처럼 방의 사람들도 본다. 실행 카드 · 터미널 · 대화는 그 사람만 본다.
- 모양 목록에 없는 비밀값(평범한 비밀번호 · 사내 토큰)은 서버가 가리지 못한다. CLI 의 규칙(값을 쓰지 않음)에 기댄다.
- 효과(읽기 · 바꾸기)는 모델의 판단이다. 「읽기」로 넘긴 일이라도 CLI 가 무언가 바꾸려 할 수 있다. 그것은 두 가지가 막는다. 하나는 CLI 에게 준 규칙(아무것도 바꾸지 마세요)이다. 다른 하나는 그 사람의 「권한 확인」 설정(auto 면 CLI 의 분류기, ask 면 모든 동작)이다. Lite 는 PC 의 동작을 하나하나 보지 않는다.
- 라우터가 답하지 못하면(6초 · 다시 20초) 그 턴은 서버 에이전트에게 간다. 그러면 지금 같은 답이 나올 수 있다.
- CLI 의 답 끝 「확인한 곳」 한 줄은 모델이 빠뜨릴 수 있다. PC 이름은 표시에 늘 남는다.

## 구조

```mermaid
classDiagram
  class agent_js {
    ROUTER_TOOLS my_pc
    routerToolOffered(pc)
    routeTurn(pc hint)
    handleTurn(noPc) case my_pc
  }
  class handoff_js {
    pcFor(user, threadId)
    routerHint(user, threadId)
    decide(effect, private, asked, own, ask)
    handOff(user, thread, said, args)
    confirm(user, msgId, choice)
  }
  class chat_js {
    availability(user)
    send(handoff?)
    prepare(job)
    answer(job, text)
    cardOf(job)
    fallback(user, job)
  }
  class jobs_js {
    route(job)
    steer(job)
    onOnline(link)
  }
  class secrets_js {
    SHAPES 키 · 토큰 형식
  }
  class pro_local_jobs {
    kind chat
    chat.key …#pc
    chat.handoff effect goal approved
  }
  class pro_messages {
    kind pc_handoff
    content.state pending started declined expired gone
    content.localAgent.handoff
  }
  class PcHandoffCard_vue
  class LocalRunCard_vue {
    fallback noPc
  }
  agent_js --> handoff_js : my_pc
  handoff_js --> chat_js : send(handoff)
  handoff_js --> secrets_js : 답의 비밀값 가리기
  chat_js --> jobs_js : route · steer
  jobs_js --> pro_local_jobs
  handoff_js --> pro_messages : 카드
  PcHandoffCard_vue --> handoff_js : 카드 답 POST handoffs
  LocalRunCard_vue --> agent_js : 다시 보내기(noPc)
```

## 배포

배포 변화 없음. SQL · 환경 변수 · 데스크톱 새 판이 없다. 서버(`server/`)와 웹(`src/`)만 바뀌고, 데스크톱 앱 0.2.2 이상이면 그대로 받는다(kind chat).

## 흐름

```mermaid
sequenceDiagram
  participant P as 사람(웹 · 휴대폰)
  participant S as Lite 서버 (postMessage → runTurn)
  participant R as 라우터 모델 (routeTurn)
  participant H as handoff.js
  participant Q as 로컬 작업 큐 (chat.js · jobs.js)
  participant D as 그 사람의 데스크톱 앱 (CLI 터미널)
  P->>S: 「내 노트북 시리얼 넘버 알려 줘」(기본)
  S->>H: routerHint(그 사람) — PC 한 줄
  S->>R: 도구들 + my_pc + PC 한 줄
  R-->>S: my_pc {goal, effect: read}
  S->>H: handOff
  alt read · 시킨 지우기
    H->>Q: job kind chat (key …#pc, 내 PC 에이전트 작업 폴더, local-handoff 프롬프트)
    H-->>P: 「내 PC(…)의 Claude Code 에게 알아봐 달라고 했어요」 + 실행 카드
  else change · 그 밖의 지우기
    H-->>P: 카드 「내 PC 에서 할까요?」
    P->>H: POST /local-agents/handoffs/:id {go}
    H->>Q: job (approved)
  end
  alt PC 켜짐
    Q->>D: offer → run (대화형 CLI)
  else PC 꺼짐
    Q-->>P: 「꺼져 있어요 — 켜지면 이어서」 (queued)
    D->>Q: 링크 → route
    Q->>D: offer → run
  end
  D-->>Q: reply {text: 「… C02ZK0FAKE9X … 확인한 곳: …」}
  Q->>Q: 키 · 토큰 형식 가리기 (maskShapes)
  Q-->>P: 답 메시지 (Claude Code · 내 PC(…) · Lite 가 넘김)
  Note over H,P: 카드 길: 바꾸기 · 비밀 파일 · 「실행 전에 묻기」 · 시키지 않은 지우기.<br/>「그만두기」 → declined, 24시간 지남 → expired, 맡길 PC 없음 → gone
  Note over S,R: 라우터가 6초 · 다시 20초 안에 답하지 않으면 서버 에이전트로(지금 그대로)
```
