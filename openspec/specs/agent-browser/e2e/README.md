# 시험과 증거

## 단위 (브라우저와 모델 없이 실행하며, 데이터베이스가 있으면 해당 부분도 시험한다)

```bash
cd server && node --test --test-concurrency=1 test/agentBrowser.test.js test/agentTools.test.js
```

| 스펙 시나리오 | 시험 |
|---|---|
| 사람의 메시지에 답하는 턴 · 사람이 없는 실행 | 「사람이 있는 턴: …」 · 「사람이 있으면 그 사람의 작업으로(own · 사람 말 · 계획), 없으면 읽기만 …」 |
| 다른 사람의 대화 | 「대화 → 방: … 다른 사람의 대화는 거절 …」 · 「사람이 있으면 … 다른 사람의 대화는 시작조차 하지 않는다」 |
| 4분이 넘는 작업 · 브라우저가 사람에게 묻는다 | 「기다림: 끝나면 결과 …, 새 질문이면 바로 waiting_for_person, 아니면 시간이 되면 지금 모양」 |
| 파일만 보낸 메시지에 답하는 작업과 사람이 없는 실행은 저장된 로그인을 쓰지 않는다 | 「사람이 있는 턴: …」 · 「사람이 있으면 …」(글 없는 메시지 · `PRO_BROWSER_TOOL_LOGINS`) |
| 사람이 말하지 않은 지우기 · 자기 작업 공간에서 만들기 | 「바깥에 영향을 주는 동작: …」 · 「판정이 읽는 것: 동작 · 사이트 · 페이지 · 사람의 말뿐 …」 |
| 오래 걸리는 작업 도중에 멈추기 | 「멈추기: 그 턴에서 에이전트가 시작한 작업도 멈추고 …」 |
| 에이전트가 말을 전한다 | 「말 전하기: 이 대화에서 에이전트가 시작한 작업에만 …」 |
| (내부망 · 시작 주소 · 동시 작업 수) | 「에이전트가 시작한 작업은 … PC 의 내부망을 열지 않는다」 · 「시작 주소: …」 · 「동시에 진행되는 에이전트의 작업은 …」 |
| 다른 사람의 작업 | 「작업 찾기: 이 사람의 것만 … 카드에서 다시 만든 기록은 사람의 것으로 돌지 않는다」 |
| 에이전트가 먼저 답을 끝낸 경우 · 사람이 그사이에 다른 말을 한 경우 | 「이어 하기: 메시지에는 작업 id 와 상태만(사이트의 글 없음) …」 |
| (도구 설명에 이 서버의 브라우저 스킬을 데이터로 제공한다) | 「도구 설명: …」 · 「시작 주소: …」 |
| 사람이 말한 사이트 밖은 사람이 연다 | 「사람이 말한 사이트 밖으로: …」(카드에 주소 전체 표시 · 쿼리는 앞부분만 표시) · 「사람의 말이 가리키는 사이트: …」 |
| (기본 도구 목록에 포함하고 허브에는 한 번만 묶는다) | `agentTools.test.js` 「내장 브라우저(pgpt-browser): …」 · 「이름은 한 목록 …」 · 「shape: …」 |

2026-11-29(보안 검토 반영): agentBrowser 14개 · agentTools 18개가 통과했다. 2026-11-29(재검토 반영 — 웹 주소로만 이동 · 작업할 수 있는 곳 · 판정을 기억하는 범위 · 멈춘 턴): agentBrowser 18개가 통과했다. 2026-11-29(3차 검토 반영 — 정확한 사이트 · 사이트 밖은 사람이 연다 · 남은 폴더): agentBrowser 21개가 통과했다. 2026-11-29(4차 검토 반영): agentBrowser 21개가 통과했다. `browserDriver.test.js`의 「요소 이름 · 비밀 칸 · 자리」는 링크가 가리키는 주소(`to`)도 확인한다.

## 통합 (실제 DB · 실제 로그인 토큰 · 실제 HTTP MCP · 실제 Chromium, 가짜 모델 · 가짜 deepagents 스트림)

```bash
cd server && node --test --test-concurrency=1 test/agentBrowser.integration.test.js
```

