# ADR: 서버가 읽는 PRO_* 는 설명서에 — 빠지면 단위 시험이 실패한다

- 상태: 채택 · 2026-12-13. 기본 길 A(곧바로 구현하고, 스펙 · 설계는 구현 뒤에 씀). 요청자는 PO 라 proposal 승인이 없다. 유형: 개선.
- 결정 기록: 따로 번호를 단 사용자 결정은 없다. PO 요청의 위임 판단(proposal 「확인할 것 · 위임 판단」 — 코드 동작은 그대로, 비밀값은 「설정 필요」만, Compose 는 설명서 표에 적은 것만)을 따랐다.
- 근거: 아키텍처 점검 V-44 · 규칙 U3 「설정 값과 설계 기록은 문서에」, 조사 R-1213-07 채택.
- 스펙: `install-settings`(새 기능) — ADDED 1 「서버가 읽는 설정 값은 기본값과 함께 설치 설정 · 설명서에 있다」
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite#285
- 작업 보드: lite/arch-env-docs
- 배포 변화 없음. 서버 코드 · SQL · k8s 는 바뀌지 않았다. Compose 서버 환경에 값 21개가 더해졌지만 기본값이 코드와 같아 동작은 그대로다.

## Context

V-44 는 `PRO_ARTIFACTS_ZIP_*` · `PRO_FILE_SEND_*` · `PRO_HANDBACK_BUSY_MS` 가 설치 Compose 에 없다고 짚었다. 조사해 보니 같은 꼴의 빈틈이 더 컸다.
- 서버 코드(앱 서버와 작업 파드)가 읽는 `PRO_*` 는 353개였다. 그중 208개가 `server/.env.example` 에 `PRO_X=` 줄로 없었다.
- 설치 설명서 표에 적은 `PRO_*` 중 19개는 Compose 가 넘기지 않았다. 설명서는 「`.env` 에 넣고 `./install.sh`」라고 했지만, Compose 설치에서는 바꿀 수 없었다.
- Compose 가 서버로 넘기는 `.env` 키 49개는 `install/.env.example` 에 없었다.
- 데스크톱 앱은 `PRO_*` 를 읽지 않는다(`PGL_*` 만 읽는다). 일꾼(드라이브 동기화 · 브라우저 · 마이닝)은 서버 코드 안에 있으므로 대상에 들어간다. 이 change 를 하는 동안 main 에 들어온 작업 파드(`workers/` — 그림 PDF 쪽 읽기)도 대상에 넣었다. 그 설정은 그 change 가 이미 예시 파일에 적었다.

## Goals / Non-Goals

**Goals**
- 운영자가 바꿀 수 있는 서버 설정을 모두 기본값 · 한 줄 설명과 함께 한 곳(`server/.env.example`)에서 찾는다.
- 설치 설명서에 「바꿀 수 있다」고 적은 값은 Compose 설치에서 실제로 바뀐다.
- 새 설정을 읽는 코드가 들어올 때 설명이 빠지면, 사람이 점검하지 않아도 시험이 잡는다.

**Non-Goals**
- 기본값 바꾸기, 코드 동작 바꾸기.
- Kubernetes(`process-gpt-k8s`) Deployment 의 환경 변수 목록. 설명서가 「같은 이름을 Deployment 환경 변수로」라고 안내한다.
- 개발 도구가 읽는 이름: `vite.config.js`(`PRO_API_TARGET` · `PRO_OFFICE_TARGET`), 서버 스크립트(`PRO_AX_DEMO_HOST` · `PRO_FAKE_GRAPH_PORT`).
- Compose 의 다른 서비스 키(`LITE_TZ` · `SANDBOX_IMAGE` · `STRATEGY_TOOLS` · `COMPLETION_URL`). `PRO_*` 가 아니다.

## Decisions

1. **기준 문서는 `server/.env.example` 하나다.** 코드가 읽는 이름은 모두 이 파일에 `# PRO_X=기본값   # 한 줄 설명` 으로 적는다. 대부분 주석 줄이므로 지금 동작은 바뀌지 않는다. 비밀값은 `# PRO_X=   # 설정 필요` 만 적는다. 새 이름 191개는 주제별 절에 넣었고, 몇 개는 이미 있던 절(기본 · 백엔드 · Google)에 넣었다.
   - 고르지 않은 안: `install/README.md` 에 표로 모두 적기. 설명서가 수백 줄 늘어 운영자가 정말 바꿀 값을 찾기 어려워진다. 설명서는 자주 바꾸는 값만 두고, 전체 목록은 예시 파일로 안내한다.
