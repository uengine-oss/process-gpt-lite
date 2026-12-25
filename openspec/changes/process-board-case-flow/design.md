# ADR: 보드에서 건 하나를 시작에서 결정까지 — 「＋ 신규」 · 갈래마다 결정 단추 · 따라가는 왼쪽 열 · 찾기와 되돌아가기 · 접수 내용으로 짓는 이름

- 상태: 제안 · 2026-12-25 · change 번호 C-1225-05
- 결정 기록: 이 문서의 D1~D7. 근거는 PO 화면 녹화 12-25 22:02(6분 25초, proposal 「## 요청」)
- 스펙: `openspec/specs/process-board` — 바뀜 9 · 더함 5, `openspec/specs/instance-naming` — 바뀜 3, `openspec/specs/map-case-view` — 바뀜 1, `openspec/specs/edge-condition-run` — 바뀜 1
- 앞 change: `process-board-map-bpmn`(병합 · 운영 반영됨). 그 D2(지도 보드에 「＋ 신청」 없음)를 이 문서 D1 이, D4 의 「진행」 단추를 D3 이 바꾼다
- PR: uengine-oss/process-gpt-lite (가지 `feat/process-board-case-flow`)
- 통합 설계(12-26 피드백 넷 — A2UI 업무 화면 · 단추 권한 · 문서 초안 · 진행 중 활동 · 원장 · 예제): [integrated-design.md](integrated-design.md). 이 문서의 D8~D15 는 거기에 있고, 구현 뒤 이 문서에 실제대로 옮긴다

## Context

PO 가 운영에서 지도 프로세스의 건 하나를 접수에서 다음 단계까지 밟아 보며 일곱 군데서 막혔다. 코드에서 확인한 까닭은 다음과 같다.

| 막힌 곳 | 확인한 까닭 |
|---|---|
| 새 건을 넣을 곳이 없음 | 앞 change D2 가 지도 보드에서 일부러 뺐다 |
| 접수 단계의 출력이 비어 있음 | `todoView` 가 요청을 「요청」 탭으로만 주었다 |
| 결정 단계에 거부가 없음 | 지도 엔진의 `nextOf` 는 금액 조건 → 글 조건(모델) → 가장 흔한 길로 다음을 스스로 고른다. 사람이 고른 길을 받을 자리가 없었다 |
| 「진행」이 무엇인지 모름 | 제안 단계의 건은 단계마다 주인의 「진행」을 기다린다. 이 「진행」은 단계를 여는 것인데, 결정 단계에서 결정처럼 읽혔다 |
| 승인 뒤 왼쪽 열이 0건 | 주소의 `?step=` 이 옛 단계에 남아, 왼쪽은 옛 열을 계속 읽었다 |
| 목록에서 프로세스를 못 찾음 | 지도 프로세스는 이미 목록에 있었다. 진행 중인 건이 많은 순서라 아래에 묻혔고, 찾는 칸이 없었다. 보드의 「‹」는 늘 목록 처음으로 갔다 |
| 건 이름이 시작 문장 그대로 | 이름 짓기는 시작할 때 한 번만 불렸다. 접수 내용을 내도 다시 부르지 않았다 |
| 앞 단계의 멈춘 실행 카드가 위에 보임 | 로컬 실행 카드는 건의 대화에 있고, 업무 화면이 단계를 가리지 않고 모두 펼쳤다 |

**이름은 옛 데이터 문제가 아니라 실제 빈틈이었다.** 이 가지가 갈라진 origin/main 코드에서 새 건으로 재현했다. 시작 문장으로 이름이 지어진 뒤 접수 내용을 내도 이름이 그대로였고, 이름 짓기 호출은 시작 때 한 번뿐이었다.

## Goals / Non-Goals

**Goals:**
- 지도 프로세스의 보드에서 접수 → 결정 → 다음 단계를 한 사람이 끊기지 않고 밟는다.
- 사람이 고른 길이 실제로 건이 가는 길이다.
- 새 저장을 만들지 않는다. 보드는 정의와 엔진 상태에서 볼 때 그린다.

**Non-Goals:**
- 운영 데이터의 옛 이름 되채우기.
- Process GPT 엔진(completion)이 도는 건의 갈림을 사람이 고른 길로 정하기. 그 저장소를 고쳐야 한다(PO 가 고를 것 3).
- Process GPT 엔진이 도는 건의 이름을 첫 단계 뒤에 다시 짓기(D6).
- 인스턴스 화면 · Home 카드 · 채팅 카드에 결정 단추 두기(Risks).

## Decisions

### 한눈에

| # | 결정 | 버린 길 |
|---|---|---|
| D1 | 모든 보드에 「＋ 신규」. 있는 시작 둘(정의 · 지도)을 그대로 부르고, 시작한 건을 연다. 지도 건은 `typed` 로 첫 단계를 바로 연다 | 보드 전용 시작 API · 첫 단계를 만들자마자 자동으로 내기 |
| D2 | 첫 단계의 출력을 요청 내용으로 채워서 연다. 볼 때 채우고 저장하지 않는다 | 건을 만들 때 할 일의 `draft` 에 써 넣기 |
| D3 | 나가는 길이 둘 이상인 단계는 길마다 단추. 고른 길을 제출과 한 문장으로 적고 `nextOf` 가 가장 먼저 따른다. 단계를 여는 단추는 「단계 시작」으로 이름을 바꾸고, 방금 낸 사람의 다음 단계는 묻지 않고 연다 | 결정 글을 출력에 적어 모델이 읽게 하기 · 단계 이름으로 결정 단계 알아보기 · 관문을 모두 없애기 |
| D4 | 업무 화면의 단계가 바뀌면 주소의 `step` 이 따라가고, 왼쪽 열은 새로 읽은 보드와 함께 바뀐다 | 왼쪽을 옛 열에 두고 안내만 하기 · 다시 여는 화면으로 넘기기 |
| D5 | 목록에 찾기 · 종류 탭을 주소에 두고, 보드의 「‹」는 주소의 `back` 으로 간다 | 브라우저 뒤로 가기에 맡기기 · 마지막 화면을 저장하기 |
| D6 | 첫 단계를 내면 같은 이름 짓기 단계에 다시 맡긴다. 이 서버가 넣은 이름일 때만 바꾼다 | 첫 줄을 이름으로 쓰기 · 이름의 모양으로 사람이 지었는지 짐작하기 |
| D7 | 업무 화면에서는 끝난 다른 단계의 로컬 실행을 한 줄로 접는다 | 카드를 앞 단계 탭으로 옮기기 · 지우기 |

### D1 「＋ 신규」 — 있는 시작을 부르고, 시작한 건을 연다

- 등록된 정의는 `POST /api/processes/:id/start`, 지도 프로세스는 `POST /api/ontology/cases`(시작 카드의 것)를 부른다. 양식은 둘 다 `FormCard` 다. 지도의 첫 단계는 「내용」 한 칸이다. 지도의 단계는 모두 「결과」 글 하나를 내기 때문이다.
- 보드의 응답에 `canStart` · `startWhy` · `startForm` 이 실린다. 지도 쪽 판단은 시작 카드와 같은 `events.notStartable` 이다. 그래서 단추와 서버의 거절이 어긋나지 않는다.
- 지도 건에는 `typed: true` 가 붙는다. 첫 단계가 「단계 시작」을 기다리지 않는다. 지도의 두 엔진이 같다.
  - 「지도에서 바로」: `createItem` 이 첫 단계를 바로 열고, 에이전트가 초안을 쓰는 단계여도 사람 단계로 연다. 방금 사람이 적은 내용을 에이전트가 덮어쓰지 않게 하기 위해서다.
  - 「프로세스 정의로」(제품 기본): `startCase` 가 건의 `trigger.typed` 에 적고, `runmode.gateStep` 이 그 건의 첫 단계이고 시작한 사람의 것이면 묻지 않는다. 자동 단계의 초안은 스냅샷 정의에 적힌 대로 에이전트가 쓴다. 정의를 건마다 다르게 만들지 않기 위해서다.
- 프로젝트로 거른 보드면 `projectId` 로 묶는다(`projects.linkStarted` — 정의의 시작과 같음).
- **버린 길**: 첫 단계를 만들자마자 자동으로 내서 둘째 단계로 보내는 길. 접수 내용을 확인하고 고칠 자리가 없어진다(PO 「접수 내용이 들어가는 게 맞는 건데」).

### D2 첫 단계의 출력 = 요청 내용

- `createItem` 이 프로세스의 시작 단계에 `via.intake` 를 적는다. `todoView` 는 그 표시가 있고 초안 · 출력이 비었을 때 요청 글을 출력 칸에 채워 준다. 스냅샷 정의로 도는 건은 `workRules.intakeValue` 가 비어 있는 긴 글 칸이 하나일 때 채운다.
- 볼 때 채우므로 이미 시작해 있던 건의 자료를 고칠 일이 없다.
- **버린 길**: `draft` 에 써 넣는 길. 에이전트가 쓴 초안과 구별되지 않고, 「에이전트 초안」 칸에 사람의 글이 보인다.

### D3 결정 — 길의 수로 알고, 고른 길이 앞선다

- `decision.js` 의 `optionsOf` 는 순수한 셈이다. 지도에서 그 단계를 나가는 길(`mapengine.waysOut` — 다음 단계를 정할 때 읽는 것과 같은 함수)을 받아 단추를 만든다. 이름과 조건 글의 뜻은 읽지 않는다.
- 끝으로 가는 길은 「거부」다. 단 지난 건이 다른 어느 길보다 끝으로 많이 갔으면 「마치기」다(같거나 지난 건이 없으면 「거부」). 끝나는 것이 보통인 단계에서 「거부」라고 부르면 틀리기 때문이다. 이 구분은 지도의 비율로만 한다.
- 끝으로도 앞 단계로도 가는 길이 없으면 「거부」를 더한다(`added`). 까닭이 필요하고 건을 끝낸다.
- 이 건이 지나야 하는 단계(고정 · 꼭)가 있으면 그 단계를 돌아가는 「진행」 · 「마치기」는 내놓지 않는다. 엔진이 스스로 고를 때의 규칙(edge-condition-run)을 사람의 단추로 비켜 가지 않게 한다.
  - `unfold` 는 꼭인 길이 있으면 나머지 길을 모두 없앤다. 그대로 쓰면 꼭 하는 단계 앞에서 거부도 사라진다. 그래서 `unfold(…, {around: true})` 로 모든 길을 읽고, 돌아가는 길에 표시만 한다. 「거부」 · 「돌려보내기」는 남긴다.
  - 규칙이 맞을 때만 꼭인 길(`required: 'maybe'`)은 `runmode.mustGo` 로 그 건의 금액 · 글 규칙을 읽어 정한다. 단계가 열릴 때 관문이 읽는 것과 같은 읽기다. 화면을 다시 읽을 때마다 모델을 부르지 않게 할 일마다 10분 기억하고, 낼 때는 새로 읽는다.
  - 거부는 결정 원장(`ontology.reject`)에 누가 · 어느 단계에서 · 왜를 남긴다.
- 갈래를 읽지 못하면 `waysFailed` 를 주고 화면은 「다시 읽기」만 보인다. 조용히 「승인」으로 바꾸면 엔진이 길을 고른다.
- 제출은 있는 길 `POST /api/todos/:id/submit` 에 `decision: {to, reason}` 만 더한다. 서버가 지금 지도에서 길을 다시 읽어 확인한다(없으면 409 `no_way`, 거부에 까닭이 없으면 400 `reason`).
- 고른 길은 낼 때 확인했으므로 `nextOf` 는 돌아가는 길까지 포함해 찾는다.
- `finishItem` 은 출력과 `pro_case_steps.act.decided` 를 **한 SQL 문**으로 적는다. 그 뒤 `advance` 가 그 줄을 읽어 `nextOf` 에 넘긴다. 낸 직후 서버가 멈춰도 쓸기(`sweepMap`)가 같은 줄을 읽어 고른 길로 간다(CF-I-09). 새 표 · 새 열은 없다. `act` 는 이미 있는 jsonb 열이다.
- **단계 시작과 결정을 가른다**: 업무 화면의 「진행」(잡아 둔 단계 열기)을 「단계 시작」으로 바꾸고 「결정은 그 단계에서 해요」를 보인다. 인스턴스 화면 · 회사 지도의 「진행」은 바꾸지 않는다.
- **방금 낸 사람의 다음 단계는 묻지 않는다**: `runmode.decideStep({own})`. 앞 단계를 낸 사람 = 건을 시작한 사람 = 다음 단계를 맡은 사람일 때만이다. 제안 단계의 관문은 「건의 주인이 단계마다 정한다」는 것인데, 그 주인이 방금 앞 단계를 내고 자기 단계로 온 것이므로 같은 사람에게 같은 것을 두 번 묻는 셈이다. 선택 단계 · 에이전트가 혼자 끝내는 단계 · 멈춘 건 · 남의 단계는 그대로 기다린다.
- **Process GPT 엔진이 도는 건**(등록된 정의 · 스냅샷 정의): 그 엔진의 갈림은 조건 함수 · 문턱 · 모델이 낸 값을 읽어 정한다. 고른 길을 받는 칸이 없다. 단추를 보여 놓고 다른 길로 가면 거짓이 되므로 두지 않는다. `decision` 이 오면 버리지 않고 400 `no_way` 로 거절한다.
- **버린 길**:
  - 고른 결정을 출력 글에 적어 두고 모델이 조건과 맞춰 보게 하는 길. 누른 단추와 다른 길로 갈 수 있다.
  - 단계 이름의 「결정 · 승인 · 여부」로 결정 단계를 알아보는 길. 낱말로 뜻을 짐작하지 않는다는 규칙에 어긋난다.
  - 제안 단계의 관문을 모두 없애는 길. 다른 사람에게 일을 넘기는 것까지 묻지 않게 된다.

### D4 따라가는 왼쪽 열

- `MainView` 가 업무 화면이 보여 주는 단계를 지켜보다가 바뀌면 주소의 `step` 만 `router.replace` 한다. 이미 화면에 있는 업무 자료는 비우지 않는다. 끝난 건은 `__done` 이다.
- `BoardColumnList` 는 묻는 열이 바뀌면 보드를 다시 읽고, **읽은 것과 함께** 열을 바꾼다. 그래서 연 건이 없는 열이 잠깐 보이는 일이 없다. 엔진의 알림이 업무 화면보다 먼저 와서 왼쪽만 새로 읽은 때도 같다. 연 건이 빠진 열은 바로 보이지 않고, 주소가 따라올 때까지 앞의 것을 둔다(4초가 지나도 따라오지 않으면 읽은 그대로 보인다). 이 순서는 데모를 녹화하다 찾았다.
- 지도 건은 제출의 답이 올 때 다음 단계가 이미 만들어져 있으므로 바로 다시 읽는다. Process GPT 엔진의 건은 예전처럼 1.2초 뒤에 읽는다.
- F-PCF-02 는 누른 때부터 화면 그림마다 업무 화면 · 왼쪽 열 · 단계 이름이 있는지 본다.

### D5 찾기와 되돌아가기

- 목록은 이미 다 읽은 것을 화면에서 거른다(`?q=` · `?kind=`). 이름 · 설명에 그 글자가 들어 있는지만 본다.
- 보드의 주소에 `back` 을 붙인다. 보드의 주소는 건의 주소에도 통째로 실리므로(앞 change D7), 건에서 보드로, 보드에서 온 곳으로 이어진다. `backOf` 는 이 앱의 `/boards` · `/process-map` · `/projects/…` 만 받는다.
- **버린 길**: 브라우저 뒤로 가기에 맡기는 길. 보드에서 거르기를 바꾸거나 건을 열었다 오면 엉뚱한 곳으로 간다.

### D6 접수 내용으로 짓는 이름

- `finishItem` 이 첫 단계(`via.intake`)의 내용으로 `nameInstance`(시작 때와 같은 completion `POST /generate-name`)를 부른다. 기다리지 않는다. 이름이 오면 `process` 사건으로 화면이 다시 읽는다.
- 이 서버가 넣은 이름을 건 줄의 `trigger.names`(이미 있는 jsonb)에 적어 두고, 지금 이름이 그 가운데 하나일 때만 바꾼다. 이름의 모양으로 짐작하지 않는다. 이름을 넣기 전에 먼저 적는다. 그 사이에 첫 단계를 내도 사람이 붙인 이름으로 잘못 알지 않는다.
- 시작 때의 이름 짓기가 늦게 끝나 먼저 들어오면, 그 이름 위에 한 번 더 시도한다.
- **Process GPT 엔진이 도는 건**(등록된 정의 · 스냅샷 정의)은 첫 단계를 낸 뒤 다시 짓지 않는다. 그 엔진은 시작할 때 시작 양식의 값으로 스스로 이름을 짓는다. 「＋ 신규」에 적은 내용이 바로 그 값이라 보드에서 시작한 건은 접수 내용으로 이름을 받는다. 첫 단계에서 내용을 고친 뒤 다시 짓지 않는 까닭은, 지금 이름을 엔진이 지었는지 사람이 붙였는지 Lite 가 알 기록이 없어서다. 짐작으로 바꾸면 사람이 붙인 이름을 덮을 수 있다.
- 모델이 답하지 않으면 이름은 그대로다. 내용의 첫 줄을 이름으로 쓰지 않는다(instance-naming 「Lite 는 건 이름을 규칙으로 바꾸지 않고…」).

### D7 로컬 실행 카드

- `stepRuns.stepRunPast` 가 카드의 할 일 id 와 지금 단계의 할 일 id 를 비교한다. 다르고 끝난 실행이면 `<details>` 한 줄로 접는다. 카드와 기록은 그대로다. 도는 중이거나 사람을 기다리는 실행은 접지 않는다.
- **버린 길**: 카드를 앞 단계의 탭 안으로 옮기는 길. 대화의 순서가 바뀌고, 카드가 두 군데에서 관리된다. 접힌 이력으로도 PO 지적은 풀린다.

## 재사용한 것(새로 만들지 않음)

- 시작: `processes/:id/start` · `ontology/cases` · `run.startCase` · `events.notStartable` · `projects.linkStarted` · `FormCard`.
- 결정: `mapengine.waysOut` · `nextOf` · `conditions.textConditions`(조건 글) · `submitTodo` · `sweepMap` · `runmode.decideStep`.
- 이름: `instanceName.nameInstance`(completion 의 이름 짓기 단계).
- 화면: `boardFrom.cardPage` · `BoardColumnList` · `WorkPanel` 의 단추 줄 · `LocalRunCard`.
- 새 모듈은 둘이다: `server/lib/ontology/decision.js` · `src/components/board/stepRuns.js`. 둘 다 셈만 한다.

## 여러 사용자 · 여러 대일 때

- 새 상태는 공유 DB 의 이미 있는 jsonb 열 둘(`pro_case_steps.act` · `pro_po_cases.trigger`)에만 있다. 어느 서버가 받아도 같다.
- 같은 할 일을 두 사람이 함께 내면 `update … where status not in ('DONE','CANCELLED') returning` 이 하나만 받는다. 늦은 쪽의 결정은 적히지 않고 「이미 닫힌 단계예요」다.
- 다음 단계는 예전처럼 그 할 일에서 이미 만든 단계가 있는지(`via.fromTodo`) 보고 만든다. 이 확인의 잠금은 서버 한 대 안에서만 듣는다(이 change 전부터). 낸 서버와 쓸기를 하는 서버가 같은 순간에 겹치면 두 번 만들 수 있어, 서버를 늘릴 때는 DB 의 잠금이나 유일 조건으로 바꿔야 한다.
- 이름은 지금 이름이 그대로일 때만 바꾸는 조건부 갱신이다(`nameInstance`). 이름 짓기의 동시 한도(서버마다 넷)도 그대로 적용된다.
- 더해진 읽기: 지도 건의 업무 화면을 열 때 갈래를 읽는 그래프 읽기 한 번. 글 규칙이 걸린 갈래면 모델 읽기가 할 일마다 서버마다 10분에 한 번, 낼 때 한 번 더(이 기억은 표시용이고 낼 때의 확인은 늘 새로 읽으므로 서버끼리 달라도 된다). 이름 짓기는 건마다 많아야 두 번 더 불린다(첫 단계를 낼 때, 시작 때의 것과 겹치면 한 번 더).

## 그림

### 구조

```mermaid
classDiagram
  class BoardView {
    <<view · 고침>>
    목록 찾기 ?q= · ?kind=
    ＋ 신규 → RequestSheet → 건 열기
    ‹ → backOf(query)
  }
  class RequestSheet {
    <<component · 고침>>
    정의의 양식 | 지도 첫 단계의 내용
  }
  class boardFrom {
    <<module · 고침>>
    backOf(query) → to · place
    withBack(to, back)
  }
  class MainView {
    <<view · 고침>>
    업무 화면의 단계 → 주소 step
  }
  class BoardColumnList {
    <<component · 고침>>
    읽은 보드와 함께 열을 바꿈
  }
  class WorkPanel {
    <<component · 고침>>
    갈래마다 단추 · 거부 까닭 · 단계 시작
  }
  class ChatColumn {
    <<component · 고침>>
    지난 단계의 로컬 실행 접기
  }
  class stepRuns {
    <<module · 새로 만듦>>
    stepRunPast(message, work)
  }
  class mapBoard {
    <<service · 고침>>
    canStart · startWhy · startForm
  }
  class work {
    <<service · 고침>>
    ways · 첫 단계의 값 · rejected
  }
  class mapengine {
    <<service · 고침>>
    decisionOf(todoId)
    submitPerson(decision)
    finishItem(by, decided)
    nextOf(decided)
    nameFromIntake()
  }
  class decision {
    <<module · 새로 만듦>>
    optionsOf(outs, par, texts, done)
    checkDecision(options, to, reason)
    decisionValues(decided)
  }
  class runmode {
    <<service · 고침>>
    decideStep(own)
  }
  class instanceName {
    <<service · 재사용>>
    nameInstance()
  }
  class pro_case_steps {
    <<table · 재사용>>
    act.by · act.decided · via.intake
  }
  class pro_po_cases {
    <<table · 재사용>>
    trigger.names · history 거부 줄
  }
  BoardView --> RequestSheet
  BoardView --> boardFrom
  MainView --> BoardColumnList
  MainView --> WorkPanel
  MainView --> ChatColumn
  ChatColumn --> stepRuns
  BoardView ..> mapBoard : GET /boards/map
  RequestSheet ..> mapengine : POST /ontology/cases (typed)
  WorkPanel ..> work : GET /work
  WorkPanel ..> mapengine : POST todos submit (decision)
  work --> mapengine : decisionOf
  mapengine --> decision
  mapengine --> runmode
  mapengine --> instanceName
  mapengine --> pro_case_steps
  mapengine --> pro_po_cases
```

### 흐름 — 결정이 갈림을 정한다

```mermaid
sequenceDiagram
  participant P as 윤가람(업무 화면)
  participant W as BFF work
  participant M as mapengine
  participant G as 회사 그래프
  participant D as DB
  P->>W: GET /work
  W->>M: decisionOf(할 일)
  M->>G: 지금 지도 → 「검토」에서 나가는 길
  M-->>W: 진행 · 구매 처리 / 진행 · 간이 처리 / 거부
  W-->>P: ways
  P->>M: 제출 decision {to: 간이 처리}
  M->>G: 길을 다시 읽어 확인
  alt 그사이 없어진 길 · 까닭 없는 거부
    M-->>P: 409 no_way · 400 reason (아무것도 내지 않음)
  else 있는 길
    M->>D: 한 문장 — 출력 · DONE · act.decided
    M->>D: act.decided 읽기 → nextOf → 「간이 처리」 만들기
    M-->>P: 다시 읽기 → 오른쪽 · 왼쪽 열이 「간이 처리」로
  end
  opt 적은 뒤 서버가 멈춤
    M->>D: sweepMap 이 같은 act.decided 로 이어 감
  end
```

### 흐름 — 신규에서 이름까지

```mermaid
sequenceDiagram
  participant P as 윤가람(보드)
  participant O as BFF ontology/cases
  participant M as mapengine
  participant N as completion 이름 짓기
  P->>O: 「＋ 신규」 내용 (typed)
  O->>M: startMapCase → 첫 단계(via.intake) 바로 열림
  M-->>N: 시작 문장으로 이름(기다리지 않음)
  O-->>P: instId → 업무 화면(출력에 내용이 채워짐)
  P->>M: 고쳐서 승인
  M-->>N: 첫 단계의 내용으로 이름
  alt 지금 이름이 이 서버가 넣은 이름
    N-->>M: 새 이름 → 화면이 다시 읽음
  else 사람이 붙인 이름
    M->>M: 부르지 않음
  end
```

### 배포

배포 변화 없음. SQL 없음 · 설정 없음. Lite 의 BFF 와 화면만 바뀐다.

## 시험

- 단위 `server/test/board-case-flow.test.js` CF-U-01~07 — 갈래의 단추 · 길 확인 · 사람이 고른 길이 앞섬 · 관문 · 되돌아갈 주소 · 로컬 실행 접기 · 첫 단계의 값.
- DB `server/test/board-case-flow.integration.test.js` CF-I-01~13 — 실제 DB · 그래프 대역 · 지도의 실제 경로. 이름 짓기와 Process GPT 엔진의 시작(CF-I-11)은 대역이 답한다.
- 화면 `e2e/tests/feature/process-board-case-flow.spec.js` F-PCF-01~08 — 자기 스택. PC 1280 · 휴대폰 390 · 밝게 · 어둡게 · 영어.
- 바꾼 앞 시험: MB-I-02(지도 보드의 `canStart`), F-PB-05(「시작하기」 · 건이 열림), F-PBM-01(「＋ 신규」 있음).

## 결과

- 달라진 것: 지도 프로세스의 보드에서 새 건을 넣고, 접수 내용을 고쳐 내고, 갈래를 골라 넘기고, 넘긴 건을 놓치지 않는다. 목록에서 이름으로 찾고 온 곳으로 돌아간다.
- 지켜볼 것: 운영에서 거부로 끝난 건의 수와 까닭, 접수 뒤 이름이 바뀌는 데 걸리는 시간, 이름 짓기 호출 수(건마다 한 번 늘어남).

## Risks / Trade-offs

- **결정 단추는 지도에서 바로 도는 건(엔진 「지도에서 바로」)에만 있다.** 제품의 기본 엔진은 「프로세스 정의로」이고, 그 엔진으로 시작한 지도 건과 등록된 정의의 건에는 없다. 양식의 고르기 칸은 예전처럼 단추가 된다.
- **인스턴스 화면 · Home 카드 · 채팅 카드 · A2UI 단계 화면에서 내면 예전처럼 엔진이 길을 고른다.** 결정 단추는 업무 화면에만 있다. 같은 단계를 어디서 내느냐에 따라 결정하는 이가 다르다.
- **단추의 이름은 구조에서 나온다.** 정의가 거부를 「반려 안내」 같은 단계로 그렸으면 그 길은 「진행 · 반려 안내」로 보이고, 끝으로 가는 「거부」가 따로 더해진다. 조건 글이 단추 아래에 보여 구별은 된다.
- **관문을 하나 줄였다.** 제안 단계에서 자기 단계가 이어지면 중간에 멈춰 볼 틈이 없다. 멈추기는 건 전체 화면에 그대로 있다.
- **Process GPT 엔진이 도는 건을 대화의 시작 문장으로 시작했으면 첫 단계에서 내용을 적어도 이름이 바뀌지 않는다**(D6). 결정 단추처럼 그 엔진을 고치는 change 에서 함께 푸는 것이 맞다.
- **예전에 시작한 건의 이름은 바뀌지 않는다.** 넣은 이름의 기록이 없기 때문이다. 되채우기는 범위 밖이다.

## 위임 판단(상식적인 추천안으로 정함 — 되돌리기 쉬움)

- 거부할 길이 정의에 없으면 「거부」를 더하고, 까닭을 받아 건을 끝낸다. 정의에 있는 끝으로 가는 「거부」도 까닭을 받는다(D3).
- 끝으로 가는 길이 가장 흔한 길이면 「마치기」라고 부른다(D3).
- 단계를 여는 단추의 이름을 업무 화면에서만 「단계 시작」으로 바꾼다(D3).
- 방금 낸 사람의 다음 단계와 「＋ 신규」로 시작한 사람의 첫 단계는 「단계 시작」을 묻지 않는다(D1 · D3 · PO 가 고를 것 2).
- 앞 단계의 로컬 실행은 탭으로 옮기지 않고 접는다(D7).

## PO 가 고를 것

1. **거부할 길이 정의에 없을 때**
   - (추천 · 지금) 「거부」를 더하고 까닭을 적어 건을 끝낸다. 장점: 모든 길이 앞으로만 가는 결정 단계에서도 거부할 수 있다(돌려보내기나 마치기가 있는 단계에는 더하지 않는다). 단점: 정의에 없는 끝이 생긴다.
   - 정의에 거부 길을 그린 단계에서만 보인다. 장점: 정의와 실행이 같다. 단점: 정의를 고치기 전에는 거부할 수 없다.
2. **방금 낸 사람의 다음 단계**
   - (추천 · 지금) 묻지 않고 연다. 장점: 한 번 덜 누른다. 단점: 자기 단계 사이에 멈춰 볼 틈이 없다.
   - 예전처럼 「단계 시작」을 묻는다. 장점: 제안 단계의 규칙이 하나다. 단점: 같은 사람에게 두 번 묻는다.
3. **Process GPT 엔진이 도는 건의 결정 단추**
   - (추천) 지금 범위로 내보내고, 따로 change 로 completion 이 고른 길을 받게 고친 뒤 단추를 붙인다. 장점: 「지도에서 바로」 도는 회사는 바로 쓰고, 나중에 모든 보드가 같아진다. 단점: 그때까지 기본 엔진의 건에는 거부가 없고, 다른 저장소의 엔진을 고치고 배포해야 한다.
   - 엔진까지 고친 뒤 함께 내보낸다. 장점: 처음부터 모든 건이 같다. 단점: 나머지 여섯 가지도 그만큼 늦어진다.
   - 지도 프로세스의 기본 엔진을 「지도에서 바로」로 바꾼다. 장점: 엔진을 고치지 않고 지도 건 모두에 단추가 생긴다. 단점: 실행 방식이 바뀌는 회사가 생기고, 등록된 정의의 건은 그대로다.
4. **다른 화면(인스턴스 화면 · Home · 채팅 카드)의 결정**
   - (추천) 결정 단계의 카드에서는 「업무 화면에서 결정」으로 보낸다(다음 change). 장점: 결정하는 자리가 하나다. 단점: 한 번 더 누른다.
   - 카드마다 같은 단추를 붙인다. 장점: 그 자리에서 끝난다. 단점: 카드 넷을 고치고 시험해야 한다.