| 시험 | 본 것 |
|---|---|
| AB-I-01 | 사람의 턴 도중에 `browser_task` 호출(토큰 + `X-Conversation-Id`) → 해당 방에 카드가 나타나고 목표에 「읽기만」이 붙지 않는다. 계획 카드에는 「에이전트 · 브라우저」가 표시된다. 결과에는 요약 · 주소 · 페이지 글 · 받은 파일(채팅의 파일 카드와 같은 파일)이 포함된다. 작업이 끝난 뒤에도 방은 「일하는 중」이며, 답은 카드 뒤에 온다 |
| AB-I-02 | 다른 사람의 대화 id → 호출을 거절하고 어느 방에도 카드를 표시하지 않는다. 다른 사람의 작업 id로 기다리거나 말을 전하는 호출도 거절한다 |
| AB-I-03 | 턴이 끝난 뒤 같은 대화에서 호출하면 읽기만 한다(목표 끝에 「읽기만」 표시). 「생성」을 누르려 하면 누르지 않고 메모에 「읽기만 함」을 남긴다. 로그인 칸에 저장된 로그인을 입력하지 않고 메모에 「저장된 로그인을 쓰지 않음」을 남긴다 |
| AB-I-04 | `PRO_BROWSER_TOOL_MS=1500`에서 `running` + `task_id`를 반환한다. `browser_task_say`를 호출하면 카드에 `steered.by = agent`가 기록된다. 턴이 먼저 끝나면 같은 대화에서 한 번 이어서 진행한다. 메시지에는 작업 id와 상태만 있고 사이트의 글은 없으며, 결과(요약 · 받은 파일)는 `browser_task_wait`로 읽는다. 사람 메시지에 `handback` · `composed`를 표시한다 |
| AB-I-05 | 사람이 말하지 않은 「delete 삭제」는 해당 단추와 사이트를 적은 승인 카드에서 멈춘다(`need: approve`). 판정에서는 사람의 말을 읽고 에이전트가 쓴 목표는 읽지 않는다. 「취소」를 누르면 해당 단추를 누르지 않고 목록을 그대로 유지한다. 자기 작업 공간의 「생성」은 카드 없이 진행한다 |
| AB-I-06 | 멈추기를 누르면 해당 턴에서 에이전트가 시작한 작업 카드가 「에이전트의 답을 멈춰서 이 작업도 멈췄어요.」로 끝나며, 이어서 진행하지 않는다 |
| AB-I-07 | 사람이 채팅에서 시킨 작업과 에이전트가 시작한 작업 모두 웹 주소가 아닌 곳으로는 이동하지 않는다(「웹 주소만」). |
| AB-I-08 | 에이전트가 시작한 작업이 구독 해지 주소를 열려 하면 「「<주소>」 주소를 열까요?」 승인 카드가 표시된다. 「취소」를 누르면 그 주소는 열리지 않는다. 작업 카드에는 작업할 수 있는 곳(`sites`)이 기록된다. 파일 칸이 아닌 「공유하며 올리기」 단추로 파일을 올릴 때도 승인 카드가 표시된다. |
| AB-I-09 | 그 사람의 브라우저에 저장된 쿠키는 채팅 작업에서는 보이지만, 사람이 없는 에이전트의 작업(임시 브라우저)에서는 보이지 않는다(`cookie: (none)`). 카드에는 `readOnly` · `where.why = fresh`가 표시된다. 작업이 끝난 뒤에도 그 사람의 브라우저에는 쿠키가 그대로 남는다. |
| AB-I-10 | 사람이 말한 사이트(127.0.0.1) 밖의 호스트 이름(localhost)을 쓰는 시작 주소와 주소 열기 → 판정 없이 「localhost 을(를) 열까요?」 카드를 표시하며, 「취소」를 누르면 열리지 않는다 |
| AB-I-11 | 사람의 말에 사이트가 없는 에이전트 작업 → 임시 브라우저(`where.why = fresh`, `readOnly`)에서 읽기만 하며, 그 사람의 쿠키는 보이지 않는다 |
| AB-I-12 | 에이전트가 시작한 작업의 카드 번호 칸 → 「결제 정보는 에이전트 작업에서 넣지 않아요 — 채팅에서 직접 시켜 주세요」라고 알리며, 결제 카드를 선택하거나 저장하는 카드는 표시하지 않는다 |
| AB-I-13 | 사람이 말한 사이트 밖의 `…/account/delete?confirm=1` → 호스트 카드에 주소 전체가 표시된다. 카드에서 「승인」을 눌러도 이어서 「「<주소>」 주소를 열까요?」 승인 카드가 표시되고, 「취소」를 누르면 그 주소에는 아무 요청도 보내지 않는다 |
| AB-I-14 | 다른 호스트로 가는 링크를 누르려고 하면 → 누르기 전에 「localhost 을(를) 열까요? (<주소>)」 카드가 표시되고, 「취소」를 누르면 그 페이지는 열리지 않는다. 「승인」을 누르면 누르기 동작이 판정을 거친 뒤 실행되어 그 페이지가 열린다 |
| AB-I-15 | 페이지를 기다리는 동안과 두 동작 사이에 페이지가 스스로 다른 호스트로 이동하면 → 다음 동작 전에 호스트 카드가 표시된다. 「취소」를 누르면 그 동작(누르기)을 하지 않고 정해진 사이트의 페이지로 돌아간다 |

