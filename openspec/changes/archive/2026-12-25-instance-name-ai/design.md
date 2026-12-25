# ADR: Lite 는 건 이름을 짓지 않는다. 엔진의 이름 짓기 단계 하나에 언어를 넘기고, 이름이 생기기 전에는 「<프로세스> · <시작 시각>」을 보인다

- 상태: 제안 · 2026-12-25
- 결정 기록: 이 문서의 D1~D7(별도 D-MMDD-NN 없음). 근거는 PO 채팅 12-25 13:56(화면 기록 13:37 과 함께), spec-check 14:46(verify.md).
- 스펙: `openspec/specs/instance-naming`(새 능력, 더함 5) · `openspec/specs/mail-work-folder` 바뀜 1(「메일이 들어온 일에는 작업 폴더가 하나 있다」 — 폴더 이름)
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
| D6 | 건 대화방의 자리 표시 제목은 이름이 생기면 그 이름으로 바꾼다(`retitleThreads`). 사람이 붙인 제목은 그대로 둔다 | 대화방 목록을 읽을 때마다 건과 조인 · 제목을 그대로 두기 |
| D7 | 메일 작업 폴더 이름 = 만들 때의 화면 이름. 그 뒤로는 바꾸지 않는다 | 이름이 생기면 폴더 이름도 바꾸기 |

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
- 요청에 제목이 없으면 자리 표시는 「<프로세스> · <시작 시각>」이다. 지도 건은 정의가 없어서, 화면이 그 이름을 「아는 값」과 견줄 수 없다. 그래서 자리 표시부터 시각으로 구분해 둔다.
- 건을 만든 뒤 `nameInstance` 를 부르되, 시작은 그것을 기다리지 않는다.
  - 요청 값은 제목 · 본문 앞 1500자 · 고객이다. 그 가운데 비지 않은 것만 보낸다.
  - 보낸 사람의 주소는 보내지 않는다(검증 A3-1). 이름은 그 건의 참여자 모두가 보는 목록에 나오기 때문이다. completion 의 이름 짓기 프롬프트도 연락처와 민감한 개인 정보를 이름에서 빼라고 한다.
  - 본문 앞부분은 보낸다. 제목만으로는 같은 고객의 건들이 구분되지 않기 때문이다. 원문 메일은 작업 폴더에만 있고, 이름에는 모델이 고른 요약만 들어간다.
  - `/generate-name` 에 `{kind: 'instance', source, process_name, language}` 를 보낸다. 시간 제한은 30초다.
  - 답이 `generated: true` 이면 `update … where proc_inst_id=$1 and proc_inst_name is not distinct from $3`(자리 표시 이름일 때만)로 바꾼다.
  - 그 뒤 시작한 사람에게 `process` 사건(`changed`)을 내어, 열린 화면이 다시 읽게 한다. 같은 건의 다른 사람 보드는 다음 30초 다시 읽기 때 바뀐다.
  - 건 대화방 가운데 자리 표시 제목(요청 제목 · 자리 표시 이름)인 것도 그 이름으로 바꾼다(D6).
- `generated` 가 false 이거나 없을 때(옛 completion), 오류가 나거나 시간을 넘겼을 때, 요청 값이 모두 비었을 때는 자리 표시 이름이 남는다.
- 상한: 한 서버에서 한꺼번에 기다리는 이름 짓기는 넷까지다(`NAMING_AT_ONCE`). 메일이 몰려 넷을 넘으면 그 건은 부르지 않고 자리 표시 이름으로 둔다(검증 B3-2).
  - 이름 짓기는 화면에 기다림이 없는 덤이다. 그래서 줄을 세우지 않는다. 자리 표시만으로도 제목과 시각으로 건이 구분된다.
  - 사람별 · 회사별 상한을 따로 두지 않은 까닭: 지도 건 시작 자체가 사람의 손이나 메일 도착 속도를 따른다. 그래서 서버당 상한 하나로 모델 호출이 쏠리는 것을 막는다.
  - 회사 사이의 영향: 한 서버에서 한 회사의 메일이 몰려 넷을 다 쓰면, 그동안 시작한 다른 회사의 지도 건도 자리 표시 이름으로 남는다. 잃는 것은 이름의 덤뿐이다. 건 · 단계 · 화면은 영향을 받지 않는다. 회사별 상한이 필요해지면 이 셈을 회사마다 나누면 된다.
