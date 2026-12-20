# ADR: 눌러서 연 목록은 자리 잡은 뒤에 읽고, 라이브 화면 위에는 흐림 층을 두지 않는다

- 상태: 제안 · 2026-12-20 · 구현 뒤 역으로 씀(갈래 A) · 검수 전
- 스펙: `openspec/specs/agent-browser` 「눌러서 연 목록은 자리 잡은 뒤에 읽고…」 · 「느린 동작 판단은 나란히 한 번 더 묻고…」(추가) · `openspec/specs/browser-handoff` 「작업 화면(미리보기 · 크게 보기)은 깜빡이지 않는다」(추가) — [변경 요구사항](specs/)
- 결정 기록: 위임 판단(결정 번호 없음 — 녹화 지적을 고치는 구현자의 판단, 근거는 아래 「원인」과 e2e/before 측정)
- PR: 검수 요청 때 연다
- 작업 보드: `lite/browser-late-menu-flicker` · 요청: [proposal.md](proposal.md)

## Context
2026-12-20 녹화: Gemini 에서 「도구 → 더보기」 뒤 「Deep Research」가 늦게 떠 에이전트가 없다고 포기했고, 미리보기와 크게 보기가 깜빡였으며, 「메시지 보내기」 동작 판단이 답하지 않아 승인 카드가 떴다.

### 원인
| 결함 | 원인 | 확인 |
|---|---|---|
| 늦게 뜨는 메뉴 | 누른 뒤 고정 0.5초(`settle`) 쉬고 바로 화면을 읽어 모델에 넘겼다. 서버 · 내 PC 브라우저가 같은 루프를 쓴다 | 지연 300 · 800 · 1500 ms 시험 사이트에서 바꾸기 전 3/3 못 찾고 끝남 |
| 깜빡임 | 라이브 화면(초당 3장)을 작은 원 카드(`.peek` blur 24px)와 크게 보기(`.handoff` blur 30px)가 창 크기 흐림으로 덮고, 뒤 하늘이 매 프레임 그려져(901/901) 모든 유리 층이 매 프레임 흐림을 다시 함. macOS 120 Hz Chromium 이 이런 층을 한 프레임씩 빠뜨리는 것은 doc-panel-scroll-flicker 와 같은 조건 | 그림이 없거나 덜 풀린 프레임은 바꾸기 전에도 0 → 그림 교체 문제가 아니라 합성 조건 |
| 판단 시간 초과 | 앞단 모델 한 번이 8초 안에 답하지 않으면 빠른 모델로 넘어가고 거기서도 안 오면 카드. 운영 실측으로는 이미 effort low(2,048 토큰 미만) · 스키마 답을 쓰므로 남은 문제는 간헐적인 느린 한 번 | 운영 로그는 이 작업 범위 밖 — 실제 모델 확인은 PO 가 한다 |

## Goals / Non-Goals
- Goals: 늦게 뜨는 목록 항목을 일반 규칙으로 기다려 고른다. 라이브 화면 위의 큰 흐림 층과 매 프레임 바뀌는 하늘을 없앤다. 느린 판단 한 번 때문에 승인 카드가 뜨는 일을 줄인다.
- Non-Goals: 사이트별 규칙 · 낱말 규칙, 항목을 고르는 판단(모델 몫), Gemini 계정 · 요금제, 데스크톱 새 판, 안전 규칙(되돌리기 어려운 동작은 판단 없이 진행하지 않음) 변경.

## 배포 변화 없음
서버 코드와 웹 화면만 바뀐다. 새 서비스 · 포트 · 마이그레이션 · 데스크톱 새 판은 없다. 새 환경 변수 `PRO_GATE_HEDGE_MS`(기본 3500)는 `server/.env.example` 에 적었다.

## Decisions
### 1. 누른 뒤 자리 잡을 때까지 다시 읽는다(서버 쪽, 드라이버 공통)
`settleLook`(server/lib/browserSteps.js)은 동작 뒤 첫 읽기를 받아 0.1초마다 다시 읽고, 번호 붙은 요소의 모양(태그 · 이름 · 글)과 주소가 0.2초 바뀌지 않으면 넘긴다. 같은 주소에서 요소가 늘어난 동작(목록 · 대화창이 열림)은 동작이 끝난 뒤 1.3초까지 기다린다. 가만한 것처럼 보이다가 늦게 뜨는 항목을 위해서다. 상한은 3초다.

**고르지 않은 안**
- 드라이버(`browserServer.js` · 데스크톱 `host.js`)의 `settle` 에서 DOM 변화 관찰: 정확하지만 데스크톱 새 판 배포가 필요하고, 서버 · PC 두 군데를 같게 유지해야 한다. 서버 루프는 이미 두 드라이버를 같이 덮는다.
- 낱말 · 사이트 규칙(「Deep Research」를 기다려라): 낱말 규칙 금지 원칙에 어긋난다.
- 모델이 `wait_for_page` 를 부르게 하기: 그 도구는 동작 뒤에 오는 것을 기다리는 용도가 아니다. 모델 턴을 쓰고 느리다.

여기에 시스템 지시 한 줄을 더했다(없다고 하기 전에 다시 읽고 · 다시 열고 · 스크롤 · 「더보기」). 사이트별 길은 Gemini 스킬에 적었다.