2026-11-29(보안 검토 반영): 6개가 통과했다. 2026-11-29(재검토 반영): 9개가 통과했다. 2026-11-29(3차 검토 반영): 12개가 통과했다. 2026-11-29(4차 검토 반영 — 주소 전체를 보여 주는 호스트 카드 · 동작 전후의 호스트 확인 · 링크): 15개가 통과했다.

## 화면 (Playwright, `e2e/tests/feature/agent-browser.spec.js`)

```bash
cd e2e && npx playwright test --project=feature tests/feature/agent-browser.spec.js --workers=1   # 공용 녹화 잠금 안에서
```

자기 스택(회사 `agentbrowser-ui`, BFF 9061 · Vite 5461 부터 빈 포트), 가짜 모델 · 판정(9066), 가짜 deepagents(9067 — 스트림 도중에 Lite 의 `/mcp/browser` 를 사람의 토큰과 `X-Conversation-Id` 로 부른다), 사이트는 `server/test/fixtures/studio.mjs`. 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다. `PRO_BROWSER_TOOL_MS=4000` 이라 첫 부름은 `running` 으로 돌아오고 에이전트는 `browser_task_wait` 로 결과를 받는다.

| 시험 | 스펙 시나리오 | 사진 |
|---|---|---|
| F-AB-01 | NotebookLM 같은 사이트에서 하는 작업 · 4분이 넘는 작업 | `results/f-ab-01-pc-working.png` · `results/f-ab-01-pc-answered.png` |
| F-AB-02 | 브라우저가 사람에게 묻는다 | `results/f-ab-02-pc-asking.png` · `results/f-ab-02-pc-answered.png` |
| F-AB-03 | 에이전트가 먼저 답을 끝냈다 | `results/f-ab-03-pc-handback.png` |
| F-AB-04 | 다른 사람의 대화 | `results/f-ab-04-pc-refused.png` |
| F-AB-05 | 휴대폰(390, 밝은 화면 · 어두운 화면) | `results/f-ab-05-phone-working-{light,dark}.png` · `results/f-ab-05-phone-answered-{light,dark}.png` |
| F-AB-06 | 사람이 말하지 않은 지우기(PC · 휴대폰 390) | `results/f-ab-06-pc-approval.png` · `results/f-ab-06-phone-approval.png` |
| F-AB-07 | 규칙이 있는 방에 링크만(PC · 휴대폰 390) — 규칙의 사이트에서 한다, 규칙이 없는 방의 같은 링크는 읽기만 | `results/f-ab-07-{pc,phone}-rule-acts.png` · `results/f-ab-07-{pc,phone}-no-rule-reads.png` |
| F-AB-08 | 빠른 모델에서 사이트 읽기 결과가 오지 않으면 앞단 모델로 한 번 더 읽음(그 모델이 읽으면 카드 없이 내 계정으로 작업) · 둘 다 결과가 오지 않으면(에이전트가 한 번 더 호출해도) 카드로 「… 내 계정(로그인한 브라우저)으로 127.0.0.1 에서 일해도 될까요?」라고 물음(작업에서 정한 사이트는 비어 있고, 승인한 곳에 머묾) → PC는 「승인」하면 내 계정으로 작업을 만든다(「이 작업이 내 계정으로 일하는 곳 127.0.0.1」) · 휴대폰 390은 「취소」하면 아무것도 열지 않고 취소된다 | `tests/feature/agent-browser.spec.js` · 사진 `results/f-ab-08-*.png` |
| F-AB-09 | 서비스의 범위는 브라우저 스킬이 정한다 — 「튜브 스튜디오」(스킬 `fake-tube`: 127.0.0.1 · tube.localhost)라고만 말해도 작업은 스킬의 다른 호스트(tube.localhost)에서 시작하며, 「이 작업이 할 수 있는 곳 127.0.0.1 · tube.localhost」로 내 계정에서 카드 없이 만든다(PC · 휴대폰 390) | `tests/feature/agent-browser.spec.js` · 사진 `results/f-ab-09-*.png` |

