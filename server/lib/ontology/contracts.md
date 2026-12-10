# 정식 프로세스(지도 · BPMN · 레인 · 체크포인트(완료 기준) · 시뮬레이션) — 트랙 사이 계약

녹화 rec-1815(2026-11-29) 반영 작업을 세 트랙이 나눠 한다. 트랙 A(레인 · 단계 설정 · 실행 반영)가 이 파일을 먼저 적고,
B(Classic 옮기기 · BPMN · 시뮬레이션)와 C(화면)는 이 모양을 따른다. 바꿀 때는 이 파일부터 고친다. PR #161 검토 반영(2026-11-29)으로
바뀐 곳은 「(검토)」로 적었다.

원칙: 뜻(일 정의 · 체크포인트(완료 기준))은 그래프에, 회사 운영 설정 · 기록(레인 설정 · 건에 고정한 레인)은 Supabase pro_* 에.
proc_def · todolist 는 고치지 않는다. 모든 상태는 DB 에 — 서버 프로세스 메모리에 프로세스별 상태를 두지 않는다(여러 대여도 같게).

## 에이전트 이름

`agents[]` 의 각 값은 아래 문자열 중 하나(순서 = 우선순위, 앞이 먼저).

| 값 | 뜻 |
|---|---|
| `local:claude-code` · `local:codex` · `local:openhands` | 담당자 컴퓨터(데스크톱)의 CLI |
| `onto` | 업무 에이전트(서버) |
| `deepagents` · `cliagents` | 서버 에이전트 — **1순위로는 못 둔다**(2순위부터, 1순위면 PUT 이 400) |

`person`(agents.js `PERSON`, (검토)) 은 목록에 넣는 이름이 아니다. 로컬 실행의 `server_agent`(넘길 곳)로만 쓴다 — 목록에 서버 에이전트가 없으면
그 레인의 담당자가 한다(아래 「에이전트 고르기」).

## 레인 설정 — `server/lib/ontology/lanes.js`

```
laneOf(procKey, role, { def? }) → {          // def: 그 일의 taskDefinition() 결과(있으면 1 을 본다)
  mode: 'person' | 'draft' | 'complete' | null,  // 사람 / AI 초안 먼저 / AI 끝까지 · null = 레인 행이 있지만 mode 를 정하지 않음(검토)
  agents: string[],                        // 위 이름, 우선순위 순서
  waitMinutes: number | null,              // 못 쓸 때: null = 다음 순위로 바로, n = n 분 기다린 뒤 다음 순위
  folders: [{ folderId, label }],          // 이 레인의 템플릿 폴더(읽기 전용 참조) — 프로세스 전체 폴더는 processFolders 로 따로
  from: 'task' | 'process' | 'company' | null   // 어디서 온 설정인가(null = 설정 없음, 기본값)
}
```

읽는 순서(mode · agents · waitMinutes):
1. 일 정의가 직접 정함(`from:'task'`) — 머리말 `agent: local:*`(PUT /ontology/tasks/:key/agent 로 고른 CLI) 이거나 `lane: own`
   (단계 패널의 「이 일만」, PUT …/settings `lane:'own'`). mode 는 그 일의 runner(person→person · draft→draft · agent→complete).
2. (프로세스, 역할) 행(`from:'process'`) → 3. (`*`, 역할) 행 = 회사 기본(`from:'company'`). (검토) 행의 mode 가 비었으면(폴더만 · 에이전트만
   저장) mode 는 `null` 그대로 — runner 로 채우지 않는다. 그러면 stepPlan 이 「예전처럼」(일 정의의 runner, 채택한 프로세스면 사람 단계도
   초안 먼저)으로 간다. 모르는 mode 값도 null.
4. 없음(`from:null`) — mode 는 일 정의의 runner(일을 안 주면 `person`), agents `[]` = 지금처럼(업무 에이전트).
folders 는 1 과 상관없이 레인 행(2, 없으면 3)에서. 프로세스 전체 템플릿 폴더는 role `*` 행 — `processFoldersOf(procKey)`.

**mode 는 저장한 것일 뿐, 그 단계가 실제로 도는 꼴이 아니다(검토).** 실제로 도는 꼴은 `stepPlan(def, lane, { adopted }).kind` 이고, 화면에는
레인 mode 의 말로 `effectiveMode`(`modeOfKind`: agent→complete · draft→draft · person→person)를 준다.

**단계가 스스로 고른 「사람」(검토 2회차 N5).** taskdef.js `taskDefinition` 의 `runnerOwn` = 그 프로세스가 그 단계에 말한 runner(refine.js
`set_runner` — 적용한 일에 `runnerSaid: true`) 또는 머리말 `lane: own`. `stepPlan` 의 「지금처럼」(레인 없음 · from task · mode 없는 레인)에서
`runnerOwn` 이고 runner 가 person 이면(`personSaid(def)`) 채택한 프로세스에서도 `person` — 초안 먼저로 바꾸지 않는다(simulate.js `planFallback`
도 같다). 「새 프로세스」 행이 모든 단계에 준 runner 는 runnerSaid 가 아니다. 그래서 그 위의 같은 값 `set_runner`(예: Classic 에서 옮긴 사람
단계에 「사람」)도 적용되고(전에는 「이미 사람이 해요」로 거절), 같은 값을 두 번 말할 때만 거절한다. mode 가 있는 레인은 그대로 레인이 정한다.

같은 파일의 다른 내보내기(B · 실행이 씀):
```
lanesOf(procKey, roles[])        → { lanes:[{ role, mode, effectiveMode, steps, agents, waitMinutes, folders, from, extra? }], processFolders, adopted }  // GET 과 같은 꼴
freezeLanes(procKey, roles[])    → { at, processFolders, roles: { [role]: { mode, agents, waitMinutes, folders, from } } }  // 건에 고정할 것
laneFor(frozenOrNull, role, def) → 위 laneOf 꼴(일 정의 def = taskDefinition() 결과, 1 이 먼저)
stepPlan(def, lane, { adopted }) → { kind: 'agent'|'draft'|'person', local: {agent, offline, serverAgent, waitMinutes, agents}|null }
effectiveModeOf(def, lane, { adopted })        → 'person' | 'draft' | 'complete'            // (검토) modeOfKind(stepPlan(…).kind)
laneModes(setting, role, tasks[], { adopted }) → { effectiveMode: 'person'|'draft'|'complete'|'mixed', steps: [{ task, effectiveMode, from }] }
     // (검토) 그 레인의 단계마다 도는 꼴. 레인의 effectiveMode = 레인을 따르는 단계(from ≠ 'task')가 함께 도는 꼴, 다르면 'mixed',
     //        그런 단계가 없으면 그 레인의 사람 단계가 돌 꼴. tasks: [{ key, role, def }] (deps.rolesOf — 프로세스의 흐름 순서, 은퇴한 일은 빼고)
effectiveFor(procKey, taskKey)   → { proc, task, role, mode, effectiveMode, from, adopted } | null   // (검토) 단계 패널의 한 단계, 그 프로세스의 일이 아니면 null
cleanLane(body, { role })        → { mode, agents, waitMinutes, folders }   // PUT 의 값 검사(아래 400)
```

