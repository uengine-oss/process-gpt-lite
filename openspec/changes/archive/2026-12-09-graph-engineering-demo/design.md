## 데모 구성

새 기능 없이 지금 Lite(main)로 돈다. 제품 코드는 고치지 않았고, 데모만을 위한 것(씨앗 사본 · 대역 · 녹화 도구)은 `demo/` 에 있다.

| 조각 | 실제 / 대역 | 파일 |
|---|---|---|
| Lite BFF · 화면 | 실제(작업 트리의 서버 · 고정 웹 빌드) | `e2e/lib/localStack.js`(제품 그대로) |
| 회사 그래프 저장소(Ontological) | 대역 — BFF 안의 메모리 그래프(`server/test/fixtures/graphBoot.mjs`, e2e 와 같은 방식). 지도 셈 · 실행이 쓰는 Cypher 를 받는다 | `stack-common.mjs` |
| 모델 | 실제 — 회사 게이트웨이(`frentis-ai-model`). 키는 프로세스 안에서만 읽고 남기지 않는다 | `stack-common.mjs` `startModel` |
| 메일(A) | 대역 — 가나공간 데모 메일함 사본을 Gmail API 모양으로 답하는 서버 | `gana-mailbox.mjs` · `fake-gmail.mjs` |
| 업무 에이전트(B) | 대역 — deepagents 자리에서 단계 이름마다 정해 둔 답 | `stack-b.mjs` |
| 고객 메일(B) | 개발 서버의 시험용 메일 입구(`POST /ontology/simulate-mail`, 예약 도메인만) | 제품 그대로 |
| 병목 보기의 지난 건(A) | 씨앗 — 지난 3주 「지도에서 바로」 돈 건 18개(e2e `seedFlow` 와 같은 모양) | `stack-a.mjs` `seedFlow` |

### 시드

- **A 가나공간**(실내 설계 · 시공): 저장소의 고정 메일함(`server/scripts/fixtures/ax-demo-mailbox.json`)을 읽어 사본을 만든다. 원본의 메일함 주인(실제 인물 이름)을 **윤가람**(`pro-rt-graph-demo-a@uengine.org`)으로, 팀원 주소를 `pro-rt-graph-demo-<x>@` 로 바꾼다. 사본에 원본 이름 · 주소가 남지 않았는지 `leftovers()` 가 검사하고, 남으면 스택이 뜨지 않는다. 원본 파일은 고치지 않는다.
- **B 가나정밀**(정밀 부품): 한누리(관리자) · 정하윤(영업) · 오나래(재무) · 문하랑(대표). Classic 정의 「견적 요청 처리」는 시험 고정값(`server/test/fixtures/classicQuote.mjs`)의 사본(id 만 `gana_quote`).
- 끝나면 두 테넌트의 행과 데모 계정(auth 까지)을 지우고, 남은 행 수를 녹화 기록(`rec/run.json` `left`)에 적는다.

## 장면 순서

```mermaid
sequenceDiagram
  autonumber
  actor A as 윤가람(가나공간 관리자)
  participant L as Lite 화면 · BFF
  participant G as 회사 그래프(메모리 대역)
  participant M as 모델(회사 게이트웨이)
  participant Gm as Gmail 대역
  Note over A,Gm: 데모 A — 메일함이 일의 그래프가 된다
  A->>L: 프로세스 탭 · 지난 메일 읽기(90일)
  L->>Gm: 메일 498통
  L->>M: 스레드마다 「무슨 일인가」
  L->>M: 이름 맞추기 · 건 이어 묶기 · 일 설명
  L->>G: 일 · 사건 · 역할 · NEXT · TRIGGERS
  A->>L: 근거 · 지도|BPMN · AI 후보 · 병목 보기
  actor N as 한누리(가나정밀 관리자)
  actor H as 정하윤(영업)
  participant Ag as 업무 에이전트(대역)
  Note over N,Ag: 데모 B — 그래프가 일을 돌리고, 도는 중에 바뀐다
  N->>L: Classic → 지도 · 레인 · 시뮬레이션 · 채택(지도에서 바로)
  L->>L: 고객 메일 → 건 시작(요청 접수, 책임 단계라 「진행」)
  L->>Ag: 요청 접수 · 자료 조사 · 견적서 초안
  N->>L: 간선 「견적서 작성 → 재무 검토」에 500만 원 이상이면 꼭
  H->>L: 초안 확인해 냄
  L->>G: 다음 단계를 그때의 지도로 — 재무 검토(꼭)
  N->>L: 자료 조사로 되감기(같은 인스턴스)
  L->>Ag: 고객 회신 초안(되돌릴 수 없음)
  L-->>N: 보내기 전에 물음
  N->>L: 보내기 → 보낸 것으로 기록(실제 발송 없음)
```

## 정한 것

- 영업 레인은 「AI 끝까지」(Claude Code → 업무 에이전트, 못 쓰면 다음 순위로 바로), 견적서 작성만 「이 일만 AI 초안 먼저」. 고객 회신의 「되돌릴 수 없는 단계」 관문은 에이전트가 하는 단계에만 걸리기 때문이다(`runmode.js decideStep` — 사람이 내는 단계 · 초안 단계는 사람이 내는 것이 곧 확인).
- 도는 중에 바꾸는 것은 레인이 아니라 간선 설정이다. 레인은 건이 시작할 때 고정되고(`lanes.js freezeLanes`), 간선 설정은 단계가 열릴 때 읽는다(`mapengine.js`).
- 사람 단계의 「내기」는 한 번(정하윤의 첫 견적서)만 화면으로 하고, 나머지는 같은 서버 호출(`POST /todos/:id/submit`)로 — 영상 길이 때문. 나레이션은 「각 담당자가 처리」라고만 말한다.