2026-11-28: 6개가 통과했다(1.1분). 같은 잠금 안에서 plan-guard(F-PG 6) · work-folders(F-WF 7)도 함께 실행해 19개가 통과했다. 2026-11-29(보안 검토 반영): F-AB 8개가 통과했다(1.1분). 2026-11-29(재검토 반영): F-AB 8개가 통과했다(1.2분). 작업 카드의 「이 작업이 할 수 있는 곳」도 확인한다. 2026-11-29(4차 검토 반영): F-AB 8개가 통과했다(1.2분). 같은 잠금 안에서 회귀 시험 묶음(서버 시험 20개 파일)도 다시 실행했다.

2026-12-02(방 규칙의 말 · 사이트 읽기의 기다림, 스펙 「규칙이 있는 방에 링크만」 · 「다른 사람이 정한 규칙」 · 「사이트 읽기를 한 번 받지 못한다」 · 「사람의 말이 시킨 업로드」): F-AB-01~07 10개가 통과했다(1.5분). 가짜 모델은 사이트 읽기에 규칙의 말이 오면 「규칙이 이번 메시지의 일 · 규칙의 사이트 127.0.0.1」로 답하고, 링크만 온 말에는 사이트가 없다고 답한다. 그래서 규칙이 있는 방의 결과가 규칙의 말이 사이트 읽기에 닿았다는 증거가 된다. 독립 검토 반영 뒤(규칙의 사이트는 규칙의 작업에만 · 둘째 질문 좁힘 · 읽기 실패는 턴마다 한 번만 다시)에도 F-AB-01~07 10개가 통과했다(1.4분). F-AB-07의 작업은 스킬이 규칙의 스킬(`fake-studio`)이라 규칙의 작업이다.

## 방 규칙의 말 · 사이트 읽기 · 사람의 말이 시킨 동작 (2026-12-02, 단위 · 통합 — 가짜 모델)

```bash
cd server && node --test test/agentBrowser-room-rule.test.js     # 18개 — 데이터베이스가 있으면 startTask 시험까지
```

