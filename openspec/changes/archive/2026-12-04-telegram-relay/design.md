# ADR: 텔레그램에 연결하지 못하는 서버는 키로 접근을 제한한 중계를 거친다 — 주소는 Bot API 형식 유지, 사유는 「relay」로 구분

- 상태: 제안 · 2026-12-04 (운영 반영은 결정 대기 — 외부 연결 허용 vs 중계 배포)
- 결정 기록: 결정 대기(PR 본문에 기재)
- 스펙: `openspec/specs/scheduled-task-run-and-telegram` 「서버가 텔레그램에 직접 연결하지 못하면 중계를 거쳐 보낸다」(F-TG-03~07)
- 설치 문서: `install/README.md` 「텔레그램 알림」, `deploy/telegram-relay/README.md`
- 작업 보드: M-1204-17

## Context

텔레그램 알림은 사용자마다 자신의 봇을 연결하고, Lite 서버가 Bot API(`getMe` · `getUpdates` · `sendMessage`)를 직접 호출한다. 주소는 `PRO_TELEGRAM_API`(기본 `https://api.telegram.org`)로 설정하며, 시험과 녹화에서는 모의 Bot API를 가리킨다. 운영 서버는 텔레그램에 연결하지 못한다(11-23, `ETIMEDOUT/ENETUNREACH`). 연결을 차단하는 지점은 클러스터 밖이며, 클러스터 매니페스트에는 외부 연결을 막는 정책이나 프록시 설정이 없다. PR #17은 사유를 표시하도록만 했다.

해결 방법은 두 가지다. (a) 인프라에서 `api.telegram.org:443`으로 나가는 연결을 허용한다. (b) 텔레그램에 연결할 수 있는 곳에 중계를 두고 `PRO_TELEGRAM_API`를 그 주소로 변경한다. 현재 코드로 (b)를 적용하면 문제가 세 가지 있다. 첫째, 주소만 변경하면 중계가 모든 요청을 텔레그램으로 전달하는 열린 프록시가 된다. 둘째, 중계에 연결하지 못해도 「텔레그램에 연결하지 못했어요」로 표시되어 운영자가 어디를 확인해야 할지 알 수 없다. 셋째, 중계가 거절한 401을 「이 토큰으로는 봇을 찾지 못했어요」로 안내해 사용자가 토큰을 다시 붙여 넣게 한다.

## Goals / Non-Goals

**Goals:**
- 중계를 사용하는 서버가 공유 키로 중계에 자신을 인증한다. 저장소의 중계는 키 없이는 아무것도 전달하지 않는다.
- 실패 원인이 중계 쪽인지 텔레그램 쪽인지 응답의 `detail`과 카드 문구로 구분할 수 있다.
- 키와 토큰은 서버 로그 · 오류 · 응답, 중계 로그 어디에도 남지 않는다.
- 두 값을 비워 두면 기존과 동일하게 동작한다(모의 Bot API를 사용하는 시험과 녹화 포함).

**Non-Goals:**
- 중계 배포, 운영 설정 변경, 외부 연결 허용(사람이 결정).
- 일반 HTTPS 프록시(`HTTPS_PROXY`) 지원 — 아래 「고르지 않은 안」.
- 사용자별 중계 · 키.

## Decisions

### 1. 주소는 Bot API 형식을 유지하고, 키는 헤더 하나로 보낸다

서버는 텔레그램과 같은 방식으로 중계를 호출한다(`POST <주소>/bot<토큰>/<메서드>`). 다른 점은 `X-Pgl-Relay-Key` 헤더 하나뿐이다. 따라서 같은 `PRO_TELEGRAM_API`가 텔레그램 · 모의 · 자체 호스팅 Bot API 서버 · 중계를 모두 가리킬 수 있고, 서버의 나머지 흐름(연결 · 대화 연결 · 나눠 보내기 · 재시도)은 바뀌지 않는다. 헤더 이름은 Lite가 이미 사용하는 `x-pgl-` 접두어를 따른다.

「중계를 쓰는 중」은 **키가 있고 주소의 호스트가 `api.telegram.org`가 아닐 때**로 정의한다. 키 없이 주소만 변경한 경우는 모의 또는 자체 호스팅 Bot API로 보고 기존과 같이 동작한다. 따라서 모의를 사용하는 기존 시험(F-TG-01 · 02)의 문구는 바뀌지 않는다. 키가 있는데 주소가 텔레그램 자체 주소이면 설정 오류이므로 키를 텔레그램에 보내지 않고 경고를 한 번 남긴다.

