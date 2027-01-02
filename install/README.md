# Process GPT Lite 설치 (Docker Compose)

PC 한 대(macOS · Linux · Windows WSL2)에 Process GPT Lite를 명령 하나로 설치합니다.

```bash
git clone https://github.com/uengine-oss/process-gpt-lite.git
cd process-gpt-lite/install
./install.sh
```

또는 한 줄로(저장소를 `~/process-gpt-lite`에 받고 같은 설치를 실행합니다):

v0.2.0 릴리스에 고정된 설치 스크립트를 내려받아 확인값(SHA-256)을 검사한 뒤 실행하세요. 확인값이 맞지 않으면 실행하지 마세요.
Download the installation script pinned to release v0.2.0, verify its SHA-256 checksum, then run it. Do not run it if the checksum does not match.

```bash
curl -fsSLO https://raw.githubusercontent.com/uengine-oss/process-gpt-lite/v0.2.0/install/get.sh
echo "d659b9b09cc7c05c914c06bd5ecf3ba72042ef3bb5cf1d5f13f89e23a43907a9  get.sh" | shasum -a 256 -c -
bash get.sh
```

설치가 끝나면 http://localhost:18080 에 접속해 관리자 이메일을 입력합니다. 로그인 코드는 번들 메일함 http://localhost:18025 로 갑니다(SMTP를 설정하면 실제 메일로 갑니다).

## 준비물

| 항목 | 최소 | 권장 |
|---|---|---|
| Docker | Docker Desktop 4.x 또는 Docker Engine 24+ (Compose v2) | |
| Docker에 할당한 메모리 | 6GB (실행 중 약 1.5GB 사용) | 8GB 이상(첫 빌드) |
| CPU | 4코어 | 8코어 |
| 디스크 | 20GB (이미지 약 11GB + 빌드 캐시) | 30GB |
| LLM | OpenAI 호환 API 주소·키·모델 이름 | |

## 프로필

| 프로필 | 들어 있는 것 | 용도 |
|---|---|---|
| `lite` (기본) | 웹·BFF(pgpt-pro), Supabase 최소 구성(postgres·auth·rest·storage·kong), 메일함(mailpit), deepagents + 샌드박스, bridge(프로세스 정의 저장, deepagents 이미지), office-mcp(문서 생성), 이음오피스 편집기(office-host) | 채팅·에이전트·문서 생성/편집·공유 폴더·패널 앱·보관함·브라우저 에이전트 |
| `full` (실험) | lite + 프로세스 엔진(completion, polling) + mcp-hub | BPM 프로세스 시작·진행, MCP 서버 거버넌스 |
| `mining` (선택, `--with-mining`) | lite/full 에 더해 process-miner | 반복된 메일 업무(초안·팀 공유)의 인계 기록에서 반복 흐름을 찾아 관리자에게 추천(흐름·사례 보기, 보류, 정식 등록). 정식 등록·채팅의 프로세스 초안 저장은 process-gpt 의 Python 저장 코드(save_contract)를 `bridge` 서비스가 deepagents 이미지로 실행합니다 |
| `craft` (선택, `--with-craft`) | ArtCraft 다섯 앱(CADCraft·VectorCraft·PhotoCraft·SoundCraft·FilmCraft)의 웹 편집기와 MCP CLI | 도면·벡터·이미지·소리·영상 만들기와 라이브 공동 편집, 메일 초안의 평면도. 검증한 업스트림 커밋에 `artcraft/patches`를 얹어 소스에서 빌드합니다(처음 30분 이상, `CRAFT_JOBS`로 메모리 조절) |

lite에 넣지 않은 것과 이유:

- context-router + 판단 모델: 판단 모델(Qwen3-4B·bge-m3)이 GPU/큰 메모리를 씁니다. 따로 띄운 뒤 `.env`의 `CONTEXT_ROUTER_URL`, `BROWSER_GATES=on`으로 연결합니다. 채팅의 "@" 팀원 제안은 `JUDGE_URL`(판단 서버 `/judge`)이 있으면 지금 일과 관계된 팀원을 함께 고르고, 비워 두면 자주 주고받은 순서만 씁니다.
- cli-agent(Claude Code·Codex 실행): 사용자 구독 로그인과 호스트 CLI가 필요해 컨테이너 번들에 맞지 않습니다.
- ArtCraft 앱(`--with-craft`로 켬): 웹 빌드는 Rust 빌드가 필요해 기본 설치에는 넣지 않았습니다. 켜지 않으면 그 형식의 파일(.dxf·.svg·.png·.wav·.mp4)은 편집기 대신 링크로 열리고, 메일 초안은 평면도 없이 제안서·견적서만 만들며, 한글 그림을 포토크래프트로 꺼내는 기능은 꺼집니다(`/api/config` 의 `craft` 가 앱별로 알려 줌).
- memento(문서 검색·RAG): 이미지가 큽니다(2~11GB). 있으면 `MEMENTO_URL`로 연결합니다.

## 명령

| 하고 싶은 것 | 명령 |
|---|---|
| 설치·시작(다시 실행해도 안전) | `./install.sh` |
| 비대화 설치 | `LLM_API_KEY=… LLM_BASE_URL=… LLM_MODEL=… ADMIN_EMAIL=… ./install.sh --yes` |
| 포트 바꾸기 | `./install.sh --port 28080` |
| full 프로필 | `./install.sh --profile full` |
| 프로세스 마이닝 켜기/끄기 | `./install.sh --with-mining` / `./install.sh --without-mining` |
| ArtCraft 켜기/끄기 | `./install.sh --with-craft` / `./install.sh --without-craft` |
| 업그레이드(git pull → 빌드 → 마이그레이션 → 재시작) | `./install.sh --upgrade` |
| 멈추기(데이터 유지) | `./install.sh --uninstall` |
| 모두 지우기(볼륨·데이터·이미지·.env) | `./install.sh --uninstall --purge` |
| 상태·로그 | `docker compose ps`, `docker compose logs -f server deepagents` |

### 업그레이드 뒤 한 번 — 프로젝트 원칙 · 마일스톤을 테이블로 옮기기

프로젝트의 원칙 · 마일스톤 · 목표는 `pro_project_*` 테이블에 둔다(SQL 096). 096 보다 앞선 판에서 올라왔다면 `./install.sh --upgrade` 뒤에 아래를 차례로 한 번 돌린다. 모두 여러 번 돌려도 같은 결과이고, `--dry-run` 을 붙이면 개수만 보여 준다. 돌리지 않아도 모두 쓸 수 있다 — 옮기지 않은 프로젝트는 옛 자리에서 읽고, 고칠 권한이 있는 사람이 처음 고칠 때 그 프로젝트만 지금 테넌트의 것으로 옮긴다. 아무도 고치지 않은 프로젝트까지 한꺼번에 옮기고 싶을 때 돌린다. 서버가 도는 동안 돌려도 되고, 옛 기록이 두 번 들어가지 않는다.

```bash
docker compose exec server node scripts/project-seed-methods.mjs      # 관점 · 줄 · 단계의 기본판
docker compose exec server node scripts/project-backfill.mjs          # 기존 프로젝트의 프로젝트 행(테넌트가 확실할 때만)
docker compose exec server node scripts/project-orphans.mjs           # 점검: 아직 행이 없는 프로젝트의 수
docker compose exec server node scripts/project-assign-tenant.mjs <프로젝트 id> <테넌트>   # 미리 정해 둘 때만(안 해도 된다)
docker compose exec server node scripts/project-move-principles.mjs
docker compose exec server node scripts/project-move-milestones.mjs
```

- 주인이 여러 테넌트에 있어 스크립트가 테넌트를 정하지 못한 프로젝트는 그대로 남고, 처음 고친 테넌트의 것이 된다. 함께하는 사람 · 묶인 건 · 작업 폴더가 다른 테넌트만 가리키는 프로젝트는 그 테넌트에서만 보인다.
- 되돌리기: 새 서버를 멈추고 옛 자리에 내보낸 뒤 옛 판을 올린다. 멈춘 서버에는 `exec` 가 되지 않으므로 새 판의 이미지로 한 번만 도는 컨테이너를 쓴다.

  ```bash
  docker compose stop server
  docker compose run --rm --no-deps server node scripts/project-export-principles.mjs
  docker compose run --rm --no-deps server node scripts/project-export-milestones.mjs
  ```

