# ADR: 후행 습관 · 원칙 — 문서와 코드가 다른 다섯 곳을 코드 쪽 · 문서 쪽으로 바로잡는다

- 상태: 제안 · 2026-12-20
- 결정 기록: 승인 요청 A-1220-05(PO 승인 2026-12-20). 출처는 음성 질문 V-1220-01 코드 분석(origin/main 96671c8)
- 스펙: 새 `openspec/specs/followup-habits`(ADDED) · `openspec/specs/project-room`(ADDED 「프로젝트 원칙의 기록은 지금 것과 그 앞의 20개만 남는다」)
- 작업 보드: lite/followups-doc-code-gaps

## Context
문서가 코드와 달라서 다음 사람이 문서를 믿고 잘못 고치는 곳이 다섯이었다. 가운데 하나(정규식으로 뜻 판단)는 「말의 뜻은 정규식 · 하드코드로 가리지 않는다」는 저장소 원칙(스펙 `room-rules` 목적 · 「뜻은 모델 판단」)을 코드가 어기고 있었다.

| # | 문서 | 코드 | 고친 쪽 |
|---|---|---|---|
| 1 | 정규식으로 뜻을 가리지 않는다 | `RULE_WORDS` 가 「앞으로 …」를 모델보다 먼저 거르고, `pickClass` 가 낱말 정규식으로 결과물 종류를 고름 | 코드 — 모델 판단 |
| 2 | room-rules 가 스펙 `followup-habits` 를, 코드 주석이 설계 v0.2 · v0.3 을 가리킴 | 둘 다 저장소에 없음 | 문서 — 스펙을 쓰고 없는 설계 문서의 참조를 지움 |
| 3 | 원칙은 「지금 것 + 20개」 | 지금 것을 포함해 20행(이력 19개) | 코드 — 스펙대로 21행 |
| 4 | (스펙 없음) 브라우저 습관은 지운 줄을 남겨 다시 배우지 않음 | 후행 습관은 행을 지워 두 번 더 하면 다시 배움 | 코드 — 흔적을 남김 |
| 5 | 설정 `habit_publish` 의 `off` | 읽을 때만 숨기고 그래프에는 계속 씀 | 코드 — 쓰지 않음 |

## Goals / Non-Goals

**Goals:**
- 후행 습관에서 말의 뜻(상시 지시인지 · 어느 결과물인지)을 모델이 읽게 하고 낱말 정규식을 없앤다.
- 없던 스펙 `followup-habits` 를 코드 그대로 쓰고, 없는 설계 문서 참조를 정리한다.
- 원칙 기록 개수 · 지운 습관 · 공개 끔의 문서와 코드를 한쪽으로 맞춘다.

**Non-Goals:**
- 습관 저장 구조 개편(A-1220-03) · 마일스톤 기록 개수 · `pgpt-pro_process-ontology` 스펙을 이 저장소에 새로 쓰는 일.

## Decisions

### 1. 상시 지시인지 · 어느 결과물인지는 `judge.js` 로 읽는다
- `isRuleSaid(text)`: 낱말 관문(`maybeRule`)을 없애고 모델이 곧바로 읽는다(`judge()` — 보기 `rule`/`not`, 확신 0.8 이상일 때만 지시(틀린 「예」가 틀린 「아니오」보다 해로워 문턱을 높임, 보기 문구도 결과물 종류와 할 일이 둘 다 있어야 규칙)). 글이 비었거나 300자를 넘으면 읽지 않는다(길이는 뜻이 아니다).
- `pickClass(classes, text)`: 결과물 종류가 하나면 부르지 않고, 둘 이상이면 모델이 고른다. 못 읽거나 확신이 0.5 아래이면 첫째 종류(예전의 「말에 없으면 첫째」와 같은 마지막 수단).
- 모델 부르는 방식은 저장소의 다른 판정과 같다: `judge()` 에 `tokens: 600`(2,048 아래라 회사 모델 프록시에서 낮은 추론 수준으로 돈다 — `judge.js` 머리 주석), 한 번의 `timeoutMs`(8초). 판정 서버가 없는 운영에서는 빠른 모델이 읽는다.
- 신원 대조(`sameWords` — 띄어쓰기 · 문장 부호만 다른 같은 문장)와 확장자로 종류를 맞추는 `classOf` 는 뜻이 아니라 이름표 맞추기라 규칙으로 남겼다. 결과물 종류의 `word` 정규식 칸은 없앴다(어디서도 쓰이지 않게 됨).

