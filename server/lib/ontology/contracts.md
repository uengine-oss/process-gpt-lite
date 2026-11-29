# 정식 프로세스(지도 · BPMN · 레인 · 완료 기준 · 시뮬레이션) — 트랙 사이 계약

녹화 rec-1815(2026-11-29) 반영 작업을 세 트랙이 나눠 한다. 트랙 A(레인 · 단계 설정 · 실행 반영)가 이 파일을 먼저 적고,
B(Classic 옮기기 · BPMN · 시뮬레이션)와 C(화면)는 이 모양을 따른다. 바꿀 때는 이 파일부터 고친다.

원칙: 뜻(일 정의 · 완료 기준 · 체크리스트)은 그래프에, 회사 운영 설정 · 기록(레인 설정 · 건에 고정한 레인)은 Supabase pro_* 에.
proc_def · todolist 는 고치지 않는다. 모든 상태는 DB 에 — 서버 프로세스 메모리에 프로세스별 상태를 두지 않는다(여러 대여도 같게).

## 에이전트 이름

`agents[]` 의 각 값은 아래 문자열 중 하나(순서 = 우선순위, 앞이 먼저).

| 값 | 뜻 |
|---|---|
| `local:claude-code` · `local:codex` · `local:openhands` | 담당자 컴퓨터(데스크톱)의 CLI |
| `onto` | 업무 에이전트(서버) |
| `deepagents` · `cliagents` | 서버 에이전트 — **1순위로는 못 둔다**(2순위부터, 1순위면 PUT 이 400) |

## 레인 설정 — `server/lib/ontology/lanes.js`

```
laneOf(procKey, role, { def? }) → {          // def: 그 일의 taskDefinition() 결과(있으면 1 을 본다)
  mode: 'person' | 'draft' | 'complete',   // 사람 / AI 초안 먼저 / AI 끝까지
  agents: string[],                        // 위 이름, 우선순위 순서
  waitMinutes: number | null,              // 못 쓸 때: null = 다음 순위로 바로, n = n 분 기다린 뒤 다음 순위
  folders: [{ folderId, label }],          // 이 레인의 템플릿 폴더(읽기 전용 참조) — 프로세스 전체 폴더는 processFolders 로 따로
  from: 'task' | 'process' | 'company' | null   // 어디서 온 설정인가(null = 설정 없음, 기본값)
}
```

읽는 순서(mode · agents · waitMinutes):
1. 일 정의가 직접 정함(`from:'task'`) — 머리말 `agent: local:*`(PUT /ontology/tasks/:key/agent 로 고른 CLI) 이거나 `lane: own`
   (단계 패널의 「이 일만」, PUT …/settings `lane:'own'`). mode 는 그 일의 runner(person→person · draft→draft · agent→complete).
2. (프로세스, 역할) 행(`from:'process'`) → 3. (`*`, 역할) 행 = 회사 기본(`from:'company'`)
4. 없음(`from:null`) — mode 는 일 정의의 runner(일을 안 주면 `person`), agents `[]` = 지금처럼(업무 에이전트).
folders 는 1 과 상관없이 레인 행(2, 없으면 3)에서. 프로세스 전체 템플릿 폴더는 role `*` 행 — `processFoldersOf(procKey)`.

같은 파일의 다른 내보내기(B · 실행이 씀):
```
lanesOf(procKey, roles[])        → { lanes:[{ role, mode, agents, waitMinutes, folders, from }], processFolders }  // GET 과 같은 꼴
freezeLanes(procKey, roles[])    → { at, processFolders, roles: { [role]: { mode, agents, waitMinutes, folders, from } } }  // 건에 고정할 것
laneFor(frozenOrNull, role, def) → 위 laneOf 꼴(일 정의 def = taskDefinition() 결과, 1 이 먼저)
stepPlan(def, lane, { adopted }) → { kind: 'agent'|'draft'|'person', local: {agent, offline, serverAgent, waitMinutes, agents}|null }
```

테이블 `pro_lane_agents`(SQL 069) — 이력 테이블(047 `pro_edge_conditions` 처럼): 저장할 때마다 한 행, (tenant, proc_key, role) 마다
가장 늦은 행이 지금 설정. 지우기는 `cleared=true` 한 행. `proc_key='*'` = 회사 기본, `role='*'` = 프로세스 전체(폴더만 씀).

## 에이전트 고르기 — `server/lib/localAgents/agents.js`

