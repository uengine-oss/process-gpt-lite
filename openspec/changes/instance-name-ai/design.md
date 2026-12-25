# ADR: Lite 는 건 이름을 짓지 않는다. 엔진의 이름 짓기 단계 하나에 언어를 넘기고, 이름이 생기기 전에는 「<프로세스> · <시작 시각>」을 보인다

- 상태: 제안 · 2026-12-25
- 결정 기록: 이 문서의 D1~D5(별도 D-MMDD-NN 없음). 근거는 PO 채팅 12-25 13:56(화면 기록 13:37 과 함께).
- 스펙: `openspec/specs/instance-naming`(새 능력, 더함 4)
- 함께 가는 change: process-gpt-completion `openspec/changes/instance-semantic-naming`
  - 이름 짓기 한 단계
  - 기계적인 이름 가리기
  - 이름 언어 `name_language` → 건 변수 `__name_language`
  - `/generate-name` 의 `generated`
  - 기존 건 되채우기 계획
- PR: uengine-oss/process-gpt-lite(가지 `feat/instance-name-ai`)

## Context

- PO 녹화(12-25 13:37)에서 보드 카드와 업무 화면의 건 이름이 「영업활동 프로세스_5beb2108-…」처럼 uuid 로 보였다. 그래서 건끼리 구분되지 않았다.
- 그 이름은 Lite 가 아니라 엔진(process-gpt completion)이 붙였다.
  - 07-20 전 polling 이 「<정의 이름>_<uuid>」를 붙였다.
  - 그 뒤 코드는 이름이 정의 이름과 같을 때만 다시 지었다. 그래서 uuid 이름이 굳었다.
  - 근거는 completion change 의 design Context 에 있다.
- Lite 쪽에서 본 것은 셋이다.
  1. 영문 모드에서 `lib/engine.js` 가 이름을 규칙으로 고쳐 썼다.
     - `HANGUL` 정규식으로 한글 이름을 찾았다.
     - 그 이름을 「<정의 이름> · <시작 폼의 첫 짧은 값>」으로 바꿨다(`englishName` · `keepEnglishName`).
     - 시작 때 · 제출 때 · 5초 감시 때마다 바꿨다.
     - 뜻을 규칙으로 판단하는 일이라 금지 사항이다.
  2. 지도에서 바로 도는 건(`lib/ontology/mapengine.js`)은 `instNameOf` 로 「<프로세스> · <요청 제목>」을 따로 붙였다. 엔진의 이름 짓기와 다른 길이었다.
  3. 보드 · 업무 화면 · 목록은 이름을 `proc_inst_name || def.name || instId` 로 보였다. 이름이 비면 id 가 보였고, 「<정의>_<uuid>」는 그대로 보였다.
- 로컬 개발 DB(12-25)는 모든 건 684, 기계적 33 · AI 대체 이름 156 이다. 건수를 세는 쿼리는 completion design 에 있다.

## Goals / Non-Goals

**Goals:**
- Lite 는 건 이름을 짓거나 고쳐 쓰지 않는다. 시작 때 그 사람의 화면 언어만 엔진에 넘긴다.
- 지도에서 바로 도는 건도 엔진의 같은 이름 짓기 단계로 이름을 받는다.
- 이름이 아직 기계적인 값이면, 화면은 id 대신 「<프로세스> · <시작 시각>」으로 건을 구분해 보인다.
- 기계적인지는 그 건에 대해 아는 값과의 비교로만 가린다. completion 의 `needs_instance_name` 과 같은 비교다.

**Non-Goals:**
- 기존 건의 이름을 DB 에 되채우기. completion change 에 계획만 있다.
- 사람이 이름을 고치는 화면.
- 화면 이름을 저장하기. 보이기만 한다.

## Decisions

### 한눈에

| # | 결정 | 버린 길 |
|---|---|---|
| D1 | 이름은 process-gpt completion 의 이름 짓기 한 단계가 짓는다. Lite 는 `/complete` 에 `name_language: lang()` 만 넘긴다. 영문 정규식 바꾸기는 지운다 | Lite 가 같은 프롬프트로 모델 부르기 · Lite 가 `/generate-name` 으로 지어 polling 뒤에 덮어쓰기 · 정규식 유지 |
| D2 | 지도 건 = 자리 표시 이름으로 바로 시작한다. 이어서 `/generate-name`(kind instance · language · 요청 값)을 부르고, `generated: true` 일 때만 자리 표시를 바꾼다(조건부 update) | 지도 엔진에 프롬프트 따로 · 이름이 올 때까지 시작을 기다리기 |
| D3 | 화면 이름 = 서버의 `labelOf`. 기계적인 이름이면 「<프로세스> · <시작 시각>」을 쓰고, 응답의 `display_name` · 카드 `title` 로 내보낸다 | 화면(Vue)에서 셈 · 자리 표시 이름을 DB 에 저장 |
| D4 | 기계적인지 = 아는 값과 같은지(비었음 · 정의 이름 · 정의 id · 인스턴스 id · uuid · 「<정의>_<uuid>」 · 형식 없이 제 uuid 를 품음) | uuid 모양 정규식 · 한글 여부 · 모델에게 묻기 |
| D5 | 이름 언어 = 그 요청을 보낸 사람의 화면 언어 `lang()` | 회사 기본 언어 · 정의 이름의 언어 |