**고르지 않은 안**
- 정규식은 두고 판정만 더한다(관문 앞에 두고 통과한 것만 모델에): 비용은 가장 적지만, 낱말이 없는 지시(「슬라이드가 나오면 늘 …」)를 영영 놓친다. 이것이 요청의 핵심이라 고르지 않았다.
- 첫 글자 확률(`oddsOf`)로 읽기: 후행 · 같은 일 · 맞는지 · 답은 이미 그렇게 읽고 있고 조정된 기준이 있다. 그러나 `oddsOf` 는 로그 확률을 주는 모델에서만 되고, 못 읽으면 null 이라 지시를 못 받는 쪽으로 간다. 이번 두 읽기는 요청대로 `judge.js` 에 맞췄다.

**대가**: 상시 지시 읽기는 이제 지시가 아닐 가능성이 훨씬 높은 모든 메시지(메인 채팅은 모든 말, 프로젝트 방은 방 판정이 「그 밖의 말」이라 한 말)에서 모델을 한 번 더 부른다(낮은 추론 · 600 토큰). 에이전트 실행 전 길에 있으므로 최대 8초를 기다리지만, 시간 초과 · 오류는 「지시가 아님」으로 떨어져 대화를 막지 않는다. 한 번에 한 말만 읽는다.

### 2. 스펙 `followup-habits` 는 코드가 하는 대로 쓴다
새 스펙을 처음 쓰는 것이라 임의로 바꾸지 않고 실제 동작(본 횟수 · 3연속 거절 · 3일 창 · 한 대화 한 번 · 사람마다 따로)을 적었다. 이번에 바뀐 세 곳(모델 판단 · 지운 습관 흔적 · 지도 설정)만 새 동작이다. 설계 v0.2 · v0.3 문서는 이 저장소에 없고 주석 · 시험 머리말 · SQL 머리말에 §번호만 남아 있어, 번호 참조는 지우고(내용은 주석 자체가 설명한다), 스펙 이름 `pgpt-pro_followup-habits` 는 `followup-habits` 로 바꿨다. `pgpt-pro_process-ontology` 는 process-gpt 저장소의 스펙 이름이라 그대로 두고 「설계 문서는 이 저장소에 없다」고만 적었다(이 change 에서 그 스펙을 새로 쓰지는 않는다).

### 3. 원칙 기록은 스펙대로 지금 것 + 20개
스펙(project-room), `SKILL.md` 모두 「가장 최근 행이 계획이고 그 앞의 `keepRows` 개가 이력」이라 코드를 맞췄다(`rowsKept(keep) = keep + 1`, 저장 시 정리와 기록 목록의 기본 한도 둘 다). `skills/project-plan/rules.json` 의 `keepRows: 20` 은 그대로다(이력 개수라는 뜻이 이제 맞다). 같은 모양의 마일스톤 목록(`projectMilestones.js`, `keepRows: 20`, 스펙은 「그 앞의 행 20개」)도 지금 것을 포함해 20행이라 같은 차이가 있지만 요청 범위 밖이라 건드리지 않고 보고한다.

