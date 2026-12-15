# ADR: 멈춘 브라우저 작업을 사람에게 넘기고 다시 받는다 — 로그인 화면은 구조로도 알고, 「이 PC에서 보기」 뒤에는 「계속하기」, 에이전트 실행의 멈추기는 몇 초 안에, 같은 할 일이 오래 가면 알린다

- 상태: 채택 · 2026-12-14 (구현 · 시험 끝, 검수 요청)
- 결정 기록: D 번호 없음 — 채팅(PO) 요청이라 proposal 승인 없이 곧바로 구현했다(갈래 A — 스펙 · 설계는 구현 뒤 역으로). 갈래 3 의 뜻(브라우저 카드가 아니라 에이전트 실행의 멈추기)과 갈래 5 는 오케스트레이터가 녹화를 다시 보고 바로잡아 더한 것이다. 나머지 결정은 구현자의 위임 판단이다.
- 스펙: `browser-handoff` 「막힌 화면은 모델이 알아보고 바로 사람에게 넘긴다」 · 「같은 화면에서 헛돌지 않는다」 · 「브라우저 작업은 내 PC 의 브라우저에서도 돈다」 · 「보관함의 로그인으로 로그인 벽을 넘는다」(변경) · 「내 PC 에이전트를 골라 둔 대화에서도 브라우저 작업에 주는 말은 그 작업으로 간다」(추가), `local-agents` 「내 PC 에서만 알 수 있는 일은 …」(변경), `turn-plan` 멈추기 · 오래 걸리는 할 일(변경 · 추가)
- 설계 노트: 이 문서(따로 둔 노트 없음)
- PR: (검수 요청 때 채움)
- 작업 보드: change `lite/browser-stuck-handoff`
- 바탕: origin/main 0998c38e

## Context

2026-12-14 PO 가 Lite 데스크톱 앱(내 PC 브라우저 · Electron)에서 「가나정밀에서 1.5L 12개 박스 바로 구매까지 진행할게요」를 시키고 녹화를 보냈다(proposal 「요청」). 앞단과 빠른 판정에 게이트웨이 모델을 사용했다.

코드와 녹화에서 확인한 것:

- **로그인 화면(갈래 1).** 브라우저 작업은 화면을 볼 때마다 「사람이 해야 하는 화면인가」를 판정 서버(임베딩) → 없거나 실패하면 빠른 모델(`judge.js viaLlm`)에 묻고, 답의 확신이 0.7(`WALL_BAR`) 이상일 때만 벽으로 본다. 그 판정은 주소마다 한 번만 하고 기억한다(`wallOn`). 빠른 모델이 답을 내기 전에 토큰 한도에 닿거나 응답이 늦어지면 로그인 화면을 놓칠 수 있었다. 판정 서버가 한 번 실패하면 60초 동안 모든 판정이 모델로 간다. 빈 답 · 자신 없는 답이면 벽이 아니고, 같은 주소는 다시 판정하지 않으니, 에이전트 모델은 로그인 폼 앞에서 「화면 내리기」를 거듭하다 다섯 번(`STUCK_TURNS`)째에 「같은 화면에서 멈춤」으로 끝난다. 보관함 카드는 벽 판정에서만 열린다.
- **「이 PC에서 보기」 뒤(갈래 2).** 멈춘 작업 카드의 단추는 「직접 확인 · 이 PC에서 보기 · 멈추기」뿐이고, 멈춤 문구는 서버 브라우저의 「직접 제어 → 제어 돌려주기」를 말했다 — PC 작업에는 그 단추가 없다. 데스크톱 앱은 창을 보이고 숨길 때 `shown` · `hidden` 을 보내지만(v0.2.8 부터) 서버가 읽지 않았다. 창을 숨기면 데스크톱이 페이지를 다시 읽어 `moved` 를 보내고, 서버의 `moved` 훅은 사람을 기다리는 중에도 「login.gana.example에서 이어서 하는 중」을 띄웠다 — 화면이 하는 말과 실제가 달랐다.
- **에이전트 실행의 멈추기(갈래 3).** 「멈추기」 → `stopTurns` 가 턴을 하나씩 차례로 멈추고, 각 턴은 deepagents 에 `/chat/stop` 을 묻고 답(최대 20초)을 기다린 뒤에도 8초를 더 준 다음에야 자기 흐름을 끊었다. 턴이 끝났다는 `turn.end` 는 프로젝트 폴더 일(pull · commit · land) 뒤에야 갔다. 에이전트가 브라우저 작업을 기다리는 도구(`browser_task_wait` — `follow`, 최대 240초)는 멈추기를 보지 않았고, 턴을 멈춰도 그 턴이 기다리던(앞 턴이 시작한) 브라우저 작업은 계속 돌았다. 화면은 1.5초 뒤 「멈추는 중」을 거두고 「멈추기」로 돌아갔다.
- **같은 할 일 47분(갈래 5).** `stall-card-after-10min` 의 10분 카드는 브라우저 작업 한 걸음(`browserSteps.js watchdog`)의 것이다. 에이전트 실행에는 없다. 「진행 상황」 패널의 「마지막 소식 N초 전」은 `turn.*` 소식이 올 때마다 0 으로 돌아간다 — 47분 동안 브라우저 소식이 몇 초마다 와서 멈춘 것으로 보이지 않았다. 할 일이 바뀌지 않는 것을 세는 곳이 없었다.
- **「다시해봐」(갈래 4).** 입력창에서 「Claude Code · 내 PC」를 골라 두면 `POST /api/threads/:id/messages` 가 브라우저 작업 판정 없이 바로 그 PC 의 CLI 로 보낸다(`chatToLocal`). CLI 에는 앱 브라우저 도구가 없어 「브라우저를 조작할 도구가 연결되어 있지 않아요」라고 답했다. 기본 에이전트 길(`runTurn`)에는 같은 방의 작업에 주는 말인지 읽는 판정(`browserQueue.js readWaiting · readActive · readResume`)이 이미 있다.

