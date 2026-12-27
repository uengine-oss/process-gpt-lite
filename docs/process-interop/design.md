# 시험 실행 · Classic ↔ Lite 상호 호환 — 설계

2026-11-30 · 브랜치 `docs/process-interop-design`(기준 `origin/main` dcb97c83, PR #161 정식 프로세스 탭 포함) · 설계만 작성(코드 · SQL은 아직 없음)

이 문서는 두 가지를 정한다.

- **A. 시험 실행**: 현재의 「걸어 보기」(모델 없이 경로만 따라가는 시뮬레이션)에 더해, 실제 에이전트를 실행하는 시험과 일별 시험 세트를 둔다.
- **B. 상호 호환 계약**: Classic(process-gpt)의 프로세스 정의와 Lite의 프로세스 지도를 활동 · 일 단위로 양방향 전환할 수 있게 한다.

읽는 순서: 1(이유) → 2(현재 기능과 코드에서 확인한 사실) → 3(시험 실행) → 4(호환 계약) → 5(단계) → 6(결정) → 7(위험).

## 1. 이유

사용자의 말(2026-11-30)을 그대로 옮긴다.

- 「지금 최근에 추가한 프로세스 시뮬레이션 기능 어떤 식으로 구현하는 거예요? 기존의 클래식의 프로세스 시뮬레이션은 실제 에이전트를 이용해서 동작도 했었고, 그리고 단위 시험도 수행을 했었거든.」
- 「기존 프로세스들을 마이그레이션을 할 때 우리 프로세스 지도 온톨로지로 이제 옮길 텐데, 그 동일한 행위를 하는 액티비티인 경우에는 거기로 같이 묶여져서 온톨로지로 만들어졌어야 할 거 아니야.」
- 「기존 클래식 프로세스 정의에 보면은 모든 그 완료 기준 체크 포인트, 그러니까 데피니션 오브 던이지, 그것도 들어있고 다 들어있거든. 그 형식, 그 어트리뷰트명 이런 걸 가능한 그대로 계승해서 프로세스 지도 온톨로지로 옮기는 것인지, 왜냐하면 그렇게 해야만 두 개가 상호 연동이 좀 용이할 거거든.」
- 「프로세스 클래식에서 라이트로 옮겨오는 회사들도 있고, 반대로 프로세스 GPT 라이트에서 이제 회사가 성장해서 프로세스 GPT 클래식으로 가는 경우도 있단 말이야. 그런 두 개가 용이하게 상호 호환될 수 있는 구조를 고민을 해놔야 돼. 특히 액티비티 단위, 태스크 단위에서는」
- 이 설계에 대해: 「직접해」 — 미정 사항은 위임받아 결정하고, 이유와 되돌리는 방법을 6장에 적는다.

같은 날 이어진 결정(6장의 「사용자 결정」 행의 근거):

- 「기존 클래식의 체크 포인트와 던의 자료 구조가 왜 얼만큼 다르냐? 그냥 하나로 가도 될 것 같은데. 지금 라이트의 던에 추가적인 게 있다면, 추가적인 개념이 떠 있다면 그거를 프로스 GPT 클래식에도 그냥 아예 반영을 해버리는, 체크 포인트에다 반영을 해버리면 돼.」
- 「양식 계승이라는 게 라이트에는 양식을 폼을 쓰지 않기 때문에 이거는 모르겠어, 네 맘대로 하고.」
- 「같은 일 판정하는 거는 뭐 하지마. 내가 볼 땐 같은 일은 없을 거야. 기존에 태스크를 재사용하는 기능이 있거든. 클래식에 보면은 태스크 아이디로 해가지고 재사용하는 그런 경우에만 같은 경우겠지.」
- 「그래, 나머지는 알아서 하고.」

설계 원칙(`openspec/config.yaml` · 저장소 규칙):

- 여러 사용자로 확장하기 위한 원칙(D-1129-07): 상태는 DB에 저장하고, 소유권은 임대로 관리한다. 상한에 도달하면 대기열에 넣고 알리며, 작업자를 기다리는 동안은 「준비 중」으로 표시한다.
- 의미를 정규식 · 낱말 목록으로 해석하지 않는다. 의미는 모델이 판단하고(0.7 미만은 사람에게 넘김), 이 문서에서 추가하는 규칙은 모두 id · 설정 값 같은 **식별 정보**에 관한 것이다.
- 시스템 프롬프트에 끼워 넣지 않는다. 시험이라는 사실과 준수 사항은 스킬과 일의 요청 글로 전달한다.
- 공개 저장소이므로 차단 장치를 우회하는 방법은 적지 않는다.

## 2. 현재 기능 (코드에서 확인)

### 2.1 Lite의 시뮬레이션 = 「걸어 보기」

- `POST /ontology/processes/:proc/simulate`. 읽기 작업을 모으는 부분과 순수 함수가 분리되어 있다(`server/lib/ontology/procbpmn.js` · `simulate.js`). 화면은 `OntoSimPanel.vue`다.
- 모델을 호출하거나 데이터를 쓰지 않으며, 상태를 유지하지 않는다. 엔진이 건을 펼칠 때와 같은 함수(펼치기 · 나갈 경로 · 경로 선택 · 관문 판단)를 사용해 한 건의 경로를 따라간다.
- 단계마다 레인 · 담당자 · 선택한 에이전트와 건너뛴 이유 · 템플릿 폴더 · 체크리스트 · 완료 기준 · 중단 지점을 보여 준다. 채택 전 점검 경고도 표시한다(담당자 없음 · 실행할 에이전트 없음 · 완료 기준 없음 등).
- 시험(SIM-01~12 · SE-01~05 · F-PO-27/28)은 **경로를 따라가는 판단**을 검증한다. 에이전트가 실제로 무엇을 만드는지는 검증하지 않는다.

### 2.2 Classic의 시뮬레이션과 단위 시험

Classic에는 실행 방식과 저장 형식이 각각 둘이다.

| | uEngine 모드 | ProcessGPT 모드 |
|---|---|---|
| 전체 실행 | `TestProcess.vue`: `start({processDefinitionId, simulation: true})` 로 실제 인스턴스를 열고, 단계마다 `putWorkItemComplete(taskId, value, isSimulate)` | `dryRun` · `startAndComplete` 는 빈 구현(`ProcessGPTBackend.ts`), `advanceToActivity` · `startFromActivity` 는 「지원되지 않습니다」 |
| 단위 시험 | 활동별 변수 세트를 다시 넣어 재생한다 | `UserTaskUnitTest.vue` · `ProcessUnitTestPanel.vue`: Given / When / Then을 한 건씩 실행한다 |
| 엔진 쪽 | 엔진(자바, 이 저장소 밖)이 시뮬레이션 표시를 받는다. 여기서는 화면이 전달하는 부분까지만 확인했다 | `services/completion/test_mode.py`: `POST /completion/test/initiate` · `/test/complete` · `/test/cleanup/{proc_inst_id}` |

ProcessGPT 모드의 단위 시험이 실제로 하는 일(`test_mode.py`):

- `initiate`: 인스턴스 행(`bpm_proc_inst`)을 하나 만든다. Given(`{활동 id: 그 활동의 양식 출력}`)을 **완료된 할 일 행**으로 미리 넣은 뒤, 대상 활동의 할 일 행을 TODO로 넣는다. 「ProcessGPT엔 전역 프로세스 변수가 없으므로 작업 출력이 곧 상태」.
- `complete`: 대상 할 일을 제출 상태로 바꾸고, **운영과 같은 폴링 서비스**가 다음 단계를 정할 때까지 기다린다. `active_activity_ids` · `passed_activity_ids` · `process_status` · `instance_count` · `timed_out`을 반환한다.
- `cleanup`: 해당 인스턴스의 `todolist` · `bpm_proc_inst` · `events` · `proc_inst_source` 행을 삭제한다.
- 시험 인스턴스라는 **표시는 없다**. 삭제하기 전까지는 일반 인스턴스와 같으며, 에이전트 활동이면 폴링 서비스가 곧바로 실제 에이전트에게 전달한다. 외부에 영향을 주는 동작을 막는 장치는 찾지 못했다.

저장(`unitTests/<정의 id>.unit`, `getRawDefinition` / `putRawDefinition`의 type `unit`) — 같은 경로에 두 형식이 쓰인다.

```jsonc
// (가) TestProcess.vue — 변수 세트. 키는 활동의 tracingTag
{ "<tracingTag>": [ { "id": "…", "name": "정상 건", "values": { "<칸>": "<값>" } } ] }

// (나) UserTaskUnitTest.vue — 단위 시험 케이스. 키는 활동 id(요소 id, 없으면 tracingTag)
{ "<activityId>": [ { "id": "…", "name": "…", "timeoutSec": 120,
    "given": { "<앞 활동 id>": { /* 해당 활동의 출력 */ } },
    "when":  { "parameterValues": { "<칸>": "<값>" } },
    "expected": { "activeActivityIds": [], "passedActivityIds": [], "processStatus": "", "instanceCount": 1 },
    "lastResult": { "status": "", "actual": {}, "mismatches": [], "timedOut": false, "ranAt": "" } } ] }
```

- ProcessGPT 모드에서 이 파일은 **브라우저 localStorage**(`processgpt_test_raw_definition_v1`)에 저장된다. 서버에는 없으므로 현재는 다른 사람 · 다른 기기 · Lite 서버가 읽을 수 없다(4.8 · 7장).

### 2.3 Classic → Lite 가져오기 (현재)

`server/lib/ontology/classic.js` · `editmap.js` · `taskdef.js`가 담당하며, 연결 정보는 `pro_def_links`(SQL 071)에 저장한다.

- 같은 일로 합치는 기준은 **이름이 같은지**뿐이다. 한 정의 안의 같은 이름(`merges` kind `same_name`)이나 회사 지도에 이미 있는 이름(`companyMerges`)을 기준으로 합친다. 가져올 때 모델을 호출하지 않는다.
- Lite의 일은 그래프의 `Task {key}`이며 **키가 곧 이름**이다(할 일 행의 `activity_name`, `pro_onto_labels.task`, 건의 단계 기록이 모두 이 문자열을 쓴다). `Task.name` 속성은 스키마에 있지만 화면과 엔진은 키를 이름으로 쓴다.
- 가져오는 항목: `name` · `role`, `agentMode` → `runner`와 레인 모드, `orchestration` → 레인의 에이전트 목록, `description`, `instruction` → 본문, `checkpoints` → `checkpoints`, `skills`, 출처(`classic` · `classic_activity`).
- 가져오지 않는 항목(`lossyOf`가 미리 보기에 표시한다): 양식(`tool: formHandler:<id>`), `inputData` / `outputData`와 프로세스 변수(`data`), 기한, 역할의 `resolutionRule` · `endpoint`, 조건식(`properties.conditionFunction`), 서브프로세스, 반복, 이벤트, 좌표.
- 정의 단위로 연결한다: `pro_def_links(proc_def_id → proc_key, def_hash, activity_map, lossy, state)`. `activity_map`은 활동 id → 일 이름의 대응 정보일 뿐이며, 활동별 지문은 없다.

### 2.4 Lite → Classic (현재)

`run.js`의 스냅샷이 유일한 경로다.

- Classic 형식의 `proc_def`를 `onto_<해시>`라는 id로 만든다. 활동 id는 일 키의 해시(`t_<10자>`), 이름은 일 키로 설정한다. `type: UserActivity`, `agentMode` · `orchestration`, `description`, `instruction`, `checkpoints`, 추가한 `done`, `skills`, `outputs`, `lane`을 포함한다.
- 칸 하나(「결과」 textarea)로 된 양식을 만들어 연결한다(`tool: formHandler:<pid>_<활동 id>_form`). 변수는 없고(`data: []`), `duration: 1`로 설정한다.
- process-gpt의 저장 코드(bridge의 save_contract)로 저장한다. **실행을 위한 산출물**이며, 편집 가능한 정의를 내보내는 기능은 아니다. 가져오기 목록에서는 `onto_`로 시작하는 정의를 제외한다.
- 「지도에서 바로」 엔진(`mapengine.js`)은 `proc_def`를 만들지 않고 단계마다 `todolist` 행을 직접 넣는다. 이때의 `activity_id`도 같은 해시(`t_<10자>`)다. 4.7의 이력 연결은 이를 바탕으로 한다.

### 2.5 완료 기준이 둘로 나뉜 부분

| | Classic | Lite |
|---|---|---|
| 자료 | 활동의 `checkpoints: string[]` 하나 | 일 정의 머리말의 `checkpoints`(체크리스트)와 `done`(완료 기준) 둘 |
| 사람 | 할 일 화면(`ui/Checkpoints.vue` · `apps/todolist/FormWorkItem.vue`)에서 **모두 체크해야** 제출할 수 있다 | 제출 화면이 `done`을 체크 목록으로 보여 주며, 빠진 항목이 있으면 한 번만 확인한다(서버는 `doneChecked`를 기록하기만 한다) |
| 에이전트 | 다음 단계를 정하는 프롬프트에 「checkpoints 를 만족하는지로 DONE / PENDING」이 적혀 있다. 그러나 규칙으로 판단하는 부분은 주석 처리되어 `checkpoints_ok = True`로 고정되어 있다(`polling_service/workitem_processor.py`). 에이전트 결과를 항목별로 판단해 사람에게 넘기는 경로는 찾지 못했다 | 단계가 끝날 때 모델이 `done`을 항목별로 판단한다(결과 글 · 만든 파일 · 로컬 CLI가 작업 폴더에 만든 파일까지). 충족하지 못한 항목이 있으면 단계를 끝내지 않고 해당 레인의 담당자에게 초안으로 넘긴다. `checkpoints`는 만든 파일이 있을 때만 따로 판단해 결과에 붙인다 |

가져오기는 Classic의 `checkpoints`를 Lite의 `checkpoints`에만 넣는다. 따라서 **가져온 단계에는 종료 시 확인할 기준이 없다**. 이 설계는 이 문제를 먼저 해결한다(4.1).

### 2.6 재사용할 기능

- 되돌릴 수 없는 단계의 관문(`runmode.js`): 일 정의의 `irreversible: true` · `sends: outside`와 해당 일의 기록을 기준으로 판단한다. 해당 단계에서는 외부로 보낼 내용을 먼저 초안으로 만들고 사람을 기다린다(`draftFirst` · `holdForSend`).
- 메일: 에이전트는 직접 보내지 않는다. 「보낼 메일」 카드로 만들며, 사람이 보내기를 눌러야 발송된다(`mailOut.js`). 회사의 메일 발송 도구는 Lite의 턴에서 숨겨져 있다(`agentMeta.js`의 `hidden_tools` · `hidden_tool_servers`).
- 브라우저 동작 관문(`browserApprovals.js`의 `CLASSES`): `payment` · `send` · `irreversible` 세 종류다. 종류는 낱말 목록이 아니라 판정 모델이 판단하며, 회사가 종류별로 묻기 · 자동 · 거절 정책을 정한다.
- 정책 결정의 시험 표시: `pro_policy_decisions.dry_run` — 통계는 이미 이 열을 기준으로 필터링한다.
- 작업 행의 임대: `pro_onto_jobs`(대기열 · 처리 중인 작업 · 생존 신호 · 소유자 · 인계, `classic.js`).

## 3. 시험 실행 (A)

### 3.1 두 가지 보기

시뮬레이션 패널 상단에 「걸어 보기 | 시험 실행」을 둔다.

| | 걸어 보기(현재) | 시험 실행(신규) |
|---|---|---|
| 확인 대상 | 경로와 판단 — 담당자 · 에이전트 · 중단 지점 | 실제 결과 — 에이전트가 만든 결과가 체크포인트를 충족하는지 |
| 모델 · 에이전트 | 없음 | 실제 에이전트(서버 · 시험자 컴퓨터의 CLI) |
| 저장 항목 | 없음 | 시험 건 · 시험 작업 폴더 · 결과 행(종료 후 정리) |
| 소요 시간 | 즉시 | 분 단위. 대기열에 들어갈 수 있다 |
| 사용자 | 로그인한 사람 | 관리자만 시작할 수 있고, 누구나 결과를 볼 수 있다 |

범위는 두 가지이며, Classic의 두 실행 방식에 각각 대응한다.

- **프로세스 시험**(`scope: process`): 시작 일부터 끝까지 한 건을 실행한다. Classic의 「전체 실행 + 변수 세트 재생」에 대응한다.
- **단계 시험**(`scope: step`): 앞 단계의 결과(Given)를 미리 넣고 한 단계만 실행한 뒤, 어느 단계로 진행했는지(Then) 확인한다. Classic의 Given / When / Then 단위 시험에 대응한다.

### 3.2 실행 방식

시험 건은 **「지도에서 바로」 엔진으로만** 실행한다. 회사가 「프로세스 정의로」 엔진을 사용해도 같다.

- 이유: 외부에 영향을 주는 동작을 막을 수 있는 경로는 Lite가 단계를 직접 넣고 Lite 작업자가 처리하는 경로뿐이다. 「프로세스 정의로」는 completion과 해당 에이전트가 처리한다. 2.2에서 확인했듯 이 경로에는 시험 표시나 차단 장치가 없다.
- 패널에 한 줄로 알린다: 「시험은 지도에서 바로 돌려요 — 회사의 엔진 설정과 다를 수 있어요」. 경로 판단(펼치기 · 갈림 · 합류)에는 두 엔진이 같은 함수를 쓴다.
- `proc_def` · `form_def`는 만들지 않는다.

단계별 동작:

- **에이전트 단계 · 초안 단계**: 현재의 단계 작업자가 처리한다. 관문 · 스킬 · 문서 단계 · 양식 채우기 · 체크포인트 판단은 실제 실행과 같다. 차이는 3.3의 차단 동작뿐이다.
- **사람 단계**: 누구의 할 일에도 올리지 않는다. 해당 일의 시험 세트 `values`로 채워 곧바로 완료한다. 세트가 없으면 해당 단계에서 시험을 멈추고(`needs_set`) 패널에서 값을 요청한다. 입력한 값은 「세트로 저장」할 수 있다(Classic의 변수 세트 저장과 같은 흐름).
- **초안 단계**: 에이전트의 초안을 체크포인트로 판단한다. 세트에 `values`가 있으면 그 값을 제출하고, 없으면 초안을 그대로 제출한다(결과에 「초안 그대로 냄」 표시).
- **갈림**: 실제 엔진과 같다(금액 조건 → 글 조건 해석 → 가장 흔한 경로). 세트의 `choices`가 경로를 지정했다면 우선 적용한다.
- **담당자 없음 · 실행할 에이전트 없음**: 실제 건처럼 사람에게 넘기지 않는다. 이유를 결과에 적고 세트의 값으로 이어 간다.

알림은 시험을 시작한 사람에게만 보낸다. 담당자의 Home 카드 · 대화 · 휴대폰에는 알림을 보내지 않는다.

### 3.3 회사 외부에 영향을 주는 동작 차단

시험 건의 단계는 아래 검사를 모두 거친다. 하나라도 차단 조건에 걸리면 해당 동작은 실행하지 않고 「나갈 뻔한 것」으로 결과에 남긴다.

| 계층 | 평소 | 시험 건에서 |
|---|---|---|
| 되돌릴 수 없는 단계의 관문 | 초안을 만들고 사람을 기다린다. `auto`로 설정한 단계는 바로 진행한다 | 정책이 `auto`여도 항상 초안까지만 만든다. 기다리지 않고 「보내지 않음」으로 완료한 뒤 다음 단계로 진행한다 |
| 메일 | 「보낼 메일」 카드 → 사람이 발송 | 카드를 만들지 않는다. 받는 사람 · 제목 · 본문 · 첨부 이름을 결과에 남긴다 |
| 에이전트의 도구 | 회사 MCP 도구 중 숨긴 도구만 제외한다 | **허용한 서버만** 제공한다. 기본적으로 회사 MCP 서버는 제공하지 않는다(읽기 · 작업 폴더 · 문서 만들기 같은 Lite 자체 도구만 제공). 관리자가 설정에서 「시험에서도 쓸 서버」를 고른다(`pro_test_settings.allowed_servers`) |
| 브라우저 | 세 종류에 정책대로 묻기 · 자동 · 거절을 적용한다 | 세 종류(`payment` · `send` · `irreversible`)를 모두 **거절**한다. 승인 카드는 띄우지 않는다. 지켜보는 사람 없이 실행할 때의 규칙(읽기만 · 자체 브라우저 사용)을 따른다 |
| 정책 결정 | 원장에 행을 기록한다 | `dry_run`으로만 기록한다 |
| 달력 · 메신저 · 텔레그램 · 약속 알림 | 실제로 발신한다 | 발신하지 않는다(Lite 자체 발신 경로에서 시험 건이면 건너뛴다) |

도구를 낱말로 필터링하지 않는다. 「밖으로 보내는 도구인가」를 이름으로 판단하지 않고, **서버 단위 허용 목록** 설정으로 정한다. 브라우저의 동작 종류는 이미 판정 모델이 판단한다.

**시험자 컴퓨터의 CLI.** 레인이 `local:*`를 선택하면 담당자가 아닌 **시험을 시작한 사람의 컴퓨터**에서 해당 CLI를 실행한다(시험 때문에 다른 사람의 컴퓨터를 깨우지 않는다). 시작할 때 「내 컴퓨터의 CLI 도 돌리기」를 선택한다(기본 켬, 연결된 컴퓨터가 있을 때만). 끄거나 컴퓨터가 없으면 목록의 서버 에이전트가 대신 실행한다. 서버 에이전트도 없으면 업무 에이전트가 대신하며, 결과에 「CLI 대신 돌림」으로 기록한다.

- 한계: 개인 컴퓨터의 CLI는 해당 사용자의 구독과 권한으로 실행된다. 서버는 해당 CLI의 네트워크나 사용자가 연결한 도구를 차단할 수 없다. 시험이라는 사실과 「밖으로 보내지 않는다」는 준수 사항은 `test-run` 스킬과 단계의 요청 글로 전달한다. 시작 전 확인 문구에 이 한계를 적는다(7장).

### 3.4 시험 세트

**저장 위치: 테이블 `pro_test_sets`.** 일 정의의 머리말이나 공유 폴더의 파일에 저장하지 않는다.

- 머리말에 저장하지 않는 이유: 일 정의 글의 지문이 스냅샷 키에 포함된다. 세트를 고칠 때마다 새 스냅샷이 생기고, 「정의가 바뀜」 판정에도 영향을 준다. 값이 길어지면 정의를 읽기도 어려워진다.
- 폴더의 파일에 저장하지 않는 이유: 모든 프로세스에 폴더가 있는 것은 아니며, 폴더 권한은 시험 권한과 다르다. 여러 서버가 같은 데이터를 읽으려면 결국 DB를 기준으로 삼아야 한다.
- 파일 **가져오기와 내보내기**는 계속 지원한다. Classic의 `.unit` 형식을 사용한다(아래).

```
pro_test_sets
  id uuid · tenant_id · proc_key · task_key            -- 프로세스에 속한 일의 세트(같은 일이 두 프로세스에 있으면 각각 저장)
  name text                                            -- 「정상 건」 「금액 큰 건」
  values jsonb                                         -- 해당 단계에 넣는 값 = Classic values / when.parameterValues
  given jsonb                                          -- {<앞 일 키>: <그 단계의 출력>} = Classic given
  expected jsonb                                       -- {next: [일 키], passed: [일 키], status, instances} = Classic expected
  choices jsonb                                        -- 갈림에서 선택할 경로(Lite 전용)
  request jsonb                                        -- 시작 일의 세트인 경우: 건의 요청(제목 · 내용 · 고객 · 금액)
  timeout_sec int · classic jsonb                      -- classic: 가져올 때의 원래 행(알 수 없는 키 보존) · {defId, activityId, setId}
  last jsonb                                           -- 마지막 결과 요약 = Classic lastResult
  by_user text · at timestamptz
  unique (tenant_id, proc_key, task_key, id)
```

**Classic `.unit`과의 1:1 대응** — 키는 `tracingTag`(또는 활동 id) ↔ 일 키로 대응하며, 4.4의 활동 연결(`pro_act_links`)을 기준으로 변환한다.

| Classic `.unit` | Lite `pro_test_sets` | 비고 |
|---|---|---|
| 최상위 키 `<tracingTag \| activityId>` | `task_key` | `pro_act_links`로 변환한다. 대응하는 키가 없으면 가져오지 않고 미리 보기에 알린다 |
| `id` · `name` | `id` · `name` | 그대로 유지한다. `id`가 uuid가 아니면 `classic.setId`에 저장하고 새 id를 만든다 |
| `values`(가) · `when.parameterValues`(나) | `values` | 칸 이름을 그대로 유지한다. 내보낼 때는 `given`이나 `expected`가 있으면 (나) 형식, 없으면 (가) 형식을 쓴다 |
| `given.<activityId>` | `given.<일 키>` | 활동 id ↔ 일 키 |
| `expected.activeActivityIds` · `passedActivityIds` | `expected.next` · `expected.passed` | 활동 id ↔ 일 키 |
| `expected.processStatus` · `instanceCount` | `expected.status` · `expected.instances` | 그대로 유지한다 |
| `timeoutSec` | `timeout_sec` | 그대로 유지한다 |
| `lastResult` | `last` | 다른 엔진의 결과이므로 가져올 때 비운다 |
| (없음) | `choices` · `request` | 내보낼 때 `_lite: {choices, request}`에 담는다. Classic은 알 수 없는 키를 읽지 않는다 |

경로:

```
GET  /ontology/processes/:proc/tests                  → { sets: [{ task, id, name, values, given, expected, last }], runs: [최근 실행] }
PUT  /ontology/processes/:proc/tests/:task/:id        (관리자) 세트 하나 저장        DELETE도 같은 경로
GET  /ontology/processes/:proc/tests.unit             → Classic .unit 형식의 JSON (활동 id는 pro_act_links 기준, 없으면 Lite가 내보낼 때 사용할 id)
POST /ontology/processes/:proc/tests/import           (관리자) body: .unit JSON · { plan: true }이면 미리 보기만
```

값에는 고객 이름 · 금액 같은 실제 자료가 들어갈 수 있다. 세트의 값은 관리자와 해당 프로세스의 담당자만 볼 수 있다. 다른 사람에게는 이름과 결과만 보인다.

### 3.5 결과

```
pro_test_runs
  id uuid · tenant_id · proc_key · scope ('process'|'step') · entry · target_task
  sets jsonb                   -- 사용한 세트 [{task, id}]
  status                       -- queued · preparing · running · needs_set · done · failed · cancelled · expired
  verdict                      -- pass · fail · partial(판단하지 못한 항목이 있음) · null
  map_hash text                -- 시험한 지도의 지문(일 정의 · 흐름 · 레인) — 지도가 바뀌면 「다시 돌려야 함」
  case_id uuid                 -- 시험 건(pro_po_cases)
  cost jsonb                   -- {usd, calls, unmeasured: [단계]} · limits jsonb {usd, minutes, steps}
  owner text · beat timestamptz  -- 임대(3.7)
  started_by · created_at · started_at · finished_at

pro_test_steps
  run_id · seq · task_key · kind ('agent'|'draft'|'person') · agent · stood_in jsonb(대신 실행한 대상과 이유)
  status                       -- done · short(체크포인트 미충족) · blocked · skipped · failed · timeout
  checkpoint_check jsonb       -- { met: [], unmet: [], notes: {항목: 근거} }  ← 4.1의 판단을 그대로 사용
  outputs jsonb                -- 결과 글의 앞부분 · 만든 파일 [{name, size, path}]
  effects jsonb                -- 차단한 동작 [{class, what, to?}] — 발송될 뻔한 메일 · 거절한 브라우저 동작
  expected jsonb               -- 단계 시험: { want, got, mismatches: [] }
  ms int · cost jsonb · at
```

판정:

- 단계: 체크포인트를 모두 충족하면 통과한다. 하나라도 충족하지 못하면 `short`로 판정한다. 모델이 판단하지 못한 항목은 미충족으로 본다(실제 실행과 같은 규칙).
- 단계 시험의 Then: `expected`와 실제 결과(다음에 열린 일 · 지나온 일 · 건의 상태)를 비교한다. Classic의 `compareExpected`와 같은 네 가지 항목을 비교한다.
- 실행: 모든 단계가 통과하고 Then이 일치하면 `pass`로 판정한다. 체크포인트가 없는 단계는 통과로 처리하되 「볼 기준 없음」으로 따로 집계한다.

**회귀.** `POST /ontology/processes/:proc/tests/run { sets: 'all' }`은 해당 프로세스의 세트를 모두 실행한다(프로세스 세트는 건 하나씩, 단계 세트는 단계 하나씩 순서대로 실행). 채택 전 점검에 경고 둘을 추가한다.

- `test_stale`: 마지막 통과 이후 지도가 바뀌었다(`map_hash`가 다름) — 「시험을 다시 돌려 주세요」.
- `test_failed`: 마지막 시험이 실패했다.

둘 다 다른 경고처럼 **채택을 막지 않는다**. 관리자가 확인하고 채택하면 이유를 결정 기록에 남긴다. 시험을 사용하지 않는 회사에 불편을 주지 않도록 세트가 하나도 없는 프로세스에는 경고를 표시하지 않는다.

### 3.6 시험 건의 표시 · 정리 · 통계 제외

**표시: `pro_po_cases.test_run uuid`** (비어 있으면 실제 건). 엔진 · 관문 · 작업자가 `pro_po_cases`에서 건을 읽으므로 별도 테이블을 두지 않는다. 시험 건이 같은 테이블에 있어야 **같은 코드가 실행되며**, 그래야 실제 동작을 시험할 수 있다.

공용 테이블(`todolist` · `bpm_proc_inst`)의 스키마는 수정하지 않는다. 해당 행은 실행 중에만 유지하고 종료 후 삭제한다(Classic의 `test/cleanup`과 같은 방식).

- 실행 중: 인스턴스 이름 앞에 「[시험] 」을 붙인다. 사람 단계의 할 일은 담당자를 비워 누구의 목록에도 표시되지 않게 한다. 작업자는 에이전트 행의 `agent_config.test = {run}`으로 시험임을 식별한다.
- 종료 직후(성공 · 실패 · 취소 · 만료 모두): 결과를 `pro_test_steps`로 옮긴 뒤 해당 건의 `todolist` · `bpm_proc_inst` · 단계 기록 행을 삭제한다.
- 7일 뒤: 시험 작업 폴더를 삭제한다(그전까지는 만든 파일을 열어 볼 수 있다). 30일 뒤: 시험 건 행과 단계 결과의 본문을 삭제하고 `pro_test_runs`의 요약만 남긴다.
- 어느 서버에서나 정리할 수 있다(조건부 UPDATE로 작업을 확보하며, 반복 실행해도 결과는 같다). 서버가 중단되어 남은 행은 다음 순회에서 정리한다.

제외 대상 — 건을 읽는 모든 질의에 같은 조건(`test_run is null`)을 사용한다.

| 위치 | 처리 방식 |
|---|---|
| 흐름 부하 · 보통 시간(`flowload`) | 시험 건을 집계하지 않는다 |
| 검토(고정 단계를 건너뛴 건) | 시험 건을 집계하지 않는다 |
| 인스턴스 목록 · 칸반 · Home | 실행 중에도 시험 건을 표시하지 않는다 |
| 프로세스 마이닝 · 병목 · 개선(`improve`) | 종료 후에는 인스턴스 행이 삭제되어 남지 않는다. 실행 중에도 읽히지 않도록 이름의 표시가 아니라 건의 `test_run`으로 필터링한다 |
| 지도 학습(옮기기 · 되감기의 사실, 습관 답변, 갈림 조건 사례) | 시험 건에서는 기록하지 않는다 |
| 결정 원장 | 단계의 결정은 기록하지 않는다. 「누가 언제 무엇을 시험했나」를 한 행만 기록한다(`ontology.test_run`) |
| 메일 작업 폴더 · 메일 흐름 · 약속 알림 | 시험 건을 대상에서 제외한다 |
| 모델 사용량 | 실제 비용이므로 회사 사용량에 포함한다. 실행별 사용량도 따로 보여 준다 |

### 3.7 상한 · 대기열 · 임대 (여러 서버)

- **프로세스마다 동시에 하나.** `pro_test_runs`의 부분 유일 색인 `(tenant_id, proc_key) where status in ('queued','preparing','running','needs_set')`을 사용한다. 이미 실행 중이면 409와 해당 실행의 id를 반환하고, 화면에 해당 실행을 보여 준다.
- **회사마다 동시에 둘**(설정 `pro_test_settings.max_running`, 기본 2), **한 사람이 대기열에 넣을 수 있는 실행은 다섯**이다. 상한을 넘으면 `queued`로 대기하며, 화면에 「앞에 N개 — 차례가 되면 시작해요」를 표시한다.
- **실행 하나의 상한**: 단계 60(걸어 보기의 `MAX_STEPS`와 같음) · 같은 일 3번 · 30분 · 비용 상한(기본값은 회사 설정이며, 시작할 때 낮출 수 있음). 단계 사이마다 확인한다. 초과하면 `expired`로 종료하고 진행 지점을 남긴다.
- **비용 측정**: 시험 건의 모델 호출에 실행 id 태그를 붙여 실행별로 합산한다. 개인 컴퓨터의 CLI는 사용자의 구독으로 실행되므로 비용을 측정할 수 없다. `cost.unmeasured`에 단계 이름을 남긴다.
- **임대**: 실행 제어(다음 단계 열기 · 세트 입력 · 상한 확인 · 정리)는 작업 행의 소유자가 담당한다. `owner` · `beat`(DB 시각, 30초마다)를 사용하며, 생존 신호가 120초 동안 없으면 어느 서버든 조건부 UPDATE로 인계받는다(Classic 가져오기 작업과 같은 방식). 인계받은 서버는 건의 상태(열린 할 일 · 완료된 단계)를 읽어 이어 간다. 단계 자체는 현재의 작업자들이 처리하므로 제어 서버가 중단되어도 실행 중인 단계는 완료된다.
- **「준비 중」**: 에이전트 작업자 · 브라우저 · 시험자 컴퓨터의 연결을 기다리는 동안은 `preparing` 상태다. 화면에 「준비 중 — 에이전트를 기다려요」를 표시한다.
- **현재 단일 서버 구성**: 실행 제어는 요청을 받은 BFF 안에서 수행한다(상태는 모두 행에 저장). 시험이 많아지면 이를 단계 작업자와 같은 작업 파드로 옮긴다. 행의 구조는 유지한다.
- **취소**: `POST …/tests/runs/:id/cancel`. 열린 단계를 닫고 정리한다. 실행 중이던 에이전트의 결과는 단계가 이미 닫혔으므로 저장하지 않는다(현재의 「옮기며 닫힌 단계」와 같다).

### 3.8 화면

시뮬레이션 패널(`OntoSimPanel.vue`) 상단에 「걸어 보기 | 시험 실행」을 둔다.

- **시험 실행 탭**
  - 상단: 범위(프로세스 · 이 단계만), 시작 일, 사용할 세트, 「내 컴퓨터의 CLI 도 돌리기」, 상한(비용 · 시간)을 표시한다. 「시험 실행」 버튼은 관리자에게만 표시한다.
  - 시작 전 확인: 「실제 에이전트가 돌아요. 메일 · 게시 · 결제는 나가지 않아요. 내 컴퓨터의 CLI 는 내 계정으로 돌아요.」
  - 실행 중: BPMN의 각 단계에 색을 표시하고(걸어 보기와 같은 표시), 옆에 단계 목록을 보여 준다. 목록에는 상태, 실행 주체, 체크포인트 n/m, 소요 시간을 표시한다. 대기열 · 준비 중 · 세트 필요 상태도 여기에 표시한다.
  - 단계 선택 시: 체크포인트 항목별 충족 여부와 근거, 만든 파일(시험 작업 폴더에서 열기), 「나갈 뻔한 것」(받는 사람 · 제목 · 본문), 대신 실행한 대상과 이유를 보여 준다.
  - 종료 후: 통과 · 실패, 비용 · 시간, 「지도가 바뀐 뒤 안 돌림」 표시, 「모든 세트 다시 돌리기」를 보여 준다.
- **단계 패널**(일 선택 시)의 「시험 세트」 접이식 영역: 해당 일의 세트 목록 · 마지막 결과 · 추가 · 수정, 「이 단계만 시험」을 제공한다.
- **조회자**(관리자 아님): 실행 목록과 결과(통과 여부 · 체크포인트 근거)를 볼 수 있다. 해당 프로세스의 담당자가 아니면 세트의 값과 「나갈 뻔한 것」의 본문을 숨긴다. 시작 · 취소 · 세트 수정 기능은 제공하지 않는다.
- **관리자**: 위 기능을 모두 제공하며, 설정 › 시스템 설정 › 시험 실행에서 동시 실행 수 · 비용 상한 · 시험에서 사용할 MCP 서버를 설정할 수 있다.
- 채택 패널: `test_stale` · `test_failed`를 다른 경고와 함께 표시한다.

경로(실행):

```
POST /ontology/processes/:proc/tests/run        (관리자) { scope, start?, task?, sets: [{task,id}] | 'all', localCli?, limits? }
                                                → { run, queued?, ahead? }   409: 해당 프로세스의 시험이 실행 중임 { run }
GET  /ontology/tests/runs/:id                   → 실행 + 단계 (값 · 본문은 권한에 따라 제공)
POST /ontology/tests/runs/:id/values            (관리자) needs_set 상태에서 값 입력 { task, values, saveAs? }
POST /ontology/tests/runs/:id/cancel            (관리자)
SSE  ontology { kind: 'test', run, step?, status }   — 시작한 사람과 해당 패널을 연 사람에게 전달
```

## 4. Classic ↔ Lite 호환 계약 (B)

### 4.1 체크포인트 통합 (사용자 결정)

**Classic의 `checkpoints`가 유일한 완료 기준 목록이다.** Lite의 `done`은 `checkpoints`로 합친다. 화면 이름은 「체크포인트(완료 기준)」으로 한다.

Lite의 변경 사항:

- **읽기**: 일 정의의 `checkpoints` 뒤에 기존 `done`을 이어 붙이고, 같은 문구는 순서를 유지하면서 하나로 합친다. 합친 목록을 해당 일의 체크포인트로 사용한다.
- **쓰기**: `checkpoints`만 쓴다. 정의를 저장할 때 머리말의 `done` 키를 제거한다. `PUT /ontology/tasks/:key/settings`는 한동안 `done`도 받되 `checkpoints`에 합쳐 저장한다(기존 화면 · 기존 데스크톱 앱 지원).
- **이관**: 기존 일 정의는 한 번의 작업으로 합친다(작업 행 하나, 반복 실행해도 같은 결과). 그래프의 `Task.done` 속성은 삭제하지 않고 더 이상 쓰지 않는다. 합친 목록이 20개를 넘을 수 있으므로 읽기는 40개까지 허용한다. 수정 시 상한은 20개로 유지하며, 초과한 일은 화면에서 「줄여 주세요」로 알리되 목록을 자르지 않는다.
- **에이전트 단계 종료 시**: 모델이 결과(글 · 만든 파일의 글 · 로컬 CLI가 작업 폴더에 만든 파일)를 체크포인트 항목별로 판단한다. 현재 `done`에 적용하는 판단과 같다. 충족하지 못한 항목이 있으면 단계를 끝내지 않고 **해당 레인의 담당자에게 초안으로** 넘긴다. 파일이 있을 때만 따로 수행하던 기존 체크리스트 판단도 여기에 통합한다.
- **사람 단계**: Classic처럼 **모두 체크해야 제출**할 수 있다(현재는 한 번만 확인한다). 화면에서 제출을 막고, 서버는 체크한 항목을 결과와 함께 기록한다. Classic도 화면에서 제출을 막는다. (2026-12-27 바뀜 — 낼 때 AI 가 먼저 확인하고, 모자라면 까닭을 본 뒤 그대로 낼 수도 있다. AI 가 답하지 못할 때만 모두 체크한다: change `start-fills-first-step`)
- **결과 형식**: `checkpointCheck: { met: string[], unmet: string[], notes: {항목: 근거} }`. 현재의 `doneCheck`와 `checkpoints: [{checkpoint, ok, note}]`를 이 형식으로 통합한다. 기존 결과를 읽을 때는 두 형식을 모두 인식한다. 사람이 체크한 항목은 `checkpointsChecked: string[]`로 기록한다.
- **실행 중인 건**: 시작할 때 고정한 활동(스냅샷 · 단계 기록)에 `done`이 따로 있으면 두 목록을 합쳐 판단한다. 실행 중에 기준이 사라지지 않도록 한다.
- **스냅샷**: 활동에 `checkpoints`만 쓴다(추가하던 `done`은 제거한다).
- **걸어 보기**: 단계의 `checklist`와 `done`을 `checkpoints` 하나로 합친다. 경고 `no_done`(「완료 기준 없는 단계」)은 「체크포인트 없는 단계」로 바꾼다(경고의 kind는 화면 · 시험과 함께 `no_checkpoints`로 바꾼다).

Classic에 추가할 내용 — 「체크 포인트에다 반영을 해버리면 돼」. 공용 저장소에 PR로 제출한다.

| 항목 | 위치(검토 대상) | 내용 |
|---|---|---|
| 에이전트 활동의 결과를 체크포인트로 판단 | completion `polling_service/workitem_processor.py` | 에이전트가 제출한 결과(`agentMode`가 complete인 할 일의 제출)를 다음 단계로 넘기기 전에 항목별로 판단한다. 현재 주석 처리된 규칙 판단 부분과 프롬프트의 「checkpoints 만족 여부로 DONE / PENDING」 문장을 이 판단으로 대체한다 |
| 미충족 시 사람에게 초안으로 전달 | 같은 곳 | 할 일을 완료하지 않고 초안 모드로 전환해 해당 역할의 사람에게 넘긴다. 결과에 `checkpointCheck`를 남긴다 |
| 초안에 항목별 근거 표시 | frontend `ui/Checkpoints.vue` · `apps/todolist/FormWorkItem.vue` | 항목 옆에 충족 여부와 근거를 표시한다. 사람은 현재처럼 모두 체크해야 제출할 수 있다 |
| 자료 구조 | completion `process_definition.py` | 변경하지 않는다. `checkpoints: List[str]`를 유지한다 |

- 두 제품은 판단 입력, 「판단 못 한 항목은 못 채운 것」 규칙, 결과 필드 이름(`checkpointCheck`)을 동일하게 사용한다.
- Classic의 에이전트 결과가 completion에 도달하는 경로(에이전트 SDK · 초안 상태 값)는 이 설계에서 끝까지 확인하지 못했다. PR 전에 해당 경로부터 확인한다(7장).
- Classic PR이 반영되기 전에도 왕복은 가능하다. 자료는 이미 같은 `checkpoints` 형식이며, 차이는 에이전트 단계의 **동작**뿐이다. 그동안 내보내기 미리 보기에 「Classic 에서는 에이전트 결과를 체크포인트로 보지 않아요」를 표시한다.

### 4.2 같은 일 = 같은 카탈로그 항목 (사용자 결정)

**이름이나 모델로 같은 일을 판정하지 않는다.** 두 활동이 같은 일인 경우는 Classic의 태스크 카탈로그에서 같은 항목을 가져다 쓴 경우뿐이다.

- Classic의 카탈로그: 테이블 `task_catalog`(`id` · `name` · `system_name` · `display_name` · `task_type` · `properties` · `tenant_id`). 항목을 정의에 배치하면 활동의 `properties`에 `_catalogId`와 `_systemName`이 들어간다(`BpmnUengine.vue`의 카탈로그에서 만들기, `SaveToCatalogDialog.vue`).

가져오기 규칙:

1. 활동에 `properties._catalogId`가 있으면 이를 식별 기준으로 삼는다. 같은 `_catalogId`를 가진 활동은 같은 정의 안에 있든 다른 정의에 있든 **Lite의 한 일**로 취급한다. 해당 카탈로그 항목과 이미 연결된 지도의 일이 있으면 그 일에 연결한다.
2. `_catalogId`가 없는 활동은 **각각 다른 일**이다. 같은 정의 안에 있거나 이름이 같아도 마찬가지다.
3. 회사 지도에 같은 이름의 일이 이미 있어도 합치지 않는다.

현재 구현에서 제거할 기능: 정의 안의 같은 이름 합치기(`same_name`), 회사 지도의 같은 이름과 합치기(`companyMerges`). 미리 보기의 「합쳐지는 일」에는 「카탈로그의 같은 항목」만 표시한다.

**일의 키.** Lite는 키로 일을 구별하고 그 키를 이름으로 표시한다(2.3). 서로 다른 활동이 같은 이름을 가질 수 있으므로 다음 규칙을 적용한다.

- 키는 **읽을 수 있고 중복되지 않는 문자열**로 만든다. 활동 이름이 지도에서 사용되지 않았다면 그대로 쓴다. 이미 사용 중이면 `이름 · 정의 이름`, 그래도 중복되면 `이름 · 정의 이름 (2)`를 쓴다.
- 활동의 원래 이름은 `Task.name`에 그대로 저장한다. 내보낼 때 활동의 `name`에는 키 대신 이 값을 쓴다. 화면은 한 프로세스 안에서는 `Task.name`을 표시하고, 이름이 중복될 수 있는 곳(회사 지도 전체 · 검색)에서만 키를 표시한다.
- 식별 정보는 키에 넣지 않고 아래 연결 테이블에 저장한다. 따라서 일 이름을 바꿔도(`rename_task`) 연결이 유지된다.
- 해시처럼 읽기 어려운 키로 바꾸지 않는 이유: 할 일 행의 이름 · 메일 라벨 · 건의 기록 · 대화의 글이 모두 키를 이름으로 쓴다. 이를 한꺼번에 바꾸면 이 설계의 범위를 넘어선다.

사람이 「이 둘은 같은 일」이라고 직접 합치는 기능(말로 고치기의 `merge_task`)은 유지한다. 자동 판정만 하지 않는다.

**카탈로그 ↔ 일 연결** — 테이블 `pro_task_catalog`:

```
pro_task_catalog
  tenant_id · catalog_id text        -- task_catalog.id
  task_key text                      -- 지도의 일
  system_name text                   -- _systemName
  catalog_hash text                  -- 연결 시점의 카탈로그 항목(properties) 지문
  origin ('classic'|'lite')          -- 연결이 시작된 쪽
  by_user · at
  primary key (tenant_id, catalog_id)      -- 항목 하나에 일 하나
  unique (tenant_id, task_key)             -- 일 하나에 항목 하나
```

- 일 정의의 머리말에 `catalog: <id>` 한 줄을 둔다(정의를 파일로 옮겨도 함께 전달되도록 한다). 기준은 테이블이다.
- 카탈로그 항목의 `properties`를 일 정의의 첫 초안으로 사용한다(활동 자체에 값이 있으면 그 값을 우선한다). 드물게 같은 항목의 두 활동이 서로 다른 `checkpoints`를 가지면 먼저 가져온 내용을 정의로 삼는다. 다른 내용은 미리 보기에 「같은 카탈로그 항목인데 내용이 달라요」로 알린다. 합집합으로 섞지 않는다.

**내보낼 때.**

- 카탈로그에 연결된 일은 활동의 `properties`에 `_catalogId` · `_systemName`을 쓴다.
- Lite에서 **둘 이상의 프로세스가 함께 쓰는 일**은 내보낼 때 카탈로그 항목으로 등록한다(`task_catalog`에 새 행을 만들고, `system_name`은 `Process GPT Lite`, `display_name`은 Classic의 규칙에 따라 `이름 [system_name]`으로 설정). 그렇지 않으면 「같은 일」이라는 정보가 Classic에서 사라진다. 미리 보기에 등록할 항목을 표시하며, 관리자가 제외할 수 있다.
- 한 프로세스만 사용하는 일은 등록하지 않는다(관리자가 선택하면 등록한다).

### 4.3 필드 대응

Classic의 속성 이름을 **그대로** 쓴다. Lite 일 정의의 머리말 키도 의미가 같으면 Classic 이름을 사용한다.

활동 ↔ 일:

| Classic 활동 | Lite 일 | → Lite | → Classic |
|---|---|---|---|
| `id` | 연결 테이블(`pro_act_links.activity_id`) | 그대로 저장한다 | 가져온 활동은 원래 id, Lite에서 생성한 활동은 `t_<일 키 해시>`(엔진이 사용하는 id)를 쓴다 |
| `name` | `Task.name` (키는 4.2) | 그대로 유지한다 | `Task.name` |
| `role` | `role` | 그대로 유지한다 | 그대로 유지한다 |
| `type` | (없음) | `UserActivity`가 아니면 원래 정의에 보존하고 미리 보기에 알린다 | 원래 값을 쓰고, 없으면 `UserActivity`를 쓴다 |
| `description` | 머리말 `description` | 그대로 유지한다 | 그대로 유지한다 |
| `instruction` | 본문 | 그대로 유지한다(4000자) | 본문 |
| `checkpoints` | 머리말 `checkpoints` | 그대로 유지한다 | 그대로 유지한다 — **왕복 후에도 같다** |
| `skills` | 머리말 `skills` | 그대로 유지한다 | 그대로 유지한다 |
| `agentMode` (none · draft · complete) | `runner` (person · draft · agent) | none→person · draft→draft · complete→agent | 역방향으로 변환한다 |
| `orchestration` · `agent` | 레인의 `agents[]` · 머리말 `agent` | 현재처럼 처리한다(레인 초안). 원래 값은 보존한다 | 레인의 첫 서버 에이전트를 `orchestration`에 넣는다. 로컬 CLI는 `_lite.agent`에 저장하고, `orchestration`에는 작업을 넘길 서버 에이전트를 넣는다 |
| `tool: formHandler:<id>` | 머리말 `tool` (4.5) | 참조만 그대로 유지한다 | 그대로 유지하며, 없으면 작은 양식을 만든다 |
| `inputData` · `outputData` | 머리말 `inputData` · `outputData` (4.6) | 그대로 유지한다(이름 목록) | 그대로 유지한다. Lite에서 생성한 일은 `outputData = outputs[].name`으로 설정한다 |
| `duration` | 머리말 `duration` | 그대로 유지한다(일수). Lite는 아직 기한으로 사용하지 않는다 | 그대로 유지하며, 없으면 1을 쓴다 |
| `attachedEvents` · `pythonCode` · `srcTrg` · 그 밖의 `properties` | 원래 정의에 보존 | 가져오지 않는다(미리 보기에 표시) | 해당 일이 바뀌지 않았다면 원래대로 내보낸다 |
| `properties._catalogId` · `_systemName` | `pro_task_catalog` · 머리말 `catalog` | 4.2 | 4.2 |
| (없음) | `outputs[]` (name · format · template) | — | `properties._lite.outputs` · `outputData` |
| (없음) | `lane: own` · `when_offline` · `wait_minutes` · `irreversible` · `sends` | — | `properties._lite`에 그대로 저장한다 |

Lite에만 있는 항목은 활동의 `properties._lite` 한 곳에 저장한다. Classic은 알 수 없는 키를 읽지 않으며(`properties`는 문자열로 보관된다), Lite로 돌아올 때 그대로 꺼낸다.

정의 ↔ 프로세스:

| Classic 정의 | Lite | → Lite | → Classic |
|---|---|---|---|
| `proc_def.id` · `name` · `description` | 프로세스 키(`said:<해시>`) · 이름 · 요약 | 현재처럼 처리한다 | 4.7 |
| `roles[]` (`name` · `endpoint` · `default` · `resolutionRule`) | 역할 · 설정의 담당자 | 이름만 가져오고 규칙은 보존한다 | 원래 값을 쓰고, 없으면 이름과 현재 담당자를 쓴다 |
| `sequences[]` (`source` · `target` · `condition` · `properties`) | NEXT 간선 · `cond` | 현재처럼 처리한다(금액으로 해석되면 금액 조건, 아니면 글 조건). 조건식은 보존한다 | 글 조건은 `condition`으로 내보낸다(Classic도 모델이 글 조건을 해석한다). 흐름이 바뀌지 않았다면 원래대로 내보낸다 |
| `gateways[]` | 갈림 · 나란히 | 현재처럼 처리한다(하나 선택 · 둘 나란히) | 스냅샷과 같은 규칙으로 만든다. 바뀌지 않았다면 원래대로 내보낸다 |
| `events[]` · `subProcesses[]` | (없음) | 가져오지 않고 보존한다 | 바뀌지 않았다면 원래대로 내보낸다. 바뀌었다면 손실되며 미리 보기에 알린다 |
| `data[]` | 4.6 | 보존하고 금액 변수를 표시한다 | 원래 값을 쓰고, 없으면 4.6을 따른다 |
| 그림의 위치 · `bpmn` | (없음) | 가져오지 않고 보존한다 | 바뀌지 않았다면 원래대로 내보내고, 바뀌었다면 다시 그린다 |

「보존」과 「원래대로」는 4.4의 **원래 정의 사본**을 바탕으로 한다.

### 4.4 활동 단위 연결과 원래 정의

`pro_def_links`에 열을 추가하고, 활동별 행을 저장할 테이블을 새로 만든다.

```
pro_def_links (추가할 열)
  origin text default 'classic'      -- 'classic'(가져온 정의) | 'lite'(Lite에서 내보낸 정의)
  base jsonb                         -- 연결 시점의 Classic 정의 사본(definition) — 내보낼 때의 바탕
  base_forms jsonb                   -- 연결 시점의 양식 요약 [{id, activity_id, fields_json의 칸 이름 · 종류}] (html은 저장하지 않음)
  lite_hash text                     -- 연결 시점의 Lite 프로세스 지문(일 정의 · 흐름 · 레인)
  flow_hash text                     -- 연결 시점의 흐름 지문
  exported_at timestamptz · exported_version text

pro_act_links (새 테이블)
  tenant_id · proc_def_id · activity_id        -- Classic 쪽 (tracingTag가 id와 다르면 tracing_tag에도 저장)
  proc_key · task_key                          -- Lite 쪽
  act_hash text                                -- 연결 시점의 Classic 활동 지문(가져오는 필드만)
  task_hash text                               -- 연결 시점의 Lite 일 정의 지문
  state ('linked'|'stale'|'removed') · at
  primary key (tenant_id, proc_def_id, activity_id)
  index (tenant_id, proc_key, task_key)
```

- 한 일에 여러 활동을 연결할 수 있다(카탈로그의 같은 항목). 한 활동은 한 일에만 연결한다.
- 기존 읽기 기능을 위해 `activity_map`도 계속 채우되, 기준은 `pro_act_links`로 삼는다.
- **다시 가져오기**: 활동별 `act_hash`를 비교해 바뀐 활동만 알린다. 「정의가 바뀜」 대신 「활동 3개가 바뀜」으로 표시한다. 그동안 Lite에서 일 정의를 수정했다면(`task_hash`가 다름) 덮어쓰지 않고 「양쪽에서 바뀜」으로 표시한다(관리자가 사용할 쪽을 선택한다).
- **내보내기**: 아래 4.7을 따른다.
- **시험 세트**: 이 테이블로 `.unit`의 키를 변환한다(3.4).
- `base`에는 정의 하나가 통째로 들어간다(보통 수십 KB). 정의마다 한 행이므로 감당할 수 있는 규모다. 이 사본 덕분에 Classic 쪽 정의가 나중에 수정되거나 삭제되어도 왕복할 수 있다.

### 4.5 양식 (위임 — 「네 맘대로 하고」)

**참조를 유지하고 가져오지 않은 내용을 알린다. 내보낼 때는 기존 양식을 다시 연결하거나 작은 양식을 만든다.**

- 가져올 때: 활동의 `tool: formHandler:<id>`를 일 정의 머리말의 `tool`에 그대로 저장한다. `form_def`는 읽기만 하고 복사하지 않는다. 칸의 이름과 종류만 요약해 `pro_def_links.base_forms`에 저장한다.
- Lite는 Classic의 양식 HTML을 표시하지 않는다. 사람 단계의 입력 화면은 현재처럼 Lite가 만든다. 미리 보기에는 현재처럼 「양식 칸 배치는 옮기지 않아요」를 표시한다.
- 칸 이름 요약은 두 곳에 사용한다. 시험 세트의 `values`가 어느 칸의 값인지 보여 주고, 이후 단계에서는 입력 화면이 해당 단계에서 받을 값의 이름으로 사용한다.
- 내보낼 때:
  - 일에 `tool: formHandler:<id>`가 있고 해당 `form_def` 행이 있으면 **그대로 연결한다**. 왕복 후에도 양식이 유지된다.
  - 없으면 작은 양식을 만든다. 산출물(`outputs`)마다 칸 하나(파일이면 파일 칸)와 「결과」 글 칸을 둔다. 현재 스냅샷이 만드는 방식과 같다.
- Lite의 「양식」(메일 첨부에서 찾은 회사의 문서 틀 — xlsx · docx · hwpx)은 Classic의 `form_def`와 다르다. 내보낼 때 `form_def`로 변환하지 않는다. 산출물의 틀 이름으로 `properties._lite.outputs[].template`에 담고, 미리 보기에 「회사 문서 틀은 Classic 양식이 되지 않아요」를 표시한다.

이유: Lite는 양식을 사용하지 않으므로 HTML을 가져와도 표시할 곳이 없다. 참조만 유지하면 손실 없이 왕복할 수 있다(원래 `form_def`는 그대로 남는다). 칸을 Lite의 산출물로 바꾸면 돌아갈 때 원래 양식과 어긋나는 두 번째 양식이 생긴다.

### 4.6 변수와 자료

Classic(ProcessGPT 모드)에는 전역 변수 값이 따로 없다. 「작업 출력이 곧 상태」다(2.2). Lite도 단계의 출력이 다음 단계의 입력이 된다. 따라서 옮길 값은 없으며, **이름**을 유지한다.

- `data[]`(`name` · `type` · `description` · `table` · `dataSource`): 원래 정의 사본에 보존한다. Lite는 읽지 않으며, 내보낼 때 그대로 사용한다.
- `inputData` · `outputData`(변수 이름 목록): 일 정의 머리말에 같은 이름의 키로 저장한다. Lite 엔진은 아직 사용하지 않지만 화면에 「받는 것 · 내는 것」으로 표시하고, 내보낼 때 그대로 전달한다.
- **금액**: Lite의 갈림은 건의 금액(`amount`)을 읽는다. 가져올 때 조건이 금액으로 해석되면 해당 조건이 가리키는 변수 이름을 `pro_def_links`의 `base` 옆에 `amount_var`로 기록한다. 내보낼 때 금액 조건에 해당 변수 이름을 쓴다. Lite에서 생성한 프로세스는 `data: [{ name: '금액', type: 'Number' }]`를 만들고 조건을 글로 쓴다.
- **조건식**(`properties.conditionFunction`): Lite는 실행하지 않고 보존한다. 해당 갈림이 Lite에서 바뀌지 않았다면 원래대로 내보낸다. 바뀌었다면 글 조건으로 내보내고, 미리 보기에 「조건식 1개가 글 조건이 돼요」를 표시한다.
- 건의 요청(제목 · 내용 · 고객 · 보낸 사람): 스냅샷의 「요청 접수」 활동이 출력하던 값이다. 내보낸 정의에는 해당 활동을 넣지 않는다(Lite에서 생성한 프로세스는 첫 일이 시작 활동이다).

### 4.7 Lite → Classic 내보내기

편집 가능한 일반 `proc_def`로 내보낸다. `onto_` 스냅샷과는 별도 경로다.

```
POST /ontology/processes/:proc/classic/plan     → { target: { id, name, isNew, version }, activities: [{ task, activityId, state: 'same'|'changed'|'new'|'removed' }],
                                                    flow: 'kept'|'rebuilt', catalog: [{ task, catalogId?, create? }], forms: [{ task, formId, state: 'kept'|'made' }],
                                                    lossy: [{ kind, at, text }], conflict?: { classicChangedAt }, tests: n }
POST /ontology/processes/:proc/classic/apply    (관리자) { catalog?: [등록할 일], onConflict?: 'new' } → { job }
```

**id.**

- 가져온 프로세스(`origin: classic`): 원래 `proc_def.id`의 새 **버전**으로 내보낸다.
- Lite에서 생성한 프로세스: `lite_<해시(회사 · 프로세스 키)>`를 쓴다. 다시 내보내도 같은 id의 새 버전으로 저장한다. 연결 행은 `origin: lite`로 설정한다. 가져오기 목록에는 「이미 이어짐」으로 표시해 다시 가져오지 않도록 한다.

**생성 방식 — 바탕 + 변경 사항.**

- 바탕이 있으면(`base`): 일별 `task_hash`를 확인한다. 바뀌지 않은 일은 바탕의 활동을 **글자 그대로** 내보낸다. 바뀐 일은 바탕의 활동에 4.3의 필드만 덮어쓰고, 알 수 없는 필드는 유지한다. 새 일은 새 활동으로 만들고, 삭제된 일의 활동은 제외한다.
- 흐름: `flow_hash`가 같으면 바탕의 `sequences` · `gateways` · `events` · 위치를 그대로 유지한다. 다르면 Lite의 흐름에서 다시 만든다(스냅샷과 같은 규칙을 쓰되, θ로 필터링하지 않고 다듬은 흐름 전체를 사용하며 「요청 접수」는 제외). 이때 이벤트 · 조건식 · 깊은 갈림 · 위치가 손실되며, 미리 보기에서 각각 알린다.
- 바탕이 없으면: 모두 새로 만든다.

**저장.**

- process-gpt 자체 저장 코드(bridge)를 사용한다. 현재 스냅샷이 사용하는 경로이며, Lite가 `proc_def`에 직접 SQL을 실행하지 않는다.
- 저장만 하고 배포 버전(`prod_version`)은 변경하지 않는다. 사람이 Classic에서 열어 보고 배포한다.
- 버전: Classic의 버전 테이블(`proc_def_version`)에 한 행을 추가하며, 메시지는 「Process GPT Lite 에서 내보냄 — <프로세스 이름>」으로 한다.
- **충돌**: 가져온 뒤 Classic의 정의가 바뀌었다면(`def_hash`가 현재 정의와 다름) 덮어쓰지 않는다. 미리 보기에서 알리고, 관리자가 「새 정의로」(`<원래 id>_lite`)를 선택하거나 먼저 다시 가져오도록 한다.
- 카탈로그(4.2) · 양식(4.5) · 시험 세트(`unitTests/<id>.unit` — 3.4, 서버 저장이 생긴 뒤)도 함께 저장한다.
- 작업은 `pro_onto_jobs`의 한 행(kind `classic_export`)으로 관리한다. 회사마다 동시에 하나만 실행하며, 임대 방식은 가져오기와 같다.

**손실 항목**(미리 보기의 `lossy`):

- 지도가 학습한 정보 — 경로의 확률 · θ · 건수 · 반감기, 관찰 · 제안 · 자동 단계. Classic 정의에는 대응하는 항목이 없으므로 `properties._lite`에 요약만 담는다.
- 레인의 에이전트 순서 · 「못 쓸 때」 · 템플릿 폴더 — `_lite`에 담는다. Classic은 활동마다 에이전트 하나를 사용한다.
- 담당자 컴퓨터의 CLI — Classic에는 없다. 작업을 넘길 서버 에이전트로 내보내고, 원래 값은 `_lite.agent`에 저장한다.
- 회사 문서 틀(양식) — 4.5를 따른다.
- 단계 규칙 · 간선 설정(필수 · 선택) · 되돌릴 수 없는 단계의 정책 — `_lite`에 담는다.

**「졸업」하는 회사의 이력.**

- 완료된 건과 해당 할 일 행은 수정하지 않는다. Lite와 Classic이 같은 DB를 사용하므로 Classic의 인스턴스 목록에 그대로 보인다(현재처럼 정의 없는 인스턴스로 표시된다).
- Lite에서 생성한 프로세스의 활동 id는 엔진이 할 일 행에 기록한 id와 **같다**(`t_<일 키 해시>`). 따라서 인스턴스의 `proc_def_id`만 채우면 기존 건을 내보낸 정의의 그림에 표시할 수 있다. 이 값을 채우는 운영 SQL 파일을 별도로 제공한다(관리자가 실행하며, 기본적으로 실행하지 않음). 5장 P4에 해당한다.
- 가져온 프로세스는 활동 id가 원래 값으로 돌아가므로 Lite에서 실행한 건의 할 일(`t_…`)과 맞지 않는다. 값을 채우는 SQL이 `pro_act_links`를 사용해 `activity_id`도 함께 변경한다. 같은 파일의 둘째 부분이며, 이 역시 선택한 경우에만 실행한다.
- 지도 자체(메일에서 학습한 경로 · 기록)는 Lite에 남는다. Classic으로 옮긴 뒤에도 Lite를 읽기 전용으로 열어 볼 수 있다.

### 4.8 왕복 시험

**Classic → Lite → Classic** (정의 하나를 가져온 뒤 수정하지 않고 내보낸다)

- R1. 활동 수와 id가 같다. 이름이 같은 두 활동(카탈로그 아님)이 별개로 유지된다.
- R2. 활동별 `name` · `role` · `description` · `instruction` · `checkpoints` · `skills` · `agentMode` · `tool` · `inputData` · `outputData` · `duration` · `properties`가 글자 그대로 같다.
- R3. `_catalogId`가 같은 두 활동은 Lite에서 한 일이 된다. 내보내면 다시 두 활동이 되며, 둘 다 해당 `_catalogId`를 가진다.
- R4. 흐름을 수정하지 않았다면 `sequences` · `gateways` · `events` · `data` · `roles`가 같다.
- R5. `form_def` 행이 늘지 않는다.
- R6. 정의의 의미 지문(`def_hash`)이 가져오기 전과 같다. 이를 통해 위 항목을 한 번에 확인한다.
- R7. Lite에서 일 하나의 체크포인트를 수정한 뒤 내보내면 해당 활동의 `checkpoints`만 달라지고, 다른 활동은 글자 그대로 유지된다.
- R8. Lite에서 단계를 하나 추가한 뒤 내보내면 흐름이 다시 생성되며, 미리 보기의 손실 목록이 실제 손실 항목과 같다.

**Lite → Classic → Lite** (Lite에서 생성한 프로세스를 내보낸 뒤 새 회사 지도에 가져온다)

- R9. 일의 수 · 이름 · 역할 · 본문 · `checkpoints` · `skills` · `runner`가 같다.
- R10. `_lite`에 담은 항목(산출물 · 레인 · CLI · 규칙)이 그대로 돌아온다.
- R11. 흐름(간선 · 갈림의 글 조건 · 금액 조건 · 나란히)이 같다. 확률 · θ는 돌아오지 않는다(손실 목록에 포함된다).
- R12. 두 프로세스가 함께 쓰던 일은 카탈로그 항목을 거쳐 다시 한 일이 된다.
- R13. 같은 회사에서 내보낸 정의는 가져오기 목록에 「이미 이어짐」으로 표시되며 다시 가져오지 않는다.

**체크포인트**

- R14. `done`과 `checkpoints`가 따로 있는 기존 일 정의를 읽으면 합친 목록을 반환한다. 저장하면 `checkpoints`만 남으며, 두 번 저장해도 결과는 같다.
- R15. 에이전트 결과가 체크포인트 하나라도 충족하지 못하면 단계가 끝나지 않고 레인의 담당자에게 초안으로 전달된다(가져온 단계에도 적용 — 2.5의 문제).
- R16. 사람 단계는 모두 체크하기 전에는 제출할 수 없다. (2026-12-27 바뀜 — 낼 때 AI 가 먼저 확인하고, 모자라면 까닭을 본 뒤 그대로 낼 수도 있다. AI 가 답하지 못할 때만 모두 체크한다: change `start-fills-first-step`)

**시험 세트**

- R17. `.unit`의 두 형식(가 · 나)을 가져온 뒤 내보내면 키 · `id` · `name` · 값 · `given` · `expected`가 같다.

시험은 실제 DB에서 실행한다(HTTP E2E). Classic 쪽 불변식(R1~R8)은 process-gpt의 정의 모델(`process_definition.py`)로 내보낸 정의를 읽는 것까지 검증한다. 「Classic 이 읽을 수 있다」가 계약이다.

## 5. 단계

| 단계 | 산출물 | 시험 | 운영 SQL(파일만 제공 — 사람이 실행) |
|---|---|---|---|
| **P0 체크포인트 통합** | 읽을 때 목록 통합 · 쓰기 형식 통일 · 기존 정의 통합 작업 · 종료 시 판단 통합 · 사람 단계 전체 체크 · 스냅샷 · 걸어 보기 경고 · 화면 이름 · `contracts.md` 수정 | R14~R16, 수정 대상: SIM · SE · F-PO의 완료 기준 시나리오 | 없음(그래프 속성은 유지한다) |
| **P1 같은 일 = 카탈로그** | 이름 기준 병합 제거 · 키 규칙 · `Task.name` 표시 · `pro_task_catalog` · `pro_act_links` · `pro_def_links` 열 · 원래 정의 사본 · 활동 단위 「바뀜」 표시 | R1 · R3의 가져오기 부분, 수정 대상: CL-* (병합 시나리오) | 072: 테이블 둘 + 열 |
| **P2 필드 계승** | 머리말에 `tool` · `inputData` · `outputData` · `duration` 추가 · 양식 칸 요약 · 금액 변수 표시 · 미리 보기 문구 | R2의 가져오기 부분 | 없음(072에 포함) |
| **P3 내보내기** | plan · apply · 바탕과 변경 사항 반영 · 버전 · 충돌 · 카탈로그 등록 · 작은 양식 | R1~R13 | 073: `pro_onto_jobs`의 내보내기 작업 색인 |
| **P4 졸업 이력** | 기존 건의 `proc_def_id` · `activity_id`를 채우는 SQL과 되돌리는 SQL | 사본 DB에서 채우기 → 되돌리기 → 동일 여부 확인 | 074(선택한 경우에만) |
| **P5 시험 세트** | `pro_test_sets` · 경로 · 단계 패널의 접이식 영역 · `.unit` 가져오기 / 내보내기 | R17 | 075: `pro_test_sets` |
| **P6 시험 실행** | `pro_test_runs` · `pro_test_steps` · `pro_po_cases.test_run` · 실행 제어 · 다섯 계층의 차단 · 정리 · 제외 처리 · 패널 탭 | 3장의 모든 항목 — 특히 「나가지 않는다」(메일 · 브라우저 세 종류 · MCP 서버), 「통계에 안 들어간다」, 서버 중단 시 인계, 대기열 · 준비 중 | 076: 테이블 둘 + 열 + 색인 |
| **P7 회귀와 채택** | 전체 재실행 · `test_stale` · `test_failed` · 설정 화면 | 지도를 수정하면 stale, 다시 실행하면 해제 | 없음 |
| **Classic PR** (P0와 병행) | completion: 에이전트 결과의 체크포인트 판단 · 초안 전환 / frontend: 항목별 근거 / (P5와 병행) `.unit` 서버 저장 | process-gpt 쪽 단위 시험 · R15의 Classic 버전 | process-gpt 쪽에서 정한다 |

순서를 정한 이유:

- P0를 먼저 진행한다. 가져온 단계에 종료 시 확인할 기준이 없는 문제가 현재 운영에 존재하며, 이후 작업(내보내기 · 시험 판정)은 모두 하나의 목록을 전제로 한다.
- P1~P3은 호환 기능, P5~P7은 시험 기능이다. 두 기능은 `pro_act_links`에서만 연결된다(세트의 키 변환). 따라서 P1 이후에는 두 갈래로 나누어 진행할 수 있다.
- P6의 규모와 위험이 가장 크다. 서버 에이전트만 → 브라우저 → 시험자 컴퓨터의 CLI 순서로 나누어 제공한다.

각 단계는 저장소 방식에 따라 스펙(`openspec/specs/process-interop`, 시나리오와 E2E 증거) · 회귀 시험 · 결정 기록과 함께 제공한다.

## 6. 결정

「사용자」는 사용자가 직접 내린 결정이며, 「위임」은 「직접해」 · 「나머지는 알아서 하고」에 따라 정한 사항이다. 위임받아 정한 사항은 모두 되돌릴 수 있다.

| # | 질문 | 결정 | 결정 주체 | 이유 | 되돌리는 방법 |
|---|---|---|---|---|---|
| PI-01 | Classic `checkpoints`와 Lite `done` · `checkpoints` | `checkpoints` 하나로 통합한다. Lite의 `done`을 합친다 | 사용자 — 「그냥 하나로 가도 될 것 같은데」 | — | — |
| PI-02 | Lite의 `done`에만 있던 동작(종료 시 판단 · 미충족 시 초안 전환) | `checkpoints`로 옮기고 Classic에도 적용한다 | 사용자 — 「체크 포인트에다 반영을 해버리면 돼」 | — | — |
| PI-03 | 같은 일 판정 | 이름 · 모델로 판정하지 않는다. 같은 카탈로그 항목(`_catalogId`)만 같은 일로 본다 | 사용자 — 「같은 일 판정하는 거는 뭐 하지마 … 태스크 아이디로 해가지고 재사용하는 그런 경우에만」 | — | — |
| PI-04 | 양식 | 참조만 유지한다. 내보낼 때 기존 양식을 연결하거나 작은 양식을 만든다. HTML은 가져오거나 표시하지 않는다 | 위임 — 「네 맘대로 하고」 | Lite는 양식을 사용하지 않는다. 참조만 유지하면 손실 없이 왕복할 수 있다 | Lite에서 양식을 표시하려면 `base_forms`에 html을 추가하고 사람 단계의 화면 종류를 하나 추가한다 |
| PI-05 | 사람 단계의 체크포인트 | Classic처럼 모두 체크해야 제출할 수 있다(화면에서 차단) | 위임 | 두 제품의 동작을 맞춘다. 서버에서 차단하지 않는 점도 Classic과 같다 | 「한 번 묻기」로 바꾸려면 화면 한 곳을 수정한다 (2026-12-27 바뀜 — 낼 때 AI 가 먼저 확인하고, 모자라면 까닭을 본 뒤 그대로 낼 수도 있다. AI 가 답하지 못할 때만 모두 체크한다: change `start-fills-first-step`) |
| PI-06 | 합친 목록이 20개를 넘는 경우 | 읽기는 40개까지 허용한다. 목록을 자르지 않고 알린다 | 위임 | 이관 중에 기준이 손실되지 않도록 한다 | 상한 값 하나를 변경한다 |
| PI-07 | 일의 키 | 읽을 수 있고 중복되지 않는 문자열을 쓴다(중복되면 `이름 · 정의 이름`). 원래 이름은 `Task.name`에 저장한다 | 위임 | 키를 이름으로 쓰는 곳이 많다(할 일 · 라벨 · 기록). 식별 정보는 연결 테이블에 있으므로 키는 읽을 수 있는 문자열이어도 된다 | 읽기 어려운 id로 바꾸려면 키를 표시하는 모든 곳을 `Task.name`으로 바꾸는 별도 작업이 필요하다 |
| PI-08 | 같은 카탈로그 항목의 두 활동이 내용은 다른 경우 | 먼저 가져온 내용을 정의로 삼고, 다른 내용은 알린다. 섞지 않는다 | 위임 | 합집합으로 만들면 어느 쪽에도 없던 기준 목록이 된다 | 미리 보기에 「항목마다 고르기」 화면을 추가한다 |
| PI-09 | Lite에서 공유하는 일을 내보내는 경우 | 둘 이상의 프로세스가 사용하면 카탈로그에 등록한다(관리자가 제외 가능) | 위임 | 그래야 「같은 일」이 Classic에서도 같은 일로 유지된다(PI-03에 대응) | 기본값을 「올리지 않음」으로 바꾸려면 설정 값 하나를 변경한다 |
| PI-10 | Lite 전용 필드의 Classic 저장 위치 | 활동의 `properties._lite` 한 곳에 저장한다 | 위임 | Classic이 읽지 않는 위치이며, 돌아올 때 그대로 꺼낼 수 있다. 활동의 최상위에 새 키를 추가하지 않는다 | Classic의 정식 속성으로 바꾸려면 Classic 정의 모델에 추가하는 PR이 필요하다 |
| PI-11 | 왕복을 보장하는 방법 | 가져올 때의 정의 사본(`base`)과 일별 지문을 사용해 변경되지 않은 내용을 글자 그대로 유지한다 | 위임 | 필드 대응만으로는 이벤트 · 조건식 · 위치를 복원할 수 없다 | 사본을 저장하지 않으려면 왕복 불변식 R2 · R4의 범위를 「옮기는 필드만」으로 줄인다 |
| PI-12 | 연결 정보의 저장 위치 | `pro_def_links`에 열을 추가하고 `pro_act_links` · `pro_task_catalog` 테이블을 만든다 | 위임 | 활동별 지문과 한 일 ↔ 여러 활동의 관계를 jsonb 한 칸으로는 질의하기 어렵다 | jsonb 열 하나로 통합한다 |
| PI-13 | 내보낸 정의의 id | 가져온 정의는 원래 id의 새 버전으로, Lite 정의는 `lite_<해시>`로 저장한다. 충돌하면 덮어쓰지 않는다 | 위임 | 「졸업」한 회사에 같은 정의가 두 벌 생기지 않도록 한다. 다른 사람이 수정한 정의를 알림 없이 덮어쓰지 않는다 | 항상 새 id를 쓰려면 설정 값 하나를 변경한다 |
| PI-14 | 내보낼 때 배포도 수행할지 | 저장만 한다. 배포는 사람이 Classic에서 수행한다 | 위임 | Lite가 운영 중인 정의를 변경하지 않도록 한다 | 「내보내고 배포」 버튼을 별도로 추가한다 |
| PI-15 | 졸업 이력 | 기존 행은 유지한다. 값을 채우는 SQL 파일은 선택한 경우에만 실행한다 | 위임 | 기능이 공용 테이블의 기존 행을 수정하지 않도록 한다 | 내보내기에 「이력도 잇기」 선택 항목을 추가한다 |
| PI-16 | 시험 세트의 저장 위치 | `pro_test_sets` 테이블에 저장하고, 파일은 가져오기 · 내보내기 형식으로 사용한다 | 위임 | 머리말에 저장하면 스냅샷 키가 바뀌고, 폴더는 없을 수 있다. 여러 서버가 사용할 때는 DB가 기준이다 | 폴더 파일을 사용하려면 가져오기 · 내보내기를 폴더 동기화에 연결한다 |
| PI-17 | 세트의 범위 | (프로세스, 일)별로 둔다 | 위임 | Classic은 정의별로 저장하며, Given은 해당 프로세스의 다른 단계를 가리킨다 | 일마다 하나로 통합하려면 키에서 `proc_key`를 뺀다 |
| PI-18 | 시험 건의 저장 위치 | `pro_po_cases.test_run` 열로 구분한다 | 위임 | 같은 테이블에 있어야 같은 엔진 코드가 실행된다 | 별도 테이블을 쓰려면 엔진이 건을 읽는 모든 곳에 분기를 추가한다 |
| PI-19 | 시험에 사용할 엔진 | 항상 「지도에서 바로」를 사용한다 | 위임 | 외부 영향을 차단할 수 있는 경로가 이것뿐이다(2.2) | Classic에 시험 표시와 차단 기능이 생기면 「프로세스 정의로」도 지원한다 |
| PI-20 | 시험에서 에이전트가 사용할 도구 | 허용한 MCP 서버만 제공한다(기본 없음) | 위임 | 「보내는 도구인가」를 이름으로 판단하지 않는다 | 도구 단위로 허용하려면 설정 형식만 변경한다 |
| PI-21 | 시험에서 로컬 CLI 사용 | 선택한 경우에만 시험자 자신의 컴퓨터에서 실행한다 | 위임 | 시험 때문에 다른 사람의 컴퓨터를 깨우지 않으면서, 사용자가 요청한 「실제 에이전트」 실행을 지원한다 | 담당자 컴퓨터에서 실행하려면 동의를 받는 카드를 하나 추가한다 |
| PI-22 | 시험 실패 시 채택을 막을지 | 막지 않고 경고한다 | 위임 | 현재의 채택 전 점검과 마찬가지로 관리자가 확인하고 결정한다 | 회사별로 「막기」 설정을 추가한다 |
| PI-23 | 동시 시험 수 | 프로세스마다 하나 · 회사마다 둘 | 위임 | 에이전트 · 브라우저가 실제 건과 자원을 공유한다 | 설정 값을 변경한다 |
| PI-24 | 시험 결과의 보관 기간 | 인스턴스 행은 즉시 삭제한다. 폴더는 7일, 본문은 30일 보관하고 요약은 계속 유지한다 | 위임 | 세트의 값에 실제 자료가 포함될 수 있다 | 기간 값을 변경한다 |
| PI-25 | 사람이 직접 일을 합치는 기능 | 유지한다(`merge_task`) | 위임 | 사용자가 금지한 것은 자동 판정이며, 사람의 결정은 허용된다 | 기능을 제거한다 |

구현을 시작할 때 이 행들을 결정 기록(process-gpt `docs/decisions/2026-11.md`)에 옮긴다.

## 7. 위험과 미확인 사항

- **Classic의 에이전트 결과 전달 경로.** completion이 에이전트 결과를 어디서 받아 다음 단계로 넘기는지(에이전트 SDK · 초안 상태 값) 끝까지 확인하지 못했다. PI-02의 Classic PR은 해당 경로를 먼저 확인해야 작업 규모를 알 수 있다.
- **uEngine 모드의 시뮬레이션.** 화면이 `simulation: true`와 `isSimulate`를 전달하는 부분까지만 확인했다. 엔진이 이 값으로 무엇을 차단하는지는 이 저장소에서 확인할 수 없다. 이 설계는 ProcessGPT 모드의 `test_mode.py`를 Classic의 기준으로 삼았다.
- **`.unit`이 브라우저에만 있다**(ProcessGPT 모드). 서버 저장이 생기기 전에는 「파일을 올리기」로만 가져올 수 있다. P5와 병행해 Classic PR로 서버 저장을 추가한다. 그전까지 「양쪽으로 오간다」는 사람이 파일을 옮긴다는 뜻이다.
- **시험자 컴퓨터의 CLI를 완전히 차단할 수는 없다**(3.3). 스킬과 요청 글로 준수 사항을 전달하고, 시작 전 확인 문구에 한계를 알리는 것까지만 가능하다. 이를 받아들이기 어렵다면 PI-21을 「시험에서는 서버 에이전트가 대신」으로 변경한다.
- **실행 중인 공용 테이블 행.** 시험 인스턴스의 `todolist` · `bpm_proc_inst` 행은 종료 전까지 남아 있다. 그동안 Classic 화면이나 다른 서비스가 읽을 수 있다(이름의 「[시험]」 표시와 담당자 미지정으로 노출을 줄일 뿐이다). 서버가 중단되면 다음 순회까지 남는다.
- **이미 가져온 프로세스.** 지금까지는 이름을 기준으로 합쳐 가져왔다. P1 이후 다시 가져오면 합쳐졌던 일이 나뉜다. 해당 일에 쌓인 건의 기록을 어느 쪽에 남길지 정해야 한다(설계 기본값: 기록은 원래 키의 일에 남기고, 분리된 새 일은 기록 없이 시작한다. 미리 보기에 「나뉘는 일」로 표시한다). 다시 가져오지 않으면 현재 상태를 유지한다.
- **길어지는 키.** `이름 · 정의 이름`은 할 일 목록 · 알림에 표시하기에 길다. 화면에서 `Task.name`을 표시하도록 수정할 범위가 P1의 실제 작업 규모를 결정한다.
- **한 프로세스 안에서 이름이 같은 두 단계.** 「말로 고치기」는 이름으로 단계를 지정한다. 가져오기 전에 중복되지 않는 이름을 정해 전달해야 한다. 구현 시 가장 먼저 부딪힐 문제다.
- **원래 정의 사본의 크기와 내용.** 정의에는 사람 이름 · 주소(역할의 `endpoint`)가 들어 있다. 사본에도 같은 권한을 적용한다(서버만 읽고 쓰기, RLS 켬 · 정책 없음).
- **Lite가 쓰는 Classic 테이블의 범위 확대**(`proc_def` · `proc_def_version` · `form_def` · `task_catalog`). 저장에는 process-gpt 코드를 사용한다. 해당 코드에 카탈로그 쓰기 경로가 없으면 bridge에 추가해야 한다.
- **비용.** 회귀 시험으로 모든 세트를 실행하면 실제 건 여러 개를 처리하는 만큼 비용이 든다. 실행별 태그를 이용한 측정이 현재 사용량 조회 방식(회사 · 사람 단위)과 맞는지 확인해야 한다.
- **체크포인트 통합의 부작용.** 기존 `checkpoints`는 「일하면서 볼 것」(예: 「단가표 최신본 확인」)이어서 최종 결과에 드러나지 않을 수 있다. 통합 후에는 이런 항목도 종료 시 판단하므로 「못 채움 → 사람에게 초안」이 늘어날 수 있다. P0 적용 후 초안으로 돌아가는 비율을 관찰하고, 비율이 높으면 화면에서 항목을 다듬도록 안내한다(판단 규칙은 완화하지 않는다).