`deps.rolesOf(procKey)` 는 (검토) `{ name, roles, tasks: [{ key, role, def }], adopted }` 를 돌려준다(def = taskDefinition, adopted = 프로세스
status 가 adopted). 화면(C, 검토 2회차 N6)은 단계의 레인을 `lanes[].steps[]` 에서 일 키로 찾는다(formal.js `laneOfTask` — 없으면 역할 이름, 비면
「담당자」): 역할 없는 일 · `set_role` 로 고친 일도 제 레인을 찾는다. `lanesOf(proc, roles)` 처럼 역할을 주면 tasks 는 빈 목록 · adopted false(다른 프로세스의 역할로 물을 때).
회사 기본(proc `*`)의 `companyLanes` 는 `effectiveMode` = 저장한 mode(없으면 null), `steps: []` — 회사 기본 자체에는 단계가 없다.

테이블 `pro_lane_agents`(SQL 069) — 이력 테이블(047 `pro_edge_conditions` 처럼): 저장할 때마다 한 행, (tenant, proc_key, role) 마다
가장 늦은 행이 지금 설정. 지우기는 `cleared=true` 한 행. `proc_key='*'` = 회사 기본, `role='*'` = 프로세스 전체(폴더만 씀).

## 에이전트 고르기 — `server/lib/localAgents/agents.js`

```
pickAgent(list, devices, { waitMinutes? }) → {   // devices: 한 대 또는 여러 대(담당자의 연결된 데스크톱 전부)
  agent: string | null,      // 고른 것(위 이름). 아무것도 못 고르면 null
  serverAgent: string,       // 고른 것 뒤의 첫 서버 에이전트(없으면 'onto') — 예전 꼴
  fallback: string,          // (검토) 고른 것이 끝내 못 돌 때(또는 agent null 이면 곧바로 · 기다리는 레인이면 기다린 뒤) 넘길 곳:
                             //        목록이 이름 붙인 서버 에이전트, 없으면 'person'(레인의 담당자). 빈 목록은 'onto'
  local: boolean,            // agent 가 local:* 인가
  offline: 'server' | 'wait',// 기존 꼴(normalize) 그대로 — waitMinutes 있으면 'wait'
  waitMinutes: number | null,
  tried: [{ agent, why }]    // 고른 것 앞에서 건너뛴 것과 까닭
}
waitOn(list, devices) → string | null   // (검토) agent null 인 기다리는 레인이 기다릴 CLI: 목록의 CLI 가운데 담당자 데스크톱 하나라도
                                        //        설치한 것(꺼짐 · 로컬 실행 끔 · 로그인 안 됨이어도), 없으면 목록의 첫 CLI, CLI 가 없으면 null
templateDir(label, folderId) → string   // (검토) 템플릿 폴더의 자리 이름(아래 「템플릿 폴더 전달」)
badTemplateLabel(label) → boolean       // (검토) 레인이 저장할 수 없는 이름: 비어 있지 않은데 다듬으면 점과 공백뿐
```

`tried[].why` 값: `no_device`(담당자 컴퓨터 없음 · 꺼짐) · `disabled`(컴퓨터가 일 받기 끔) · `not_installed`(그 CLI 없음) ·
`not_runnable`(설치됐지만 돌릴 수 없음 · 로그인 안 됨) · `not_first`(deepagents · cliagents 가 1순위에 있음 — 2순위부터만) ·
`unknown`(모르는 이름). 화면 말은 C 가 정한다.
목록을 앞에서부터 본다: 로컬 CLI 는 담당자의 데스크톱 하나라도 돌릴 수 있으면(canRun) 그것, 서버 에이전트는 늘 쓸 수 있음(단 deepagents ·
cliagents 가 맨 앞이면 `not_first` 로 건너뜀). `devices` = DB `pro_local_devices` 행 꼴 `{caps:{clis:{…}}, prefs:{enabled}}`(끊은 것 빼고).
데스크톱 연결은 hub.js 메모리라 풀이는 DB caps 까지 — 고른 CLI 의 데스크톱이 실제로 꺼져 있으면 기존 길(jobs.js route: waitMinutes 있으면
기다림, 없으면 넘길 곳으로 위임)이 맡는다.

실행(steps.js `take`, (검토) 실행 · 시뮬레이션 · BPMN 배지가 같은 규칙):
- 목록이 비면 업무 에이전트(서버의 기본). BPMN 에 「돌릴 에이전트 없음」(warn `no_agent`) 배지를 내지 않는다.
- agent 가 서버 에이전트 → 그 서버 에이전트가 바로 맡는다(로컬 일 없음).
- agent null · 기다리지 않음 → 로컬 일 없이 `toPersonStep` → run.js `handToPerson`(레인의 담당자). 목록에 없는 서버 에이전트로 가지 않는다.
- agent null · 기다림 → `waitOn` 의 CLI 로 로컬 일을 대기열에 넣고(`offline:'wait'`) 기다린다.
- 로컬 일의 `server_agent` = `fallback === 'person'` 이면 `'person'`, 아니면 `serverAgent`. `delegate(job)`(꺼짐 · timeout · declined · disabled ·
  unable · manual)에서 `server_agent === 'person'` 이면 `handToPerson`, 아니면 서버 에이전트. 카드 글(`stateText` delegated)은 「…담당자가
  직접 하도록 넘겼어요」 갈래(manual · declined · 그 밖).

고른 결과는 todolist.agent_config 에 남는다:
- `local_pick: { agent, tried, at, then? }` — (검토) `then` 은 agent null 일 때만: `'wait'`(기다림) · `'person'`(담당자에게)
- `local_delegated: { agent, why, at, to? }` — (검토) `to: 'person'` 은 담당자에게 넘겼을 때
- `to_person: { userId, role, from, why?, at }` — (검토) 단계를 사람에게 넘긴 기록(아래 「실행에서 체크포인트」 personForRole). why 는 찾지
  못해 주인에게 갔을 때만(`no_role` · `no_case` · `several` · `none`)