## Goals / Non-Goals

- 목표:
  - 로그인 폼은 판정 모델이 답하지 않거나 자신 없어도 보관함 카드로 간다. 판정이 틀리게 「진행 가능」이라 해도 로그인 폼에서 화면이 바뀌지 않으면 「같은 화면에서 멈춤」 전에 로그인 흐름으로 간다. 서버 브라우저와 내 PC 브라우저 모두.
  - 「이 PC에서 보기」로 사람이 PC 창에서 해 준 뒤 「계속하기」 한 번으로 그 화면에서 이어 간다. 사람을 기다리는 동안 「이어서 하는 중」을 띄우지 않는다.
  - 에이전트 실행의 「멈추기」는 몇 초 안에 멈추고, 「멈추는 중」은 실제로 끝날 때까지 보인다.
  - 같은 할 일이 10분 넘게 이어지면 사람에게 알리고 그 자리에 「멈추기」를 둔다.
  - 내 PC 에이전트를 골라 둔 방에서도 브라우저 작업에 주는 말은 그 작업으로 간다 — 뜻은 이미 있는 판정이 읽는다.
- 하지 않음:
  - 같은 할 일이 오래 가는 실행을 저절로 멈추기 — 새 정책 · 비용이라 PO 에게 묻는다(알리기만).
  - 내 PC CLI 가 앱 브라우저를 MCP 로 쓰게 하기 — 따로 change `lite/local-agent-browser-mcp`(데스크톱 새 판 필요).
  - 사람이 PC 창에서 한 일을 배워 다음에 스스로 하기 — 따로 change `lite/browser-learn-from-pc-view`(습관 기록 · 판정은 건드리지 않음).
  - 결제 승인 규칙 · 보관함 저장 방식.

## Decisions

### 1. 로그인 폼은 페이지 구조로도 안다 — 판정이 답하지 않거나 자신 없을 때만

`signInForm(snap)`: 스냅숏에 계정 칸과 비밀번호 칸이 함께 있고(이미 있던 `loginFields`), 페이지가 로그인 양식이라고 표시했거나(`fields.signIn`) 두 칸이 요소 셋 안에 붙어 있으면 로그인 폼이다. 비밀번호 칸만(PIN · 비밀번호 다시 확인), 계정 칸만(첫 단계 · 뉴스레터), 멀리 떨어진 검색 칸과 비밀번호 칸은 아니다.