- 옛 행 지우기(`project-purge-principles.mjs` · `project-purge-milestone-notes.mjs`)는 저절로 돌지 않는다. 옮긴 지 30일이 지난 뒤, 스크립트 머리말의 확인 질의를 본 사람이 돌린다.

`.env`는 처음 실행할 때 만들어지고(권한 0600) 비밀 값(JWT 비밀키와 그 키로 서명한 anon/service 키, DB 비밀번호, 보관함 KEK, cron 비밀값)이 자동으로 채워집니다. 비밀 값은 화면이나 로그에 찍지 않습니다. 업그레이드해도 그대로 유지됩니다.

## 구성

```
브라우저 ──▶ web (nginx :18080)
              ├─ /            Vue SPA (vite build)
              ├─ /api/*       server (Node BFF, SSE·웹소켓)
              ├─ /office/*    office-host (이음오피스 편집기)
              ├─ /craft/*     server (ArtCraft 웹앱, 설치한 경우)
              └─ /auth|rest|storage/v1/*  kong ─▶ auth · rest · storage
server ──▶ deepagents ──▶ 샌드박스 컨테이너(호스트 Docker, 테넌트당 1개)
                      └─▶ MCP: office-mcp · office-host · server(/mcp/folders, /mcp/panelapps)
migrate (1회) : process-gpt 스키마 → 호환 보정(db/compat, 인계 기록 handover_events 포함) → pgpt-pro server/sql → 버킷·테넌트·MCP 등록
process-miner (mining 프로필) ──▶ db (handover_events 읽기, 제안은 draft 버전·PR 로만)
```

- 공개 주소 하나(`PUBLIC_URL`)를 브라우저와 서비스가 함께 씁니다. 주소가 localhost이면 server·office-mcp·office-host 안에서 그 포트를 web으로 넘깁니다(`LOOPBACK_FORWARD`).
- deepagents는 호스트 Docker로 샌드박스를 띄웁니다(`/var/run/docker.sock` 마운트). 작업 폴더는 호스트의 `data/deepagents/`이고 컨테이너 안에서도 같은 절대 경로로 보이게 해 샌드박스가 같은 폴더를 씁니다.
- 소스 위치는 저장소 구조를 따릅니다: `..`(pgpt-pro), `../backends/process-gpt`, `../backends/office-host`. 다른 곳에 있으면 `.env`의 `PGPT_SRC`, `PROCESS_GPT_SRC`, `OFFICE_HOST_SRC`를 바꿉니다.
- 미리 빌드한 이미지를 쓰려면 `.env`에 `LITE_IMAGE_PREFIX=ghcr.io/uengine-oss/process-gpt-lite`, `LITE_TAG=<버전>`을 넣습니다. 설치가 빌드 대신 `docker compose pull`을 합니다.

## 운영 설정 — 자동으로 쌓이는 데이터 정리

서버는 사용 중 자동으로 쌓이는 데이터를 정해진 기준에 따라 정리합니다. 아래 값은 기본값이며, 설치 폴더의 `.env`에 왼쪽 키를 입력하고 `./install.sh`를 다시 실행하면 변경됩니다(서버 환경 변수 이름에는 앞에 `PRO_`가 붙습니다). 크기 · 일수 값을 `0`으로 설정하면 해당 규칙을 끄고, 점검 간격을 `0`으로 설정하면 서버 시작 시에도 점검하지 않습니다.

| `.env` 키 | 기본값 | 정리 대상과 시점 |
|---|---|---|
| `BROWSER_PROFILE_MAX_MB` | `500` | 사용자별 서버 브라우저 프로필이 이 크기를 넘으면 로그인 정보(쿠키 · 저장된 로그인 · 사이트의 작은 저장 값 · 설정)만 남기고 비웁니다 |
| `BROWSER_PROFILE_IDLE_DAYS` | `30` | 이 일수 동안 사용하지 않은 프로필도 같은 방식으로 비웁니다 |
| `BROWSER_PROFILE_SWEEP_HOURS` | `24` | 프로필 점검 간격입니다(서버 시작 1분 뒤에도 한 번 점검합니다). 열려 있을 수 있는 프로필(이 서버가 띄운 브라우저, 이 기계에서 실행 중인 Chromium, 잠금 파일이 있는 프로필)은 비우지 않고 다음 점검으로 넘깁니다 |
| `FILED_COPY_DAYS` | `30` | 채팅의 파일 카드를 공유 폴더에 넣고 설정한 일수가 지나면 저장소의 카드 사본을 지웁니다. 폴더에 같은 내용이 그대로 있고, 넣은 뒤 카드를 수정하지 않았으며, 다른 메시지 · 공유에서 그 사본을 사용하지 않을 때만 지웁니다. 이후 카드를 열면 폴더의 같은 내용이 읽기 전용으로 열립니다 |
| `DOWNLOAD_COPY_DAYS` | `0`(끔) | 폴더에 넣지 않은 다운로드의 사본(유일한 사본)도 이 일수가 지나면 지웁니다. 삭제 후에는 해당 카드를 열 수 없습니다 |
| `STORAGE_SWEEP_HOURS` | `24` | 저장소 사본을 점검하는 간격입니다(서버 시작 시에도 한 번) |
| `TEMP_KEEP_MINUTES` | `60` | 서버 임시 폴더에 남은 작업용 폴더(브라우저 작업에 전달할 파일 사본, 저장소에서 가져온 대화 폴더)는 설정한 시간(분)이 지나면 지웁니다(최소 10분). 사용 중인 폴더는 지우지 않습니다 |
| `TEMP_SWEEP_MINUTES` | `30` | 임시 폴더를 점검하는 간격입니다(서버 시작 시에도 한 번) |
| `FOLDER_TRASH_DAYS` | `30` | 휴지통에 넣은 공유 폴더를 지정한 일수가 지나면 영구 삭제합니다. 폴더 안에서 지운 파일 · 하위 폴더는 같은 기간이 지나면 휴지통 목록에서만 사라지고 폴더 이력에는 남습니다. `0`이면 영구 삭제하지 않습니다 |
| `FOLDER_TRASH_SWEEP_HOURS` | `24` | 휴지통 점검 간격을 설정합니다(서버 시작 2분 뒤에도 한 번 점검합니다) |
| `RUN_JOURNAL_DAYS` | `14` | 작업 기록(브라우저 작업과 에이전트 턴이 한 일 · 걸린 시간 · 멈춘 까닭 — 작업 카드 「자세히」의 「작업 기록」)을 지정한 일수만 보관합니다. 하루에 한 번(서버 시작 2분 반 뒤에도) 지난 행을 나누어 지웁니다. `0`이면 지우지 않습니다 |
| `RUN_JOURNAL` | `1` | `0`이면 작업 기록을 남기지 않습니다. 기록에는 입력한 글 · 비밀번호 · 페이지 본문 · 로그인 토큰이 들어가지 않습니다 |

