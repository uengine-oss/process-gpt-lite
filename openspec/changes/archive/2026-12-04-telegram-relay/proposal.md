## Why

2026-12-04 작업 보드 M-1204-17 「Lite 텔레그램 연결 — 운영에서 연결되게」. 텔레그램 봇 연결 시 Lite 서버가 `api.telegram.org`를 직접 호출한다. 하지만 운영 서버에서는 텔레그램으로 나가는 연결이 시간 초과로 종료된다(11-23 확인: 503 `telegram_unreachable`, `ETIMEDOUT/ENETUNREACH api.telegram.org`). PR #17은 그 사유를 화면에 표시하도록 했을 뿐 연결 문제를 해결하지는 못했다. 해결 방법은 두 가지다. 인프라에서 외부 연결을 허용하거나, 텔레그램에 연결할 수 있는 곳에 중계를 두고 `PRO_TELEGRAM_API`를 그 주소로 변경한다. 둘 다 운영 작업이므로 사람이 결정해야 한다. 이번 변경은 두 번째 방법을 코드에서 안전하게 사용할 수 있도록 준비한다.

## What Changes

- **중계 키**: 서버에 `PRO_TELEGRAM_RELAY_KEY`가 있고 `PRO_TELEGRAM_API`가 텔레그램 자체 주소가 아니면, 모든 Bot API 호출에 `X-Pgl-Relay-Key` 헤더로 키를 담아 보낸다. 주소가 텔레그램 자체 주소이면 키를 보내지 않고 경고를 한 번 남긴다. 키는 토큰처럼 로그 · 오류 · 응답에 남기지 않는다.
- **사유 구분**: 중계에 연결하지 못하면 503 `telegram_unreachable`의 `detail`이 `relay`로 시작하고, 카드 문구는 「텔레그램 중계 서버에 연결하지 못했어요」가 된다. 중계가 자체적으로 거절하면(`{relay: <까닭>}`) 503 `telegram_relay_error`로 응답하고, `detail`에는 `relay HTTP <상태> <까닭> <호스트>`를 담는다. 텔레그램 형식(`{ok: …}`)이 아닌 응답의 401 · 403 · 404는 더 이상 토큰 · 차단 안내로 해석하지 않는다.
- **중계 템플릿** `deploy/telegram-relay`: Cloudflare Worker(`worker.js` · `wrangler.toml`)와 Node 실행기(`serve.js`)가 같은 규칙(`relay.js`)을 사용한다. 키가 없거나 짧으면 모든 요청을 거절하고, 키가 일치하는 `POST /bot<토큰>/<허용 메서드>`만 전달한다. 아무것도 기록하지 않는다. 배포는 하지 않는다.
- **설치 · 운영 문서**: `install/README.md` 「텔레그램 알림」 절에 두 가지 해결 방법, 설정 표, 카드 문구별 원인 표를 넣었다. 설치 번들에 `TELEGRAM_API` · `TELEGRAM_RELAY_KEY`(→ `PRO_` 이름)를 넣었고, 중계 README도 추가했다.

## Capabilities

### New Capabilities
- 없음

### Modified Capabilities
- `scheduled-task-run-and-telegram`: 「서버가 텔레그램에 직접 연결하지 못하면 중계를 거쳐 보낸다」(F-TG-03~07)를 추가했다. 스펙은 main 스펙(`openspec/specs/scheduled-task-run-and-telegram/spec.md`)에 직접 반영했다.

## Impact

- API: `POST /api/telegram/connect` · `/link` · `/test`의 실패 응답에 `code: telegram_relay_error`가 추가되고, 중계를 사용할 때 `detail`이 `relay …`로 시작한다. 성공 응답은 바뀌지 않는다.
- 화면: 변경 없음(카드는 서버에서 받은 문구를 그대로 표시한다).
- 운영: 새 환경 변수 `PRO_TELEGRAM_RELAY_KEY`(비밀 값). 두 값을 비워 두면 기존과 동일하게 동작한다. 운영에 반영하려면 외부 연결 허용과 중계 배포 중 하나를 사람이 결정해야 한다.