`judgeWall` 은 판정을 먼저 묻는다. 확실한 답(0.7 이상)은 그대로 따른다 — 「진행 가능」이면 벽이 아니고, 「사람 확인」이면 그 벽이다. 답이 없거나 0.7 미만이고, 그 작업이 로그인 벽을 찾는 작업이며(`needs.login_needed`), 화면이 로그인 폼이면 `login_needed` 벽으로 본다(`via: 'structure'`, 판정 기록에 `structure: true`). 주소마다 기억하던 판정은 같은 주소라도 로그인 폼이 나타나거나 사라지면 다시 한다(로그인 단추를 눌러 같은 주소에서 폼이 열리는 사이트).

구조로 정한 벽은 한 작업에서 사이트마다 한 번만 사람에게 간다. 사람이 그 사이트의 보관함 카드를 닫았으면(`declined`) 다시 묻지 않는다 — 모델이 이어서 한다.

고르지 않은 안:
- 판정 모델을 바꾸거나 토큰 · 시간 한도를 늘린다 — 회사 게이트웨이 모델은 고객이 고른다. 어떤 모델이든 놓칠 수 있다.
- 비밀번호 칸만 보이면 로그인으로 본다 — PIN · 결제 비밀번호 · 비밀번호 바꾸기 화면에서 보관함 카드가 잘못 열린다(BSH-U-03).
- 구조를 판정보다 먼저 본다 — 판정이 확실히 「진행 가능」이라 한 화면(이미 로그인한 채 폼이 남은 화면)을 덮는다.

### 2. 로그인 폼에서 화면이 두 번 바뀌지 않으면 로그인 흐름 — 「같은 화면」보다 먼저

판정이 틀리게 확실한 「진행 가능」을 주는 경우가 남는다. 그래서 `drive()` 는 로그인 폼에서 동작 두 번(`SIGNIN_STALE = 2`)이 화면을 바꾸지 못했거나 같은 동작을 되풀이하면(`looped`), 「같은 화면에서 멈춤」(`STUCK_TURNS = 5`) 전에 `signInStuck` 으로 로그인 흐름(보관함 먼저 → 없으면 보관함 요청 카드)에 들어간다. 이것도 사이트마다 한 번, 닫은 사이트는 묻지 않는다. 보관함으로 들어가면 셈(`stale` · `looped`)을 처음부터 한다.

고르지 않은 안: 「같은 화면에서 멈춤」의 문구만 「로그인하세요」로 바꾼다 — 사람이 보관함에 넣을 길이 여전히 없다.

### 3. 「이 PC에서 보기」 뒤에는 「계속하기」 — 데스크톱이 이미 보내는 `shown` 을 쓴다

- 서버(`browserRemote.js`)는 데스크톱의 `shown` · `hidden` 을 받아 드라이버에 `shown` 을 둔다. 사람을 기다리는 작업(`waiting`)의 창이 PC 에 보이면 카드 내용에 `pcShown: true` 를 적는다. 기다림이 끝나면 지운다.
- 카드(`TaskCard.vue`)는 PC 작업 · `pcShown` 이면 「계속하기 · 이 PC에서 보기 · 멈추기」를 보인다(「계속하기」가 첫 단추, 강조). 누르면 그 작업에 `POST /api/browser/resume {taskId, text}` — 「사람이 PC 창에서 이 부분을 손으로 하고 계속하기를 눌렀다」.
- 이어 갈 때 모델은 「페이지는 사람이 둔 그대로다 — 지금 화면을 보고 목표로 이어 가고, 이미 된 것은 다시 하지 않는다」(`HANDED_BACK`)를 듣는다. 다음 화면은 PC 창의 지금 페이지다.
- PC 작업의 「같은 화면에서 멈춤」 문구는 「카드의 「이 PC에서 보기」로 그 PC 창에서 다음 화면까지 넘긴 뒤 「계속하기」를 누르면 그 화면에서 이어서 해요」로 바꿨다(서버 작업은 「직접 제어」 그대로).
- 로그인 화면에서 저장된 로그인이 없으면 PC 작업 카드는 「직접 로그인 · 로그인 정보 저장 · 이 PC에서 보기 · 멈추기」 — 휴대폰에서도 넘치지 않게 줄바꿈.
- 서버의 `moved` 훅은 작업이 사람을 기다리거나 끝났거나 취소됐으면 「…에서 이어서 하는 중」을 말하지 않는다.

데스크톱 앱은 바꾸지 않았다 — v0.2.8 이 이미 `shown` · `hidden` 을 보낸다. **새 데스크톱 판은 필요 없다.**

