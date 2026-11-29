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
laneOf(procKey, role, { task? }) → {
  mode: 'person' | 'draft' | 'complete',   // 사람 / AI 초안 먼저 / AI 끝까지
  agents: string[],                        // 위 이름, 우선순위 순서
  waitMinutes: number | null,              // 못 쓸 때: null = 다음 순위로 바로, n = n 분 기다린 뒤 다음 순위
  folders: [{ folderId, label }],          // 이 레인의 템플릿 폴더(읽기 전용 참조) — 프로세스 전체 폴더는 processFolders 로 따로
  from: 'task' | 'process' | 'company' | null   // 어디서 온 설정인가(null = 설정 없음, 기본값)
}
```

읽는 순서: 일 정의에 직접 적은 에이전트(`from:'task'`) → (프로세스, 역할) → (`*`, 역할) = 회사 기본 → 없음(`from:null`,
mode `person`, agents `[]`). 프로세스 전체 템플릿 폴더는 role `*` 줄(`processFoldersOf(procKey)`).

표 `pro_lane_agents`(SQL 069) — 이력 표(047 `pro_edge_conditions` 처럼): 저장할 때마다 한 줄, (tenant, proc_key, role) 마다
가장 늦은 줄이 지금 설정. 지우기는 `cleared=true` 한 줄. `proc_key='*'` = 회사 기본, `role='*'` = 프로세스 전체(폴더만 씀).

## 에이전트 고르기 — `server/lib/localAgents/agents.js`

```
pickAgent(list, device, { waitMinutes? }) → {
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
`device` = DB `pro_local_devices` 한 줄 꼴 `{caps:{clis:{…}}, prefs:{enabled}}`(여러 대면 담당자의 가장 최근 것). 데스크톱 연결은
hub.js 메모리라 풀이는 DB caps 까지 — 실제로 연결이 없으면 기존 위임(steps.js delegate)이 맡는다.

## HTTP

모두 회사(테넌트) 안. 읽기는 로그인한 사람, 쓰기(PUT)는 회사 관리자(다른 ontology 관리 경로와 같은 검사 — 아니면 403).

### 레인

```
GET /ontology/processes/:proc/lanes
  → { lanes: [{ role, mode, agents, waitMinutes, folders, from }],   // 프로세스의 역할마다(지도의 역할 순서), from 은 위와 같음
      processFolders: [{ folderId, label }] }                       // 프로세스 전체 템플릿 폴더

PUT /ontology/processes/:proc/lanes            (관리자)
  body { role: string | '*', scope: 'process' | 'company', mode?, agents?, waitMinutes?, folders?, clear?, reason? }
    role '*'           → 프로세스 전체 템플릿 폴더(folders 만 읽음)
    scope 'company'    → proc_key '*' 로 저장(이 회사의 모든 프로세스에서 그 역할의 기본)
    clear: true        → 그 설정을 비움(cleared 줄)
  → GET 과 같은 꼴(저장 뒤 다시 읽은 것)
  400: agents 1순위가 deepagents · cliagents, 모르는 이름, mode 값이 틀림, 폴더를 읽을 수 없음(folders[].folderId 가 관리 폴더가 아님)
```

레인 설정은 **새 건부터** 걸린다: 건이 시작될 때 그 건의 레인을 `pro_po_cases.lanes`(SQL 070)에 고정하고, 진행 중인 건은 고정한
것을 그대로 쓴다.

### 단계 설정

```
PUT /ontology/tasks/:key/settings              (관리자)
  body { done?: string[], checkpoints?: string[], runner?: 'person' | 'draft' | 'agent' }
    — 일 정의의 머리말만 바꾸고 본문은 그대로(agents.js withFront). 빈 목록은 그 키를 지움. 항목은 앞뒤 공백 없앤 글, 최대 20개 · 200자.
  → { task: { key, name, done: string[], checkpoints: string[], runner, pinned, definition_md } }
```

일 정의 머리말 `done:` = 완료 기준(Definition of Done) 목록, `checkpoints:` = 체크리스트(화면 이름 「체크리스트」). 그래프 Task 에도
`done`(JSON 글) 속성(store.js SCHEMA) — installGraph 가 빠진 속성을 더한다.

### 실행에서 완료 기준

- 에이전트 단계: finishStep 이 결과를 `done[]` 항목마다 판단한다(체크포인트와 같은 판단). 못 채운 항목이 있으면 끝내지 않고 **초안으로
  사람에게**(기존 초안 넘기기와 같은 길) — 까닭은 `unmet[]`.
- 사람 단계: 제출 화면이 완료 기준을 체크 목록으로 보인다. 체크하지 않은 것이 있으면 제출 전에 한 번 묻는다(화면 = C).
  서버는 막지 않는다(제출 body 의 `doneChecked?: string[]` 를 기록만 한다).
- 단계 · 할 일 응답에 붙는 것(C 가 읽음): `done: string[]`, `checklist: string[]`(= checkpoints), `lane: { role, mode, agents, from }`,
  에이전트 단계 결과에는 `doneCheck: { met: string[], unmet: string[] } | null`.

### 템플릿 폴더 전달

- 건 작업 폴더를 만들 때(mailWork.js makeFolder) 프로세스 전체 + 그 건 레인들의 템플릿 폴더를 **읽기 전용 참조 자리**로 붙인다
  (refs.js add, 그 사람이 읽을 수 있는 폴더만 — 못 읽는 것은 빼고 기록).
- 데스크톱 CLI: steps.js `prepare()` 응답에 `templates: [{ folderId, label, gitUrl, readOnly: true }]`(스킬 폴더처럼 읽기 전용 git
  주소, 담당자가 읽을 수 있는 폴더만) + 프롬프트 한 줄.

### B 가 내는 것(참고 — B 가 고정)

```
GET  /ontology/processes/:proc/bpmn?entry&at → { xml, lanes:[{ role, label, people[], agents[], folders, warn? }], tasks:[{ key, elementId }] }
     — folders 는 개수(number)
POST /ontology/processes/:proc/simulate { start?, amount?, choices?, offline?[], starter?, mode? }
     → { steps:[{ task, lane, person?, agent?, tried[], folders[], form?, checklist[], done[], stop?, why?, pinned, typicalMin? }],
         summary:{ people, agents, stops, minutes }, warnings:[{ kind, at, text }] }
GET  /ontology/classic → { defs:[{ id, name, steps, linked?, stale? }] }
POST /ontology/classic/plan { ids[] } → { plans:[{ id, ops, lossy[], merges[] }] }
POST /ontology/classic/apply { ids[] } → { job }   (작업 표 /ontology/jobs/:id)
```

B 의 시뮬레이션 · BPMN 은 레인을 `laneOf` 로, 에이전트를 `pickAgent` 로 읽는다(쓰기 없음).