### 4. 지운 습관은 `state='removed'` 흔적으로 남긴다 — 스키마 변경 없음
- 브라우저 습관은 `browser_allows` 의 `habit_off` 줄(최대 100)에 지운 줄을 남긴다. 후행 습관은 행 하나가 곧 습관이라 같은 칸을 새로 만들 필요 없이 행의 `state`(제약 없는 text, 기존 `on`/`muted`)에 `removed` 를 하나 더했다. 파일 · 묻는 말 · 마지막으로 물은 대화는 비우고 종류 · 일(`action`)만 가진다.
- 다시 배우지 않는 대조: `recordPair` 가 활동 중인 습관과 먼저 대조하고(예전 그대로), 없으면 같은 종류의 흔적과 같은 일인지 본다 — 같은 말(`sameWords`)은 흔적 전부(100개)에서, 뜻이 같은지는 모델이 가장 최근 12개까지(보기가 너무 길어지지 않게). 같은 일이면 `null` 을 돌려주고 새 행을 만들지 않는다. 호출하는 쪽(`learn`)은 「이어서 한 말이었다」로만 처리하고 더 묻지 않는다.
- 사람이 직접 되살리는 두 길(「앞으로 …」 말하기 · 회사 역할 루틴 카드에서 「네」)은 흔적을 다시 켠다(`readRule`, `recordPair(..., {explicit: true})`). 회사가 정한 자동 루틴(`autoRoutine`)은 사람이 지운 것을 되살리지 않는다.
- 흔적을 읽지 않아야 할 곳(목록 · 켜고 끄기 · 회사 지도 셈의 습관 읽기 · 방법 후보 join · 「내 습관이 있는가」 점검 · 카드가 습관을 읽는 `habitOf` · 카드의 「다시 묻지 않기」 갱신)에 `state <> 'removed'` 를 더했다. 지울 때는 그 습관을 묻던 대기 카드를 닫는다(spec-check 가 짚은 길: 남은 카드가 지운 습관을 되살리지 못한다). `ways.js` 의 `answerShare` 는 사람 본인이 방금 받은 카드의 습관을 번호로 읽는 길이라 그대로다.
- 흔적은 사람마다 100개(`REMOVED_KEEP`)까지 두고 오래된 것부터 지운다(브라우저 습관의 되돌린 줄 한도와 같게).

**고르지 않은 안**: 별도 테이블 · `browser_allows` 처럼 프로필 JSONB 한 칸에 모으기 — 스키마가 늘고 운영 SQL 이 필요하다. 행을 그대로 쓰면 SQL 없이 되고, 지울 때 한 문장이면 끝난다. 열 하나(`removed_at`)를 더하는 안도 있지만 `last_seen_at` 이 지운 때를 대신해 필요 없다.
**대가**: 흔적의 `action` 은 사람이 한 말 그대로 남는다(브라우저의 `habit_off` 줄도 말 그대로 남는다). 더 숨기고 싶으면 해시로 바꿀 수 있으나 같은 일인지 모델이 읽어야 하므로 글이 필요하다.

### 5. `habit_publish off` 는 그래프에 쓰지 않는다
- `build.js habitRoutines` 의 맨 앞에서 설정을 읽어 `off` 이면 습관 · 방 규칙 · 예약을 읽지도 쓰지도 않고, 이전 셈이 쓴 역할 루틴을 물러나게 한다: 습관 길(`TRIGGERS` source habit · told · rule, 범위 `role:`)은 `gone`, 예약 사건은 `writeTimers([])` 로 같이 물러나고, `habits.tasks = []` 를 돌려 주어 기존의 정리(`keptAfterBuild`)가 습관 일과 루틴 프로세스를 지도에서 뺀다(기록에는 남고, 켜면 다시 살아난다). 회사가 프로세스에 건 타이머(범위 회사)와 흐름에서 나온 일 · 사람이 말로 만든 프로세스는 건드리지 않는다.
- 예약을 만들거나 바꿀 때 그 자리에서 사건을 쓰는 길(`timers.js syncSchedule`)도 `off` 이면 쓰지 않는다. 지우는 쪽(예약이 없어졌을 때 사건을 거두는 일)은 그대로다.
- 설정은 읽는 곳이 하나다: `service.js habitSettings()`(`habitPublishOff` 가 부른다). 예전에 `off` 로 읽기만 숨기던 값(`service.js shownRoutine`)은 그대로 둔다. 설정을 바꾸는 순간 그래프를 다시 세지는 않는다(비싸다): 그 전까지는 읽을 때 걸러 보이지 않고, 다음 지도 셈에서 그래프에서도 물러난다.