고르지 않은 안:
- 데스크톱에 「계속하기」 단추를 넣는다 — 새 판 배포가 필요하고, 휴대폰으로 시킨 사람은 PC 앞에 없을 수 있다.
- 창을 숨기면 저절로 이어 간다 — 사람이 아직 하는 중인지, 그만둔 것인지 알 수 없다.

### 4. 에이전트 실행의 멈추기는 몇 초 안에 — 표시는 바로, deepagents 에 묻는 것은 뒤에서

- `stopTurns` 는 그 방의 턴들에 바로 「멈추는 중」(stage `stopping`)을 적고, deepagents 에 묻는 것(`askStop`)은 모두 한꺼번에 뒤에서 한다. 응답은 기다리지 않고 멈춘 턴의 id 들(`turnIds`)을 바로 돌려준다.
- 각 턴은 deepagents 가 답하든 말든 `STOP_GRACE_MS`(1.5초) 뒤 자기 흐름을 끊는다. deepagents 가 모르는 턴이면 바로 끊는다.
- 턴이 시작한 브라우저 작업과 **그 턴이 기다리던 작업**(앞 턴이 시작한 것 — `follow` 의 `followers`)도 멈추고, 열린 기다림(`browser_task_wait`)은 모두 그 자리에서 깬다. 기다림은 「사람이 답을 멈췄다 — 이 작업을 다시 기다리지 말고 새로 시작하지 말고 끝내라」를 받는다. 사람이 시작한 카드의 작업은 멈추지 않는다(그 카드에 자기 멈추기가 있다) — 에이전트의 기다림만 끝난다.
- 턴이 멈추면 `turn.end` 를 프로젝트 폴더 일 **전에** 보낸다. 줄의 자리는 그 일이 끝날 때까지 쥔다.
- 화면(`ChatColumn.vue`)은 「멈추는 중」을 그 턴들의 `turn.end` 가 올 때까지 둔다(최대 15초). 멈춘 턴이 없으면 잠깐 뒤 돌아간다. 진행 단계(stage)는 멈추는 동안 다른 단계로 덮이지 않는다.

측정:

| 경우 | 고치기 전(origin/main) | 고친 뒤 |
|---|---|---|
| 서버 통합 TS-I-01 — deepagents `/chat/stop` 이 15초, 스트림은 계속, 브라우저 기다림 셋이 열림 | 멈추기 응답 15010ms · `turn.end` 15121ms · 기다림 19600ms(20초 한도) · 「멈추는 중」 단계 없음 · 앞 턴의 작업 계속 | 응답 4ms · 「멈추는 중」 3ms · `turn.end` 1542ms · 기다림 4ms · 이 턴과 앞 턴의 작업 멈춤, 사람의 카드는 그대로 |
| 서버 통합 TS-I-02 — deepagents 는 곧바로 「멈췄다」, 스트림은 계속 | `turn.end` 8023ms | 1534ms |
| 서버 통합 TS-I-03 — 프로젝트 방 | `turn.end` 258ms(폴더 일 뒤) | 25ms(폴더 일 전) |
| 화면 F-BSH-04 — `/chat/stop` 이 20초, 소식은 0.4초마다 | 요청 응답 20104ms · ■ 가 21650ms 에 「답 멈추기」로 돌아감(실행은 계속) · 알약은 끝까지 「다음 단계를 쓰는 중」 · 「멈췄어요」 28576ms | 요청 응답 78ms · 알약 「멈추는 중」 97ms · 흐름 끊김 1573ms · 「멈췄어요」 2011ms |

시험에서 고친 것: 첫 판은 턴이 끝난(`turn.end`) 순간 「멈추는 중」을 거둬, 「멈췄어요」 메시지가 닿기까지 수십 ms 동안 ■ 가 「답 멈추기」로 돌아갔다(F-BSH-04 가 찾음). 이제 멈춘 턴이 끝났어도 그 답의 마지막 조각(쓰던 글 · 방의 「일하는 중」)이 남아 있으면 그것이 사라질 때까지(최대 1초) 「멈추는 중」을 둔다. 그 사이 다른 턴이 돌면 곧바로 그 턴의 ■ 로 돌아간다.