| 스펙 시나리오 | 시험 |
|---|---|
| 규칙이 있는 방에 링크만 | 「링크만 + 내가 이 방에 정한 NotebookLM 규칙: …」(내 계정 · notebooklm.google.com · 말은 [링크, 규칙의 말] · 작업 기록 `first try` · `applied`) · 「사이트 읽기: 규칙이 있으면 그 말도 함께 …」 |
| (같은 방의 다른 말) | 「규칙이 있는 방의 다른 말(「이 링크 요약만 해 줘」) …」 |
| 규칙이 없는 방 · 끈 규칙 | 「규칙이 없는 방의 링크만: 예전처럼 공개 페이지를 읽기만 …」 |
| 다른 사람이 정한 규칙 | 「다른 사람이 정한 규칙은 내 계정의 사이트를 정하지 않는다 …」 · 「규칙은 그 사람의 것일 때만 …」 |
| 사이트 읽기 결과를 한 번 받지 못한다 | 「사이트 읽기의 기다림: 판정과 같은 12초 …」 · 「… 한 번 더 — 두 번째에 오면 한다」 · 「두 번 다 오지 않으면: … 두 번째는 읽기만이 아니라 시작 전에 카드로 묻는다 …」(시작 주소 · 스킬이 없으면 읽기만) · 「방 판정이 규칙 실행으로 고른 턴 …」 · 「사이트 읽기: 둘째 시도는 앞단 모델(다를 때) …」 |
| 사이트 읽기 결과가 두 번 다 오지 않은 날(2026-12-02 운영) | `agentBrowser.test.js` 「사람이 있는데 어느 사이트인지 읽는 판단이 두 번 다 오지 않으면: …」(카드 문구 · 머무는 곳 = 시작 주소 + 스킬의 사이트 + 로그인 호스트 · 정한 사이트는 비어 있음 · 가드레일은 카드가 묻는 곳에서 읽음 · 받은 링크만 읽는 작업 · 사이트가 없다고 판단된 말 · 가드레일 차단 · 「기록」은 승인할 때 · 묻기 · 거절한 턴 · 사람이 없는 턴) · 「승인으로 머무는 작업의 다른 사이트 …」 · F-AB-08 |
| (규칙을 읽지 못함) | 「규칙을 읽지 못하면(데이터베이스) 규칙 없이 …」 |
| 규칙에서만 사이트를 받은 작업이 다른 사이트로 가려 한다 | 「규칙에서만 사이트를 받은 작업은 그 사이트와 로그인 호스트에 머문다 …」 · 「링크만 + 내가 이 방에 정한 NotebookLM 규칙 …」(`confined` · 링크 호스트) · 「(한계 — 2026-11-29 결정 그대로) …」 |
| 사람의 말이 시킨 업로드 | 「동작 판정의 보기: 올리기 · 저장은 게시 · 공개 범위를 시키는 말이 아니다 …」 · 「동작 판정: 「올려줘」의 업로드는 …」 · 「동작 판정: 말하지 않은 공개 게시 · 지우기 · 결제는 여전히 카드 …」 · 「동작 판정(독립 검토): 「올려줘」 뒤의 게시 · 판정이 오지 않은 동작 · 묻는 갈래에 고르게 나뉜 판정은 둘째 질문 없이 카드」 · 「동작 판정의 둘째 질문은 말한 사이트 …」 |

결과: 14개가 통과했다(`results/room-rule-sites-1202.txt`). 독립 검토 반영 뒤 15개가 통과했다. 같은 파일을 검토 반영 전 커밋(fca2d7e)에 돌리면 7개가 실패한다(`results/room-rule-sites-1202-review.txt`). 재검토(규칙에서만 사이트를 받은 작업은 그 사이트에 머묾 · 게시 · 공개 범위의 보기 글) 반영 뒤 18개가 통과했고, 반영 전 커밋(4adc199)에서는 3개가 실패한다(`results/room-rule-sites-1202-rereview.txt`). 같은 날 관련 서버 시험 19개 파일(296개)도 다시 돌렸고, `browser-local.test.js`의 「브라우저가 열리지 않으면 카드는 「실패」로 …」 하나만 실패했다. 이 시험은 origin/main에서도 똑같이 실패한다(이번 변경과 상관없음).

실제 모델로는 확인하지 못했다. 이 PC에서 회사 모델 게이트웨이를 부르는 일이 막혀 있었다. 운영의 모델 설정(`PRO_LLM_FAST_MODEL=frentis-ai-model`, process-gpt-k8s `deployments/process-gpt-lite.yaml`)과 그 모델의 실측 시간(`docs/local-agents/browser.md`: 한 번에 2.6~11초)으로 원인을 판단했다.

## 실제 deepagents로 확인 (2026-11-28, 사람이 직접 한 번 확인)

deepagents의 원격 기본 브랜치(origin/master 277a8c9)를 별도로 체크아웃해 9069에서 실행했다. 공통 MCP 목록에는 이 작업 트리의 BFF(9061)를 가리키는 `/mcp/browser` 한 줄만 넣었다(헤더 `Authorization: Bearer {{user_jwt}}` · `X-Conversation-Id: {{conversation_id}}`). 모델은 회사 게이트웨이를 사용했다. 회사 MCP 목록이 없는 시험 회사(`agentbrowser-rc`)에서 시험 사용자가 채팅에 「위키백과 한국어판 사이트의 검색창에 「경복궁」을 입력해 검색하고, 나온 문서의 첫 문단을 읽어서 세 줄 요약 보고서를 워드 문서로 만들어 줘. 위키백과 내용은 사이트에서 직접 확인해 줘.」라고 보냈다.