- 담당자에게 넘긴 단계의 초안(draft)에는 `{ [formId]: { noAgent: { why, tried, text } } }` 만, draft_status COMPLETED(에이전트 몫 끝 — 다시
  집히지 않음), 지도 건이면 입력 화면을 다시 만든다. 담당자의 주 대화에 할 일 카드, 건의 대화에 까닭 한 줄.

## HTTP

모두 회사(테넌트) 안. 읽기는 로그인한 사람, 쓰기(PUT)는 회사 관리자(다른 ontology 관리 경로와 같은 검사 — 아니면 403).
서버가 화면에 보이는 글(오류 · 결과 · 경고)은 `L(ko, en)`(lib/lang.js) — 영어 모드면 영어(검토).

### 레인

```
GET /ontology/processes/:proc/lanes
  → { lanes: [{ role, mode, effectiveMode, steps, agents, waitMinutes, folders, from, extra? }],   // 프로세스의 역할마다(지도의 역할 순서)
                                                                    // mode = 저장한 것만(null = 레인에 정하지 않음 — 일 정의대로)
                                                                    // effectiveMode = 'person'|'draft'|'complete'|'mixed'(검토) — 실제로 도는 꼴
                                                                    // steps = [{ task, effectiveMode, from }](검토) — 그 레인의 단계마다
                                                                    // extra: 지도에는 없는 역할의 설정
      processFolders: [{ folderId, label }],                        // 프로세스 전체 템플릿 폴더
      adopted: boolean }                                            // (검토) 프로세스가 채택(자동)됐는가 — proc '*' 에는 없음

PUT /ontology/processes/:proc/lanes            (관리자)
  body { role: string | '*', scope: 'process' | 'company', mode?, agents?, wait?, waitMinutes?, folders?, clear?, reason? }
    role '*'           → 프로세스 전체 템플릿 폴더(folders 만 읽음)
    scope 'company'    → proc_key '*' 로 저장(이 회사의 모든 프로세스에서 그 역할의 기본)
    clear: true        → 그 설정을 비움(cleared 행)
    wait               → (검토) 화면의 「못 쓸 때」: true 면 waitMinutes 가 있어야 함(비면 400 — 「다음 순위로 바로」로 저장하지 않음),
                         false 면 waitMinutes 를 버림, 안 주면 waitMinutes 만으로(예전 꼴)
    mode 'person'      → (검토) agents · waitMinutes 를 저장하지 않음(빈 목록 · null) — 나중에 mode 를 바꿔도 묵은 목록이 살아나지 않게
  → GET 과 같은 꼴(저장 뒤 다시 읽은 것)
  400: agents 1순위가 deepagents · cliagents, 모르는 이름, mode 값이 틀림, 관리 폴더가 아님(folders[].folderId),
       (검토) 저장하는 관리자가 읽을 수 없는 폴더(folders/service.js roleOf — id 만으로는 안 됨), 폴더 이름(label, 비면 폴더 자체의 이름)이
       점과 공백뿐(badTemplateLabel), wait true 인데 waitMinutes 없음
  (검토 2회차 N3) 관리 폴더인지 · 읽을 수 있는지는 이 저장이 새로 더한 폴더만 본다 — 그 레인의 가장 늦은 행(같은 proc_key · role)에 이미 있던
       폴더는 다시 보지 않고, label 을 비워 보내면 그 행의 label 을 쓴다. 비운(cleared) 뒤에는 모두 새로 더한 것
```

레인 설정은 **새 건부터** 걸린다: 건이 시작될 때 그 건의 레인을 `pro_po_cases.lanes`(SQL 070)에 고정하고, 진행 중인 건은 고정한
것을 그대로 쓴다.

화면(C, 검토): 프로세스 안에서 연 시트는 늘 scope `process` 로 시작한다(회사 기본을 따르는 레인도). `company` 로 저장하려면 한 번 더 확인
(「회사 기본을 바꾸면 …」). 프로세스 안의 「이 프로세스 설정 지우기」는 `scope:'process', clear:true` 만 보낸다. `mode:'person'` 이면
agents · waitMinutes 를 보내지 않는다.

### 단계 설정

```
PUT /ontology/tasks/:key/settings[?proc=]      (관리자)
  body { checkpoints?: string[], runner?: 'person' | 'draft' | 'agent', lane?: 'own' | 'follow', proc?, done?: string[](옛 화면) }
    — lane 'own' = 이 일은 레인 설정을 따르지 않음(「이 일만」), 'follow' = 레인을 따름(머리말 lane 지움). 안 주면 그대로.
    — 일 정의의 머리말만 바꾸고 본문은 그대로(agents.js withFront). 빈 목록은 그 키를 지움. 항목은 앞뒤 공백 없앤 글, 최대 20개 · 200자.
    — (체크포인트 하나, docs/process-interop/design.md §4.1) 머리말에는 checkpoints 만 쓴다 — done 키는 늘 지운다. 옛 화면 · 옛 데스크톱 앱이
      보내는 done 은 한동안 받아 checkpoints 뒤에 합친다(같은 글은 하나로). checkpoints 없이 done 만 오면 정의의 지금 checkpoints(아직
      합치지 않은 정의면 그 정의에 쓴 checkpoints) 뒤에 합친다. 보낸 목록마다 20개까지 — 합친 것은 40개까지 될 수 있다(PI-06).
    — proc(검토, 쿼리 또는 본문): 그 프로세스에서 이 일이 실제로 도는 꼴을 함께 돌려준다(lanes.js effectiveFor).
  → GET /ontology/tasks/:key 와 같은 꼴 { task, definition, parsed, labels, templates } — parsed 에 checkpoints[](옛 done 을 합친 목록,
    40개까지) · checkpointsOver?(40개를 넘은 정의의 전체 수) · runner · lane · runnerOwn
    + proc 가 있으면 effective: { proc, task, role, mode, effectiveMode, from, adopted }(그 프로세스의 일이 아니면 없음)

POST /ontology/checkpoints/fold      (관리자) → { job, tasks, folded, raced, over:[{ task, n }] }
    — 옛 일 정의 합치기(taskdef.js foldJob · foldCheckpoints): 회사 그래프에서 머리말에 done 이 남은 일 정의를 checkpoints 하나로 다시 쓴다
      (읽은 글이 그대로일 때만 — WHERE t.definition_md = 읽은 글; 그 사이 사람이 저장했으면 raced, 그 저장이 이미 합쳤다). 작업 행
      pro_onto_jobs kind `fold_checkpoints` 하나. 서버의 훑기(run.js sweepCases → foldOnce)가 회사마다 한 번 저절로 돌린다 — done 행이
      있으면 다시 읽지 않고, 다른 서버가 10분 안에 시작한 행이 있으면 기다린다. DB 에 지도의 흔적(다른 지도 작업 · 고친 기록 · 이름표)이
      하나도 없는 회사는 그래프를 읽지 않는다(`{skipped:'no_map'}` — 읽기만 해도 그래프가 만들어지므로; 이제부터 만드는 지도는 checkpoints
      만 쓴다). 다시 돌려도 같다(합칠 것이 없으면 folded 0). 그래프의
      Task.done 속성은 지우지 않고 더 쓰지도 읽지도 않는다. SQL 없음.

PUT /ontology/tasks/:key/agent      (관리자 — 이 일을 할 에이전트, 화면 OntoTaskAgent)
  body { agent, whenOffline?, serverAgent?, waitMinutes?, runner?: 'agent'|'draft', proc? }
    — (검토 2회차 N5) proc: 단계 패널이 열린 프로세스. 담당자 컴퓨터의 CLI(agent local:*)를 골랐고, 그 프로세스가 이 단계의 runner 를 따로 정해
      두었는데(set_runner · 「새 프로세스」 행의 runner — refine.js, 일 정의의 runner 보다 먼저) 새 일 정의의 runner 와 다르면, 그 프로세스에
      같은 runner 의 set_runner 한 행(고친 기록 — 되돌릴 수 있음, words 「단계 패널에서 에이전트를 고르며 …」)을 더해 둘을 맞춘다(taskdef.js
      alignRunner). 따로 정한 것이 없거나 같으면 아무것도 더하지 않는다. CLI 가 아닌 에이전트로 되돌릴 때는 맞추지 않는다.
  → GET /ontology/tasks/:key 와 같은 꼴 + 맞췄으면 aligned: { proc, runner, was, id }
```

