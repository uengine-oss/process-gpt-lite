# ADR: 요일은 서버가 날짜로 계산한 달력에서 — AI 는 그 달력을 받아 날짜를 따르고, 마일스톤은 날짜의 요일만 보인다

- 상태: 제안 · 2026-12-11
- 결정 기록: 위임 판단(proposal 「확인할 것 · 위임 판단」 — 틀린 요일이 보인 자리를 답 받기 전까지는 전체 조사로 진행)
- 스펙: `openspec/specs/date-weekday`(새 능력) 「사람에게 보이는 요일은 날짜로 계산한다」 · 「AI 답은 서버가 날짜로 계산한 달력을 받는다」 · 「날짜를 읽어 남기는 AI 도 같은 달력을 받고 …」 · 「마일스톤은 글의 요일이 날짜와 다르면 칩에서 알린다」 · 「달력 범위와 지시 글은 회사 스킬에서 고쳐 쓴다」
- 설계 노트: 이 문서(별도 `docs/` 노트 없음). 앞선 설계: `openspec/changes/archive/2026-12-06-project-milestones/design.md`
- PR: uengine-oss/process-gpt-lite (브랜치 `feat/weekday-from-date`)
- 작업 보드: change `weekday-from-date`

## Context

2026-12-11 대시보드 요청: 「요일이 질못됨. 입력단계에서 잘못 입력되었더라도 날짜기준으로 정확한 요일계산필요」. 캡처 두 장은 교육 과정 프로젝트의 패널(마일스톤 「12. 18.(금) ~ 20.(일)」 · 「12. 21.(월) ~ 23.(수)」)과 휴대폰 달력(2026년 12월 — 18일은 금요일)이다. 패널의 마일스톤 칸은 날짜로 계산해 달력과 맞다. 패널 뒤에는 AI 답(실라버스 설계안)이 있다.

조사(코드 전체에서 날짜와 요일을 함께 보이거나 말하는 자리):

| 자리 | 요일을 어디서 얻나 | 판정 |
|---|---|---|
| 마일스톤 칸 · 칩 · 모델에게 보이는 목록(`projectMilestones.js` · `src/milestones.js`) | 날짜로 계산 | 맞음 |
| 약속 알림 배지 · 알림 글 · 모델 입력의 21일 달력(`agenda/*`) | 날짜로 계산 | 맞음 |
| 캘린더 일정 글(`calendarEvent.js whenText`) · 메일 답장 시트 · 대화 날짜 구분선 · 예약 다음 실행 · 날씨 | 날짜 · 시각으로 계산(`Intl`) | 맞음 |
| 영어 화면의 한국어 날짜 글 옮기기(`src/i18n/translate.js`) | **원문에 적힌 요일을 그대로 옮김** | 고침 |
| AI 답(deepagents 턴, `agent.js delegate`) | **오늘 날짜조차 받지 않음** — deepagents(feat/pgpt-lite) 시스템 프롬프트에도 날짜가 없다. 요일은 모델의 짐작이거나 입력 글의 요일을 옮긴 것 | 고침(주 의심 지점) |
| 앞단 라우터(`routeTurn`) | 지금 시각은 받지만 요일 없음 | 고침 |
| 브라우저 작업 에이전트(`browser.js agentPrompt`) | 날짜 없음 | 고침 |
| 마일스톤 모델(채우기 · 고치기 · 말로) | 오늘(날짜 · 요일)만. 「12월 18일(목)」처럼 날짜와 요일이 어긋나면 어느 쪽을 따를지 지시가 없다 | 고침 |
| 약속 알림 · 메일 일정 읽기 | 3주 달력 · 오늘. 어긋날 때 지시 없음, 3주 밖 날짜는 모델이 계산 | 고침 |
| 프로젝트 원칙 · 시작 카드 · 메일 답장 계획 · 대신 답 · 맡기기 의도 · 단계 초안 · 문서 채우기 | 오늘이 없거나 요일 없는 날짜만 | 고침 |

틀린 요일이 보인 정확한 자리는 사람에게 묻는 중이다. 가장 유력한 것은 AI 답(날짜 정보 없이 입력 글의 요일을 옮겨 쓴 실라버스 일정)이다.

## Goals / Non-Goals

