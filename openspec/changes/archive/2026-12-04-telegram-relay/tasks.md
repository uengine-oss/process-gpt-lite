## 1. 서버

- [x] 1.1 `PRO_TELEGRAM_RELAY_KEY`가 있고 주소가 텔레그램 자체 주소가 아니면 `X-Pgl-Relay-Key`를 담아 보내고, 키가 없으면 헤더를 넣지 않으며, 주소가 텔레그램 자체 주소이면 키를 보내지 않고 경고를 한 번 남긴다 — F-TG-03
- [x] 1.2 중계 연결 실패: 503 `telegram_unreachable`, `detail`은 `relay …`, 중계 문구, 토큰 · 키 없음 — F-TG-04
- [x] 1.3 중계의 거절(`{relay}`) → 503 `telegram_relay_error`. 텔레그램 형식이 아닌 401은 토큰 안내로 처리하지 않는다 — F-TG-05
- [x] 1.4 기존 텔레그램 시험(F-TG-01 · 02 포함)은 변경 없이 통과한다

## 2. 중계 템플릿 (`deploy/telegram-relay`)

- [x] 2.1 규칙(`relay.js`): 키가 32자 미만이면 모두 거절, 키 우선 확인, 허용 경로 · 메서드 · JSON · 64KB, 본문만 전달, 텔레그램 응답은 그대로 반환, 연결 실패 시 502, 로그 없음 — F-TG-07
- [x] 2.2 Cloudflare Worker 진입점과 `wrangler.toml`(관측 로그 비활성화), Node 실행기 `serve.js` — F-TG-07(Node 실행기는 HTTP 사용)
- [ ] 2.3 배포 — 하지 않음(사람이 결정: 외부 연결 허용 vs 중계 배포, 운영 env)

## 3. 문서 · 시험 기록

- [x] 3.1 `install/README.md` 「텔레그램 알림」, `.env.example`, `docker-compose.yml`, 중계 README
- [x] 3.2 스펙 Requirement · Scenario(F-TG-03~07), e2e 카탈로그 행
- [ ] 3.3 중계를 거친 전체 연결 과정(F-TG-06)에는 개발 DB가 필요하다 — 이번 회차에는 DB 시간 초과로 건너뜀
- [ ] 3.4 운영 화면 Playwright · 시연 영상 — 운영에서 실제 연결된 뒤