고르지 않은 안:
- deepagents 의 `/chat/stop` 을 빠르게 고친다 — 다른 저장소이고, 모델 호출 · 도구 호출 한가운데서는 그쪽도 바로 못 멈춘다. Lite 가 자기 흐름을 끊으면 사람에게는 멈춘 것이다.
- 기다림만 짧게(240초 → 수십 초) — 멈추기와 상관없이 긴 브라우저 작업을 기다리는 에이전트가 헛돈다.

### 5. 같은 할 일이 10분 넘게 이어지면 알린다 — 할 일이 진행 중이 된 때부터 센다

- `turnPlan.js` 는 할 일마다 진행 중이 된 때(`since`)를 둔다. deepagents 가 할 일 목록을 통째로 다시 보내도 같은 글의 진행 중 할 일은 그때를 이어 간다. 할 일이 없으면(에이전트가 쓰지 않음) 계획의 첫 단계를 넘겨진 때부터 센다.
- 그 할 일이 `PRO_TURN_STEP_NOTICE_MS`(기본 600000 = 10분 — 브라우저 작업의 멈춤 카드와 같은 기준) 동안 바뀌지 않으면 `turn.notice {longStep: {todo, id, since, after}}` 를 한 번 보낸다. 다른 할 일이 진행 중이 되면 `{longStep: null}` 로 거둔다. 턴이 끝나거나 멈추는 중이면 없다. 소식(`turn.*`)이 와도 셈은 이어 간다.
- 화면: 「진행 상황」 패널(`TurnProgress.vue`)에 「「링크 내용 확인」 단계가 10분 넘게 이어지고 있어요 · 경과」, 「에이전트는 계속 일하고 있어요. 그만하려면 멈춰 주세요.」, 바로 그 자리 「멈추기」. 입력창 위 알약은 호박색 테두리와 점(글은 그대로).
- 알리기만 한다. 실행은 계속된다.
- 기준 변수는 브라우저 작업의 `PRO_BROWSER_STALL_MS` 와 따로 둔다 — 세는 대상이 다르다(그것은 한 걸음이 움직이지 않는 시간, 이것은 할 일 하나가 바뀌지 않는 시간 — 그동안 걸음은 계속 움직인다). 기본값만 같게 맞췄다.
- 화면은 새 사건 `turn.notice` 를 구독해야 받는다(`src/api.js` 의 사건 목록). 첫 판은 서버가 알림을 보냈지만 화면이 구독하지 않아 아무것도 보이지 않았다 — 단위 시험(화면 상태 함수)은 통과했고 Playwright F-BSH-03 이 찾았다.
- 에이전트가 할 일을 하나도 쓰지 않으면 패널은 실행 내내 계획의 첫 단계를 진행 중으로 보인다(`turnView.js stepsOf`). 47분 녹화가 이 경우였을 수 있어, 그 단계도 넘겨진 때부터 센다 — 사실상 「이 실행이 10분째」다.

고르지 않은 안:
- 「마지막 소식」이 오래되면 알린다(브라우저 카드처럼) — 47분 동안 소식은 계속 왔다.
- 10분이 지나면 저절로 멈춘다 — 새 정책 · 비용(오래 걸리는 정당한 일)이 걸려 PO 에게 묻는다.

### 6. 내 PC 에이전트를 골라 둔 방의 말도 브라우저 작업의 판정을 거친다 — 그 방에 작업이 있을 때만

`POST /api/threads/:id/messages` 에서 고른 에이전트가 내 PC 의 CLI 이고 파일이 없으면, `taskWordsOf` 가 먼저 본다:
- 그 방에 그 사람의 브라우저 작업(진행 중 · 기다리는 중 · 일을 하다 멈춘 것 · 방금 끝난 것)이 없으면 판정 없이 `null` — 지금처럼 CLI 로.
- 있으면 기본 에이전트 길과 같은 판정(`readWaiting` · `readActive` · `readResume`)을 한 번 한다. 그 작업에 주는 말(답 · 승인 · 거절 · 지시)이거나 멈춘 작업을 다시 · 이어 하라는 말(`only` · `more`)이면 그 판정을 들고 기본 길(`runTurn({taskRead})`)로 — 같은 판정을 다시 하지 않는다. 「그 작업을 마치고 → 다음 일」(`then`)과 그 밖의 말은 CLI 로(사람이 고른 것).

뜻은 판정 모델이 읽는다 — 「다시해봐」 같은 낱말 규칙은 없다.