### D1 이름 짓기는 completion 의 한 단계 — process-gpt 를 먼저 계승

- `startProcess` 는 `/complete` 에 `name_language: lang()` 을 더해 보낸다.
  - completion 은 그 값을 건 변수 `__name_language` 로 남긴다.
  - polling 의 이름 짓기 단계가 첫 사람 단계 제출 값으로, 그 언어로 「<프로세스> · <입력 요약>」을 짓는다.
- 지운 것: `HANGUL` · `englishNames` · `englishName` · `keepEnglishName`, 그리고 시작 · 제출 · 감시에서 그것을 부르던 곳.
- 엔진의 이름은 Lite 가 다시 고치지 않는다.

이름 짓기를 어디에 둘지 견준 안:

| 안 | 장점 | 단점 |
|---|---|---|
| **A. completion 의 한 단계 + 언어 인자(채택)** | 프롬프트 · 규칙이 한 곳. vue3 · Lite · 지도 건이 같은 이름을 받는다. 이름은 입력이 생기는 첫 제출 때 polling 이 짓고, 앞뒤를 다투는 길이 없다 | 두 저장소를 함께 바꾼다. completion 을 먼저 배포해야 영문판 이름이 영어가 된다 |
| B. Lite 에서 같은 프롬프트로 모델 부르기 | Lite 만 바꾸면 된다 | 같은 프롬프트가 두 곳에 생겨 갈라진다. polling 이 짓는 이름과 Lite 가 짓는 이름이 다툰다 |
| C. Lite 가 `/generate-name` 으로 지어 polling 뒤에 덮어쓰기 | completion 을 조금만 바꾼다 | polling 과 앞뒤를 다툰다. 언제 덮어써도 되는지 Lite 에 규칙이 다시 생긴다(옛 한글 정규식이 그 규칙이었다) |
| D. 지금 정규식 유지 | 바꿀 것 없음 | 뜻을 규칙으로 판단한다. 영문판에서만 이름 모양이 다르다. 5초마다 DB 를 고쳐 쓴다 |

### D2 지도에서 바로 도는 건도 같은 단계

- `startMapCase` 는 지금처럼 자리 표시 이름 `instNameOf`(「<프로세스> · <요청 제목>」)로 건을 만든다.
- 건을 만든 뒤 `nameInstance` 를 부르되, 시작은 그것을 기다리지 않는다.
  - 요청 값은 제목 · 본문 앞 1500자 · 고객 · 보낸 사람이다. 그 가운데 비지 않은 것만 보낸다.
  - `/generate-name` 에 `{kind: 'instance', source, process_name, language}` 를 보낸다. 시간 제한은 30초다.
  - 답이 `generated: true` 이면 `update … where proc_inst_id=$1 and proc_inst_name is not distinct from $3`(자리 표시 이름일 때만)로 바꾼다.
  - 그 뒤 `process` 사건(`changed`)을 내어, 열린 보드 · 화면이 다시 읽게 한다.
- `generated` 가 false 이거나 없을 때(옛 completion), 오류가 나거나 시간을 넘겼을 때, 요청 값이 모두 비었을 때는 자리 표시 이름이 남는다.

**선택하지 않은 안:**
- 지도 엔진에 이름 프롬프트를 따로 두기 — D1 의 B 와 같은 갈라짐이다.
- 이름이 올 때까지 시작을 기다리기 — 모델 호출 몇 초에서 30초까지 시작 응답이 늦어진다. 자리 표시 「<프로세스> · <요청 제목>」만으로도 이미 구분된다.

### D3 화면 이름은 서버가 셈하고 저장하지 않는다

- `lib/instanceName.js`:
  - `instanceLabel` · `labelOf`: 뜻 있는 이름이면 그 이름을 쓴다.
  - 기계적인 이름이면 「<정의 이름> · <시작 시각>」을 쓴다.
  - 시각은 `Intl.DateTimeFormat`, 엔진의 서울 시각(`ENGINE_TZ`)으로 쓴다. 한국어 「12월 25일 14:05」, 영어 「Dec 25, 14:05」.
  - 시각이 없으면 정의 이름만, 그것도 없으면 「건」 · 「Case」를 쓴다.