- 브라우저가 사이트에서 받은 파일은 채팅 카드로 올리는 즉시 서버 임시 폴더에서 지웁니다(설정값 없음). 50MB를 넘는 파일은 읽기 전에 거부합니다.
- 공유 폴더를 영구 삭제할 때는 저장소 디렉터리를 폴더 위치 아래 `.purging/`으로 먼저 옮긴 뒤 삭제합니다. 삭제하지 못한 항목은 다음 점검에서 10분이 지난 경우 삭제합니다. 백업 · 디스크 점검 도구는 이 디렉터리를 건너뛰어도 됩니다.
- 사람이 채팅에 올린 파일은 메시지에서 사본을 사용하므로 저장소 정리 시 삭제하지 않습니다. 정리 대상은 주로 브라우저 작업으로 내려받은 파일의 사본입니다. 사본을 삭제한 카드에서도 열기 · 폴더에 다시 넣기 · 에이전트에게 넘기기는 그대로 사용할 수 있으며, 메신저 공유 · 메일 첨부 · 다른 이름으로 저장은 폴더에 있는 파일로 합니다.
- 프로필을 비우면 IndexedDB에 로그인 정보를 저장하는 사이트에서 한 번 더 로그인을 요청할 수 있습니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_` 이름)로 설정합니다. 서버의 `/tmp`는 크기 한도가 있는 emptyDir(`5Gi`)로 설정해 한도를 넘으면 파드만 다시 시작되고 노드 디스크는 보호되도록 합니다(process-gpt-k8s의 `deployments/process-gpt-lite.yaml`).

## 파일 바깥 링크 — 「다른 앱으로 보내기」

파일 메뉴의 「다른 앱으로 보내기」는 그 파일 하나를 보는 링크(`<이 Lite 주소>/s/<값>`)를 만들어 휴대폰의 공유 창(카톡 · 문자 · SNS)으로 보내거나 복사합니다. 받은 사람은 로그인(처음이면 가입)해야 그 파일을 보고, 회사 · 팀에는 들어가지 않습니다. 링크는 30일 뒤 끝나고 보낸 사람이 끌 수 있습니다. 데이터베이스에 `server/sql/085_share_links.sql` 이 필요합니다(없으면 「지금은 링크를 만들 수 없어요」). 링크로 처음 보는 사람(처음 안내를 마치지 않은 계정)은 파일을 보기 전에 태어난 해(만 14세 이상 — 처음 안내와 같은 규칙)를 한 번 확인합니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `SHARE_LINK_START_URL` | `PRO_SHARE_LINK_START_URL` | (빈 값) | 링크 화면에서 파일을 본 사람에게 보이는 「내 회사로 시작하기」 단추의 주소(새 창, http(s) 만). 비우면 단추가 없습니다. Process GPT 운영은 `https://www.process-gpt.io/` 입니다 |

## 더 높은 모델로 올리기

답이 아쉽거나 일이 오래 걸릴 때 사람이 눌러 에이전트의 일을 더 높은 등급의 모델에게 맡깁니다. 아래 두 값을 넣고 다시 시작한 뒤, 관리자가 설정 → 시스템 설정 → 단계별 모델 전환에서 등급을 저장하고 켭니다. 값이 비어 있으면 단추가 보이지 않습니다. 데이터베이스에 `server/sql/100_raise_model.sql` 이 필요합니다. 쓰는 법과 등급을 정하는 법은 `docs/raise-model/README.md` 에 있습니다.

| `.env` 키 | 환경 변수(서비스) | 기본값 | 의미 |
|---|---|---|---|
| `AGENT_MODEL_SECRET` | `PRO_AGENT_MODEL_SECRET`(server) · `MODEL_TICKET_SECRET`(deepagents) | (빈 값) | 서버가 서명하고 에이전트 서비스가 확인하는 비밀. 32자 이상이며 두 서비스가 같은 값을 씁니다 |
| `AGENT_MODELS` | `MODEL_ALLOW_LIST`(deepagents) | (빈 값) | 올릴 수 있는 모델 이름. 쉼표로 잇고, `LLM_MODEL` 과 같은 주소(`LLM_BASE_URL`)에서 부를 수 있어야 합니다 |
| `AGENT_RESPONSES_MODELS` | `MODEL_RESPONSES_LIST`(deepagents) | (빈 값) | 그 가운데 `/v1/responses` 로 불러야 하는 모델 |

## zip 으로 내려받기 — 한도

산출물의 「모두 내려받기」 · 폴더 메뉴의 「내려받기」는 서버가 zip 을 서버의 임시 폴더(`pro-azip-*`)에 만들어 두고, 브라우저가 짧게 유효한 서명 주소로 직접 받습니다. 페이지는 zip 을 메모리에 담지 않으므로 동영상이 든 수백 MB 묶음도 휴대폰 · 태블릿에서 받을 수 있고, 끊긴 내려받기는 브라우저가 이어 받습니다. 진행(「만드는 중 N/M」 · 「묶는 중 N%」)은 서버의 상태로 보입니다. 작업본의 「따로 남긴 파일」 내려받기는 예전처럼 zip 을 만들면서 바로 보냅니다. 아래 값을 설치 폴더의 `.env`에 넣고 `./install.sh`를 다시 실행하면 한도가 바뀝니다(Kubernetes 는 Deployment 의 환경 변수 — `PRO_` 이름).

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `ARTIFACTS_ZIP_MAX_MB` | `PRO_ARTIFACTS_ZIP_MAX_MB` | `1024` | 「모두 내려받기」 묶음 하나의 크기 한도(MB). 넘으면 어느 파일 · 전체 크기와 한도를 알립니다. 아래 임시 자리의 절반이 더 작으면 그 값이 한도입니다 |
| `ARTIFACTS_ZIP_SPACE_MB` | `PRO_ARTIFACTS_ZIP_SPACE_MB` | `2048` | 이 서버가 임시 폴더에 둘 수 있는 묶음 크기의 합(MB). 만드는 중인 묶음은 담을 크기의 두 배, 다 만든 묶음은 zip 크기로 셉니다. 모자라면 묶음은 줄에서 기다립니다. 서버의 `/tmp` 한도(운영 `5Gi`)의 절반 아래로 둡니다 |
| `ARTIFACTS_ZIP_KEEP_MINUTES` | `PRO_ARTIFACTS_ZIP_KEEP_MINUTES` | `15` | 다 만든 zip 과 그 서명 주소가 남는 시간(분). 그 뒤 zip 을 지웁니다(보내고 있으면 끝난 뒤). 한 사람이 새 묶음을 만들면 그 사람의 예전 zip 은 바로 지웁니다 |
| `ARTIFACTS_ZIP_QUEUE` | `PRO_ARTIFACTS_ZIP_QUEUE` | `20` | 이 서버의 줄에서 기다릴 수 있는 묶음 수. 넘으면 409 busy 이고 화면은 「차례를 기다리는 중…」으로 1분까지 다시 요청합니다. 줄에서 10분이 지나도 차례가 오지 않으면 그 묶음은 실패합니다 |
| `KEPT_ZIPS_AT_ONCE` | `PRO_KEPT_ZIPS_AT_ONCE` | `2` | 서버 하나가 동시에 만드는 zip 수(「모두 내려받기」 묶음과 「따로 남긴 파일」 zip 을 함께 셉니다). 묶음은 줄에서 차례를 기다리고, 「따로 남긴 파일」은 다 차면 409 입니다. 사람마다 서버 하나에서 한 번에 하나를 만듭니다 |
| `KEPT_ZIP_MAX_FILES` | `PRO_KEPT_ZIP_MAX_FILES` | `20000` | zip 하나에 담는 파일 수 한도(두 내려받기 모두) |
| `KEPT_ZIP_MAX_MB` | `PRO_KEPT_ZIP_MAX_MB` | `200` | 「따로 남긴 파일」 zip(과 이 변경 전 화면의 산출물 zip)의 전체 크기 한도(MB). 이 zip 은 화면이 메모리에서 저장하므로 300 보다 작게 둡니다 |
| `KEPT_FILE_MAX_MB` | `PRO_KEPT_FILE_MAX_MB` | `100` | 「따로 남긴 파일」 zip(과 이 변경 전 화면의 산출물 zip)에 담는 파일 하나의 크기 한도(MB) |

서버 기록에는 묶음이 실패하거나 파일을 뺄 때 `[artifacts] zip job <앞 8자> <단계> <몇 번째/전체> card <카드 id> <출처 종류> <읽은 바이트/크기> B <까닭 코드>` 한 줄이 남습니다(사람 · 파일 이름과 내용은 남기지 않습니다). 앞단 프록시는 응답 머리까지의 시간만 봅니다(Cloudflare 100초 · process-gpt 게이트웨이 600초). 묶음은 서버가 따로 만들고 서명 주소는 이미 만든 파일을 바로 보내므로 이 한도에 걸리지 않습니다.

## 고른 파일을 프로젝트로 — 한도