- deepagents는 `pgpt-browser`를 불러왔고(「MCP tools 로드 완료: ['pgpt-browser', …]」), 스스로 `browser_task`를 선택했다. BFF 기록: `[agent-browser] start attended via turn … host=ko.wikipedia.org`.
- 요청을 보낸 지 19초 만에 작업 카드가 나타났다. 당시 계획 카드도 표시되어 있었고, 처리 줄에는 「에이전트 · 브라우저」가 표시되었다(`results/real-deepagents-working.png`).
- 브라우저 작업은 46초(동작 5번) 만에 끝났다. 에이전트는 결과(첫 문단 원문)를 받아 남은 단계(세 줄 요약 · 워드 문서)를 이어서 진행했고, 150초에 답을 반환했다(`results/real-deepagents-answer.png`). 계획 지킴이는 턴을 멈추지 않았다.
- NotebookLM 자체는 서버 브라우저에 구글 로그인이 필요해 시험하지 않았다.
- 로컬 회사 `localhost` 의 회사 MCP 목록에는 `pgpt-browser` 가 이미 `localhost:8787` 을 가리키는 항목으로 있다. 같은 이름의 회사 항목은 공통 항목을 덮으므로(스펙 `agent-tools`) 그 회사에서는 개발 BFF 로 간다.

## 서비스의 범위 — 브라우저 스킬의 호스트 (2026-12-02, 단위 · 실제 모델)

```bash
cd server && node --test test/browserSkillHosts.test.js            # SH-U-01…04 (이 저장소의 실제 skills/)
cd server && node test/site-reading.live.mjs 3                      # 실제 빠른 모델로 test/site-reading-cases.json — 결과 results/site-reading-live-1202-*.txt
```

| 스펙 시나리오 | 시험 |
|---|---|
| 같은 서비스의 다른 호스트 | SH-U-03(YouTube 스킬 → studio.youtube.com · youtube.com) · F-AB-09 · 실제 모델 「이 영상을 내 유튭 계정에 올려줘」 → `["youtube.com","studio.youtube.com"]` 3/3 |
| 같은 회사의 다른 서비스 | SH-U-03(드라이브 스킬에 mail · calendar · gemini · google.com 없음) · SH-U-02(스킬끼리 호스트가 겹치지 않음) · 실제 모델 「구글 드라이브에 넣어줘」 → `drive.google.com` · `docs.google.com`, 「지메일에서 … 찾아줘」 → `mail.google.com` 3/3 |
| 스킬의 모양 | SH-U-01(hosts · 시작 주소는 그 안에 있음 · Google 서비스는 로그인 호스트가 있음 · 상위 이름 없음) · SH-U-04(판단 사례 파일) |

실제 모델(frentis-ai-model, 이 맥): 변경 전(main의 스킬 · 질문) 11/11, 변경 후 33/33(3회). 판단 대상 사례에서는 정확도 차이가 없었다 — 모델은 이미 업로드 호스트를 알고 있었다. 이번 변경으로 검토한 데이터를 바탕으로 같은 서비스로 보는 범위가 확정되었고, 스킬에 해당 사이트의 요령도 함께 담았다. 「이 영상 올려줘」(사이트 이름 없음)는 변경 전후 모두 모델이 YouTube로 해석했다. 2026-12-04 사용자 결정(D-1204-10)으로 이 해석을 기대값으로 삼았으며, 실제 모델 3회 결과는 36/36이다(`results/site-reading-live-1204.txt`).
독립 검토 반영(2026-12-02): 규칙이 있는 방의 문서 · youtu.be 링크(`agentBrowser-room-rule.test.js` 「규칙이 있는 방의 링크가 다른 호스트를 가진 서비스 …」 — 고치기 전 코드에서는 실패함을 확인), 드라이브의 `docs.google.com`에 올릴 때 카드 사용(SH-U-05 · 「드라이브를 말하면 docs.google.com 도 … uploadSites」), 여러 스킬의 호스트를 줄이지 않음(SH-U-03), F-AB-09에 제목 입력과 대조 추가(그 호스트가 없는 스킬이면 「tube.localhost의 「제목」에 입력할까요?」 카드).