**Goals:**
- 사람에게 보이는 요일은 모두 날짜로 계산한 값이다.
- 모델이 날짜와 요일을 쓰는 모든 호출이 서버가 계산한 달력(오늘 · 몇 달 치 날짜별 요일)과 「날짜를 따른다」는 지시를 받는다.
- 입력 글의 요일이 날짜와 어긋나면 AI 답에서 모델이 알린다. 마일스톤 · 약속 · 메일 일정은 날짜의 요일만 보이고, 글의 틀린 요일을 작은 글로 남기지 않는다(2026-12-12 PO 피드백 「기존 잘못된 요일을 작게 남길 필요없음」).
- 답 글을 정규식으로 고치지 않는다. 날짜 → 요일 계산만 코드가 한다.

**Non-Goals:**
- 달력 앱 연동(proposal 「범위 밖」).
- deepagents(다른 저장소)의 시스템 프롬프트 변경.
- 이미 저장된 AI 답 · 파일 · 원칙 글의 요일을 고쳐 쓰기(새로 쓰는 글부터 맞는다).
- 마일스톤 · 약속 알림 · 메일 일정에서 글의 틀린 요일을 칩 · 메모 · 설명으로 알리기(12-12 PO 피드백으로 뺐다 — 결정 4).

## Decisions

### 1. AI 에게는 「도구」가 아니라 「달력 맥락」을 준다 — 턴 메시지 끝에 달력 블록

`server/lib/dayCalendar.js` 가 회사 시간대의 오늘과 지난달 ~ 3달 뒤 날짜별 요일을 계산해 블록으로 만든다. `delegate` 가 다른 안내(첨부 · 프로젝트 원칙 · 작업 메모)처럼 메시지 끝, 언어 지시 앞에 붙인다. 블록의 지시 글은 스킬 `weekday-calendar` 의 `prompts/turn.md`(영어 `turn-en.md`)에 있다.

모델이 할 일은 「찾아 읽기」뿐이다: 「2026-12 | 1(화) … / 14(월) 15(화) 16(수) 17(목) 18(금) 19(토) 20(일) / …」. 계산이 필요 없으므로 작은 모델도 틀리기 어렵다.

**선택하지 않은 안:**
- 날짜 → 요일 MCP 도구(Lite 도구 서버에 `date_weekday`) — 도구 서버가 회사마다 연결돼야 하고(공통 MCP 목록), 모델이 부르지 않으면 효과가 없으며(오늘 날짜도 여전히 모름), 한 번 더 왕복한다. 달력으로 부족한 먼 날짜가 실제로 문제가 되면 그때 더한다.
- deepagents 시스템 프롬프트에 오늘 날짜 넣기 — 다른 저장소 · 다른 배포이고 Classic 에도 영향을 준다. Lite 는 이미 턴마다 맥락을 메시지에 붙인다.
- deepagents 시스템 스킬(progressive disclosure)로 요일 계산 스크립트 — 모델이 스킬을 읽어야 하고, 오늘 날짜는 스킬로 줄 수 없다.
- 답 글에서 「12월 18일(목)」을 정규식으로 찾아 고치기 — 사용자 원칙(정규식 · 하드코드 금지) 위반. 「목요일 회의는 그대로」처럼 날짜 없는 요일까지 건드릴 위험.

- 「스킬을 만드는 턴」은 기존 `delegate` 의 `mode === 'skill'`(이미 있던 분기)로 가린다. 이 change 는 새 낱말 규칙을 더하지 않는다.
- 브라우저 작업 에이전트는 답을 쓰지 않고 사이트에서 날짜를 고르므로 날짜 읽기용 지시(`read.md`)와 이번 달 · 다음 달 달력을 받는다. 시스템 프롬프트(할 일의 규칙)는 건드리지 않고, 그 뒤에 자료 메시지 하나로 넣는다(프로젝트 계획을 넣는 방식과 같다). 행동마다 반복되는 프롬프트라 영어 한 블록 · 두 달로 줄였다.
- 달력을 만들지 못하면(스킬 · 계산 오류) 그 호출은 달력 없이 그대로 간다(`readCalendarSafe` · `turnCalendar().catch`). 달력은 보조 자료이고, 실패가 턴이나 배경 읽기를 막지 않는다.