채팅 · 프로젝트에서 파일 여러 개를 골라 「새 프로젝트로」 만들거나 「프로젝트로 보내기」를 하면, 서버가 파일마다 그 사람이 열 수 있는지 확인하고 내용을 읽어 저장소에 사본을 둔 뒤 프로젝트 방에 파일 카드로 넣습니다. 비공개 파일(메일 첨부 등)은 넣지 않습니다. 파일과 함께 고른 글(AI 답 · 사람이 쓴 글)은 대화 차례대로 「고른 맥락」 Markdown 문서 하나로 들어가고, 바이트 한도 · 동시 수는 파일에만 씁니다. 사본은 한 파일씩 서버 메모리에 읽으므로, 서버 하나가 쓰는 메모리는 많아야 「파일 하나의 크기 한도 × 동시 수」(기본 50 MB × 2)입니다. 아래 값을 설치 폴더의 `.env`에 넣고 `./install.sh`를 다시 실행하면 바뀝니다(Kubernetes 는 Deployment 의 `PRO_` 이름).

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `FILE_SEND_MAX_FILES` | `PRO_FILE_SEND_MAX_FILES` | `20` | 한 번에 보낼 수 있는 고른 것의 수(파일과 글을 합쳐). 넘으면 413 too-many(「한 번에 20개까지 보낼 수 있어요」) |
| `FILE_SEND_FILE_MB` | `PRO_FILE_SEND_FILE_MB` | `50` | 파일 하나의 크기 한도(MB). 넘는 파일은 빼고 나머지를 넣으며, 화면이 뺀 수를 알립니다 |
| `FILE_SEND_TOTAL_MB` | `PRO_FILE_SEND_TOTAL_MB` | `200` | 한 번에 보내는 파일의 합계 한도(MB). 「프로젝트로 보내기」는 413 too-big 으로 아무것도 넣지 않고, 새 프로젝트의 「만들기」는 넘는 나머지를 뺍니다 |
| `FILE_SEND_AT_ONCE` | `PRO_FILE_SEND_AT_ONCE` | `2` | 서버 하나가 동시에 하는 사본 넣기 수(한 사람은 하나). 자리가 없으면 「프로젝트로 보내기」는 409 busy(「지금 파일을 보내는 사람이 많아요」), 「만들기」는 2분까지 차례를 기다립니다 |
| `FILE_SEND_PER_MIN` | `PRO_FILE_SEND_PER_MIN` | `10` | 한 사람이 1분에 「프로젝트로 보내기」를 할 수 있는 수. 넘으면 429 |

이 셈은 서버마다 따로 합니다(서버를 늘리면 서버 수만큼 동시에 할 수 있습니다). 서버 기록에는 `[file-send] to project <앞 8자>: N copied, M left out (<까닭>)` 한 줄이 남고, 파일 이름은 남기지 않습니다.

## 데이터에 묻기 — 한 번에 세는 수

데이터 화면의 물음과 저장한 통계는 업무 기록(건 · 단계)을 데이터베이스에서 바로 셉니다. 한꺼번에 많이 세면 다른 화면이 느려지므로 한 번에 도는 수를 정해 둡니다. 자리가 없으면 차례를 기다리고, 10초가 지나면 세지 않고 「다시 세기」를 보입니다. 아래 값을 설치 폴더의 `.env`에 넣고 `./install.sh`를 다시 실행하면 바뀝니다(Kubernetes 는 Deployment 의 `PRO_` 이름). 1 이상의 정수가 아니면 기본값을 씁니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `SOR_COUNT_PERSON` | `PRO_SOR_COUNT_PERSON` | `2` | 한 사람이 한 번에 세는 수 |
| `SOR_COUNT_COMPANY` | `PRO_SOR_COUNT_COMPANY` | `3` | 회사 하나가 한 번에 세는 수 |
| `SOR_COUNT_SERVER` | `PRO_SOR_COUNT_SERVER` | `4` | 서버 하나가 한 번에 세는 수. 서버의 데이터베이스 연결 10개를 다른 화면과 함께 쓰므로 그보다 작게 둡니다 |
| `SOR_COUNT_ALL` | `PRO_SOR_COUNT_ALL` | `8` | 모든 서버를 합쳐 한 번에 세는 수. 서버를 늘려도 데이터베이스는 하나이므로 함께 늘리지 않습니다 |

## 데이터에 묻기 — 글을 읽는 물음

「원인이 전기 문제인 요청은 몇 건이야?」처럼 글의 뜻을 알아야 하는 물음은 볼 수 있는 건 가운데 최근 200건까지 AI가 읽고 셉니다. 90초가 지나면 읽은 데까지만 세고 몇 건을 읽었는지 말합니다. 모델을 여러 번 부르므로 한 번에 도는 수를 따로 정합니다. 자리가 없으면 앞에 몇 개가 있는지 보이며 기다립니다. 1 이상의 수를 넣습니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `SOR_READ_PERSON` | `PRO_SOR_READ_PERSON` | `1` | 한 사람이 한 번에 읽히는 수 |
| `SOR_READ_COMPANY` | `PRO_SOR_READ_COMPANY` | `3` | 회사 하나가 한 번에 읽히는 수 |
| `SOR_READ_SERVER` | `PRO_SOR_READ_SERVER` | `6` | 서버 하나가 한 번에 읽는 수 |
| `SOR_READ_ALL` | `PRO_SOR_READ_ALL` | `30` | 모든 서버를 합쳐 한 번에 읽는 수. 모델이 견딜 수 있는 만큼으로 둡니다 |
| `SOR_READ_GRACE_MS` | `PRO_SOR_READ_GRACE_MS` | `100000` | 읽기만 하는 서버가 꺼질 때 읽던 것을 기다리는 시간(밀리초) |
| `SOR_READ_WORKER` | `PRO_SOR_READ_WORKER` | (비움) | `off` 이면 Lite 서버는 읽지 않습니다. 읽기만 하는 서버를 같은 이미지와 설정으로 `node workers/dataReads.js` 로 띄운 때만 씁니다. 띄우지 않고 끄면 물은 것이 차례만 기다립니다 |

읽은 값은 하루 뒤에 지웁니다. 물음을 지우면 읽기를 멈추고 바로 지웁니다.

## ZIP을 폴더처럼 열기 — 한도와 임시 캐시

메일 첨부 · 채팅에 올린 파일 · 공유 폴더 안의 ZIP을 누르면 내부 목록이 폴더처럼 보이고, 안의 파일을 그 자리에서 엽니다. 목록은 압축 파일의 중앙 디렉터리만 읽어 만들고, 안의 파일은 연 것 하나만 풀어 서버 임시 캐시에 둡니다. 볼 수 있는 사람은 원본(해당 메일 · 대화방 · 폴더)을 볼 수 있는 사람과 같습니다. 아래 값을 설치 폴더의 `.env`에 넣고 `./install.sh`를 다시 실행하면 적용됩니다. 숫자가 아니거나 너무 작은 값은 기본값으로 처리합니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `ZIP_MAX_ARCHIVE_MB` | `PRO_ZIP_MAX_ARCHIVE_MB` | `200` | 폴더처럼 여는 압축 파일 자체의 크기 한도(MB). 초과하면 열지 않고 내려받기를 안내합니다 |
| `ZIP_MAX_ENTRIES` | `PRO_ZIP_MAX_ENTRIES` | `10000` | 압축 파일 안의 항목 수 한도. 초과하면 압축 파일 전체를 열지 않습니다 |
| `ZIP_MAX_TOTAL_MB` | `PRO_ZIP_MAX_TOTAL_MB` | `500` | 안의 항목을 모두 풀었을 때 전체 크기의 한도(MB, 중앙 디렉터리 기준). 초과하면 압축 파일 전체를 열지 않습니다 |
| `ZIP_MAX_ENTRY_MB` | `PRO_ZIP_MAX_ENTRY_MB` | `100` | 항목 하나를 풀었을 때의 크기 한도(MB). 초과한 항목은 목록에 이유와 함께 표시되며 열리지 않습니다 |
| `ZIP_MAX_RATIO` | `PRO_ZIP_MAX_RATIO` | `100` | 항목 하나의 압축 비율 한도(풀린 크기 ÷ 압축 크기, 풀린 크기가 1MB를 넘는 항목에만 적용). 초과한 항목은 열리지 않습니다 |
| `ZIP_CACHE_MINUTES` | `PRO_ZIP_CACHE_MINUTES` | `60` | 캐시에 둔 압축 파일과 풀어 둔 항목을 마지막으로 사용한 뒤 보관하는 시간(분, 최소 5). 10분마다 점검해 보관 시간이 지난 것을 지웁니다 |
| `ZIP_CACHE_MAX_MB` | `PRO_ZIP_CACHE_MAX_MB` | `1024` | 캐시 전체 크기 한도(MB). 초과하면 가장 오래 사용하지 않은 것부터 지웁니다 |
| `ZIP_CACHE_ENTRY_MB` | `PRO_ZIP_CACHE_ENTRY_MB` | `20` | 압축을 풀어 캐시에 보관하는 항목의 최대 크기(MB). 더 큰 항목은 디스크에 두지 않고 열 때마다 풀면서 보냅니다 |

