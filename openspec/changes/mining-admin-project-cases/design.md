# ADR: 「마이닝」 화면에 프로젝트 건을 원천 필터(메일 · 프로젝트)와 함께 보인다 — 지도가 이미 센 것을 그대로 읽고, 구성원 누구나 본다

- 상태: 구현 완료(검수 대기)
- 날짜: 2026-12-09
- 근거: change 보드 승인 요청 A-1207-08 — 2026-12-09 14:23 PO · 검토자가 「승인」(B. 관리자 마이닝 화면에도 프로젝트 건을 원천별로 함께 보입니다)
- 결정 기록: D-1209-01(process-gpt `docs/decisions/2026-12.md`) — D-1207-24의 「관리자용 「마이닝」 화면은 메일 건만」을 넓힌다. D-1209-02 — 「마이닝」 화면은 구성원 누구나 보고 정하는 것만 관리자(PO 검수 피드백)
- 스펙: `openspec/specs/mining-suggestion` 「「마이닝」 화면은 프로젝트 건도 원천 표시와 함께 보이고, 원천 필터로 나눠 본다」(이 change의 ADDED 델타)

## Context

- 관리자용 「마이닝」 화면(`/mining`, 튜토리얼 20장 「따라 하기 3」)은 마이닝 서비스(process-miner)가 메일 건에서 찾은 추천만 보였다. 프로젝트에서 한 일은 12-04(`project-to-map`)부터 이 화면에서 빠졌다(`lib/mining/service.js` `scanPatterns`의 `isProjectCase` 거르기).
- 12-07 `project-process-preview`(#233)는 프로젝트의 위임 · 자발적 포크 · 병합을 그 일을 한 사람의 단계로 남겼다. 같은 날 `project-folder-view-handover`(#234)는 폴더 맡기기를 지도의 원천(`project_handover`)으로 더했다. 두 흐름은 「프로세스」 탭의 「다시 셈하기」 → 「새로 발견」에만 나온다(D-1207-24). 관리자 화면에 넣을지는 승인 요청 A-1207-08로 물었고, PO가 B를 골랐다.
- 이번 change가 할 일: 그 「새로 발견」의 데이터를 「마이닝」 화면에서도 원천별로 보이게 하는 것. 검수 때 PO 피드백(「마이닝은 자동으로 되는 것이며 관리자만 나오는건 아니다」)으로 화면 자체를 구성원 누구나 보게 했다(결정 7). 마이닝 알고리즘 · 묶음 규칙 · 「프로세스」 탭은 바꾸지 않는다(proposal 「범위 밖」).

## 기존 기능 · 이번에 더한 것

| 항목 | 기존 위치 | 이번 change |
|---|---|---|
| 메일 추천 목록 · 한 추천 · 확인 필요 · 대화 · 정식 등록 | `lib/mining/service.js` `list` · `get` · `unclassified`, `routes/mining.js`, `views/MiningView.vue` | **그대로 씀**(응답 · 동작 같음). 화면에서 원천 「메일」 표시만 더함 |
| 프로젝트 건의 기록 | `lib/projectMining.js`(`recordTurn` · `recordFork` → `handover_events`, 건 `project:<방>`) · `ontology/handoverSource.js`(`pro_project_handover_events` → 건 `handover:<id>`) | **그대로 씀** |
| 지도 셈이 읽는 사건 | `ontology/build.js` `loadEvents` | **넓힘** — `ask: false` 선택지: 이미 맞춘 이름(`pro_onto_labels`)만 읽고 모델에 묻지 않는다(`resolveLabels(…, { tries: 0 })`). 기본값은 그대로 |
| 지도의 프로세스 · 「새로 발견」 | 그래프의 `Process`(`build.js` `writeState`) · `ontology/fresh.js` `markFresh` | **그대로 씀** |
| 프로세스의 실제 건 고르기 | `ontology/refine.js` `caseSequences`(단계의 60% 이상이 그 프로세스의 일, 두 단계 이상) | **같은 규칙**을 프로젝트 건에 씀(`placeOf`) |
| 프로젝트 흐름 읽기 | 없음 | **새로 만듦(작게)** — `lib/mining/projectFlows.js`: 순수 함수 `projectCases` · `placeOf` · `mainVariant` · `stepCards` · `flowsOf` + 읽기 `projectFlows` · `projectFlow`. 저장 없음 |
| 경로 | `routes/mining.js`(모두 관리자 `admin(req)`) | **넓힘 · 엶** — `GET /mining/project-flows` · `/:key`(새), `GET /mining/suggestions` · `/:id`는 구성원에게 엶(결정 7). 정하는 경로는 그대로 관리자 |
| 원천 필터 · 한 목록 · 숫자 | 없음 | **새로 만듦(작게)** — `src/components/mining/sources.js`(순수), `MiningView.vue`의 필터 줄 · 원천 표시 · 프로젝트 흐름 화면, 길 `/mining/project/:key` |
| 단계 카드 | `components/mining/FlowStep.vue` | **그대로 씀**(프로젝트 카드도 같은 모양 — 도구 · 스킬은 비어 있음) |
| 채택 · 단계(관찰 · 제안 · 자동) | 「프로세스」 탭 `ProcessMapView.vue`(`?proc=<키>`로 그 프로세스를 골라 엶) | **그대로 씀** — 이 화면은 「프로세스 탭에서 보기」로 잇기만 |
| 「마이닝」 화면으로 들어가는 곳 | 마이닝 알림 카드의 「검토하기」(`NotificationCard.vue`)와 주소 `/mining`뿐 — 메뉴에는 없음 | **넓힘(12-09 피드백)** — 「프로세스」 탭 맨 위 줄: 지도 제목 아래 「프로세스 마이닝 ›」(`ProcessMapView.vue`), 지도가 없는 회사는 프로세스 목록 머리 「프로세스 마이닝 →」(`RoutineList.vue`), 구성원 누구나. `/mining`에서는 위 탭의 「프로세스」가 켜짐(`TopBar.vue`) |

새 테이블 · SQL · 저장 · 배경 작업은 없다.

## 데이터 길

1. 회사 구성원이 「마이닝」을 연다 → 화면이 `GET /mining/me`(관리자인지) · `GET /mining/suggestions`, 관리자이면 `GET /mining/unclassified`를 부르고, 이어서 `GET /mining/project-flows`를 부른다(실패하면 프로젝트 쪽만 비움 — 403은 그대로 「관리자만 볼 수 있어요.」).
2. 서버(`projectFlows`):
   - 그래프에서 `MATCH (b:Process) RETURN b` → `parseProcess` → `markFresh`(지도의 「새로 발견」 그대로). 회사 그래프가 없으면(`ontologyEnabled()` 거짓) 빈 목록.
   - `loadEvents({ ask: false })` — 지도 셈이 읽는 바로 그 사건(메일 · 인계 · 프로젝트 · 폴더 맡기기, 덩어리로 이은 건은 덩어리로). 이름은 셈이 이미 맞춘 것만 읽는다.
   - `projectCases`: 원천이 `project` · `project_handover`인 사건만 건별로 시간 순서대로 묶는다. 같은 사람이 같은 일을 잇달아 하면 한 단계(기록 수만 늘림)로 친다. 단계마다 한 사람(사람 또는 그 사람의 에이전트) · 지도가 읽은 역할을 담는다.
   - `placeOf`: 건의 단계 가운데 60% 이상, 그리고 두 단계 이상이 한 프로세스의 일이면 그 프로세스에 둔다. 여러 프로세스가 맞으면 더 많이 겹치는 쪽, 겹침이 같으면 건이 많은 쪽(지도가 단계를 칠하는 쪽)에 둔다.
   - `flowsOf`: 사라진 것(`gone`) · 루틴을 빼고, 프로젝트 건이 하나라도 있는 프로세스만 흐름으로 만든다. 숫자는 프로젝트 건만 센다(같은 프로세스의 메일 건은 메일 쪽 — 마이닝 서비스의 추천 — 것이다).
3. 목록에는 흐름마다 키 · 이름 · 설명 · 단계(지도) · 「새로 발견」 · 가장 많은 순서 · 건 수 · 단계 기록 수 · 에이전트 몫 · 처음 · 마지막 시각만 보낸다. 하나를 열면(`projectFlow`) 건마다의 단계와 단계 카드(`stepCards`)를 더한다.

## 필터 · 숫자

- `sources.js`: `SOURCES = ['mail', 'project']`. `readSources(localStorage, 사람 id)`는 기기에 남은 고른 값을 읽는다. 남은 값이 없거나 망가졌거나 비었으면 둘 다 켠 것으로 읽는다. `toggleSource`는 마지막 하나를 끄지 않는다. `saveSources`는 `mining.sources.<사람 id>`에 저장한다. 계정을 알기 전에는 읽지 않는다(이름 없는 목록을 만들지 않음 — 「새로 발견」의 `onto.seen.<사람 id>`와 같은 방식).
- `rowsOf(메일 추천, 프로젝트 흐름)`은 한 목록을 만든다. 메일 줄은 추천이 만들어진 때, 프로젝트 줄은 마지막 건의 때 기준으로 최신 순으로 놓는다. 같은 때면 각 원천이 준 순서를 지킨다. 그래서 프로젝트를 끄면 메일 줄의 순서는 API 순서(만들어진 때 내림차순)와 같다.
- `totals`: 원천마다의 흐름 · 사례 수(필터 단추에 늘 보임)와 켠 원천만 센 「보이는 흐름 N개 · 사례 M건」을 낸다. 「확인 필요」(메일 건)와 프로젝트 건 설명 문단은 그 원천이 켜져 있을 때만 보인다.

## Decisions

### 1. 프로젝트 흐름은 지도의 프로세스 — 이 화면을 위해 새로 세지 않는다

- PO가 고른 B의 「영향」은 「원천 필터와 프로젝트 건 목록을 더한다」였다. 프로젝트 건을 메일 추천처럼 마이닝 서비스에 넣어 추천을 새로 만들면, 같은 프로젝트 흐름이 「프로세스」 탭의 제안과 관리자 화면의 추천으로 두 번 생긴다. 두 쪽에서 따로 채택 · 정식 등록할 수도 있게 된다.
- 그래서 묶음은 지도의 프로세스, 이름 · 단계 · 「새로 발견」은 지도의 값, 건은 지도 셈이 읽은 사건을 쓴다. 채택은 「프로세스」 탭 한 곳에서만 한다.
- 화면을 열 때 셈(`rebuild`)을 돌리지 않는다. 지도가 아직 세지 않은 프로젝트 건은 보이지 않는다. 「다시 셈하기」는 지금처럼 관리자가 「프로세스」 탭에서 한다.

### 2. 건이 어느 프로세스인가는 「바로잡기」의 규칙을 그대로

- 지도는 프로세스마다 건 id를 저장하지 않는다(그래프의 `Process`에는 단계 · 건 수만 있다). 셈을 다시 돌려 건을 얻으면 키가 지도와 어긋날 수 있다(`rebuild`의 `stable()`은 셈 안에서만 키를 맞춘다).
- 그래서 「바로잡기」(`refine.js` `caseSequences`)가 이미 쓰는 규칙(60% · 두 단계 이상)으로 건을 프로세스에 둔다. 지도와 같은 사건 · 같은 이름이므로 대부분 지도의 묶음과 같다. 드물게 다를 수 있는 경우는 「위험」에 적었다.

### 3. 모델에 묻지 않는다(`loadEvents({ ask: false })`)

- 지도 셈의 `resolveLabels`는 처음 보는 글이 있으면 모델에 이름을 묻고 저장한다. 누가 화면을 열 때마다 그 일이 일어나면 안 된다. 그래서 이미 맞춘 이름만 읽는 선택지를 더했다. 아직 이름이 없는 글의 사건은 지도에도 없으므로 여기서도 빠진다.

### 4. 필터는 사람마다 기기에 — 기본 둘 다(위임 판단)

- proposal의 위임 판단: 처음 볼 때 전체가 보이도록 둘 다 켠다. 고른 것은 사람마다 기억한다.
- 서버에 저장하지 않고 기기에 둔다. 「새로 발견」을 열어 본 기록(`onto.seen.<사람 id>`)과 같은 자리다. 화면 상태라서 다른 기기와 맞출 까닭이 작다. 다른 기기에서는 둘 다 켠 것으로 시작한다.
- 마지막 하나는 끌 수 없다. 둘 다 끈 빈 화면은 「아직 반복되는 흐름이 없어요」와 구분되지 않기 때문이다.

### 5. 프로젝트 흐름 화면에는 정식 등록이 없다

- 메일 추천의 「정식 등록」은 마이닝 서비스의 정의(BPMN)를 process-gpt에 저장하고, 다음 메일을 그 프로세스로 보낸다. 프로젝트 흐름은 지도의 프로세스이므로 채택 · 단계는 「프로세스」 탭이 정한다. 이 화면은 「프로세스 탭에서 보기」(`/process-map?proc=<키>`)로 잇기만 한다.
- 프로젝트 제목 · 맡긴 말은 공용 기록에 없다(D-1207-23). 그래서 건은 「프로젝트」/「폴더 맡기기」 · 날짜 · 걸린 시간 · 단계 · 그 일을 한 사람으로만 보인다. 건 하나의 단계와 사람은 그 프로젝트 주인에게만 보인다(결정 7).

### 6. 들어가는 곳은 「프로세스」 탭 맨 위 줄(12-09 피드백 · 위임 판단)

- 피드백(검수 요청 뒤, change 보드): 「근데 이 마이닝 기능이 어디서 지금 볼 수 있는 거야」. 그때까지 `/mining`으로 가는 길은 마이닝 알림 카드의 「검토하기」와 주소를 직접 치는 것뿐이었다. 메뉴에는 들어가는 곳이 없었다.
- 후보: ① 「프로세스」 탭 지도의 「운영 ▾」 › 관리자 칸(「타이머」 · 「다시 셈하기」 옆) ② 설정 › 시스템의 관리자 칸 ③ 「프로세스」 탭 맨 위 줄 — 지도 제목 아래 「진행 중인 프로세스 N ›」 · 「새로 발견 N ›」 옆.
- **③을 골랐다.** 메뉴를 열지 않아도 늘 보이고, PC와 휴대폰에서 같은 자리라 한 번 누르면 된다. 바로 옆의 「새로 발견」과 같은 데이터(지도가 찾은 흐름)를 메일 추천과 함께 보는 화면이라, 사람이 「새로 발견」을 보다가 「프로세스 마이닝 ›」을 만나는 순서가 자연스럽다. ①은 「운영」을 열어야 보이고 휴대폰에서는 한 단계가 더 있다. ②는 일하는 화면에서 멀다.
- 회사 지도(Ontological)가 없는 회사는 「프로세스」 탭이 프로세스 목록(`/routines`)이다. 그 머리 「프로세스 지도 →」 · 「개선 분석 →」 줄에 같은 문 「프로세스 마이닝 →」을 둔다. 메일 추천은 지도 없이도 생기기 때문이다. 두 곳은 「「프로세스」 탭 맨 위 줄」이라는 한 자리다.
- 처음 판은 관리자에게만 문을 보였다. PO 검수 피드백(결정 7) 뒤 구성원 누구나 본다. `/mining`에 있는 동안 위 탭은 「프로세스」가 켜진다.

### 7. 「마이닝」 화면은 구성원 누구나 본다 — 정하는 것만 관리자(12-09 PO 검수 피드백 · D-1209-02)

- 피드백(검수, #250): 「마이닝은 자동으로 되는 것이며 관리자만 나오는건 아니다....」. 마이닝은 사람이 돌리는 관리 기능이 아니라 일하는 동안 저절로 쌓인다. 그래서 「프로세스」 탭의 지도 · 「새로 발견」처럼 회사 구성원 누구나 본다.
- 무엇을 열고 무엇을 남겼나:

| 동작 | 경로 | 이 change 전 | 지금 |
|---|---|---|---|
| 추천 목록 · 프로젝트 흐름 목록 · 원천 필터 · 숫자 | `GET /mining/suggestions` · `GET /mining/project-flows` | 관리자 | **구성원 누구나** |
| 추천 하나 · 프로젝트 흐름 하나 | `GET /mining/suggestions/:id` · `GET /mining/project-flows/:key` | 관리자 | **구성원 누구나** — 건 하나는 아래 규칙으로 가림 |
| 「프로세스 마이닝 ›」 문 | 지도 제목 아래 · 프로세스 목록 머리 | (결정 6 첫 판: 관리자) | **구성원 누구나** |
| 지금 다시 찾기 | `POST /mining/scan` | 관리자 | 관리자(구성원 화면에는 단추 없음) |
| 확인 필요(업무 범주 정하기) | `GET /mining/unclassified` · `POST /mining/cases/category` | 관리자 | 관리자(구성원 화면에는 칸 없음 — 메일 제목이 담긴 목록) |
| 단계 정하기 · 제안 반영 · 대화 | `POST …/steps` · `…/talk` | 관리자 | 관리자(단추 · 대화 단추 없음) |
| 정식 등록 · 보류 · BPMN 미리 보기 | `POST …/register` · `…/hold` · `GET …/bpmn` | 관리자 | 관리자(결정 줄 대신 「등록할지는 관리자가 정해요」) |
| 마이닝 알림 | `notifyAdmins` | 관리자 | 관리자(정할 사람에게 가는 알림) |

- 건 하나를 가리는 규칙은 「프로세스」 탭 지도의 근거(`ontology/evidence.js`)가 이미 쓰는 것이다. 「메일 제목과 원문은 그 메일함 주인에게만, 다른 사람에게는 날짜 · 출처 · 역할만」, 「프로젝트에서 한 일은 그 프로젝트 주인에게만, 다른 사람에게는 날짜와 출처만」.
  - 메일 건(`service.js` `caseFor`): 관리자와 그 메일함 주인(`pro_mining_cases.user_id`)에게는 지금처럼 고객 · 제목 · 파일 · 단계의 사람. 다른 구성원에게는 「다른 사람의 메일 건」 — 날짜 · 걸린 시간 · 업무 범주 · 단계 이름만, 건 id · 메일 id · 파일도 보내지 않는다. 관리자에게 모두 보이는 것은 이 change 전과 같다(결정 · 사례 옮기기에 필요). 등록된 프로세스의 실행(`runFor`)도 같은 규칙이다. 어디에도 묶이지 않은 사례(`unplaced`)는 관리자에게만.
  - 프로젝트 건(`projectFlows.js` `caseView` · `ownersOf`): 그 프로젝트 주인(`pro_threads.user_id`, 폴더 맡기기는 그 프로젝트의 주인)에게만 단계와 그 일을 한 사람. 다른 사람에게는 관리자라도 날짜 · 걸린 시간 · 단계 수만. 지도의 근거에도 관리자 예외가 없다. 단계 카드(역할 · 그 일을 한 사람들 · 건 수)는 지도의 역할 · 수행자처럼 모두에게 같다.
- 화면(`MiningView.vue`)은 `GET /mining/me`의 `admin`으로 단추를 감춘다. 서버도 정하는 경로마다 관리자를 확인한다(`isAdmin` — 이 change 전과 같음). 단추를 감춘 것만으로 막지 않는다.
- 운영 확인 참고: 회사마다 관리자 여부가 다르다(같은 사람이 어떤 테넌트에서는 관리자, 다른 테넌트에서는 아님). 관리자가 아닌 테넌트에서도 이제 화면이 보이고, 결정 단추만 없다.

### 8. 같은 일을 가리키는 메일 건 · 프로젝트 건은 묶지 않는다(기록만)

- proposal 「확인할 것」: 같은 거래처 · 같은 일의 메일 건과 프로젝트 건을 한 흐름으로 보일지는 이번에 하지 않는다. 지금은 메일 줄과 프로젝트 줄이 따로 보인다. 같은 지도의 프로세스에 메일 건과 프로젝트 건이 섞여 있으면, 프로젝트 줄은 프로젝트 건만 센다.

## 그림

### 클래스

```mermaid
classDiagram
  class MiningView {
    목록: 원천 필터 · 원천 표시 · 숫자
    /mining/project/:key 프로젝트 흐름
    /mining/:id 메일 추천 (그대로)
  }
  class sources_js {
    +readSources(storage, userId) Set
    +saveSources(storage, userId, on)
    +toggleSource(on, source) Set
    +rowsOf(mail, project) rows
    +shownRows(rows, on) rows
    +totals(rows, on) numbers
  }
  class routes_mining {
    GET /mining/suggestions (그대로)
    GET /mining/unclassified (그대로)
    GET /mining/project-flows (새)
    GET /mining/project-flows/:key (새)
    보기는 구성원, 정하기는 admin(req)
  }
  class projectFlows {
    +projectCases(events) cases
    +placeOf(case, processes) key
    +mainVariant(cases) steps
    +stepCards(cases, order) cards
    +flowsOf(processes, cases) flows
    +projectFlows() flows
    +projectFlow(key) flow
  }
  class build {
    +loadEvents(until, ask) events
  }
  class fresh {
    +markFresh(processes) processes
  }
  class graph {
    Process: key name status tasks cases
  }
  class handover_events {
    project:방 · fork 와 step
  }
  class pro_project_handover_events {
    handover:맡기기
  }
  class ProcessMapView {
    지도 제목 아래 프로세스 마이닝 링크 (구성원 누구나)
  }
  class RoutineList {
    목록 머리 프로세스 마이닝 링크 (지도 없는 회사)
  }
  ProcessMapView ..> MiningView : /mining
  RoutineList ..> MiningView : /mining
  MiningView ..> sources_js
  MiningView ..> routes_mining : api
  routes_mining ..> projectFlows : 새
  projectFlows ..> graph : MATCH Process
  projectFlows ..> fresh
  projectFlows ..> build : loadEvents ask false
  build --> handover_events
  build --> pro_project_handover_events
```

### 시퀀스 — 구성원이 「마이닝」을 열고 프로젝트를 끄기까지

```mermaid
sequenceDiagram
  actor Admin as 구성원(정하윤 · 관리자 아님)
  participant View as MiningView
  participant Src as sources.js
  participant API as routes/mining.js
  participant PF as projectFlows.js
  participant G as 회사 그래프
  participant B as build.js loadEvents
  Admin->>View: 「프로세스」 탭 → 지도 제목 아래 「프로세스 마이닝 ›」 → /mining
  View->>Src: readSources(localStorage, 사람 id)
  Src-->>View: 메일 · 프로젝트(처음엔 둘 다)
  View->>API: GET /mining/me(관리자인지) · /mining/suggestions
  API-->>View: 메일 추천(확인 필요는 관리자에게만)
  View->>API: GET /mining/project-flows
  API->>API: 보기는 구성원 누구나(정하는 경로만 admin)
  API->>PF: projectFlows()
  PF->>G: MATCH (b:Process) RETURN b
  PF->>G: markFresh(유효 시각 읽기)
  PF->>B: loadEvents({ ask: false })
  B-->>PF: 지도 셈의 사건(이미 맞춘 이름만)
  PF->>PF: projectCases → placeOf → flowsOf
  PF-->>View: 프로젝트 흐름(건 수 · 「새로 발견」)
  View->>Src: rowsOf · shownRows · totals
  View-->>Admin: 한 목록(원천 표시) · 「보이는 흐름 3개 · 사례 12건」
  Admin->>View: 「프로젝트」 끄기
  View->>Src: toggleSource → saveSources(mining.sources.<id>)
  View-->>Admin: 메일 추천만(예전 화면) · 「보이는 흐름 2개 · 사례 9건」
  Admin->>View: 프로젝트 흐름 열기
  View->>API: GET /mining/project-flows/:key
  API->>PF: projectFlow(key)
  PF-->>View: 단계 카드 · 건(단계와 한 사람은 그 프로젝트 주인에게만)
  Admin->>View: 「프로세스 탭에서 보기」
  View-->>Admin: /process-map?proc=<키>(채택은 그곳에서)
```

## 위험 · 결과

- **묶음이 지도와 다를 수 있다**: 지도의 묶기(`clusterCases`)와 이 화면의 배치(`placeOf`)는 규칙이 다르다. 단계가 두 프로세스에 반씩 걸친 건은 지도에서는 한쪽에 있어도 여기서는 빠질 수 있다(60% 미만). 그런 건은 목록 숫자에 들지 않는다. 지도가 건 id를 저장하게 되면 그것을 읽도록 바꾼다(지금은 범위 밖).
- **읽는 양**: `loadEvents`는 회사의 메일 기록 · 인계 기록을 모두 읽는다(지도의 흐름 패널 · 「바로잡기」와 같다). 「마이닝」 화면을 열 때마다 한 번 읽는다. 메일이 아주 많은 회사에서는 목록이 늦게 뜰 수 있다. 화면은 메일 쪽을 먼저 그리고, 프로젝트 쪽은 응답이 오면 더한다.
- **필터는 기기마다**: 다른 기기에서는 둘 다 켠 것으로 시작한다(위임 판단 4).
- **이름**: 지도가 아직 이름을 맞추지 않은 글의 사건은 빠진다. 「다시 셈하기」 뒤에는 들어온다.
- **단계 이름 대 메일 추천 이름**: 프로젝트 줄의 상태는 지도의 단계 이름(제안 · 자동 · 관찰)이고, 메일 줄은 추천 상태(추천 · 정식 등록됨 · 보류)다. 색은 「제안 ≈ 추천 · 자동 ≈ 정식 등록됨 · 관찰 ≈ 보류」로 맞췄고, 원천 표시로 구분한다.

## 확인

- 단위 `server/test/miningProjectFlows.test.js` MAP-U-01~07(모델 · DB · 그래프 없음).
- 통합 `server/test/miningProjectFlows.integration.test.js` MAP-I-01~04: 실제 DB · 실제 지도 셈(`rebuild`, 그래프 대역) · 실제 경로 — 목록 · 하나 · 권한 · 회사 범위 · 메일 쪽 그대로, 화면을 열어도 모델 호출 · 그래프 쓰기 없음.
- Playwright `e2e/tests/feature/mining-admin-project-cases.spec.js` F-MAP-01~05(PC 1280 · 휴대폰 390 밤 · 구성원 화면 — 정하는 단추 없음 · 남의 메일 건 · 프로젝트 건 가림 · 「프로세스」 탭에서 들어가기). 고치기 전 코드에서는 F-MAP-01이 프로젝트 흐름 줄이 없어 실패한다.
- 이웃: `projectMining` · `projectForkMining` · `mining` · F-PFV · F-PJM · F-MN.