```
pickAgent(list, devices, { waitMinutes? }) → {   // devices: 한 대 또는 여러 대(담당자의 연결된 데스크톱 전부)
  agent: string | null,      // 고른 것(위 이름). 아무것도 못 고르면 null
  serverAgent: string,       // 데스크톱이 꺼졌을 때 넘길 서버 에이전트(목록에서 첫 서버 에이전트, 없으면 'onto')
  local: boolean,            // agent 가 local:* 인가
  offline: 'server' | 'wait',// 기존 꼴(normalize) 그대로 — waitMinutes 있으면 'wait'
  waitMinutes: number | null,
  tried: [{ agent, why }]    // 고른 것 앞에서 건너뛴 것과 까닭
}
```

`tried[].why` 값: `no_device`(담당자 컴퓨터 없음 · 꺼짐) · `disabled`(컴퓨터가 일 받기 끔) · `not_installed`(그 CLI 없음) ·
`not_runnable`(설치됐지만 돌릴 수 없음 · 로그인 안 됨) · `not_first`(deepagents · cliagents 가 1순위에 있음 — 2순위부터만) ·
`unknown`(모르는 이름). 화면 말은 C 가 정한다.
목록을 앞에서부터 본다: 로컬 CLI 는 담당자의 데스크톱 하나라도 돌릴 수 있으면(canRun) 그것, 서버 에이전트는 늘 쓸 수 있음(단 deepagents ·
cliagents 가 맨 앞이면 `not_first` 로 건너뜀). `devices` = DB `pro_local_devices` 행 꼴 `{caps:{clis:{…}}, prefs:{enabled}}`(끊은 것 빼고).
데스크톱 연결은 hub.js 메모리라 풀이는 DB caps 까지 — 고른 CLI 의 데스크톱이 실제로 꺼져 있으면 기존 길(jobs.js route: waitMinutes 있으면
기다림, 없으면 serverAgent 로 위임)이 맡는다. 고른 결과는 todolist.agent_config.local_pick `{agent, tried, at}` 에 남는다.

## HTTP

모두 회사(테넌트) 안. 읽기는 로그인한 사람, 쓰기(PUT)는 회사 관리자(다른 ontology 관리 경로와 같은 검사 — 아니면 403).

### 레인

```
GET /ontology/processes/:proc/lanes
  → { lanes: [{ role, mode, agents, waitMinutes, folders, from, extra? }],   // 프로세스의 역할마다(지도의 역할 순서), from 은 위와 같음
                                                                    // mode null = 레인에 정하지 않음(일 정의대로) · extra: 지도에는 없는 역할의 설정
      processFolders: [{ folderId, label }] }                       // 프로세스 전체 템플릿 폴더

PUT /ontology/processes/:proc/lanes            (관리자)
  body { role: string | '*', scope: 'process' | 'company', mode?, agents?, waitMinutes?, folders?, clear?, reason? }
    role '*'           → 프로세스 전체 템플릿 폴더(folders 만 읽음)
    scope 'company'    → proc_key '*' 로 저장(이 회사의 모든 프로세스에서 그 역할의 기본)
    clear: true        → 그 설정을 비움(cleared 행)
  → GET 과 같은 꼴(저장 뒤 다시 읽은 것)
  400: agents 1순위가 deepagents · cliagents, 모르는 이름, mode 값이 틀림, 폴더를 읽을 수 없음(folders[].folderId 가 관리 폴더가 아님)
```

레인 설정은 **새 건부터** 걸린다: 건이 시작될 때 그 건의 레인을 `pro_po_cases.lanes`(SQL 070)에 고정하고, 진행 중인 건은 고정한
것을 그대로 쓴다.

### 단계 설정

```
PUT /ontology/tasks/:key/settings              (관리자)
  body { done?: string[], checkpoints?: string[], runner?: 'person' | 'draft' | 'agent', lane?: 'own' | 'follow' }
    — lane 'own' = 이 일은 레인 설정을 따르지 않음(「이 일만」), 'follow' = 레인을 따름(머리말 lane 지움). 안 주면 그대로.
    — 일 정의의 머리말만 바꾸고 본문은 그대로(agents.js withFront). 빈 목록은 그 키를 지움. 항목은 앞뒤 공백 없앤 글, 최대 20개 · 200자.
  → GET /ontology/tasks/:key 와 같은 꼴 { task, definition, parsed, labels, templates } — parsed 에 done[] · checkpoints[] · runner · lane
```

일 정의 머리말 `done:` = 완료 기준(Definition of Done) 목록, `checkpoints:` = 체크리스트(화면 이름 「체크리스트」). 그래프 Task 에도
`done`(JSON 글) 속성(store.js SCHEMA) — installGraph 가 빠진 속성을 더한다.

### 실행에서 완료 기준

- 에이전트 단계: finishStep 이 결과를 `done[]` 항목마다 판단한다(체크포인트와 같은 판단). 못 채운 항목이 있으면 끝내지 않고 **초안으로
  사람에게**(기존 초안 넘기기와 같은 길) — 까닭은 `unmet[]`.