일 정의 머리말 `checkpoints:` = 체크포인트(완료 기준 · Definition of Done) — 목록 하나, Classic 활동의 `checkpoints: string[]` 와 같은 이름
(docs/process-interop/design.md §4.1, 사용자 2026-11-30). 화면 이름 「체크포인트(완료 기준)」. 옛 머리말의 `done:`(완료 기준)은 읽을 때
`checkpoints` 뒤에 합친다(checkpoints.js `foldFront` — taskdef.js `parseDefinition` · `toDefinition` 이 늘 거친다: 순서 유지, 같은 글은 하나,
읽기는 40개까지). 쓸 때는 `checkpoints` 만. 그래프 Task 의 `done`(JSON 글) 속성(store.js SCHEMA)은 남아 있지만 더 쓰지 않고 읽지 않는다
(parseTask 가 뺀다).
머리말 값(검토, taskdef.js `toDefinition` · `parseDefinition`): 다시 읽어 같은 글이 되지 않을 값(콜론 · `#` · 대괄호 · 중괄호 · 따옴표 ·
제어 글자 · 줄바꿈 · 앞뒤 공백 · 맨 앞 대시 · `true`/`false` 와 같은 글 · 빈 글)은 JSON 따옴표로 쓰고, 따옴표로 감싼 값은 통째로 읽은 뒤에야
` # 주석`을 본다. 한쪽에만 붙은 따옴표는 값의 것이다.

단계 패널의 「누가」(C, 검토, formal.js `stepRunner`): 서버가 준 effectiveMode(설정 응답의 `effective`, 없으면 GET …/lanes 의 `steps[]`)를
먼저 보인다. 단계가 레인을 따르고 그 레인(process · company)에 mode 가 있으면 「레인에서 정해요 — 레인 「X」 설정 열기」로 막는다. 바꿀 수 있을
때 프로세스 안에서는 `POST /ontology/edit/apply { proc, ops:[{ op:'set_runner', args:{ task, runner } }] }`(고친 기록 한 행 — 되돌리기 가능,
refine.js set_runner 가 일 정의의 runner 보다 먼저), 프로세스 밖에서는 PUT …/settings `runner`.

### 실행에서 체크포인트(완료 기준)

- 판단하는 목록: 활동(스냅샷의 activity · 지도 건의 pro_case_steps.act)의 `checkpoints` — checkpoints.js `checkpointsOf(act)`. 목록 하나가
  나오기 전에 시작한 건의 활동에 `done` 이 따로 있으면 둘을 합쳐 판단한다(도는 중에 기준이 사라지지 않게).
- 에이전트 단계: finishStep 이 결과를 체크포인트 항목마다 판단한다(run.js `checkCheckpoints(items, values, { files })` — 결과의 글, 만든
  파일(values.quote · proposal · document)의 글, 로컬 CLI 가 만든 파일). 파일이 있을 때만 따로 하던 옛 체크리스트 판단(checkOutputs)은 이것
  하나로 합쳤다.
  (검토) 로컬 CLI 실행이면 steps.js `complete` 가 `madeFiles(repo, head, result.files)` 로 실행이 만든 파일을 함께 준다 —
  `[{ name, size, excerpt? }]`(최대 20개, 글 파일(.md · .txt · .csv · .json …)이고 8 KB 이하이면 앞 600자, 지운 파일은 빠짐). 없으면
  `values.files`(이름만). 판단 입력에 「[작업 폴더에 만든 파일]」 칸으로 들어간다. 모델이 판단하지 못한 항목은 채우지 못한 것.
  못 채운 항목이 있으면 끝내지 않고 **초안으로 사람에게**(기존 초안 넘기기와 같은 길) — 까닭은 `unmet[]`.
- 넘길 사람(검토, run.js `personForRole(row, act, owner)` → `{ person, role, from, why? }`): 역할 = `act.lane.role || act.role`. 건
  (`pro_po_cases`, 지도 건 · 스냅샷 건 모두)의 그 역할 binding, 없거나 `from:'agent'` 이면 bindings.js `resolveBindings`(설정의 담당자 →
  프로세스의 담당자 → 건을 시작한 사람)로 지금 찾는다 — 지도 건이면 찾은 것을 건의 bindings 에 더해 둔다(mapengine personOf 와 같게).
  (검토 2회차) 더하기는 UPDATE 한 번(jsonb 이어 붙이기 + 그 역할의 binding 이 아직 없을 때만) — 읽고 다시 쓰지 않는다.
  그래도 없으면 owner(에이전트가 대신 일한 사람)와 why(`no_role` · `no_case` · `several` · `none`). 할 일의 `agent_config.to_person` 에
  남기고, finishStep 결과에 `{ draft: true, to, toFrom, toWhy?, unmet }`.
