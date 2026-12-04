# 텔레그램 중계 (Process GPT Lite)

Lite 서버가 `api.telegram.org`에 연결하지 못하는 환경(외부 연결이 막힌 클러스터 등)에서 텔레그램 알림을 사용하려면, 텔레그램에 연결할 수 있는 곳에 이 중계를 실행하고 Lite 서버가 중계를 거쳐 Bot API를 호출하도록 합니다. 외부 연결을 허용할 수 있다면 중계가 필요 없습니다(`install/README.md` 「텔레그램 알림」).

```mermaid
sequenceDiagram
  participant L as Lite 서버
  participant R as 중계 (Worker · Node)
  participant T as api.telegram.org
  L->>R: POST /bot<토큰>/sendMessage · X-Pgl-Relay-Key
  alt 키가 맞고 허용한 메서드
    R->>T: POST /bot<토큰>/sendMessage (본문만)
    T-->>R: {ok, result | error_code, description}
    R-->>L: 텔레그램의 응답 그대로
  else 키가 없거나 다름 · 다른 경로
    R-->>L: {relay: bad_key | not_allowed | …}
  end
```

## 중계가 하는 일과 하지 않는 일

- 키가 일치하는 `POST /bot<토큰>/<메서드>`(JSON 본문, 64KB 이하)만 전달합니다. 메서드는 `ALLOWED_METHODS`(기본 `getMe,getUpdates,sendMessage`, Lite가 사용하는 세 가지)로 제한합니다.
- 텔레그램에는 본문과 본문의 형식(`content-type`)만 전달합니다. 키, 호출한 쪽의 주소, 그 밖의 헤더는 전달하지 않습니다.
- 그 밖의 요청은 텔레그램 응답과 형식이 다른 `{"relay": "<까닭>"}`으로 거절합니다. Lite 서버는 이 형식을 보고 중계가 거절했는지 텔레그램이 거절했는지 구분합니다(중계의 401은 봇 토큰이 잘못되었다는 뜻이 아닙니다).

| 상태 | `relay` | 의미 |
|---|---|---|
| 503 | `no_key` | `RELAY_KEY`가 없거나 32자보다 짧습니다. 이때는 모든 요청을 거절하므로 누구나 사용할 수 있는 열린 프록시가 되지 않습니다 |
| 401 | `bad_key` | `X-Pgl-Relay-Key`가 없거나 일치하지 않습니다. 키는 경로보다 먼저 확인하므로 키가 없는 사람은 다른 정보를 얻지 못합니다 |
| 404 | `not_allowed` | 다른 경로, 질의 문자열 또는 허용하지 않은 메서드입니다 |
| 405 · 415 · 413 | `method` · `type` · `too_large` | POST가 아니거나, JSON이 아니거나, 64KB를 초과합니다 |
| 502 | `upstream_unreachable` | 중계도 텔레그램에 연결하지 못했습니다 |

- 아무것도 기록하지 않습니다. 요청 주소에 봇 토큰이 포함되어 있기 때문입니다. Cloudflare Worker의 관측 로그(`[observability]`)도 비활성화합니다(`wrangler.toml`).

## 키 만들기

32자 이상의 무작위 값을 만듭니다. 같은 값을 중계의 `RELAY_KEY`와 Lite 서버의 `PRO_TELEGRAM_RELAY_KEY`(설치 번들은 `.env`의 `TELEGRAM_RELAY_KEY`)에 넣습니다. 이 값은 저장소 · 채팅 · 문서에 적지 않습니다.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

## 실행 — Cloudflare Worker

본인의 Cloudflare 계정으로 직접 배포합니다. 이 저장소에서는 배포하지 않습니다.

```bash
cd deploy/telegram-relay
npx wrangler login
npx wrangler secret put RELAY_KEY     # 위에서 만든 키를 붙여 넣기(화면에 보이지 않음)
npx wrangler deploy                   # → https://pgpt-lite-telegram-relay.<서브도메인>.workers.dev
```

- 이름 · 경로는 `wrangler.toml`에서 변경합니다. 허용 메서드를 더 제한하려면 `[vars]`의 `ALLOWED_METHODS`를 수정합니다.
- 키를 변경할 때는 `wrangler secret put RELAY_KEY`로 새 키를 넣고, 곧바로 Lite 서버의 키도 변경합니다. 그사이 알림은 `relay HTTP 401 bad_key`로 실패합니다.

## 실행 — Node (텔레그램에 연결할 수 있는 다른 기계)

```bash
RELAY_KEY=<키> PORT=8443 HOST=127.0.0.1 node deploy/telegram-relay/serve.js
```

앞단에 HTTPS 리버스 프록시를 두고, 그 주소를 Lite 서버에 넣습니다. 의존성은 없습니다(Node 20 이상). `TELEGRAM_API`로 전달 대상을 변경할 수 있습니다(시험용).

## Lite 서버 설정

| 서버 환경 변수 | 설치 번들 `.env` | 값 |
|---|---|---|
| `PRO_TELEGRAM_API` | `TELEGRAM_API` | 중계의 https 주소(끝의 `/` 제외) |
| `PRO_TELEGRAM_RELAY_KEY` | `TELEGRAM_RELAY_KEY` | 중계의 `RELAY_KEY`와 같은 값(Kubernetes에서는 Secret에서 읽음) |

설정한 뒤 설정 › 계정 › 연결 › 텔레그램에서 「연결」을 눌러 봅니다. 실패하면 카드 문구의 괄호 안(`detail`)을 확인합니다. `relay`로 시작하면 중계 쪽 문제이고(연결 실패 · 거절), 그 밖의 경우는 텔레그램 쪽 문제입니다.

## 파일

| 파일 | 내용 |
|---|---|
| `relay.js` | 규칙(키 · 경로 · 메서드 · 크기 확인, 전달). Worker와 Node가 함께 사용합니다 |
| `worker.js` · `wrangler.toml` | Cloudflare Worker |
| `serve.js` | Node 실행기 |

시험: `server/test/telegram-relay.test.js`(중계 규칙), `server/test/telegram.test.js`(Lite 서버의 키 헤더 · 중계 사유).