- 보낸 사람이 표시 이름 없이 주소뿐이면, 메일 흐름이 고객 값으로 그 주소를 넣는다. 이 값이 보낸 사람 값과 같으면 고객 값도 보내지 않는다. 형식을 따지지 않고 아는 값과 견줄 뿐이다.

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
  - `getInstance` 의 `inst.display_name`. 업무 화면 · 건 화면 머리 · 보드의 멈춤 알림 · 질문의 건 이름 · 회의 자료 · 공유 받기 · 지도 건 화면의 모델 문맥이 이것을 쓴다.
  - `listInstances` · `myTodos` 의 `display_name`. 진행 중인 건 목록 · Home 할 일 카드 · 채팅의 건 목록과 할 일 목록 · 회의 자료로 고르는 건 목록이 이것을 쓴다.
  - `getTodo` 의 `instName`
  - 시작 메시지의 `instName`
  - 건 대화방 제목(처음 만들 때)
  - 「완료 · <이름>」 알림, 에이전트 단계가 멈췄다는 알림. 알림은 받는 사람의 언어로 쓴다.
  - 지도 건이 끝났다는 알림(`mapengine.js` `completeCase`)도 같다. 알림은 건 줄을 다시 읽어 `caseNameOf` → `labelOf` 로 쓴다. 언어는 시작한 사람이 저장한 언어(`langOf`)다. 마지막 단계는 다른 사람이나 에이전트가 낼 수 있기 때문이다(검증 3회차 B4-1). 지도에서 건을 옮기거나 되감은 뒤 돌려주는 `instName` 도 같은 이름이다.
- 메일 흐름(카드의 연결된 건 · 잇기 · 같은 스레드 · 이을 수 있는 건 목록)도 건 줄을 읽을 때 같은 화면 이름을 쓴다. 그래서 카드 · 건 대화방 제목 · 「메일이 이어졌어요」 알림에 uuid 가 남지 않는다(검증 2회차 B4-1).
- 이번에 바꾸지 않고 저장된 이름을 그대로 보이는 곳:
  - 작업실 목록의 건 이름 · 로컬 에이전트 실행의 건 이름 · 폴더의 건 줄 꼬리표 · AI 활동의 프로세스 줄 · 개선 분석 · 프로세스 마이닝 작업자가 만드는 건 대화방(이 change 전부터 `engine.js` 와 따로 있음) · 구매 시나리오 예제
  - 이곳들의 옛 이름은 completion 의 기존 건 되채우기가 고친다. 되채우기가 미뤄지면 같은 `labelOf` 를 쓰도록 옮기면 된다.
- 한 번 쓰고 마는 글(알림 · 시작 메시지 · 작업 폴더 이름)은 그때의 화면 이름을 남긴다. 「저장하지 않는다」는 건 이름 칸(`bpm_proc_inst.proc_inst_name`)에 대한 말이다.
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

### D6 건 대화방 제목은 이름이 생기면 따라간다

- 건 대화방은 사람마다 하나다. 처음 열 때나 메일 · 지도가 시작할 때 만들어지므로, 이름이 생기기 전에 제목이 정해진다.
- 이름이 뜻 있는 이름이 되면 `retitleThreads` 가 그 건의 대화방을 읽는다. 제목이 다음 가운데 하나인 방만 그 이름으로 바꾼다.
  - 기계적인 값
  - 「<프로세스> · <시작 시각>」(한국어 · 영어 둘 다)
  - 부른 쪽이 넣은 자리 표시. 지도 건이면 자리 표시 이름과 요청 제목이다.
- 부르는 때는 셋이다.
  - BPM 건: 시작한 사람이 지켜보는 동안 이름이 바뀔 때(5초 감시의 비교 값에 이름을 넣었다)
  - 누군가 건 화면 · 업무 화면을 열 때(기다리지 않음)
  - 지도 건: 이름이 들어갈 때
- 사람이 붙인 제목, 메일 제목이 아닌 다른 제목은 그대로 둔다.

**선택하지 않은 안:**
- 대화방 목록 · 검색을 읽을 때마다 건과 조인해 제목을 셈하기 — 대화방 목록 · 찾기 · 공유가 모두 `pro_threads.title` 을 읽는다. 읽는 곳마다 고쳐야 한다.
- 제목을 그대로 두기 — 찾기(`chat-search`)에 옛 자리 표시가 남는다(검증 A1-1).

### D7 메일 작업 폴더 이름은 만들 때의 화면 이름