### 2. 라이브 화면 위의 흐림 층을 없애고, 보이는 동안 하늘을 멈춘다
`.peek` · `.handoff` 에서 `backdrop-filter` 를 빼고 바탕을 .8 · .9 로 짙게 했다. `useSkyHold`(src/sky/skyHold.js)가 실행 중인 카드와 독이 라이브 화면을 보이는 동안 `sky.hold()` 한다(문서 편집기와 같은 장치).
**고르지 않은 안**: 그림 교체를 이중 버퍼로 바꾸는 것 — 그림이 비는 프레임은 측정되지 않았다. 앱 전체 유리 끄기 — 보이는 디자인이 바뀐다.

### 3. 느린 판단은 나란히 한 번 더
`hedgedRead`(server/lib/browser.js)는 앞단 모델 판단이 3.5초(`PRO_GATE_HEDGE_MS`)에 답하지 않거나 바로 실패하면 같은 읽기 질문을 한 번 더 낸다. 부작용이 없는 읽기이고, 안전 규칙(판단이 끝내 없으면 사람에게 묻는다)은 그대로다.
**고르지 않은 안**: 기다림 늘리기 — 사람이 더 기다린다.

## 재사용 · 여러 사용자
기존 `sky.hold()` · `firmRead` · `look` · `bounded/pause` 를 그대로 쓴다. 새 상태는 작업(task) 객체 안의 통계뿐이고 공유 저장소 · 임대는 건드리지 않는다. 서버 쪽 대기는 작업마다 최대 3초이며 한 작업의 루프 안에서 일어나 다른 사용자를 막지 않는다. 나란히 묻기는 모델 프록시가 느리거나 한도 거절(429)을 낼 때 앞단 모델 호출을 최대 두 배로 늘린다. 많아야 한 번 더이고 다른 질문 종류에는 쓰지 않으며, `PRO_GATE_HEDGE_MS=0` 으로 끌 수 있다.

## 그림
### 흐름
```mermaid
flowchart LR
  A[click · type] --> B[0.5s 고정 대기\n드라이버]
  B --> C[look]
  C --> D{settleLook\n요소 모양 같은가?}
  D -- 바뀜 --> E[0.1s 뒤 look] --> D
  D -- 0.2s 가만 + 열린 목록은 1.3s 뒤 --> F[모델에 넘김]
  D -- 3s 상한 --> F
  F --> G[모델이 고름 · 없으면 한 번 더 읽고 열고 스크롤]
```

### 구조(classDiagram)
```mermaid
classDiagram
  class browserSteps {
    +SETTLE pollMs quietMs capMs popupMs
    +snapSig(snap) string
    +addedBy(before, after) number
    +settleLook(first, before, look, endedAt) result
  }
  class browserLoop {
    +SETTLES click type
    +runLoop() "동작 뒤 look → settleLook → 모델"
    +firmRead(read, input) "앞단 모델 → 빠른 모델"
    +hedgedRead(read, input, opts, hedgeMs)
  }
  class useSkyHold { +useSkyHold(on) }
  class skyStore { +holds number +hold() release }
  class TaskCard
  class BrowserDock
  class HandoffView
  browserLoop --> browserSteps : settleLook
  browserLoop --> hedgedRead : 판단
  TaskCard --> useSkyHold
  BrowserDock --> useSkyHold
  useSkyHold --> skyStore : hold()
  HandoffView : 흐림 층 없음
```

### 순서(sequenceDiagram)
```mermaid
sequenceDiagram
  participant M as 모델
  participant L as 브라우저 루프
  participant D as 드라이버(서버 · 내 PC)
  participant J as 판단(앞단 → 빠른 모델)
  M->>L: click(더보기)
  L->>J: 이 동작을 해도 되나
  alt 3.5초 안에 답
    J-->>L: 확률
  else 느림 또는 바로 실패
    L->>J: 같은 질문 한 번 더(나란히)
    alt 둘 다 실패
      L->>J: 빠른 모델 한 번
      J-->>L: 답 없음 → 승인 카드(판정 없이 진행하지 않음)
    end
  end
  L->>D: click + 0.5초
  L->>D: look
  loop 0.1초마다, 0.2초 안 바뀔 때까지(열린 목록은 1.3초 뒤까지)
    L->>D: look
  end
  Note over L: 3초 상한이면 있는 그대로
  L->>M: 자리 잡은 화면
  alt 항목이 안 보임
    M->>L: 다시 읽기 · 다시 열기 · 스크롤 · 더보기
  end
```

## 결과
- 단위 U-BS-01~07 7/7, 늦게 뜨는 메뉴 AB-LM 300 · 800 · 1500 ms · 끝내 안 뜸 · 지시 문구 5/5(바꾸기 전 지연 3/3 실패).
- 깜빡임 F-BF-01~03: 바꾸기 전 흐림 층 0 · 1 · 1(독 카드 24px · 크게 보기 30px), 하늘 901/901 프레임; 바꾼 뒤 0 · 0 · 0, 하늘 0. 앱이 그린 프레임에서 그림이 빈 프레임은 전후 모두 0(OS 단계 프레임은 화면 기록 권한이 없어 잴 수 없음). 증거: `e2e/before/` · `e2e/`.
- 알려진 비용: 목록이 열린 동작마다 최대 1.3초, 그 밖의 동작은 0.2~0.4초가 더 든다(삭제 40번을 넘기는 BQ-I-05: 33초 → 66초, 열린 확인창 19번이 1.3초씩).

## Risks
- 목록이 열린 동작마다 최대 1.3초가 더 든다. 모델 턴(수 초)에 비해 작다.
- 3.5초 뒤 나란히 묻기는 느린 날 토큰을 한 번 더 쓴다.
- 120 Hz 맥의 OS 단계 프레임은 측정할 수 없다(화면 기록 권한). 조건 제거로 대신 보이고, 반영 뒤 PO 확인이 남는다.