### 2. 달력 꼴 — 달마다 한 줄, 날짜(요일), 주는 「/」로 나눈다

- 한국어 「2026-12 | 1(화) 2(수) 3(목) 4(금) 5(토) 6(일) / 7(월) …」, 영어 「2026-12 | 1(Tue) 2(Wed) … / 7(Mon) …」. 「6일」처럼 쓰면 일요일과 「6일」이 헷갈려 괄호를 쓴다.
- 기본 범위는 지난달 ~ 3달 뒤(다섯 달, 한국어 약 800자). 마일스톤은 프로젝트 일정이 멀 수 있어 12달 뒤까지(배경 호출이라 비용이 적다), 브라우저 작업은 행동마다 프롬프트가 반복되므로 이번 달 · 다음 달.

**선택하지 않은 안:**
- 약속 알림의 21일 목록만 — 교육 · 납품 일정은 한두 달 뒤가 흔하다.
- 달마다 1일의 요일만 — 모델이 7로 나눈 나머지를 계산해야 한다(작은 모델이 자주 틀림).
- 1년 치를 매 턴 — 매 턴 약 3천 자. 비용 대비 효과가 낮다.

### 3. 날짜와 요일이 어긋나면 날짜를 따른다

요청 원문(「잘못 입력되었더라도 날짜기준으로」)을 그대로 규칙으로 삼는다. 요일만 있는 말(「다음 주 목요일」)은 그 말을 한 때를 기준으로 달력에서 날짜를 찾는다(기존 규칙 그대로).

**선택하지 않은 안:** 어긋날 때마다 사람에게 묻기 — 마일스톤 · 약속은 배경에서 채워지므로 물을 자리가 없다. AI 답은 어긋남을 알리므로 사람이 바로잡을 수 있다.

### 4. 마일스톤은 날짜만 따른다 — 글의 틀린 요일은 받지도 보이지도 않는다(12-12 PO 피드백)

마일스톤 프롬프트(채우기 · 고치기 · 말로)는 달력과 「글의 날짜와 요일이 어긋나면 날짜를 따른다」만 받는다. 답의 꼴은 바뀌지 않는다(날짜 · 끝날 · 이름 · 종류 · 근거 · 확신). 서버는 모델이 다른 칸을 보내도 받지 않고, 칩 · 패널 · 열린 줄은 날짜에서 계산한 요일만 쓴다. 이전에 저장된 `said` 칸은 읽을 때 버린다.

처음 구현(12-11)은 모델이 「글에 적힌 요일」(`saidWeekday` · `saidEndWeekday`)을 숫자로 답하게 했다. 서버가 그 숫자를 날짜의 요일과 비교해 칩 끝에 「· 글에는 (목)으로 적혀 있었지만 12. 18.은 (금)이에요」를 붙이고, 열린 줄에도 보였다. 검수에서 PO 가 「기존 잘못된 요일을 작게 남길 필요없음」이라고 해서 그 칸과 표시를 모두 뺐다. 그 칸은 이 표시에만 쓰였으므로 답의 꼴도 처음 모양으로 돌렸다. 같은 까닭으로 약속 알림의 메모 · 메일 일정의 설명에 「글에는 목요일로 적혀 있었어요」를 남기라던 프롬프트 줄도 「틀린 요일은 옮겨 적지 않는다」로 바꿨다. AI 답에서 「18일은 금요일이에요」라고 알리는 것은 그대로다. 답의 내용이지, 화면에 남는 작은 글이 아니기 때문이다.

**선택하지 않은 안:**
- 「적힌 요일」 칸은 두고 표시만 끄기 — 쓰이지 않는 칸이 프롬프트와 저장 모양에 남는다.
- 근거 글에서 「(목)」을 정규식으로 찾아 비교 — 사용자 원칙 위반(처음 설계에서도 고르지 않음).

### 5. 날짜를 읽는 다른 모델 호출에도 같은 블록 — 지시는 블록 안에