- 레인의 에이전트를 돌릴 수 없을 때(검토, run.js `handToPerson(row, { owner, why, tried, gate })`): 같은 personForRole 로 넘긴다(위
  「에이전트 고르기」의 초안 · 카드 · 대화). (검토 2회차) 넘겨받는 사람이 owner(에이전트가 대신 일한 사람)이면 그 사람의 메인 대화에 단계
  카드를 따로 두지 않는다 — 인스턴스 대화가 알린다(finishStep 과 같게).
- 사람 단계(PI-05): 제출 화면이 체크포인트를 체크 목록으로 보이고, **모두 체크해야 낸다** — Classic 의 할 일 화면과 같다(화면 = C,
  TodoCard · OntoCheckpoints). 남은 채 내려 하면 「체크포인트 N개를 아직 체크하지 않았어요 — 모두 체크해야 낼 수 있어요.」. 서버는 막지
  않는다(Classic 도 화면이 막는다) — 화면은 제출 values 안에 `checkpointsChecked: string[]`(체크한 항목)을 넣어 보내고, 서버는 결과와 함께
  남기기만 한다. (옛 화면이 보낸 `doneChecked` 도 그대로 남는다.)
- 단계 · 할 일 응답에 붙는 것(C 가 읽음): GET /todos/:id 의 `step` 에 `checkpoints: string[]`(목록 하나 — 옛 활동의 done 은 합쳐서),
  `lane: { role, mode, agents, from } | null`. 계약의 활동(run.js contractOf · mapengine createItem)에는 `checkpoints` 만(덧붙이던 `done` 은
  없앴다), `lane` 에는 (검토) `effectiveMode` 도 실린다.
- 결과에 남는 모양(두 제품이 같게): 에이전트가 만든 결과 · 초안(values)에 `checkpointCheck: { met: string[], unmet: string[], notes: {[item]: string} }`
  (체크포인트가 있을 때만). 옛 결과의 `doneCheck`(같은 꼴)와 `checkpoints: [{ checkpoint, ok, note }]`(옛 파일 판단 — ok null 은 못 채움)도
  읽는다(checkpoints.js `checkResultOf` · 화면 formal.js `checkResultOf`). 건의 대화 글에는 `checks: [{ checkpoint, ok, note }]`(✓ · ✗ 목록)와
  `checkpointCheck`.

### 템플릿 폴더 전달

- 건 작업 폴더를 만들 때(mailWork.js makeFolder) 프로세스 전체 + 그 건 레인들의 템플릿 폴더를 **읽기 전용 참조 자리**로 붙인다
  (refs.js add, 그 사람이 읽을 수 있는 폴더만 — 못 읽는 것은 빼고 기록).
  자리 이름은 `템플릿/<label>`. 붙인 것 · 뺀 것은 폴더 settings.work.templates `[{folderId, label, slot?, state:'ok'|'skipped', why?}]`.
- 데스크톱 CLI: steps.js `prepare()` 응답에 `templates: [{ folderId, label, slug, path, url, token, gitUrl, readOnly: true }]`(스킬 폴더처럼
  읽기만 하는 git 주소 · 토큰, 담당자가 지금 읽을 수 있는 폴더만 — 프로세스 전체 + 그 단계 레인) + 프롬프트 한 줄. 데스크톱(0.2.12, caps
  `templates: true`)은 작업 폴더의 `.pgl-templates/<자리 이름>/` 에 읽기 전용으로 두고 커밋하지 않는다.
- 자리 이름(검토, 서버 agents.js `templateDir(label, folderId)` = 데스크톱 runner/templates.js `dirOf` — 프롬프트가 같은 이름을 말한다):
  NFC, 경로에 못 쓰는 글자(`\ / : * ? " < > |` · 제어 글자)는 `-`, 앞뒤 공백과 맨 앞의 점을 빼고 80자. 남은 것이 비거나 점과 공백뿐이면
  `template-<폴더 id 의 16진 글자 앞 8자>`(id 가 없으면 `template`). 데스크톱은 같은 이름이 겹치면 ` (2)` … 을 붙인다. 데스크톱은 `.pgl-templates/` 바로 아래
  한 폴더가 아니면 두지 않고 건너뛴다(로그만).
- 작업 토큰은 그 job 이 받은 템플릿 폴더만 읽을 수 있다(pro_local_jobs.sent_templates, devices.js gitAccess — 읽을 때마다 권한 다시 확인,
  쓰기 없음). (검토) 템플릿 폴더 읽기는 job state 가 `offered` · `running` 일 때만(그 밖은 'this job is over' — 그 job 의 작업 폴더 자체는
  끝난 뒤에도 읽힘). sent_templates 는 job 을 내줄 때(jobs.js offer)마다 그때의 목록으로 덮고(빈 목록도), 다시 대기열에 넣을 때(enqueue 의 again)
  다른 열처럼 `[]` 로 비운다.
- (검토 2회차 N1) SQL 069 를 배포 전에 돌리는 순서는 그대로다. 그 열이 아직 없는 DB 에서는 jobs.js 가 그 열을 이름한 문장이 42703(undefined
  column)으로 거절되면 그 열 없이 다시 보내고(`LATE_COLUMNS`), 한 번만 로그를 남긴다. 그 열은 10분마다 다시 써 본다. 그동안 job 에 받은
  템플릿 목록이 남지 않으므로 작업 토큰은 템플릿 폴더를 읽지 못한다. offer 의 기록이 다른 까닭으로 실패하면 job 을 `offered` 에 두지 않고
  그 offer 일 때만 `queued` 로 되돌린다.

### B 가 내는 것(참고 — B 가 고정)