### 2. 실패 사유는 「relay」로 시작하고, 중계의 거절은 응답 형식으로 구분한다

- 중계 연결 실패: 503 `telegram_unreachable`은 유지하고 `detail`만 `relay <오류 코드> <호스트>`로 시작하도록 한다. 카드에는 「이 서버에서 텔레그램 중계 서버에 연결하지 못했어요」라고 표시한다. 기존 코드값을 유지하므로 실행 기록 · 화면 쪽은 변경할 필요가 없다.
- 중계의 거절: 텔레그램은 항상 `{ok, error_code, description}`으로 응답한다. 저장소의 중계는 의도적으로 `{relay: <까닭>}`이라는 다른 형식으로 거절한다. 서버는 `ok`가 boolean인 응답만 텔레그램의 응답으로 해석한다. 그 밖의 응답은 중계를 사용하는 중이면 503 `telegram_relay_error`(`relay HTTP <상태> <까닭> <호스트>`, 사유는 `[a-z_]` 40자까지만), 아니면 기존 `telegram_error`(`HTTP <상태> <호스트>`)로 처리한다. 이 변경으로 중계 없이 앞단에서 받은 HTML 401도 더 이상 「토큰이 틀렸어요」로 표시되지 않는다.

### 3. 중계는 상태를 저장하지 않는 작은 함수 하나, 실행 방식은 두 가지

규칙은 `relay.js`의 `handle(request, env)` 하나에 정의되어 있다(Fetch API의 Request → Response). Cloudflare Worker(`worker.js`)와 Node 실행기(`serve.js`)가 이 함수를 함께 사용하고, 시험에서도 이 함수를 직접 호출한다. 규칙은 다음과 같다.

1. `RELAY_KEY`가 32자 미만이면 모든 요청에 `503 no_key`를 반환한다. 따라서 키를 넣지 않고 배포해도 열린 프록시가 되지 않는다.
2. 키부터 확인한다(SHA-256 요약을 바이트별로 비교해 소요 시간이 일정하다). 일치하지 않으면 경로와 관계없이 `401 bad_key`이다.
3. 경로는 `/bot<토큰 모양>/<메서드>`만 허용하고, 질의 문자열은 허용하지 않으며, 메서드는 허용 목록(기본 getMe · getUpdates · sendMessage)에 있는 것만 허용한다. POST · JSON · 64KB 이하만 허용한다.
4. 텔레그램에는 본문과 `content-type`만 보낸다. 키 · 호출한 쪽의 주소 · 쿠키 · 인증 헤더는 보내지 않는다. 텔레그램 응답의 상태와 본문은 그대로 반환한다.
5. 아무것도 기록하지 않는다. Worker의 관측 로그도 비활성화한다.

## 그림

### 구조

```mermaid
classDiagram
  class TelegramLib["server/lib/telegram.js"] {
    <<module>>
    +viaRelay() bool
    +netCause(error, token) reason
    +connectBot(userId, token)
    +linkChat(userId)
    +sendTelegram(userId, text)
    -call(token, method, params)
    -headers() relayKeyHeader
    -hide(text, token) text
  }
  class TelegramRoutes["server/routes/telegram.js"] {
    <<module>>
    +connect() POST api/telegram/connect
    +link() POST api/telegram/link
    +test() POST api/telegram/test
  }
  class Relay["deploy/telegram-relay/relay.js"] {
    <<module>>
    +handle(request, env) response
    -sameKey(sent, key) bool
  }
  class Worker["deploy/telegram-relay/worker.js"] {
    <<Cloudflare Worker>>
    +fetch(request, env)
  }
  class Serve["deploy/telegram-relay/serve.js"] {
    <<Node>>
    +startRelay(port, host, env)
  }
  class Settings["server env"] {
    PRO_TELEGRAM_API
    PRO_TELEGRAM_RELAY_KEY
  }
  class RelayEnv["relay env"] {
    RELAY_KEY
    ALLOWED_METHODS
    TELEGRAM_API
  }
  class BotAPI["api.telegram.org"] {
    <<external>>
  }
  TelegramRoutes --> TelegramLib
  TelegramLib ..> Settings : reads
  TelegramLib --> Relay : Bot API call + X-Pgl-Relay-Key
  Worker --> Relay
  Serve --> Relay
  Relay ..> RelayEnv : reads
  Relay --> BotAPI : body only
  TelegramLib --> BotAPI : no relay (key empty)
```

