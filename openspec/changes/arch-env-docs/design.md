# ADR: 코드가 읽는 PRO_* 는 설명서에 — 빠지면 단위 시험이 실패한다

- 상태: 구현 · 2026-12-13. 기본 길 A(곧바로 구현, 스펙 · 설계는 구현 뒤). 요청자 PO(proposal 승인 없음). 유형: 개선.
- 근거: 아키텍처 점검 V-44 · 규칙 U3 「설정 값과 설계 기록은 문서에」(`scout/arch-rules/lite.md`), 조사 R-1213-07 채택.
- 스펙: `install-settings`(새 기능) — ADDED 1 「서버가 읽는 설정 값은 기본값과 함께 설치 설정 · 설명서에 있다」
- PR: uengine-oss/process-gpt-lite#NNN · 작업 보드: lite/arch-env-docs
- 배포 변화 없음. 코드 동작은 바꾸지 않았다(SQL · k8s · 서버 코드 없음). Compose 가 새로 넘기는 값의 기본값은 코드 기본값과 같다.

## Context

V-44 는 `PRO_ARTIFACTS_ZIP_*` · `PRO_FILE_SEND_*` · `PRO_HANDBACK_BUSY_MS` 가 `install/docker-compose.yml` 에 없다고 짚었다. 조사해 보니 같은 꼴의 빈틈이 더 컸다.
- 서버 코드(`server/*.js` · `lib` · `routes` · `mcp`)가 읽는 `PRO_*` 는 353개였고, 그중 208개가 `server/.env.example` 에 `PRO_X=` 줄로 없었다.
- 설치 설명서 표에 적은 `PRO_*` 중 19개는 Compose 가 넘기지 않았다. 그래서 「`.env` 에 넣고 `./install.sh`」로 바꿀 수 없었다.
- Compose 가 서버로 넘기는 `.env` 키 49개는 `install/.env.example` 에 없었다.
- 데스크톱 앱은 `PRO_*` 를 읽지 않는다(`PGL_*` 만). 일꾼(`driveSyncWorker` · `browserWorker` · `mining/worker` 등)은 `server/lib` 안에 있어 서버 코드에 포함된다.

## Decisions

1. **기준 문서는 `server/.env.example` 하나다.** 코드가 읽는 이름은 모두 이 파일에 `# PRO_X=기본값   # 한 줄 설명` 으로 적는다. 대부분 주석 줄이므로 지금 동작은 바뀌지 않는다. 비밀값은 `# PRO_X=   # 설정 필요` 만 적는다. 새 이름 191개는 주제별 절(에이전트 턴 · 판정 · 브라우저 · 회의 · 폴더 · 지도 · 데스크톱 · 알림 · 정리 · 개발 서버)에 넣었다. 몇 개는 이미 있던 절(기본 · 백엔드 · Google)에 넣었다.
2. **일부러 뺀 17개는 시험 안의 허용 목록에 까닭과 함께 둔다.** 모두 시험이 가짜 서버를 가리키는 주소 · 허용 목록이다. Google OAuth · API 주소 9 · `PRO_GMAIL_API` · `PRO_AVATAR_HOSTS` · `PRO_BG_*_API` 3 · `PRO_LINK_PREVIEW_ALLOW_HOSTS` · `PRO_PUSH_ALLOW_ORIGINS` · `PRO_FOLDERS_GITHUB_STANDIN` 이다. 설명서에 실으면 운영자가 바꿔 비밀값 · 요청을 다른 곳으로 보낼 수 있다. 코드 주석도 「tests only」다.
3. **Compose 는 「설명서 표에 적은 것」만 넘긴다.** 353개를 모두 Compose 에 나열하지 않는다. 설치 설명서 표에 있는 설정은 Compose 로도 넘기고, `.env` 키 열을 채운다. 그 밖의 설정은 `install/docker-compose.override.yml` 로 넣는다. `install.sh` 는 설치 폴더에서 `-f` 없이 `docker compose` 를 부르므로, Compose 가 이 파일을 함께 읽는다. `.gitignore` 에도 넣었다.
4. **시험 하나, 네 단언.** `server/test/envExample.test.js` 는 파일 글자만 읽는다(코드를 불러오지 않음).
   - (가) 코드의 이름 ⊆ `.env.example` ∪ 허용 목록
   - (나) 허용 목록이 낡지 않음
   - (다) `.env.example` · Compose 의 이름 ⊆ 코드(오타 · 낡은 이름 없음)
   - (라) 설명서 표 ⊆ Compose, 표의 `.env` 키 = Compose 의 키, Compose 키 ⊆ `install/.env.example`

   이름은 `PRO_[A-Z0-9_]*[A-Z0-9]` 글자 패턴으로 모은다. 주석 속 이름도 센다. 이 코드베이스의 주석에 나오는 `PRO_X` 는 모두 그 설정을 가리킨다. 그래서 더 엄격한 쪽이 맞다.