- 쓰는 곳:
  - 보드 카드 `cardOf` 의 `title`
  - `getInstance` 의 `inst.display_name`(업무 화면 · 건 화면 머리 · 멈춤 알림 · 질문의 건 이름)
  - `listInstances` · `myTodos` 의 `display_name`(진행 중인 건 목록 · Home 할 일 카드)
  - `getTodo` 의 `instName`
  - 시작 메시지의 `instName`
  - 건 대화방 제목
  - 「완료 · <이름>」 알림
- 화면(`WorkPanel` · `InstanceHeader` · `RoutineList` · `HomeTodoCard`)은 `display_name` 을 먼저 쓴다.
- 이름 형식(`instanceNamePattern`)은 `getDefinition` 의 `namePattern` 과 목록 쿼리의 `name_pattern` 으로 함께 읽는다.

**선택하지 않은 안:**
- 화면에서 셈하기 — 같은 비교가 서버와 화면 두 곳에 생긴다. 목록 화면은 정의 id · 이름 형식을 모른다.
- 자리 표시 이름 「<프로세스> · <시각>」을 DB 에 저장하기 — 저장하면 그 이름은 더 이상 기계적인 값으로 보이지 않는다. 그러면 엔진의 이름 짓기 단계도, 되채우기도 그 건을 다시 짓지 않는다.

### D4 기계적인지는 아는 값과의 비교로만

- `isMechanicalName` 은 completion 의 `needs_instance_name` 과 같은 값으로 견준다.
  - 비었음 · 정의 이름 · 정의 id · 인스턴스 id
  - 인스턴스 id 의 마지막 `.` 뒤(uuid)
  - 「<정의 이름>_<uuid>」
  - 정의에 이름 형식이 없을 때 이 건 자신의 uuid 를 품은 이름
- 다른 건의 uuid 를 품은 이름, 사람이 쓴 이름, 형식이 id 를 넣게 한 이름은 그대로 보인다.

**선택하지 않은 안:** uuid 모양 정규식 · 한글 여부 · 모델에게 묻기. 뜻을 규칙이나 모델로 판단하면 사람이 쓴 이름까지 걸리고, 화면을 그릴 때마다 판단이 필요해진다.