고르지 않은 안:
- CLI 에 앱 브라우저 도구(MCP)를 준다 — 데스크톱 새 판이 필요하고 따로 change 가 맡았다.
- 방에 작업이 있으면 무조건 기본 길로 — 사람이 CLI 에 시키는 다른 일까지 빼앗는다.
- 화면이 고른 에이전트를 「기본」으로 바꾼다 — 다른 기기 · 다른 탭에서 보낸 말은 못 본다.

## 그림

### 구성

```mermaid
classDiagram
  direction LR
  class browser_js {
    <<module>>
    drive()
    judgeWall(snap, task, needs)
    wallOn(snap, task)
    signInForm(snap)
    signInStuck(s, task, snap)
    atWall(s, task, wall, snap)
    whenStuck(s, task)
    waitForUser(task)
    hooksFor() moved shown
  }
  class judge_js {
    <<module>>
    viaServer()
    viaLlm() fast model
  }
  class browserRemote_js {
    <<module>>
    RemoteDriver.onEvent() shown hidden moved
  }
  class desktop_host_js {
    <<service>>
    show() shown hidden
  }
  class TaskCard_vue {
    <<module>>
    acts 계속하기
    continueOnPc()
  }
  class index_js {
    <<module>>
    POST threads messages
    POST browser resume
    POST threads stop
  }
  class agent_js {
    <<module>>
    taskWordsOf()
    readTaskWords()
    handleTurn(taskRead)
    stopTurns() stopTurn()
  }
  class browserQueue_js {
    <<module>>
    readWaiting() readActive() readResume()
    recentEnded()
  }
  class localAgents_chat {
    <<module>>
    chatToLocal()
  }
  class agentBrowser_js {
    <<module>>
    follow(rec, waiter)
    waiterOf(rec)
    stopTasksOf(turn)
  }
  class turnPlan_js {
    <<module>>
    stage(stopping)
    setTodos() since
    watchStep() turn.notice
    end()
  }
  class deepagents {
    <<service>>
    chat stream
    chat stop
  }
  class ChatColumn_vue {
    <<module>>
    stop() 멈추는 중 until turn.end
    pill long
  }
  class TurnProgress_vue {
    <<module>>
    long step line 멈추기
  }
  class pro_messages {
    <<table>>
    task content pcShown need reason
  }
  browser_js --> judge_js : 판정
  browser_js --> browserRemote_js : PC 브라우저
  desktop_host_js --> browserRemote_js : shown hidden moved
  browser_js --> pro_messages : 카드 pcShown
  TaskCard_vue --> index_js : resume 계속하기
  index_js --> agent_js : taskWordsOf runTurn stopTurns
  index_js --> localAgents_chat : 작업에 주는 말이 아니면
  agent_js --> browserQueue_js : 판정
  agent_js --> agentBrowser_js : stopTasksOf
  agent_js --> deepagents : askStop 뒤에서
  agent_js --> turnPlan_js : stopping end
  agentBrowser_js --> browser_js : cancel
  turnPlan_js --> ChatColumn_vue : turn.end turn.notice
  turnPlan_js --> TurnProgress_vue : turn.notice
```

### 로그인 폼 → 보관함 (갈래 1)

```mermaid
sequenceDiagram
  participant D as drive()
  participant W as judgeWall
  participant J as 판정(서버 · 빠른 모델)
  participant A as atWall · 보관함
  participant P as 사람(카드)
  D->>W: 화면(스냅숏)
  W->>J: 사람이 해야 하는 화면인가
  alt 확실한 답(0.7 이상)
    J-->>W: login · captcha · ok
    W-->>D: 그 답대로
  else 답 없음 · 자신 없음 · 시간 넘김
    J-->>W: 빈 답 · 0.55
    opt 로그인 폼(계정 + 비밀번호 칸)
      W-->>D: login 벽 via structure
    end
  end
  D->>A: login 벽
  alt 보관함에 그 사이트 로그인이 있음
    A-->>D: 키 하나씩 입력해 로그인
  else 없음
    A->>P: 보관함 요청 카드 · 직접 로그인
  end
  opt 확실한 ok 인데 로그인 폼에서 두 번 화면이 그대로
    D->>A: signInStuck(같은 화면 다섯 번 전에) · 사이트마다 한 번
  end
```

### 「이 PC에서 보기」 → 「계속하기」 (갈래 2)

