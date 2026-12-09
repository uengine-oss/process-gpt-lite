# ADR: ArtCraft 로 보낼지는 낱말이 아니라 모델 판정이 정한다 — 웹 서비스에 시킨 말은 라우터(브라우저 작업)로

- 상태: 구현 완료(검수 대기)
- 날짜: 2026-12-09
- 근거: 오케스트레이터 보고(stall-card-after-10min #246 시험 중 발견)에 대한 사용자 승인 「모두 승인합니다」(proposal 「요청」)

## Context

채팅 메시지는 `server/lib/agent.js` `runTurn`에서 여러 지름길을 거친 뒤 라우터(빠른 모델의 도구 고르기 — 브라우저 작업 · 예약 · 프로세스 …)로 간다. ArtCraft 앱(CADCraft · VectorCraft · PhotoCraft · SoundCraft · FilmCraft — `server/mcp/craft.js`)으로 그림 · 소리 · 영상 · 도면을 만드는 말은 라우터 앞의 지름길에서 곧바로 에이전트(deepagents)에 맡긴다. 라우터 모델이 「FilmCraft에서…」를 브라우저로 열 사이트로 읽기 때문이다.

그 지름길은 `server/lib/office.js` `craftAppsFor`의 낱말 표가 정했다. 「오디오|음악|음원|효과음|배경음|…」 같은 대상 낱말과 「만들|그려|편집|자르|…」 같은 동사 낱말이 40자 안에 함께 있으면 그 앱으로 보냈다(영어 표도 같은 꼴). 같은 결과로 에이전트에게 그 앱의 도구를 켜 주고(`activateCraft`) 안내(`officeHint`의 `CRAFT_HINTS`)를 붙였다. 반복 요청은 1186행의 「매일|매주|…」 정규식으로 걸렀다.

### 확인: 고치기 전 재현

- 단위: `craftAppsFor('NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어 줘')` → `["soundcraft"]`, 「캔바에서 포스터 디자인 만들어 줘」 → `["vectorcraft"]`, 「Make an audio overview of this notebook in NotebookLM」 → `["soundcraft"]`, 「매주 월요일 배경음 만들어 줘」 → `["soundcraft"]` (`openspec/specs/craft-apps/e2e/results/cij-before-1209.txt`).
- 대역 스택(F-CIJ-01, 고치기 전 코드 origin/main `af18f11c`): 「NotebookLM 에서 … 오디오 오버뷰 만들어 줘」가 SoundCraft 안내와 함께 에이전트로 가서 브라우저 작업 카드가 뜨지 않았다(같은 파일).
- 시험과 데모에서는 이 결함을 피하려고 말을 바꿔 왔다(「팟캐스트 생성해 줘」 — stall-card-after-10min). 「유튜브 영상 요약해 줘」처럼 낱말 표가 새는 곳은 시험에 예외를 하나씩 더해 막아 왔다.

이 방식은 사람 말의 뜻을 정규식 · 낱말 목록으로 읽지 않고 모델이 판단한다는 원칙에도 어긋난다.

## Goals / Non-Goals

- 목표: 웹 서비스 · 사이트에 시키는 말은 라우터(→ 브라우저 작업)로 보낸다. ArtCraft 앱으로 만들거나 고치는 말은 지금처럼 그 앱의 도구 · 안내와 함께 에이전트로 보낸다. 판단은 모델이 한 턴에 한 번 하고, 판정이 실패해도 잘못 가로채지 않는다. 판정 때문에 턴이 느려지지 않게 한다.
- 하지 않음: `officeHint`의 문서 종류(워드 · 엑셀 · PDF) 정규식 안내(proposal 「범위 밖」 — 라우팅을 바꾸지 않는 안내라 후속으로 남김). 라우터 자체와 브라우저 작업 스킬. 다른 지름길(`DOC_REQUEST` · `connectorFirst` · `RECURRING` 등)의 정규식.

## Decisions

### 1. 판정 하나 — 입력 · 보기 · 출력

`server/lib/craftIntent.js` `readCraft`가 `lib/judge.js` `judge`를 부른다. 형식은 다른 판정(`roomRules.js` `readRoom` · `downloadNames.js` `nameDownload`)과 같다. 상태 글(state), 질문, 보기(key · label)를 주고 보기마다 확률을 받는다. 판정 서버가 있으면 서버가, 없으면 빠른 모델이 구조화 답(`{key, confidence}`)으로 하나를 고른다.

- 입력(state): 최근 대화 4줄(사람 · 비서의 말과 올라온 파일 이름 — 「거기에 자막 넣어 줘」는 방금 만든 영상 이야기다), 화면에 열어 둔 것(`lib/craftLive.js` `openForTurn` — ArtCraft 앱이나 이음오피스 문서와 그 파일 이름), 이 메시지의 첨부 파일 이름, 이번 메시지. 바깥에서 온 이름은 한 줄로 줄이고 따옴표를 빼서 데이터로만 준다. 영어 화면이면 영어로 묻는다(`L`).
- 질문: 「이 채팅의 ArtCraft 앱으로 사용자의 그림 · 소리 · 영상 · 도면을 지금 직접 만들거나 고치라는 말인가, 다른 웹 서비스나 사이트가 그 일을 하게 하라는 말인가, 정해진 때마다 되풀이하라는 말인가, 그 밖인가 — 낱말만 보지 말고 누가 그 일을 하는지를 본다.」 사이트 이름이나 시험 문장은 넣지 않는다(사이트 지식은 스킬의 몫).
- 보기: `cadcraft` · `vectorcraft` · `photocraft` · `soundcraft` · `filmcraft`(각 앱이 하는 일 한 줄) · `web` · `schedule` · `other`.
- 출력(`craftPick`): `{target: 'craft'|'web'|'other', app, recurring, score}`. 앱을 고르면 `target: craft`, `web`이면 `target: web`, `schedule`이면 `target: other, recurring: true`다. 어느 보기에도 무게가 없는 답(모르는 key)은 `other`, 점수는 0으로 본다. `readCraft`는 여기에 `apps`(이 턴이 쓸 앱: 이름으로 정해진 앱들, 또는 문턱을 넘은 판정의 앱), `by`(`name` · `judge` · `none`), `via`, `ms`, `error`를 더한다.

### 2. 앱 이름은 판정 없이 — 남는 표는 이름 표 하나

`CRAFT_NAMES`(「cad craft」 · 「캐드 크래프트」 …)는 `office.js`에서 `craftIntent.js`로 옮겼다(`craftNamed`). 이름은 말의 뜻을 읽는 것이 아니라 제품을 가리키는 것이다(proposal). 이름을 부른 말은 판정하지 않고, 라우터도 거치지 않고 그 앱으로 간다. `MAKE` · `MAKE_EN` · `CRAFT_ASKS` · `CRAFT_ASKS_EN`과 `craftAppsFor`, 1186행의 반복 낱말 정규식은 지웠다.

### 3. 문턱 0.7, 제한 시간 6초

기존 판정 관례(0.7 — `roomRules.js` `RULE_BAR`)에서 시작했다. 실제 모델 평가(아래)에서 기대한 보기의 점수는 0.92~0.98이었고, 문턱 근처(0.6~0.85)에 걸린 사례는 없었다. 그래서 0.7을 그대로 둔다(위임 판단). 제한 시간 `CRAFT_JUDGE_MS`는 6000ms다(평가 최대 2.2초의 약 2.7배). 판정은 턴의 다른 읽기와 함께 시작하므로 대개 필요한 때보다 먼저 끝난다(결정 6).

### 4. 어디로 보내는가(`toAgent`) — 실패하면 라우터

| 경우 | 열어 둔 것이 없을 때 | 앱 · 문서를 열어 둔 채 |
|---|---|---|
| 앱 이름을 부름 | 에이전트(판정 없음) | 에이전트(판정 없음) |
| ArtCraft 앱 ≥ 0.7 | 에이전트 + 그 앱 도구 · 안내 | 에이전트 + 그 앱 도구 · 안내 |
| web ≥ 0.7 | 라우터 | **라우터**(새로 — 웹 서비스에 시킨 말) |
| schedule ≥ 0.7 | 라우터 | 라우터(고치기 전에는 정규식으로 같음) |
| other · 문턱 미만 | 라우터 | 에이전트(고치기 전과 같음) |
| 판정 실패 · 늦음 | **라우터** | 에이전트(고치기 전과 같음) |

열어 둔 것이 있을 때 판정에 실패해도 에이전트로 보내는 것은, 열어 둔 문서가 말이 아니라 구조(화면이 메시지와 함께 보낸 것)이기 때문이다. 고치기 전에도 말과 상관없이 에이전트로 갔다. 열어 둔 것이 없을 때 판정에 실패하면 ArtCraft 로 바로 보내지 않는다. 잘못 가로채는 것보다 라우터가 고르는 편이 안전하다(proposal). 라우터가 도구를 고르지 않으면 지금처럼 에이전트로 간다. 이때 ArtCraft 도구는 켜지 않지만, 에이전트는 각 앱의 「켜기」 도구(`<앱>_start`)로 다음 턴부터 그 앱을 쓸 수 있다.

### 5. 반복은 보기 하나로 — 실행 중인 일에는 그 보기를 내지 않는다

반복 여부를 앱과 따로 묻지 않고 `schedule` 보기 하나로 묻는다. 판정 한 번에 한 key만 고르기 때문이다(`judge.js`의 형식). 반복이면 무엇을 만들든 라우터(예약 `schedule_task`)로 가므로, 턴에서는 앱을 알 필요가 없다. 그 예약이 실행될 때(`lib/missions.js` → `delegate`) 실행할 말을 다시 판정한다. 이때는 `schedule` 보기를 내지 않는다(`readCraft({schedule: false})`). 실행 중인 일은 「지금 필요한 앱」만 물으면 되고, 예약 실행 문구(「(예약 실행입니다 …)」)가 판정을 `schedule` 쪽으로 끌지 않게 하기 위해서다.

브리프의 출력 `{target, app, recurring, score}`과 다른 점이다. 반복 요청의 `target`은 `craft`가 아니라 `other`이고 `app`은 비어 있다. 라우터가 예약을 만들지 않고 에이전트에 넘긴 반복 요청(드묾)에는 앱 도구가 켜지지 않는다. 에이전트는 「켜기」 도구를 쓸 수 있다.

### 6. 한 턴에 한 번 — 다른 읽기와 함께 시작하고, 라우터와 나란히 읽는다

- `runTurn`은 라우터용 최근 대화(`rows`)를 만든 직후 `CI.begin(store, …)`으로 판정을 시작한다. 그 뒤 지름길들(스킬 만들기 · 패널 · 공유 폴더 판정 · 내 스킬 · 연결 서비스 …)이 자기 판단을 하는 동안 판정이 함께 돈다. `begin`은 턴 저장소(`turnCtx`)에 `{said, named, read}`를 두고, 같은 말이면 같은 약속(promise)을 돌려준다.
- 앱 이름을 불렀거나 열어 둔 것이 있으면 지금처럼 그 자리(고치기 전 1186행)에서 판정을 기다려 `toAgent`로 정한다.
- 그 밖의 말은 판정을 기다리지 않고 지나가, 라우터와 나란히 읽는다(`TP.aboutOrRoute`의 `about` — 「방금 만든 결과에 대한 말」 판정 뒤에 이어서). ArtCraft 앱이 문턱을 넘으면 라우터 호출을 끊고 에이전트로 보낸다. 그렇지 않으면 라우터의 답을 쓴다. 라우터 모델 호출(보통 1초 이상)이 판정보다 길어서, 판정은 턴의 지연에 거의 더해지지 않는다.
- `delegate`는 그 턴의 실행이고 판정한 말이 같으면(`adopted && store.craft.said === asked`) 그 결과로 `activateCraft`와 `officeHint(text, url, apps)`를 정한다. 턴의 판정이 없는 실행(예약 실행 · 메일 · 팀원의 일 · 판정 전에 에이전트로 간 턴)은 여기서 한 번 판정한다(`schedule: false`). `narrow` 턴은 지금처럼 앱을 켜지 않는다.

순서가 바뀐 곳: 열어 둔 것이 없는 ArtCraft 말은 이제 `IMPROVE_Q` · `DOC_REQUEST` · 「주소 + 사이트 동작」 지름길 뒤, 라우터와 같은 자리에서 정해진다. 그 셋은 ArtCraft 말과 겹치지 않거나(병목 질문 · 사이트 주소), 같은 곳(에이전트)으로 보낸다(문서 요청). 문서 요청이면 `delegate`가 같은 판정으로 앱 도구 · 안내를 붙인다.

### 7. 지연

| 무엇 | 값 |
|---|---|
| 판정 한 번(실제 모델 frentis-ai-model, 회사 게이트웨이, 78회) | 중앙값 0.97초, 최대 2.2초 |
| 반복(schedule) 사례 | 1.7~2.2초(가장 김) |
| 열어 둔 것 없이 · 이름 없이 보낸 말의 턴에 더해지는 시간 | 판정이 라우터와 나란히 돌므로 max(라우터, 판정) − 라우터 ≈ 0 (라우터가 더 짧을 때만 그 차이) |
| 앱 · 문서를 열어 둔 채 보낸 말 | 판정을 기다림 — 다른 지름길과 함께 시작하므로, 그 자리에 오기까지 걸린 시간만큼 줄어듦(최대 판정 한 번) |
| 앱 이름을 부른 말 | 0(판정 없음) |

## 평가(실제 모델)

`server/eval/craftIntent/measure.mjs` — 사례 26개(`cases.json`, 기능 명세만 보고 작성. 판정의 질문 · 보기 글에는 넣지 않음), 사례마다 3번, 판정 서버 없이 빠른 모델(운영과 같은 경로). 키는 `pgpt-pro/server/.env`의 `PRO_LLM_*`만 읽고 출력하지 않는다. 결과: `openspec/specs/craft-apps/e2e/results/cij-judge-1209.json` · `.txt`.

| 묶음 | 사례 | 맞힘(3번씩) | 고른 보기 · 점수 |
|---|---|---|---|
| ArtCraft(평면도 · 배치도 · 로고 · SVG 배너 · 첨부 사진 배경 · 열린 PhotoCraft 「제목 노랗게」 · 배경음 · 첨부 녹음 잡음 · 첨부 영상 앞 3초 · 최근 영상에 자막 · 영어 2) | 12 | 36/36 | 기대한 앱 0.92~0.98 → 에이전트 |
| 웹 서비스(NotebookLM 오디오 오버뷰 · 캔바 포스터 · 유튜브 요약 · Suno 징글 · 미리캔버스 배너 · 영어 NotebookLM · 첨부 PDF → 노트북LM 슬라이드 · 열린 PhotoCraft 사진 → 인스타그램) | 8 | 24/24 | web 0.92~0.95(유튜브 요약은 other 0.95 — 둘 다 라우터로 맞음) → 라우터 |
| 반복(매주 월요일 배경음 · 매일 아침 썸네일 · 영어 Every Friday) | 3 | 9/9 | schedule 0.92 → 라우터 |
| 그 밖(오디오 오버뷰가 뭐야 · 워드 문서 · 첨부 영상 내용 질문) | 3 | 9/9 | other 0.95 → 라우터 |
| 합계 | 26 | **78/78** | 중앙값 0.97초 · 최대 2.2초 |

## 구조

```mermaid
classDiagram
  class craftIntent {
    +CRAFT_BAR = 0.7
    +CRAFT_JUDGE_MS = 6000
    +craftNamed(text) apps
    +recentLines(rows) lines
    +craftState(text, open, files, recent) state
    +craftOptions(schedule) options
    +craftPick(probabilities) target app recurring score
    +readCraft(args) reading
    +toAgent(reading, open) bool
    +begin(store, args) said named read
  }
  class judge {
    +judge(state, question, options, timeoutMs) probabilities
  }
  class agent_runTurn {
    craft = CI.begin()
    named or open: await read then toAgent
    craftBeside() beside the router
  }
  class agent_delegate {
    craftApps = turn reading or readCraft(schedule false)
    activateCraft(apps + open app)
    officeHint(text, url, apps)
  }
  class office {
    +officeHint(text, templateUrl, apps)
    CRAFT_HINTS
  }
  class mcp_craft {
    +activateCraft(userId, apps)
  }
  agent_runTurn --> craftIntent : begin · toAgent
  agent_delegate --> craftIntent : turn reading or readCraft
  craftIntent --> judge : one judgment
  agent_delegate --> office : apps
  agent_delegate --> mcp_craft : apps
```

```mermaid
sequenceDiagram
  participant P as 사람(채팅)
  participant T as runTurn
  participant C as craftIntent
  participant J as judge(빠른 모델)
  participant R as 라우터
  participant A as delegate → deepagents
  P->>T: 「NotebookLM 에서 … 오디오 오버뷰 만들어 줘」
  T->>C: begin(말 · 열린 것 · 첨부 · 최근 대화)
  C->>J: 질문 · 보기 8개(한 번)
  Note over T: 앱 이름 없음 · 열린 것 없음 → 기다리지 않고 지나감
  par 라우터와 나란히
    T->>R: routeTurn
    T->>C: craftBeside: await read
    J-->>C: web 0.95
  end
  C-->>T: toAgent = false
  R-->>T: browser_task
  T-->>P: 브라우저 작업 카드
  P->>T: 「분기 보고 영상에 깔 배경음 만들어 줘」
  T->>C: begin
  C->>J: 판정
  par
    T->>R: routeTurn
    J-->>C: soundcraft 0.91
  end
  C-->>T: toAgent = true → 라우터 호출 끊음
  T->>A: delegate(같은 판정)
  A->>A: activateCraft([soundcraft]) · officeHint(…, [soundcraft])
  A-->>P: SoundCraft 로 작업
```

## Risks / Trade-offs

- 메시지마다 빠른 모델을 한 번 더 부른다(앱 이름을 부른 말 제외). 비용은 다른 턴 판정(계획 카드 · 방 판정)과 같은 급이다. 지연은 라우터와 나란히 돌아 거의 더해지지 않는다(결정 6 · 7).
- 판정 대역은 시험(F-CIJ · CIJ-I)의 말마다 답을 정해 둔다. 실제 모델의 판정은 평가 묶음(78/78)으로만 확인했다. 운영의 판정 서버(`PRO_JUDGE_URL`이 있을 때 — 선택지 글자의 softmax)로는 재지 않았다.
- 열어 둔 것이 없는 ArtCraft 말은 이제 라우터와 같은 자리에서 정해진다. 그 앞의 `DOC_REQUEST` 정규식이 먼저 받는 말(「… 문서 만들어」)은 지금처럼 에이전트로 가고, 앱 도구는 판정대로 붙는다.
- 라우터가 예약을 만들지 않고 에이전트에 넘긴 반복 ArtCraft 요청에는 앱 도구가 켜지지 않는다(결정 5).

## 시험

- 단위 `server/test/craftIntent.test.js` CIJ-U-01~08(판정 대역, DB · 모델 없음) — 이름 · 판정 · 웹 · 실패 · 늦음 · 문턱 · 반복 · 입력 · 영어 · 한 번 · `officeHint`.
- 통합 `server/test/craftIntent.integration.test.js` CIJ-I-01~06(실제 DB 위 `runTurn`, 판정 · 라우터 모델 · deepagents 대역) — 웹 → 라우터 · ArtCraft → 에이전트(라우터의 늦은 브라우저 작업은 쓰지 않음) · 이름 → 판정 · 라우터 없음 · 반복 → 라우터 · 열린 문서 · 실패 → 라우터.
- 기존 시험 이동: `en-fix.test.js`(이름 → 판정 없이, 이름 없는 말 → 판정 대역), `lang.test.js`(영어 · 한국어 판정 대역, `officeHint` 앱 인자).
- 화면 `e2e/tests/feature/craft-intent-by-judge.spec.js` F-CIJ-01~03(자기 스택, 판정 · 모델 · deepagents · 사이트 대역).
- 실제 모델 `server/eval/craftIntent/measure.mjs` — 사례 26 × 3.