**한계:** 다음 둘은 아는 값과 같지 않아서 화면에서 가려지지 않고 그대로 보인다.
- 옛 AI 대체 이름 「<정의 이름> · {"폼 키": …」
- 07-20 전 key 대체 이름(「sales_activity_pro」 같은 꼴)

이런 이름은 completion 의 되채우기 계획이 맡는다.

### D5 이름 언어는 그 사람의 화면 언어

- `lang()` 은 요청마다의 언어다(AsyncLocalStorage — 영문판 `en`, 그 밖 `ko`).
- 같은 회사 안에서도 영문판으로 시작한 건은 영어 이름, 한국어판으로 시작한 건은 한국어 이름을 받는다.

**선택하지 않은 안:**
- 회사 기본 언어 — 사람마다 화면 언어가 다르다.
- 정의 이름이 한글인지로 정하기 — D4 와 같은 규칙 판단이다.

## 그림

### 구조

```mermaid
classDiagram
  class InstanceName["server/lib/instanceName.js"] {
    <<module>>
    +isMechanicalName(name, instId, defId, procName, pattern) bool
    +instanceLabel(name, instId, defId, procName, startedAt, pattern) string
    +labelOf(inst, def) string
    +startLabel(at) string
    +nameByEngine(procName, source, language, pattern) string|null
    +nameInstance(instId, provisional, procName, source, language) string|null
  }
  class Engine["server/lib/engine.js"] {
    <<module>>
    +startProcess(me, defId, values) 
    +instanceThread(userId, instId, title)
    +watchInstance(me, instId)
  }
  class MapEngine["server/lib/ontology/mapengine.js"] {
    <<module>>
    +startMapCase(me, view, request)
  }
  class Screens["boards/service.js cardOf · processes.js getInstance · listInstances · myTodos · getTodo"] {
    <<module>>
    title / display_name / instName
  }
  class Completion["process-gpt completion"] {
    <<service>>
    POST /complete (name_language)
    POST /generate-name → name, generated
  }
  class ProcInst["bpm_proc_inst"] {
    <<table>>
    proc_inst_id text
    proc_inst_name text
    proc_def_id text
    start_date timestamp
  }
  Engine --> Completion : 시작 + name_language
  MapEngine --> InstanceName : nameInstance(기다리지 않음)
  InstanceName --> Completion : /generate-name
  InstanceName --> ProcInst : 자리 표시일 때만 바꿈
  Screens --> InstanceName : labelOf
  Engine --> InstanceName : labelOf(시작 메시지 · 대화방 · 완료 알림)
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람(영문판)
  participant S as Lite 서버
  participant C as completion
  participant D as bpm_proc_inst
  P->>S: 보드 「＋ 신청」
  S->>C: POST /complete (…, name_language: en)
  C->>D: 이름 = 정의 이름(자리 표시), __name_language = en
  S-->>P: 카드 「<프로세스> · Dec 25, 14:05」
  Note over C: polling 의 이름 짓기 단계(첫 제출 값 · en)
  C->>D: 이름 = 「<프로세스> · <입력 요약>」
  P->>S: 보드 다시 읽기
  S-->>P: 카드 = 엔진이 지은 이름 그대로
  P->>S: 지도에서 바로 시작(요청)
  S->>D: 이름 = 「<프로세스> · <요청 제목>」(자리 표시)
  S-->>P: 시작됨(기다리지 않음)
  S->>C: POST /generate-name {kind: instance, source, language}
  alt generated: true
    C-->>S: {name, generated: true}
    S->>D: 자리 표시일 때만 바꿈
    S-->>P: process changed → 화면 다시 읽음
  else generated: false · 오류 · 시간 넘김
    C-->>S: 대체 이름 · 오류
    Note over S: 자리 표시 그대로
  end
```

### 배포

배포 변화 없음. Lite 는 이미 부르던 completion 서비스의 다른 경로(`/generate-name`)를 더 부를 뿐이다. 새 서비스 · 환경 설정 · SQL 은 없다.

**배포 순서:** completion(`instance-semantic-naming`)을 먼저 배포한다. Lite 만 먼저 나가면 이렇게 된다.
- 옛 completion 은 `name_language` 를 모르고 버린다. 그래서 영문판 건 이름이 한국어로 지어진다. 예전의 정규식 바꾸기는 이미 없다.
- 지도 건은 `generated` 가 없는 답만 받아 자리 표시 이름이 남는다.
- 화면 이름(D3)은 Lite 배포와 함께 바로 쓰인다.

## 여러 사용자 · 여러 대일 때

- 상태는 `bpm_proc_inst` 한 곳에만 있다. 화면 이름은 읽을 때마다 셈하므로, 어느 Lite 서버가 응답해도 같다.
- 지도 건 이름 넣기:
  - 그 시작을 받은 Lite 서버가 한 번 부른다.
  - 넣기는 조건부 update 한 문장(「자리 표시 이름일 때만」)이다. 사람이 그 사이에 바꾼 이름이나 다른 이름 짓기를 덮지 않는다.
  - 그 서버가 이름을 받기 전에 죽으면 자리 표시 「<프로세스> · <요청 제목>」이 남는다. 그래도 구분은 된다.
  - 다시 부르는 대기열은 두지 않는다.
- BPM 건의 이름은 completion polling 이 짓는다. Lite 서버 수와 상관없다.
- 예전 `englishNames` 는 서버 메모리의 지도였다. 서버마다 따로 있어서 여러 대일 때 엇갈렸다. 그것이 없어졌다.

## Risks / Trade-offs

- [옛 대체 이름 · 07-20 전 key 이름은 화면에서 못 가림] → completion 의 되채우기 계획(승인 뒤)이 맡는다.
- [completion 보다 먼저 배포] 영문판 이름이 한국어가 된다. → 배포 순서(completion 먼저)를 PR · 결정 기록에 적었다.
- [지도 건 이름 짓기의 모델 비용] 지도에서 시작하는 건마다 한 번 부른다. 사람 손 · 메일 속도라 많지 않다.
- [이름이 늦게 바뀜] 이름이 바뀌면 열린 보드의 카드 제목이 한 번 바뀐다. 그 전에는 시작 시각으로 구분된다.
- [다른 열린 change 와 겹침] `process-board-map-bpmn` 도 `boards/service.js` · `work.js` · `WorkPanel.vue` · `InstanceHeader.vue` 를 고친다. 병합할 때 그 change 의 지도 보드 카드에도 `labelOf` 를 쓰면 된다.

## 결과

- 보드 · 업무 화면 · 목록 · 내 할 일 · 알림에 건 id · uuid 가 보이지 않는다. 이름이 생기기 전에도 건마다 시작 시각으로 구분된다.
- 영문판 · 지도 건이 같은 이름 짓기 단계에서 이름을 받는다.
- 시험(e2e/README 「210」):
  - 단위 IN-U-01~06
  - DB IN-I-01~04
  - 화면 F-IN-01~05
- 지켜볼 것: 운영에서 「이름 == 정의 이름」인 진행 중 건의 수. 이것은 completion 모델의 실패를 나타낸다.