```mermaid
sequenceDiagram
  participant P as 사람(휴대폰 카드)
  participant S as Lite 서버
  participant H as 데스크톱 앱(PC 창)
  S->>P: 같은 화면에서 멈춤 · 이 PC에서 보기 → 계속하기 안내
  P->>S: POST browser show
  S->>H: 창 보이기
  H-->>S: shown
  S->>P: 카드 pcShown → 계속하기 · 이 PC에서 보기 · 멈추기
  Note over H: 사람이 PC 창에서 로그인 · 장바구니까지
  H-->>S: hidden · moved(다시 읽기)
  Note over S: 기다리는 중이라 이어서 하는 중을 말하지 않음
  P->>S: POST browser resume 계속하기
  S->>S: 기다림 끝 · pcShown 지움 · HANDED_BACK 을 모델에
  S->>H: 지금 페이지 읽기 → 이어서
```

### 에이전트 실행의 멈추기 (갈래 3)

```mermaid
sequenceDiagram
  participant P as 사람(진행 상황 패널)
  participant I as POST threads stop
  participant T as stopTurns · stopTurn
  participant B as agentBrowser follow · 작업
  participant DA as deepagents
  P->>I: 멈추기
  I->>T: 그 방의 턴들
  T->>T: stage stopping(멈추는 중) 바로
  T-->>I: stopped turnIds
  I-->>P: 바로 응답
  par 뒤에서
    T->>B: stopTasksOf · 기다림 깨우기
    B-->>DA: 도구 결과 멈췄으니 끝내라
    T->>DA: chat stop(모두 한꺼번에)
  and 1.5초 뒤
    T->>T: 자기 흐름 끊기
  end
  T->>P: turn.end stopped(폴더 일 전에)
  P->>P: 멈추는 중 → 사라짐(최대 15초)
```

### 같은 할 일이 오래 갈 때 (갈래 5)

```mermaid
sequenceDiagram
  participant DA as deepagents
  participant TP as turnPlan
  participant P as 화면(패널 · 알약)
  DA->>TP: write_todos 링크 내용 확인 active
  TP->>TP: since = 지금, 시계 10분
  loop 소식(브라우저 · 도구)
    DA->>TP: turn 소식 · 같은 할 일 목록 다시
    TP->>TP: 같은 글의 진행 중 할 일 → since 그대로
  end
  TP->>P: turn.notice longStep
  P->>P: 단계가 10분 넘게 · 멈추기 · 호박색 알약
  alt 다른 할 일이 진행 중
    DA->>TP: write_todos 다음 할 일 active
    TP->>P: turn.notice longStep null
  else 사람이 멈추기
    P->>TP: stopping → 알림 거둠
  end
```

### 「다시해봐」 — 내 PC 에이전트를 골라 둔 방 (갈래 4)

```mermaid
sequenceDiagram
  participant P as 사람
  participant I as POST threads messages
  participant A as taskWordsOf
  participant Q as browserQueue 판정
  participant R as runTurn(기본 길)
  participant C as chatToLocal(Claude Code · 내 PC)
  P->>I: 다시해봐(agent claude-code)
  I->>A: 이 방에 그 사람의 브라우저 작업?
  alt 작업 없음
    A-->>I: null(판정 없음)
    I->>C: 지금처럼
  else 있음
    A->>Q: readWaiting · readActive · readResume
    alt 그 작업에 주는 말 · 다시 · 이어 하기
      A-->>I: 판정
      I->>R: runTurn taskRead(판정 다시 하지 않음)
      R->>R: 멈춘 작업을 같은 카드로 이어 감
    else 그 밖 · 마치고 다음 일(then)
      A-->>I: null
      I->>C: 고른 CLI 로
    end
  end
```

배포 변화 없음 — 일하는 곳(Lite 서버 · 데스크톱 앱 · deepagents)과 상태를 두는 곳(카드 내용 · 메모리의 턴)은 그대로다. 새 환경 변수 `PRO_TURN_STEP_NOTICE_MS` 하나(비우면 10분 — `server/.env.example`, 설치 `install/README.md` 표 · `install/docker-compose.yml` 의 `TURN_STEP_NOTICE_MS`)뿐이라 배포 그림은 없다.

## 여러 사용자 · 여러 대일 때