마일스톤 · 약속 · 메일 일정 · 원칙 · 시작 카드 · 메일 답장 계획 · 대신 답 · 맡기기 의도 · 단계 초안 · 문서 채우기는 각자의 입력에 달력 블록(지시는 스킬 `prompts/read.md`)을 더한다. 프롬프트 파일마다 규칙을 따로 고치지 않아도 되고, 회사는 한 곳(`weekday-calendar`)만 고치면 된다. 마일스톤 · 약속 · 메일 일정은 자기 프롬프트에도 「어긋나면 날짜를 따른다」를 더한다.

JSON 입력인 약속 알림 · 메일 일정은 입력에 `months`(달마다 한 줄, 그 사람의 시간대)만 더하고, 규칙(「어긋나면 날짜를 따르고, 틀린 요일은 notes · description 에 옮겨 적지 않는다」)은 각자의 프롬프트(`read-plans.md` · `read-event.md`)에 둔다 — JSON 안에 지시 글을 넣지 않기 위해서다. 대신 답은 판정이 아니라 답 쓰기(compose) 입력에만 달력을 넣는다.

**선택하지 않은 안:** 프롬프트 파일 열 개에 같은 규칙을 복사 — 고칠 곳이 흩어지고 한 곳을 빠뜨리기 쉽다.

### 6. 영어 화면의 날짜 글은 요일을 다시 계산한다

`src/i18n/translate.js` 의 날짜 규칙은 이미 「2026년 12월 18일 (목)」 꼴을 읽어 영어로 바꾼다(형식 변환이지 뜻 판단이 아님). 이때 원문의 요일 대신 날짜로 계산한 요일을 쓴다. 연도가 없으면 오늘과 가장 가까운 해(작년 · 올해 · 내년)의 그 날짜로 계산한다. 원문에 요일이 없으면 지금처럼 요일을 붙이지 않는다.

### 7. 재사용 — 서버의 요일 계산은 한 곳(`dayCalendar.js`)으로 모으고, 기존 공개 함수는 그것을 다시 내보낸다

요일 계산이 서버에 네 벌(`projectMilestones.weekday` · `agenda/read.js dayWord` · `agenda/store.js` · `agenda/trip.js` 의 `KO_DAY` · `calendarEvent.js whenText` 의 `weekdayOf`) 있었다. 두 번째 구현을 더하지 않도록(spec-check B1):
- `dayCalendar.js` 가 날짜 → 요일(`weekdayIndex` · `weekdayName`)과 회사 시간대의 오늘(`todayOf`)을 갖는다. 맨 위에서 가져오는 것은 `lang.js` 뿐이라(스킬은 필요할 때 읽음) 순수 모듈인 `calendarEvent.js` 도 가져다 쓸 수 있다.
- `projectMilestones.weekday` · `dayOf` 는 이름과 쓰임을 그대로 둔 채 `dayCalendar` 의 함수를 다시 내보낸다(호출하는 곳 · 시험이 많다).
- `agenda/read.js` · `agenda/store.js` · `agenda/trip.js` · `calendarEvent.js whenText` 의 요일은 `weekdayName` · `nameOfIndex` 로 바꾼다. `agenda/read.js calendarOf`(3주 목록 · 「이번 주 · 다음 주」 표시)는 쓰임이 달라 그대로 두되, 요일은 같은 함수에서 얻는다. 달 단위 줄(`monthLine`)은 달마다 한 줄이라 3주 목록과 꼴이 다르다.
- 화면(브라우저)은 서버 모듈을 가져오지 않는다. `src/i18n/translate.js` 는 이미 있는 `src/milestones.js weekday` 를 가져다 쓴다.
- 스킬 읽기: `skillPack`(회사 스킬 → 기본판, 서버마다 잠깐 기억). 날짜 읽기의 시간대는 그 호출이 이미 쓰는 것(약속 · 메일 일정 = 그 사람의 시간대 `validTz`, 나머지 = `PRO_TZ`, 기본 Asia/Seoul)을 달력에도 넘긴다.

**선택하지 않은 안:** `dayCalendar` 를 따로 두고 기존 계산은 그대로 — 같은 일을 하는 다섯 번째 구현이 된다. `calendarEvent.js` 로 모으기 — 그 모듈은 메일 일정의 꼴 검사가 본업이고, 스킬 · 언어를 알지 못한다.

### 8. 마일스톤의 달력 범위는 `project-milestones` 스킬에