### 한 번의 연결 — 중계를 거칠 때와 실패할 때

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람(카드)
  participant S as Lite 서버
  participant R as 중계
  participant T as api.telegram.org
  P->>S: POST /api/telegram/connect {token}
  S->>R: POST /bot<토큰>/getMe · X-Pgl-Relay-Key
  alt 중계에 닿지 못함
    S-->>P: 503 telegram_unreachable · detail "relay ETIMEDOUT <호스트>"
  else 키가 다름
    R-->>S: 401 {relay: bad_key}
    S-->>P: 503 telegram_relay_error · detail "relay HTTP 401 bad_key <호스트>"
  else 키가 맞음
    R->>T: POST /bot<토큰>/getMe (본문만)
    T-->>R: {ok: true, result} 또는 {ok: false, error_code: 401}
    R-->>S: 그대로
    S-->>P: 봇 이름 · 링크, 또는 「이 토큰으로는 봇을 찾지 못했어요」
  end
```

## 사용자가 여러 명이거나 서버가 여러 대일 때

- 키는 서버 설정 하나다. 사용자마다 저장하지 않는다. 앱 서버를 늘려도 모든 파드가 같은 환경 변수로 같은 중계를 호출하므로 서버 쪽에 새로 생기는 상태는 없다.
- 중계는 상태를 저장하지 않는다(요청 하나를 받아 전달하면 끝). Worker는 Cloudflare가 자동으로 늘리고 줄인다. Node 실행기도 여러 개 실행하고 앞단에 부하 분산기를 둘 수 있다.
- 한도: 텔레그램의 봇별 전송 한도(429)는 기존처럼 서버가 처리한다(10초 이하이면 한 번 기다린 뒤 다시 보냄). 중계는 별도의 한도를 두지 않고 64KB · 허용 메서드로 크기와 종류만 제한한다. 키가 유출되면 다른 사람이 중계를 「자기 봇 토큰으로 텔레그램을 부르는 길」로 사용할 수 있지만, 허용된 세 가지 메서드 외에는 사용할 수 없다. 이때는 키를 변경한다(중계 → 서버 순서).
- 장애: 중계가 중단되면 연결과 알림 전송이 `relay …` 사유로 실패한다. 예약 작업의 실행 자체는 실패하지 않는다(텔레그램 전달 실패는 실행 기록에 `code`로 남는다).

## 선택하지 않은 안

- **주소만 변경(키 없는 중계)**: 누구나 사용할 수 있는 열린 프록시가 된다.
- **`HTTPS_PROXY`(CONNECT 프록시) 지원**: Node의 기본 fetch는 환경 변수의 프록시 설정을 따르지 않아 의존성(undici `ProxyAgent`)과 전역 설정이 필요하다. 해당 프록시도 별도로 운영해야 한다. 외부 연결을 허용할 수 있는 환경이라면 (a)가 더 간단하다.
- **토큰을 헤더로 옮기는 중계 전용 주소 형식**: 로그에 주소가 남아도 토큰이 유출되지 않는 장점이 있다. 하지만 Bot API와 형식이 달라져 같은 설정 하나로 텔레그램 · 모의 · 중계를 가리킬 수 없다. 대신 중계는 아무것도 기록하지 않는다.
- **mcp-hub 등 기존 서비스 경유**: 운영에서 커넥터 등록이 작동하지 않아(11-21) 이미 서버가 직접 보내는 방식으로 결정했다.

## Risks / Trade-offs

- Cloudflare 계정 · Worker 운영이 하나 늘어난다. (a)가 가능하면 (a)를 우선 선택한다.
- 중계에서 텔레그램까지는 Cloudflare 망을 지나므로 알림 내용이 Lite 클러스터 밖의 한 곳을 더 거친다. 내용은 HTTPS로 전달되고 로그는 남기지 않지만, 회사 정책상 허용되는지 확인해야 한다.
- 키를 변경하는 동안에는 전송이 실패한다(`relay HTTP 401 bad_key`). 짧은 시간에 끝나며 다시 보내면 된다.