- 작업 폴더를 만들 때 건 줄을 읽는다. 받은 이름(부른 쪽이 읽은 것)까지 같은 `labelOf` 로 거른다. 그래서 옛 「<정의>_<uuid>」나 id 가 폴더 이름이 되지 않는다.
- 그 뒤 엔진이 이름을 지어도 폴더 이름은 바꾸지 않는다. 이미 폴더를 본 사람 · 공유 링크 · 폴더 안의 기록이 그 이름을 쓰기 때문이다. `mail-work-folder` 스펙 「이름은 인스턴스 이름과 같다」를 「만들 때 화면에 보이는 인스턴스 이름」으로 바꿨다.

**선택하지 않은 안:** 이름이 생기면 폴더 이름도 바꾸기 — 공유 폴더 이름이 소리 없이 바뀐다. 같은 이름의 다른 폴더가 있으면 번호가 다시 붙는다.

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
    +nameInstance(instId, provisional, procName, source, language, staleTitles) string|null
    +retitleThreads(inst, def, stale) number
  }
  class Threads["pro_threads"] {
    <<table>>
    kind 'process'
    ref text
    title text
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
  InstanceName --> Threads : 자리 표시 제목만 이름으로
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
  - 한꺼번에 기다리는 이름 짓기는 서버마다 넷까지다. 서버가 늘면 전체 상한도 그만큼 는다. 모델 쪽 상한은 completion · 모델 게이트웨이가 정한다.
- 대화방 제목 바꾸기는 조건이 붙은 update 하나다. 여러 서버가 함께 불러도 결과가 같다(같은 이름으로 바꿈).
- BPM 건의 이름은 completion polling 이 짓는다. Lite 서버 수와 상관없다.
- 예전 `englishNames` 는 서버 메모리의 지도였다. 서버마다 따로 있어서 여러 대일 때 엇갈렸다. 그것이 없어졌다.

## Risks / Trade-offs

- [옛 대체 이름 · 07-20 전 key 이름은 화면에서 못 가림] → completion 의 되채우기 계획(승인 뒤)이 맡는다.
- [completion 보다 먼저 배포] 영문판 이름이 한국어가 된다. → 배포 순서(completion 먼저)를 PR · 결정 기록에 적었다.
- [지도 건 이름 짓기의 모델 비용] 지도에서 시작하는 건마다 한 번 부른다. 사람 손 · 메일 속도라 많지 않다.
- [이름이 늦게 바뀜] 이름이 바뀌면 열린 보드의 카드 제목이 한 번 바뀐다. 그 전에는 시작 시각으로 구분된다.
- [다른 가지의 후속 change 와 겹침] `process-board-map-bpmn`(다른 가지 · 이 작업 트리에는 없음)도 `boards/service.js` · `work.js` · `WorkPanel.vue` · `InstanceHeader.vue` 를 고친다. 병합할 때 그 change 의 지도 보드 카드에도 `labelOf` 를 쓰면 된다.
- [두 저장소의 같은 비교] 기계적인 이름 비교가 Lite(`isMechanicalName`)와 completion(`needs_instance_name`) 두 곳에 있다. 두 시험(IN-U-01 · 02 와 completion `test_instance_naming.py`)이 같은 예(정의 이름 · 정의 id · 인스턴스 id · uuid · 「<정의>_<uuid>」 · 이름 바뀐 정의 · 다른 건의 uuid · id 를 넣는 형식)를 쓴다.
- [실제 completion 확인] 계약(`name_language` · `generated`)은 completion#11 과 맞췄다. 실제 completion 작업 트리의 `/generate-name` 을 이 맥의 로컬 모델(qwen2.5-coder 7B)로 돌린 결과는 record 「시험」에 있다. 연락처가 든 본문에서도 이름에 연락처가 들어가지 않았다. 이름 형식은 이 작은 모델이 따르지 않았다. 운영 모델로는 확인하지 않았다.

## 결과

- 보드 · 업무 화면 · 목록 · 내 할 일 · 알림에 건 id · uuid 가 보이지 않는다. 이름이 생기기 전에도 건마다 시작 시각으로 구분된다.
- 영문판 · 지도 건이 같은 이름 짓기 단계에서 이름을 받는다.
- 시험(e2e/README 「210」):
  - 단위 IN-U-01~08
  - DB IN-I-01~05, 메일 작업 폴더 이름
  - 화면 F-IN-01~05
- 지켜볼 것: 운영에서 「이름 == 정의 이름」인 진행 중 건의 수. 이것은 completion 모델의 실패를 나타낸다.