마일스톤의 한도(확신 · 곧 · 30개 · 5턴 · 10분)는 이미 `skills/project-milestones` 에 있다. 달력의 길이(`calendarMonths` 12)도 그곳에 두어 마일스톤 설정을 한 곳에서 고친다. 지시 글만 모든 날짜 읽기가 함께 쓰는 `skills/weekday-calendar` 의 `read.md` 를 쓴다.

## 그림

### 구조

```mermaid
classDiagram
  class DayCalendar["lib/dayCalendar.js"] {
    <<module>>
    +weekdayIndex(day) int
    +weekdayName(day, en) string
    +todayText(now, tz, en) string
    +monthLines(now, tz, en, before, after) string[]
    +calendarBlock(opts) string
    +calendarSkill() skill
    +turnCalendar(opts) string
    +readCalendar(opts) string
  }
  class CalendarEvent["lib/calendarEvent.js"] {
    <<module>>
    +whenText(ev) 요일은 nameOfIndex
  }
  class AgendaRead["lib/agenda/read.js"] {
    +calendarOf() 3주 목록
    +inputFor() + months
  }
  class Skill["skills/weekday-calendar"] {
    <<skill>>
    rules.json monthsBefore monthsAfter browserMonthsAfter turns
    prompts/turn.md turn-en.md read.md read-en.md
  }
  class Agent["lib/agent.js"] {
    +delegate() message + 달력 블록
    +routeTurn() 지금 시각(요일)
  }
  class Milestones["lib/projectMilestones.js"] {
    +draft() 입력에 달력
    +changeText() 칩 — 날짜의 요일
  }
  class Readers["agenda/read · mailCard · projectNote · chatProject · mailReply · awayReply · handoverIntent · ontology/run · ontology/stepdoc · browser"] {
    <<modules>>
  }
  class Translate["src/i18n/translate.js"] {
    +날짜 규칙: 요일 다시 계산
  }
  DayCalendar --> Skill : 읽는다(skillPack)
  Agent --> DayCalendar
  Milestones --> DayCalendar : weekday · dayOf 다시 내보냄
  Readers --> DayCalendar
  CalendarEvent --> DayCalendar
  AgendaRead --> DayCalendar
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant S as Lite 서버
  participant C as dayCalendar
  participant A as deepagents
  participant M as 마일스톤 모델
  P->>S: 「교육 12월 18일(목)부터 3일 일정표 만들어 줘」
  S->>C: turnCalendar(오늘, 시간대, 언어)
  alt 스킬을 읽음
    C-->>S: 오늘 2026-12-11(금) · 2026-12 | … 18(금) 19(토) 20(일) … + 지시(turn.md)
  else 스킬을 읽지 못함 · turns=false
    C-->>S: 기본판 값과 글 · (turns=false 면 빈 글 — 달력 없이 보냄)
  end
  S->>A: 메시지 + 달력 블록
  A-->>P: 일정표 18(금)~20(일) + 「18일은 금요일이에요 — 글에는 목요일」
  S->>M: (턴 뒤) 마일스톤 고치기 입력 + 달력
  alt 모델이 날짜를 답함
    M-->>S: add {date 2026-12-18, end 2026-12-20}(글의 「(목)」이 아니라 날짜를 따름)
    S-->>P: 칩 「마일스톤에 넣었어요: 12. 18.(금) ~ 12. 20.(일) …」 — 날짜의 요일만(글의 요일은 남기지 않음)
  else 모델 실패(JSON 아님)
    S-->>S: 목록 그대로 · 10분 쉼(기존 동작)
  end
```

### 배포

배포 변화 없음(새 서비스 · 파드 · 환경 변수 · SQL 없음. 새 기본 스킬 폴더 `skills/weekday-calendar` 가 이미지에 함께 들어간다).

## 여러 사용자 · 여러 대일 때

- 달력은 상태 없는 계산이다(오늘 · 시간대 · 언어 → 같은 결과). 서버를 늘려도 같은 날 같은 회사는 같은 블록을 받는다.
- 스킬은 `skillPack` 이 서버마다 잠깐 기억한다(다른 스킬과 같음). 회사가 스킬을 고치면 기억이 끝난 뒤 반영된다.
- 새로 저장하는 상태가 없다(마일스톤 목록 행의 모양도 그대로). 새 테이블 · 잠금 · 큐가 없다.
- 비용: 에이전트 턴마다 약 800자(한국어)가 늘어난다. 배경 호출(마일스톤)은 12달 치 약 2천 자.