**운영 SQL 필요 여부: 필요 없다.** 스키마 변경이 없고(`removed` 는 기존 칸의 새 값), 이미 `off` 인 회사의 그래프에 남은 길은 다음 지도 셈이 코드로 정리한다. 그래서 `deploy.json` 은 두지 않는다. 기존 `removed` 행은 아직 없다(예전에는 지우면 행이 사라졌다).

## 그림

### 구조

```mermaid
classDiagram
  class followups_js["lib/followups.js (고침)"] {
    +isRuleSaid(text, read) bool
    +pickClass(classes, text, read) cls
    +judged(state, question, options) choice·confidence
    +recordPair(user, cls, text, files, explicit) habit|null
    +removeHabit(userId, id) 흔적으로 남김 · 카드 닫기
    +readRule(user, text) habit|null
    REMOVED_KEEP = 100
  }
  class judge_js["lib/judge.js (그대로)"] {
    +judge(state, question, options, tokens, timeoutMs)
  }
  class pro_followups["pro_followups (SQL 변경 없음)"] {
    state: on · muted · removed
  }
  class build_js["lib/ontology/build.js (고침)"] {
    +habitPublishOff() bool
    +staleRoutineTriggers(before, live)
    habitRoutines() off 이면 쓰지 않고 물러남
  }
  class timers_js["lib/ontology/timers.js (고침)"] {
    +syncSchedule(id) off 이면 쓰지 않음
    +writeTimers(habits, peopleOf, w)
  }
  class service_js["lib/ontology/service.js (그대로)"] {
    +habitSettings() mode·min
  }
  class projectNote_js["lib/projectNote.js (고침)"] {
    +rowsKept(keep) = keep + 1
  }
  followups_js --> judge_js : 상시 지시 · 어느 결과물
  followups_js --> pro_followups : 흔적 · 읽기 제외
  build_js --> service_js : 설정 읽기
  build_js --> timers_js : 예약 사건
  timers_js ..> build_js : habitPublishOff
  build_js ..> pro_followups : state <> removed
```

배포 변화 없음 — 서버 코드와 화면 안내 한 줄만 바뀌고 SQL · 환경 변수는 그대로다(`PRO_JUDGE_*` 는 기존 판정 도우미의 것).

```mermaid
flowchart TD
  U["사람의 말"] --> J1{"isRuleSaid<br/>judge.js 낮은 추론 · 600 토큰"}
  J1 -->|"지시"| R["readRule: 결과물 종류 · 시킬 일 꺼내기"]
  J1 -->|"아님 · 못 읽음"| N["보통 말로 처리"]
  R --> S{"같은 종류의 같은 일"}
  S -->|"활동 중인 습관"| UP["다시 켬(직접 말함)"]
  S -->|"흔적(removed)"| BK["되살림 — 사람이 직접 말했다"]
  S -->|"없음"| NEW["새 습관"]
  T["턴 끝: 이어서 한 말"] --> J2{"isFollowup oddsOf"}
  J2 -->|"예"| PC["pickClass: 종류 하나면 그대로, 둘 이상이면 judge.js"]
  PC --> RP["recordPair"]
  RP -->|"활동 중과 같은 일"| SEEN["본 횟수 + 1"]
  RP -->|"흔적과 같은 일"| X["null — 다시 배우지 않음"]
  RP -->|"새로운 일"| NEW2["새 습관"]
```

```mermaid
stateDiagram-v2
  [*] --> on: 배움 · 직접 말함
  on --> muted: 연달아 3번 거절 · 다시 묻지 않기
  muted --> on: 설정에서 켬
  on --> removed: 설정에서 지움(파일 · 묻는 말 비움)
  muted --> removed: 설정에서 지움
  removed --> on: 「앞으로 …」 직접 말함 · 회사 루틴 카드 「네」
  removed --> [*]: 100개 넘으면 오래된 것부터 삭제
```