```
GET  /ontology/processes/:proc/bpmn?entry&at → { xml, lanes:[{ role, label, people[], agents[], mode, effectiveMode, folders, warn? }], tasks:[{ key, elementId }] }
     — folders 는 개수(number). (검토) effectiveMode: 그 레인 활동들의 agentMode 가 함께 도는 꼴(다르면 'mixed'), mode 는 저장한 것(없으면 'person').
       warn: 'no_person' · 'several'(맡을 사람) — 'no_agent' 는 더 내지 않는다(빈 목록 = 업무 에이전트)
POST /ontology/processes/:proc/simulate { start?, amount?, choices?, offline?[], starter?, mode? }
     → { steps:[{ task, lane, kind, person?, agent?, tried[], waitMinutes?, then?, folders[], form?, checkpoints[], stop?, why?, pinned, typicalMin? }],
         summary:{ people, agents, stops, minutes }, warnings:[{ kind, at, text }], limited }
     — (검토) agent null 이면 then: 'wait'(기다리는 레인) | 'person'. stop: 'wait'(담당자 컴퓨터를 기다림) · 'no_agent'(돌릴 에이전트 없음 — 담당자가
       직접, 초안 단계도) · 'ask' · 'draft_first' · 'no_person'. 빈 목록 = ['onto'](활동 자체의 deepagents · cliagents 도 업무 에이전트로 — 엔진과 같게).
     — (검토) limited: 회사 관리자가 아니면 true — procbpmn.js limitedView: steps[].tried 는 [], folders[] 에 readable 없음,
       warnings 에 folder_unreadable 없음. 걸음 · kind · person · agent · stop · why · summary 는 같다.
     — (체크포인트 하나) 걸음의 `checkpoints` 는 일 정의의 목록 하나(옛 `checklist` · `done` 둘 대신). 체크포인트가 없는 단계의 경고는
       kind `no_checkpoints`(「체크포인트(완료 기준) 없는 단계」 — 옛 `no_done`).
GET  /ontology/classic?q=&offset=&limit= → { defs:[{ id, name, description, steps, savedAt, linked, stale, proc, linkedAt? }], max, q, offset, more, next }
     — (검토) q: 이름 · id 찾기(서버에서, ilike — %·_ 는 글자 그대로), 한 쪽 LIST_PAGE(100, limit 최대 200), more · next(다음 offset 또는 null).
       목록을 읽을 때 맥박이 멎은 회사의 작업을 넘겨받는다(resumeStale)
POST /ontology/classic/plan { ids[] } → { plans:[{ id, ops, lossy[], merges[], linked?, stale?, … }], canApply }
POST /ontology/classic/apply { ids[], again?[] } → { job, req, queued?, resumed? }   (작업 테이블 /ontology/jobs/:id)
     — (검토) again: ids 가운데 옮긴 뒤 정의가 바뀐 것(stale)을 지금 정의대로 다시 옮길 것. 400: ids 가 QUEUE_MAX(1,000) 넘음 · 돌고 있는
       작업의 대기열(queue + batch)에 다 들어가지 않음(하나도 넣지 않음).
     — (검토 2회차 N4) req: 이 요청의 id(uuid). 이 요청의 대기열 항목과 결과마다 실린다 — 화면은 결과를 req 로 거른다.
     — (검토 2회차 N7) 「가득 참」 400 은 돌고 있는 작업에 이 정의들을 넣으면 QUEUE_MAX 를 넘을 때만. 넣기 UPDATE 가 행을 못 찾은 뒤 다른 요청이
       작업을 막 시작했으면(자리가 있음) 다시 넣어 본다 — START_TRIES(5)번까지, 그래도 못 하면 409.
GET  /ontology/jobs/:id → 작업 행(kind classic: detail { queue, batch, results, feed, owner, beat, heldAt?, stuck, takeover?, by }) + resumed?
     — (검토) 돌고 있는 classic 작업의 맥박이 LEASE_SEC(120 s) 넘게 멎었으면 이 요청이 넘겨받는다(조건부 UPDATE — 한 서버만) → resumed: true.
       (검토 2회차 N2) 맥박은 뛰는데 정의 하나를 HOLD_SEC(600 s) 넘게 들고 있는 작업(`heldAt < beat − HOLD_SEC` — 그 옮기기가 멈춤)도 넘겨받는다
POST /ontology/edit/material { materials: [{ kind, id }] (최대 5), words? }  (예전 꼴 { kind, id, words } 도 받음)
     → 말로 고치기와 같은 미리 보기 + material(첫 재료) · materials: [{ kind, id, name }]
     — (검토) kind: procedure(문서 절차 key) · document(문서 이름 또는 key — 그 문서의 절차, 여럿이면 parts) · suggestion(관리자만 — 아니면
       403) · mail(그 사람의 메일 카드 — mailFlow.js cardByRef, 카드 id 또는 메일 id. 제목 · 할 일 · 메일 앞 1,500자, 남의 것은 404).
       classic → 400(「Classic 정의」 가져오기로). 같은 참조는 한 번, 6개 이상은 400. 재료 하나에 new_process 가 있고 말이 없으면 모델 없이
       planOps, 아니면 planEdit(모델이 materials 를 모두 읽음)
```

(검토) apply 결과 — `detail.results[]` 의 한 항목: `{ id, name?, state, proc?, steps?, drafts?, lanes?, lossy?, why?, by, again?, req?, stuck? }`, 최근
RESULTS_MAX(500) 개만. state: `made` · `reimported`(again — 같은 키의 프로세스를 지금 정의로, 「새 프로세스」 행은 하나 더 — 아래) · `linked`(이미, 바뀐 것 없음 —
쓰기 없음) · `stale`(바뀌었지만 again 이 아님 — 그래프 쓰기 없음, 연결에 stale 표시만) · `failed`(why) · `missing`. reimported 의 `lanes` 는
`{ set, kept? }`(이 프로세스에 레인 행이 이미 있는 역할은 kept — 덮지 않음), 지금 정의에서 빠진 단계를 지도에서 뺐으면 `retired[]`(말로 만든 일
· 지난 건 없음 · 다른 프로세스가 안 씀일 때만 — removeSaid 와 같은 규칙. `editmap.js retiredOf`, 원장 facts · 「새 프로세스」 고친 기록 메모에도 남음). 화면(formal.js
`classicOutcome(results, ids, names, { req, queue, batch })`)은 이번 요청(req)의 ids 마다 마지막 결과만 보고, 실제로 옮긴 것(made · reimported)만
센다. (검토 2회차 N4) 이 요청의 정의가 queue · batch 에도 결과에도 없으면(결과가 RESULTS_MAX 밖으로 밀려남) `gone` — 기다리지 않고 「결과가
너무 많아 일부만 남았어요」. req 가 없는 응답(예전 서버)은 정의마다 마지막 결과(예전처럼). stuck: 넘겨받으며 실패로 둔 정의(아래).