## Risks / Trade-offs

- [모델이 달력을 보고도 입력 글의 요일을 옮김] → 지시를 블록에 두고, 실제 모델 판정 평가(`server/eval/weekday/`)로 잰다. 기준(90%)을 넘지 못하면 지시 글을 고친다(스킬).
- [달력 밖의 먼 날짜] → 「계산으로 확인할 수 없으면 요일을 붙이지 않는다」. 실제로 문제가 되면 도구(결정 1의 고르지 않은 안)를 더한다.
- [토큰 비용] → 범위를 스킬 규칙으로 줄일 수 있고, `turns: false` 로 끌 수 있다.
- [마일스톤 모델이 글의 요일을 따라 하루 어긋난 날짜를 답함] → 「날짜를 따른다」 지시와 달력으로 줄이고, 실제 모델 평가의 마일스톤 묶음(날짜 · 끝날)으로 잰다. 사람에게는 날짜의 요일만 보이므로, 틀린 날짜면 패널에서 바로 보인다.
- [영어 화면 — 연도 없는 날짜의 해를 잘못 고름] → 오늘과 가장 가까운 해. 서버가 만드는 날짜 글은 대부분 연도가 있거나 가까운 날짜다.
- [열린 change `edge-step-condition` 도 `ontology/run.js` 를 고침] → 같은 파일의 다른 곳(이 change 는 단계 초안 입력에 달력 한 칸). 나중에 병합하는 쪽이 main 을 병합해 충돌을 푼다.
- [한 입력에 달력이 둘(약속의 3주 목록 + 달 단위)] → 둘 다 같은 시간대 · 같은 「오늘」로 만들고 시험(WD-U-03)으로 확인한다.

## 결과

- 서버: `server/lib/dayCalendar.js`(새로 만듦), 스킬 `skills/weekday-calendar`(새로 만듦). 달력을 받는 곳 — `agent.js`(턴 메시지 · 라우터 지금 시각) · `browser.js` · `projectMilestones.js` · `agenda/read.js · rooms.js · mail.js` · `mailCard.js` · `projectNote.js` · `chatProject.js` · `mailReply.js` · `awayReply/pipeline.js · service.js` · `handoverIntent.js` · `ontology/run.js · stepdoc.js` · `stepUi/index.js`. 요일 계산을 모은 곳 — `projectMilestones.js`(`weekday` · `dayOf` 다시 내보냄) · `calendarEvent.js` · `agenda/read.js · store.js · trip.js`.
- 화면: `src/i18n/translate.js`(요일 다시 계산). 마일스톤 화면은 바뀌지 않았다(12-12 PO 피드백으로 열린 줄의 「글에는 …」을 뺌).
- 프롬프트: `project-milestones` fill · update · say(한 · 영 — 「날짜를 따른다」, 규칙 `calendarMonths` 12) · `agenda-reminders/read-plans.md` · `mail-card-actions/read-event.md` · `mail-reply/plan.md · draft.md` · `away-reply/compose.md` · `process-discovery/draft-step.md · fill-document.md · step-ui.md`.
- 시험(12-12 피드백 반영 뒤): 단위 WD-U-01~06 6/6 · 통합 WD-I-01 · 02 · 03 · 05(3개 시험) 3/3 · 화면 F-WD-01~03 3/3(`e2e/tests/feature/weekday-from-date.spec.js`, 사진 `openspec/changes/weekday-from-date/e2e/`). 기존 마일스톤 단위 · 통합 · 약속 · 메일 카드 · 대신 답 · 맡기기 의도 시험 그대로 통과.
- 실제 모델 평가(`server/eval/weekday/measure.mjs`, 운영자 실행): 12-11 에는 에이전트 답 10/10 · 마일스톤 5/5였다(그때는 적힌 요일 칸 포함). 12-12 이후 마일스톤 묶음은 날짜 · 끝날만 본다.
- 지켜볼 것: 기준(90%) 아래면 스킬 `turn.md` · `read.md` 지시 글을 고친다.