## 프로젝트 계획의 도구 · 읽기만 하던 작업 이어 가기 · 동작 판정의 두 번째 시도 · 카드의 이름 (2026-12-03, 단위 · 통합 · 화면)

```bash
cd server && node --test test/planSites.test.js                                   # PS-U-01…11
cd server && node --test test/agentBrowser.integration.test.js                     # AB-I-33 (실제 Chromium)
cd server && node --test --test-name-pattern="BQ-R-14i" test/browser-queue-answers.test.js
cd e2e && npx playwright test --project=feature tests/feature/agent-browser.spec.js -g "F-AB-1[01]" --workers=1
```

| 스펙 시나리오 | 시험 |
|---|---|
| 프로젝트 계획의 도구(2026-12-03) | PS-U-01(계획의 스킬 → 호스트, 로그인 화면 스킬은 로그인 호스트로만) · PS-U-02(그 사람의 프로젝트 방에 있는 계획만) · PS-U-03(계획만 — 머묾 · 계획에 없는 작업은 읽기만 · 말 + 계획) · PS-U-04(판단 결과가 오지 않을 때) · F-AB-10(PC · 휴대폰 390, `f-ab-10-*-plan-site.png`) |
| 읽기만 하던 작업을 사람의 말로 이어 간다(2026-12-02 운영) | PS-U-05(다시 정하는 여덟 경우) · PS-U-09(방 규칙이 있는 방) · PS-U-10(카드의 처음 말) · PS-U-11(계획의 「사람:」 줄) · AB-I-33(실제 Chromium — 그 사람의 브라우저 · 다시 읽기만 · 사람의 말 없음 · 같은 카드 · 예전 카드의 처음 말) · BQ-R-14i(채팅의 「다시해봐」부터) · F-AB-11(PC · 휴대폰 390, `f-ab-11-*-carried-on.png`) |
| 판정이 한 번 오지 않은 동작과 카드의 이름(2026-12-02 운영) | PS-U-06(카드 이름 — 「분기 보고서.pdf …」, 「미리보기」 없음) · PS-U-07(두 번째 판정은 앞단 모델) · PS-U-08(판정기는 모델을 받으면 판정 서버를 거치지 않음) |

## 에이전트가 시작한 작업의 「다시시도」는 에이전트에게 · 사람의 계정 도구 · 읽기만 할 드라이브 작업은 시작하지 않음 (2026-12-03 저녁, M-1203-07 — 단위 · 통합 · 화면)

```bash
cd server && node --test test/retryToAgent.test.js                                # RA-U-01…07
cd server && node --test --test-name-pattern="BQ-R-1[56]i" test/browser-queue-answers.test.js
cd e2e && npx playwright test --project=feature tests/feature/retry-to-agent.spec.js --workers=1   # F-RA-01 · 02
```