2. **일부러 뺀 17개는 시험 안의 허용 목록에 까닭과 함께 둔다.** 모두 시험이 가짜 서버를 가리키는 주소나 허용 목록이다. Google OAuth · API 주소 9개, Gmail 주소, 프로필 사진 호스트, 배경 사진 사이트 3개, 링크 카드의 로컬 허용, 푸시 주소 허용, GitHub 대역이다. 설명서에 실으면 운영자가 바꿔 비밀값이나 요청을 다른 곳으로 보낼 수 있다. 코드 주석도 「tests only」라고 적혀 있다.
   - 고르지 않은 안: 「시험 전용」 절을 만들어 그대로 싣기. 이름이 보이면 바꾸고 싶어진다. 바꾸면 위험한 값은 설명서 밖에 두는 편이 안전하다.
3. **Compose 는 「설명서 표에 적은 것」만 넘긴다.** 설명서 표의 설정은 Compose 로도 넘기고(같은 `.env` 키 · 같은 기본값), 표의 `.env` 키 열을 채운다. 그 밖의 설정은 설치 폴더의 `docker-compose.override.yml` 로 넣는다. `install.sh` 는 설치 폴더에서 `-f` 없이 `docker compose` 를 부르므로, Compose 가 이 파일을 함께 읽는다. 이 파일은 `.gitignore` 에 넣었다.
   - 고르지 않은 안: 353개를 모두 Compose 에 나열하기. Compose 파일이 설정 목록으로 바뀌고, 기본값이 한 군데 더 겹친다.
   - 고르지 않은 안: `env_file: server.env` 로 모든 `PRO_*` 를 받기. 설명서의 `.env` 키 관례(앞의 `PRO_` 를 뺀 이름)와 어긋나고, 비밀값 파일이 하나 더 생긴다. 덮어쓰기 파일은 Compose 의 기본 동작이라 새 장치가 아니다.
4. **시험 하나, 네 단언 — 파일 글자만 읽는다.** 시험은 서버 코드를 불러오지 않는다. 이름은 `PRO_[A-Z0-9_]*[A-Z0-9]` 글자 패턴으로 모은다. 주석 속 이름도 센다. 이 코드베이스의 주석에 나오는 `PRO_X` 는 모두 그 설정을 가리키므로, 더 엄격한 쪽이 맞다.
   - 고르지 않은 안: `process.env.X` · `get('X')` 같은 읽기 꼴만 모으기. 읽는 방법이 여러 가지다(`setting()` · `num()` · `env()` · 이름 배열 · 설정 목록). 꼴마다 패턴을 늘리면 새 꼴을 놓친다.
   - 고르지 않은 안: `.env.example` 을 코드에서 자동으로 만들기. 기본값과 설명은 코드를 읽고 판단해 적어야 한다. 시험은 빠짐만 잡고, 적는 일은 사람(에이전트)이 한다.

## 그림

구조 — 시험이 읽는 파일과 허용 목록:

```mermaid
classDiagram
  class envExample_test_js {
    +codeFiles() 서버 최상위 js · lib · routes · mcp · workers
    +codeNames() Map 이름→처음 읽는 파일
    +assigned(text) Set PRO_X=
    +NOT_DOCUMENTED 17 이름→까닭
  }
  class server_env_example {
    PRO_X=기본값 · 한 줄 설명
    비밀값: 설정 필요
  }
  class install_README_md {
    표: .env 키 · PRO_X · 기본값 · 의미
  }
  class install_docker_compose_yml {
    server.environment
    PRO_X: KEY 의 값, 없으면 기본값
  }
  class install_env_example {
    KEY=기본값 주석 줄
  }
  class docker_compose_override_yml {
    services.server.environment
    표에 없는 PRO_X
  }
  envExample_test_js ..> server_env_example : 코드 이름 ⊆ PRO_X= ∪ 허용 목록
  envExample_test_js ..> install_README_md : 표 이름 · 키 · 기본값
  envExample_test_js ..> install_docker_compose_yml : 표 ⊆ Compose · 키 · 기본값 같음
  envExample_test_js ..> install_env_example : Compose 키 ⊆
  install_docker_compose_yml ..> install_env_example : KEY 를 읽음
  install_docker_compose_yml ..> docker_compose_override_yml : 함께 읽음
```

주 흐름과 실패 — `node --test test/envExample.test.js`:

```mermaid
sequenceDiagram
  participant Dev as 개발자 · CI
  participant T as envExample.test.js
  participant C as 서버 코드
  participant E as server/.env.example
  participant I as install(README · compose · .env.example)
  Dev->>T: node --test
  T->>C: 파일 글자에서 PRO_* 이름 모음
  T->>E: PRO_X= 줄 모음
  alt 코드 이름이 .env.example 에도 허용 목록에도 없다
    T-->>Dev: 실패 — 빠진 이름 (처음 읽는 파일)
  else 허용 목록이 낡았다(코드에 없음 · .env.example 에 있음)
    T-->>Dev: 실패 — 목록에서 지울 이름
  else .env.example · Compose 에 코드가 읽지 않는 이름
    T-->>Dev: 실패 — 오타 · 낡은 이름
  end
  T->>I: 설명서 표 · Compose 의 PRO_X: KEY 기본값 · install/.env.example 의 KEY
  alt 표의 이름을 Compose 가 넘기지 않거나 키 · 기본값이 다르다
    T-->>Dev: 실패 — 설정 이름과 두 값
  else Compose 키가 install/.env.example 에 없다
    T-->>Dev: 실패 — 빠진 키
  else 모두 맞다
    T-->>Dev: 4 통과(0.4초, DB · 네트워크 없음)
  end
```

배포 변화 없음 — 새 서비스 · 파드 · 외부 의존이 없다. Compose 서버 환경에 기본값이 코드와 같은 값 21개가 더해졌다.

## 여러 사용자 · 여러 대일 때

- 설정은 서버마다 프로세스 환경에서 읽는다. 문서와 설치 설정만 바뀌었으므로, 서버 여러 대 · 회사 여러 곳의 동작은 그대로다.
- 설명서의 한도(동시 수 · 줄 · 1분당 수)는 지금처럼 「서버마다」 센다. 서버를 늘리면 그 수만큼 늘어난다는 설명서 문장도 그대로다.
- 시험은 기존 `node --test test/*.test.js` 묶음에 들어간다. 새 모듈은 없다.

## Risks / Trade-offs

- **기본값이 여러 곳에 겹친다**: 코드 · `server/.env.example` · 설명서 표 · Compose · `install/.env.example`. 시험은 설명서 표와 Compose 의 기본값을 견준다(표 칸이 값으로 시작할 때). 하지만 코드의 기본값과 예시 파일의 값은 견주지 않는다. 코드 기본값은 `Number(x) || d` · `setting()` · `num()` 처럼 꼴이 여러 가지라 글자로 읽기 어렵다. 예시 파일에도 개발 · 설치에 따라 일부러 다른 값이 있다(`PRO_BROWSER_GATES=on` 과 Compose 의 `off`, 끄는 법을 보여 주는 `# PRO_FOLDERS_IMPORT=0`). 기본값을 바꾸는 PR 은 이 다섯 곳을 함께 고쳐야 한다. 이 위험은 설명서 「그 밖의 서버 설정」 절과 이 문서에 적었다.
- **주석 속 이름도 센다**: 주석에 옛 이름이 남으면 시험이 문서를 요구한다. 대신 빠뜨리는 쪽으로는 틀리지 않는다.
- **허용 목록은 사람이 판단한다**: 새 시험 전용 주소가 들어오면 목록에 까닭을 적어야 시험이 통과한다. 운영자가 바꿀 만한 값을 목록에 넣는 실수는 리뷰가 잡아야 한다.

## 결과

- `server/.env.example` 에 191개 이름을 더했다(빠짐 208 → 0, 허용 목록 17).
- Compose 가 넘기는 서버 설정이 96개에서 117개가 됐다(설명서 표 19 · `PRO_HANDBACK_BUSY_MS` · 병합 때 main 이 표에 더한 `PRO_TYPE_STALE_MS`). 설명서 표 ⊆ Compose 이고, 키 · 기본값이 같다. main 을 합칠 때 새 시험이 `PRO_TYPE_STALE_MS` 의 어긋남을 바로 잡았다.
- `install/.env.example` 에 키 50개를 더했고, 설명서에 새 절 2개를 더했다. 합친 뒤 서버 코드의 이름은 365개다(main 의 그림 PDF 설정 12개는 그 change 가 이미 적음) — 348개가 예시 파일에, 17개가 허용 목록에 있다.
- 단위 시험 4개가 통과한다. 줄을 지우거나 기본값을 바꾸면 실패하는 것도 확인했다(`e2e/results/`). `docker compose config` 로 `.env` 값이 넘어가는 것도 확인했다.