- 캐시 위치는 서버 임시 폴더의 `pro-zip-cache`입니다(`PRO_ZIP_CACHE_DIR`로 변경 가능). Kubernetes 운영 환경에서는 서버의 `/tmp`가 크기 한도가 있는 emptyDir이므로 `ZIP_CACHE_MAX_MB`를 그 한도보다 충분히 작게 설정합니다.
- 이음오피스로 여는 문서(PDF · 워드 · 엑셀 등)는 비공개 저장소 버킷에 해당 항목만 사본으로 올려 10분간 유효한 서명 주소로 엽니다. 이 사본도 `ZIP_CACHE_MINUTES`가 지나면 지웁니다.
- 암호가 걸린 ZIP은 목록만 보여 주고 「암호가 걸린 압축 파일이에요」로 알립니다. 깨진 ZIP은 이유를 알리고 열지 않습니다. 압축 파일 밖을 가리키는 경로 · 절대 경로 · 링크 항목은 열지 않습니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_` 이름)로 설정합니다.

## 프로젝트 작업본(포크) 상한

프로젝트 방에서 「포크하기」를 누르면 그 사람의 작업본(프로젝트 폴더의 변형)과 하위 방이 함께 만들어집니다. 병합하거나 버리기 전까지 열려 있는 작업본의 수를 아래 값으로 제한합니다. 상한에 닿으면 「포크하기」가 까닭과 함께 거절됩니다. 숫자가 아니거나 1보다 작은 값은 기본값으로 처리합니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `FORKS_PER_PERSON` | `PRO_FORKS_PER_PERSON` | `3` | 한 사람이 한 프로젝트에서 동시에 열어 둘 수 있는 작업본 수 |
| `FORKS_PER_PROJECT` | `PRO_FORKS_PER_PROJECT` | `20` | 한 프로젝트에 동시에 열려 있을 수 있는 작업본 수 |

- 작업본 기록 테이블(`server/sql/078_project_forks.sql`)이 없으면 서버는 포크 없이 예전처럼 동작합니다. 「포크하기」와 「작업본」 막대가 보이지 않고, 포크 요청에는 `503 not_ready`로 답합니다. 테이블이 있는지는 1분마다 다시 확인합니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_` 이름)로 설정합니다.

## 스킬이 든 폴더 — 다른 스킬을 부르는지 판단하는 시간

공유 폴더에 `SKILL.md`가 들어오면 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」라고 묻습니다. 등록하려는 스킬이 다른 스킬을 부르는지는 빠른 모델(`LLM_FAST_MODEL`)이 판단합니다. 정해진 시간 안에 답이 없으면 「다른 스킬을 부르는지 확인하지 못했어요」라고 표시하며, 등록은 계속 진행할 수 있습니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `SKILL_DEPS_TIMEOUT_MS` | `PRO_SKILL_DEPS_TIMEOUT_MS` | `20000` | 판단 응답을 기다리는 시간(밀리초) |

- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_` 이름)로 설정합니다.

### 스킬의 크기 — 폴더 올리기 한도만

스킬에는 따로 정한 크기 한도가 없습니다. 폴더 · ZIP · 폴더 띠 · 내 PC 에이전트로 등록하는 스킬은 모두 폴더를 한 번 올릴 때의 한도를 따릅니다. 한도는 파일 20,000개, 총 200MB, 파일 하나당 50MB이며 `server/lib/folders/secret-shapes.json`의 `limits`에 있습니다. 새 환경 변수는 없습니다.

- 화면에서 등록하는 스킬과 내 PC 에이전트의 스킬 제안은 하나의 요청으로 전송됩니다. 그래서 설치판 nginx(`install/docker/nginx.conf`)는 `/api/` 본문을 100MB로 제한하면서도, 이 두 경로(`/api/folders/skills/import` · `/api/local-agents/tools/skills/propose`)만 200MB까지 받습니다. 앞단에 다른 프록시나 게이트웨이가 있으면 이 두 경로의 본문 한도를 200MB 이상으로 맞춥니다. 맞추지 않으면 화면에 「서버가 이 요청을 받지 않고 연결을 끊었어요 — …」가 표시됩니다.
- 「회사에 공유」한 스킬은 에이전트 서버(deepagents)의 `POST /skills/upload`로 설치합니다. 에이전트 서버는 압축한 ZIP이 `SKILL_UPLOAD_MAX_MB`(기본 100)를 넘으면 받지 않습니다. 이때 스킬은 「내 스킬」로 남고, 화면에 「에이전트 서버가 받는 스킬 크기를 넘어 회사에 공유하지 못했어요(압축해서 N MB)」가 표시됩니다. 더 큰 스킬을 회사에 공유하려면 에이전트 서버의 이 값을 늘립니다.

## GitHub 주소로 새 폴더 — 가져오기 한도

「새 폴더」에 GitHub 주소를 입력하면 해당 브랜치의 최신 커밋 하나만 git으로 받습니다(`--depth=1`, 이력 없음). 50MB를 넘는 파일은 받지 않고(부분 받기), 「가져오지 않은 것」으로 안내합니다. 한 번에 가져오는 양은 아래 값으로 제한합니다. 이 값은 업로드 한도(200MB)와 별개입니다. GitHub가 알려 주는 저장소 크기에는 전체 이력이 포함되므로, 그 크기만으로 가져오기를 거절하지는 않습니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `FOLDERS_IMPORT_MAX_MB` | `PRO_FOLDERS_IMPORT_MAX_MB` | `2048` | 한 번에 받는 크기(MB). 받는 동안 받은 크기와 남길 파일의 전체 크기를 합한 값이 이 값을 넘으면 중단합니다 |
| `FOLDERS_IMPORT_MAX_FILES` | `PRO_FOLDERS_IMPORT_MAX_FILES` | `20000` | 남겨 둘 파일 수 |
| `FOLDERS_IMPORT_TIMEOUT_S` | `PRO_FOLDERS_IMPORT_TIMEOUT_S` | `900` | 한 번 받는 데 허용되는 시간(초). 2GB를 초당 약 2.3MB로 받을 수 있는 시간입니다. 60초 동안 전송 속도가 초당 1KB보다 느리면 제한 시간 전이라도 중단합니다 |
| `FOLDERS_IMPORT_KEEP_FREE_MB` | `PRO_FOLDERS_IMPORT_KEEP_FREE_MB` | `1024` | 가져온 뒤에도 폴더 디스크에 남겨 둘 공간(MB) |
| `FOLDERS_IMPORT_KEEP_FREE_PCT` | `PRO_FOLDERS_IMPORT_KEEP_FREE_PCT` | `0` | 남겨 둘 공간을 디스크 크기에 대한 비율(%)로도 지정합니다. 두 값 중 큰 쪽을 적용합니다 |
| `FOLDERS_IMPORT_PARALLEL` | `PRO_FOLDERS_IMPORT_PARALLEL` | `2` | 서버 하나에서 동시에 진행하는 가져오기 수 |
| `FOLDERS_IMPORT` | `PRO_FOLDERS_IMPORT` | 켬 | `0`이면 GitHub 주소 입력란을 숨기고 서버에서도 가져오기를 거절합니다 |
| `TYPE_STALE_MS` | `PRO_TYPE_STALE_MS` | `600000` | 새 지식의 유형(지식 · 스킬 · 업무 키트)을 첫 내용으로 정하는 처리가 이 시간(ms, 10분)을 넘겨도 끝나지 않으면 서버가 멈춘 것으로 보고 다른 서버가 이어받습니다 |

- 가져오는 동안 폴더 디스크(`PRO_FOLDERS_ROOT`)의 공간을 남길 파일 크기의 최대 약 3배까지 사용합니다(받는 임시 저장소 + 폴더 저장소 + 폴더 파일). 완료 후에는 약 2배의 공간을 차지합니다. 임시 저장소도 같은 디스크의 `<폴더 위치>/<회사>/.imports/`에 만들며, 서버의 `/tmp`에는 저장하지 않습니다.
- 붙여 넣을 때와 받기 시작할 때 남은 공간을 확인합니다. 받는 중에 남은 공간이 남겨 둘 공간보다 적어지면 중단하고, 받은 뒤에도 남길 파일을 저장할 공간이 없으면 넣지 않습니다. 이때 「서버에 남은 저장 공간이 모자라 …」라는 안내가 나옵니다.
- 서버가 다시 시작되면서 중단된 가져오기의 임시 저장소는 서버 시작 15초 뒤와 야간 정리 시에 삭제합니다.
- 「GitHub 와 동기화」 폴더에도 같은 크기 · 시간 한도와 디스크 확인을 적용합니다. 다만 커밋을 GitHub와 동일하게 유지해야 하므로 50MB를 넘는 파일도 받습니다(소유자 확인 후에 넣습니다).
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_` 이름)로 설정합니다. 폴더 볼륨은 여러 회사가 함께 사용합니다. 볼륨에 남은 공간이 2GB를 가져오는 동안 사용하는 공간(약 6GB)에 남겨 둘 공간을 더한 크기보다 작으면, 볼륨을 늘리거나 `PRO_FOLDERS_IMPORT_MAX_MB`를 낮춥니다.