(검토 2회차 N9) 다시 옮기기(reimported)의 「새 프로세스」 행: 앞 행은 그대로 두고(args · at 그대로), 그래프에 쓴 시각과 같은 `graphNow()` 를
at 으로 한 new_process 행을 하나 더한다(SQL 변경 없음 — `pro_corrections.at` 에 그 시각을 넣는다). 읽을 때(refine.js `currentRows` — applyCorrections
· saidWays 가 씀) validAt 까지의 행 가운데 가장 늦은 new_process 행의 args 가 첫 행 자리에 선다: 그 뒤에 사람이 고친 것은 예전처럼 그 위에
놓이고, 다시 옮기기 전 시각(건의 map_pin · `?at=`)은 첫 행만 읽어 그때의 흐름이다. 되돌리기(removeCorrection)는 new_process 행을 어느 것이든
409(「이 프로세스 지우기」로), 이 프로세스 지우기(removeSaid)는 그 프로세스의 행을 모두 지운다. 「다듬기」의 고친 기록 목록에서 앞 행은
`earlier: true` · 「— 앞선 정의(그 전에 시작한 건 · 그때의 지도가 써요)」. 바뀐 것이 없는 다시 적용(linked)이나 하다 멈춘 실행을 다시 돌 때는
행을 더하지 않는다.

(검토) 작업 행(`pro_onto_jobs` kind classic, 회사마다 running 하나 — sql/071 색인) — classic.js:
- `detail.queue[]` 항목 `{ id, by: { id, email, name? }, again?, req? }`(`itemsOf` · `itemOf` — 예전 꼴(id 만)은 작업 주인의 것, req 는 요청 id 꼴일 때만). 대기열은 모든 요청을
  합쳐 QUEUE_MAX — 넣기는 같은 UPDATE 의 조건(`queue + batch + n <= QUEUE_MAX`)이라 동시에 두 요청이 넘을 수 없다.
- 한 번에 RUN_MAX(50)개를 `detail.batch`(손에 든 것)로 옮기고, 하나 끝날 때마다(`finishItem` — 임자 · 첫 항목이 맞을 때만) batch 에서 빼고
  결과를 더하며 `stuck` 을 0 으로.
- `detail.owner`(그 실행의 토큰) · `detail.beat`(DB 시각, BEAT_MS 30 s 마다). 맥박이 LEASE_SEC 넘게 멎으면 `resumeStale`/`claim` 이 조건부
  UPDATE 로 owner 를 바꾸고 stuck + 1, batch 부터 다시 돈다(옮기기는 같은 키라 다시 해도 하나). stuck 이 STUCK_MAX(3) 이면 batch 의 첫 정의를
  failed 로 두고 이어 간다. 넘겨받기는 화면의 GET /ontology/jobs/:id · 다음 apply · 목록 GET 에서. 임자가 바뀐 옛 실행은 다음 쓰기에서 멈춘다.
  예전의 「15분 멈추면 failed」(STALE_MIN)는 없앴다.
- (검토 2회차 N2) 맥박(`beater`)의 UPDATE 가 행을 찾지 못하면(owner 가 바뀜 · 작업이 끝남) 임대를 잃은 것 — 맥박을 멈추고 실행은 다음 정의 전에
  멈춘다. 정의를 옮기기 직전에 `holdItem`(임자이고 그 정의가 batch 의 첫 항목일 때만 — 아니면 멈춤)이 `detail.heldAt`(DB 시각)을 남기고,
  finishItem 이 지운다. 넘겨받기의 조건은 「맥박이 LEASE_SEC 넘게 멎음」 또는 「`heldAt < beat − HOLD_SEC`(맥박은 뛰는데 한 정의를 HOLD_SEC 넘게
  듦)」. 뒤의 것으로 넘겨받으면(`detail.takeover: 'held'`, 앞의 것은 'beat') 그 정의를 곧바로 `{ state:'failed', stuck:true, why }`(STUCK_MAX
  와 같은 결과)로 두고 나머지를 이어 간다. 옛 실행의 옮기기가 늦게 끝나도 finishItem 이 임자가 아니라 결과를 쓰지 않는다. 한 batch 의 항목을
  하나도 읽지 못하면 연결을 돌려준 뒤 다음 batch 를 다시 꺼낸다(재귀 없음). 목록의 offset 은 OFFSET_MAX(100,000)까지.
- 정의마다 `item.by` 로(그 사람의 언어 — withLang) 옮긴다: pro_def_links.by_user · pro_corrections.by_user · 결정 원장 user 가 그 사람.

B 의 시뮬레이션 · BPMN 은 레인을 `lanesOf` · `laneFor` 로, 에이전트를 `pickAgent` 로 읽는다(쓰기 없음). B 의 라우터는
`server/routes/ontologyFormal.js` 의 `export function ontologyFormalRoutes(auth)` — A 가 server/index.js 에 등록해 둔다(파일이 아직
없으면 건너뛰는 import). `contractOf(view, entry, theta, { …, lanes })` 는 lanes(freezeLanes 결과)를 받아 활동마다 `lane` 을 싣는다(기준은
`checkpoints` 하나 — `done` 은 싣지 않는다).

### 채택(검토)

```
POST /ontology/processes/status { key, status: 'adopted'|'suggested'|'paused', name?, reason?, warnings?, ack? }   (관리자)
```
- status 가 `adopted` 이면 서버가 언제나 화면과 같은 점검을 다시 건다(routes/ontology.js `adoptWarnings` = simulateProcess 를
  `mode:'adopted'` 로 + `noHandoffOf`(넘길 사람 없는 AI 레인 — 화면 formal.js noHandoff 와 같게)). body 에 `ack` 칸이 아예 없고 경고가 있으면
  409 `{ warnings, check:'refresh' }`(점검을 보여 주지 못하는 이전 화면 · 스크립트 — 「화면을 새로 고친 뒤 …」), 경고가 있는데 `ack !== true` → 409
  `{ warnings, check:'ack' }`, `warnings`(화면이 본 수) < 서버의 수 → 409 `{ warnings, check:'stale' }`. 받아들이면 원장 facts.warnings 는
  서버의 수, 원장 제목의 이름은 그래프의 `b.name`(body 의 `name` · `warnings` 는 남기지 않는다 — change case-control-authz). 스크립트는 `ack:false` 로
  한 번 보내 409 의 `warnings` 를 읽고 `ack:true, warnings` 로 다시 보낸다. 점검이 오류로 끝나면 503(단계 그대로) — 흐름이 없는 루틴 · 없는 프로세스(상태 있는 오류)만 점검 없이 지나간다.
