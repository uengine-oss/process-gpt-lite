# ADR: 「마이닝」을 회사 프로세스 지도에 흡수한다 — 따로 된 화면 · 메뉴를 없애고, 지도에 없던 원천 필터(메일 · 프로젝트)만 지도로 옮긴다

- 상태: 구현 완료(검수 대기) — 세 번째 판
- 날짜: 2026-12-09
- 근거: change 보드 승인 요청 A-1207-08 — 2026-12-09 14:23 PO · 검토자가 「승인」(B. 마이닝 화면에도 프로젝트 건을 원천별로 함께 보입니다). 같은 날 PO 검수 피드백 두 번(결정 7 · 결정 9)
- 결정 기록(process-gpt `docs/decisions/2026-12.md`, PR uengine-oss/process-gpt#45): D-1209-01 — D-1207-24의 「관리자용 「마이닝」 화면은 메일 건만」을 넓힌다. D-1209-02 — 마이닝은 구성원 누구나 보고 정하는 것만 관리자. D-1209-03 — 따로 된 「마이닝」 화면 · 메뉴를 없애고 「프로세스」 탭의 회사 프로세스 지도에 흡수한다
- 스펙: `openspec/specs/mining-suggestion` 「「마이닝」은 따로 된 화면 없이 회사 프로세스 지도에 들어 있다」(이 change의 ADDED 델타)

## Context

- 이 change는 세 번 모양이 바뀌었다.
  1. 첫 판(14시 승인 뒤): 관리자용 「마이닝」 화면(`/mining`)에 메일 추천과 함께 프로젝트 건(위임 · 포크 · 병합 · 폴더 맡기기)을 원천 필터로 보였다. 들어가는 곳은 「프로세스」 탭 지도 제목 아래 「프로세스 마이닝 ›」(12-09 피드백 「이 마이닝 기능이 어디서 지금 볼 수 있는 거야」).
  2. 둘째 판(PO 첫 검수 「마이닝은 자동으로 되는 것이며 관리자만 나오는건 아니다....」 — D-1209-02): 같은 화면을 구성원 누구나 보게 하고, 정하는 것만 관리자에게 남겼다. 남의 메일 건 · 프로젝트 건은 지도 근거의 규칙으로 가렸다.
  3. **이 판**(PO 둘째 검수 「보니까... 마이닝은 기존 프로세스 지도 내에 있는 기능에 중복인거 같다. 이미 프로세스 지도가 주기적으로 프로젝트나 습관, 메일 등의 활동의 흐름에서 수집을 하고 있지 않느냐? 거기에 흡수되어야지 별도 메뉴로 존재할 필요가 뭐가 있는지??」 — D-1209-03): 「마이닝」 화면과 메뉴를 없애고 지도에 흡수했다. 겹치는 것은 지도 쪽 것을 쓰고, 지도에 없던 원천 필터만 옮겼다(결정 9).
- 첫 판 · 둘째 판의 결정(1~8)은 아래에 기록으로 남긴다. 그중 지금도 살아 있는 것은 1 · 2 · 3 · 4(지도로 옮긴 필터에 그대로) · 7의 「보는 사람」 규칙(지도 근거가 이미 지키는 것)이다.

## 결정 9 — 「마이닝」을 지도에 흡수(12-09 PO 둘째 검수 · D-1209-03)

### 엔진: 둘은 같은 엔진인가

조사한 사실(코드 기준, 2026-12-09):

| | 「마이닝」(server `lib/mining`) | 회사 프로세스 지도(server `lib/ontology`) |
|---|---|---|
| 찾는 엔진 | 바깥 서비스 process-miner(`PRO_MINER_URL`, 기본 :8014) — `service.js` `scan`이 회사마다 사례를 보내 묶음을 받는다 | 서버 안의 셈 `build.js` `rebuild` — 사건 → 일 이름 → 건 → 프로세스 · 「새로 발견」(`fresh.js`), Ontological 그래프에 씀 |
| 읽는 사실 | `pro_mining_cases`(메일 한 통 = 한 건, `recorder.js`) + 그 건의 `handover_events` | `handover_events` 전부(메일 업무의 건 `mail:<…>`도, 채팅 인계 · 에이전트 위임 · 프로젝트 · 폴더 맡기기) + `pro_mail_history`(지난 메일 읽기 · 대화 기록) |
| 언제 도는가 | 서버가 60초마다 회사마다(`routes/mining.js` `startMiningScan`) | 관리자의 「다시 셈하기」, 「지난 메일 읽기」 · 「대화 기록 읽기」 뒤(`service.js` `startBuild`) — 코드에 정해진 주기 타이머는 없다 |
| 결과 | `pro_mining_suggestions`(추천) + 관리자 알림 | 그래프의 `Process`(이름 · 단계 · 건 수 · 제안 상태) |
| 다음 메일 받기 | 정식 등록된 추천의 process-gpt 정의(`routeMail`) | 채택(자동 · 제안)된 지도 프로세스(`ontology/run.js` `routeMail`) — `lib/mail.js`는 **지도가 먼저** 받고, 못 받은 메일만 마이닝의 등록 흐름이 받는다 |

- 결론: **따로 도는 두 엔진이 같은 사실(`handover_events`의 메일 업무 건)을 읽는다.** 메일 업무의 흐름은 두 곳에서 따로 찾아지고(예: 마이닝의 「설비 부품 견적」 추천과 지도의 「견적 요청 메일 접수 흐름」), 다음 메일은 지도가 먼저 받는다. PO의 말대로 화면은 겹친다. 다만 「주기적으로 수집」은 지도 쪽이 아니라 마이닝 쪽이 하고 있다(지도는 위 세 때에 셈한다).
- 이 change는 **화면을 하나로** 한다(PO 피드백의 「별도 메뉴」). 엔진을 하나로 합치는 것(process-miner를 끄고 지도 셈을 주기적으로 돌리기)은 저장 · 알림 · 튜토리얼 흐름이 바뀌는 별도 결정이라 「남은 질문」에 둔다.

### 겹침 — 「마이닝」 화면 대 「프로세스」 탭(지도)

| 항목 | 「마이닝」 화면(/mining) | 「프로세스」 탭(지도 · 「새로 발견」 · 근거 · 지도 건 · BPMN) | 판단 |
|---|---|---|---|
| 목록 | 메일 추천(process-miner) + 프로젝트 흐름(지도의 프로세스를 다시 읽음) | 흐름 칩 줄(건이 많은 순 · 「새로 발견」 먼저) · 단순 프로세스 모음 | **지도 것** — 없앰. 프로젝트 흐름은 원래 지도의 프로세스였다 |
| 원천 필터(메일 · 프로젝트) | 있음(첫 판에서 만듦) | **없음** — 머리에 원천별 건 수 한 줄만(「메일 이력 N건 · 채팅 핸드오버 N건 · 프로젝트 N건」) | **옮김** — 지도 머리 출처 줄 아래 「메일」 · 「프로젝트」 단추(아래 「옮긴 것」) |
| 건수 | 흐름마다 사례 수, 「보이는 흐름 N개 · 사례 M건」 | 칩마다 「건 N」, 「전체 건 N」, 머리의 원천별 수 | **지도 것** + 필터 단추의 원천별 「흐름 N · M건」만 옮김 |
| 찾은 흐름 | 단계 카드(사람 · 에이전트, 역할, 한 사람들, 몇 건) | 지도 그래프(일 · 관계 · 역할 · 건 수, 시작 비율), 일 패널 | **지도 것** |
| 근거 | 사례 목록(고객 · 제목은 그 메일함 주인 · 관리자에게만 — 둘째 판) | 일마다 근거(`evidence.js` — 메일 제목 · 원문은 메일함 주인에게만, 프로젝트는 그 주인에게만, 관리자 예외 없음) | **지도 것** — 규칙이 이미 같다. 지도에는 마이닝 사례의 고객 · 제목이 아예 없다 |
| 프로젝트 흐름 | `/mining/project/<키>`(지도의 그 프로세스를 다시 그림) | 지도의 그 프로세스(키가 같다) | **지도 것** — 옛 주소는 `/process-map?proc=<키>`로 |
| 정식 등록 · 보류 | 추천 → process-gpt 정의 저장 + 다음 메일 받기 / 보류 | 단계 「관찰 · 제안 · 자동」(관리자, 채택 전 점검) — 채택한 프로세스가 다음 메일을 받는다(지도가 먼저) | **지도 것** — 같은 일(다음 메일을 프로세스로)을 지도가 이미 한다. 추천은 「＋ 새 프로세스」의 「마이닝 추천」 재료로 지도에 넣을 수 있다(이미 있던 기능) |
| 「지금 다시 찾기」 | process-miner 즉시 찾기(관리자) | 「운영 › 다시 셈하기」(관리자) | **지도 것** |
| 「확인 필요」 분류 | process-miner가 묶지 못한 메일 건의 업무 범주를 관리자가 정함 | 지도는 범주 없이 일 이름 · 건으로 묶고, 잘못 놓인 건은 「바로잡기」 · 「다듬기」로 고친다 | **옮기지 않음** — process-miner 고유의 묶는 방식이라 지도에는 필요 없다 |
| 채팅으로 고치기 | 추천마다 대화(`talk.js` — 필수 · 옵션, 갈래 조건, 사례 옮기기) | 「말로 고쳐 보세요」(`editmap.js`), 갈래 조건(`OntoEdgeRule`), 의견 · 해소 | **지도 것** |
| 단계 편집 | 필수 · 옵션 · 갈래 조건 정하기 | 「고치기 ▾」(흐름 · 단계 · 레인), 일 패널의 체크포인트 · 일하는 방법 | **지도 것** |
| BPMN | 정식 등록 전 미리 보기 | 「BPMN」 탭(레인 · 시뮬레이션 · 채택 전 점검) | **지도 것** |

### 없앤 것

- 화면: `src/views/MiningView.vue`, `src/components/mining/FlowStep.vue`(그 화면만 썼다), `src/components/mining/sources.js`(지도로 옮김), 길 `/mining/:id?` · `/mining/project/:key`(→ 옮겨 가는 길로 바뀜).
- 들어가는 곳: 지도 제목 아래 「프로세스 마이닝 ›」(`ProcessMapView.vue`), 프로세스 목록 머리 「프로세스 마이닝 →」(`RoutineList.vue`), 위 탭이 `/mining`에서 켜지던 것(`TopBar.vue`) — 둘 다 이 change 전 모양으로 되돌렸다.
- 서버 경로(그 화면만 불렀다): `GET /mining/me` · `POST /mining/scan` · `GET /mining/unclassified` · `POST /mining/cases/category` · `GET /mining/suggestions/:id` · `GET|POST …/talk` · `POST …/steps` · `GET …/bpmn` · `POST …/register` · `POST …/hold` · `GET /mining/project-flows` · `GET /mining/project-flows/:key`. `lib/mining/projectFlows.js`(첫 판에서 만든 것)도 지웠다. 둘째 판에서 더한 `service.js` `caseFor` · `runFor`(가린 사례)도 지웠다 — 사례를 보이는 화면이 없다.
- 시험: 그 화면 · 경로를 몰던 시험 — e2e `tests/agent/mining-*.spec.js` 6개(A-MN-10~14 · 20~22), `server/test/miningProjectFlows*.test.js`. 같은 일은 지도 쪽 시험이 본다(e2e/README §13c).
- 남긴 것(쓰는 곳이 있다): `GET /mining/suggestions`(지도 「＋ 새 프로세스」의 「마이닝 추천」 재료 — 관리자, 이 change 전과 같음), `GET /todos/:id/outputs` · `/outputs/drive`(검토 카드), process-miner의 주기 찾기(`startMiningScan`) · `recorder.js`(지도도 읽는 인계 기록을 쓴다) · `routeMail`(이미 정식 등록된 흐름의 메일 받기). `lib/mining`의 등록 · 보류 · 대화 함수는 경로가 없어 부르는 곳이 없다 — 단위 시험이 있고 등록 흐름이 같은 파일이라 이번에는 남기고, 엔진을 합칠 때 함께 정리한다(남은 질문).

### 옮긴 것

- **원천 필터와 켠 원천만 센 숫자**(지도에 없던 것):
  - 서버 `server/lib/ontology/procSources.js` — `GET /ontology/process-sources`(구성원 누구나). 지도의 `Process`와 지도 셈의 사건(`loadEvents({ ask: false })` — 모델에 묻지 않음)을 읽고, 건마다 원천(메일: `pro_mail_history`의 사건 또는 메일 업무의 건 `mail:<…>` / 프로젝트: `project` · `project_handover` / 그 밖)과 프로세스(「바로잡기」 규칙 — 결정 2)를 정해 프로세스마다 원천별 건 수와 합을 돌려준다. **숫자뿐**이다(건 id · 단계 · 사람 · 제목 없음).
  - 화면 `src/components/ontology/sourceFilter.js` + `ProcessMapView.vue` — 지도 머리의 출처 줄 아래 작은 단추 「메일 흐름 N · M건」 · 「프로젝트 흐름 N · M건」. 처음엔 둘 다, 사람마다 기기에(`map.sources.<id>`), 마지막 하나는 끌 수 없음(결정 4 그대로). 끄면 **그 원천의 건만 있는 흐름**이 칩 줄 · 단순 프로세스 모음 · 「새로 발견 N」에서 빠진다(보던 흐름이 빠지면 전체 지도로). 그 밖의 원천(채팅 인계 · 대화 기록)이 있는 흐름, 건이 없는 흐름(말로 그린 것), 원천을 모르는 흐름은 늘 보인다. 지난 시점(「12월 2일 기준」)을 볼 때는 필터를 감춘다(숫자는 오늘의 셈).
- **옛 주소 · 알림**(깨지지 않게): `/mining` → `/process-map`, `/mining/project/<키>` → `/process-map?proc=<키>`, `/mining/<추천>` → `/process-map?suggestion=<추천>` — 관리자에게는 「＋ 새 프로세스」 패널이 「마이닝 추천」 탭에서 그 추천을 재료로 고른 채 열리고(`OntoCreatePanel` `initial`), 구성원에게는 지도만. 새 추천 알림도 이 주소로 가고 글은 「회사 프로세스 지도에서 프로세스로 만들지 정해 주세요」로 바꿨다. 「새 사례 N건이 같은 업무로 보여요」 알림(추천에 넣을지 화면에서 정하던 것)은 더 보내지 않는다. 알림 카드는 누르면 닫히고 지도로 간다(`NotificationCard.vue`). 지도가 없는 회사에서는 `/process-map`이 프로세스 목록(`/routines`)으로 간다(이 change 전과 같음).

### 지키는 규칙(이 change에서 만든 것)

| 규칙 | 지도에서 |
|---|---|
| 프로젝트 건(위임 · 포크 · 병합 · 폴더 맡기기)이 원천으로 보임 | 지도가 원래 그 흐름을 「새로 발견」으로 찾는다(#233 · #234). 원천 필터의 「프로젝트」가 그 건을 센다 |
| 원천 필터 · 켠 원천만 센 숫자 | 지도로 옮김(위) |
| 구성원 누구나 본다 | 지도는 원래 구성원 누구나 본다. `GET /ontology/process-sources`도 구성원 누구나(숫자뿐) |
| 남의 비공개 메일 건은 숨김 | 지도 근거(`evidence.js`) — 메일 제목 · 원문은 그 메일함 주인에게만, 프로젝트의 단계 · 사람은 그 프로젝트 주인에게만. 마이닝 사례의 고객 · 제목(`pro_mining_cases`)은 지도에 없다. 숫자 경로는 내용을 보내지 않는다 |
| 정하는 것은 관리자 | 지도의 단계 바꾸기(채택) · 다시 셈하기 · 엔진 · 타이머는 원래 관리자만(`routes/ontology.js` `admin`) — 구성원에게는 「관리자가 바꿔요」 · 단추 없음 |

## 이전 판의 결정(기록)

### 1. 프로젝트 흐름은 지도의 프로세스 — 새로 세지 않는다

- 프로젝트 건을 process-miner에 넣어 추천을 새로 만들면 같은 흐름이 지도의 제안과 추천으로 두 번 생긴다. 그래서 지도의 프로세스 · 이름 · 「새로 발견」 · 셈이 읽은 사건을 그대로 썼다. 이 생각이 결정 9로 이어졌다 — 화면도 지도 하나로.

### 2. 건이 어느 프로세스인가는 「바로잡기」의 규칙 그대로

- 지도는 프로세스마다 건 id를 저장하지 않는다. 그래서 「바로잡기」(`refine.js` `caseSequences`)의 규칙(단계의 60% 이상 · 두 단계 이상)으로 건을 프로세스에 둔다. 여럿이 맞으면 더 많이 겹치는 쪽, 같으면 건이 많은 쪽. 원천 필터의 숫자(`procSources.js` `placeOf`)가 이 규칙을 쓴다.

### 3. 모델에 묻지 않는다(`loadEvents({ ask: false })`)

- 지도 셈의 `resolveLabels`는 처음 보는 글이면 모델에 이름을 묻는다. 누가 지도를 열 때마다 그러면 안 된다. 이미 맞춘 이름만 읽는 선택지를 더했다(`build.js`, 기본값은 그대로).

### 4. 필터는 사람마다 기기에 — 기본 둘 다(위임 판단)

- 처음엔 둘 다 켠다. 고른 것은 기기에(「새로 발견」을 연 기록 `onto.seen.<id>`과 같은 자리). 마지막 하나는 끌 수 없다(둘 다 끈 빈 화면은 「흐름이 없어요」와 구분되지 않는다). 지도로 옮기며 키만 `mining.sources.<id>` → `map.sources.<id>`로 바꿨다.

### 5 · 6 · 8(첫 판, 지금은 없음)

- 5: 프로젝트 흐름 화면에는 정식 등록이 없고 「프로세스 탭에서 보기」로 이었다 — 이제 그 흐름은 지도에서 바로 본다.
- 6: 들어가는 곳은 「프로세스」 탭 맨 위 줄(「프로세스 마이닝 ›」) — 결정 9로 없앴다(화면이 없다).
- 8: 같은 일을 가리키는 메일 건 · 프로젝트 건은 묶지 않았다 — 지도에서는 같은 프로세스에 들면 한 흐름이고, 원천 필터는 그 흐름을 두 원천 모두에 센다.

### 7. 구성원 누구나 본다 — 정하는 것만 관리자(둘째 판 · D-1209-02)

- 둘째 판은 「마이닝」 화면을 구성원에게 열고 정하는 경로를 관리자에게 남겼다. 사례는 지도 근거와 같은 규칙으로 가렸다. 결정 9로 화면이 없어지며 이 규칙은 지도 자신의 것(위 「지키는 규칙」)으로 이어진다.
- 운영 참고: 회사마다 관리자 여부가 다르다(같은 사람이 어떤 회사에서는 관리자, 다른 회사에서는 아님). 관리자가 아닌 회사에서는 지도와 원천 필터가 보이고 정하는 단추만 없다.

## 그림

### 클래스

```mermaid
classDiagram
  class ProcessMapView {
    머리 출처 줄 아래 원천 필터(옮김)
    흐름 칩 줄 · 새로 발견 · 단순 프로세스(필터 반영)
    ?proc=키 · ?suggestion=추천(옛 주소)
  }
  class sourceFilter_js {
    +readSources(storage, userId) Set
    +saveSources(storage, userId, on)
    +toggleSource(on, source) Set
    +shownBy(process, by, on) bool
    +shownProcs(processes, by, on) processes
    +filterTotals(totals, by, on) numbers
  }
  class OntoCreatePanel {
    +initial: suggestion 재료
    마이닝 추천 탭(관리자)
  }
  class routes_ontology {
    GET /ontology/process-sources (새, 구성원)
    POST /ontology/build (관리자, 그대로)
  }
  class procSources_js {
    +sourceOf(event) mail|project|other
    +casesOf(events) cases
    +placeOf(steps, processes) key
    +sourcesOf(processes, cases) numbers
    +processSources() numbers
  }
  class routes_mining {
    GET /mining/suggestions (관리자, 남김)
    GET /todos/:id/outputs (남김)
    화면만 쓰던 경로(지움)
  }
  class main_js {
    /mining → /process-map
    /mining/project/:key → ?proc
    /mining/:id → ?suggestion
  }
  class build {
    +loadEvents(until, ask) events
  }
  class graph {
    Process: key name status tasks cases
  }
  class mining_service {
    scan(60초) · 추천 알림 → 지도 주소
    routeMail(등록된 흐름, 그대로)
  }
  main_js ..> ProcessMapView : 옛 주소
  ProcessMapView ..> sourceFilter_js
  ProcessMapView ..> routes_ontology : api
  ProcessMapView ..> OntoCreatePanel : 새 프로세스
  OntoCreatePanel ..> routes_mining : 추천 목록
  routes_ontology ..> procSources_js : 새
  procSources_js ..> graph : MATCH Process
  procSources_js ..> build : loadEvents ask false
  routes_mining ..> mining_service
```

### 시퀀스 — 구성원이 지도에서 「프로젝트」를 끄기까지, 옛 「마이닝」 링크

```mermaid
sequenceDiagram
  actor M as 구성원(정하윤 · 관리자 아님)
  actor A as 관리자(윤가람)
  participant R as main.js(라우터)
  participant V as ProcessMapView
  participant F as sourceFilter.js
  participant API as routes/ontology.js
  participant S as procSources.js
  participant G as 회사 그래프
  participant B as build.js loadEvents
  M->>V: 위 탭 「프로세스」 → /process-map
  V->>API: GET /ontology/map · GET /ontology/process-sources
  API->>S: processSources()
  S->>G: MATCH (b:Process) RETURN b
  S->>B: loadEvents({ ask: false })
  B-->>S: 지도 셈의 사건(이미 맞춘 이름만)
  S->>S: casesOf → placeOf → sourcesOf
  S-->>V: 프로세스마다 메일 · 프로젝트 · 그 밖 건 수(숫자뿐)
  V->>F: readSources(localStorage, 사람 id)
  F-->>V: 메일 · 프로젝트(처음엔 둘 다)
  V-->>M: 흐름 칩 줄 · 「메일 흐름 N · M건」 · 「프로젝트 흐름 1 · 3건」
  M->>V: 「프로젝트」 끄기
  V->>F: toggleSource → saveSources(map.sources.<id>)
  V-->>M: 프로젝트에서만 나온 흐름이 칩 줄 · 「새로 발견」에서 빠짐
  A->>R: 옛 알림 /mining/<추천>
  R->>V: /process-map?suggestion=<추천>
  V-->>A: 「＋ 새 프로세스」 패널 · 「마이닝 추천」 탭에 그 추천이 재료로
```

## 위험 · 결과

- **묶음이 지도와 다를 수 있다**: 원천 숫자는 「바로잡기」 규칙으로 건을 놓는다. 지도의 묶기(`clusterCases`)와 드물게 다를 수 있어, 필터 단추의 건 수와 칩의 「건 N」이 어긋날 수 있다. 지도가 건 id를 저장하게 되면 그것을 읽도록 바꾼다.
- **읽는 양**: `loadEvents`는 회사의 메일 · 인계 기록을 모두 읽는다(지도의 흐름 패널 · 「바로잡기」와 같다). 지도를 열 때마다 한 번 읽는다. 기록이 아주 많은 회사에서는 필터가 늦게 뜰 수 있다 — 지도는 먼저 그리고 필터는 숫자가 오면 보인다(실패하면 필터만 감춘다).
- **두 엔진**: process-miner의 추천은 지도와 따로 쌓인다. 화면은 지도 하나지만, 같은 메일 흐름이 「마이닝 추천」 재료와 지도의 「새로 발견」 프로세스로 둘 다 있을 수 있다. 남은 질문으로 둔다.
- **이미 정식 등록된 마이닝 흐름**: 다음 메일 받기는 그대로다(지도가 못 받은 메일). 그 흐름을 고치거나 보류하던 화면은 없어졌다 — 바꾸려면 「＋ 새 프로세스」로 지도에 옮겨 채택한다.

## 남은 질문

- 엔진을 하나로: process-miner의 주기 찾기를 끄고 지도 셈을 주기적으로 돌릴지(PO가 말한 「주기적으로 수집」을 지도 쪽에). 저장(`pro_mining_suggestions`) · 알림 · 튜토리얼 20장의 「정식 등록」 흐름 · 이미 등록된 흐름의 메일 받기가 함께 바뀌므로 따로 정한다.
- `lib/mining`의 등록 · 보류 · 대화 함수와 그 단위 시험 정리 — 위와 함께.

## 확인

- 단위 `server/test/mapSources.test.js` MAP-U-01~08(모델 · DB · 그래프 없음).
- 통합 `server/test/mapSources.integration.test.js` MAP-I-01~04: 실제 DB · 실제 지도 셈(`rebuild`, 그래프 대역) · 실제 경로 — 원천 숫자 · 구성원 · 회사 범위 · 지운 경로 404 · 추천 목록은 관리자만, 숫자를 읽어도 모델 호출 · 그래프 쓰기 없음.
- Playwright `e2e/tests/feature/mining-admin-project-cases.spec.js` F-MAP-01~05(PC 1280 · 휴대폰 390 밤 · 구성원 — 원천 필터 · 끄기 · 기억 · 근거 가림 · 정하는 것은 관리자 · 「프로세스 마이닝」 문 없음 · 옛 주소). `e2e/tests/feature/mining.spec.js` F-MN-01 · 01b(공용 개발 서버 — 이번에는 돌리지 않음).
- 이웃: `projectMining` · `projectForkMining` · `mining-*` · `ontology-refine` · F-PJM.
