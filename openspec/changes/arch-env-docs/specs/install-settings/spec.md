## ADDED Requirements

### Requirement: 서버가 읽는 설정 값은 기본값과 함께 설치 설정 · 설명서에 있다
서버 코드가 읽는 환경 변수(`PRO_` 로 시작하는 이름)는 모두 `server/.env.example` 에 `PRO_이름=기본값` 꼴(주석 줄이어도 된다)로, 한 줄 한국어 설명과 함께 적혀 있어야 한다(SHALL). 비밀값(키 · 토큰 · 비밀번호)은 값 없이 이름과 「설정 필요」만 적는다. 시험이 이 컴퓨터의 가짜 서버를 가리킬 때만 쓰는 주소 · 허용 목록은 일부러 싣지 않는다. 운영에서 바꾸면 비밀값이나 서버의 요청이 다른 곳으로 가기 때문이다. 이런 이름은 시험 안의 허용 목록에 까닭과 함께 둔다. 설치 설명서(`install/README.md`)의 표에 적은 서버 설정은 Compose 설치(`install/docker-compose.yml`)로도 넘어가야 하고(SHALL), 표에 적은 `.env` 키가 그 설정으로 이어져야 한다. Compose 가 서버 설정으로 넘기는 `.env` 키는 모두 `install/.env.example` 에 기본값과 함께 있어야 한다(SHALL). 표에 없는 설정은 Compose 설치에서 `install/docker-compose.override.yml` 로 넣는다. 근거는 아키텍처 점검 V-44(규칙 U3 「설정 값과 설계 기록은 문서에」, PO 채택)다. 「모두 내려받기」 · 「고른 파일을 프로젝트로」의 한도(`PRO_ARTIFACTS_ZIP_*` · `PRO_FILE_SEND_*`)는 설명서에는 있었지만 Compose 가 넘기지 않아서, Compose 설치에서는 바꿀 수 없었다. 서버 코드가 읽는 이름 208개도 `server/.env.example` 에 없었다.
- 확인은 단위 시험 하나(`server/test/envExample.test.js`)가 한다. 시험은 코드를 실행하지 않고 파일 글자에서 이름만 모은다. 대상 코드는 서버가 실제로 도는 `server/` 바로 아래 파일과 `lib` · `routes` · `mcp` 다. 시험 · 개발 스크립트 · 평가 · 고정 자료는 대상이 아니다.
- `server/.env.example` · `install/docker-compose.yml` 에 있는 `PRO_` 이름은 서버 코드가 읽는 이름이어야 한다(오타 · 낡은 이름 없음). 허용 목록의 이름도 지금 코드가 읽고, `.env.example` 에는 없는 것이어야 한다.
- 문서 · 설치 설정만 바뀐다. Compose 가 새로 넘기는 값의 기본값은 코드의 기본값과 같다. 따라서 이미 설치된 서버의 동작은 그대로다.

#### Scenario: 새 설정을 읽는 코드에 설명이 빠졌다
- **GIVEN** 서버 코드(`server/lib/agentBrowser.js`)가 `PRO_HANDBACK_BUSY_MS` 를 읽는다
- **WHEN** `server/.env.example` 에 `PRO_HANDBACK_BUSY_MS=` 줄이 없다
- **THEN** `server/test/envExample.test.js` 가 실패하고, 빠진 이름과 그 이름을 처음 읽는 파일 `server/lib/agentBrowser.js` 를 알린다

#### Scenario: 시험 전용 주소는 까닭과 함께 뺀다
- **GIVEN** `PRO_GOOGLE_TOKEN_URL` 은 시험의 가짜 Google 만 가리킨다
- **WHEN** `server/.env.example` 에 그 줄이 없고, 시험의 허용 목록에 까닭과 함께 있다
- **THEN** 시험은 통과한다
- **AND** 코드가 그 이름을 더는 읽지 않거나 `.env.example` 에 그 줄이 생기면, 「목록이 낡지 않게」 시험이 실패한다

#### Scenario: 설명서에 적은 한도를 Compose 설치에서 바꾼다
- **GIVEN** 설치 설명서 「zip 으로 내려받기 — 한도」 표에 `ARTIFACTS_ZIP_MAX_MB` · `PRO_ARTIFACTS_ZIP_MAX_MB` · `1024` 가 있다
- **WHEN** 운영자가 설치 폴더의 `.env` 에 `ARTIFACTS_ZIP_MAX_MB=512` 를 넣고 `./install.sh` 를 다시 실행한다
- **THEN** 서버 컨테이너의 `PRO_ARTIFACTS_ZIP_MAX_MB` 가 `512` 다
- **AND** `.env` 에 넣지 않으면 코드의 기본값과 같은 `1024` 가 넘어간다

#### Scenario: Compose 가 넘기는 키가 install/.env.example 에 없다
- **WHEN** `install/docker-compose.yml` 이 `PRO_HANDBACK_BUSY_MS: ${HANDBACK_BUSY_MS:-900000}` 를 넘기는데, `install/.env.example` 에 `HANDBACK_BUSY_MS=` 줄(주석이어도 됨)이 없다
- **THEN** 같은 시험이 실패하고 그 키를 알린다