- 구조로 정한 벽 · `signInStuck` 의 「사이트마다 한 번」과 `declined` 는 작업 하나의 메모리 상태다. 브라우저 작업은 한 서버가 임대해 돌리므로(browser-lease) 서버가 바뀌면 처음부터 — 한 번 더 물을 수 있을 뿐 잘못 하지 않는다.
- `pcShown` 은 카드 내용(DB)에 적어 어느 서버 · 어느 기기의 화면에서나 같다. `shown` 사건은 그 PC 가 붙은 서버(데스크톱 연결)로만 온다 — 그 PC 의 작업을 쥔 서버다.
- 멈추기 · 오래 걸림 알림은 턴이 도는 서버의 메모리(턴 · 할 일 목록)에서 한다. 턴은 그 서버의 것이라 다른 서버가 볼 일이 없다. 멈추기 요청이 다른 서버로 가면 지금처럼 그 서버는 멈출 턴이 없다(바뀌지 않음).
- `taskWordsOf` 는 그 사람 · 그 방의 작업만 본다(남의 방 · 남의 작업은 읽지 않는다). 진행 중 · 기다리는 작업은 이 서버의 메모리(`activeAllIn`)에서 보므로, 다른 서버가 쥔 작업에 주는 말은 지금처럼 CLI 로 간다 — 기본 길의 판정과 같은 한계다. 멈췄거나 방금 끝난 작업(「다시해봐」)은 DB(`recentEnded`)라 어느 서버에서나 같다.

## Risks / Trade-offs

- 구조 신호가 로그인 폼이 아닌 화면을 로그인으로 볼 수 있다(계정 칸과 비밀번호 칸이 붙은 회원가입 폼) → 판정이 확실히 「진행 가능」이면 따르고, 사이트마다 한 번이며, 닫으면 다시 묻지 않는다. 보관함 카드는 값을 묻기만 하고 아무것도 보내지 않는다.
- 판정이 확실히 틀린 「진행 가능」을 주면 로그인 흐름은 두 걸음 늦다(`SIGNIN_STALE`) — 그래도 「같은 화면에서 멈춤」(다섯 걸음) 전이다.
- 「계속하기」를 사람이 PC 창에서 아무것도 하지 않고 누르면 같은 화면에서 이어 가 다시 막힐 수 있다 → 그때는 「같은 화면에서 멈춤」이 다시 묻는다(사람을 기다린 걸음은 세지 않음).
- 멈추기 뒤 1.5초에 흐름을 끊으면 deepagents 가 그 사이 쓴 마지막 글 · 파일은 이 턴에 실리지 않을 수 있다 → 빨리 멈춘 경우(「turn cancelled」가 먼저 옴)는 지금처럼 모은다. 사람이 멈춘 답이라 받아들인다.
- 같은 할 일 알림은 정당하게 오래 걸리는 일(긴 생성 · 큰 파일)에도 뜬다 → 알리기만 하고, 기준은 환경 변수로 바꾼다.
- `taskWordsOf` 는 그런 방에서 CLI 로 가는 말마다 판정 한 번(짧은 대기)을 더한다 → 작업이 없는 방에서는 하지 않는다.

## 결과

- 로그인 폼: 판정 모델이 답하지 않거나(빈 답 · 생각만 · 시간 넘김) 자신 없어도 보관함 카드로 간다(BSH-U-01 · 02, 진짜 데스크톱 브라우저 BSH-I-01 — 카드까지 모델 호출 없음). 확실한 「진행 가능」인데 화면이 그대로면 두 걸음 뒤 보관함으로 로그인(BSH-I-02, 「같은 화면에서 멈춤」 없음).
- 「이 PC에서 보기」 뒤 「계속하기」로 이어 끝냄, 그동안 「이어서 하는 중」 없음(BSH-I-01 · 03, F-BSH-01 · 02).
- 멈추기: 화면에서 28.6초 → 2.0초, 요청 응답 20.1초 → 78ms(F-BSH-04), 서버 `turn.end` 15.1초 → 1.5초(TS-I-01).
- 같은 할 일 알림: 기준 4초로 줄인 시험에서 4.8초에 알림, 다음 할 일에 거둠(F-BSH-03).
- 「다시해봐」: 고른 CLI 가 아니라 멈춘 작업이 이어 감, 작업이 없는 방은 판정도 없음(BQ-R-17i).
- 시험 수 · 회귀 · 영상은 record.md.
