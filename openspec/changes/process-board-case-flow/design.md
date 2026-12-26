# ADR: 보드에서 건 하나를 시작에서 결정까지 — 「＋ 신규」 · 단계마다 만들어지는 입력 화면과 결정 단추 · 누가 할 수 있나 · 문서 초안 검토 · 에이전트가 하는 일

- 상태: 제안 · 2026-12-25 · change 번호 C-1225-05
- 결정 기록: 이 문서의 D1~D15. D1~D7 의 근거는 PO 화면 녹화 12-25 22:02(6분 25초, proposal 「## 요청」), D8~D15 의 근거는 PO 피드백 12-26 넷(record 「## 피드백」)
- 스펙: `openspec/specs/process-board` — 바뀜 10 · 더함 9, `openspec/specs/step-ui-a2ui` — 바뀜 5, `openspec/specs/instance-naming` — 바뀜 3, `openspec/specs/map-case-view` — 바뀜 1, `openspec/specs/edge-condition-run` — 바뀜 1
- 앞 change: `process-board-map-bpmn`(병합 · 운영 반영됨). 그 D2(지도 보드에 「＋ 신청」 없음)를 이 문서 D1 이, D4 의 「진행」 단추를 D3 이 바꾼다
- PR: uengine-oss/process-gpt-lite (가지 `feat/process-board-case-flow`)
- 통합 설계: [integrated-design.md](integrated-design.md) — change 셋이 함께 읽는 한 장(계약 I1 · I2 · I4). 이 문서의 D8~D15 는 그 가운데 이 change 의 몫을 구현한 그대로 적은 것이고, 다른 점은 「통합 설계와 다른 점」에 있다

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
- Process GPT 엔진(completion)을 고치기. 그 엔진이 이미 가진 식(`conditionFunction`)만 쓴다(D9).
- 업무 원장과 회사 예제 셋. 다른 두 change 의 몫이다(integrated-design 4 · 6절).
- 파워포인트 · 영상 초안을 쓰는 이. 자리(D11)만 만든다.
- Process GPT 엔진이 도는 건의 이름을 첫 단계 뒤에 다시 짓기(D6).
- Home 카드에 까닭을 받는 결정 단추 두기. 그 단계의 화면으로 연다.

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
| D8 | 칸과 결정 단추는 단계마다 만들어지는 A2UI 화면이 갖는다. 서버의 기본 화면이 먼저, 모델의 화면은 사람이 「바꾸기」를 누를 때. 업무 화면과 채팅 카드가 같은 부품 | 화면마다 손으로 만든 단추 · 모델을 기다리기 · 준비되면 저절로 바꾸기 |
| D9 | 단추의 목록은 서버가 정의에서 읽는다. 정의로 도는 건은 결정을 양식의 값으로, 길마다 식을 두어 엔진이 셈하게 한다. 가는 곳은 확실할 때만 말한다 | 모델이 단추를 정하기 · 엔진을 고치기 · 늘 가는 곳을 말하기 |
| D10 | 칸의 key 는 정의가 정한다. 정의가 적지 않은 칸의 값은 글(`result` · `extra`)로만 남는다 | 모델이 만든 key 를 저장해 굳히기 · 이름이 같으면 같은 항목으로 잇기 |
| D11 | 파일을 내는 단계는 초안이 편집기에 열린 채로 검토한다. 쓰는 이는 꼴마다 갈아 끼우고, 서버에 둔 파일을 낸다 | 단계 이름으로 문서 단계 알아보기 · 브라우저가 보낸 주소를 받기 |
| D12 | 행동마다 누가 할 수 있는지는 표 하나. 볼 때 셈해 단추를 끄고, 같은 표로 거절하고 설명한다. 길마다 역할로 좁힌다 | 화면에 권한을 저장하기 · 못 하는 단추를 감추기 · 맡지 않은 사람에게 넓히기 |
| D13 | 에이전트가 하는 동안 요약(모델, 안 되면 사실)과 접힌 활동 목록 | 새 채팅 화면 · 도구 호출 나열만 |
| D14 | 할 일의 내용과 활동 기록은 그 건을 볼 수 있는 사람이 읽고, 제출은 맡은 사람이 한다. 확인은 제출 함수 안에 있다 | 길마다 따로 확인하기 |
| D15 | 다시 시도는 건을 볼 수 있는 사람, 다시 진행은 참여한 사람과 관리자(그대로) | 맡은 사람만으로 좁히기 |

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
- 갈래를 읽지 못하면 `waysFailed` 를 주고 화면은 「다시 읽기」만 보인다. 조용히 「승인」으로 바꾸면 엔진이 길을 고른다. 프로세스가 지도에서 없어진 때(404)는 실패로 보지 않는다. 고를 갈래가 없으니 보통 단계로 낸다.
- 제출은 있는 길 `POST /api/todos/:id/submit` 에 `decision: {to, reason}` 만 더한다. 서버가 지금 지도에서 길을 다시 읽어 확인한다(없으면 409 `no_way`, 거부에 까닭이 없으면 400 `reason`).
- 고른 길은 낼 때 확인했으므로 `nextOf` 는 돌아가는 길까지 포함해 찾는다.
- `finishItem` 은 출력과 `pro_case_steps.act.decided` 를 **한 SQL 문**으로 적는다. 그 뒤 `advance` 가 그 줄을 읽어 `nextOf` 에 넘긴다. 낸 직후 서버가 멈춰도 쓸기(`sweepMap`)가 같은 줄을 읽어 고른 길로 간다(CF-I-09). 새 표 · 새 열은 없다. `act` 는 이미 있는 jsonb 열이다.
- **단계 시작과 결정을 가른다**: 업무 화면의 「진행」(잡아 둔 단계 열기)을 「단계 시작」으로 바꾸고 「결정은 그 단계에서 해요」를 보인다. 인스턴스 화면 · 회사 지도의 「진행」은 바꾸지 않는다.
- **방금 낸 사람의 다음 단계는 묻지 않는다**: `runmode.decideStep({own})`. 앞 단계를 낸 사람 = 건을 시작한 사람 = 다음 단계를 맡은 사람일 때만이다. 제안 단계의 관문은 「건의 주인이 단계마다 정한다」는 것인데, 그 주인이 방금 앞 단계를 내고 자기 단계로 온 것이므로 같은 사람에게 같은 것을 두 번 묻는 셈이다. 선택 단계 · 에이전트가 혼자 끝내는 단계 · 멈춘 건 · 남의 단계는 그대로 기다린다.
- **Process GPT 엔진이 도는 건**(등록된 정의 · 스냅샷 정의)의 결정은 D9 다. 이 절의 `decision.optionsOf` 를 스냅샷 정의를 만들 때도 쓴다.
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

### D8 단계의 화면 하나 — 기본 화면이 먼저, 맞춘 화면은 사람이 바꾼다

- `stepUi/index.js contextOf` 가 두 엔진의 단계를 한 모양으로 읽는다: 길(`ways.js`) · 항목(`fields.js`) · 양식. `plain.js` 가 그 자리에서 기본 화면(A2UI)을 만든다. 저장하지 않는다. 모델의 화면은 예전처럼 `pro_step_ui` 에 있다.
- 자기 양식이 있는 단계는 양식을 그대로 그리고, 화면은 안내와 단추만 만든다(`uiMode: 'form'`). 그런 단계의 길이 하나면 모델을 부르지 않는다.
- `StepScreen.vue` 하나를 업무 화면과 `TodoCard.vue` 가 함께 쓴다. 그래서 채팅에서 낸 것과 업무 화면에서 낸 것의 단추 · 확인 · 기록이 같다. 길이 하나인 단계의 단추만 자리에 따라 「승인」(업무 화면)과 「제출」(카드)이다.
- 맞춘 화면은 저절로 바뀌지 않는다. 적는 중에 칸이 움직이면 잃어버리기 때문이다. 바꿀 때 값은 key 로 옮긴다.
- 무엇으로 만들었는지(`basis`: 초안의 글 · 길 · 항목)가 달라지면 다시 만든다.
- **버린 길**: 준비될 때까지 기다리게 하기(모델이 늦거나 안 되면 일이 멈춘다) · 업무 화면에 손으로 만든 결정 단추를 따로 두기(카드와 달라진다).

### D9 단추의 목록은 정의에서, 가는 곳은 확실할 때만

| 건 | 길을 읽는 곳 | 고른 길이 가는 법 |
|---|---|---|
| 지도에서 바로 | `mapengine.decisionOf`(D3) | `act.decided` — 엔진이 그대로 따른다 |
| 스냅샷 정의 | 만들 때 `run.js contractOf` 가 갈림길의 사람 단계 양식에 `decision` · `decision_reason` 을, 나가는 길마다 `conditionFunction` 과 `way` 를 넣는다 | 양식의 값 — 엔진이 식을 셈한다 |
| 등록된 정의 | 양식의 고르기 칸 | 같다 |

- 스냅샷도 `unfold(…, {around: true})` 로 모든 길을 읽고 D3 의 `optionsOf` 를 그대로 쓴다. 꼭 하는 단계 앞에서도 「거부」의 길이 정의에 들어가고, 돌아가는 「진행」은 들어가지 않는다. 기본 길은 지도가 남기는 길 가운데서만 고른다.
- 스냅샷 건의 「거부」는 엔진이 받은 뒤 `run.keepRejected` 가 건의 기록과 결정 원장에 지도 건과 같은 줄을 적는다. 엔진이 건을 끝내면 건 훑기(`checkCases`)가 습관 질문 대신 「거부로 끝남」을 알린다. 적기 전에 서버가 멈추거나, 기록에 실패하거나, 엔진의 답이 60초를 넘기면 까닭은 단계의 산출물에만 남고 건은 그냥 끝난 건으로 보인다. 그 산출물이 원본이므로 뒤에 채울 수 있다.
- 「돌려보내기」는 스냅샷에서는 정의의 순서로 정한다. 건마다 지나온 단계를 정의가 알 수 없기 때문이다.
- 「사안에 따라 꼭」은 두 엔진이 다르다. 스냅샷은 시작할 때 한 번 만들고 같은 지도의 건들이 함께 쓰므로 건마다 규칙을 읽지 못한다. 꼭으로 다루는 것은 edge-condition-run 의 예전 규칙 그대로다.
- 스냅샷의 모양이 바뀌므로 스냅샷의 열쇠에 판(`decide3`)을 더한다. 돌던 건은 시작한 정의 그대로 돈다.
- `ways.takenBy` 는 보기마다 식을 셈해(`cond.js` — 엔진이 읽는 문법의 작은 부분만) 참인 길이 하나일 때만 가는 곳을 안다. 글 조건이 섞였거나, 다른 값도 읽거나, 순위가 같은 길이 둘 참이면 모른다고 한다. 건이 도는 정의의 판이 지금 정의와 다르게 갈리면(`sameSplits`) 역시 말하지 않는다.
- 낼 때 `handIn` 이 화면 · 길 · 까닭 · 역할을 모두 다시 본다. 기록은 `a2ui: {event, button, way: {kind, toId, toName}, at}`(계약 I1)이고, 화면을 다시 그릴 `surfaceId` · `sourceComponentId` · `form` 이 옆에 있다.
- **전제**: 엔진이 식을 모델보다 먼저 읽는다는 것은 그 저장소의 코드를 읽은 결론이다. 이 change 의 시험은 같은 규칙을 셈하는 대역 엔진(`e2e/lib/fakeCompletion.js`)으로 했다.

### D10 칸의 key 는 정의가 정한다

- `fields.js` 하나가 규칙이다(계약 I2). 양식 칸의 key, 아니면 `outputs[].key`, 없으면 `o_` + sha1(이름) 앞 8자. 쓸 수 없는 key(꼴이 틀리거나 `result` · `extra` 같은 자리)도 해시로 간다.
- 이름만 적은 남길 것(`['검토 결과']`)은 항목으로 보지 않는다. 종류도 key 도 정하지 않은 글이라, 항목으로 굳히면 모델이 단계에 맞는 칸을 만들 수 없다.
- `validate.js` 가 모델의 화면을 이 목록에 대고 본다. 빠진 key · 다른 key · 다른 종류 · 다른 보기는 까닭과 함께 한 번 돌려보내고, 또 틀리면 기본 화면이다.
- 낸 값은 정의의 종류로 남는다(숫자는 숫자). 정의가 적지 않은 칸은 `result` 와 `extra`(이름표: 값)다.

### D11 문서 단계 — 초안이 열린 채로

- `deliverable.js` 가 꼴 · 상태 · 여는 법을 셈한다. 쓰는 이는 `writers[꼴] = async ({todo, step, ask}) => ({url, name})` 이고 `registerWriter` 로 다른 모듈이 더한다(계약 I4). 워드는 있던 `ontology/stepdoc.js` 다.
- 편집기의 저장본은 단계의 초안에 있는 그 파일 자리에 든다. 낼 때 `withFile` 이 그 파일을 넣는다. 그 밖의 파일 값은 초안에 있던 것이거나 낸 사람이 올린 것(`uploadedBy` — 이 회사 저장소의 그 사람 폴더)만 받고, 아니면 400 이다. 채팅 카드의 파일 칸과 화면 없이 낸 값도 같은 문을 지난다.
- **쓰기는 서버의 요청 안에서 한다.** 모델 읽기가 120초까지 걸린다. 한 번에 하나는 할 일의 있는 칸 `lease_until` 을 조건부 갱신으로 잡아 지킨다(`writeDocument`). 잡힌 동안은 모든 서버와 화면이 「쓰는 중」으로 읽는다. 끝나면 풀고, 서버가 멈추면 5분 뒤 저절로 풀린다. 에이전트 작업자가 쓰는 중(`STARTED`)이거나 다시 쓰기를 기다리거나(`FB_REQUESTED`) 아직 집지 않은 단계는 건드리지 않는다. 화면 · 초안 쓰기 · 제출이 같은 판단(`docOfTodo`)을 쓴다.
  - 한계: 서버가 쓰는 중에 멈추면 그 초안은 없어지고 사람이 다시 눌러야 한다. 회사마다의 동시 쓰기 상한이 없다.
  - 늘리는 길: 쓰는 이의 약속(`writers`)은 요청을 모른다. 일거리 표와 임대를 가진 작업자(`pdfPageJobs.js` 와 같은 꼴 — 줄 · 상한 · 다시 잡기)로 옮기면 화면과 약속은 그대로다. 영상처럼 몇 분 걸리는 쓰는 이를 더하기 전에 옮겨야 한다(`company-process-examples`).
- 저장하지 않은 고침은 내기 전에 저장한다(`flush`). 저장하지 못하면 내지 않는다.
- 「최대화」는 같은 틀을 브라우저의 맨 위 층(popover)에 올린다. 편집기를 다시 읽지 않고, 단계가 어떤 상자 안에 그려져 있어도 창 전체를 쓴다.
- 「피드백 보내기」는 문서를 다시 쓰고, 대화창의 말은 칸을 채운다.

### D12 누가 할 수 있나

- `permits.js` 의 `RULES` 가 표이고, `explainMay`(보일 때)와 `allowed` · `whyNot`(막을 때)이 함께 읽는다. 제출은 표의 「맡은 사람」과 같은 `holds` 로, 볼 수 있는 사람의 행동은 건을 읽는 문(`canSeeInstance`)으로 막는다. `wayRoles.js` 가 길의 역할을 셈한다: 건을 시작할 때 고른 사람이 먼저, 없으면 회사의 역할 배정.
- 화면에는 `locked: [{surfaceId, componentId, action, why}]` 가 옆에 붙는다. 기본 화면과 맞춘 화면이 함께 오므로 `surfaceId` 로 가른다. `pro_step_ui` 에는 넣지 않는다. 화면은 단계에 하나고 보는 사람은 여럿이며 담당은 바뀐다.
- 꺼진 단추는 `aria-disabled` 다. 눌러서 까닭을 볼 수 있어야 하기 때문이다. 감추면 「왜 없지」를 물을 자리가 없다.
- 대화의 `who_can` 은 `agent.js` 에 도구 하나를 더하는 작은 변경이다. 건의 대화에서만 있다.
- 지도 길의 `roles` 는 그래프 간선의 속성으로 읽는다. 이를 고치는 화면은 없다.

### D13 에이전트가 하는 일

- `activity.js` 가 엔진의 `events` 를 읽는다. 새 저장이 없다. 요약은 서버 메모리에 할 일마다 하나(300개까지)이고, 부른 사람을 기다리게 하지 않는다.
- 도는 동안의 요약은 멈춘 뒤에는 보이지 않는다. 언어가 다르면 다시 만든다.
- `AgentActivity.vue` 의 목록을 `AgentActivityList.vue` 로 나눠 인스턴스 화면과 함께 쓴다.

### D14 할 일을 읽고 내는 규칙

- 읽기는 `processes.readableTodo` 하나다(인스턴스 화면의 `canSeeInstance`). `GET /todos/:id` · `/todos/:id/events` · `/work/todos/:id/activity` 가 쓴다.
- 제출은 `engine.submitTodo` 하나이고 맡은 사람 확인이 그 안에 있다. 부르는 곳을 모두 읽었다: 경로 · 보드의 일괄 처리 · Home 카드의 고르기 · 구매 브리프는 사람이고, 단계 규칙(`steprule.skipStep`)만 엔진이다. 엔진은 `behalf: {by, person, why}` 를 밝힌다.

### D15 다시 시도 · 다시 진행

- 다시 시도는 건을 볼 수 있는 사람, 다시 진행은 그 건에 참여한 사람 · 그 단계의 사람 · 관리자다. 이 change 전과 같다.

### 통합 설계와 다른 점

| 통합 설계 | 실제 | 까닭 |
|---|---|---|
| D12 표: 다시 진행도 건을 볼 수 있는 사람 | 참여한 사람 · 그 단계의 사람 · 관리자 | D15 「앞과 같게」가 뜻이고, 앞의 규칙이 이것이다 |
| `locked` 는 셋(`componentId · action · why`) | `surfaceId` 를 더함 | 기본 · 맞춘 화면이 함께 온다 |
| `a2ui` 는 넷 | `surfaceId` · `sourceComponentId` · `form` 을 더함 | 낸 화면을 읽기로 다시 그린다. 계약 I1 의 칸은 그대로다 |
| key 가 없으면 해시 | 쓸 수 없는 key 도 해시 | 화면의 자리(`/form/<key>`)와 겹치지 않게 |

## 재사용한 것(새로 만들지 않음)

- 시작: `processes/:id/start` · `ontology/cases` · `run.startCase` · `events.notStartable` · `projects.linkStarted` · `FormCard`.
- 결정: `mapengine.waysOut` · `nextOf` · `conditions.textConditions`(조건 글) · `submitTodo` · `sweepMap` · `runmode.decideStep`.
- 이름: `instanceName.nameInstance`(completion 의 이름 짓기 단계).
- 화면: `boardFrom.cardPage` · `BoardColumnList` · `WorkPanel` 의 단추 줄 · `LocalRunCard`.
- 단계의 화면: `stepUi` · `A2uiSurface` · `FormCard` · `pro_step_ui`. 문서: `OfficeEditorFrame` · `stepdoc.js` · 있는 파일 저장. 활동: `events` · `AgentActivity` 의 목록 · `stepRetry.failures`. 권한: `canSeeInstance` · `team.roleMap` · `bpm_proc_inst.role_bindings`.
- 새 모듈
  - 서버: `ontology/decision.js` · `stepUi/{ways,cond,plain,fields}.js` · `boards/{permits,wayRoles,deliverable,activity,whoCan}.js`.
  - 화면: `board/{stepRuns.js,StepScreen,StepDocument,StepActivity,PermitHelp}.vue` · `AgentActivityList.vue`(나눔).
  - 예제: `server/scripts/replyReviewDemo.mjs` — 「부품 문의 답변(가상)」. 워드 단계 · 모든 길에 식 · 역할로 좁힌 길 하나. 두 엔진에서 같다. 개발 · 시험용이고 제품이 부르지 않는다.

## 여러 사용자 · 여러 대일 때

- 새 상태는 공유 DB 의 이미 있는 jsonb 열 둘(`pro_case_steps.act` · `pro_po_cases.trigger`)에만 있다. 어느 서버가 받아도 같다.
- 같은 할 일을 두 사람이 함께 내면 `update … where status not in ('DONE','CANCELLED') returning` 이 하나만 받는다. 늦은 쪽의 결정은 적히지 않고 「이미 닫힌 단계예요」다. 이것은 지도에서 바로 도는 건이다.
- 정의로 도는 건은 엔진에 보내기 전에 할 일마다의 DB 잠금(`pg_try_advisory_xact_lock`)을 잡고 상태를 다시 읽는다(`engine.handOnce`). 엔진은 답하기 전에 할 일을 `SUBMITTED` 로 바꾸므로, 뒤에 온 쪽은 잠금에 걸리거나 닫힌 상태를 본다. 서버가 멈추면 연결과 함께 잠금이 풀린다. 상태를 미리 `SUBMITTED` 로 바꾸는 방법은 버렸다. 엔진이 낸 값 없이 집어 갈 수 있기 때문이다. 엔진의 답을 기다리는 동안 DB 연결을 하나 쓰므로 기다림에 60초의 한도를 둔다(`HAND_IN_MS`). 한도를 넘으면 내지 못했다고 말하고, 다시 낼 때 읽는 상태가 엔진이 받았는지를 말해 준다.
- 다음 단계는 예전처럼 그 할 일에서 이미 만든 단계가 있는지(`via.fromTodo`) 보고 만든다. 이 확인의 잠금은 서버 한 대 안에서만 듣는다(이 change 전부터). 낸 서버와 쓸기를 하는 서버가 같은 순간에 겹치면 두 번 만들 수 있어, 서버를 늘릴 때는 DB 의 잠금이나 유일 조건으로 바꿔야 한다.
- 단계의 화면은 할 일마다 한 줄이고 만드는 서버가 그 줄을 먼저 잡는다(예전 그대로). 기본 화면 · 권한 · 가는 곳은 볼 때마다 DB 에서 셈하므로 서버마다 같다.
- 활동 요약은 서버마다 따로다. 서버가 N 대면 할 일마다 30초에 많아야 N 번 부른다. 표시용이라 서로 달라도 된다. 회사 전체의 모델 사용량은 다른 모델 호출과 같은 문(`llm.js`)과 게이트웨이의 한도가 지킨다. 이 요약만의 회사별 상한은 없다.
- 문서의 저장본과 다시 쓴 초안은 할 일의 초안에 그 파일 자리만 바꿔 적는다. 두 사람이 함께 고치는 일은 없다(맡은 사람만 고친다). 같은 사람이 두 창에서 고치면 나중 저장이 남는다.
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

### 구조 — 단계의 화면(D8~D14)

```mermaid
classDiagram
  class WorkPanel { <<고침>> 부분을 놓는 틀 }
  class TodoCard { <<고침>> 채팅 · 인스턴스 화면의 카드 }
  class StepScreen { <<새로>> 기본 → 맞춘 화면 · 값 옮기기 · 까닭 }
  class A2uiSurface { <<고침>> locked · 눌림 알림 }
  class StepDocument { <<새로>> 상태 넷 · 편집기 · 최대화 }
  class StepActivity { <<새로>> 요약 + 접힌 목록 }
  class PermitHelp { <<새로>> 누가 할 수 있나요 }
  class stepUi { <<고침>> contextOf · viewFor · handIn }
  class ways { <<새로>> 길 · takeWay }
  class fields { <<새로>> 항목 · key }
  class wayRoles { <<새로>> may · locked · assertWay }
  class permits { <<새로>> RULES · explainMay · allowed · whyNot }
  class deliverable { <<새로>> 꼴 · writers }
  class activity { <<새로>> 사실 · 요약 }
  class submitTodo { <<고침>> 맡은 사람 · behalf }
  WorkPanel --> StepScreen
  WorkPanel --> StepDocument
  WorkPanel --> StepActivity
  WorkPanel --> PermitHelp
  TodoCard --> StepScreen
  TodoCard --> StepDocument
  StepScreen --> A2uiSurface
  StepScreen ..> submitTodo : POST submit (a2ui)
  StepActivity ..> activity
  StepDocument ..> deliverable
  submitTodo --> stepUi
  submitTodo --> wayRoles
  stepUi --> ways
  stepUi --> fields
  stepUi --> wayRoles
  stepUi --> deliverable
  wayRoles --> permits
```

### 흐름 — 문서를 고치고 길을 골라 낸다

```mermaid
sequenceDiagram
  participant P as 윤가람(업무 화면)
  participant B as BFF
  participant M as 모델
  participant E as 엔진(정의 | 지도)
  P->>B: GET /work
  B-->>P: 기본 화면 + 꺼질 단추 + 문서 상태
  B-)M: 맞춘 화면(기다리지 않음)
  P->>B: 「초안 쓰기」
  B-)M: 앞 단계 내용으로 워드
  M--)P: 편집기에 열림
  P->>B: 고친 사본 저장
  P->>P: 「바꾸기」 — 적은 값은 key 로 옮김
  P->>B: 단추 + 값
  B->>B: 맡은 사람 · 지금 있는 길 · 역할 · 까닭 · 화면의 key
  alt 거절
    B-->>P: 403 · 409 · 400 과 까닭
  else
    B->>E: 값 + 서버의 파일 + 누른 길
    E-->>P: 다음 단계
  end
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

배포 변화 없음. SQL 없음 · 설정 없음. Lite 의 BFF · 화면 · 스킬 프롬프트(`process-discovery/prompts/step-ui.md`)만 바뀐다.

## 시험

- 단위 `server/test/board-case-flow.test.js` CF-U-01~07 — 갈래의 단추 · 길 확인 · 사람이 고른 길이 앞섬 · 관문 · 되돌아갈 주소 · 로컬 실행 접기 · 첫 단계의 값.
- DB `server/test/board-case-flow.integration.test.js` CF-I-01~13 — 실제 DB · 그래프 대역 · 지도의 실제 경로. 이름 짓기와 Process GPT 엔진의 시작(CF-I-11)은 대역이 답한다.
- 화면 `e2e/tests/feature/process-board-case-flow.spec.js` F-PCF-01~08 — 자기 스택. PC 1280 · 휴대폰 390 · 밝게 · 어둡게 · 영어.
- 단위 `board-case-flow-fields.test.js` CF-K-01~09 — 항목과 key · 화면 검사 · 화면이 말한 길과 엔진이 셈한 길(파이썬 식의 셈과 견줌) · 꺼진 단추 · 꼴과 쓰는 이 · 활동의 사실.
- DB `board-case-flow-screen.integration.test.js` CF-A · S · D · P · W — 실제 경로와 DB, 예제를 두 엔진에서. 엔진(정의 쪽)과 모델은 대역.
- DB CF-I-14 — 스냅샷 정의의 결정 양식과 길마다의 식. CF-I-15 — 꼭 하는 단계 앞의 거부. CF-I-16 — 거부의 기록 · 원장 · 알림. CF-I-17 — 길의 역할을 바꾸면 새 스냅샷. CF-I-18 — 결정 단추는 보는 사람의 언어.
- 화면 `process-board-step-screen.spec.js` F-PSS-01~07, 고친 `step-ui-a2ui.spec.js` F-SU-01~05(자기 스택).
- 바꾼 앞 시험: MB-I-02(지도 보드의 `canStart`), F-PB-05(「시작하기」 · 건이 열림), F-PBM-01(「＋ 신규」 있음).

## 결과

- 달라진 것: 지도 프로세스의 보드에서 새 건을 넣고, 접수 내용을 고쳐 내고, 갈래를 골라 넘기고, 넘긴 건을 놓치지 않는다. 목록에서 이름으로 찾고 온 곳으로 돌아간다.
- 지켜볼 것: 운영에서 거부로 끝난 건의 수와 까닭, 접수 뒤 이름이 바뀌는 데 걸리는 시간, 이름 짓기 호출 수(건마다 한 번 늘어남).

## Risks / Trade-offs

- **정의로 도는 건은 엔진이 식을 모델보다 먼저 읽는다는 전제에 기댄다.** 대역으로만 시험했다. 실제 엔진이 다르게 읽으면 누른 단추와 다른 길로 갈 수 있다. 병합 전에 실제 엔진으로 확인해야 한다.
- **돌던 스냅샷 건에는 결정 단추가 없다.** 시작한 정의 그대로 돌기 때문이다. 새로 시작한 건부터 있다.
- **보기만 있고 식이 없는 등록된 정의**는 단추는 되지만 가는 곳을 말하지 않는다.
- **보는 동안 모델 호출이 든다.** 활동 요약은 할 일마다 서버마다 30초에 한 번까지다. 맞춘 화면은 단계마다 한두 번이고, 이제 정의로 도는 건의 사람 단계에도 만든다.
- **512px 열에서 워드 문서는 작게 보인다**(약 58%). 「최대화」로 크게 본다.
- **단추의 이름은 구조에서 나온다.** 정의가 거부를 「반려 안내」 같은 단계로 그렸으면 그 길은 「진행 · 반려 안내」로 보이고, 끝으로 가는 「거부」가 따로 더해진다. 조건 글이 단추 아래에 보여 구별은 된다.
- **관문을 하나 줄였다.** 제안 단계에서 자기 단계가 이어지면 중간에 멈춰 볼 틈이 없다. 멈추기는 건 전체 화면에 그대로 있다.
- **Process GPT 엔진이 도는 건을 대화의 시작 문장으로 시작했으면 첫 단계에서 내용을 적어도 이름이 바뀌지 않는다**(D6).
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
3. **갈래마다 권한**
   - (추천 · 지금) 단계를 맡은 사람 가운데서 역할로 좁히기만 한다. 장점: 두 엔진에서 같고 엔진을 고치지 않는다. 단점: 단계를 맡지 않은 팀장은 누르지 못한다.
   - 맡지 않은 사람에게도 넓힌다. 장점: 유연하다. 단점: Lite 가 남을 대신해 내야 해서 엔진의 기록과 실제가 달라진다.
4. **모델이 만든 칸**
   - (추천 · 지금) 정의가 적은 항목만 key 로 남고 나머지는 글로 남는다. 장점: 건마다 같은 key. 단점: 정의에 항목을 적어야 통계로 쓸 수 있다.
   - 처음 만든 칸을 단계마다 저장해 굳힌다. 장점: 정의를 고치지 않아도 항목이 쌓인다. 단점: 새 표가 필요하고 처음 만든 화면이 굳는다.
5. **활동 요약**
   - (추천 · 지금) 모델이 쓰고 안 되면 사실만. 장점: 처음 보는 사람이 읽을 수 있다. 단점: 보는 동안 모델 호출이 든다.
   - 사실만. 장점: 값이 들지 않는다. 단점: 무엇을 하는지 알기 어렵다.
6. **다시 시도할 수 있는 사람**
   - (추천 · 지금) 건을 볼 수 있는 사람. 장점: 멈춘 건을 관련된 누구나 푼다. 단점: 다른 단계를 맡은 사람도 에이전트를 다시 돌릴 수 있다.
   - 맡은 사람 · 관리자만. 장점: 비용을 쓰는 사람이 좁다. 단점: 풀 사람이 자리에 없으면 기다린다.