```mermaid
flowchart LR
  code["server 코드<br/>config.js · index.js · lib · routes · mcp"] -->|PRO_* 이름| T{{envExample.test.js}}
  envx["server/.env.example<br/>PRO_X= 줄"] --> T
  allow["허용 목록 17<br/>(시험 전용 주소 · 까닭)"] --> T
  readme["install/README.md 표<br/>.env 키 · PRO_X"] --> T
  compose["install/docker-compose.yml<br/>PRO_X ← .env 의 KEY(없으면 기본값)"] --> T
  ienv["install/.env.example<br/># KEY=기본"] --> T
  T -->|빠짐 · 낡음 · 어긋남| fail["실패: 이름과 처음 읽는 파일"]
```

## 고르지 않은 안

- **코드에서 `process.env.X` · `get('X')` 같은 읽기 꼴만 모으기**: 읽는 방법이 여러 가지다(`setting()` · `num()` · `env()` · 이름 배열 · 설정 목록). 꼴마다 패턴을 늘리면 새 꼴을 놓친다. 이름 글자 하나로 모으는 편이 빠뜨리지 않는다.
- **Compose 에 `env_file: server.env` 를 두고 모든 `PRO_*` 를 받기**: 설명서의 `.env` 키(앞의 `PRO_` 를 뺀 이름) 관례와 어긋난다. 비밀값 파일도 하나 더 생긴다. override 파일은 Compose 의 기본 동작이라 새 장치가 아니다.
- **`.env.example` 을 코드에서 자동으로 만들기**: 기본값과 설명은 코드를 읽고 사람이 판단해 적어야 한다. 시험은 빠짐만 잡고, 쓰는 일은 사람(에이전트)이 한다.

## 범위 밖

- 기본값 바꾸기, 코드 동작 바꾸기.
- 개발 도구가 읽는 이름: `vite.config.js`(`PRO_API_TARGET` · `PRO_OFFICE_TARGET`)와 `server/scripts`(`PRO_AX_DEMO_HOST` · `PRO_FAKE_GRAPH_PORT`)는 서버가 아니다. `deploy/telegram-relay` 는 서버와 같은 `PRO_TELEGRAM_RELAY_KEY` 를 읽는다.
- Compose 의 다른 서비스 키(`LITE_TZ` · `SANDBOX_IMAGE` · `STRATEGY_TOOLS` · `COMPLETION_URL`)는 `PRO_*` 가 아니므로 이번 대상이 아니다.
- Kubernetes(`process-gpt-k8s`) Deployment 의 환경 변수 목록. 설명서는 「같은 이름을 Deployment 환경 변수로」라고 안내한다.

## 재사용 · 여러 사용자 · 여러 대

- 새 모듈은 없다. 시험은 기존 `node --test test/*.test.js` 묶음에 들어간다(DB · 네트워크 없음, 0.4초).
- 설정은 서버마다 읽는다. 문서만 바뀌므로 서버 여러 대 · 회사 여러 곳의 동작은 그대로다.