| 스펙 시나리오 | 시험 |
|---|---|
| 로그인 화면에서 끝난 드라이브 작업에 「다시시도」(2026-12-03 운영) | RA-U-01(분기) · RA-U-02(덧붙이는 기록) · RA-U-06(카드 필드) · BQ-R-15i(채팅부터 — 그 주제 대화로 전달, 새 작업 없음) · F-RA-01(PC, `f-ra-01-pc-retry-to-agent.png` — 가짜 에이전트가 내 토큰으로 `drive_read` 호출) |
| 다시 정해 그 사람의 작업이 된다 | RA-U-01(그 결정으로 이어 감, 다시 읽지 않음) · BQ-R-14i · F-AB-11(그대로 통과) |
| 내가 시작한 작업 · 내 사이트에서 일한 에이전트 작업 | RA-U-01 · BQ-R-15i 후반부(내 작업은 「이어서 할게요」, 에이전트 턴 없음) |
| 드라이브 문서를 읽기만 할 작업(2026-12-03 운영) | RA-U-03(스킬의 데이터 · 연결 · 권한) · RA-U-04(409, 작업 없음, 스킬 없이 드라이브 주소로 호출해도 동일) · F-RA-02(휴대폰 390, `f-ra-02-phone-retry-to-agent.png` — 거절 뒤 `drive_read` 호출) |
| 예전처럼 시작하는 작업 | RA-U-03(웹에 게시한 문서 · 설문은 파일 주소가 아님) · RA-U-04(이번 말 · 앞선 메시지의 링크 · 메일 칩 · 게시한 문서 · 사람이 없는 실행 · 내 계정으로 일하는 작업 · 계정을 연결하지 않은 사람) |
| 로그인 외의 이유로 멈춘 에이전트 작업에 「이어서 해」 | RA-U-01 · RA-U-07 · BQ-R-16i(사람이 멈춘 공개 페이지 작업 — 같은 카드에서 이어서 완료됨) |
| 「계획에 넣기」로 해석된 말 | BQ-R-16i(에이전트 턴 없음, 예전처럼 그 작업으로 이동) |
| (google-connect) 회사가 연결한 드라이브 도구가 함께 있다 | RA-U-05(도구 설명) |

수정 전 코드(origin/main)에서 RA-U-01…06 · BQ-R-15i · F-RA-01이 실패하는 것을 확인했다(F-RA-01: 답변에 계약서 조항이 나오지 않음 — 「… 이어서 할게요」와 함께 같은 브라우저 작업이 다시 실행됨).

## 사람이 보여 준 방법을 기억해 다음엔 스스로 — 「이 PC에서 보기」 창의 손길 · 그 사람의 브라우저 습관 · 다음 작업의 계획 (2026-12-14, change browser-learn-from-pc-view — 단위 · 실제 Electron · 통합 · 화면)

```bash
cd server && node --test test/browserHabits.test.js test/browserHabitsOwn.test.js test/browserIntent.test.js
cd server && node --test test/browserDriver.test.js test/browser-local.test.js
cd desktop && node --test test/browser.test.js
cd e2e && npx playwright test --project=feature tests/feature/browser-intent.spec.js -g "F-AB-20" --workers=1
```

| 스펙 시나리오 | 시험 |
|---|---|
| 채팅 탭에서 「직접 제어」로 보여 준 지우기가 그 사람의 습관이 된다 | F-AB-20(PC · 휴대폰 390 — `f-ab-20-pc-asks-for-a-hand.png` · `f-ab-20-pc-shows-by-hand.png` · `f-ab-20-pc-learned-chip.png` · `f-ab-20-pc-settings-habits.png` · `f-ab-20-pc-next-time-no-question.png` · `f-ab-20-pc-undone.png` · `f-ab-20-phone-chip.png` · `f-ab-20-phone-settings-habits.png`) · BH-U-10 |
| 되돌린 줄 · 다른 사람의 줄 | BHO-U-02 · F-AB-20(되돌리기 → `habit_off`) |
| 지우기 승인 기억과 한 칸 · 동시에 끝난 작업 | BHO-U-03 · BHO-U-04 |
| 다른 회사의 것 · 칸이 없는 서버 | BHO-U-05 |
| PC 창에서 「검색」을 누른다 | browser-local 「이 PC에서 보기: 작업이 사람 손을 기다리는 동안…」 |
| 칸 · 친 글자 · 에이전트의 누르기 · 로그인 화면은 보내지 않는다 | browserDriver 「local: 이 PC 에 보인 창에서 사람이 손으로 누른 단추는 서버로…」(실제 Electron) · desktop 「손으로 누른 것을 읽는 스크립트…」 |
| 옛 데스크톱 | browserDriver 「옛 데스크톱(caps.handSteps 없음)…」 · 「local」 묶음의 `caps.handSteps` 확인 |
| 화면 전후 | BI-U-43 · BH-U-11 · BH-U-12 |
| 배운 길로 묻지 않고 | BI-U-44 · BI-U-45 · F-AB-20 |
| (바꾼 요구) 습관으로 남기지 않는 것 — 사람 없는 작업 · 프로젝트가 아니면 그 사람의 습관으로 | BH-U-05 · BH-U-10 |