- 화면(C): 채택 전 점검(OntoSimPanel mode adopt)은 고른 단계와 상관없이 `mode:'adopted'` 로 시뮬레이션하고, emit
  `adopt({ status, reason, warnings: 화면에 보인 경고 수, ack })`. (검토 2회차 N8) 점검의 요청 몸은 `{ mode:'adopted', typical:false }` 뿐이다
  (formal.js `ADOPT_SIM` · `simBody` — adoptWarnings 와 같은 입력; 한 걸음씩 보기의 시작 일 · 금액 · 꺼 둔 컴퓨터는 보내지 않음). 409 를 받으면
  지도 화면(ProcessMapView adoptFromSim)이 점검을 다시 걸고(`recheck`) 확인을 비우며 서버의 말을 `notice` 로 보인다 — 새 경고 수로 다시 확인. 「운영 › 이 프로세스의 단계」의 올리기(관찰 → 제안 · 무엇이든 → 자동)는
  같은 점검을 연다(`target` = 누른 단계), 내리기는 바로.

### 건 다루기 · 카드에서 시작(change case-control-authz)

```
POST /ontology/cases/:id/move  { task, reason?, confirm?, messageId? }   (건을 맡은 사람 · 관리자)
POST /ontology/cases/:id/habit { to, accepted, messageId? }               (건을 맡은 사람 · 관리자)
GET  /ontology/cases/:id       → { …건, bindings, controls: { mine } }
POST /ontology/cases           { proc, entry, messageId?, picks? [, subject, body, from, customer — 카드 없이 시작할 때만] }
```
- 옮기기 · 습관 답은 run.js `moveByPerson` · `answerHabit` 이 먼저 runmode.js `mayControl`(멈추기 · 되감기 · 단계 정하기 · 맡는 사람 바꾸기와
  같은 하나 — `controlOf` → 'owner' | 'admin' | null)로 확인한다. 아니면 403, 꼭 하는 단계 확인(steprule.js guardMove)도 원장도 없다. 받아들인
  옮기기는 원장 `ontology.case.move` facts `{ case, task, as: owner|admin, via: move|habit }`.
- 습관 답: 요청의 `p` · `from` 은 읽지 않는다. `pro_onto_answers.from_task` · `p` 는 run.js `habitAnswerOf` — 그 건이 마지막으로 끝낸 일과 지도에서
  그 일 → `to` 의 비율(없으면 0, 끝낸 일이 없으면 빈 값). `accepted:true` 는 그 나가는 길의 `to` 만(아니면 409 — 옮기기는 move 로).
- 카드에서 시작(`messageId` 가 자기 카드): entryCard.js `requestFromCard(카드 content, { proc, entry })` — 제목 · 본문 · 보낸 사람 · 고객 ·
  종류(source) · 파일 이름은 카드에서, `entry_odds` 는 카드의 그 프로세스 판정(`choice` · `choices`)에 `task: entry`, `p`(후보에 있으면 그 값, 없으면
  null), `picked: true`. 카드가 묻지 않은 프로세스 → 400(잡은 카드는 놓음). 카드에 남는 `choice` 도 이 값. `messageId` 없이 → `kind:'manual'`,
  `entry_odds` null, 제목 · 본문 등은 사람이 적은 글. `messageId` 가 있는데 자기 카드가 아니면(없는 · 남의 카드) 404 — 건을 만들지 않는다.

### 그래프에 남기는 시각(검토)

`graphNow()`(clock.js — editmap.js 도 내보냄) = DB 의 `now()`(UTC). createSaid(새 프로세스 — 말 · 재료 · Classic 옮기기 · 다시 옮기기)와
removeSaid(지우기)가 `validFrom` 으로 쓴다(서버의 `new Date()` 대신). 아래 「엔진에 대해 알아 둘 것」의 둘째 항목 때문이다. (검토 2회차) 그래프에
validFrom 을 정해 쓰는 다른 길도 같다: roles.js saveRole · timers.js syncSchedule · addProcessTimer · setTimerStatus · ways.js setRoutineAutonomy.
다시 옮긴 「새 프로세스」 행의 at 도 그 쓰기와 같은 값.

## 알려 둘 한계(트랙 A)

- 건 시작 때 맡을 사람 고르기(bindings.js)는 레인을 모른다: 레인이 업무 에이전트에게 끝까지 맡긴 역할도 시작 카드에서 사람을 고른다
  (그 단계는 사람을 기다리지 않는다 — mapengine createItem 의 에이전트 단계는 사람 없이 열림).
- 레인이 정한 에이전트 단계(AI 끝까지 · 업무 에이전트)는 스냅샷 BPMN 에서도 그 역할의 레인에 남는다(전에는 「업무 에이전트」 레인으로 옮겨 감).
- 데스크톱이 실제로 연결돼 있는지는 고를 때 보지 않는다(DB caps) — 고른 CLI 의 데스크톱이 꺼져 있으면 jobs.js route 가 기다리거나 넘긴다.
- 서버 메모리에 프로세스별 상태를 두지 않는다(레인 · 고정 · 고른 결과 모두 DB). 원래 있던 것(mailWork making · mapengine chains 의 같은 서버
  안 직렬화)은 그대로. Classic 옮기기 작업의 실행은 받은 BFF 안에서 돌지만 상태는 모두 작업 행에 있다(위 「작업 행」).

## 엔진에 대해 알아 둘 것(실제 Ontological 엔진 확인, `server/scripts/check-formal-graph.mjs` · `openspec/specs/process-map-formal/e2e/results/real-engine.txt`)

- 엔진은 ORDER BY 없는 MATCH 의 행을 저장 순서로 주고, 그 순서는 쓰기마다 바뀐다(메모리 대역은 늘 만든 순서). 그 순서를 흐름의 순서로 읽지
  않는다 — 레인 목록은 흐름 순서(`rolesInFlow`), 레인 고정 해시는 역할 이름 순, 지운 일 목록은 프로세스의 순서로 다시 정렬한다.
- 엔진은 모든 MATCH 를 DB 의 지금 시각에 읽는다. 시계가 앞선 서버가 `validFrom` 을 제 시계로 찍으면 그 노드는 DB 에서는 아직 미래라, 뒤따르는
  MATCH(HAS_TASK · 일 정의 초안 · validFrom 없는 SET)가 아무것도 찾지 못해 오류 없이 빠진다. 그래서 `graphNow()` 가 있다.