## 프로세스 패키지 — 받아 올 GitHub 저장소

관리자는 프로세스 보드의 「패키지 가져오기」에서 GitHub 저장소의 프로세스 패키지를 보고 설치합니다. 서버가 `github.com`에 https로 접속할 수 있어야 합니다. 토큰을 쓰지 않으므로 공개 저장소만 읽습니다. 외부 접속을 허용하지 않는 곳에서는 아래 값으로 끕니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `PACKAGES_REPO` | `PRO_PACKAGES_REPO` | `uengine-oss/process-gpt-packages` | 패키지를 받을 저장소(`<소유자>/<저장소>`). `0`이면 패키지를 쓰지 않습니다 |
| `PACKAGES_REF` | `PRO_PACKAGES_REF` | `main` | 읽을 브랜치. 커밋 하나에 묶으려면 커밋 해시 40자를 적습니다 |

## 프로젝트 목표 — 바깥에서 스킬 찾기

프로젝트의 「목표」에서 「바깥에서도 찾기」를 누르면 회사 밖의 스킬을 찾습니다. 프로젝트 주인이 보낼 말을 확인하고 「이 말로 찾기」를 눌렀을 때만 그 말을 `api.github.com`(저장소 검색)으로 보내고, 후보의 `SKILL.md`는 `raw.githubusercontent.com`에서 읽습니다. 외부 접속을 허용하지 않는 곳에서는 아래 값으로 끕니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `GOALS_OUTSIDE` | `PRO_GOALS_OUTSIDE` | `1` | `0`이면 「바깥에서도 찾기」를 숨기고 서버에서도 거절합니다(403). 회사 스킬 추천은 그대로 동작합니다 |

- 찾는 곳은 스킬 `project-goals`의 `rules.json`(`sources`)에 있습니다. 회사 스킬에서 다른 디렉터리를 더하는 방법은 `skills/project-goals/SKILL.md`에 있습니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_GOALS_OUTSIDE`)로 설정합니다.

## 브라우저 작업 — 「기다리는 중」 카드가 뜨는 때

브라우저 작업이 한동안 움직이지 않으면 작업 카드 아래에 「기다리는 중 · <무엇> <몇 분째>」와 「다시 시도」 · 「그만두기」가 나타납니다. 그전에도 진행 알약은 무엇을 얼마나 기다리고 있는지(「「생성 중」 사라지기를 기다리는 중 · 1:01」) 보여 주며, 작업 카드의 ×로 언제든 멈출 수 있습니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `BROWSER_STALL_MS` | `PRO_BROWSER_STALL_MS` | `600000`(10분) | 움직임이 없는 시간이 이 값(밀리초)에 도달하면 카드를 띄웁니다. 1000보다 작거나 숫자가 아닌 값은 기본값으로 처리합니다 |

- 오디오 · 슬라이드 생성처럼 오래 걸리는 일을 기다리는 동안 기다리기 한도(예: 5분)가 먼저 끝나 같은 대상을 다시 기다리면, 처음 기다리기 시작한 시점부터 시간을 이어서 셉니다. 카드에는 「「생성 중」 사라지기 (5분 더)」처럼 표시됩니다. 그사이에 페이지를 누르거나 입력하는 등 다른 동작을 하면 처음부터 다시 셉니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_BROWSER_STALL_MS`)로 설정합니다.

## 에이전트 실행 — 같은 할 일이 오래 이어질 때

에이전트 실행의 같은 할 일(「진행 상황」 패널의 진행 중인 단계)이 한동안 바뀌지 않으면, 패널의 「지금」에 「「<할 일>」 단계가 10분 넘게 이어지고 있어요」와 지난 시간, 「멈추기」가 나타나고 입력창 위 진행 알약에 호박색 점이 붙습니다. 알리기만 하고 실행은 멈추지 않습니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `TURN_STEP_NOTICE_MS` | `PRO_TURN_STEP_NOTICE_MS` | `600000`(10분) | 같은 할 일이 이 값(밀리초) 동안 진행 중이면 알립니다. 1000보다 작거나 숫자가 아닌 값은 기본값으로 처리합니다 |

- 시간은 그 할 일이 진행 중이 된 때부터 셉니다. 에이전트의 소식(브라우저 진행 · 도구 단계)이 계속 와도 처음부터 세지 않습니다. 에이전트가 할 일을 쓰지 않으면 계획의 첫 단계를 기준으로 셉니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_TURN_STEP_NOTICE_MS`)로 설정합니다.

## 브라우저 작업 — 조사한 답의 근거 카드

내장 브라우저로 웹을 조사한 답(근처 식당 추천 · 제품 비교 등)은 답 글 아래에 항목 카드(화면에서 잘라 낸 작은 사진 · 값 · 출처 링크)와 「참고 자료」(작업 중 실제로 연 페이지)를 함께 보여 줍니다. 무엇을 근거로 남길지는 브라우저 에이전트(모델)가 고르고, 서버는 사진 자르기 · 출처 · 값 대조만 합니다. 사진은 해당 답 메시지 안에만 있고 산출물 목록에는 들어가지 않습니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `BROWSER_EVIDENCE` | `PRO_BROWSER_EVIDENCE` | 켬(`1`) | `0`이면 브라우저 에이전트에게 근거 도구를 주지 않습니다. 답은 예전처럼 글만 표시되고, 조사 시간 · 모델 호출 수가 조금 줄어듭니다(같은 조사를 실제 모델로 측정한 평균: 켬 약 76초 · 호출 11번, 끔 약 55초 · 10번) |

- 서버를 변경한 뒤 시작한 작업부터 적용됩니다. 기존 답의 카드는 그대로 보입니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_BROWSER_EVIDENCE`)로 설정합니다.
## 브라우저 작업 — 결과를 대화로 넘겨줄 때

에이전트가 시작한 브라우저 작업이 에이전트의 답보다 늦게 끝나면, Lite 가 그 대화에서 에이전트 턴을 한 번 더 열어 결과를 읽고 계획의 남은 단계를 이어 가게 합니다. 사람이 그사이 그 대화에 새 말을 썼으면 넘기지 않습니다. 같은 대화에서 다른 턴이 돌고 있으면 그 턴이 끝나기를 기다렸다가 한 번 더 확인합니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `HANDBACK_BUSY_MS` | `PRO_HANDBACK_BUSY_MS` | `900000`(15분) | 다른 턴이 끝나기를 기다리는 한도(밀리초). 지나면 한 번 더 확인하고, 그때도 턴이 돌고 있으면 넘기지 않습니다 |

- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_HANDBACK_BUSY_MS`)로 설정합니다.

## 프로젝트 산출물 구글 드라이브 동기화 · 아카이브

프로젝트의 「산출물 · 원칙」 상자 머리 아래 「구글 드라이브와 동기화」를 주인이 켜면, 프로젝트 전용 폴더의 파일을 주인의 내 드라이브에 새로 만든 폴더 「Process GPT Lite · <프로젝트>」에 맞춰 둡니다. 서버에서 드라이브로 한 방향이고, 드라이브에서 고친 파일은 덮어쓰지 않습니다(주인이 「서버 판으로 덮기」를 고를 때만). Google 연결과 따로 받는 `drive.file` 권한(Lite 가 만든 파일만 — 「Drive 에 올리기 허용」)을 쓰므로 회사 관리자의 새 설정은 필요 없습니다. Google 은 `drive.file` 을 기본 연결의 YouTube 읽기와 한 동의 화면에 함께 묻지 못하게 하므로(「액세스 차단됨: 승인 오류 · 400 invalid_request」), 주인은 처음 켤 때 「Drive 에 올리기 허용」을 한 번 누릅니다. 회사 OAuth 클라이언트의 동의 화면 설정은 바꾸지 않아도 됩니다.

회사 Google Workspace 계정으로 켠 동기화에서 「오래 바뀌지 않으면 아카이브」를 허락하면, 정한 날 동안 바뀐 것이 없는 프로젝트를 미리 알린 뒤 아카이브합니다. 드라이브 사본을 크기 · MD5 로 대조한 뒤에만 아카이브하고, 유예 기간이 지나면 다시 대조한 뒤 서버 사본(전용 폴더의 저장소와 사본)을 지웁니다. 아카이브한 프로젝트의 파일은 드라이브 사본으로 열리고, 방에 말을 보내거나 「되살리기」를 누르면 드라이브 사본으로 프로젝트 폴더를 다시 채웁니다. 개인 Gmail 로 켠 동기화는 맞추기만 합니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `DRIVE_SYNC` | `PRO_DRIVE_SYNC` | `on` | `off` — 새로 켜기 · 저절로 맞추기 · 지금 동기화 · 아카이브를 하지 않습니다(503). 아카이브한 프로젝트의 열기 · 되살리기는 그대로입니다 |
| `DRIVE_SYNC_EVERY_MIN` | `PRO_DRIVE_SYNC_EVERY_MIN` | `60` | 저절로 맞추는 주기(분). `0` 이면 「지금 동기화」로만 맞춥니다. 바뀌지 않은 프로젝트는 구글에 묻지 않습니다 |
| `DRIVE_SYNC_PARALLEL` | `PRO_DRIVE_SYNC_PARALLEL` | `2` | 이 서버가 동시에 맞추는 프로젝트 수 |
| `DRIVE_SYNC_COMPANY_PARALLEL` | `PRO_DRIVE_SYNC_COMPANY_PARALLEL` | `1` | 한 회사에서 동시에 맞추는 프로젝트 수(서버가 여러 대여도). 넘으면 띠에 「차례를 기다려요」 |
| `DRIVE_SYNC_FILES_PER_RUN` | `PRO_DRIVE_SYNC_FILES_PER_RUN` | `200` | 한 차례에 드라이브에 쓰는 파일 수. 남은 것은 곧이어 다음 차례에 씁니다 |
| `DRIVE_ARCHIVE_IDLE_DAYS` | `PRO_DRIVE_ARCHIVE_IDLE_DAYS` | `30` | 이만큼 바뀐 것이 없으면 아카이브합니다. `0` 이면 저절로 아카이브하지 않습니다 |
| `DRIVE_ARCHIVE_NOTICE_DAYS` | `PRO_DRIVE_ARCHIVE_NOTICE_DAYS` | `7` | 아카이브 며칠 전에 주인에게 Home 카드 · 휴대폰 알림을 보냅니다 |
| `DRIVE_ARCHIVE_GRACE_DAYS` | `PRO_DRIVE_ARCHIVE_GRACE_DAYS` | `30` | 아카이브 뒤 서버 사본을 남겨 두는 날 |
| `DRIVE_OPENED_HOURS` | `PRO_DRIVE_OPENED_HOURS` | `24` | 아카이브한 파일을 열 때 만든 비공개 사본을 남겨 두는 시간 |
| `DRIVE_OPEN_PERSON` | `PRO_DRIVE_OPEN_PERSON` | `1` | 아카이브한 파일을 드라이브에서 받는 일을 한 사람이 동시에 몇 개까지 |
| `DRIVE_OPEN_COMPANY` | `PRO_DRIVE_OPEN_COMPANY` | `4` | 같은 일을 한 회사가 동시에 몇 개까지(서버가 여러 대여도 함께 셈). 넘으면 잠시 기다린 뒤 「잠시 뒤 다시 열어 주세요」 |
| `DRIVE_OPEN_WAIT_MS` | `PRO_DRIVE_OPEN_WAIT_MS` | `10000` | 자리를 기다리는 시간(밀리초) |
| `DRIVE_SYNC_TICK_SEC` | `PRO_DRIVE_SYNC_TICK_SEC` | `60` | 일꾼이 할 일을 보는 간격(초). `0` 이면 일꾼을 띄우지 않습니다 |
| `DRIVE_SYNC_DAILY_HOURS` | `PRO_DRIVE_SYNC_DAILY_HOURS` | `24` | 프로젝트마다 「끝났는가」 · 휴지통 · 드라이브 폴더를 보는 간격(시간) |

이 기능은 SQL `server/sql/083_drive_sync.sql` 을 적용해야 켜집니다. 적용 전에는 띠가 보이지 않고 다른 기능은 그대로입니다.

## 예약 실행의 내 계정 로그인 — 예약마다 동의

브라우저로 내 계정 사이트(내 노트 · 내 파일처럼 로그인해야 보이는 곳)에서 일하는 예약을 만들면, 채팅에 「이 예약은 내 계정으로 <사이트>에 로그인해야 해요. 예약 실행 때 로그인해도 될까요?」 카드가 붙습니다. 「허락」한 예약의 실행만 그 사이트에서 그 사람의 로그인(서버 브라우저의 프로필 · 보관함)으로 일하고, 지우기 · 보내기 · 게시 · 결제는 그때마다 승인 카드를 기다립니다. 허락은 설정 › 예약된 작업에서 보고 거둘 수 있습니다. 회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」이 「차단」이면 묻지 않고, 「묻기」이면 카드에 그 정책을 적고 허락마다 결정 원장에 한 줄을 남깁니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `SCHEDULE_LOGINS` | `PRO_SCHEDULE_LOGINS` | `consent` | `consent` — 예약마다 묻고 허락한 예약만 로그인. `off` — 이 서버의 예약 실행은 로그인하지 않습니다(묻지도 쓰지도 않음, 이 서버의 모든 회사). 채팅에서 직접 맡기는 일은 사람이 있는 작업이라 그대로 로그인합니다 |
| `SCHEDULE_LOGIN_DAYS` | `PRO_SCHEDULE_LOGIN_DAYS` | `90` | 허락의 기한(일). 지나면 그 예약의 실행은 읽기만 하고, 그 예약의 대화에 카드를 한 번 다시 붙입니다 |
| `SCHEDULE_LOGIN_MAX_DAYS` | `PRO_SCHEDULE_LOGIN_MAX_DAYS` | `365` | 허락 기한의 상한(일). `SCHEDULE_LOGIN_DAYS` 가 이보다 크면 이 값을 씁니다 |
| `SCHEDULE_APPROVAL_HOURS` | `PRO_SCHEDULE_APPROVAL_HOURS` | `12` | 허락받은 예약 실행의 승인 카드가 기다리는 시간(시간, 1~72). 답이 없으면 그 단계를 건너뛰고 알립니다 |

- 기다리는 동안 작업은 서버의 브라우저 자리를 놓지만, 사람마다의 에이전트 작업 수(`.env` 의 `BROWSER_AGENT_TASKS` — 서버 `PRO_BROWSER_AGENT_TASKS`, 기본 2)와 서버의 열린 작업 수(`BROWSER_OPEN_ALL` — `PRO_BROWSER_OPEN_ALL`, 기본 12)에는 듭니다. 같은 시각에 승인을 기다리는 예약이 많으면 기한을 줄이거나 열린 작업 상한을 늘립니다.
- 서버가 다시 시작되면 기다리던 카드는 「끊김 · 다시 하기」가 됩니다. 「다시 하기」를 누르면 그 사람이 있는 작업으로 이어 갑니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_` 이름)로 설정합니다. 기본값이 있어 따로 정하지 않아도 됩니다.

## 텔레그램 알림 — 서버가 텔레그램에 연결하지 못할 때