```mermaid
sequenceDiagram
  participant B as 지도 셈(build.js)
  participant S as pro_onto_settings
  participant G as Ontological 그래프
  B->>S: habit_publish 읽기
  alt off
    B->>G: 역할 루틴 길 · 예약 사건 → gone
    B-->>B: tasks=[] → 습관 일 · 루틴 프로세스 gone
  else threshold · all
    B->>B: 습관 · 방 규칙 · 예약 모으기(지운 습관 제외)
    B->>G: 역할 루틴 쓰기(역할 · 일 · 사람 수만)
  end
```

## 여러 사용자 · 여러 대일 때
- 습관은 회사 × 사람 행이고 상태는 Postgres 에만 있다. 흔적도 같은 행이라 서버가 여럿이어도 같다. 모델 읽기는 무상태이며 호출마다 새로 한다.
- 흔적 정리(100개)는 지울 때 그 사람 몫만 지운다. 두 서버가 동시에 지워도 같은 사람의 가장 오래된 흔적이 겹쳐 지워질 뿐 일관하다.
- 지도 셈은 서버 한 대 안에서 회사마다 한 번에 하나(`rebuild` 의 `running`, 메모리 Map)이다. 여러 대면 겹쳐 셀 수 있고 다음 셈이 바로잡는다. 설정은 그 셈이 습관을 모을 때 읽는다.

## Risks / Trade-offs
- 상시 지시 읽기의 모델 호출이 늘었다(위 대가). 읽을 수 없으면 지시가 아니라고 보므로 모델이 내려가면 「앞으로 …」 습관은 잠시 못 받는다(예전에는 낱말이 있으면 `oddsOf` 에 닿아야 했으니 같은 의존이다).
- 평가: `server/eval/followupsClass/cases.json`(개발 · 확인 각 24, 지어낸 말) 으로 오케스트레이터가 실제 모델에서 잰다. 하한은 규칙 90%(잘못 규칙이라 한 것 0건) · 종류 85%이고, 미달이면 개발 쪽 사례로 문구를 다듬고 확인 쪽은 마지막에 한 번만 본다.
- 지운 습관과 「같은 일」인지 모델이 읽으므로, 비슷하지만 다른 일을 모델이 같다고 읽으면 배우지 못한다(배움이 줄어드는 쪽의 오류). 사람이 직접 말하면 언제든 만들어진다.

## 범위 밖
- 습관 저장 구조 개편(A-1220-03 결정 대기).
- 마일스톤 목록의 기록 개수 차이(위 결정 3).
- `pgpt-pro_process-ontology` 스펙 · 설계 문서 자체를 이 저장소에 새로 쓰는 일.

## 결과
- 단위: `followups.test.js` 32건(상시 지시 · 결과물 종류 읽기는 가짜 읽기로, 낱말 정규식 없음 확인) · `followups-doc-gaps.test.js` 8건(21행 · 길 물러남 · 평가 사례 형식).
- 통합(로컬 Supabase): `followups-doc-gaps.integration.test.js` 5건 — 지운 습관 흔적 · 다시 배우지 않음 · 직접 말하면 복귀 · 100개 한도 · 남은 카드 · 원칙 21행 · 설정 off.
- 모델 평가 `server/eval/followupsClass/live.mjs` 는 오케스트레이터가 env 파일을 넣어 돌린다(점수만 출력).
- 하지 않은 시험: 설정 off 로 Ontological 그래프를 실제로 다시 세는 흐름(그래프 DB 가 필요 — 물러날 길을 가려내는 순수 함수와 설정 읽기만 시험).

## 확정된 결정
- 지운 습관의 흔적에 말 원문을 남기고 설정 › 습관에서 사람에게 알리는 안 (가)는 PO 승인(A-1220-23, 2026-12-20)으로 확정됐다. 「완전히 지우기」(나)와 해시 흔적(다)은 고르지 않았다.