- 사람 단계: 제출 화면이 완료 기준을 체크 목록으로 보인다. 체크하지 않은 것이 있으면 제출 전에 한 번 묻는다(화면 = C).
  서버는 막지 않는다 — 화면은 제출 values 안에 `doneChecked: string[]`(체크한 항목)을 넣어 보내고, 서버는 결과와 함께 남기기만 한다.
- 단계 · 할 일 응답에 붙는 것(C 가 읽음): GET /todos/:id 의 `step` 에 `done: string[]`, `checklist: string[]`(= checkpoints),
  `lane: { role, mode, agents, from } | null`. 에이전트가 만든 결과 · 초안(values)에는 `doneCheck: { met: string[], unmet: string[],
  notes: {[item]: string} }`(완료 기준이 있을 때만).

### 템플릿 폴더 전달

- 건 작업 폴더를 만들 때(mailWork.js makeFolder) 프로세스 전체 + 그 건 레인들의 템플릿 폴더를 **읽기 전용 참조 자리**로 붙인다
  (refs.js add, 그 사람이 읽을 수 있는 폴더만 — 못 읽는 것은 빼고 기록).
  자리 이름은 `템플릿/<label>`. 붙인 것 · 뺀 것은 폴더 settings.work.templates `[{folderId, label, slot?, state:'ok'|'skipped', why?}]`.
- 데스크톱 CLI: steps.js `prepare()` 응답에 `templates: [{ folderId, label, slug, path, url, token, gitUrl, readOnly: true }]`(스킬 폴더처럼
  읽기만 하는 git 주소 · 토큰, 담당자가 지금 읽을 수 있는 폴더만 — 프로세스 전체 + 그 단계 레인) + 프롬프트 한 줄. 데스크톱(0.2.9, caps
  `templates: true`)은 작업 폴더의 `.pgl-templates/<label>/` 에 읽기 전용으로 두고 커밋하지 않는다. 작업 토큰은 그 job 이 받은
  템플릿 폴더만 읽을 수 있다(pro_local_jobs.sent_templates, devices.js gitAccess — 읽을 때마다 권한 다시 확인, 쓰기 없음).

### B 가 내는 것(참고 — B 가 고정)

```
GET  /ontology/processes/:proc/bpmn?entry&at → { xml, lanes:[{ role, label, people[], agents[], folders, warn? }], tasks:[{ key, elementId }] }
     — folders 는 개수(number)
POST /ontology/processes/:proc/simulate { start?, amount?, choices?, offline?[], starter?, mode? }
     → { steps:[{ task, lane, person?, agent?, tried[], folders[], form?, checklist[], done[], stop?, why?, pinned, typicalMin? }],
         summary:{ people, agents, stops, minutes }, warnings:[{ kind, at, text }] }
GET  /ontology/classic → { defs:[{ id, name, steps, linked?, stale? }] }
POST /ontology/classic/plan { ids[] } → { plans:[{ id, ops, lossy[], merges[] }] }
POST /ontology/classic/apply { ids[] } → { job }   (작업 테이블 /ontology/jobs/:id)
```

B 의 시뮬레이션 · BPMN 은 레인을 `lanesOf` · `laneFor` 로, 에이전트를 `pickAgent` 로 읽는다(쓰기 없음). B 의 라우터는
`server/routes/ontologyFormal.js` 의 `export function ontologyFormalRoutes(auth)` — A 가 server/index.js 에 등록해 둔다(파일이 아직
없으면 건너뛰는 import). `contractOf(view, entry, theta, { …, lanes })` 는 lanes(freezeLanes 결과)를 받아 활동마다 `lane` · `done` 을 싣는다.

## 알려 둘 한계(트랙 A)

- 건 시작 때 맡을 사람 고르기(bindings.js)는 레인을 모른다: 레인이 업무 에이전트에게 끝까지 맡긴 역할도 시작 카드에서 사람을 고른다
  (그 단계는 사람을 기다리지 않는다 — mapengine createItem 의 에이전트 단계는 사람 없이 열림).
- 레인이 정한 에이전트 단계(AI 끝까지 · 업무 에이전트)는 스냅샷 BPMN 에서도 그 역할의 레인에 남는다(전에는 「업무 에이전트」 레인으로 옮겨 감).
- 데스크톱이 실제로 연결돼 있는지는 고를 때 보지 않는다(DB caps) — 고른 CLI 의 데스크톱이 꺼져 있으면 jobs.js route 가 기다리거나 넘긴다.
- 서버 메모리에 프로세스별 상태를 두지 않는다(레인 · 고정 · 고른 결과 모두 DB). 원래 있던 것(mailWork making · mapengine chains 의 같은 서버
  안 직렬화)은 그대로.