사용자마다 자신의 봇(BotFather 토큰)을 연결해 예약 작업 결과를 텔레그램으로 받습니다(설정 › 계정 › 연결 › 텔레그램). 봇 호출은 브라우저가 아니라 **Lite 서버가** `api.telegram.org`로 보냅니다. 따라서 서버에서 텔레그램으로 나가는 HTTPS(443) 연결이 막혀 있으면 「연결」을 누를 때 카드에 「이 서버에서 텔레그램에 연결하지 못했어요 (ETIMEDOUT … api.telegram.org)」가 표시됩니다.

| `.env` 키 | 서버 환경 변수 | 기본값 | 의미 |
|---|---|---|---|
| `TELEGRAM_API` | `PRO_TELEGRAM_API` | (비워 두면 `https://api.telegram.org`) | 텔레그램 Bot API 주소입니다. 중계를 사용할 때는 중계 주소를 넣습니다 |
| `TELEGRAM_RELAY_KEY` | `PRO_TELEGRAM_RELAY_KEY` | (비워 둠) | 중계와 공유하는 키(32자 이상, 비밀 값)입니다. 값이 있고 주소가 텔레그램 자체 주소가 아니면 모든 호출에 `X-Pgl-Relay-Key` 헤더로 담아 보냅니다. 주소가 텔레그램 자체 주소이면 키를 보내지 않고 서버 로그에 경고를 한 번 남깁니다 |

해결 방법은 두 가지입니다. 가능하면 첫 번째 방법을 우선 사용합니다.

1. **외부 연결 허용**: 서버(또는 Kubernetes 파드)에서 `api.telegram.org:443`으로 나가는 연결을 방화벽 · NAT · 프록시에서 허용합니다. 위 두 키는 비워 둡니다.
2. **중계 사용**: 텔레그램에 연결할 수 있는 곳에 `deploy/telegram-relay`의 작은 중계(Cloudflare Worker 또는 Node 프로세스)를 실행하고, `.env`에 `TELEGRAM_API=<중계의 https 주소>`와 `TELEGRAM_RELAY_KEY=<중계에 넣은 키와 같은 값>`을 넣은 뒤 `./install.sh`를 다시 실행합니다. 중계는 키가 일치하는 `POST /bot<토큰>/<메서드>`(getMe · getUpdates · sendMessage)만 텔레그램으로 전달하고, 나머지 요청은 거절합니다. 중계 실행 방법은 [`deploy/telegram-relay/README.md`](../deploy/telegram-relay/README.md)를 참고하세요.

- 연결을 확인하려면 「연결」을 눌러 봅니다. 봇을 찾으면 「@<봇> 봇을 찾았어요」가 표시됩니다. 실패하면 응답의 `detail`(카드 문구의 괄호 안)로 원인을 구분합니다.

| 카드 문구 · `detail` | 의미 |
|---|---|
| 「이 서버에서 텔레그램에 연결하지 못했어요 (`ETIMEDOUT`/`ENETUNREACH`/`ENOTFOUND` … `api.telegram.org`)」 | 서버가 텔레그램에 연결하지 못합니다 → 외부 연결을 허용하거나 중계를 사용합니다 |
| 「이 서버에서 텔레그램 중계 서버에 연결하지 못했어요 (`relay` …)」 | 서버가 중계에 연결하지 못합니다 → `TELEGRAM_API` 주소와 중계 실행 여부를 확인합니다 |
| 「텔레그램 중계 서버가 요청을 받지 않았어요 (`relay HTTP 401 bad_key` …)」 | 키가 일치하지 않습니다 → 두 곳의 키를 같은 값으로 맞춥니다. `503 no_key`이면 중계에 키가 없거나 키가 32자보다 짧습니다. `502 upstream_unreachable`이면 중계도 텔레그램에 연결하지 못합니다 |
| 「이 토큰으로는 봇을 찾지 못했어요」 | 텔레그램에 연결했지만 토큰이 잘못되었습니다 → BotFather 토큰 전체를 다시 붙여 넣습니다 |

- 봇 토큰과 중계 키는 서버 로그 · 오류 메시지 · 응답 어디에도 남기지 않습니다. 토큰은 요청 주소(`/bot<토큰>/…`)에 포함되므로 중계 앞단에는 반드시 HTTPS를 적용합니다. 중계의 요청 로그는 활성화하지 않습니다.
- Kubernetes 운영 환경에서는 같은 값을 서버 Deployment의 환경 변수(`PRO_TELEGRAM_API`, `PRO_TELEGRAM_RELAY_KEY`)로 넣고, 키는 Secret에서 읽습니다(`secretKeyRef`). 키를 변경할 때는 중계의 키와 서버의 키를 함께 변경합니다.

## 그 밖의 서버 설정 — `server/.env.example`

서버가 읽는 설정(`PRO_` 로 시작하는 환경 변수)은 모두 [`server/.env.example`](../server/.env.example)에 기본값 · 한 줄 설명과 함께 있습니다. 위 절들에 없는 값은 대부분 기본값 그대로 쓰면 됩니다. 비밀값(키 · 토큰)은 이름과 「설정 필요」만 적혀 있습니다.

- Compose 설치에서 위 절에 없는 값을 바꾸려면 이 폴더에 `docker-compose.override.yml` 을 만들고 `./install.sh` 를 다시 실행합니다. `install.sh` 는 이 폴더에서 `docker compose` 를 부르므로 이 파일을 함께 읽습니다.

  ```yaml
  services:
    server:
      environment:
        PRO_MEETING_MAX: "8"
  ```

- Kubernetes 운영 환경에서는 같은 이름을 서버 Deployment 의 환경 변수로 넣고, 비밀값은 Secret 에서 읽습니다(`secretKeyRef`).
- 서버 코드가 새 `PRO_` 값을 읽으면 `server/.env.example` 에도 적습니다. 빠지면 단위 시험 `server/test/envExample.test.js` 가 실패합니다. 이 설명서에 적은 `PRO_` 값은 `docker-compose.yml` 로도 넘겨야 하고, 그 `.env` 키는 `install/.env.example` 에 있어야 합니다(같은 시험).

## 다른 PC에서 접속

`.env`에서 `PUBLIC_URL=http://<이 PC의 IP>:18080`, `LITE_BIND=0.0.0.0`으로 바꾸고 `./install.sh`를 다시 실행합니다. 이때는 SMTP를 설정하세요. 번들 메일함(18025)은 이 PC에서만 열립니다. 인터넷에 열 때는 앞에 HTTPS 리버스 프록시를 두세요.

## 문제 해결

| 증상 | 확인 |
|---|---|
| `포트 18080 를 다른 프로그램이 쓰고 있습니다` | `./install.sh --port 28080` |
| 로그인 코드가 안 옴 | http://localhost:18025 메일함, `docker compose logs auth` |
| 채팅이 답하지 않음 | `.env`의 `LLM_*` 값, `docker compose logs deepagents` |
| 추론 모델(gpt-5 계열 이후)에서 도구 호출이 400 | `.env`에 `LLM_USE_RESPONSES_API=true`(에이전트가 Responses API를 씀) 후 `./install.sh` |
| 에이전트 도구가 멈춤 | Docker 소켓 권한(Linux: 사용자가 docker 그룹), `docker ps | grep deepagent-sandbox` |
| `DB 마이그레이션이 실패했습니다` | `docker compose logs migrate` |
| 문서가 편집기에서 빈 화면 | `docker compose logs office-host` — `fetch failed`면 `PUBLIC_URL`과 `LOOPBACK_FORWARD` |
| Windows | WSL2 안에서 설치합니다. Docker Desktop(WSL 연동)에서도 샌드박스 작업·파일 생성이 동작합니다(Windows 11 + Docker Desktop 4.55 확인) |
| 텔레그램 「연결」 시 「이 서버에서 텔레그램에 연결하지 못했어요」 · 「중계」 문구가 표시되며 실패 | 위 「텔레그램 알림」 절의 표 |
| 빌드가 메모리 부족으로 실패 | Docker 메모리를 8GB 이상으로, 다른 컨테이너를 잠시 멈춤. ArtCraft 빌드는 `.env`의 `CRAFT_JOBS`를 줄임 |

## Kubernetes(kind)

아직 제공하지 않습니다. deepagents가 호스트 Docker 소켓으로 샌드박스를 띄우는 구조라 kind 노드(containerd)에서는 그대로 돌지 않습니다. 다음 단계 설계는 `kind/README.md`를 보세요.
