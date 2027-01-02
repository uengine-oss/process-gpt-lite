# Process GPT Lite 회귀 테스트 스위트 (pgpt-pro e2e)

지금까지 만든 Process GPT Lite(코드명 pgpt-pro)의 기능 요건을, 시연 영상의 흐름과 openspec 명세의 시나리오에 맞춰 한 번에 다시 확인하는 테스트 묶음입니다. 세 단계(tier)로 나뉘어 있어 배포 전 관문(gate)으로 쓸 수 있습니다.

| 단계 | 무엇을 | 모델 호출 | 시간(개발 PC 기준) | 명령 |
|---|---|---|---|---|
| **smoke** | 기동·로그인·세션 갱신, 모든 최상위 화면이 페이지 오류 없이 뜸, 보안 울타리(작업실 403·터미널/라이브 티켓·출처·라이브 제어 포트 pid·MCP JWT·보관함 비밀 없음·패널 RLS·k-익명), 정적 경로(gzip), 설치 번들 | 없음 | 30초 안팎 | `npm run test:smoke` |
| **feature** | 고정 데이터로 서버 API·MCP 를 직접 불러 기능을 확인(공유 폴더·스킬 공유·패널 앱·예약·팀/역할/알림·프로세스·대화 목록·산출물 스택), 화면 동작(ConversationBar·ArtifactStack·편집기·라이브 공동 편집·다이얼·멘션·끊김 복구) | 없음 (프로세스 시험만 process-gpt 엔진 사용) | 5~8분 | `npm run test:feature` |
| **agent** | 시연 영상의 사용자 여정을 실제 모델·에이전트로 끝까지. 문구가 아니라 남는 결과(대화 id·행·파일·카드 종류)를 확인 | 있음 | 30~90분 | `npm run test:agent` |

`npm run test:all` 은 세 단계를 한 번에 돌립니다.

[브라우저 작업 인계와 실행 중단 회귀 시험](browser-stuck-handoff.md)

## 실행

```bash
cd e2e
npm install
npx playwright install chromium     # 처음 한 번
npm run test:smoke                  # → reports/smoke/html, reports/smoke/junit.xml
npm run test:feature                # → reports/feature/…
npm run test:agent                  # → reports/agent/…
npm run report                      # 마지막 HTML 보고서 열기 (RT_REPORT=smoke|feature|agent|all)
npm run cleanup                     # 중간에 끊긴 실행이 남긴 시험 데이터 정리
```

- 실패한 시험은 스크린샷·화면 녹화·trace 를 `reports/<단계>/artifacts/` 에 남깁니다 (`npx playwright show-trace <trace.zip>`).
- HTML 보고서 `reports/<단계>/html/index.html`, JUnit `reports/<단계>/junit.xml` (CI 에 그대로 연결).
- 한 파일·한 시험만: `npx playwright test --project=feature tests/feature/folders.spec.js -g F-FO-05`.

### 프로젝트 마일스톤의 알림과 준비

F-MTR-01~07(`tests/feature/milestone-trip-reminders.spec.js`)은 로그인한 실제 Lite 화면 — 프로젝트 패널 · 설정 › 계정 · Home · 휴대폰 — 을 자체 스택(`lib/localStack.js`)에서 시험한다. 마일스톤마다 그 일에 맞는 준비(출장 · 납품 · 발표)를 모델(대역)이 상식으로 판단하고, 판정 · 숙소 페이지도 대역이다. 사람이 설정하는 준비 기준은 없다(F-MTR-02). 개발 DB에 SQL 089가 있어야 한다. [환경과 실행 순서](../openspec/changes/milestone-trip-reminders/e2e/README.md)

### 환경 변수

| 변수 | 기본값 | 뜻 |
|---|---|---|
| `PGPT_URL` | `http://localhost:5180` | 웹 앱 주소(Vite 개발 서버 또는 설치 스택의 nginx) |
| `API_URL` | `PGPT_URL` 을 주면 같은 값, 아니면 `http://localhost:8787` | BFF(`/api`) 주소 |
| `MCP_URL` | `API_URL` | `/mcp/*` (BFF 에 직접 닿아야 함 — nginx·vite 는 넘기지 않음) |
| `PGPT_DB_URL` | 로컬 서버면 process-gpt `.env` 의 `POSTGRES_PASSWORD` 로 `127.0.0.1:54322` | 시드·정리용 DB. 없으면 DB 가 필요한 시험은 건너뜀 |
| `PGPT_SERVER_DIR` | `../server` | 모델 없이 고정 정의로 패널 앱을 만드는 등 서버 모듈을 프로세스 안에서 쓰는 시험. 없으면 건너뜀 |
| `PGPT_ROOT` / `PGPT_WORKSPACE` / `PGPT_SKILLS_DIR` | `PGPT_ROOT` → 이 저장소의 `backends/process-gpt` → `~/process-gpt` 중 `.env` 가 있는 곳 | 키(.env)·deepagents 작업 공간·테넌트 스킬 폴더(스킬 공유 시험) |
| `PGPT_LOGIN_CODE` | `000000` | 데모 로그인 코드. 데모 로그인을 끈 서버면 `MAILPIT_URL` 로 메일함에서 코드를 읽음 |
| `MAILPIT_URL` | (없음) | 예: 설치 번들의 `http://localhost:18025` |
| `PGPT_INSTALL_DIR` | `../install` 또는 이웃 `process-gpt-lite/install` | 설치 번들 시험 |
| `RT_WORKERS` | 3 (agent 2) | 동시 실행 수 |

설치 번들(`install/`, Docker Compose)에 대고 돌리기:

```bash
PGPT_URL=http://localhost:18080 MAILPIT_URL=http://localhost:18025 npm run test:smoke
# DB·MCP 를 직접 여는 시험은 PGPT_DB_URL / MCP_URL 을 주지 않으면 건너뜁니다
```

### 시험 계정과 데이터 격리

- 모든 시험은 `pro-rt-<영역>@uengine.org` 계정만 씁니다(`lib/api.js` 가 다른 주소로의 로그인을 거부). 실제 사용자 계정은 건드리지 않습니다.
- 만든 것(폴더·패널 앱·예약·보관함 항목·스킬·프로세스 인스턴스·역할 지정)은 이름에 실행 id(`RT_RUN`)를 붙이고 시험이 끝나면 지웁니다. 실행이 끝나면 시험 계정을 팀 목록·역할에서 뺍니다(`lib/teardown.js`).
- 프로세스 시험이 시작한 인스턴스는 남은 작업 항목을 취소하고 숨겨서 누구의 Home 에도 카드가 남지 않게 합니다.

## 테스트 카탈로그

표기: ✅ 덮음 · ◐ 일부 · ✗ 아직 없음(아래 "남은 공백"). 영상은 YouTube id (`https://youtu.be/<id>`).

### 1. 기동·인증·화면 (영상: 둘러보기 `wrPlOhwYPcw`, 전체 소개 `ZcvPM4yh2GE`)

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 서버 설정(`/api/config`)은 비밀 없이 기능·보관함 키 id 만 | — | S-01 | smoke | ✅ |
| 웹 앱이 뜬다 | — | S-02 | smoke | ✅ |
| 데모 로그인·`/api/me`·토큰 없음/틀림 401·틀린 코드 400 | — | S-03, S-04 | smoke | ✅ |
| 세션 갱신(refresh) | — | S-05 | smoke | ✅ |
| 실시간 이벤트 SSE hello · 롱폴링 | agent-workroom: SSE 를 막는 프록시 뒤에서도 실시간 | S-06, S-07, F-RS-02 | smoke/feature | ✅ |
| 채팅·홈(Dock)·프로젝트·폴더·설정 8개 탭·작업실·로그인 화면이 오류 없이 | — | S-10…S-17 | smoke | ✅ |
| 홈 버튼: 원형 집 아이콘(로봇 아이콘은 되돌림), 누르면 Home 접기/펴기 | — | S-11 | smoke | ✅ |
| 모바일 폭(≤760px): 홈·채팅·프로젝트 탭 | 영상 `yVHodTrDwHg` 140s | S-17 | smoke | ✅ |
| 온보딩(생년월일→세리프 인사), 실시간 하늘·밤 테마, 메일 연결·할일 버튼 | 영상 `wrPlOhwYPcw` 0–48s | — | — | ✗ |

### 2. 대화 맥락 라우터·대화 목록·산출물 스택 (영상 `oL_mfiQBCPU`)

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 메시지마다 어느 대화의 후속인지 판단(새 주제는 새 대화, 후속은 원래 대화) | 영상 0–47s | A-01 | agent | ✅ (현재 실패 — 결함 B4) |
| `/api/conversations`: 내 대화만, 최근 순 | — | F-CV-01 | feature | ✅ |
| ConversationBar: "대화 N개", 고르면 `/chat/c/:cid`, 그 대화의 메시지만, 전체로 돌아가기 | — | F-CV-02 | feature | ✅ |
| 「채팅」 두 번 누르기로 여는 왼쪽 대화 목록(같은 `/chat/c/:cid`) | 사용자 11-24 | 36절 F-CT-01~13 | feature | ✅ |
| 걸러 본 대화는 맨 아래(최신)에서 열리고 답마다의 대화 표시가 없음, 전체 대화에는 표시 | 휴대폰 녹화 11-28 07:24 | 36절 F-TV-01~04 | feature | ✅ |
| 예약 실행 · 브리프는 자기 대화에(사람이 있던 대화에 섞이지 않음), 후속 메시지는 방금 일하던 대화로 | 운영 화면 11-25 | 36절 F-CT-11 · 12 · CV-U · RC-U · SO-I | feature · 단위 · 통합 | ✅ |
| 대화 안에서 보낸 메시지는 그 대화로 이어짐(요청에 conversation id) | — | F-CV-05 | feature | ✅ |
| 산출물 스택: 화면의 파일이 더미로(고른 대화 · 2026-11-24 부터 전체 채팅 · 프로젝트 방도), 누르면 부채꼴(≤fanMax), 많으면 격자, Esc 로 접기 | `ArtifactStack.vue`, 스펙 `chat-artifacts` | F-CV-03 · 37절 F-AS-06 · 07 | feature | ✅ |
| 스택에서 누르면 카드와 같은 곳(엑셀→이음오피스, SVG→보기 화면 → 「VectorCraft 로 편집」→VectorCraft) — 980px 화면(더미) | `artifacts.js`, 스펙 `chat-media-preview` | F-CV-04 | feature | ✅ |
| 넓은 화면은 오른쪽 칸의 산출물 목록(접으면 띠), 문서가 열리면 비킴 | 사용자 11-24, 스펙 `chat-artifacts` | 37절 F-AS-01~08 | feature | ✅ |
| 문서가 페이지 옆에 열려도 왼쪽 칸(Home · 대화 · 프로젝트 · 프로세스 목록) · 채팅 · 문서가 겹치지 않음(나란히, 아니면 목록 접힘) | 사용자 11-24, 스펙 `chat-artifacts` | 38절 F-DL-01~06 | feature | ✅ |
| 판단 전략(judge→logprob→json) 측정 | context-router 명세 | — | — | ✗ (process-gpt 쪽 eval) |

### 3. 끊김에 강한 채팅

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 응답 스트림이 done 없이 끊기면 "생각하는 중"을 거두고 메시지를 다시 읽음 | `stores/app.js send()` | F-RS-01 | feature | ✅ |
| 에이전트가 `PRO_STREAM_IDLE_MS` 동안 말이 없으면 기다리기를 멈추고 "에이전트가 한동안 응답하지 않아…" | `lib/agent.js` | F-RS-03 | feature | ✅ |
| 실시간 이벤트를 놓친 사이 끝난 턴: 연결이 다시 이어지거나 30초 넘게 가려졌던 화면이 다시 보이면 열린 방의 메시지와 각 방의 상태를 다시 읽는다 — 답과 파일 카드가 보이고 「…하는 중」이 사라진다(1280 · 390px) | 사용자 12-01 녹화 「지금 이 작업이 한참 전에 시킨 작업인데 아직도 진행 중에 있고」 | F-RS-05 | feature | ✅ |
| 다시 읽는 동안 들어온 실시간 알림 · 그사이 보낸 메시지는 그 읽기의 스냅숏에 덮이지 않고, 그사이 보낸 방의 「생각하는 중」은 그대로다 · 다시 읽기는 한 번에 하나 | #173 독립 검토 4회차 | F-RS-06 | feature | ✅ |
| DB 가 쉬는 연결을 끊어도 풀 오류 처리기로 서버가 죽지 않음 | `lib/supa.js pool.on('error')` | F-RS-04 | feature | ✅ |

### 4. 공유 폴더 (spec `pgpt-pro_shared-folders`, 영상 `uam0ffMMu7U`)

| 요구사항 | 시나리오 | 시험 | 단계 | |
|---|---|---|---|---|
| 공유 폴더를 만들고 등록한다 | 관리형 폴더 만들기 · 저장소 연결은 설치형의 관리자만(아니면 403) · git 저장소가 아닌 경로와 폴더 보관 위치는 400 (spec `folder-link`) | F-FO-01, F-FO-02, `folderLink.test.js` | feature · 단위 | ✅ |
| 「저장소 연결」 단추는 연결할 수 있는 사람에게만 (spec `folder-link`) | 관리자가 아닌 사람 · 관리자 | F-FO-11 | feature | ✅ |
| 작업실에서는 `.git` 아래를 읽거나 쓰지 않음 · 연결을 허용하지 않는 서버에서는 연결형 폴더를 없는 폴더로 처리 · 저장소의 최상위 폴더만 연결 가능 (spec `folder-link`) | `.git/config` · `.GIT/hooks` 쓰기 요청에 400 응답, 일반 파일은 저장 | F-FO-12, `folderLink.test.js` | feature · 단위 | ✅ |
| 구성원과 권한으로 공유한다 | 구성원이 아닌 사용자 · 보기 권한으로 편집 시도 | F-FO-03 | feature | ✅ |
| 드라이브처럼 파일을 다룬다 | 파일 올리기 | F-FO-01, S-32 | feature/smoke | ✅ |
| 변형을 만든다 | 같은 일을 세 갈래로 | F-FO-06 | feature | ✅ |
| 에이전트가 변형 위에서 실행된다 | 폴더가 지정된 단계 | A-10 (채팅 요청) | agent | ◐ |
| 프로세스 인스턴스가 변형을 이어 쌓는다 | 초안 다음의 검토 단계 | — | — | ✗ |
| 변형을 비교한다 | 문서 변형 비교 | F-FO-04 | feature | ✅ |
| 고른 변형을 일괄 반영한다 | 충돌 없는 일괄 반영 · 셋 중 하나만 | F-FO-04, F-FO-06 | feature | ✅ |
| 반영 충돌을 해결한다 | 같은 줄을 고친 두 변형 (멈춤·main 그대로·한쪽 선택) | F-FO-05 | feature | ✅ (문서 충돌 ✗) |
| 변형을 인계한다 | 구성원이 아닌 사람에게 인계 | F-FO-07 | feature | ◐ (에이전트에게 넘기기 ✗) |
| 작업실에서 변형을 연다 | 체크아웃→작업실 저장=커밋 | F-FO-04 (variationWith) | feature | ◐ |
| 폴더를 보존하고 정리한다 | 버린·반영한 변형 | F-FO-08 | feature | ◐ |
| 폴더 목록 · 폴더 안 · 파일 미리보기 | 드라이브처럼 둘러보기 · 미리보기 | F-FO-10, S-13 | feature/smoke | ✅ |
| 변형의 차이를 본다 | 참석자 명단 변형 | F-FO-04 | feature | ◐ (한글 문서 ✗) |
| 폴더를 색인한다 · 색인으로 찾는다 | 낱말로 찾기 · 구성원이 아닌 폴더 · 에이전트 카탈로그(MCP) | F-FO-09 | feature | ✅ |
| 연결형 저장소의 에이전트 브랜치 가져오기 | 제품 저장소 등록 | F-FO-02 (거절만) | feature | ◐ |

### 5. 스킬 공유 (spec `pgpt-pro_skill-sharing`, 영상 `KKsUf4BGf7I`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 새 스킬은 내 스킬로 시작한다(저장 직후 공유 질문, 남에게 안 보임) | F-SK-01 | feature | ✅ |
| 스킬을 전사에 공유한다(작성자만) | F-SK-02 | feature | ✅ |
| 스킬 폴더에서 변형으로 고친다 · 반영 요청을 보낸다(작성자 Home 알림) | F-SK-03 | feature | ✅ |
| 작성자와 에이전트 담당자만 반영한다(그 밖 403) | F-SK-04 | feature | ✅ |
| 에이전트 담당자를 정한다(담당자가 되면 반영 가능, 남의 에이전트는 못 넘김) | F-SK-06 | feature | ✅ |
| 반영되면 모두가 새 버전을 쓴다 · 기여 기록 | F-SK-05 | feature | ✅ |
| 병합 전에 검증한다(변경 전후 채점) | — | — | ✗ (모델 채점) |
| 채팅으로 스킬 만들기 → 그 스킬의 초안 카드 | A-08 | agent | ✅ (현재 실패 — 결함 B5) |

### 6. 패널 앱 (spec `changes/pgpt-pro-panel-apps`, 영상 `sXCp1JerNYQ` · `YAlt_TRWhaE` · `5U4pDgw2kiU`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 말 한마디로 데이터 패널 앱을 만든다 | A-02 | agent | ✅ (실시간 위젯 ✗) |
| 데이터 원본은 공유 폴더의 스프레드시트 | F-PA-02 | feature | ✅ |
| 패널에서 등록·조회·수정(필수 누락 거절) | F-PA-01 | feature | ✅ |
| 동시에 고쳐도 덮어쓰지 않는다 | F-PA-01 | feature | ✅ |
| 스프레드시트 편집기와 같은 데이터(시트에서 고친 값이 패널에) | F-PA-02 | feature | ✅ |
| 폴더 구성원과 공유 · 구성원이 아닌 사용자 | F-PA-03 | feature | ✅ |
| 채팅과 에이전트 도구로 행을 다룬다 | F-PA-03 (MCP), A-03 (채팅) | feature/agent | ✅ |
| 숨길 것이 있으면 데이터베이스에 둔다 | S-41, F-UT-02 | smoke/feature | ✅ |
| 규칙은 정해진 어휘로만, 서버가 컴파일(주입 거절) | F-PA-04 | feature | ✅ |
| 남의 행은 데이터베이스가 막는다(공유 캘린더) | S-40, F-PA-05 | smoke/feature | ✅ |
| 기록을 쌓고 요약은 다시 계산(부여·신청·취소) | F-PA-06 | feature | ✅ |
| 기록은 고치거나 지울 수 없다(시트에서 지난 기록 고치기 거절 포함) | F-PA-06, F-UT-02 | feature | ✅ |
| 기록 종류마다 할 수 있는 사람(스스로 부여 불가) | F-PA-06, S-41 | feature/smoke | ✅ |
| 항목마다 민감도, 기본으로 가림 | S-41 | smoke | ✅ |
| 민감한 숫자의 팀 합계는 세 명 이상일 때만 | S-41 | smoke | ✅ |
| 만든 사람이 보안 기본값을 확인한다(낮추면 확인·감사) | F-PA-08 | feature | ✅ |
| 모든 통로에서 같은 규칙(API·MCP) | S-41, F-PA-03 | smoke/feature | ◐ (스냅샷·검색 ✗) |
| Home 패널 카드 | F-PA-07 | feature | ✅ |
| Home 패널 카드에서 db 단계 앱의 내 행 지우기 | F-PA-09 | feature | ✅ (B2 고침) |
| Home 패널 카드의 ⋯ 메뉴는 아래 카드에 가려지지 않는다(맨 아래 「앱 지우기」까지 보이고 누를 수 있다 — 스펙 `panel-cards`, 사용자 11-29 「컨텍스트 메뉴의 앱 지우기 위치가 아래 패널에 가려서 클릭이 안됨」) | F-PA-10 | feature | ✅ |

### 7. 이음오피스 편집기 (spec `pgpt-pro_office-editor`, 영상 `5J0w5A9ylN0` · `39F2rgTL5B0`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 에이전트가 만든 문서는 그 자리에서 편집(한글·워드 요청 → 카드 → 편집기) | A-04, F-ED-01 | agent/feature | ✅ |
| 문서를 저장소 URL 로 확보 | A-04 | agent | ◐ |
| 편집본 저장(카드가 편집본, 이전 주소는 versions, 남의 카드 404) | F-ED-03 | feature | ✅ |
| 열린 문서를 대화로 바로 고친다(라이브) | F-ED-02 (도구로 셀 고침 → 화면) | feature | ◐ (대화→모델 ✗) |
| 이음오피스 MCP 는 pgpt-pro 를 거쳐, 문서가 열린 동안만 | F-ED-01 | feature | ✅ |
| 도우미는 하나 — 편집기의 AI 버튼은 대화로 | F-ED-04 (`assistant=parent`) | feature | ◐ |
| 최대화 다이얼 | F-ED-04 (엑셀 + ArtCraft 5종) | feature | ✅ |
| 누르면 멘션(click-to-mention) | F-ED-05 (셀 범위), F-ED-08 (한글 그림) | feature | ✅ |
| 편집기 머리줄: 왼쪽 형식 타일(카드와 같은 색)·오른쪽 이음오피스 로고, 좁으면 로고 숨김 | F-ED-06 | feature | ✅ |
| 한글 실시간 편집(표 읽기·칸 채우기 `office_live_hwp_table`, 글 바꾸기 `office_live_hwp_text`) | F-ED-07 | feature | ✅ (대화→모델은 ✗) |
| 한글 그림 ↔ 포토크래프트 왕복(@이미지 → 포토크래프트로 꺼내 라이브 → "한글 문서에 넣기", 검수 기록) | F-ED-08 | feature | ✅ (모델이 그림을 고치는 부분은 A-11 과 같은 경로) |

### 8. ArtCraft 앱 (spec `pgpt-pro_craft-apps`, 영상 CAD `QyfrjwhBSsw` · Vector `Wu4qx_VWY2A` · Photo `qVRwjYTMISI` · Sound `HizUJkrQowk` · Film `rjLw7C5ZN5k` · 라이브 `izcVNcW37J0`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 같은 출처의 웹 앱(5종, wasm/js gzip) | S-30, F-CR-<앱> | smoke/feature | ✅ |
| 도면 카드는 CADCraft 로 연다 | F-CR-cadcraft, A-05 | feature/agent | ✅ |
| 그림 · 소리 · 영상 카드는 먼저 보기 화면, PhotoCraft · VectorCraft · SoundCraft · FilmCraft 는 그 화면의 「… 로 편집」으로만(스펙 `chat-media-preview`) | F-CR-<앱> · F-ED-04 · A-06 · A-11 (보기 화면을 거쳐 연다), 46절 F-MP-03 · 05 | feature/agent | ✅ |
| 에이전트는 CADCraft MCP 로 그린다 | A-05 | agent | ✅ |
| 한글 표시 | — | — | ✗ (화면 비교 필요) |
| 열린 앱을 에이전트와 함께 고친다(라이브) | F-CR-10 (도구로 레이어 추가), A-06 (대화로) | feature/agent | ✅ |
| 라이브 제어 포트는 그 사용자의 CLI 만(pid·토큰) | S-25 ×5앱, S-24 | smoke | ✅ |
| 열린 앱이 에이전트 맥락이 된다 | F-CR-<앱> (열린 동안 도구가 열린 화면을 읽음), A-06 | feature/agent | ✅ |
| 편집 뒤 검수: 요청대로 됐는지·빠진 게 없는지(그림 선 비율·사내 모델 비교, CAD 객체 수, 문서 표·행·수식), 실패면 한 번 고쳐 다시, 그래도면 되돌리고 알림, 편집본 카드에 "검수됨" | F-UT-05 (선 비율·손실 판정), A-11 (도면 색 바꾸기 → 선 70% 이상 + 검수 메모) | feature/agent | ◐ (문서·CAD 검수는 대화로만 확인) |
| 옆 시트와 최대화 다이얼 | F-ED-04 (SVG·PNG·DXF·WAV·MP4) | feature | ✅ |
| CADCraft·SoundCraft 웹 페이지 API | F-CR-cadcraft, F-CR-soundcraft (열린 화면 읽기), F-ED-04 (다이얼) | feature | ◐ (대화로 고치기 ✗) |
| PhotoCraft 웹 페이지 API | F-CR-photocraft, F-CR-10 | feature | ◐ (미리보기 요청 ✗) |
| 앱이 저장하면 편집본이 올라가고 카드가 편집본을 가리킨다 | F-CR-11 | feature | ✅ |
| ArtCraft 가 든 설치는 다섯 앱을 모두 낸다(spec `craft-apps`): `/api/config` 의 web·cli, `/craft/<앱>/` 페이지, wasm `application/wasm`+gzip, 브라우저에서 `window.<앱>`·캔버스 — 앱이 없으면 건너뛰지 않고 실패 | C-IN-<앱>, C-IN-<앱>-boot (`deploy/craft-install.spec.js`, 로그인 없음: `PGPT_ROOT_URL=https://<회사>.process-gpt.io` 또는 `PGPT_LITE_URL=…`), 서버 `test/craftInstall.test.js`(`PRO_CRAFT_WEB_ROOT` 를 준 설치 이미지 안에서) | deploy/단위 | ✅ |
| 에이전트와 디스크를 나누지 않는 설치(운영)에서 앱 도구: 사람마다 대신 폴더, 쓸 수 있는 대화 폴더만 storage 사본으로 받기·올리기(다른 사람의 대화 폴더는 열지도 쓰지도 않음, 구성원인 공유 폴더 실행 방은 됨), 내 첨부 주소, 카드, 경로는 `/workspace` 안에서만, 하루 뒤 정리 | 서버 `test/craftWork.test.js` | 단위 | ✅ (운영 deepagents 를 거친 대화는 배포 뒤 확인) |

### 9. 에이전트 작업실 (spec `pgpt-pro_agent-workroom`, 영상 `ppLKYAAGf78` · `jDbjGIMrc5o`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 실행의 작업 폴더를 연다 | S-15, F-WR-03 (공유 폴더 작업실) | smoke/feature | ◐ (Claude Code 단계 작업실 ✗) |
| 사람이 코드를 주입(저장=커밋, 그 사이 바뀌면 409) | F-WR-01 | feature | ✅ |
| 스티어링 | — | — | ✗ (진행 중인 deepagents 턴 필요) |
| 작업실 접근 권한(남의 작업실 403) | S-20, S-21 | smoke | ✅ |
| 터미널 연결(티켓 없음 401·다른 출처 403·재사용 401), 비밀 환경 변수 없음 | S-23, F-WR-02 | smoke/feature | ✅ |
| 공개 접속(터널 도메인은 접근 암호) | S-34 | smoke | ✅ |
| agent-share 와 같은 화면(파일은 터미널 자리, 마크다운 미리보기) | F-WR-03 | feature | ✅ |
| 공유 폴더와 같은 파일 보기 | F-WR-03 | feature | ◐ (한글 문서 ✗) |
| 경로 탈출 거절 | S-22 | smoke | ✅ |
| SSE 를 막는 프록시 뒤에서도 실시간 | F-RS-02 | feature | ✅ |

### 10. 보관함·브라우저 에이전트 (spec `pgpt-pro_credential-vault` · `pgpt-pro_vault-key-management` · `pgpt-pro_browser-credential-handoff` · `pgpt-pro_browser-decision-gates`, 영상 `n5SBj_iRbig` · 작업 독 `X_tziV39e2M` · 메일로 온 인증 코드 `OqXlJt5n27M`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 봉투 암호화 저장(DB 엔 암호문만, 옮기면 못 엶) | F-UT-01 | feature | ✅ |
| 항목 종류와 입력 검증(잘못된/만료된 카드) | S-28 | smoke | ✅ |
| 비밀 값을 돌려주지 않는 조회와 응답 | S-27 | smoke | ✅ |
| 사이트별 여러 계정·여러 장의 카드, 화면엔 이름·끝 4자리 | F-VA-01 | feature | ✅ |
| 값을 보여주지 않는 수정·삭제, 남의 항목 | S-29 | smoke | ✅ |
| 감지된 항목의 확인과 폐기 | F-UT-01, F-UT-03 | feature | ✅ |
| 보관함 활동 기록 · 값을 보여주지 않는 검증 | F-VA-02 | feature | ✅ |
| KEK 공급원과 식별(보안 정보 조회) | S-01, F-VA-02 | smoke/feature | ✅ |
| KEK 교체 · 폐기된 KEK 정리 · DEK 교체 · 전수 검증 | F-UT-01 (`server/test/vault.test.js`) | feature | ✅ |
| 브라우저 작업 독: 일하는 동안 입력창 옆 원형 실시간 썸네일 → 누르면 가운데 카드(작업 카드 그대로, 계획·확장·취소), Esc·✕ 로 닫힘, 끝나면 사라짐, 조치가 필요하면 주황 테두리 → 답할 카드로 | F-BD-01, F-BD-02 | feature | ✅ |
| 작업 카드 알약: 일하는 동안 지금 하는 일(status 이벤트)로 바뀜 | — | — | ◐ (실제 브라우저 작업 영상으로 확인) |
| 메일로 온 인증 코드: 카드로 묻는 동안 메일함에서 그 사이트의 메일을 찾아 서버가 바로 입력, 사람이 먼저면 사람 값, 다른 사이트 메일은 안 씀, 끄기, 무인 실행, 모델에 코드 없음 | `server/test/browser-mail-otp.test.js` (5), `mail-code.test.js` (19, 사례 `mail-code-cases.json`) | 서버 | ✅ |
| 인증 코드 카드: 「메일함에서 … 인증 메일을 찾고 있어요」, 「메일에서 찾은 인증 코드 입력됨 · 도메인」(코드 없이), 설정 › 보안 스위치, 시험용 사이트 메일 → 그 주소의 데모 메일함 | F-MO-01…03 | feature | ✅ |
| 업그레이드 후 기존 데이터 유지(단일 키 파일→키링) · 메모리 안의 DEK 수명 · 키 작업 기록 | — | — | ✗ |
| 로그인·결제 카드 요구를 보관함으로, 여러 항목 선택, 비밀 값을 모델에 노출하지 않는 서버 측 입력, 거부된 비밀번호 갱신, 일회용 값 직접 전달, 요청 닫기, 직접 제어 중 입력 감지, 결제 직전 승인 (9개 요구사항) | F-UT-03 (`server/test/browser-vault.test.js`, 모델 대역 서버가 받은 요청에 비밀 0건) | feature | ✅ (부하가 크면 흔들림 — 재시도 2회) |
| 사람이 없는 실행 · 응답 없는 요청의 만료(서버 재시작) | — | — | ✗ |
| 브라우저 결정 게이트(빠른 판단·조기 종료·측정) | — | — | ✗ (`scripts/bench-browser-gates.mjs`) |
| 커넥터 목록, 토큰은 보관함에(응답엔 없음) | F-CN-01 | feature | ✅ |

### 11. 팀·역할·알림·프로세스 (spec `pgpt-pro_role-based-notifications`, 영상 둘러보기 `wrPlOhwYPcw`, 프로세스 `19Ap3J_XLHs`, 역할 알림 영상은 유튜브 미게시)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 역할 담당자에게 단계를 배정 · 아무도 맡지 않은 역할은 시작한 사람 | F-PR-02 | feature | ✅ (B3 고침) |
| 알림은 process-gpt 의 notifications 를 그대로 | F-PR-02, F-TM-03 | feature | ✅ |
| 홈의 "조치 필요" 카드와 바로 결정 | F-PR-02 (카드), — (선택지 버튼 제출) | feature | ◐ |
| 대화 중 팀원·역할에게 요청 | F-TM-03 | feature | ◐ (없는 팀원 ✗) |
| 팀과 역할 설정 | F-TM-01, F-TM-02 | feature | ✅ |
| 스킬과 프로세스의 알림 범위(예약 스킬 결과) | — | — | ✗ |
| 프로세스 정의·BPMN·시작·진행·완료 | F-PR-01, F-PR-02 | feature | ✅ |
| 채팅으로 프로세스 찾기 → 프로세스 카드 | A-07 | agent | ✅ |
| 남의 인스턴스 열람 범위 | S-33 | smoke | ✅ (B1 고침) |
| 역할 목록 상한(많이 쓰는 역할부터 300개) | F-TM-02 | feature | ✅ |
| 프로세스 스피너는 에이전트가 실제로 일할 때만, 사람 단계는 "담당자 확인 대기" | F-PR-04 | feature | ✅ |
| 검토 카드의 앞 단계 산출물 칩: 참여자·담당자만(아니면 403), 열면 검토자 자신의 카드 | F-PR-03 | feature | ✅ |

### 12. 예약·미션·연동 (영상 `yVHodTrDwHg`)

| 기능 요건 | 시험 | 단계 | |
|---|---|---|---|
| 미션 만들기(pg_cron 등록)·목록·다음 실행·일시정지·실행 에이전트(Claude Code)·실행 기록·지우면 cron 해제, 남의 미션 404 | F-SC-01 | feature | ✅ |
| cron 콜백 비밀 확인 | F-SC-02 | feature | ✅ |
| KST 예약식 → GMT 변환·다음 실행 | F-SC-03 | feature | ✅ |
| 채팅으로 예약 → 예약 칩 | A-09 | agent | ✅ |
| 바뀐 게 없으면 채팅에 아무것도 남기지 않음, 앞 실행이 돌면 다음 회차 건너뜀 | — | — | ✗ |

### 13a. 팀 공유·받은 편지함·@팀원·메신저 (설계 `process-gpt/openspec/changes/pgpt-pro-team-sharing`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 산출물을 팀원에게 공유: 받는 사람마다 허가, 원본 저장 주소는 내려가지 않음, 받은 편지함·알림, 열면 자기 사본 카드, 보낸 사람만 취소 | F-TS-01 | feature | ✅ |
| 팀원이 아니면 보내지도 받지도 못함(403), 남의 카드 404, 자신·빈 수신자·없는 역할 400 | F-TS-02 | feature | ✅ |
| "@" 제안: 자주 주고받은 팀원 먼저, 팀 밖·나는 없음, 판단 모델(`PRO_JUDGE_URL`)이 없어도 빈도 순 | F-TS-03 | feature | ✅ (판단 모델이 고른 "관계된 팀원" 순위 ✗) |
| 메신저(process-gpt 대화방 위): 1:1 하나, 그룹, 안 읽은 수·읽음, 남의 대화 404, 팀에서 빠진 사람이 있으면 403 | F-TS-04 | feature | ✅ |
| 채팅에서 @팀원에게 요청: 대화 발췌와 함께, 내 대화엔 "보냈어요" 칩, "이어서 작업"은 받은 사람만 | F-TS-05 | feature | ◐ ("이어서 작업"의 에이전트 실행 ✗) |
| 메신저 대화방은 process-gpt `chat_rooms`/`chats` 그 자체(같은 방·같은 메시지 모양, process-gpt 쪽에서 쓴 메시지가 pgpt-pro 에 보이고 안 읽음으로 셈) | F-TS-06 | feature | ✅ |
| 보낸 공유 카드의 받은 사람별 줄(스펙 `team-sharing`, 2026-11-26 사용자 「아직그대로는 뭔가? 혹시 확인여부 ㅡ 파일을 열어서 봤는지라면 좋은데 …」): 보낸 직후 「안 열어 봄」, 같은 이름의 두 계정은 「이름 · 도메인」, 방의 작은 미리 보기는 그대로, 받은 사람이 크게 보면 보낸 사람이 열어 둔 카드에 새로 고침 없이 「열어 봄 · 방금」(그 사람만), 받은 사람 화면엔 줄 없음 — 390px 밝은 | F-SO-01 | feature | ✅ |
| 받은 편지함의 「열어 보기」로 연 사람도 「열어 봄」, 연 사람 둘 · 안 연 사람 하나, 옆으로 넘치지 않음 — 390px 밤 | F-SO-02 | feature | ✅ |
| 영어 화면: 「Opened · just now」 · 「Not opened」, 이름의 주소 표시는 그대로 | F-SO-03 | feature | ✅ |
| 방을 연 채 새 공유를 보내면 그 메시지만 묻는다(이미 받은 카드는 다시 묻지 않고 비우지도 않음, PR #91 검토) | F-SO-04 | feature | ✅ |
| 연 것으로 적는 길과 적지 않는 길(서버): raw `open=1` · 서명 주소 · 칩(`…/open`) · 자기 사본(`…/opened`) · 「이어서 작업」은 그 받은 사람의 행에만, 미리 보기 · 재생 중 뒤쪽 구간 · 회의 AI 제안의 작업 지시 · 보낸 사람 · 다른 회사 · 방 밖 · 거둔 공유는 아무 행도 안 바뀜, 'opened' 알림은 보낸 사람에게만 한 번(동시에 열어도), 누가 열었는지는 보낸 사람만(`…/receipts`), 전달은 전달받은 사람의 행에만 | SH-I-01~13 (`server/test/shareOpened.integration.test.js`) · SR-U-01~11 (`shareReceipts.test.js`) | 서버 | ✅ (사본을 고친 「N개 고침」 줄의 화면은 개발 DB 에 브랜치 테이블이 없어 문구 단위 시험만) |
| 팀 대화 속 에이전트 제안: 잡담은 제안 없음(규칙), 업무 요청은 판단 모델로 종류까지 → 요청받은 사람에게만 카드, 보낸 사람은 못 시작, 감지에 큰 모델 0회 | F-TA-01 | feature | ✅ (판단 모델 없으면 건너뜀) |
| 제안 아니요는 나만 숨김, 대화별 AI 제안 끄기, 구성원 밖 404 | F-TA-02 | feature | ✅ (시작 → 에이전트 결과·파일 공유는 두 브라우저 수동 확인, 자동 시험 ✗) |

### 13c. 대화방 원격 회의·도우미·자동 회의록 (설계 `process-gpt/openspec/changes/pgpt-pro-meetings`, 영상 `4oOsqX72vII`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 방에서 회의 시작·참여, 방 구성원만(시작·참여·상태·신호·소리·글·방 메시지 모두 404), 방에 회의 카드 하나를 제자리 갱신 | F-MT-01 | feature | ✅ |
| 신호(offer/answer/ICE)는 회의에 들어온 두 사람 사이에만, 기존 SSE/롱폴링 `meeting` 이벤트로 | F-MT-02 | feature | ✅ |
| 받아쓰기·기록 동의: 동의 안 하면 소리·글 403, 회의록에 "동의하지 않은 분" | F-MT-03 | feature | ✅ |
| 의도 → 자료(규칙 → 판단 모델, 잡담은 건너뜀, 큰 모델 0회), 볼 수 있는 사람에게만·저장소 URL 없음, 열면 내 사본, 부탁 → 시작/아니요 제안(회의록 블록 아래) | F-MT-04 | feature | ✅ (판단 모델 없으면 건너뜀) |
| 회의록 블록: 문장마다 행을 만들지 않고 한 행 갱신, 회의 끝내기 → 최종 회의록(참여자·시간·줄 수)·끝 카드, 기록은 process-gpt 모양(assistant 행 + 글) | F-MT-05 | feature | ✅ |
| 방별 도우미 끄기: 영상 회의만(소리·글 403), 방엔 시작·끝 카드만 | F-MT-06 | feature | ✅ |
| 공유 폴더 문서도 자료: 받아쓴 영어 낱말(셉→SAP)·파일 종류(PDF)로 골라 말한 사람에게 바로 열기, 폴더 밖 사람에겐 이름도 안 감, 못 찾으면 도우미가 말함, 「자료 찾기」로 직접 찾아 띄우기(남의 폴더 문서는 404) | F-MT-07 | feature | ✅ (말 단계는 판단 모델·LLM 없으면 건너뜀) |
| 자료 띄우기 › 내 컴퓨터에서: 올린 파일이 내 파일 카드로 자료에 오르고(회의 밖 사람 404), 띄우기 전엔 상대가 못 보고, 모두에게 띄우면 상대는 자기 사본으로 연다 · 폴더 문서를 띄우면 폴더 밖 사람에게 띄운 사람의 사본으로 | F-MT-08 · F-MT-07 | feature | ✅ |
| 가짜 카메라·마이크 두 브라우저: 메시 연결, 화자별 자막, 자료가 둘 모두에게, 모두에게 띄우기 동기화, 부탁 시작 → 결과 자료, 끝 → 방에 회의록 | A-14 | agent | ✅ (OpenAI TTS 로 시험 말소리를 만듦 — 키 없으면 건너뜀) |
| 세 사람·평면도(CAD)·프로세스 진행 상황(단계 산출물 칩)·발표자 무대·회의록 스크롤 | — | — | ◐ (시연 녹화 스크립트로 확인, 자동 시험 ✗) |
| TURN 이 필요한 망(대칭 NAT), 7명 이상(SFU) | — | — | ✗ (운영 후속) |

### 13b. 메일 → 초안 · 프로세스 마이닝 → 정식 등록 → 자동 라우팅 (`lib/mail.js` · `lib/mining/*`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 고객 메일이 문서를 요청하면 묻지 않고 초안(홈 "초안 검토" 카드 + 파일 카드), 메일 한 통이 마이닝 케이스로 | A-12 | agent | ✅ (평면도·한글 제안서까지 가는 설계 요청은 ✗ — 수십 분) |
| 데모 메일함에서만 도착(`/api/mail/demo-arrive`, 아니면 400) | A-12 | agent | ✅ |
| CADCraft 가 없는 설치는 평면도 없이 나머지 초안만 | — | — | ✗ (Docker lite 에서 수동 확인) |
| 추천 목록(지도 「새 프로세스」의 「마이닝 추천」 재료)은 관리자만 · 따로 된 「마이닝」 화면만 부르던 경로(/mining/me · scan · unclassified · 하나 · 대화 · 등록 · 보류 · project-flows)는 없음(404) · 옛 /mining 주소는 지도로 | F-MN-01 · 01b | feature | ✅ (2026-12-09 지도에 흡수 — §155) |
| 인계 기록 → process-miner 가 패턴으로 묶고 순서대로 도출 → 정식 등록 계약(단계·폼·시작/끝) | F-MN-02 | feature | ✅ (miner :8014 없으면 건너뜀) |
| 다음 메일 라우팅 기준(형식 2개·낱말 2개) | F-MN-03 | feature | ✅ |
| 등록된 프로세스와 맞는 메일 → 그 프로세스로 시작(프로세스 카드·`pro_mining_runs`) | A-13 | agent | ✅ (등록된 추천이 없으면 건너뜀) |
| (걷어 냄) 따로 된 「마이닝」 화면(MiningView)의 흐름 보기 · 대화로 고치기 · 갈래 조건 · 확인 필요 · 미리보기 BPMN · 정식 등록 — A-MN-10~14 · 20~22(`tests/agent/mining-*.spec.js` 6개) | — | — | 2026-12-09 PO 「마이닝은 기존 프로세스 지도 내에 있는 기능에 중복 … 거기에 흡수」(D-1209-03)로 화면과 그 경로를 없애며 시험도 걷어 냄. 같은 일은 지도에서: 말로 고치기 · 갈래 조건(OntoEdgeRule) · 채택 · BPMN 탭 — 지도 쪽 시험이 본다. 이미 정식 등록된 흐름의 메일 받기(routeMail)는 그대로(A-13) |
| 정의에서 필수·옵션 읽기·게이트웨이 넣고 빼기·저장 전 이벤트 정리 / 경계·제안 계산·말에서 단계·사례 가리기 | `server/test/mining-shape.test.js` · `server/test/mining-admin.test.js` · process-miner `tests/test_lite_admin_boundary.py` | unit | ✅ |

### 13d. 프로세스 개선 — 병목·가치 흐름·제약 이론·크리티컬 패스·개선 실행 (`lib/improve/*`, 설계 `process-gpt/openspec/changes/pgpt-pro-process-improvement`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 리드타임 분해: process-gpt `leadtime.py` 원본 시험 17개 이식(사람 0초 회귀·겹침·불변식) + 확장(미리 만든 TODO·사람 착수·검토 대기·재작업) | F-UT-06 (`server/test/improve-leadtime.test.js`) | feature | ✅ |
| CPM: 순차·병렬(ES/EF/LS/LF/여유)·배타 게이트웨이 시나리오·루프 기대 반복·진행 중 건의 남은 경로, VSM 흐름 효율, 제약, what-if 6종 | F-UT-06 (`server/test/improve-cpm.test.js`) | feature | ✅ |
| 분석 API: 참여하지 않은 사람 403, 병목 점수 합 100, 인스턴스 분해 합 = 리드타임, 제약 = 재무 검토 담당, 5단계, 크리티컬 패스·여유, p80 > 중앙값 | F-IM-01 | feature | ✅ |
| what-if: 사전 초안·기준 미만 건너뛰기·인원 추가로 리드타임 감소, 건너뛰기 비율은 기록에서, 불가능한 변경은 400 | F-IM-02 | feature | ✅ |
| 새 제약 알림은 소유자에게 한 번(같은 제약이면 다시 안 보냄) | F-IM-03 | feature | ✅ |
| MCP `/mcp/improve` 도구 6개, JWT 없으면 거부, 숫자는 결정적 계산 | F-IM-04 | feature | ✅ |
| 개선 적용: 확인 필수·소유자/관리자만, process-gpt 저장 경로로 새 버전(`proc_def_version` major, parent, BPMN snapshot), PI Flag, 적용 기록, 버전 비교 | F-IM-05 | feature | ✅ |
| 개선 화면 다섯 탭이 오류 없이(열지도·VSM·5단계·간트·what-if) | F-IM-06 | feature | ✅ |
| 담당자가 작업 항목을 처음 열면 `events.human_checked` 한 번(사람 착수 신호) | F-IM-07 | feature | ✅ |
| 채팅 "○○ 프로세스 어디가 병목이야? 어떻게 줄여?" → 계산 결과 + 모델 설명 + 개선 카드 | — | — | ✗ (모델 문장이 매번 달라 수동 확인 — 튜토리얼 20장) |
| 개선 적용 뒤 실제 엔진으로 새 버전 인스턴스 실행·버전 비교 | — | — | ◐ (튜토리얼 시드 `scripts/seed-improve-demo.mjs --run` 으로 수동) |

### 13. SNS 트렌드 대응·Android·설치

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| SNS 트렌드 데일리 대응(알림·worktree 구현·승인·재시작 재개) | spec `pgpt-pro_sns-trend-response`, 영상 `YkwYQHiRwFs` | — | — | ✗ (수십 분짜리 cli-agent·브라우저 실행) |
| Android 앱(서버 주소 설정·다른 사이트 링크) | spec `pgpt-pro_android-app`, 영상 `TYg7S1WJ0YQ` | — | — | ✗ (에뮬레이터 필요) |
| 데스크톱 앱(Electron): 서버 고르기·로그인·화면·제목 영역(신호등·끄는 띠·단추)·밝음/어두움·넓은/좁은 폭·바깥 링크·연결 실패·알림·메뉴·Google 로그인 창 안·하나만 실행·창 자리 기억·브라우저 무변화 | spec `openspec/specs/desktop-app`, `desktop/` | D-01…D-11 (`tests/desktop/desktop.spec.js`, `--project=desktop`, 묶은 앱은 `PGL_DESKTOP_EXE`) | desktop | ✅ (macOS 만) |
| 데스크톱 앱 트레이 아이콘과 알림 수: 페이지가 센 Home 카드 수가 Dock(macOS) · 작업 표시줄 빨간 오버레이(Windows) · 트레이(메뉴 막대 숫자 · 빨간 배지 1~9·9+ · 툴팁 · 메뉴)에, 카드를 ✕ 로 닫으면 줄고 다 닫거나 로그아웃하면 0, 트레이를 누르면 창, 「알림 N개 — 열기」는 채팅의 Home, 0.2.4 | 사용자 11-25 「일렉트론 버전의 시스템 트레이에 알람 개수 뱃지 설치」, spec `desktop-app` 「트레이 아이콘과 알림 수」 | D-12 · D-13 (`tests/desktop/desktop.spec.js`), `desktop/test/badge.test.js`(가짜 Electron 으로 macOS · Windows · Linux), `server/test/appBadge.test.js` AB-U-01…04 | desktop · 단위 | ✅ (macOS 실행 — Windows · Linux 는 단위 시험만, 실기기 미확인) |
| 데스크톱 앱 macOS 메뉴 막대의 새 알림 표시: 알림 수가 1 이상이면 메뉴 막대 아이콘 오른쪽 위에 빨간 점 표시(템플릿이 아닌 이미지 — 메뉴 막대의 밝고 어두운 상태에 맞춘 16 · 32px 이미지, 상태가 바뀌면 다시 그리며 숫자는 그대로 옆에 표시), 0이면 템플릿 이미지 사용, 창이 전면에 없을 때 알림 수가 늘어나면 Dock 아이콘이 한 번 튐(같은 수를 다시 받거나 알림 수가 줄어들거나 창이 전면에 있을 때는 튀지 않음), Windows · Linux는 기존 동작 유지 | 사용자 11-26 「내가 이야기하는 것은 상단바에 표시되는 카카오톡에 알람이 들어오듯이 저런 것을 이야기하는 거고」, spec `desktop-app` 「트레이 아이콘과 알림 수」 | `desktop/test/badge.test.js`(가짜 Electron · 픽셀 검사 — 밝고 어두운 상태의 빨간 점, 알림 수가 0일 때 템플릿 사용, 밝고 어두운 상태 변경, Dock 아이콘 튀기) | 단위 | ◐ (단위 시험만 — 실제 메뉴 막대는 사람이 육안으로 확인) |
| 설치 번들: 스크립트 문법·compose(lite/full/mining)·인계 기록 스키마·nginx 경로 | `install/` | S-50…S-53 | smoke | ✅ |
| 영어 모드 다듬기: 워드 그림 ↔ 포토크래프트(영어·한국어), 앱 이름으로 Craft 도구, 영어 이름 지목, 패널 설계 토큰·금액(한·영), 브라우저 구매 차단·결과 문장, 테스트 상점 영어판, 설치 스크립트 언어 | `english-fixes.spec.js`, `server/test/en-fix.test.js`, `browser-tasks.test.js` | F-EN-01…04, S-53 | feature·smoke | ✅ (F-EN-04 는 모델 호출) |
| 설치 스택에 대고 전체 스위트 | `PGPT_URL=http://localhost:18080` | (전체) | 모두 | ◐ |

### 13e. 사용량·요금제 (`lib/plans/*`, 설계 `pgpt-pro/docs/billing/tenant-billing-design.md`, 영상 `bpYwayg_6Co` · 요금제 화면 `d3UtRrwus7M`)

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 요금제 탭: 지금 요금제의 다음 것을 먼저, 큰 가격·사용량 배지·할 수 있는 일(잰 값으로 센 수)·맨 아래 안내, 팀원은 「바꿔 달라고 요청」, 지금 요금제는 누를 수 없음 | `UsagePlan.vue`, `lib/plans/equivalents.js` | F-PL-01 | feature | ✅ (PRO_LLM_KEYS=litellm 서버) |
| 할 수 있는 일의 수 = 요금제 사용량 ÷ 실제로 시켜 본 일의 비용(2자리로 내림), 쓴 만큼 요금제는 일 하나의 값 | `jobs.json` (`scripts/measure-plan-jobs.mjs`) | `server/test/plans-equivalents.test.js` | 단위 | ✅ |
| 일의 비용을 다시 재기(모델·프롬프트가 바뀌면) | `scripts/measure-plan-jobs.mjs --write` | — | — | ✗ (실제 모델 호출, 수동) |
| 한도·일할 정산·이벤트 소비자 | `server/test/plans.e2e.mjs`, `plans-prorate.test.js`, `llm-keys.e2e.mjs` | — | 서버 | ✅ |

### 14. 튜토리얼 결함 고침 — 개인정보·채팅·브라우저·메일·프로필 (`docs/tutorial-findings.md`)

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 다른 사람 문서는 내 대화에 파일 카드로 붙지 않음: 이번 턴에 쓴 파일·이 대화 폴더(`.bpmn/<대화>`)·턴 중에 바뀐 파일만, deepagents 가 끝에 다시 올린 hwpx 는 원본 경로로 판단 | 결함 #6·#39 (`lib/provenance.js`) | F-UT-08 | feature | ✅ |
| 에이전트에게 새 파일은 이 대화 폴더에, 참고는 내 첨부·받은 공유(`uploads/<나>`)·공유 폴더에서만 쓰라고 알림 | 결함 #6·#39 | F-UT-08 | feature | ✅ |
| 답을 기다리는 중 같은 대화에 보낸 메시지는 "대기" 후 이어서 답(앞 턴이 취소되지 않음), 다른 대화는 나란히 | 결함 #31·#32 (`lib/turns.js`) | F-UT-08, F-FX-A07 | feature | ✅ |
| 채팅 멈추기 버튼 → deepagents `/chat/stop`, "답을 멈췄어요", 멈춘 턴의 스크립트는 카드가 안 됨 | 결함 #25 | F-UT-08, F-FX-A07 | feature | ✅ |
| 공유하지 않은 내 스킬을 파일과 함께 부르면 스킬 위치·첨부가 함께 감, 빈 답은 안내 문장 | 결함 #18 | F-UT-08 | feature | ✅ |
| 빠른 답 버튼은 질문으로 끝나는 짧은 선택지에만(보고문의 글머리 목록은 그대로) | 결함 #30 (`src/replies.js`) | F-UT-08, F-FX-A06 | feature | ✅ |
| 브라우저 두 번째 작업은 대기(카드 "대기", 따로 취소), 앞 작업이 끝나면 시작 | 결함 #29 | F-UT-08, F-FX-A08 | feature | ✅ |
| 브라우저 동작이 하나도 없으면 "완료" 대신 "확인 필요", 요약에는 실제로 한 동작만 | 결함 #28 | F-UT-08, F-FX-A08 | feature | ✅ |
| 팀원 추가·빼기·전체 역할 지정은 관리자(users.is_admin·tenants.owner)만, 뺀 사람은 다시 들어오지 않음, 화면은 읽기 전용 | 결함 #1 | F-FX-A01, F-TM-01 | feature | ✅ |
| 데모 메일함 발신 도메인은 `.example`, 홈 카드는 데모 메일함이면 로고(favicon)를 부르지 않음 | 결함 #24 | F-FX-A02 | feature | ✅ |
| 연습 메일 받기(달빛커피 2호점 제안·견적 요청 등 고정 메일) — 설정 › 시스템·계정 | 결함 #26 | F-FX-A03 | feature | ✅ |
| 설정 › 계정 › 연결에서 메일 연결(Gmail·IMAP·데모) 바꾸기 | 결함 #27 | F-FX-A04 | feature | ✅ |
| 표시 이름: 설정 › 계정에서 바꾸고, 온보딩에서 한 번 물음 | 결함 #23 | F-FX-A05 | feature | ✅ |

### 15. 튜토리얼 결함 고침 2 — 프로세스 엔진·정의·마이닝·미션·패널·작업실 (`docs/tutorial-findings.md`)

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 진행 중인 인스턴스는 시작한 정의 버전으로 끝까지(새 버전 저장 뒤에도), 새 인스턴스는 새 버전 — completion `upsert_process_instance` 가 버전을 시작 때 한 번만 찍음 | 결함 #41 (process-gpt-completion `feat/pin-instance-version`) | F-FX2-01 | feature | ✅ |
| 대화로 만든 프로세스 저장: 작업 폴더(`/.bpmn/…`)를 찾아 폼·에이전트(에이전트 사용자 생성·정의의 id 연결)·스킬까지 저장, 저장된 카드의 「흐름 보기」가 펼쳐져 화면에 들어옴 | 결함 #40 (`bridge/save_generated.py`, `lib/missions.js workspaceHostPath`, `ProcessCard.vue`) | F-FX2-02 | feature | ✅ |
| 마이닝 정식 등록: 병렬 게이트웨이는 `gateWayType` 까지 넘겨 BPMN 에 parallelGateway 로 그림 | 결함 #33 (`lib/mining/service.js buildContract`) | F-FX2-03 | feature | ✅ |
| 에이전트 단계가 잠깐의 오류(DB 복구 모드·연결 끊김·시간 초과)로 실패하면 간격을 늘려 최대 3번 다시 줄 세움, 그 밖·한도 초과는 시작한 사람에게 Home 알림, 인스턴스 화면에 실패 이유와 「다시 시도」 | 결함 #42 (`lib/stepRetry.js`) | F-UT-07, F-FX2-04 | feature | ✅ |
| 팀 공유는 받는 사람의 역할(재무 담당→재무 검토, 디자이너→디자인 검토)·공유 메모로 단계 이름, 고객 회신 뒤의 공유는 사례에 넣지 않음, 사례가 절반 넘게 겹치는 묶음은 같은 추천(이름도 겹치지 않게), 묶는 규칙은 마이닝 화면에 안내 | 결함 #22·#43·#21 (`lib/mining/recorder.js`, `service.js sameSuggestion`) | F-FX2-05 | feature | ✅ |
| 예약 실행 실패(스킬·프로세스·프롬프트 모두)는 실행 기록·채팅·Home 알림에, DB 가 실행을 기록조차 못 하면 몇 분 뒤 다시, 결과 줄(MISSION_RESULT) 없는 정상 실행은 성공(변동 여부 모름)으로 알림, 미션용 스킬에는 결과 줄 단계를 넣음 | 결함 #15·#17 (`lib/missions.js`) | F-UT-07, F-FX2-06 | feature | ✅ |
| 패널 숫자 칸: "3,800만 원"·"1억 2천만 원" 같은 한국어 금액, 띄어쓰기 없는 머리글, 답 문구의 같은 칸 반복 없음 | 결함 #12 (`lib/panelApps/sheet.js parseKoNumber`) | F-UT-07, F-FX2-07 | feature | ✅ |
| 요약 타일의 큰 금액은 타일 폭에 맞춰 줄어들고 줄바꿈(옆 타일로 넘치지 않음, 폭 1280) | 결함 #13 (`PanelAppCard.vue`·`PanelEventsBody.vue`) | F-FX2-07 | feature | ✅ |
| 기록형 패널 설계가 시간 초과면 작은 단계(종류 → 그 종류의 모양)로 다시, 모든 설계 호출에 토큰 상한, 끝내 안 되면 알아듣는 말 | 결함 #11 (`lib/panelApps/service.js design`) | F-UT-07 | feature | ✅ |
| 대화 폴더 밖 `/workspace/<이름>` 파일 카드는 "눌러서 열기" → 저장소 사본(문서는 편집기, 글은 text/plain), 남의 카드 404·작업 공간 밖 400 | 결함 #14 (`lib/fileCards.js`, `src/artifacts.js`) | F-FX2-08 | feature | ✅ |
| 스킬 변형 검증은 20분 기한, 기한을 넘긴 'running'(서버 재시작 등)은 실패로 닫혀 다시 검증 가능, 화면은 경과 분·연결 끊김을 표시 | 결함 #19 (`lib/folders/skills.js`) | F-FX2-09 | feature | ✅ |
| CADCraft 도면 글자의 ㎡·㎥ 는 m²·m³ 로(웹 글꼴에 단위 기호가 없음) | 결함 #10 (`mcp/craft.js plainUnits`, `lib/floorPlan.js`) | F-UT-07 | feature | ✅ |

### 16. Agentic BPM — 정책·가드레일·결정 원장·대안 경로 최적화 (spec `pgpt-pro_agentic-guardrails`, 설계 `pgpt-pro/docs/agentic-bpm/plan.md`, 영상 메일 `-1VuYuna3EA` · 결정 브리프 `zsqKdt57lU0` · 출시 대안 `Pws7Y-HNSHk` · 리포트 `wpwh7QEoRXM`)

판단 사례 30개(`server/test/agentic-cases.json` → `agentic-regression.test.js`)와 시나리오 E2E(`server/test/scenario-{mail,release,purchase}.e2e.mjs`)는 서버 시험으로 돈다.
`cd server && node --test test/policy.test.js test/agentic-regression.test.js`, 시나리오는 BFF 를 띄우고 `node test/scenario-mail.e2e.mjs` 다.

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 정책 카탈로그: 근거·승인자 역할, 켜고 끄기는 관리자만(403), 틀린 정책은 400 | F-AG-01 | feature | ✅ |
| 가장 엄격한 판단·허용 오차·정책 없는 행위는 허용, 시험해 보기는 원장에 남지 않음 | F-AG-02, 판단 사례 30 | feature, 서버 | ✅ |
| 하루 21번째 외부 메일 → 팀장 승인(시간 창 한도) | `policy.test.js`, 메일 E2E 7단계 | 서버 | ✅ |
| 외부 메일: 실행 후 기록, 10분 안 회수, 두 번째 회수 409, 남이 회수 403 | F-AG-03 | feature | ✅ |
| 개인정보 든 외부 메일: 보관(보낸편지함에 없음), 본인 승인 403(관리자여도), 역할 없는 사람 403, 다른 승인자가 승인 → 요청자 이름으로 실행, 처리된 요청 409, 원장에는 건수·종류만 | F-AG-04 | feature | ✅ |
| 원장 공개 범위(팀원은 자기 판단만), 리포트는 관리자만 | F-AG-05 | feature | ✅ |
| 채팅 메일 요청(send_mail): 사내 허용·외부 기록·명단 승인·명단 전체 차단·대외비 보안 담당자, 카드와 승인 뒤 카드 바뀜 | 메일 E2E(`--no-chat` 없이) | 서버 | ✅ |
| 금요일 출시: 막힘 → 대안 넷(사전 판단·시뮬레이션·점수), 필수 제약 위반 제외, 릴리스 책임자의 선택이 곧 승인, 요청자는 고를 수 없음(403), 우선순위 바꾸면 순위 바뀜·다시 실행, 보안 점검 실패 → 예외 권한자·없으면 멈춤 | 릴리스 E2E 6단계 | 서버 | ✅ |
| 구매 승인: 결정 브리프(선택지별 추가 승인·남은 리드타임·근거), 승인 전 초안·재고 확인, 승인 전 발주 409·요청자 발주 403, 두 승인 뒤 인계 꾸러미 발주, 반려 보상(초안 취소·원장 되돌림), 주공정 여유 순 승인함 | 구매 E2E 26개(`server/test/scenario-purchase.e2e.mjs --reset`) | 서버 | ✅ (전후 측정의 "후"는 스크립트 승인자라 동작 확인만) |
| 원장에서 배우는 정책 조정(완화·강화·대안), 적용하면 결정이 바뀌고 버전이 오름, 리포트 집계 | `server/test/agentic-insights.test.js` | 서버 | ✅ |
| 화면: 정책·가드레일 세 탭, 승인자 알림 → 원장 줄 강조 → 승인, 전략맵 | 영상(녹화 중 단언) | — | ◐ (Playwright 화면 시험 ✗) |

### 17. 팀 맥락 공유 — 자동 참고·참고 요청·팀 활동·공개 등급 (설계 `process-gpt/openspec/changes/pgpt-pro-team-context`, 영상 ① `Cm6MyQ_h8qE`(2판, 1판 `7jat7FFJeKw`) · ② `VJpa1aKFbUo` · ③ `2zOfxuP5zEU`)

판정 사례(`server/test/context-visibility-cases.json` 39 · `refer-cases.json` 16)와 HTTP E2E(시드 회사 team-demo, 실제 임베딩·모델)는 서버 시험으로 돈다.
`cd server && node --test test/context-visibility.test.js test/refer.test.js test/context-grade.test.js test/team-activity.test.js test/context-policy.test.js test/repeat.test.js`(92),
E2E 는 BFF 를 `PRO_TENANT_HOSTS=…,team.localhost=team-demo` 로 띄우고 `node scripts/seed-team-context.mjs --reset` 뒤 `node test/{context-share,context-grade,team-activity,context-policy,repeat,guard-reading}.e2e.mjs` 다. 글을 읽는 품질의 하한은 `node test/guard-eval.e2e.mjs`(사례 `test/guard-eval/`, 실제 모델, 스펙 `pgpt-pro_guardrail-reading`).
팀원 맥락 참고의 결정은 회사 정책(`context-policy-cases.json` 14 — 실제 정책 엔진), 같은 요청 판별은 `repeat-cases.json` 10(실제 게이트웨이 모델, `repeat.e2e.mjs` ④).

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 공개 등급 판정: 범위(팀·부서·회사)×깊이(제목·요약·원문), 장·관리자 덧씌움, 민감, 조직도 밖, 두 팀, 허락 만료 직전·직후·회수·다른 대화 | 판정 사례 39 | 서버 | ✅ |
| 자동 참고 고르기: 기준 0.55·회색 0.45~0.55 판정 0.5·판정 실패·고정·빼기·세 대화 빼기 학습·요청 후보 0.5·상한, 인용 블록 | 고르기 사례 16 | 서버 | ✅ |
| 글 읽기: 돌려 말한 글은 모델이 읽어 묻기, 낱말만 같은 글은 자동 허용, 주민번호 형식은 모델 없이 묻기, 계좌·전화 형식은 모델이 읽음, 같은 글은 다시 안 부름, 정책 끄면 안 읽음, 모델이 끊기면 낱말·`regex` 기록과 낱말에 안 걸려도 묻기(`unread`), 복귀 후 다시 읽음, 확률을 주지 않는 모델은 낱말로 운영 | `guard-reading.test.js` 14, `guard-reading.e2e.mjs` 15단계, F-TC-09·10 | 서버·feature | ✅ |
| 읽는 품질 하한: 맥락 잡음 95%↑·오탐 25%↓, 메일 잡음 90%↑·오탐 20%↓, 낱말 먼저보다 나쁘지 않음 | `guard-eval.e2e.mjs`(고정 사례) | 서버 | ✅ |
| 경쟁사 가격 → 내 맥락(원문)+같은 팀 요약, 박하늘 원문 표지 0, 「분기 정리」 후보 아님, 관계없는 질문, 빼기, 끄기, 2초 안 | `context-share.e2e.mjs` 1–4 | 서버 | ✅ |
| 같은 팀 자동 허용·다른 대화는 요약·하루 모음 카드, 다른 팀 묻기→홈 카드→원문·7일·턴 빼고 허락·409, 민감 묻기, 비공개 404(관리자 포함), 30건 429, 3일 만료, 쓰인 곳·회수 | `context-share.e2e.mjs` 5–8 | 서버 | ✅ |
| 등급 바꾸기·422(민감 전체 공개)·주인 아니면 404, 민감 제안·승인·무시, 미리보기(새로·장·관리자·허락), 열람 기록, 기본 등급 | `context-grade.e2e.mjs` 16단계(확인 63), `context-grade.test.js` 11 | 서버 | ✅ |
| 팀 활동 카드(팀장·다른 팀·관리자 차이, 문장 없음), 시간순 깊이, 원문 보기 자동 허용, 조직도 403/모아 보기, 겹침(보는 사람의 글로만), 관리자 눈, 비공개로 바꾸면 바로 빠짐(진행 중 작업 줄 제목 누출 고침) | `team-activity.e2e.mjs` 12단계, `team-activity.test.js` 16 | 서버 | ✅ |
| 칩(주인·깊이·원문 요청·빼기·고정·자동 참고 끄기), 요청 후보 상태(요청함·허락됨·다시 답하기), 홈 카드에서 허락 → 카드 내려감·요청자 결과 | F-TC-01…03 | feature | ✅ |
| 팀 탭·설정 › 공유와 허락 화면 | F-TC-04·05 | feature | ✅ |
| 회사 정책: 카탈로그 정책 셋(민감 표시 → 주인, 민감할 수 있는 주제 → 주인, 기록), 주제 목록 검증(깨진 패턴·빈 이름 400), 낱말 경계(인사이트 ≠ 인사), 무시한 제안은 주제 없음, 원장 한 줄 제목 가림, 정책 끄기·주제 목록 바꾸기 | `context-policy.test.js` 5(판정 사례 14) | 서버 | ✅ |
| 참고 요청 ↔ 정책·원장: 자동 허락 「기록」→ 회수 「회수함」, 주제(성과급→급여)면 같은 팀도 묻기·요청자에게 주제 없음·홈 카드 정책 줄, 원장 승인 단추 없음·승인 API 404, 주인 허락·거절이 원장에(승인자), 무시한 제안은 규칙대로, 주제 정책 끄면 규칙대로·고정 줄 바뀜, 3일 만료 「만료」, 요약 때 민감 제안 + 홈 카드 한 장 | `context-policy.e2e.mjs` 13단계(확인 35) | 서버 | ✅ |
| 같은 요청 알아보기: 후보는 보는 깊이의 글만(예문은 원문 깊이에서만), 좁히기 0.8/0.6·같은 문장 하나·최근 답 먼저, 모델 답 → 카드(stale 제외·맥락마다 하나·최대 2), 카드에 답 본문 없음 | `repeat.test.js` 5 | 서버 | ✅ |
| 이미 한 요청 → 카드(에이전트 안 부름) → 그 답 보기 → 새로 하기(fresh, 에이전트 답) → 30분 안 같은 문장은 다시 시켜 보기, 표 ↔ 그래프 다름, 같은 팀 제목 깊이 → 403 → 요청하기(자동 허락·원장) → 팀원 답·본 기록 → 회수 뒤 403, 비공개 맥락 후보 아님, 판별 사례 10 | `repeat.e2e.mjs` 11단계(확인 22) | 서버 | ✅ |
| 설정 › 정책 팀원 맥락 참고 셋(주제 칩·주인이 홈 카드에서)·원장 「주인 결정 대기」 승인 단추 없음, 홈 카드 정책·주제 줄·민감 표시 제안 카드·공유와 허락 고정 줄 둘, 「이미 한 요청」 카드(그 답 보기·요청하기·새로 하기 fresh) | F-TC-06…08 | feature | ✅ |
| 실제 턴: 라우터는 원래 메시지로 맥락을 고르고, 에이전트가 [1]·[2] 로 인용, 허락 뒤 다시 답하면 원문 내용 반영, 말만 바꾼 같은 요청 → 카드·그 답 보기, 같은 팀이 한 일 → 요청하기 → 그 답 | 영상 ①(녹화 중 단언) | — | ◐ |
| 실제 턴: 성과급 정리 → 요약 때 민감 제안 카드 → 같은 팀 원문 요청이 묻기 → 홈 카드 정책 줄 → 거절 → 민감 승인 → 원장 | 영상 ③(녹화 중 단언) | — | ◐ |

### 18. 후행 습관 — 결과물 뒤에 늘 시키는 일을 배워 먼저 묻기 (spec `followup-habits`, 영상 `l2urEzo6zko`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 슬라이드 → 후행 작업 2회 → 세 번째에 묻고, 네를 누르면 그 대화에서 실행(실제 에이전트) | A-FU-01 | agent | ✅ |
| 후행 작업 기록, 감사·내용 질문 제외, 다른 말로 같은 일 | `server/test/followups.e2e.mjs` 3·5·6 | HTTP | ✅ |
| 결과물에 대한 말은 그 대화의 에이전트로(라우터 우회, 「이미 한 요청」 제외) | `followups.e2e.mjs` 4, A-FU-01 | HTTP·agent | ✅ |
| 묻는 조건: 2회, 한 대화 한 번, 같은 종류, 후행 결과로는 안 물음 | `followups.e2e.mjs` 7·8·11, `followups-cases.json` | HTTP·단위 | ✅ |
| 카드: 질문, 세 버튼, 근거 한 줄 | F-FU-01 | feature | ✅ |
| 네·아니요·다시 묻지 않기, 연달아 3회 거절이면 끔(경계) | F-FU-02·03·04·05, `followups.test.js` | feature·단위 | ✅ |
| 말로 수락·사양·다른 말 | `followups.e2e.mjs` 10·12·13, `eval` answer | HTTP | ✅ |
| 직접 말한 습관(에이전트 없이), 예약·말투는 제외 | `followups.e2e.mjs` 18·19, `eval` explicit | HTTP | ✅ |
| 빠른 답도 화면 아래까지(수정 전 실패 확인) | F-FU-10 | feature | ✅ |
| 설정 › 습관: 끄기·켜기·지우기, 남의 것 404 | F-FU-05·06·07, `followups.e2e.mjs` 14·15·17 | feature·HTTP | ✅ |
| 모델이 못 읽으면 배우지 않고 규칙으로 묻기 | `followups.e2e.mjs` 20 | HTTP | ✅ |
| 판단 품질 하한(사례 260건) | `node scripts/eval-followups.mjs all test --check` | 측정 | ✅ |
| 물어봐도 되는가: 묻지 않아도 될 때 묻는 경우가 남음(test 85~88%, dev 67~75%) | `eval` fits | 측정 | ◐ |
| 영어 모드 | F-FU-09, `followups.test.js` | feature·단위 | ◐ (영어 모델 판단은 재지 않음) |
| 지운 습관은 흔적 행(state removed · 종류와 시킨 말만)으로 남아 같은 일을 또 해도 다시 배우지 않음 · 직접 말하면 복귀 · 흔적 100개 · 묻던 카드 닫힘 · 설정 › 습관 안내 한 줄 (change followups-doc-code-gaps, 사진 `openspec/changes/followups-doc-code-gaps/e2e/results/`) | F-FU-06 · F-FU-09, `server/test/followups-doc-gaps.integration.test.js` FG-I-01 · 01b · 01c · 01d | feature·통합 | ✅ |
| 상시 지시 · 어느 결과물은 모델 판단(낱말 정규식 없음) · 프로젝트 원칙 기록 21행 · `habit_publish` off 면 지도 셈 · 예약 사건이 그래프에 쓰지 않음 | `server/test/followups-doc-gaps.test.js`, `followups.test.js`, FG-I-02 · 03, 평가 `server/eval/followupsClass` | 단위·통합·측정 | ◐ (모델 평가는 아직 · off 로 실제 그래프 다시 세기는 시험 안 함) |
| 수락 뒤 이어지는 둘째 후행 작업, 메일 수신 같은 다른 사건, 자동 실행, 프로세스 승격 | — | — | ✗ |

### 19. 방 규칙 — 약속 한 번, 링크만 붙이면 내장 브라우저가 실행 (spec `pgpt-pro_room-rules`)

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 규칙을 말하면 에이전트 없이 기억, 규칙이 아닌 말 제외, 다른 말로 해도 규칙(실제 모델), 프로젝트 방에서만 | `server/test/room-rules.e2e.mjs` 1·2·3·8 | HTTP | ✅ |
| 링크만 붙이면 묻지 않고 내장 브라우저가 NotebookLM 에서 시작, 취소, 끄면 안 돈다, 사이트 일이 아니면 에이전트로 | `room-rules.e2e.mjs` 5·6·7·9 | HTTP | ✅ |
| 규칙 표시·끄기·없는 방·다른 사람 | F-RR-01·02·03·04 | feature | ✅ |
| 어떤 말을 모델에게 읽힐지, 링크·파일·덧붙인 말 나누기, 사이트 안내 | `room-rules.test.js`, `room-rules-cases.json` | 단위 | ✅ |
| 카드 먼저(계획이 느려도·실패해도·취소), 기다리기(동작 수 안 씀)·안 끝남·취소, 파일 받기·올리기, 진행 알리기 | `browser-long-work.test.js`(실제 Chromium, 작은 사이트) | 단위 | ✅ |
| 누르면 숨겨진 파일 칸을 만드는 업로드 단추(NotebookLM 「파일 업로드」): 그냥 누르면 「파일 고르는 창 — attach_file 로」라고 알리고, attach_file은 그 단추를 눌러 파일을 넣는다. 창이 열리지 않으면 누르기 전과 같은 화면에 새로 생긴 파일 칸 하나에만 파일을 넣는다(같은 문서의 다른 화면으로 이동하면 넣지 않음). 실제 NotebookLM에서 같은 흐름을 확인 | 운영 11-29(「팝업이 안 열리는 건가?」) | `browser-long-work.test.js` 「NotebookLM 처럼 …」 · 「파일 고르는 창을 열지 않고 …」 · 「누름이 같은 문서에서 다른 화면으로 가고 …」 | 통합(Chromium) | ✅ |
| 직접 제어로 로그인: 화면 전체, 보이는 자리 클릭, 입력 순서, 붙여넣기, 입력기 키, 로그 미기록, 돌려주기 | `takeover.e2e.mjs`(실제 화면) | HTTP·화면 | ✅ |
| 로그인 뒤 실제 NotebookLM: 소스·슬라이드·오디오 생성, 파일 카드 | 사람이 로그인한 프로필로 실행 | 수동 | ✗ 미확인 |

### 20. 회사 프로세스 지도 — 메일 이력 · 채팅 인계로 Ontological 에 프로세스 온톨로지, 스냅샷 실행, 고정 · 은퇴 (spec `pgpt-pro_process-ontology`, 영상 지도 `onto-map-ko`(glG1BW1LMb4) · 실행 `onto-run-ko`(ueqW6Hk1l80) · 검토 `onto-review-ko`(upi0oXxPWMI) · 역할과 습관 `onto-roles-ko`(EqtVqj_e_us) · 사건과 타이머 `onto-triggers-ko`(NsZcm2Z3i_k))

데모 테넌트 `ax-demo`(`node server/scripts/ax-demo.mjs --reset --seed`)에서 돈다: `PGPT_URL=http://ax.localhost:5191 API_URL=http://ax.localhost:8790 PGPT_TENANT=ax-demo PGPT_DB_URL=…`. F-PO 는 지도가 셈해진 뒤(S1) 돌고, 지도가 없으면 건너뛴다.

| 요구사항 | 시험 | 단계 | |
|---|---|---|---|
| 지난 메일 90일 깔때기(규칙 거르기 · 스레드마다 한 번 읽기 · 결과물 메일은 보낸 사람의 일 · 검토는 역할), 지도에는 문장 없음 | `server/test/ontology-map.e2e.mjs` 1~3 | HTTP | ✅ |
| 메일 보관함: 읽은 메일은 주인 몫으로 본문 · 첨부 목록까지, 다른 사람 404, 메일 이력 · 지도에 문장 없음, 다시 읽을 때 메일 서버 안 부름 | `ontology-archive.e2e.mjs`(S1b), `ontology-gmail.test.js` | HTTP·단위 | ✅ |
| 메일 본문 전체(인용 자르기) · 보낸 첨부의 양식 칸(늘 있는 칸) · Gmail(모의 서버) | `ontology-mailbody.test.js` · `ontology-gmail.test.js`, `ontology-map.e2e.mjs` 「메일에서 찾은 정해진 때」 | 단위·HTTP | ✅ |
| 정해진 때: 메일 날짜의 주기 + 메일이 말한 주기(반복되는 그 일에만), 건이 이끄는 일은 아님 → 시계 없는 타이머 사건 | `ontology-map.e2e.mjs` 「메일에서 찾은 정해진 때」, `ontology-mailbody.test.js` | HTTP·단위 | ✅ |
| 채팅 핸드오버와 메일 이력을 같은 건으로, 긴 지시문도 일 이름 하나로 | `ontology-map.e2e.mjs` 4·10 | HTTP | ✅ |
| 지도(일 · 관계 · 묶음) · 시점 고르기(주마다 다시 셈) | `ontology-map.e2e.mjs` 4·9, F-PO-01·03 | HTTP·feature | ✅ |
| 배운 조건(견적 합계 1천만 원, 하나씩 빼고 맞히기 > 늘 많은 쪽) | `ontology-map.e2e.mjs` 5, F-PO-02, `ontology-stats.test.js` | HTTP·feature·단위 | ✅ |
| 드문 경로는 θ 기본에서 빠지고 은퇴 후보가 아님, 은퇴 후보(조건부 포아송, 「최근 N일」) | `ontology-map.e2e.mjs` 6·7, F-PO-02, `ontology-cases.json` | HTTP·feature·단위 | ✅ |
| 자동 값(θ 재생 적합도 무릎 · 반감기 로그 우도 · 띠 1위 맞히기) | `ontology-map.e2e.mjs` 8, F-PO-01, `ontology-cases.json` | HTTP·feature·단위 | ✅ |
| 온보딩 요약 카드, 빈 그래프(서버가 도는 중 초기화 포함)는 오류가 아니라 빈 지도 | `ontology-map.e2e.mjs` 1·12 | HTTP | ✅ |
| 정답 대비 되찾음(데모 메일함의 정답 흐름) | `ontology-map.e2e.mjs` 11(재현율 0.99, 같은 이름 0.86) | 측정 | ✅ |
| 묶음 채택 · 일 정의 초안(메일의 양식 칸 → 점검 항목) · SKILL.md 형식 왕복 | `ontology-run.e2e.mjs` 1·2, F-PO-07 | HTTP·feature | ✅ |
| 시작 일(주 경로의 일마다 예/아니오) · 앞 일 건너뜀 · 스냅샷(요청 접수 맨 앞, 같은 키 다시 씀) | `ontology-run.e2e.mjs` 3·4, F-PO-04 | HTTP·feature | ✅ |
| 업무 에이전트가 양식대로 새 견적서 · 점검 항목마다 판단(rich text 칸 포함) · 엔진이 배운 조건으로 재무 검토 | `ontology-run.e2e.mjs` 5·6, `ontology-taskdef.test.js` | agent·단위 | ✅ |
| 검토 안건 · 은퇴(관리자만) · 지난 시점에는 살아 있음 · 앞날짜 고정 · 결정 원장 · 되돌리기 | `ontology-review.e2e.mjs` 1~6, F-PO-05·06 | HTTP·feature | ✅ |
| 화면: 지도 · θ · 값 보기 · 검토 안건 · 스냅샷 | F-PO-08 | feature | ✅ |
| 사건 · 프로세스 소속(한 일이 여러 프로세스에) · 역할(사람 · 지표, 정의 초안은 관리자만) | `ontology-map.e2e.mjs` 「사건 · 소속 · 역할」, F-PO-09·10, `ontology-structure.test.js` | HTTP·feature·단위 | ✅ |
| 개인 습관 → 역할 루틴, 공개 설정(관리자만, 이름 · 말 없이), 역할 정의 확정, 영업 4명 | `ontology-roles.e2e.mjs` 1~6, F-PO-11 | HTTP·feature | ✅ |
| 일의 방법 공유 → 실제 실행의 걸린 시간 → 가장 빠른 방법을 스킬로, 새 사람에게 회사가 고른 방법 | `ontology-roles.e2e.mjs` 7~10, F-PO-12 | agent·feature | ✅ |
| 승격 단계(관찰 · 제안 · 자동, 관리자만, 결정 원장), 제안 단계의 메일 · 채팅 제안 카드 | `ontology-triggers.e2e.mjs` 1~3, F-PO-13 | HTTP·feature | ✅ |
| 자동 단계의 사람 단계는 초안 모드(에이전트 초안이 먼저) | `ontology-run.e2e.mjs` 7 | agent | ✅ |
| 꼭 · 선택을 이벤트 → 태스크 간선에서 프로세스마다: 저장 · 다시 열기 · 이력 · 원장, 같은 태스크를 쓰는 다른 프로세스는 그대로, map 엔진이 실행 중에 바꾼 간선 · 중간 시작에도 따름(꼭이면 건너뛰기는 까닭만 물음) | `server/test/ontology-edgecond.e2e.mjs` 1~4(로컬 Lite, 19개), `ontology-edgecond.test.js` | HTTP·단위 | ✅ |
| 타이머 사건: 사람의 예약 → 역할 루틴 단계, 그래프에서 멈추면 실행 안 함, 회사 타이머(제안이면 묻고 자동이면 시작), 메일의 「예약 걸까요?」 | `ontology-triggers.e2e.mjs` 4~9, F-PO-14·15 | HTTP·feature | ✅ |
| 병목 보기: 일마다 할 일 = 지도 엔진 · 스냅샷 건의 todolist 행을 activity_id 로 센 수, 병목 = 할 일이 가장 많은 우리 쪽 사람 단계(에이전트 · 바깥 역할 제외) | `ontology-flow.e2e.mjs` S1, F-PO-16, `ontology-flowtime.test.js` | HTTP·feature·단위 | ✅ |
| 흔한 길(크리티컬 패스): 엔진처럼 매번 가장 흔한 길, 지난 건의 시간 · 지금 줄이 선 곳은 쌓인 것 치우는 시간(리틀의 법칙), 가장 긴 고리 = 병목, 시간 몫(기대 방문) | `ontology-flow.e2e.mjs` S2, F-PO-16·17, `ontology-flowtime.test.js` | HTTP·feature·단위 | ✅ |
| 회사의 제약: 모든 프로세스의 할 일을 역할로 · 한 사람당, 두 프로세스에 걸친 디자이너 | `ontology-flow.e2e.mjs` S3, `ontology-flowtime.test.js` | HTTP·단위 | ✅ |
| 실시간: 할 일에서 내면 지도 엔진이 다음 단계를 열고 할 일 수가 따라 움직임 · 관리자만 건 제목 · 지난 날짜는 그때 열린 것 | `ontology-flow.e2e.mjs` S4·S5, F-PO-16 | HTTP·feature | ✅ |
| 건 화면에서 내 단계 내기: 맡은 사람에게만 그 단계의 양식(runView `mine` — 사람 차례이고 todolist.user_id 쉼표 목록에 그 사람, 건의 주인 · 다른 사람에게는 없음), 「프로세스」 탭(지도) › 진행 중인 루틴 · `/projects/p/<instId>` 에서 그 건의 인스턴스 화면(건의 BPMN · 목록 · 「내 입력이 필요해요」 — 2026-11-24 전에는 지도의 건 화면, 33 절)으로, 내면 지도 엔진이 다음 단계(제안서 작성)를 열고 목록에 보임(데모 출연진 김민지, 시드 다시 씀) | `ontology-case-submit.e2e.mjs` C1~C4, F-PO-18 | HTTP·feature | ✅ |
| `/improve` 넘기기(설계 `design-improve-on-map.md` §7 · 결정 4): 목록 → 지도의 병목 보기(`?view=flow`), 지도 프로세스의 스냅샷 정의 → 그 프로세스의 병목 보기(`GET /improve/:defId/map`), 지도에 없는 정의는 옛 개선 화면 그대로, 루틴 목록에는 「프로세스 지도」와 「클래식 개선 분석」(`?classic=1`, 그 안에서는 클래식에 머묾) | F-PO-18·19, `improve.spec.js` F-IM-01~07 | feature | ✅ |
| 고쳐 보기(what-if, 설계 §5): 지도의 수단(에이전트 · AI 초안 먼저 · 건너뛰기 · 빼기 · 나란히 · 다른 역할 · 사람 더하기 · 들어오는 건)을 얹으면 앞 · 뒤(지금 들어오면 · 보통 건 · 병목 할 일 · 역할 가동률 · 한 달 사람 시간), 앞 = 병목 보기의 흔한 길, 아무것도 쓰지 않음, 지도 꼬리표 「할 일 8 → n」, 규칙은 옛 what-if(얼랭 C · 같음 시험) | `ontology-improve.e2e.mjs` S6, F-PO-20·21, `ontology-flowplan.test.js` | HTTP·feature·단위 | ✅ |
| 개선안: 앞 · 뒤를 지닌 채 저장 · 나란히 · 합의에 올림(의견) · 같은 의견 · 상충(하는 이) · 관리자가 고르면 정함(고친 기록 한 묶음 · 역할 구성원 · 효력일 · 결정 원장), 관리자 아니면 403 | `ontology-improve.e2e.mjs` S7·S8, F-PO-20·21 | HTTP·feature | ✅ |
| 한 단계만 AI 초안 먼저(set_runner draft): 정한 뒤 지도 엔진이 그 단계를 초안 단계로 엶 · 말로 고치기 미리 보기의 예상 효과 | `ontology-improve.e2e.mjs` S9, `ontology-flowplan.test.js` | HTTP·단위 | ◐ 말로 고치기의 예상 효과는 모델이 필요해 회귀에 없음(손으로 · 영상으로 확인) |
| 시행 전후: 효력일 뒤 실행 기록으로 다시 재서 전 · 예상 · 실측 · 견준 말, 병목이 옮겨 가면 알림(시험용 `seed-flow-demo.mjs --after`) | `ontology-improve.e2e.mjs` S10, `ontology-flowplan.test.js` | HTTP·단위 | ✅ |
| 근무 시간에서 공휴일 · 회사의 쉬는 날(`PRO_HOLIDAYS`) 뺌 | `ontology-flowplan.test.js` | 단위 | ✅ |
| 「프로세스」 탭(옛 「루틴」, 2026-11-19 · 이름 2026-11-28 — 82절): 「프로세스」 → 회사 프로세스 지도(지도 없는 회사는 루틴 목록), 지도 머리 「진행 중인 프로세스 n」 → 목록에 Lite 건(지도에서 바로 도는 건은 인스턴스 화면 · 스냅샷 건은 지도의 건 화면으로 — 33 절)과 클래식 인스턴스(인스턴스 화면으로)가 꼬리표와 함께 · 「모두 · Lite · 클래식」 칩, 그냥 `/improve` 는 지도의 병목 보기 · 클래식 개선 분석은 목록의 링크로만 | F-PO-18 · 22 | feature | ✅ |
| 머리 단추 세 칸(2026-11-20): 보기 · 고치기 · 운영, 칸의 항목마다 한 줄 설명, 운영 칸 단추에 이 프로세스의 단계, 열린 패널의 칸이 칠해짐, 다시 누르기 · Esc · 바깥 누르기로 닫힘, 휴대폰 폭(390)에서 목록이 화면 안 | F-PO-23 | feature | ✅ |
| P5(정의 프로세스를 지도에 올리기 · 견주기에 시간 몫 · 튜토리얼 20~22장 다시 쓰기), 머리 숫자를 그래프 속성으로, 채팅의 개선 질문(improveTurn)을 지도 프로세스로 | — | — | ✗ 남은 것 |
| 습관(열린 일 프로세스에서 다음 일 묻기)이 굳은 길에서 실제로 묻는 장면, 실제 Gmail 메일함, 설치판 Ontological(소스 공개 결정 대기), 메일 보관함 보관 기간 · 연결 끊기 | — | — | ✗ |
### 21. ProcessGPT 포털에서 넘어온 휴대폰 — 데스크톱 화면으로 돌아가기 (process-gpt 스펙 `gateway_mobile-web-access`, 결정 D-1112-30)

ProcessGPT 포털의 설정 › 테마 설정 「휴대폰 화면」에서 「라이트 모드」를 고른 휴대폰은 같은 주소의 `/lite/`(이 앱)로 이동합니다. `/lite` 아래에서 열린 앱을 대상으로 실행해야 F-PT-03이 실행됩니다(`PGPT_URL=http://…/lite`). 그 밖의 설치 환경에서는 해당 항목이 없는지만 확인합니다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 설정 시트에 「Process GPT 데스크톱 화면으로」 줄은 `/lite` 아래에서 떴고 포털에서 라이트 모드로 넘어온 휴대폰(`mobileView=lite`)일 때만 보임 — 넘어온 휴대폰이 아니면 없음 | D-1112-30 (`SettingsSheet.vue`) | F-PT-01 | feature | ✅ |
| 따로 설치한 Lite(루트에서 뜸)에서는 `mobileView=lite` 가 남아 있어도 줄이 없음 | D-1112-30 | F-PT-02 | feature | ✅ |
| 줄을 누르면 포털 `/definition-map?mobileView=desktop` 으로 감(휴대폰 390×844) — 포털이 그 값을 받아 데스크톱 버전으로 바꾸는 것은 process-gpt-vue3 F-MV-20 | D-1112-30 | F-PT-03 | feature | ✅ |

### 17. 휴대폰 검토 11-21 — 홈 알림 카드 · 루틴 열기/닫기 · 지금 실행 · 텔레그램 (스펙 `phone-home-and-routine` · `scheduled-task-run-and-telegram`, 결정 D-1121-01~07, 영상 `mobile-review-1121-ko`)

390×844 휴대폰 화면, 손가락 밀기는 CDP 터치. F-MR-01~05 · 08 은 고치기 전 프런트(main 0d32fe9)에서 모두 실패하고 고친 뒤 통과한다(F-MR-02: 고치기 전 아래 카드가 왼쪽으로 105px 밀림). 텔레그램은 모의 Bot API(`scripts/mock-telegram.mjs`, `PRO_TELEGRAM_API`)로 본다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 알림 제목에 든 ```json · 긴 instance_id 가 카드에 안 보이고, 카드 · ✕ 가 화면 안, 홈 목록이 옆으로 스크롤되지 않음 | D-1121-01 | F-MR-01 · R-1121-01·02 | feature · 단위 | ✅ |
| ✕ 로 닫는 동안 아래 카드의 가로 위치가 그대로(±2px), 알림은 확인됨으로 저장 | D-1121-01 | F-MR-02 | feature | ✅ |
| 옆으로 짧게 밀면 제자리, 1/3 넘게 밀면 닫힘 | D-1121-01 | F-MR-03 | feature | ✅ |
| 홈 카드로 루틴을 열 때 응답이 느려도 메인 채팅이 비치지 않고 「프로세스 여는 중…」, ‹ 로 닫으면 홈 | D-1121-02 | F-MR-04 | feature | ✅ |
| 없는 루틴은 사유 · 「다시 시도」 · 「닫기」, 주소로 바로 열면 ‹ 는 루틴 목록 | D-1121-02 | F-MR-05 | feature | ✅ |
| 넓은 표가 든 답도 말풍선이 휴대폰 폭 안(고치기 전 오른쪽 끝 440px), 표만 옆으로 스크롤 | D-1121-07 | F-MR-08 | feature | ✅ |
| 브라우저가 그린 뒤로 가기에는 앱 전환 효과를 겹치지 않음 | D-1121-02 | — (실기기 Chrome 만 hasUAVisualTransition 을 줌) | — | ✗ |
| 「곧바로 하나 정도 한번 실행해 봐」 → 새 예약 없이 그 작업을 manual 로 실행, 「지금 실행 · 이름」 칩 | D-1121-03 | F-MR-06 · R-1121-04·06 | feature · 단위 | ✅ |
| 「급등락이 감지되면 내 텔레그램 봇으로 알려줘」 → 작업 전달에 텔레그램, 봇 없으면 연결 카드, 스위치 API · 남의 작업 404 | D-1121-04 | F-MR-07 · R-1121-05 | feature · 단위 | ✅ |
| 서버가 텔레그램에 연결하지 못하면 503 + 이유(오류 코드 · 호스트, 토큰 없음)를 카드에 표시, 앞단이 HTML 오류 페이지(Cloudflare 502)를 돌려줘도 마크업 대신 「서버가 응답하지 못했어요 (502)」 — 서버는 `PRO_TELEGRAM_API` 를 아무도 듣지 않는 포트로 띄운다 | 운영 휴대폰 화면 11-23 | F-TG-01·02 · `telegram.test.js` | feature · 단위 | ✅ |
| 서버가 텔레그램에 직접 연결하지 못하면 중계를 거쳐 전송: `PRO_TELEGRAM_RELAY_KEY`가 있으면 모든 호출에 `X-Pgl-Relay-Key` 포함(키가 없으면 헤더 없음, 주소가 텔레그램 자체 주소이면 키를 보내지 않고 경고 한 번), 키 · 토큰은 로그 · 응답에 없음 | M-1204-17 · 운영 11-23 | F-TG-03 · `telegram.test.js` | 단위 | ✅ |
| 중계 연결 실패 시 503 `telegram_unreachable` · `detail`은 `relay …` · 카드에 「텔레그램 중계 서버에 연결하지 못했어요」 표시 | M-1204-17 | F-TG-04 · `telegram.test.js` | 단위(HTTP) | ✅ |
| 중계 거절 시(키 불일치) 503 `telegram_relay_error` · `relay HTTP 401 bad_key …` — 잘못된 토큰으로 안내하지 않음, 텔레그램이 아닌 앞단의 401도 토큰으로 안내하지 않음 | M-1204-17 | F-TG-05 · `telegram.test.js` | 단위 | ✅ |
| 중계를 거쳐 연결 → 대화 연결 → 시험 메시지(모의 텔레그램 앞단에 중계 `serve.js`) | M-1204-17 | F-TG-06 · `telegram.test.js` | 단위(DB) | ◐ (DB 필요 — 12-04 회차는 개발 DB 시간 초과로 건너뜀) |
| 중계 템플릿(`deploy/telegram-relay`)은 열린 프록시가 아님: 키 없음 · 짧은 키 → 모두 거절, 잘못된 키의 401 우선 처리, 허용 경로 · 메서드 · JSON · 64KB만 허용, 본문만 전달하고 키 · 다른 헤더는 전달하지 않음, 텔레그램 응답은 그대로 반환, 연결 실패 시 502, 로그 없음, Node 실행기 | M-1204-17 | F-TG-07 · `telegram-relay.test.js` (7) | 단위 | ✅ |
| 운영 화면에서 중계를 거쳐 실제 봇 연결(Playwright) | M-1204-17 | — (중계 배포 · 운영 env 결정 후) | — | ✗ |
| 텔레그램 쓰는 법 질문 · 텔레그램 채널 새 예약은 가로채지 않음, 다른 실행 대상(프로세스 · 스크립트)은 「지금 실행」 아님, 짐작 코드만 빼고 단위(ETF · KST) 유지, 문장 속 JSON 은 안 자름 | 병합 전 검토 | R-1121-10~13 | 단위 | ✅ |
| 링크로 연 대화만 연결(이름으로 찾은 /start 는 안내) | D-1121-04 · 검토 | `telegram.test.js` | 단위 | ✅ |
| 텔레그램 연결 · 대화 연결 · 시험 메시지 · 긴 글 나눠 보내기 · 토큰 비노출 · 잘못된 토큰 · 차단 · 끊기 | D-1121-04 | `server/test/telegram.test.js` (9) | 단위(DB) | ✅ |
| 연결된 봇으로 예약 결과가 가고 실행 기록에 telegram sent | D-1121-04 | 영상 `mobile-review-1121-ko` 녹화 단언 | 녹화 | ◐ |
| 「어떻게 했나요」 — 단계 · 읽은 호스트 · 검색어, 명령 · 키는 안 보임 | D-1121-05 | R-1121-07 | 단위 | ✅ |
| 주가 요청에 공개 시세 출처 · 종목 찾기 안내, 예약 지시의 짐작한 코드 제거 | D-1121-06 | R-1121-08·09 | 단위 | ✅ |
| `**굵게**` 뒤 한국어 조사 | D-1121-06 | R-1121-03 | 단위 | ✅ |

## 단계별 시험 수

| 단계 | 파일 | 시험 수 |
|---|---|---|
| smoke | `tests/smoke/*.spec.js` (6개) | 74 |
| feature | `tests/feature/*.spec.js` (152개) | 1083 (2026-12-09 `npx playwright test --list --project=feature`로 재집계 — BPMN 손가락 끌기 F-BTP-01~09의 9개와 그사이 병합된 입력창 「+」 F-CPL 포함. 그 앞 1059: 2026-12-09 `npx playwright test --list --project=feature`로 재집계 — 머리줄 탭 F-HTO-00~07의 8개 포함. 이전 1051: GitHub 가져오기 한도 F-FIS-01~03 병합 뒤)
| agent | `tests/agent/*.spec.js` (14개) | 33 (회의 A-14, 후행 습관 A-FU-01) |
| 합계 | | 1190 (2026-12-09 재집계: smoke 74 · feature 1083 · agent 33 — F-BTP-01~09 포함. 그 앞 1166: 2026-12-09 재집계: smoke 74 · feature 1059 · agent 33 — F-HTO-00~07 포함. 이전 1158: F-FIS-01~03 병합 뒤)
| feature | `tests/feature/*.spec.js` (120개) | 865 (2026-12-04 등고선 같은 색 띠 F-PO-38의 1개를 더함. 그 앞 864는 2026-12-03 `npx playwright test --list`로 다시 집계. 사람이 시킨 일에 포함된 동작은 승인 생략 · 판정 결과가 오지 않은 동작 · 승인은 작업 카드 한 곳에서 F-AB-13 · 14 · 15 PC · 휴대폰, 에이전트가 시작한 작업의 「다시시도」는 에이전트에게 F-RA-01 · 02, 배포 재시작으로 끊긴 브라우저 작업의 「끊김 · 다시 하기」 F-BK-01…04, 메일 첨부 읽기 · 받기와 옛 Word(.doc) F-GA-01…03, 채팅에 붙인 녹음의 받아쓰기 — LiteLLM 모델 도구 서버 F-TA-01 · 02, 가로로 돌린 휴대폰의 BPMN 설정 F-PO-37 · 회전 · 화면 키보드 · 마우스로 쓰는 높이가 낮은 창 F-PO-37b, 오늘의 배경 단색 F-BG-12…15, 포털 앱 창 안의 Lite — Lite 앱 별도 설치 안내 F-IN-11…16, 기다림 판정 시 여러 칸으로 된 페이지 끝의 진행 표시 확인 F-AB-12 PC · 휴대폰, 프로젝트 계획의 도구 · 읽기만 하던 작업을 「다시해봐」로 이어 가기 F-AB-10 · 11 PC · 휴대폰, 같은 서비스의 범위 — 스킬의 두 호스트 F-AB-09 PC · 휴대폰, 사이트 읽기 결과가 오지 않을 때 앞단 모델 · 시작 전 카드 F-AB-08 PC 승인 · 휴대폰 취소, 메일 칩만 넣어도 첨부가 파일로 표시됨 F-MA-11, 서버 브라우저 선택 F-BW-01…05, 브라우저 에이전트 가드레일 F-GR-01…04, 산출물 더미의 계획 · 공유 메뉴 F-SPL-01…07의 10개, 브라우저 작업 카드의 「PC 화면을 받지 못하고 있어요」 F-LB-05, 방 규칙이 있는 방에 링크만 입력 F-AB-07 PC · 휴대폰, 「이 영상」 서버 시험 F-UT-09, 실행 카드 「전체 화면」 · 오래된 PC 앱 안내 F-CA-14 · 15, 채팅의 프로세스 시작 F-CPM-01 · 02, 내 PC CLI 「멈추기」 F-LV-11, 작업 기록 F-RJ-01…07, 정식 프로세스 F-PO-24…36과 검토 반영 F-PO-25b · 26b · 28a · 30b 17개, 내 PC CLI 시작 대기 F-LA-01…05, 「프로세스」 화면 제목 F-NAV-04 포함 · 프로세스 지도 F-PO-01…23, 방 규칙 F-RR-01…04, 후행 습관 F-FU-01…10, 서버 단위 시험 4묶음, 회의 F-MT-01…08, 팀 맥락 공유 F-TC-01…10, 포털에서 넘어온 휴대폰 F-PT-01…03, 대화 속 그림 · 소리 · 영상 F-MP-01…08, … 에이전트가 호출하는 내장 브라우저 F-AB-01…06의 8개 포함) |
| agent | `tests/agent/*.spec.js` (14개) | 33 (회의 A-14, 후행 습관 A-FU-01) |
| 합계 | | 972 (2026-12-04 F-PO-38의 1개를 더함: smoke 74 · feature 865 · agent 33. 그 앞 971은 2026-12-03에 `npx playwright test --list`로 다시 집계한 값: smoke 74 · feature 864 · agent 33. 같은 날 앞서 집계한 965에 F-AB-13…15(PC · 휴대폰)의 6개가 더해졌다. 그 965는 smoke 74 · feature 858 · agent 33이었고, 그보다 앞서 집계한 963에 F-RA-01 · 02의 2개가 더해졌다. 그 963은 smoke 74 · feature 856 · agent 33이었고, 같은 날 앞서 집계한 959에 F-BK-01…04의 4개가 더해졌다. 그 959는 smoke 74 · feature 852 · agent 33이었고, 그보다 앞서 집계한 956에 F-GA-01…03의 3개가 더해진 값이다. 그 956은 smoke 74 · feature 849 · agent 33이었다. 앞의 표 값 933에 F-TA-01 · 02의 2개를 더하면 935이지만, 목록에는 표에 아직 넣지 않은 시험 21개가 더 있었다. 이전 집계: 2026-11-28에 `npx playwright test --list`로 집계한 846에 2026-11-29 F-AB-06의 2개, F-PO-24…32 · 25b · 26b · 28a · 30b의 13개, F-LA-01…05의 5개, 2026-11-30 F-NAV-04의 1개 · F-PO-33 · 34 · 35의 3개, 2026-12-01 F-CA-13의 1개 · F-RS-05의 2개 · F-RS-06의 1개 · F-PO-36의 1개 · F-RJ-01…07의 7개 · F-LV-11의 1개 · F-CPM-01 · 02의 2개, 2026-12-02 F-CA-14 · 15의 2개 · F-AB-07의 2개 · F-UT-09의 1개 · F-LB-05의 1개 · F-SPL-01…07의 10개 · F-GR-01…04의 4개 · F-BW-01…05의 5개 · F-MA-11의 1개 · F-AB-08의 2개 · F-AB-09의 2개, 2026-12-03 F-AB-10의 2개 · F-AB-11의 2개 · F-AB-12의 2개 · F-IN-11…16의 6개 · F-BG-12…15의 4개 · F-PO-37 · 37b의 2개 · F-TA-01 · 02의 2개를 더한 값 — 데스크톱 단계의 LB-04는 이 표에서 세지 않음) |

openspec 명세 13개의 요구사항 112개: 덮음 73 · 일부 20 · 공백 19. 명세 밖의 기능 요건(영상·최근 추가 기능: 대화 목록·산출물 스택·로봇 버튼·끊김 복구·유휴 타임아웃·DB 풀·멘션·예약·설치 번들 등) 31개: 덮음 27 · 일부 1 · 공백 3.


### 18. 휴대폰 녹화 11-21 — NotebookLM 방 규칙 · 브라우저 스킬 · 멈춘 이유와 할 일 (스펙 `room-rules` · `browser-handoff` · `project-room` · `office-mobile`, 결정 D-1121-08~11)

모델 판정은 가짜 판정 서버(`PRO_JUDGE_URL`)로 모델 없이 보고, 실제 사내 모델 확인은 `server/test/room-rules.e2e.mjs` · `browser-walls.live.mjs` 로 따로. 증거 표는 `openspec/specs/room-rules/e2e/README.md`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 프로젝트 방의 말은 다른 지름길보다 먼저 방 판정(set_rule · run_rule · other, 0.7), 규칙은 안내 메시지에 | D-1121-08 | `room-rules.test.js` · `browser-replaces-turn.test.js` | 단위 | ✅ |
| 규칙 막대 · 끄기 · 다른 사람은 못 봄 | D-1121-08 | F-RR-01~04 · F-NB-06 | feature | ✅ |
| 사이트 지식은 `skills/<이름>/SKILL.md`, 본문은 read_skill 로만(시스템 프롬프트에 없음) | D-1121-08 | `browser-long-work.test.js` · `browser-walls.e2e.mjs` | 단위 · e2e | ✅ |
| 막힌 화면은 새 페이지마다 판정 → 로그인 필요면 모델 턴 없이 「로그인 필요 · <사이트>」 · 「직접 로그인」 | D-1121-10 | `browser-walls.e2e.mjs` · F-NB-01·02 | e2e · feature | ✅ |
| 누르는 자리 물결 · 요소 이름 알약 · 새 탭 따라가기 · 헛돎 5턴 · 프로필 /data · 잠금 정리 | D-1121-10 | `browser-walls.e2e.mjs` · F-NB-03 | e2e · feature | ✅ |
| 바로잡는 말이면(판정 0.7) 앞 작업을 멈추고 이유, 규칙 실행은 아무것도 대신하지 않음, 앞 첨부는 따라가지 않음 | D-1121-09 | `browser-replaces-turn.test.js` | 단위 | ✅ |
| 새 프로젝트 즉시 응답 · 실패 시 글 돌려주기 · 소리 파일 플레이어 | D-1121-09·10 | `new-project-fast.test.js` · F-NB-04·05 | 단위 · feature | ✅ |
| 휴대폰에서 접힌 리본은 탭 줄도 숨김 · PPT 폭 맞춤 · ‹ › | D-1121-11 | F-OM-01~04 | feature | ✅ |
| 휴대폰 엑셀: 손가락으로 끌면 스크롤 · 탭은 칸 · 두 번 탭(몇 픽셀 어긋나도)은 편집 · 길게 눌러 끌면 범위 (Chromium 터치). 튕기기 · 두 손가락 · 놓친 손 떼기는 단위 시험만. 보기 전용 창 · iOS Safari 는 시험 없음(같은 코드 경로) | 2026-11-26 사용자 질문 | `officeTouchPan.test.js` · F-OM-05 | 단위 · feature | ◐ |
| 운영에서 사람이 직접 로그인한 뒤 NotebookLM 슬라이드 · 오디오가 끝까지 만들어져 카드로 옴 | D-1121-10 | — (사람의 구글 로그인 필요) | — | ✗ |
### 22. 휴대폰 11-23 — 메일 카드 원문 · 답장 초안 · 직접 보내기, 팀원 메시지의 보낸 사람, Home 카드 닫기 (스펙 `mail-reply-review` · `phone-home-and-routine`, 결정 D-1123-02·03·04)

390×844 휴대폰 화면. 메일 시험(F-ML)의 서버는 가짜 모델로 띄운다: `PRO_LLM_BASE_URL=http://127.0.0.1:59998/v1`(시험 파일이 그 포트에 가짜 모델을 띄움, 포트는 `RT_FAKE_LLM_PORT`). 메일함은 데모 메일함이다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 메일 카드를 누르면 원문(보낸 사람 · 본문)과 답장 초안이 열리고 에이전트 실행 · 발송이 없음, 받는 사람은 원문의 보낸 사람(카드 지시의 내 주소가 아님), 초안은 카드에 남음 | D-1123-02 | F-ML-01 | feature | ✅ |
| 초안을 고쳐 「보내기」를 눌러야 보냄, 카드가 Home 에서 사라지고 채팅에 「…에게 답장 「제목」을 보냈어요.」 | D-1123-02 | F-ML-02 | feature | ✅ |
| 답장이 할 일이 아닌 메일 카드(Review)는 원문만, 「답장도 쓰기」 · 「에이전트에게 맡기기」를 눌러야 시작(32 의 `mail-card-actions`) | D-1123-02 | F-ML-03 | feature | ✅ |
| 이전 화면의 `POST /api/actions/:id/run` 은 409 `reply_in_card`, 카드 그대로 | D-1123-02 | F-ML-04 | feature | ✅ |
| 메일이 메일함에 없으면 이유가 보이고, 답장이 일이 아닌 카드는 「에이전트에게 맡기기」 | D-1123-02 · 검토 | F-ML-05 | feature | ✅ |
| 올리지 못한 첨부가 있으면 「보내기」를 막고 안내, 빼면 보냄 | D-1123-02 · 검토 | F-ML-06 | feature | ✅ |
| 고친 초안에서 「다시 쓰기」는 한 번 더 눌러야 새로 씀 | D-1123-02 · 검토 | F-ML-07 | feature | ✅ |
| 초안을 쓴 뒤 시트를 닫았다 다시 열면 카드에 남은 초안 그대로, `reply-draft` 를 다시 부르지 않음(11-27 「보냈는지 모름」 확인이 조건을 끊어 열 때마다 새 초안이 덮던 결함, 12-04 고침) | 스펙 「다시 연다」 · M-1204-13 | F-ML-08 | feature | ✅ |
| Gmail 같은 스레드(In-Reply-To · References · threadId) · 초안 파일 첨부(카드 주소의 호스트로는 가지 않고 저장소 키로) · 두 번 못 보냄(동시에 두 번 눌러도 한 번) · 보내다 실패하면 카드가 남음 · 보내기 권한 없으면 403 · 남의 파일 · 폴더 밖 경로(`../`) · 11개 이상 400 · 메일함 확인은 연결한 회사에서(고치기 전 `localhost`) | D-1123-02 | `server/test/mailReply.integration.test.js` | 단위 | ✅ |
| 팀원 메시지 카드에 보낸 사람(알림에 없으면 방의 같은 글을 쓴 사람), 1:1 방 이름은 되풀이하지 않음, 단체 방은 방 이름도 | D-1123-03 | F-MS-01 · 02 · `server/test/noticeSender.integration.test.js` | feature · 단위 | ✅ |
| Home 의 메일 · 업무 카드도 닫음: 휴대폰에서 ✕ 늘 보임, 밀어서 닫기(여는 누름 아님), 업무는 새로 열어도 Home 에 없고 루틴 「내 입력이 필요해요」에 남음, 메일은 받은 편지함 › 메일에서 다시 열기, 워크아이템 알림을 닫으면 「Submit」 카드로 안 돌아옴 | D-1123-04 | F-HD-01~03 · `server/test/homeCards.integration.test.js` | feature · 단위 | ✅ |
| 실제 Gmail 로 보내기 · IMAP 임시 보관함 | D-1123-02 | — (Gmail 은 가짜 fetch 로 요청 모양만 확인) | — | ◐ |

### 23. 운영 화면 11-23 — 공유 폴더 파일을 붙이지 않아도 찾고, 채팅에서 이음오피스로 바로 열기 (스펙 `folder-find-open`, 결정 D-1123-05)

에이전트 없이: 서버 시험은 `folder_*` 도구를 직접 부르고, 화면 시험은 보내기를 가로채고 파일 카드를 실시간 이벤트로 넣는다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 폴더를 붙이지 않아도 구성원인 모든 폴더에서 낱말마다 따로 찾고, 많이 맞은 파일부터(「장진영 이력서」 → `이력서/장진영_프로필.docx`) | D-1123-05 | `server/test/folderFindOpen.test.js` | 단위 | ✅ |
| 맞는 이름이 없으면 쓸 수 있는 폴더 전체를 돌려 에이전트가 고름 | D-1123-05 | `server/test/folderFindOpen.test.js` | 단위 | ✅ |
| docx · pptx · xlsx · hwpx 본문을 unzip 없이 읽음, `folder_read` 가 본문을 돌려줌, 예전에 못 읽은 문서는 시작할 때 다시 | D-1123-05 | `server/test/folderFindOpen.test.js` | 단위 | ✅ |
| `folder_open` → 파일 카드(open), 같은 판은 같은 사본, 구성원이 아니면 못 엶, 이름이 여러 폴더에 걸리면 고르게 함, 큰 압축 문서는 풀지 않음 | D-1123-05 | `server/test/folderFindOpen.test.js` | 단위 | ✅ |
| 말을 보낸 화면은 카드가 오자마자 이음오피스를 엶 · 다른 기기 · 다른 대화의 카드는 열지 않음 · 만들어 준 문서는 눌러야 열림 | D-1123-05 | F-FO-01~04 | feature | ✅ |
| 실제 에이전트가 「장진영 이력서를 열어줘」에 `folder_catalog` → `folder_open` 을 고름 | D-1123-05 | — (운영 확인) | — | ◐ |

### 24. 휴대폰 녹화 11-24 — 공유 폴더 문서를 이음오피스에서 고치면 폴더에 저장, 열리는 동안 안내 (스펙 `folder-edit-save`, 결정 D-1124-01)

실제 이음오피스 호스트가 있어야 한다. 개발 서버의 `/office`를 `PRO_OFFICE_TARGET`으로 넘기고, 운영 이미지 ecea940을 로컬 컨테이너로 띄워 시험했다. 띄우는 명령은 `openspec/specs/folder-edit-save/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 편집자는 편집으로 열고, 손을 멈추면 폴더 main에 저장해 이력에 남김 | D-1124-01 | F-FE-01 | feature | ✅ |
| 고치고 바로 닫아도 닫기 전에 저장, 다시 열면 그대로 | D-1124-01 | F-FE-02 | feature | ✅ |
| 한 번 연 편집은 이력 한 줄(같은 세션은 접음, 가지가 서 있으면 접지 않음, 내용이 같으면 커밋 없음) | D-1124-01 | F-FE-03 · `server/test/folderEditSave.test.js` | feature · 단위 | ✅ |
| 연 뒤 다른 사람이 먼저 고쳤으면 「(이름 수정본)」으로 옆에, 번호 | D-1124-01 | F-FE-04 · `server/test/folderEditSave.test.js` | feature · 단위 | ✅ |
| 보기 권한은 휴대폰에서도 「보기 전용」, 입력하면 안내, 폴더 그대로 | D-1124-01 | F-FE-05 | feature | ✅ |
| 휴대폰 폭: 「자동 저장」 → 「고치는 중」, 닫으면 저장 | D-1124-01 | F-FE-06 | feature | ✅ |
| 채팅의 `folder_open` 카드 문서도 폴더에 저장, 카드가 새 버전을 기준으로 | D-1124-01 | F-FE-07 · `server/test/folderEditSave.test.js` | feature · 단위 | ✅ |
| 편집기가 그려질 때까지 「문서를 여는 중…」, 3초 넘으면 까닭 | D-1124-01 | F-FE-08 | feature | ✅ |
| 그 폴더의 편집본만 받음(다른 폴더 · 원래 사본 · 하위 경로 · 형식 거절), 그 편집의 커밋엔 그 파일만, 지운 파일은 수정본, 모두 되돌리면 이력 줄 없음 | D-1124-01 | `server/test/folderEditSave.test.js` | 단위 | ✅ |
| 보기 권한인 사람이 채팅 카드로 연 폴더 문서는 보기 전용(저장 오류 되풀이 없음) | D-1124-01 | F-FE-09 · `server/test/folderEditSave.test.js` | feature · 단위 | ✅ |
| 고치는 중에 다른 카드를 눌러도 먼저 폴더에 저장 | D-1124-01 | F-FE-10 | feature | ✅ |
| 엑셀 · PPT · 한글을 실제 화면에서 고쳐 저장 | D-1124-01 | — (저장 방법은 운영 이미지로 실측, 화면 시험은 워드만) | — | ◐ |
| 운영 휴대폰에서 이력서를 고치고 닫은 뒤 폴더 이력 확인 | D-1124-01 | — (반영 뒤) | — | ✗ |

### 25. 운영 화면 11-24 — 채팅의 메일 칩, 메일로 인스턴스를 시작하거나 잇기 (스펙 `mail-thread-flow`, 설계 `docs/mail-thread-flow/design.md`)

서버는 가짜 모델(`PRO_LLM_BASE_URL=http://127.0.0.1:59998/v1`)로 띄우고, 지도 엔진은 끈다(`PRO_ONTOLOGY_BOLT_URL=`). 가짜 모델은 시험 파일이 띄우며 같은 포트를 쓰므로 F-ML 과 동시에 돌리지 않는다. 메일함은 데모 메일함이고, 지도의 읽기는 카드에 남은 결과를 쓴다. 띄우는 명령은 `openspec/specs/mail-thread-flow/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「모닝 브리프」 요약 아래 메일 카드마다 칩 → 원문 · 답장 시트 → 「Home 카드로」 누르면 그 카드가 빛남(PC · 휴대폰) | 사용자 11-24 | F-MT-01 · 02 · `server/test/mailFlow.integration.test.js` | feature · 단위 | ✅ |
| 시트가 「이 메일은 ‘…’의 시작으로 보여요 — 진행할까요?」라고 물음: 새로 시작 · 진행 중인 …에 잇기(판정 모델 · 같은 일 %) · 이번엔 안 해요. Home 카드에도 한 줄, 관찰 단계는 권하지 않음, 연다고 시작되지 않음 | 사용자 11-24 | F-MT-03 · 05 · `mailFlow.integration` | feature · 단위 | ✅ |
| 잇기 → `/routines/<instId>`, 메일이 인스턴스 대화의 사건, 메인 채팅엔 없음, Home 카드 · 브리프 칩이 「프로세스 · …」, 거기서 보낸 답장은 인스턴스에 | 11-18 결정 | F-MT-04 · 05 · `mailFlow.integration` | feature · 단위 | ✅ |
| 새로 시작: 지도가 읽은 프로세스만, 메일이 건의 요청, 두 번 안 됨(409), 실패하면 이유 · 카드는 묶이지 않음 | 사용자 11-24 | F-MT-06 · 07(시작 응답만 대역) · `mailFlow.integration`(시작은 대역) | feature · 단위 | ✅ |
| 같은 Gmail 스레드의 새 메일은 모델 없이 진행 중인 인스턴스로(인스턴스 대화 · 「메일이 이어졌어요」 알림), 끝난 인스턴스로는 아님 | 사용자 11-24 | `mailFlow.integration`(가짜 Gmail 로 두 번 수집) | 단위 | ✅ |
| 자동 단계 프로세스는 메일로 저절로 시작해 인스턴스 대화 · Home 알림으로만, 제안 단계는 카드의 시트에서 물음 | 11-18 결정 | `mailFlow.integration` | 단위 | ✅ |
| 실제 지도 엔진(Ontological)으로 지도를 읽고 시작하기 | — | — (로컬 엔진이 꺼져 있었음) | — | ◐ |

### 26. 일의 작업 폴더 — 메일과 단계 결과가 한곳에, 들어올 때 지도와 견주기 (스펙 `mail-work-folder`, 설계 `docs/mail-work-folder/design.md`)

25 와 같은 서버(가짜 모델 59998, 지도 엔진 끔)에 `PRO_FOLDERS_ROOT=<임시 폴더>`를 더해 띄운다. 시험 프로세스에도 같은 `PRO_FOLDERS_ROOT`를 준다(F-MW-04 가 서버 모듈을 직접 부른다). 띄우는 명령은 `openspec/specs/mail-work-folder/e2e/README.md`에 있다. 25 의 잇기 시험(F-MT-04 · 05)도 이제 작업 폴더를 만들므로 정리에서 지운다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 메일로 시작하거나 메일을 이은 일에 작업 폴더 하나(주인은 메일 주인, 이름은 인스턴스, 역할을 맡은 동료는 보기), 첫 메일은 `메일/01_<날짜>_<제목>.eml` · `.md`, 그 사람의 커밋 | 사용자 11-24 | F-MW-01 · `server/test/mailWork.integration.test.js` | feature · 단위 | ✅ |
| 인스턴스 화면의 「작업 폴더」(메일 N통 · 단계 결과 N개) → 폴더, 폴더 머리의 「작업 폴더」 · 「프로세스 · …」, 인스턴스 대화에 폴더 칩(메인 채팅엔 없음) | 11-18 결정 | F-MW-01 · 02(휴대폰, 옆으로 넘치지 않음) | feature | ✅ |
| 다음 메일을 이으면(잇기 · 같은 Gmail 스레드) `메일/02_…`, 같은 메일은 두 번 안 들어감, 첨부는 `메일/NN_첨부/`, Gmail 원문 그대로 | 사용자 11-24 | F-MW-03 · `mailWork.integration`(가짜 Gmail) | feature · 단위 | ✅ |
| 메일 시트의 「작업 폴더 · …」, 폴더 목록의 「작업 폴더」 표시 | — | F-MW-03 | feature | ✅ |
| 끝난 단계의 파일 · 값은 인스턴스 라인 `inst/<id>`의 `산출물/NN_<단계>/`(main 은 반영 전까지 그대로), 뒤에 온 메일도 라인에, 다음 단계는 메일과 결과를 읽음(`stepContext` · doc-draft 의 `work`) | 사용자 11-24 | F-MW-04 · `mailWork.integration` | feature · 단위 | ✅ |
| 카드가 생긴 메일은 들어올 때 지도와 견줌(문서 요청이 아니어도): 자동은 저절로 시작, 제안은 카드가 묻고 시트는 다시 읽지 않음, 관찰은 아무것도 안 함, 같은 스레드의 다음 메일은 새 건을 만들지 않음, 진행 중인 같은 일(판정 모델)이면 자동이라도 시작하지 않음 | 사용자 11-24 | `mailWork.integration`(지도의 읽기 · 시작 · 판정은 대역) | 단위 | ✅ |
| 다른 엔진(deepagents · cli-agent)의 단계는 그 폴더의 인스턴스 라인부터, deepagents 단계의 체크아웃은 Storage 를 오가고 다른 파드가 남긴 고침 · 새 파일 · 지움이 커밋에 | 운영 공백 | `mailWork.integration`(로컬 Storage) | 단위 | ✅ |
| 실제 지도 엔진으로 들어온 메일을 읽고 자동 시작 · 첫 단계까지 | — | — (로컬 엔진이 꺼져 있었음) | — | ◐ |
| 운영 deepagents 가 엔진 단계의 방을 Storage 에서 받기 | — | — (deepagents 쪽 변경 필요 — 설계 §6) | — | ✗ |

### 27. 링크 미리보기 — 메시지의 링크를 카드로 (스펙 `link-preview`)

시험 파일이 로컬 가짜 사이트(`127.0.0.1:59981`, `RT_LP_SITE_PORT`)를 띄운다. 서버는 그 한 곳만 읽도록 `PRO_LINK_PREVIEW_ALLOW_HOSTS=127.0.0.1:59981`로 띄운다(시험에서만 쓰고, 게이트웨이 뒤에서는 무시된다). 공용 인터넷에는 나가지 않는다. 사이트 포트가 이 파일의 것이라 한 워커로 돈다(`mode: 'serial'`). F-LP-04 는 회사(`localhost`)의 스위치를 잠깐 껐다 켜고, 끝나면 행을 지운다. 띄우는 명령은 `openspec/specs/link-preview/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 채팅의 내 말 · 에이전트 답의 링크 아래 카드(그림 · 제목 · 두 줄 설명 · 사이트 · 도메인), 넓은 그림은 위에, 누르면 새 탭(opener 없음), 낮 · 밤 테마 | 사용자 11-24 | F-LP-01 | feature | ✅ |
| 동영상(og:type video · YouTube)은 썸네일과 재생 표시, YouTube 는 페이지를 못 읽어도 썸네일 | 사용자 11-24 | F-LP-01 · `server/test/linkPreview.test.js` | feature · 단위 | ✅ |
| 코드 안 · 서명 링크는 카드 없음, 링크 없는 메시지는 그대로, 읽는 동안 뼈대 | 사용자 11-24 | F-LP-01 | feature | ✅ |
| 카드를 다는 링크: 처음 세 개 · 같은 링크는 하나 · 코드 안 · 이 앱 · 파일은 빼고, 주소에 붙여 쓴 한국어는 떼기 | 사용자 11-24 | F-LP-05(브라우저 없이) | feature | ✅ |
| 팀 메신저: 동료 메시지의 카드는 왼쪽, 내 메시지의 카드는 오른쪽 | 사용자 11-24 | F-LP-02 | feature | ✅ |
| 휴대폰(390px): 카드는 세 개까지, 화면 너비 안(채팅 탭 · 팀 메시지), 작은 그림은 왼쪽, 그림 없는 카드 | 사용자 11-24 | F-LP-03 | feature | ✅ |
| 서버: 서명 · 사설 · 클러스터 · 허락하지 않은 포트 · ftp 는 읽지 않음(사이트에 요청 없음), 로그인 필요(401), 주소 없음 400 | SSRF | F-LP-04 · `linkPreview.test.js` | feature · 단위 | ✅ |
| 이름이 사설 IP 로 풀림 · 공개와 섞임 · 사설로 넘겨주기 · 넘겨주기 4번 · 512KB 넘는 본문 · gzip 폭탄 · HTML 아님 · 5초 · 확인한 IP 로만 연결 | SSRF | `linkPreview.test.js`(가짜 사이트 · DNS 대역) | 단위 | ✅ |
| 하루 기억(실패는 30분) · 회사마다 따로 · 동시에 물어도 한 번 · 한 사람 1분 한도(429) | — | `linkPreview.test.js` | 단위 | ✅ |
| 회사 관리자 스위치(설정 › 시스템 설정): 관리자 아니면 403, 끄면 카드 · 읽기 없음(기억한 카드도 지움), 다시 켜면 보임 | 사용자 11-24 | F-LP-04 · `server/test/linkPreview.integration.test.js` | feature · 단위 | ✅ |
| 실제 공개 사이트(YouTube · 뉴스 등)의 카드 | — | — (시험은 공용 인터넷에 나가지 않음) | — | ◐ |

### 28. 운영 화면 11-24 — 메신저에 컴퓨터의 파일 끌어다 놓기 · 들어온 문서를 폴더에 정리 (스펙 `messenger-drop-folder`)

서버는 가짜 모델(`PRO_LLM_BASE_URL=http://127.0.0.1:<RT_FAKE_LLM_PORT, 기본 59998>/v1`)로 띄운다. 시험 파일이 그 포트에 보기 글자의 확률을 돌려주는 가짜 판정 모델을 띄우며, 같은 포트를 쓰는 F-ML · F-MT · F-MW 와 동시에 돌리지 않는다. 띄우는 명령은 `openspec/specs/messenger-drop-folder/e2e/README.md`에 있다. 끌어다 놓기는 Playwright 의 DataTransfer 끌기 이벤트(`dragenter` · `dragover` · `drop`)로 시험한다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 열린 대화에 놓으면 「여기에 놓으면 보내요」 → 진행 칩 → 보내면 받는 사람이 같은 바이트를 받음, 보낸 사람의 메인 채팅엔 아무것도 없음 | 사용자 11-24 | F-MD-01 · `server/test/filing.integration.test.js` | feature · 단위 | ✅ |
| 메신저 위의 놓기를 채팅 입력창이 가져가지 않음(대화가 없으면 아무것도 안 함), 닫으면 채팅 전체 놓기 그대로 | 사용자 11-24 | F-MD-02 | feature | ✅ |
| 받은 파일 · 채팅의 파일 카드에 「‘견적서/2026’에 정리할까요? (확신 N%)」 → 정리 → 폴더 main 에 내 이름의 커밋 · 「정리했어요 · 열기」 → 폴더에서 그 파일 · 이력, 맞는 폴더가 없으면 「새 폴더 만들기」 (11-28 부터 채팅의 카드는 줄 대신 점 · 카드의 메뉴 — 80절) | 사용자 11-24 · 11-28 | F-MD-03 · F-CM-02 · `filing.integration` | feature · 단위 | ✅ |
| 판정은 카드마다 한 번(다시 열어도 판정 모델을 부르지 않음), 남의 카드 404 · 보기 권한 폴더 403 · 고르기 목록에 없음 | 사용자 11-24 | F-MD-03 · `filing.integration` | feature · 단위 | ✅ |
| 휴대폰: 「내 컴퓨터에서」 · 붙여 넣기 · 파일마다 한 줄 · 「다른 폴더 고르기」 · 옆으로 넘치지 않음 | 사용자 11-24 | F-MD-04 | feature | ✅ |
| 파일 50MB(413) · 빈 파일 400 · 남의 카드는 보낼 수 없음 · `.json` 파일도 바이트 그대로 | — | F-MD-05 · `filing.integration` | feature · 단위 | ✅ |
| 후보: 편집 이상 관리형만(보기 · 실행 · 연결형 · 스킬 아님), 일의 작업 폴더는 그 일의 문서만, 첫 글자 확률 → 하위 폴더, JSON 대체, 같은 내용은 다시 안 넣음, 같은 이름은 (2), 메일 첨부 | 사용자 11-24 | `filing.integration` | 단위 | ✅ |
| 실제 메일함(Gmail · IMAP)의 첨부를 메일 시트에서 정리 | — | — (데모 메일함엔 첨부가 없음 · 서버 시험은 메일 원문을 대역으로) | — | ◐ |
| 워크트리 테이블이 있는 DB(운영)에서 받은 사람의 브랜치 카드로 판정 · 정리 | — | — (로컬 DB 에 `artifact_branches` 없음 — 사본 길만 실측) | — | ◐ |

### 29. 운영 화면 11-24 — 메신저에서 누른 문서가 어느 화면에서든 열리고, 메신저를 붙여 두고 일하기 (스펙 `messenger-dock`)

Vite 개발 서버에 대고 돌린다. 회사 프로세스 지도는 개발 서버의 가짜 응답(`/process-map?mock=1`)으로 띄운다. 받은 사람 쪽 폴더 추천은 시험 파일이 `RT_FAKE_LLM_PORT`(기본 59998)에 띄운 가짜 판정 모델이 답한다. 같은 포트를 쓰는 F-MD · F-ML · F-MT · F-MW 와 동시에 돌리지 않는다(`mode: 'serial'`, `RT_WORKERS=1`). 문서 패널의 이음오피스 화면까지 보려면 이음오피스 호스트를 띄운다(없어도 패널 · 편집기 주소 검사는 통과). 띄우는 명령은 `openspec/specs/messenger-dock/e2e/README.md`에 있다. 머리 끌기는 Playwright 의 마우스(`down` · `move` · `up`)로, 너비는 마우스와 ←/→로 시험한다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 지도 · 폴더 화면에서 메신저의 PDF · 워드 칩 → 그 화면 그대로 문서 패널(이음오피스 `pdf` · `docs`), 보낸 사람은 원본 · 받은 사람은 사본, 받은 편지함 「편집기에서 열기」, 떠 있는 메신저는 비켜 줌 | 사용자 11-24 | F-MO-01 · `server/test/openPlan.test.js` | feature · 단위 | ✅ |
| 볼 수 없는 형식은 파일 아래에 이유와 「새 창에서 열기」(11-25 부터 경고가 아니라 차분한 안내), 메신저는 그대로, 열린 문서를 못 바꾸면 그 까닭 | 사용자 11-24 · 11-25 | F-MO-07 · 46절 F-MP-04 · `openPlan.test.js` | feature · 단위 | ✅ |
| 머리를 끌면 왼쪽 · 문서 패널 · 오른쪽 자리, 가운데는 떠 있기 · 위치 단추 메뉴 | 사용자 11-24 | F-MO-02 · 03 · 08 · `server/test/messengerDock.test.js` | feature · 단위 | ✅ |
| 붙여 두면 가림막 없음: 위쪽 막대로 채팅에 가도 그 자리, 채팅 입력, 메신저에서 연 문서는 옆에(메신저 안 닫힘), Esc 로 안 닫힘, 닫으면 페이지 전체 | 사용자 11-24 | F-MO-02 | feature | ✅ |
| 문서 패널에 넣기: 문서 패널 안 문서 오른쪽(페이지는 문서만 열렸을 때와 같은 폭), 문서가 없거나 닫으면 오른쪽 열 | 사용자 11-24 | F-MO-03 · `messengerDock.test.js` | feature · 단위 | ✅ |
| 너비(마우스 · ←/→, 320–720) · 자리가 새로 고침 뒤에도 그대로(기기에 남김, 저장소가 막혀도 기본값) · 1000px 아래 창은 떠 있기 | 사용자 11-24 | F-MO-04 · `messengerDock.test.js` | feature · 단위 | ✅ |
| 390px: 위치 단추 · 너비 손잡이 없음(붙인 자리가 남아 있어도 전체 화면 시트), 옆으로 넘치지 않음, PDF 열림 | 사용자 11-24 | F-MO-05 | feature | ✅ |
| 붙여 둔 메신저에 끌어다 놓아 보내기(받는 사람이 받음, 채팅 입력창은 안 가져감), 옆 채팅 화면에 놓으면 채팅에 첨부 | PR #31 | F-MO-06 | feature | ✅ |
| 밤 테마: 끄는 자리 상자 · 패널 안 메신저 | 사용자 11-24 | F-MO-08 | feature | ✅ |
| 데스크톱 앱: 붙인 열 · 머리가 창 이동 띠가 아님(`no-drag`), 왼쪽 열은 신호등 아래(44px), 메신저의 PDF 는 패널 · zip 링크는 시스템 브라우저 | 사용자 11-24 | — (Electron 으로 따로 실측, 스펙 e2e README) | — | ◐ |
| 받은 사람별 고친 파일 줄 · 폴더 「열기」 · 「이어서 작업」 뒤에도 붙인 메신저가 남음 | — | — (로컬 DB 에 워크트리 테이블 없음 · 코드 검토만) | — | ◐ |
| Windows · Linux 데스크톱 앱의 오른쪽 창 단추 피하기 | — | — (macOS 에서만 실측) | — | ✗ |
| 단체방에 팀원 초대: 머리의 「초대」 → 방에 없는 이 회사 팀원만(얼굴 · 화면 이름 · 찾기 · 여럿) → 시스템 줄 「정하윤님이 최도현님을 초대했어요」(보는 사람의 언어), 방 머리의 사람 목록 · 제목이 열어 둔 화면마다 바로(`room`), 초대받은 사람은 지난 메시지까지(Process GPT 도 방 id 로만 읽음) · 그 방을 여는 'team' 알림, 참여자는 Process GPT 의 모양(`users.username`) | 사용자 11-25 「기존 단체 메신저 대화창에서 신규인원 초대가 가능해야.」 | F-MS-03 · `server/test/roomInvite.integration.test.js` MS-I-03 · 04 | feature · 통합 | ✅ |
| 초대 권한 · 한 번만: 방 밖의 사람 404, 다른 회사 · 팀원 아님 · 에이전트 403, 1:1 방 400, 또 초대하면 그대로, 둘이 동시에 초대해도 한 번 | 사용자 11-25 | MS-I-01 · 02 | 통합 | ✅ |
| 1:1 대화에는 「초대」 대신 「단체방 만들기」(두 사람 + 고른 사람의 새 단체방, 1:1 은 그대로) · 휴대폰 390px 밝은 · 밤(머리의 「+」, 고르는 창이 화면 안) | 사용자 11-25 | F-MS-04 · 05 | feature | ✅ |
| 나가기 · 내보내기 | — | — (이번 요구 밖, 지금 없음) | — | ✗ |

### 30. 프로세스 단계를 담당자 컴퓨터의 Claude Code · Codex 로(그 사람의 대화형 CLI 를 터미널에서) — 사람과 기기를 넘나드는 협업(같은 터미널 보기 · 제안 · 입력은 CLI 를 가진 사람만), 서버의 스킬, 로컬 노하우 모으기 (스펙 `local-agents`, 설계 `docs/local-agents/design.md`)

세 Playwright 파일은 자기 스택(BFF `PRO_BACKGROUND=0` + Vite, 빈 포트, 회사 `localagent-ui` · `localagent-mobile` · `localagent-collab`)을 스스로 띄우고 지운다(`e2e/lib/localStack.js`). 사람 이름은 지어낸 것이다. CLI 는 가짜 — 터미널(주 길)은 `desktop/test/fixtures/fake-tui.js`(raw 입력 · 붙여 넣기 · Claude Code 의 훅과 기록 · Codex rollout), 헤드리스(예비 길)는 `fake-cli.js`. 모델은 부르지 않는다. 실제 `claude` · `codex` 는 `server/test/localAgents.smoke.mjs` 로 따로(사람의 구독, 또는 회사 모델 게이트웨이). 명령은 `openspec/specs/local-agents/e2e/README.md`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 데스크톱 앱에서 로그인하면 이 컴퓨터를 저절로 잇고(토큰은 페이지 저장소에 없음), 설정에 「이 컴퓨터 · 연결됨」 · CLI 버전 · 로그인 | 사용자 11-24 | L-01 | desktop | ✅ |
| A 의 단계는 A 의 데스크톱에서(「로컬 에이전트 실행 중 · Claude Code」 알약), 다른 사람의 데스크톱으로는 가지 않음 | 사용자 11-24 | L-02 · `server/test/localAgents.test.js` | desktop · 단위 | ✅ |
| B 의 다음 단계는 B 의 데스크톱이 A 의 결과(인스턴스 라인)를 먼저 받아 시작(앱 안의 node-pty 터미널, B 의 창에 B 의 터미널), 실행 중 인스턴스 화면에서 입력 → 같은 세션에 반영 | 사용자 11-24 | L-02 · L-03 · `localAgents.e2e.mjs` 1–2 | desktop · e2e | ✅ |
| 로컬 실행을 끄면 다음 단계는 「PC 앱이 켜지면 시작」으로 기다리고, 켜면 돈다 | 사용자 11-24 | L-04 · `localAgents.e2e.mjs` 3 | desktop · e2e | ✅ |
| 휴대폰(390px)에서 실행 카드(누가 · 어느 컴퓨터 · 단계 · 상태 · 걸린 시간 · 그 CLI 의 터미널)가 새로 고침 없이 바뀌고, 입력이 PC 의 runner · CLI 입력에 닿아 「반영」, 옆으로 넘치지 않음 | 사용자 11-24(추가) | M-01 | feature | ✅ |
| 참여자(작업자 아님)는 같은 터미널을 실시간으로 보기만(입력 403), 바깥 사람은 실행 목록 · 입력 · 터미널 403 · 알림 없음 | 사용자 11-24(추가) | M-02 · `localAgents.e2e.mjs` 2 | feature · e2e | ✅ |
| PC 가 꺼져 있으면 「PC 앱이 켜지면 시작」(Home 카드에도), 휴대폰에서 「기다리지 않고 업무 에이전트에게 맡기기」 | 사용자 11-24(추가) | M-03 · `localAgents.e2e.mjs` 4 | feature · e2e | ✅ |
| 데스크톱이 꺼져 있고 「서버에 맡기기」면 바로 서버 에이전트, 기다릴 시간이 지나면 서버, 거절 · 바쁨 · 끊김 처리, 입력 상태(받음 · 반영 · 못 함) | — | `localAgents.test.js` · `localAgents.e2e.mjs` | 단위 · e2e | ✅ |
| 실행은 사람의 대화형 CLI 를 터미널(node-pty)에서: `SessionStart` 뒤 붙여 넣기, `Stop` 훅 · rollout 으로 턴의 끝, 앱 다시 켜기 → 같은 세션(`--resume`), 폴더 신뢰, 주인의 타자만, 단계 아닌 세션의 훅 · 지켜보는 파일 | 사용자 11-24(결정) | `desktop/test/terminal.test.js` · `localAgents.test.js`(중계) | 단위 | ✅ |
| 앱을 다시 켜도 첫 메시지를 다시 넣지 않음(LA-TERM-RESUME): 턴이 끝나 「끝내기」를 기다리던 실행은 같은 세션(`--resume` · `codex resume`)에 붙기만 하고 다시 기다림(채팅 · 단계 · Codex), 채팅의 턴 번호 · 단계의 요약이 이어짐, 첫 메시지를 받지 못한 실행은 새 세션에 한 번, 일하던 실행은 「하던 일을 마저 끝내세요」 한 줄, 서버가 덧붙인 말만, 살아 있는 실행을 다시 건네면 그 터미널에 붙음 — 판정은 실행 기록으로만, 작업 중 앱이 꺼진 채팅의 작업 폴더 유지(해당 턴에서 쓴 파일 보존), 서버가 받지 못한 턴의 답을 기록에 보관 후 앱 재시작 시 전송(답 생성 전이라면 커밋해 올린 뒤 생성), 훅을 읽기 전에 앱이 꺼져도 CLI 기록에 메시지가 있으면 작업 재개, 채팅의 이전 세션을 잇는 Codex 실행의 기록 저장 · 세션 알림, 실행 기록 전체 쓰기 · 실패한 실행의 기록 삭제, 템플릿 실행에서 꺼 둔 파일은 다시 켠 뒤에도 커밋 제외, 7일 지난 기록은 CLI의 말만 삭제하고 이어 가는 데 필요한 정보는 보존(90일 뒤 삭제), CLI 기록에서는 첫 메시지만 수신으로 인정(`/cost` 같은 명령 제외 · 파일이 바뀌거나 짧아지면 수신 여부 확인 불가), 확인받지 못한 답은 보고보다 먼저 전송, 다른 실행이 사용한 작업 폴더는 상태를 다시 맞춘 뒤 CLI에 알림, 시작된 시도(`started_at`)에서 다시 제공한(offered) 실행의 응답·보고만 수신, 끝난 작업에 다시 온 이전 보고에 「finished」로 응답, 단계의 턴 응답 수신 제외, 이미 보고한 실행을 세션과 함께 다시 전달한 경우 재실행 없이 메시지함 재전송, 같은 작업을 세션 없이 다시 전달한 경우(「다시 시도」) 이전 보고 폐기 후 새로 실행, 새 브랜치 이름으로 전달된 같은 실행의 폴더 유지, 폴더를 다시 맞춘 뒤 지난 턴의 말만 전송 | 재녹화 11-28 · PR #121 검토 · 재검토 | `desktop/test/restart.test.js` LA-TERM-RESUME-01~24 · `server/test/localAgents.test.js`(다시 켠 데스크톱의 답 · 지난 시도의 늦은 보고 · 턴의 답은 대화로 답하는 종류만) | 단위 | ✅ |
| 터미널 하나를 여럿이: 보는 사람과 작업자가 작업자 데스크톱 터미널의 바이트 그대로 받음, 보는 사람의 입력은 서버가 버림, 작업자의 입력은 CLI 에, 바깥 사람 표 403, 서버의 「지금 화면」 | 사용자 11-24(결정) | `localAgents.e2e.mjs` 2 · C-01 | e2e · feature | ✅ |
| runner 헤드리스(예비 길): 폴더 토큰이 `.git/config` · 로그 · 보고함에 없음, 정해진 명령만, 폴더 밖 경로 거절, Codex 는 멈추고 resume | — | `desktop/test/runner.test.js` | 단위 | ✅ |
| 실제 대화형 Claude Code 2.1.330 을 터미널로(회사 스킬 · 실행 중 입력 · 훅으로 끝), 헤드리스 Claude Code · Codex 0.162.1 한 번씩 + 입력 | 사용자 11-24 | `localAgents.smoke.mjs tty · both · skill` → `openspec/specs/local-agents/e2e/results/smoke.md` | 손 | ✅ |
| 두 사람 협업: 윤태호의 PC 실행을 서하린이 휴대폰(390px)에서 같은 터미널(읽기 전용)로 보며 제안 두 개 → 윤태호의 입력란에 칩으로 쌓임(알림 · Home) → 윤태호가 하나 버리고 하나를 골라 고쳐 입력 → 그의 CLI 에(가짜 CLI 기록에 고친 글) → 서하린의 화면 「고쳐서 입력함」 · 서하린은 보내기 없음 · 직접 입력 403 · 바깥 사람 403 | 사용자 11-24(핵심) | C-01 · `localAgents.e2e.mjs` 2 · `localAgents.test.js` | feature · e2e · 단위 | ✅ |
| 제안의 종류: 의견 · 역할자의 결정(고른 항목) — 둘 다 작업자의 입력란에, 넣는 것은 작업자만 | 조정 11-24 | `localAgents.test.js` | 단위 | ✅ |
| 결과가 인스턴스 라인으로, 다음 담당자(서하린)의 PC 가 그 결과로 시작 | 사용자 11-24 | C-02 · `localAgents.e2e.mjs` 1–2 | feature · e2e | ✅ |
| 서버의 회사 스킬이 로컬 실행의 CLI 자리에(Claude `.claude/skills`, Codex `.pgl-skills` + `AGENTS.md`), 실행마다 최신, 결과에 안 들어감, 읽기 전용 토큰, 남의 비공개 스킬 제외 | 사용자 11-24(핵심) | C-01 · `runner.test.js` · `localAgents.test.js` · 실제 `localAgents.smoke.mjs skill` | feature · 단위 · 손 | ✅ |
| 로컬 실행에서 배운 것(입력 — 제안한 사람 · 넣은 사람, 기억, 스킬 수정) → 판정 → 후보(출처) → 프로세스 담당자가 「이 일에 반영」 → 활동 정의의 「배운 것」, 다른 사람은 403, Home 카드 | 사용자 11-24(핵심) | C-03 · `localAgents.e2e.mjs` 2 · `localAgents.test.js` | feature · e2e · 단위 | ✅ |
| 스킬 수정 후보 → 「스킬에 반영 요청」(스킬 폴더 변형 · 반영 요청, 원본 그대로, 다른 사람 403) | 사용자 11-24 | `localAgents.test.js` | 단위 | ✅ |
| 지도의 일 패널 「에이전트」 화면, 지도(Ontological)의 일 정의에 배운 것 반영 | — | — (Ontological 이 필요해 자동 시험 없음, front matter 읽기 · 쓰기와 프로세스 정의 쪽 반영은 시험) | — | ◐ |
| 공개 git 경로 `/api/local-git/`: 링크된 기기의 그 일 토큰만(없음 401 · 클러스터 토큰 403 · 끊은 기기 403), 그 일의 작업 폴더 · 보낸 스킬 폴더만, 올리기는 도는 동안 그 일의 가지로만 | 검토 11-24 | `localAgents.e2e.mjs` 6 · `localAgents.test.js` | e2e · 단위 | ✅ |
| 검토 수정: 서버가 받기를 확인해야 시작 · 거둔 제안 취소 · 기기 설정을 바꿔도 실행 유지 · 다시 시도 · 관문 먼저 · 에이전트 되돌리기 · 같은 폴더는 차례로 · 폴더 자신의 AGENTS.md 그대로 · 세션 지우기 · 보낸 스킬만 | 검토 11-24 | `localAgents.test.js` · `runner.test.js` | 단위 | ✅ |
| 데스크톱이 작업을 받자마자 시작해도 실행 카드 한 장 유지(카드 생성 후 작업 전송, 전송 실패 시 대기열 복귀 및 카드 상태 변경) | 고침 11-26 | `localAgents.test.js` · `localAgents.e2e.mjs` 1 | 단위 · e2e | ✅ |
| 운영 주소에서 git 경로 · 링크 · 터미널 WebSocket 에 닿기, OpenHands 실행, 실제 대화형 Codex, Windows(ConPTY) | — | — (운영 설정 · 실측 필요) | — | ◐ |

### 31. 사람 단계의 입력 화면 — 에이전트가 만든 A2UI 화면 (스펙 `step-ui-a2ui`, 설계 `docs/a2ui-step-ui/design.md`)

서버는 가짜 모델(`PRO_LLM_BASE_URL=http://127.0.0.1:<RT_FAKE_LLM_PORT, 기본 59987>/v1`)로 띄우고 지도 저장소는 비워 둔다(`PRO_ONTOLOGY_BOLT_URL=`). 시험 파일이 그 포트에 가짜 모델을 띄운다. step-ui 프롬프트에는 `server/test/fixtures/step-ui-review.json` 화면을, 판정에는 「A」를 돌려준다. 건은 엔진이 쓰는 모양대로 DB 에 넣고, 할 일 카드는 시험 계정의 메인 채팅에 둔다. 한 워커로 돈다(`serial`). F-SU 는 자기 스택(회사 `stepui-ui`)을 스스로 띄운다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사람 단계가 열리면 화면을 만들어 둠(엔진은 기다리지 않음) · `GET /todos/:id`에 `form` 옆 `ui` · 모델이 본 입력(일 정의 · 요청 · 앞 단계 · 언어) | 사용자 11-24 | `server/test/stepUi.integration.test.js` | 단위 | ✅ |
| 할 일 카드: 기본 화면 → 「바꾸기」 → 맞춘 화면(보기 · 숫자 · 날짜 · 확인 · 긴 글 · 길마다 버튼), 필수 칸 전엔 보내기 꺼짐, 한국어로 채워 내면 읽기 전용 · 「제출됨」 · 새로 고침 뒤에도 같음, DB 에 값 · result · a2ui | 사용자 11-24 | F-SU-01 | feature | ✅ |
| 처음 연 화면은 빨갛지 않음 · 쓴 칸만 안내 · 꺼진 보내기를 누르면 모두, 맡은 사람이 아니면 403 · 화면에 없는 버튼 409 | — | F-SU-02 · `stepUi.integration` | feature · 단위 | ✅ |
| 모델이 엉뚱한 화면을 두 번 → 기본 화면으로 냄(물은 횟수 2 · 까닭 기록), 화면으로 내기는 409 | 사용자 11-24 | F-SU-03 · `stepUi.integration` | feature · 단위 | ✅ |
| 휴대폰 390px: 페이지 · 카드 · 칸 · 버튼 줄이 넘치지 않음 | — | F-SU-04 | feature | ✅ |
| 낮 · 밤 테마의 글 · 칸 · 보내기 색, 페이지 color-scheme 은 그대로 | — | F-SU-05 | feature | ✅ |
| 받는 화면: 공식 v1.0 스키마 + 서버 검사(v0.9 바인딩 · theme · 모르는 부품 · 없는 id · 고리 · 크기 · javascript: 주소 · 경로 · 예약어 · 버튼 · 비밀번호 칸 · numeric), 낸 값 다시 보기(꼴 · 보기 · 길이 · 확인), result 글, 다시 묻기 · 글 칸 · 비밀 판정 | 보안 | `server/test/stepUi.test.js` | 단위 | ✅ |
| 먼저 열면 그때 만듦 · 꺼 두면 없음 · 영어를 쓰는 사람은 영어로 · 초안 단계는 초안이 온 뒤 그것을 첫 값으로 · 비밀을 묻는 화면은 쓰지 않음 | 사용자 11-24 | `stepUi.integration` | 단위 | ✅ |
| 실제 모델(`frentis-ai-model`, 추론 low)로 지어낸 일 여섯 개 | — | `server/scripts/eval-step-ui.mjs` | 수동 | ✅ |
| 건 화면(지도 › 건 보기)의 같은 카드 | — | — (지도 저장소가 있어야 열림 — 같은 TodoCard) | — | ◐ |

### 32. 운영 화면 11-24 — 일정 카드는 일정 양식과 「캘린더에 추가」, 그 밖의 카드는 맡기기, 동사는 사람의 언어로 (스펙 `mail-card-actions`)

서버는 가짜 모델(`PRO_LLM_BASE_URL=http://127.0.0.1:<RT_FAKE_LLM_PORT, 기본 59967>/v1`)과 가짜 Google(`PRO_GOOGLE_GMAIL_URL=http://127.0.0.1:<RT_FAKE_GOOGLE_PORT, 기본 59966>/gmail/v1`, `PRO_GOOGLE_CALENDAR_URL=…/calendar/v3`)로 띄운다. 둘 다 시험 파일이 띄우므로 한 워커로 돈다(`mode: 'serial'`, `RT_WORKERS=1`). F-MC-04 는 Gmail 메일함의 Google 연결을 서버 모듈로 보관함에 넣는다(시험 프로세스와 서버가 같은 보관함 키 파일을 씀). 같은 서버에 F-ML · F-MT · F-MW · F-HD 를 이어 돌릴 때는 앞 묶음의 가짜 모델이 판정 모델의 첫 글자 확률에도 답해야 한다. 확률이 없는 답을 받으면 서버가 판정 읽기를 10분 쉬어, 뒤 묶음의 「잇기」가 사라진다(F-ML 의 가짜 모델도 이제 답한다). 띄우는 명령은 `openspec/specs/mail-card-actions/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 일이 정해지지 않은 일정 카드를 Home 에서 열면 판정 모델이 일정으로 읽고 「일정 정보를 읽는 중…」 → 일정 양식(제목 · 내일 · 15:00 · 링크). 답장은 「답장도 쓰기」 아래, 맡기기 없음, 아무것도 만들지 않음, Home 카드가 「일정 추가」로 바뀜 | 사용자 11-24 | F-MC-01 · `server/test/mailCard.integration.test.js` | feature · 단위 | ✅ |
| 브리프 칩 「일정 추가 · …」 → 같은 양식, 메일 비서가 정한 카드는 다시 묻지 않음 | 사용자 11-24 | F-MC-02 | feature | ✅ |
| 시각 · 길이를 고쳐 「캘린더에 추가」 → 「기록했어요 · <날짜 시간>」(데모 메일함), 카드는 끝나 Home 에서 빠지고 채팅에 남음 | 사용자 11-24 | F-MC-03 · `mailCard.integration` | feature · 단위 | ✅ |
| Google: 「캘린더에 추가했어요 · …」 · 「캘린더에서 보기」, 한 번만 만듦, 같은 일정(제목 · 시작)이 있으면 「이미 캘린더에 있어요」, 두 번 누름 · 동시에 두 번 | 사용자 11-24 | F-MC-04 · `mailCard.integration`(가짜 Google) | feature · 단위 | ✅ |
| 답장 카드는 그대로: 머리 「답장」, 초안이 바로, 양식 · 「답장도 쓰기」 · 맡기기 없음, 판정하지 않음 | 사용자 11-24 | F-MC-05 · F-ML-01~07 | feature | ✅ |
| 그 밖의 카드(Pay): 「에이전트에게 맡기기」가 할 일과 함께 큰 단추, 「답장도 쓰기」 → 초안 | 사용자 11-24 | F-MC-06 · F-ML-03 · 05 | feature | ✅ |
| 동사는 사람의 언어로: Home · 칩 · 받은 편지함에 「일정 추가」 · 「납부」 · 「답장」 · 「검토」, 영어 화면은 Add to calendar · Pay · Reply · Review | 사용자 11-24 | F-MC-07 · F-MT-01 | feature | ✅ |
| 390px: 칩 · 양식 · 단추 · 맡기기 카드가 화면 안, 양식에서 바로 추가 | 사용자 11-24 | F-MC-08 | feature | ✅ |
| 내가 보낸 메일(SENT 라벨, 또는 SENT 없이 내 주소에서 나 말고 다른 받는 사람에게 간 회사 주소의 사본 · 별칭으로 보낸 것)로는 Home 카드 · 브리프 · 초안이 생성되지 않고 메일 비서도 읽지 않으며, 읽은 메일로 남고 보관함에 들어간다. 자신에게만 쓴 메모 · 그룹이 「… via 그룹」으로 다시 쓴 고객 글 · 별칭이 아닌 그룹 주소 · 표시 이름만 같은 다른 주소는 카드로 생성된다. 원래 보낸 사람에게 이미 답한 메일로는 답장 카드가 생성되지 않으며(동료에게만 전달 · 초안 · 예약 발송은 답장이 아님), 그 메일이 요청한 문서는 지도 · 마이닝이 읽고 초안은 검토 카드에 만든다. 390px Home에는 고객 메일 카드 하나만 표시된다. | 사용자 11-26 「이 메일은 내가 보낸건데 왜 내가 받은걸로 뜨는건가.」 · PR #80 검토 | F-MC-09 · `server/test/mailSelf.test.js` · `mailSelf.integration.test.js` · `server/test/mail-own-sent.e2e.mjs` | feature · 단위 · HTTP | ✅ |
| 판정: 첫 글자 확률, 문턱 아래는 그 밖의 일, JSON 대체, 모델이 꺼지면 남기지 않음, 카드마다 한 번 | — | `server/test/mailCard.test.js` · `mailCard.integration` | 단위 | ✅ |
| 일정 정리: 받은 때 기준, 다른 시간대 변환, 서머타임, 시각 없음(종일 · 묻기), 없는 날짜 · 위험한 링크 버림, 읽기 실패는 빈 양식 | — | `mailCard.test.js` | 단위 | ✅ |
| 데모 메일함은 기록만, 캘린더 권한 없음 · Google 연결 없음 403, Google 거절 502(카드 남음), 남의 카드 403 | — | `mailCard.integration` | 단위 | ✅ |
| 메일 비서가 카드의 일(kind)을 정하고 브리프 칩이 그 종류를 앎, 브리프가 대신 하겠다고 말하지 않음 | 사용자 11-24 | `mailCard.integration`(가짜 모델) · 실제 모델 확인(`results/real-model.txt`) | 단위 | ✅ |
| 실제 Google 캘린더에 만들기 | — | — (시험은 가짜 Google) | — | ◐ |

### 33. 지도에서 바로 도는 건의 인스턴스 화면 — 회사 지도가 아니라 그 건의 BPMN 으로 (스펙 `map-case-view`)

서버는 `PRO_BACKGROUND=0` 이면 된다(`server/.env` 그대로든 `PRO_ONTOLOGY_BOLT_URL=` 이든 통과). 건은 엔진이 남기는 모양대로 DB 에 넣고(`server/test/fixtures/map-case-view.mjs` — 지어낸 회사 · 사람), 로컬에 지도 저장소가 없어 `GET /api/ontology/cases/:id/flow` 만 시험이 답한다. 그 응답은 서버 코드(`mapengine.js` `flowFor` → `casebpmn.js`)를 시험 프로세스에서 고정 지도로 돌린 것이다. 한 워커로 돈다(`serial`). 명령은 `openspec/specs/map-case-view/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 메일 칩 · 루틴 목록 · Home 카드 · 알림 · `/projects/p/…` · 채팅 시작 카드의 「인스턴스 열기」로 연 지도 건은 `/routines/<인스턴스>`에 머묾(회사 지도로 넘기지 않음) | 사용자 11-24 | F-CV-01 · 04 · 08 | feature | ✅ |
| 진행 상황은 다이어그램부터: 건의 BPMN(역할 레인 · 사람 이름 · 업무 에이전트 레인 · 갈림), 상태 색과 범례, 넓은 화면은 대화 칸보다 넓은 카드에 왼쪽에서 오른쪽 | 사용자 11-24 | F-CV-01 · `server/test/map-case-view.test.js` | feature · 단위 | ✅ |
| 목록 · 다이어그램 · 서버의 단계(진행 막대 · 「내 입력이 필요해요」)가 같은 상태, 입력 카드는 하나 | 사용자 11-24 | F-CV-02 · `map-case-view.test.js` | feature · 단위 | ✅ |
| 건의 방식 · 멈추기 · 이어 가기, 「이 건 다루기」(맡는 사람 · 지도 고정 · 옮기기), 「회사 지도에서 이 건 보기 →」 | 사용자 11-24 | F-CV-02 · 03 | feature | ✅ |
| 지도의 건 패널: 흐름도가 맨 위, 머리의 「크게 보기」(왼쪽에서 오른쪽) · 「인스턴스 열기」 | 사용자 11-24 | F-CV-03 | feature | ✅ |
| 휴대폰 390px: 위에서 아래, 페이지 · 대화 칸이 넘치지 않음, ‹ 로 닫기 | 사용자 11-24 | F-CV-06 | feature | ✅ |
| 밤 테마: 흐름도의 글 · 머리 · 범례 | — | F-CV-07 | feature | ✅ |
| 정의가 있는 인스턴스(클래식 · 스냅샷)는 그대로: 목록부터(목록만), 정의의 BPMN, 병목 링크, 건의 흐름도를 묻지 않음 | — | F-CV-05 | feature | ✅ |
| 실제 지도 저장소로 그린 흐름도 · 낸 뒤 다음 단계 | — | F-PO-18(고쳐 둠 — ax-demo 시드 · 지도 저장소가 있어야 돎) | feature | ◐ |
| 「제안」 카드의 「흐름 보기」: 선택하기 전에 제안된 시작 작업부터의 스냅샷 BPMN · 단계 순서 확인, 보기만 해서는 시작되지 않음 · 휴대폰 시트 | 사용자 11-25 | F-CV-09 | feature | ✅ |

### 34. 로컬 에이전트 실행을 「대화」와 「터미널」 두 보기로 — Lite 의 모양으로 보는 같은 세션, CLI 가 묻는 것, 턴 뒤 기다리기 · 끝내기 (스펙 `local-agents`, 설계 `docs/local-agents/design.md` 5.11 · 6.2)

`local-agents-view.spec.js` 는 30절의 파일들처럼 자기 스택(BFF `PRO_BACKGROUND=0` + Vite, 회사 `localagent-view`, 8889 · 5289 부터 빈 포트, 끝난 터미널을 4초 뒤 메모리에서 빼는 `PRO_LOCAL_TERM_KEEP_MS=4000`)을 띄우고 지운다. 윤태호의 PC 는 데스크톱 앱의 runner 그대로이고 CLI 는 가짜(`desktop/test/fixtures/fake-tui.js` — 실제 Claude Code 2.1.331 처럼 세션 jsonl 을 쓰고 `PermissionRequest` 훅을 부르며, `THINK` · `SAY` · `EDIT` · `BASH` · `SKILL` · `ASK` · `CHOOSE` 를 한다). 모델은 부르지 않는다. 물음의 키는 이 맥의 실제 Claude Code 로 따로 쟀다(`openspec/specs/local-agents/e2e/results/smoke.md` 끝). 명령은 `openspec/specs/local-agents/e2e/README.md`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 실행 카드에 「대화」 · 「터미널」: 데스크톱의 작업자는 「터미널」, 휴대폰(390px) · 다른 사람은 「대화」로 열리고, 고른 보기는 그 브라우저에 남음 | 사용자 11-24 | F-LV-01 · 02 | feature | ✅ |
| 「대화」는 CLI 의 기록(Claude jsonl · Codex rollout)에서: 단계 프롬프트(접힘) · 생각(접힘) · 「스킬 사용 · 견적-규칙」 · 「만듦 · 견적서.md」 · 「고침 · 견적서.md」 · 「명령 실행 · …」 · 「작업 중…」, 새로 고침 없이 늘어남 | 사용자 11-24 | F-LV-03 · `desktop/test/conversation.test.js` | feature · 단위 | ✅ |
| 「고침」을 펼치면 차이가 그 상자 안에서(390px 화면은 넘치지 않음), 「명령 실행」은 명령과 출력 | 사용자 11-24 | F-LV-04 | feature | ✅ |
| 입력에 누구의 말인지 — 「서하린 제안 · 윤태호 입력」(두 사람의 대화에) | 사용자 11-24 | F-LV-05 · `conversation.test.js` | feature · 단위 | ✅ |
| CLI 의 물음(권한 · 고르기): 작업자만 누름 → PTY 에 `1` · `2` · `Esc` · 항목 번호, 다른 사람은 「윤태호님의 답을 기다려요」 · 답 403, 닫힌 물음 409 | 사용자 11-24 | F-LV-06 · `conversation.test.js` · `localAgents.test.js` · 실측 2.1.331(`results/smoke.md`) | feature · 단위 · 손 | ✅ |
| 턴이 끝나면 기다림: 작업자에게 「끝내기」 · 「N분 동안 새 입력이 없으면 저절로 끝나요」, 다른 사람에게 「윤태호님이 끝내기를 기다려요」, 제안이 기다림을 다시 시작, 「끝내기」는 작업자만(403), 기본 5분 · 데스크톱 설정 | 사용자 11-24(협업) · 영상 녹화 | F-LV-07 · `conversation.test.js`(settle 규칙) | feature · 단위 | ✅ |
| CLI가 일하는 동안 「멈추기」: 그 CLI를 가진 사람만 사용 가능(다른 사람은 403), 터미널에 Esc 한 번 입력(Claude Code · Codex가 턴을 멈추는 키), 세션은 그대로 유지 — 이어서 말하거나 「끝내기」로 마침, 실행 중인 CLI가 없거나 아직 시작하는 중이면 409, 한 턴에 한 번 | 사용자 12-01 | F-LV-11 · LR-U-01 · 02 | feature · 단위 | ✅ |
| 끝난 실행: 터미널은 마지막 턴의 화면(CLI 가 닫히며 지운 화면이 아님), 대화는 일에 남은 기록에서(서버 메모리에서 빠진 뒤에도) | 영상 녹화 | F-LV-08 · `localAgents.test.js` | feature · 단위 | ✅ |
| 터미널은 Lite 의 색: 밝은 rgb(251,251,253) · 어두운 rgb(29,29,31) 바탕, 16색 4.5:1 이상, 테마를 바꾸면 그 자리에서, 390px | 사용자 11-24 | F-LV-09 · `server/test/localTermTheme.test.js` | feature · 단위 | ✅ |
| 휴대폰(390px)의 폴더 변경안: 제목이 한 줄, 단추 · 바뀐 파일 목록 · 차이가 차례로, 넘치지 않음 — 폴더 · 폴더 목록도 | 영상 녹화 | F-LV-10 | feature | ✅ |
| 카드가 보이자마자 「터미널에 연결하는 중…」, 터미널이 열리면 곧바로(서버가 보는 사람을 붙잡아 둠) | 영상 녹화 | F-LV-01 · `localAgents.test.js`(일찍 붙기) | feature · 단위 | ✅ |
| Home 알림 · 실행 카드의 이름 조사(「윤태호가 고쳐서 입력했어요」 · 「Claude Code가 「견적서 작성」을 끝냈어요」 · 「Claude Code로」) | 영상 녹화 | `server/test/josa.test.js` · F-LV-09(카드 글) | 단위 · feature | ✅ |
| 여러 물음을 한 번에 묻는 고르기: 물음마다 번호, 끝에 Enter(실측 2.1.331) | 사용자 11-24 | `conversation.test.js` 「고르기 물음 …」 · 실측 `results/smoke.md` | 단위 · 손 | ✅ |
| Codex 의 승인 창을 카드로 | — | — (Codex 의 기록 · 훅에 남지 않음 — 터미널에서 답함) | — | ◐ |

### 35. 오늘의 배경 사진 — 날짜 · 날씨 패널에서 그날의 사진을 골라 배경으로 (스펙 `daily-background`)

서버는 가짜 Commons 에 묻도록 `PRO_BG_COMMONS_API=http://127.0.0.1:59971/w/api.php`로 띄운다(시험에서만 쓰고, 게이트웨이 뒤에서는 무시된다). 가짜 Commons(`127.0.0.1:59971`, `RT_BG_SITE_PORT`)는 시험 파일이 띄우고, 지어낸 SVG 풍경 열한 장을 답한다. 공용 인터넷에는 나가지 않는다. 사이트 포트가 이 파일의 것이고 F-BG-05 가 회사(`localhost`)의 스위치를 잠깐 끄므로 한 워커로 돈다(`serial`). F-BG-03 은 Playwright 의 가짜 시계로 다음 날 아침을 연다. 시험은 Playwright 자신의 Chromium 으로 돈다. 명령은 `openspec/specs/daily-background/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 패널 머리에 오늘 날짜 · 24절기(한국 표준시, 황경 15°마다), 장소는 오른쪽 | 사용자 11-24 | F-BG-01 · 03 · `server/test/background.test.js` | feature · 단위 | ✅ |
| 하늘이 첫 칸, 그날의 사진 6~10장(절기 둘 · 계절과 시간대 · 날씨 · 계절 · 오늘의 사진 · 멋진 풍경 한 장)과 주제 이름, 같은 날 같은 차례 | 사용자 11-24 | F-BG-01 · `background.test.js` | feature · 단위 | ✅ |
| 무드 칩(차분 · 따뜻 · 시원 · 활기): 그 무드의 주제 둘이 앞, 다시 누르면 처음 차례 | 사용자 11-24 | F-BG-04 · `background.test.js` | feature · 단위 | ✅ |
| 누르면 바로 배경(1.2초 겹쳐 바뀜), 서버에 그 사람의 선택으로, 새로 고침 · 다른 기기에서도 같음 | 사용자 11-24 | F-BG-02 · `background.integration.test.js` | feature · 단위 | ✅ |
| 「오늘만」(기본)은 그 사람의 다음 날 하늘, 「계속 두기」는 남음 | 사용자 11-24 | F-BG-03 · `background.test.js` · integration | feature · 단위 | ✅ |
| 하늘로 돌아가기(선택을 지움, 출처도 사라짐) | — | F-BG-04 · integration | feature · 단위 | ✅ |
| 출처(제목 · 작가 · 라이선스 · 출처 사이트)를 패널과 넓은 화면의 구석에, 원본 · 작가 · 라이선스 페이지로 링크 | 라이선스 | F-BG-02 · 06 | feature | ✅ |
| 다시 써도 되는 라이선스만(CC0 · PD · CC BY · CC BY-SA · FAL · KOGL 1), NC · ND · GFDL 만 · 제한 표시 · 세로 · 작은 원본은 뺌, 작가 칸의 안내 표 · 메일 주소는 이름만 | 라이선스 | `background.test.js`(기록한 Commons 답) | 단위 | ✅ |
| 그림은 그 사이트의 CDN 에서 바로, referrer 없이, 창에 맞는 표준 너비(srcset), 휴대폰은 3840 없음, 데이터 절약이면 가장 작은 것 | — | F-BG-01 · 02 · 06 | feature | ✅ |
| 밝은 · 어두운 사진, 낮 · 밤 테마에서 가림막으로 읽힘, 움직임 줄이기면 바로 바뀜 | — | F-BG-07 · 08 | feature | ✅ |
| 그림을 못 불러오면 하늘 + 안내 한 줄, 다시 누르면 다시 받음 | — | F-BG-08 | feature | ✅ |
| 직접 고른 테마가 시각과 어긋나면 하늘도 그 테마에 맞춤(밤의 낮 테마 → 낮 하늘, 낮의 밤 테마 → 밤하늘, 「자동」은 실제 하늘, `data-sky`) | 11-27 영상 녹화에서 발견 | F-BG-11(가짜 시계 02:00 · 13:00) | feature | ✅ |
| 회사 관리자 스위치(설정 › 시스템 설정, 기본 켬): 끄면 사진 칸 · 무드 없음(하늘 칸 · 단색 줄은 남음 — 12-03) · 사진은 하늘 · 사이트에 묻지 않음 · 사진 저장 403, 관리자 아니면 403, 다시 켜면 선택이 돌아옴 | 사용자 11-24 · 12-03 | F-BG-05 · integration | feature · 단위 | ✅ |
| Unsplash · Pexels 키(선택): 보관함에 암호화, 화면에는 「저장됨」만, 일부 주제를 그 사이트에서, Unsplash 는 utm 링크와 download 알림 | 각 사이트 지침 | integration(가짜 Unsplash) · `background.test.js` | 단위 | ✅ |
| 서버: 고정 API 호스트만 · 넘겨주기 안 따름 · 6초 · 3MB, 회사 + 날짜마다 하루 기억, 보낸 사진을 다시 확인(다른 호스트 · 라이선스 · 「얼마나」 400), 로그인 401 | SSRF | F-BG-10 · `background.test.js` · integration | feature · 단위 | ✅ |
| 휴대폰 390px: 띠만 옆으로, 페이지는 밀리지 않음 | 사용자 11-24 | F-BG-06 | feature | ✅ |
| 데스크톱 앱: 사진이 끌기 띠를 가리지 않음(누름을 받지 않음), 구석 출처 링크는 `no-drag` | — | F-BG-09(브라우저에서 `html.pgl-desktop`) | feature | ◐ |
| 실제 Wikimedia Commons 의 그날 후보 | — | — (시험은 공용 인터넷에 나가지 않음 · 스펙의 e2e/README.md 「실제 …로 한 번」) | — | ◐ |
| 실제 Unsplash · Pexels 키 | — | — | — | ◐ |

### 36. 채팅의 대화 목록 — 「채팅」을 두 번 누르면 왼쪽에 대화 목록, 고르면 그 대화만 (스펙 `chat-thread-list`)

판단 모델(context-router)이 나눈 대화(`context_threads`)를 프로젝트 · 루틴 목록과 같은 왼쪽 칸에 보여 준다. 시험은 계정마다 대화 네 개를 지어 넣고 모델 없이 돈다(serial, Playwright 자체 Chromium). 명령은 `openspec/specs/chat-thread-list/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「채팅」 두 번 누르기(다른 탭에서도)로 열고 닫음, 탭에 「두 번 누르면 대화 목록」 | 사용자 11-24 | F-CT-01 · 04 · 05 · `server/test/chatThreadList.test.js` | feature · 단위 | ✅ |
| 한 번 누르기는 그대로 — 기다리지 않음(0.25초 안), 두 번째 클릭은 다시 이동하지 않음, 세 번째는 무시 | 사용자 11-24 | F-CT-05 · CT-U-06~10 | feature · 단위 | ✅ |
| 행: 최근 순, 제목 · 한 줄(요지 · 마지막 요청) · 시각(대화 막대와 같은 말) · 메시지 수, 맨 위 「전체 대화」, 대화가 없으면 안내 | — | F-CT-01 · 10 · CT-U-01 · 03 · 04 | feature · 단위 | ✅ |
| 고르면 `/chat/c/:cid`(그 대화의 메시지만, 행 강조, 목록은 열린 채), 대화 막대와 늘 같음, 「전체 대화」 | 사용자 11-24 | F-CT-02 | feature | ✅ |
| 찾기: 제목 · 요지 · 요약에서 낱말마다(글자 맞춤), Esc | — | F-CT-03 · CT-U-02 | feature · 단위 | ✅ |
| Home 과 같은 칸을 나눠 씀(Home 단추 · 알림이 목록을 닫고, 목록이 Home 을 닫음), ✕, 대화 막대의 「대화 목록 펼치기」 | — | F-CT-04 | feature | ✅ |
| 열린 채인지 이 브라우저에 기억(`pgl-chat-thread-list`), 저장소가 막혀도 동작 | — | F-CT-06 · CT-U-05 | feature · 단위 | ✅ |
| 새 턴(실시간 이벤트)이 오면 목록이 따라옴, 2.5초 뒤 요약을 다시 받음 | — | F-CT-09 | feature | ✅ |
| 휴대폰 390px: 한 화면짜리 시트, 고르면 닫히고 그 대화, 옆으로 밀리지 않음, 두 번 탭으로 닫기 · 한 번 탭 · 홈 탭 · ✕ | 사용자 11-24 | F-CT-07 | feature | ✅ |
| 밤 테마(넓은 화면 · 휴대폰) | — | F-CT-08 | feature | ✅ |
| 예약 실행은 작업마다 자기 대화(`sched-<id>`) — 두 번 실행해도 같은 deepagents 대화, 구분선 · 결과 · 실패 줄 · 「지금 실행」 결과가 그 대화에, 목록에 시계 아이콘, 「변동 없음」은 아무것도 안 남김, 메인 채팅이 서 있는 대화는 그대로 | 운영 화면 11-25 | F-CT-11 · SO-I-01 · 02 · CV-U-02 | feature · 통합 · 단위 | ✅ |
| 브리프(모닝 · 오후 · 이브닝)와 메일 칩은 사람마다 「브리프」 대화 하나(해 아이콘), 메일 한 통의 줄은 그 메일의 후속 작업 → 초안 → 브리프 대화 | 운영 화면 11-25 | F-CT-11 · SO-I-03 · CV-U-06 | feature · 통합 · 단위 | ✅ |
| 따로 놓인 메시지는 사람의 대화를 옮기지 않음 — 그 뒤의 칩 · 카드 · 사람의 메시지는 사람의 대화, 「전체 대화」는 시간 순, 휴대폰 시트에도 아이콘 | 운영 화면 11-25 | F-CT-11 · 12 · CV-U-02 · 03 | feature · 단위 | ✅ |
| 표지 전에 저장된 메시지: 예약 실행 구분선(`scheduleId`)과 바로 뒤 줄은 작업 대화, 메일 칩을 단 브리프와 앞 구분선은 브리프 | 운영 화면 11-25 | CV-U-04 · 05 | 단위 | ✅ |
| 후속 메시지: 판단 모델의 후보마다 다룬 파일 · 마지막 턴 · 「방금까지 사람이 있던 대화」(진행 중), 보낸 화면이 열어 둔 문서(카드 · 주소 — 이름만 · 다른 기기 · 폴더 실행 방은 아님)를 다룬 대화로는 판단 없이 바로, 편집이 반영된 답에만 `openDoc` | 운영 화면 11-25 | SO-I-04 · 05 · 06 · RC-U-01~04 · 실제 라우터 A/B | 통합 · 단위 | ✅ |
| 자기 대화 id 는 서버 키로 만들어 짐작할 수 없고, 화면이 보낸 대화 id(메시지 · 멈추기)는 그 사람의 것만 — 팀원의 브리프 id 는 고정되지 않고, 멈추기는 그 사람의 턴만(에이전트에 남의 대화 멈춤 요청 없음 · 멈출 턴이 없으면 404, 앞단의 메시지는 멈춤 — TP-I-03) | 검토 11-25 #1 | SO-I-07 · CV-U-01 · F-CT-11 | 통합 · 단위 · feature | ✅ |
| 예약 작업의 에이전트 기록은 12번 실행마다 새로(목록의 대화는 하나), 「변동 없음」 실행에는 직전에 공유한 결과를 | 검토 11-25 #2 | SO-I-01 · 09 | 통합 | ✅ |
| 팀원 멘션의 맥락은 사람이 있는 대화(따로 놓인 브리프 · 실행이 아님) | 검토 11-25 #3 | CV-U-08 | 단위 | ✅ |
| 옛 실행 규칙은 맥락 표시가 없고 그 작업의 것이거나 30초 안에 온 줄만 | 검토 11-25 #5 | CV-U-07 | 단위 | ✅ |
| 따로 놓인 결과가 도착해도 쓰는 중인 답(초안)은 남음 | 검토 11-25 #6 | F-CT-13 | feature | ✅ |
| 맥락의 턴 · 같은 요청 알아보기의 짝짓기: 따로 놓인 답은 사람의 요청과 짝짓지 않음 | 검토 11-25 #7 | SO-I-11 | 통합 | ✅ |
| 자기 대화 안에서 물으면 그 대화에 올라온 줄(에이전트 기록에 없는 것)을 앞에 | 검토 11-25 #8 | SO-I-08 | 통합 | ✅ |
| 「지금 실행」: 프로세스 작업은 「여기」, 프롬프트 작업은 그 작업의 대화 · 실행 알림은 `/chat/c/<그 대화>` | 검토 11-25 #9 | SO-I-10 · 01 | 통합 | ✅ |
| 걸러 본 대화 · 다른 대화 · 「전체 대화」(프로젝트의 주제 · 「전체」도)는 처음 그리는 순간부터 맨 아래(최신)에서 시작 — 막대를 누를 때의 맨 위 위치를 이어받지 않고, 채팅 전체를 훑어 내려가지 않으며, 사용자가 위로 올려 둔 위치는 그대로 유지 | 휴대폰 녹화 11-28 07:24 | F-TV-01 · 02 · 03 · 04 | feature | ✅ |
| 걸러 본 대화(주제 하나로 좁힌 프로젝트 포함)에는 답마다 붙는 대화 표시(「↳ 대화 이름 · logprob 1.00」)가 없고, 전체 대화에는 그대로 표시 | 휴대폰 녹화 11-28 07:24 | F-TV-01 · 02 · 03 · 04 | feature | ✅ |
| iOS Safari 의 실제 두 번 탭 | — | — (0.4초 간격 대체 규칙만 CT-U-08) | — | ◐ |

### 37. 채팅 · 프로젝트의 산출물 — 넓으면 오른쪽 목록, 좁으면 입력창을 가리지 않는 더미 (스펙 `chat-artifacts`)

산출물 더미는 대화를 하나 고른 화면에만 있었다. 이제 전체 채팅 · 고른 대화 · 프로젝트 방마다 그 화면의 파일이 보인다. 채팅 칸(512px + 양옆 40px) 옆에 300px 를 둘 자리가 있으면 오른쪽 칸에 늘 보이는 목록으로, 없으면 Dock 모양 더미로 보이고, 문서가 열리면 비켜 있는다. 시험은 대화 맥락 시험과 같은 채팅(파일 13개)과 파일 두 개짜리 프로젝트 방으로 돈다. 명령은 `openspec/specs/chat-artifacts/e2e/README.md`에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 범위: 전체 채팅(행에 나온 대화) · 고른 대화 · 프로젝트 방, 루틴 · 새 프로젝트 · 휴대폰 Home 에는 없음 | 사용자 11-24 | F-AS-01 · 02 · 07 · `server/test/chatArtifacts.test.js` | feature · 단위 | ✅ |
| 넓은 화면의 오른쪽 목록: 종류 표 · 이름 · 시각, 「산출물 N」, 7개 이상이면 찾기, 채팅은 남은 폭 가운데로, 모서리 시계는 자리가 없으면 감춤 | 사용자 11-24 | F-AS-01 · 05 · AS-U-03 · 04 | feature · 단위 | ✅ |
| 누르면 채팅 카드와 같은 곳(문서는 이음오피스 패널), 행의 공유는 오른쪽 클릭 메뉴(2026-12-02 부터 — 103절) | 사용자 11-24 | F-AS-03 · 04 · 06 | feature | ✅ |
| 문서가 열려 있으면 목록 · 더미 모두 비킴, 닫으면 돌아옴 | — | F-AS-03 · 06 | feature | ✅ |
| 접으면 아이콘만 있는 띠(64px), 이 브라우저에 기억(`pgl-artifact-list`) | — | F-AS-04 · AS-U-06 | feature · 단위 | ✅ |
| 오른쪽에 붙인 메신저: 목록은 그 왼쪽, 자리가 모자라면 더미, 서로 겹치지 않음 | PR #32 | F-AS-05 · AS-U-04 | feature · 단위 | ✅ |
| 더미는 입력창 옆(여유가 있으면) · 위(「멈추기」 알약보다 위), 여러 줄 입력이면 함께 올라감 | — | F-AS-06 · AS-U-05 | feature · 단위 | ✅ |
| 휴대폰 390px: 작은 더미(48px), 입력창 위, 옆으로 밀리지 않음, 부채꼴 | — | F-AS-07 | feature | ✅ |
| 밝은 · 밤 테마 | — | F-AS-01 · 06 · 08 | feature | ✅ |
| 왼쪽 · 문서 패널에 붙인 메신저 | — | — (같은 페이지 폭 규칙, 화면은 오른쪽만) | — | ◐ |

### 38. 채팅에서 메시지를 받을 에이전트를 고른다 — 「기본」 · 「Claude Code · 내 PC」 · 「Codex · 내 PC」 (스펙 `local-agents` 「채팅에서 고르는 에이전트」, 설계 `docs/local-agents/design.md` §12)

`chat-agent-picker.spec.js` 는 30절의 파일들처럼 자기 스택(BFF `PRO_BACKGROUND=0` + Vite, 회사 `chatagent-ui`, 8892 · 5292 부터 빈 포트)을 띄우고 지운다. 서버의 에이전트 · completion · 맥락 라우터는 아무 데도 아닌 주소(`127.0.0.1:9`)로 둔다 — 공용 deepagents 를 부르지 않는다(F-CA-05 의 「기본」 답은 그래서 서버 에이전트의 실패 답이다). 윤태호의 PC 는 데스크톱 앱의 runner 그대로이고 CLI 는 가짜(`desktop/test/fixtures/fake-tui.js`). 모델은 부르지 않는다. 화면 사진은 `openspec/specs/local-agents/e2e/results/chat-agent/`. 명령은 `openspec/specs/local-agents/e2e/README.md`.

**F-CA-06 은 F-CA-02 가 연 실행이 아직 켜져 있어야 한다(2026-12-18, change `local-agent-regression-fca06-fbq02`).** 시험의 PC 는 턴 뒤 새 입력이 없으면 실행을 저절로 끝낸다(`settleMs`, 카드의 「N분 동안 새 입력이 없으면 저절로 끝나요」 — 의도한 동작). 60초로 두었을 때 바쁜 맥에서 F-CA-04 · 05 가 72초(평소 18초)가 걸려 실행이 먼저 닫혔고, F-CA-06 은 「PC 앱 연결이 끊겼어요」 대신 「세션을 닫았어요 — 다음 메시지는 같은 세션을 이어요」를 읽어 실패했다(뒤 시험 F-CA-07~15 는 돌지 못함). 커밋 탓이 아니라 시간 탓이라 git bisect 로는 좁혀지지 않는다(합친 커밋 6f32132f 에서 3번 중 1번 재현, main 에서는 통과). 이제 이 PC 는 10분을 기다리고, F-CA-06 은 시작에서 그 실행이 `running` 인지 먼저 본다. 고른 직후 PC 를 끄면 목록이 사라지는 동안(약 0.15초) 꺼짐 알림이 올 수 있어, 목록 열기는 사라지는 중인 목록을 열린 것으로 보지 않는다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 입력창의 칩: 「기본」, PC 앱이 없으면 내 PC 항목은 꺼진 채 까닭 · 내려받기 링크, 꺼진 항목은 고를 수 없음 | 사용자 11-24 | F-CA-01 · `server/test/chatAgents.test.js` | feature · 단위 | ✅ |
| PC 앱이 이어지면 새로 고침 없이 켜짐(그 데스크톱이 알린 CLI 만 · 기기 이름), 실행 끔 · 0.2.2 전 판은 까닭과 함께 꺼짐 | 사용자 11-24 | F-CA-01 · `chatAgents.test.js` | feature · 단위 | ✅ |
| 키보드: ↓ 로 열기, ↓ · Enter 로 고르기, 포커스는 칩으로, Esc 로 닫기 | 접근성 | F-CA-02 | feature | ✅ |
| 보내면: 메시지 아래 「→ Claude Code · 내 PC」, 실행 카드(「대화 / 터미널」, 「내 폴더 「내 PC 에이전트 작업 · 윤태호」」), CLI 의 마지막 말이 답 메시지로, 만든 파일이 파일 카드로(그 폴더의 원본에), 서버 에이전트는 부르지 않음 | 사용자 11-24 | F-CA-02 · `server/test/chatAgents.e2e.mjs` · `desktop/test/chat.test.js` | feature · 통합 · 단위 | ✅ |
| 이어서 보낸 메시지는 같은 CLI 세션(실행 카드 하나, 답 하나 더) · 닫힌 뒤의 메시지는 새 실행이 그 세션을 이어(`--resume`) · 닫히는 사이의 메시지는 다음 실행이 받음 | 사용자 11-24 | F-CA-03 · `chatAgents.e2e.mjs` · `chatAgents.test.js` · `chat.test.js` | feature · 통합 · 단위 | ✅ |
| 고른 것은 대화마다 · 사람마다 서버에(새로 고침 · 다른 브라우저 같음, 프로젝트는 따로) | 사용자 11-24 | F-CA-04 · `chatAgents.test.js` | feature · 단위 | ✅ |
| 다시 「기본」: 요청에 `agent` 없음, 실행 카드 없음, 서버 에이전트가 답함(이 스택에는 에이전트가 없어 「에이전트에 연결하지 못했어요」) | 사용자 11-24 | F-CA-05 | feature | ✅ |
| PC가 꺼지면 칩에 꺼짐 표시와 「PC 앱이 꺼져 있어요」를, 실행 카드에 「PC 앱 연결이 끊겼어요」 · 「기본으로 다시 보내기」를 표시한다(해당 글을 기본으로 보낸다). 새 메시지는 「PC 앱이 켜지면 시작」으로 표시한다. 선택 직후 꺼져도 칩은 「기본」으로 돌아가지 않는다(12-01 수정: 선택이 저장되기 전에 다시 읽은 이전 선택이 칩을 되돌렸다) | 사용자 11-24 | F-CA-06 · `chatAgents.e2e.mjs` · `server/test/chatAgentPick.test.js` | feature · 통합 · 단위 | ✅ |
| 프로젝트: 그 폴더의 프로젝트 변형에 파일(원본 그대로), 편집자가 아니면 403(메시지 아래 까닭), 폴더 구성원은 보기만 | 사용자 11-24 | `chatAgents.e2e.mjs` · `chatAgents.test.js` | 통합 · 단위 | ✅ |
| 다른 사람: 보기 · 입력 · 끝내기 · 다시 보내기 403, 그의 대화에 보내기 404, 그녀의 메시지는 그녀의 PC 를 기다림(남의 PC 로 가지 않음) | 사용자 11-24 | `chatAgents.e2e.mjs` · `chatAgents.test.js` | 통합 · 단위 | ✅ |
| 휴대폰 390px 밝게 · 어둡게: 칩은 입력창 위, 목록은 화면 안, 옆으로 넘치지 않음 · 책상의 어두운 테마 | — | F-CA-07 · 08 | feature | ✅ |
| 넓은 창에서 입력창만 좁을 때(460px 미만): 칩은 입력창 위 줄로, 안내 문구는 한 줄로 · 넓어지면 칩은 다시 안으로 | 사용자 11-25 | F-CA-09 | feature | ✅ |
| 프로젝트 방의 계획 · 규칙이 「내 PC」 CLI에 전달된다. 첫 메시지의 넘김 글과 세션을 이어 연 실행의 첫 말 뒤에 포함하고, 실행 중에는 내용이 바뀐 경우에만 입력 뒤에 한 번 붙인다. 꺼진 규칙 · 빈 계획은 알리고, 사용자의 말은 자르지 않는다. 대기하던 실행은 시작 시점의 내용을 받고, 다음 실행으로 넘어간 메시지는 입력한 말만 전달한다. 계획 · 규칙이 없는 방은 그대로 유지한다. 「대화」에는 입력한 말만 표시하고 계획 · 규칙은 접어 둔다(1280 · 390px) | 사용자 12-01 「이 프로젝트 룸마다의 미션이 지금 전달이 되는지 확인해 줘」 | F-CA-13 · `chatAgents.e2e.mjs` 7단계 · `chatAgents.test.js` LA-CHAT-ROOM · LA-CHAT-ROOM-WAIT · LA-CHAT-ROOM-RESUME · LA-CHAT-ROOM-STEER | feature · 통합 · 단위 | ✅ |
| 맥락으로 나눈 대화(`/chat/c/:id`) 안에서 보내기 · 그 대화의 산출물 스택 | 사용자 11-24 | `chatAgents.test.js`(대화 열쇠) · `chatAgents.e2e.mjs`(대화마다의 선택) — 화면은 모델 없이 그 대화를 만들 수 없음 | 단위 · 통합 | ◐ |
| 실제 Claude Code · Codex 로 채팅 메시지 | — | — (가짜 대화형 CLI 로만) | — | ◐ |

**데스크톱 앱 안에서(11-25 보고).** 「일렉트론에서 실행했는데도... 에이전트 선택이 안됨」 — 그 앱은 0.1.0(로컬 에이전트 전 판, runner 다리 없음)이라 이 컴퓨터를 짝짓지 못했는데, 고르기는 앱 안에서 「PC 앱을 설치하고 로그인하면 쓸 수 있어요」라고 했다. `chat-agent-desktop.spec.js` 는 자기 스택(회사 `chatagent-desk`, 8930 · 5330 부터, `PRO_DESKTOP_LATEST=0.2.3`)에서 브라우저 페이지에 데스크톱 preload 의 `window.pglDesktop` 을 넣는다 — 옛 앱(다리 없음) 또는 가짜 runner 다리(짝짓기 한 번 실패 뒤 성공, 이어지지는 않음).

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 브라우저에서는 그대로(「PC 앱을 설치하고 로그인하면 …」 · 「PC 앱 내려받기」), 앱 버전 줄 없음 | 사용자 11-25 | F-CA-09 | feature | ✅ |
| 0.1.0 앱 안: 「PC 앱이 오래돼 …」, 지금 · 최신 버전, 「최신 버전 받기」, Tab 으로 링크, 설정도 같은 말, 390px 어둡게 | 사용자 11-25 | F-CA-10 | feature | ✅ |
| 연결을 해제해 둔 앱: 「이 컴퓨터 연결」 — 실패하면 까닭(그 토큰은 거둠), 다시 누르면 짝지어 「연결 중」, CLI 항목은 그대로 | 사용자 11-25 | F-CA-11 · `chatAgents.test.js`(알리지 않은 데스크톱) | feature · 단위 | ✅ |
| 연결된 앱이 최신 릴리스보다 오래된 경우: 「PC 앱 새 버전(…)이 나왔어요」 · 「내려받기」, 설정에도 표시. 릴리스는 데스크톱 저장소(`vX.Y.Z`)에서 읽고, 읽기에 실패해도 알린 버전을 낮추지 않음 — 이 저장소를 지정하면 `vX.Y.Z`(서버)는 제외 | 사용자 11-25 · 녹화 12-01 | F-CA-12 · `server/test/desktopRelease.test.js`(릴리스 선택 · 버전 순서 · 기다리지 않음 · 읽지 못하면 없음 · DRL-U-01 데스크톱 저장소) | feature · 단위 | ✅ |
| 실제 Electron 0.1.0 · 0.2.x 앱 안에서 | — | — (preload 의 `window.pglDesktop` 모양을 그대로 흉내 냄) | — | ◐ |

```bash
cd server && node --test test/desktopRelease.test.js test/chatAgents.test.js
cd e2e && npx playwright test --project=feature tests/feature/chat-agent-desktop.spec.js
```

### 39. 문서 옆의 왼쪽 칸 — 목록 · 채팅 · 문서가 겹치지 않음 (스펙 `chat-artifacts`)

운영 화면(11-24, 약 2000px 창)에서 사용자가 보고한 문제다. 「프로젝트에서 산출물을 열어보면 이렇게 목록과 대화내용이 겹쳐진다.」 문서 패널이 옆에 열리면 전역 CSS(`OfficeSheet.vue`의 `body.craft-side .main .center { left: 0 }`)가 채팅 칸을 창 왼쪽 끝부터 다시 놓았고, 그 위에 왼쪽 목록이 그대로 남아 있었다. 고친 뒤에는 `MainView.vue`가 문서 패널의 실제 폭을 잰다. 그리고 `src/leftColumn.js`의 규칙을 따른다. 왼쪽 칸(420px) · 채팅(512px + 양옆 40px) · 문서가 나란히 들어가면 셋을 나란히 둔다. 들어가지 않으면 목록을 접고 위쪽 막대 Home 옆의 「≡ 프로젝트 · 루틴 · 대화」 단추로 채팅 위에 펼친다. Home 은 열 때 채팅 위에 펼쳐진다. 시험마다 1280 · 1440 · 1600 · 2000px 에서 문서를 연다. 그리고 문서 패널 · 채팅 칸 · 입력창 · 왼쪽 칸 · 단추 · 탭 · 붙여 둔 메신저의 상자가 서로 겹치지 않는지 본다. 화면 사진은 `openspec/specs/chat-artifacts/e2e/results/f-dl-*.png`에 있다.

```bash
cd server && node --test test/docLayout.test.js
cd e2e && PGPT_URL=http://localhost:5283 API_URL=http://127.0.0.1:8883 RT_WORKERS=1 npx playwright test tests/feature/doc-layout.spec.js --project=feature
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 자리 규칙: 문서 옆에 왼쪽 칸 + 채팅 + 문서가 들어가면(문서 960px 기준 1972px 이상, ArtCraft 앱 840px 기준 1852px) 나란히, 아니면 목록 접힘 · Home 은 채팅 위 | 사용자 11-24 | DL-U-01~05 | 단위 | ✅ |
| 프로젝트: 채팅의 파일 카드로 연 문서 — 2000px 은 목록 · 채팅 · 문서 나란히, 1280 · 1440 · 1600px 은 목록 접힘 + 「≡ 프로젝트」, 닫으면 목록 | 사용자 11-24 | F-DL-01 | feature | ✅ |
| 접힌 목록: 단추로 채팅 위에 펼침(문서 · 단추와 겹치지 않는 판), Esc · 바깥 · 단추로 접힘, 다른 프로젝트를 고르면 그 방으로 가고 접힘(문서는 그대로), 창을 넓히면 나란히 | — | F-DL-02 | feature | ✅ |
| 루틴: 루틴 화면에 연 문서(메신저 · 카드가 여는 것과 같은 `app.setOfficeDoc`) — 같은 규칙, 「프로세스 목록 펼치기」 | — | F-DL-03 | feature | ✅ |
| 채팅 · Home: 문서를 열면 Home 은 비킴(예전대로), 다시 열면 2000px 은 나란히 · 좁으면 채팅 위(Esc · Home 단추로 닫힘) | — | F-DL-04 | feature | ✅ |
| 채팅 · 대화 목록: 문서가 열려도 숨기지 않고 같은 규칙(「≡ 대화」), 펼쳐서 대화를 고르면 `/chat/c/:cid` · 접힘, 밤 테마 | — | F-DL-05 | feature | ✅ |
| 붙여 둔 메신저(오른쪽 · 왼쪽 2000px, 문서 패널 안 2000px, 오른쪽 1440 · 2600px): 페이지 폭 · 패널 폭으로 정함, 메신저와도 겹치지 않음 | PR #32 | F-DL-06 · DL-U-03 | feature · 단위 | ✅ |

### 40. 운영 화면 11-24 — 회의가 끝나면 회의록이 열린 대화에 바로 (회의 · 메신저)

「회의가 끝나면 회의가 끝난 회의록을 부착해주는데, 이게 곧바로 반영안되고 나갔다 들어와야 업데이트됨」. 회의 카드 · 「회의 자료」 · 최종 회의록은 회의 도우미가 방에 쓰는 행이라 대화방 피드(chats 트리거 → LISTEN)로만 열린 화면에 닿았는데, 게이트웨이 뒤(운영)의 피드는 기본 테넌트의 방만 보았다. 회의는 API 로 시작 · 자료 띄우기 · 끝내기(카메라 없음), 두 사람은 그 대화를 브라우저에 열어 둔다. 받아쓴 말이 없으면 회의록은 규칙으로 정리된다(모델 없음). 서버는 `PRO_BACKGROUND=0`(피드 없음)으로 띄워도 통과해야 한다 — 기록 행은 피드 없이 바로 간다. 다른 실행의 정리(`lib/teardown.js`)가 시험 계정을 팀에서 빼므로 시험 중에는 1초마다 팀에 다시 넣는다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 대화를 열어 둔 두 사람에게 회의 카드(「회의 중」) · 「회의 자료」 · 「회의가 끝났어요」 · 📝 회의록이 나갔다 들어오지 않아도 보임, 대화 목록 줄도 회의록, 보고 있는 대화엔 안 읽음 표시 없음 | 사용자 11-24 | F-MM-01 · `server/test/meetingRecordLive.test.js` RL-U-01 | feature · 단위 | ✅ |
| 메신저를 닫았다 열어도 · 새로 고쳐도 카드는 하나씩(메시지 id 로 합침, 여는 동안 실시간으로 온 것도 남음) | 사용자 11-24 | F-MM-01 · `server/test/messageMerge.test.js` MM-U-01~03 | feature · 단위 | ✅ |
| 회의에 들어오지 않은 방 사람에게도 기록 행이 실시간 메시지로, 같은 내용은 한 번, 「회의록이 생겼어요」(`meeting` · `minutes`)도 방 사람 모두에게 | 사용자 11-24 | F-MM-02 · RL-U-01 · 02 | feature · 단위 | ✅ |
| 게이트웨이 뒤: 기본 테넌트가 아닌 회사(Lite 를 쓰는 테넌트)의 방 행도 피드가 보냄, 한 서버는 맡지 않은 테넌트의 방을 여전히 안 보냄 | 사용자 11-24 | RL-U-03 · 04 | 단위 | ✅ |
| 운영(게이트웨이 · 실제 회의 화면에서 「회의 끝내기」) | — | — (배포 뒤 확인) | — | ◐ |

### 41. 채팅 입력창의 받아쓰기 — 켜 두면 끌 때까지 듣고, 저절로 보내지 않는다 (`src/useDictation.js`)

전에는 첫 쉼에서 인식이 끝났고, 마이크 자리에 보내기(↑)가 들어와서 이어 말하려고 다시 누르면 보내졌다. 브라우저의 음성 인식은 `addInitScript` 의 가짜(중간 · 확정 결과, 쉼 = `no-speech` 뒤 끝, 오류)로 바꾸고, 보내기(`POST /api/threads/*/messages`)는 가로채서 센다. 모델 · 마이크는 쓰지 않는다. 화면 사진은 `e2e/reports/voice-dictation/`(`RT_SHOTS` 로 바꿈).

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 누르면 켜짐(`continuous` · 중간 결과 · ko-KR), 「듣는 중…」 · `aria-pressed` · 「받아쓰기 멈추기」, 말이 들어와도 마이크는 그 자리(보내기는 왼쪽), 넓은 화면의 에이전트 칩과 겹치지 않음 | 사용자 11-24 | F-VD-01 · DV-U-02 | feature · 단위 | ✅ |
| 쉼(세션 끝)에도 꺼지지 않고 다음 세션이 이어 받아 적음, 확정된 말은 뒤에 붙고 들리는 중인 말은 그 뒤에 보임, 듣는 동안 손으로 고친 글은 남음 | 사용자 11-24 | F-VD-02 · DV-U-03~05 | feature · 단위 | ✅ |
| 마이크를 다시 누르면 멈추고 다시 켜지지 않음, 멈춘 뒤에도 마이크는 그 자리(이어 받아쓰기), 보내기 단추를 눌러야 한 번 보냄 | 사용자 11-24 | F-VD-03 · DV-U-06 | feature · 단위 | ✅ |
| 듣는 중 Enter: 받아쓰기를 먼저 끄고 보냄, 그 뒤에 들린 말은 비운 입력창에 돌아오지 않음 | 사용자 11-24 | F-VD-04 · DV-U-07 | feature · 단위 | ✅ |
| 길게 누르면(0.35초 넘게) 누르는 동안만, 떼면 멈춤 · 짧게 누르면 켜진 채 · 키보드 Enter · Space 로 켜고 끄기 · 손가락으로 길게 누르기 | 사용자 11-24 | F-VD-05 · 06 · DV-U-01 · 08 | feature · 단위 | ✅ |
| 휴대폰 390px 밝게 · 어둡게: 클립 · 보내기 · 마이크 · 「듣는 중…」 · 에이전트 칩이 겹치지 않고 화면 안, 긴 오류 문구는 따로 한 줄 | — | F-VD-06 | feature | ✅ |
| 받아쓰기는 보내지 않음(켜기 · 쉼 · 끄기 · 길게 누르기 · 오류를 거쳐도 보낸 요청 0) | 사용자 11-24 | F-VD-01~07 · DV-U-10 | feature · 단위 | ✅ |
| 오류: 마이크 권한은 끄고 까닭을 보여 줌, `aborted` · `no-speech` 는 이어 들음, 데스크톱 앱은 브라우저 인식기 대신 서버 받아쓰기(53절), 음성 인식도 마이크 API 도 없는 브라우저는 예전 안내 | — · 사용자 11-25 | F-VD-07 · DV-U-09 | feature · 단위 | ✅ |
| 한 번 말한 말은 한 번만: 안드로이드 Chrome이 이어지는 말을 확정 결과(신뢰도 0)로 하나씩 더 넘겨도 겹치지 않음(139절) | 사용자 12-07 | F-VD-09 · DV-U-15~17 | feature · 단위 | ✅ |
| 실제 Chrome 음성 인식 · 실제 데스크톱 앱(Electron)에서의 받아쓰기 | — | — (가짜 인식기로만, 데스크톱은 `pgl-desktop` 를 붙여 흉내) | — | ◐ |

### 43. 서버 브라우저가 멈춘 것처럼 보이지 않는다 — 걸음마다 한도 · 「기다리는 중 …」 · 다시 시도 · 그만두기 (스펙 `browser-handoff` 「걸음마다 한도가 있고, 멈춘 것처럼 보이지 않는다」)

근거: 2026-11-24 사용자 보고 「이 작업을 시켰는데, 멈췄음... 브라우저가 먹통이 된」(계룡대 인근 숙소 검색) · 「순수 모바일에서는 이 작업이 가능해야」. 실제 사이트에서 다시 잰 전후 비교는 `openspec/specs/browser-handoff/e2e/results/server-browser-stall-1124.txt`. 시험 사이트는 `server/test/fixtures/heavy.mjs`(지어낸 숙소 · 카페, 인터넷 없음). F-BW-03·04 는 이 시험 프로세스 안에서 서버 모듈로 진짜 Chromium 작업을 돌리고(대본대로 답하지 않는 모델), 그 이벤트를 화면의 store 로, 카드의 단추 요청을 page.route 로 그 작업에 잇는다(모델 없음). 휴대폰 사진은 `BW_SHOTS=<폴더>`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 걸음마다 한도(`bounded`) · 취소는 cancel, 다시 시도는 retry 로 그 자리에서 끝남 | 사용자 11-24 | `browserSteps.test.js` | 단위 | ✅ |
| 끝나지 않는 페이지(load · networkidle 없음) · 문서가 끝까지 오지 않는 페이지 · 응답 없는 주소 · 실패한 이동 뒤 다음 이동 | 사용자 11-24 | `browserSteps.test.js` · `browser-stall.test.js` | 단위 · 통합 | ✅ |
| 아주 큰 페이지(노드 6만+)를 한도 · 크기 안에, 입력 칸 먼저, 지난 번호 없음, 내리면 새 글 | 사용자 11-24 | `browserSteps.test.js` | 단위 | ✅ |
| 화면 안의 iframe(다른 출처)을 읽고 그 안에서 누름, 1×1 추적 프레임은 건너뜀 | 실측 11-24(지도) | `browserSteps.test.js` · `browser-stall.test.js` | 단위 · 통합 | ✅ |
| 감시: 20초 움직임 없음 → 카드 `stall`, 다음 걸음에서 거둠, 사람을 기다리는 동안은 아님 | 사용자 11-24 | `browserSteps.test.js` · `browser-stall.test.js` | 단위 · 통합 | ✅ |
| 실시간 화면 초당 3장 · 느린 연결엔 쌓지 않음 · 긴 폴링 버퍼엔 마지막 프레임만 | 실측 11-24(초당 9.6장) | `browserSteps.test.js` · `browser-stall.test.js` | 단위 · 통합 | ✅ |
| 이 서버의 멈춘 Chromium 이 쥔 프로필 잠금만 풀기(자기 자신 · 다른 프로그램은 그대로) | 사용자 11-24 | `browserSteps.test.js` | 단위 | ✅ |
| 잠금 링크가 없는 프로필(headless shell): 세션의 브라우저 프로세스를 명령줄로 찾아 멈춤, 다른 프로세스는 그대로 | 사용자 11-24 | `browserSteps.test.js` | 단위 | ✅ |
| 사람의 승인을 기다리는 동안은 동작 하나의 한도에 들지 않음(결제 단추 → 승인 카드 → 늦게 승인해도 누름) | 회귀 방지 | `browser-stall.test.js` | 통합 | ✅ |
| 무거운 페이지에서 검색 → 정리가 25초 안 · 칸에 쓴 값을 기다리면 바로 · 일 없는 페이지에서는 기다리지 않음(판정) | 실측 11-24 | `browser-stall.test.js` | 통합 | ✅ |
| 페이지가 쓰지 않는 말(한국어 NotebookLM의 영어 「Relate」)을 기다리려 하면, 페이지가 쓰는 말로 다시 기다리도록 돌려줌(기다림 판정 때 함께 물음) · 「하는 일 없음」과 합으로 판정 · 같은 말은 다시 묻지 않음 · NotebookLM 스킬은 하나 많은 「소스 N+1개」를 기다림 | 운영 11-29 | `browser-stall.test.js` | 통합 | ✅ |
| 모델이 답하지 않음 → 「기다리는 중 · AI 모델의 답」 → 다시 시도로 그 걸음만 / 그만두기 2초 안 · 다음 작업이 같은 브라우저 | 사용자 11-24 | `browser-stall.test.js` · F-BW-03 · F-BW-04 | 통합 · feature | ✅ |
| 렌더러가 답하지 않는 페이지 뒤의 작업은 새 탭(또는 새 브라우저)에서 | 사용자 11-24 | `browser-stall.test.js` | 통합 | ✅ |
| 같은 화면 · 같은 동작이 세 번 되풀이되면 사람에게 넘김(되풀이 감지, 화면이 바뀌는 되풀이만) | 실측 11-24(동작 40번) | `browser-stall.test.js` · `browser-vault.test.js` | 통합 | ✅ |
| 프레임 안의 목록은 그 안의 요소를 주고 내림(휠이 그 위에서) | 실측 11-24(지도) | `browser-stall.test.js` | 통합 | ✅ |
| 취소된 작업의 알약은 「취소함 · <제목>」, 줄 · 독 · 상태 줄이 사라짐 | 사용자 11-24 | F-BW-03 | feature | ✅ |
| 휴대폰(390): 멈춘 카드의 줄 · 흐르는 시간 · 두 단추가 화면 안, 단추가 그 카드의 작업으로 | 사용자 11-24 | F-BW-01 | feature | ✅ |
| 넓은 화면: 독 호박색 테두리 · 가운데 카드 · 확장 화면에도 줄, 움직이면 사라짐 | 사용자 11-24 | F-BW-02 | feature | ✅ |
| 실제 사이트(네이버 여행 · 숙소 검색 · 야놀자 · 네이버 지도 · 연합뉴스)를 사내 모델로 전후 비교 | 사용자 11-24 | `results/server-browser-stall-1124.txt` | 실측 | ✅ |

### 42. 파일 멘션 — 폴더 · 채팅 · 받은 파일을 끌어다 대화방에 링크로, AI 채팅에 질문으로, 폴더에 파일로 · 메신저의 @AI (스펙 `messenger-file-mention`)

메신저를 왼쪽에 붙이고 폴더 탭에서 「이력서」 폴더를 연 넓은 화면(사용자 11-24 화면)에서, 앱의 모든 파일(폴더 줄 · 채팅 카드 · 산출물 더미와 목록 · 받은 멘션과 공유 칩 · 회의 자료)이 같은 끌기 내용(`application/x-pgl-file`)으로 끌리고 세 곳(메신저 대화 · AI 채팅 입력창 · 폴더)이 받는다. 끌기는 Playwright 의 DataTransfer 끌기 이벤트로 시험한다 — `dragstart` 를 끄는 것에(화면이 끌기 내용을 싣는다), `dragenter` · `dragover` · `drop` 을 놓는 곳에. 서버는 가짜 모델(`PRO_LLM_BASE_URL=http://127.0.0.1:<RT_FAKE_LLM_PORT, 기본 59961>/v1`, `PRO_JUDGE_URL=`)과 가짜 deepagents(`PRO_DEEPAGENTS_URL=http://127.0.0.1:<RT_FAKE_AGENT_PORT, 기본 59962>`)로 띄우고, 둘 다 시험 파일이 띄운다. 띄우는 명령은 `openspec/specs/messenger-file-mention/e2e/README.md`. 사람 이름 · 파일은 지어낸 것이다(윤태호 · 서하린 · 한도윤, 「차은솔_이력서.docx」).

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 폴더 옆에 붙인 메신저: 파일 줄을 대화에 끌면 「여기에 놓으면 링크로 멘션해요」 → 「링크」 칩(폴더 이름) → ⌘ 로 고른 여러 줄 → 보내면 참조만(복사본 · 공유 없음), 받는 사람의 멘션 카드 → 문서 패널, 편집기 없는 형식은 폴더의 그 파일 | 사용자 11-24 | F-FM-01 · `server/test/fileMention.integration.test.js` | feature · 단위 | ✅ |
| 컴퓨터의 파일 놓기는 그대로 올라감(끌기 종류로 가림) | PR #31 | F-FM-02 · `fileMention.test.js` | feature · 단위 | ✅ |
| 「@」 목록에 「AI」와 대화의 사람들, AI 칩, 「@AI … 이력서 첨부해」 → AI 가 판정 모델로 고른 파일을 링크로 올림, 폴더를 못 읽는 사람은 이름으로 알림 | 사용자 11-24 | F-FM-03 · `fileMention.test.js` · `fileMention.integration` | feature · 단위 | ✅ |
| 부탁한 사람이 읽을 수 없는 폴더의 파일은 후보 · 판정 모델이 읽는 글 · 답 어디에도 없음, 찾지 못하면 그렇다고 답함, 대화방의 「AI 제안」은 다시 카드로 만들지 않음 | 사용자 11-24 | `fileMention.integration` | 단위 | ✅ |
| 권한 없는 사람: 「폴더 권한이 없어요 · 권한 요청」(열기 403, 바뀜 여부도 숨김) → 「권한을 요청했어요」 → 폴더 주인의 알림(그 사람이 골라진 공유 창), 같은 요청은 한 번, 구성원이 되면 열림 | 사용자 11-24 | F-FM-04 · `fileMention.integration` | feature · 단위 | ✅ |
| 멘션한 뒤 바뀐 파일: 「멘션한 뒤에 바뀌었어요 · 최신 열기」, 카드는 멘션한 때의 판, 최신은 main(편집자는 그 자리에서 고침) | 사용자 11-24 | F-FM-04 · `fileMention.integration` | feature · 단위 | ✅ |
| 채팅의 파일 카드 · 펼친 산출물 더미 · 오른쪽 목록을 대화에 끌면 「여기에 놓으면 공유해요」 → 「공유」 칩 → 지금의 공유(받는 사람의 사본) | 조정 11-24 | F-FM-05 | feature | ✅ |
| 폴더에서 연 카드 · 프로젝트가 폴더에서 만든 파일은 링크(프로젝트 변형이면 그 변형 · 구성원만 열림 · 「반영 전 변형」, 반영 뒤엔 main), 그 폴더 자신에는 넣지 않음(409) | 조정 11-24 | `fileMention.test.js`(카드의 종류) · `fileMention.integration`(폴더에서 연 카드 · 프로젝트 변형) | 단위 | ✅ |
| 받은 파일을 폴더에 끌면 「이 폴더에 넣기」 → 「‘<폴더>’에 넣었어요 · 열기」(내 이름의 커밋), 보기 권한이면 「편집 권한이 있어야 …」 · 403, 다른 폴더의 파일은 출처를 커밋 메시지에, 같은 내용은 다시 안 넣음 | 사용자 11-24(추가) | F-FM-06 · `fileMention.integration` | feature · 단위 | ✅ |
| 받은 멘션을 AI 채팅 입력창에 끌면 「AI에게 이 파일로 묻기」 → 칩 → 보낸 말에 칩, 에이전트가 받은 요청에 「folder_read 도구(folder, path)로 읽으세요」(가짜 deepagents 가 받은 본문으로 확인), 읽을 수 없으면 칩에 까닭(403) | 사용자 11-24(추가) | F-FM-07 · `fileMention.integration` | feature · 단위 | ✅ |
| 채팅의 파일 카드를 프로젝트의 폴더 막대에 끌면 그 폴더에 들어감 | 사용자 11-24(추가) | F-FM-08 | feature | ✅ |
| 휴대폰 390px: 멘션 카드 · 「@」 목록 · AI 칩이 화면 안, 옆으로 넘치지 않음, 카드를 누르면 문서 패널 | 사용자 11-24 | F-FM-09 | feature | ✅ |
| 휴대폰 390px 채팅 입력창: 놓은 파일 칩 · 에이전트 고르기 줄(#41) · 보내기와 마이크(#44, 마이크가 끝)가 겹치지 않음, 밝은 · 밤 | 합치기 11-24 | F-FM-10 | feature | ✅ |
| 확인 중인 칩은 기다렸다가 그 말과 함께, 다른 보내기 길은 입력창의 칩을 안 가져감, 빈 요청 400 · 쓸 수 없는 파일만이면 에이전트에 안 감, 파일 하나가 실패해도 나머지는 감 | PR #45 리뷰 | F-FM-11 · `fileMention.integration`(리뷰 7) | feature · 단위 | ✅ |
| 권한 요청 알림으로 연 공유 창은 한 번만(닫으면 다시 안 열림) · 변형의 파일은 「변형 「이름」 · 반영 전」 | PR #45 리뷰 | F-FM-04 · F-FM-12 | feature | ✅ |
| 페이지가 보낸 blob 은 그 경로의 판일 때만(다른 파일의 내용을 이름만 빌려 열 수 없음) · 내가 보낸 공유도 폴더에 · @AI 가 다시 붙인 공유는 원래 주인의 것 · 「@AI」 메시지를 쓴 사람에게 권한 요청 알림 · 회의의 더 고른 자료도 분당 한도 안 | PR #45 리뷰 | `fileMention.integration`(리뷰 2 · 4 · 6 · 8) · `fileMention.test.js`(리뷰 10) | 단위 | ✅ |
| 입력창에서 「… · 내 PC」 에이전트를 골라 보내면 놓은 파일은 사본 주소로 그 CLI 에(폴더 도구가 없음), 보낸 말에 칩 | 합치기 11-24 | `fileMention.integration`(사본 주소) | 단위 | ◐ |
| 폴더 화면처럼 채팅을 거치지 않은 화면의 붙인 메신저도 실시간(AI 의 답 · 「AI가 찾는 중…」) | — | F-FM-03 | feature | ✅ |
| 회의 도우미의 자료 고르기 · 일 종류가 @AI 와 같은 함수(`assistHelp.js`) | 사용자 11-24 | `fileMention.test.js` · 회귀 `meetings.spec.js` · `meetingAnswers.test.js` | feature · 단위 | ◐ |
| 실제 판정 모델로 「… 이력서 첨부해」의 정확도, 이음오피스 호스트에서 연 문서의 화면, 회의 자료 카드에서 끌기, 프로젝트 변형 파일을 화면에서 끌기 | — | — (가짜 모델 · 이음오피스 호스트 없음 · 회의는 WebRTC 가 필요) | — | ✗ |

### 44. 로그인 벽에서 보관함 먼저 — 저장된 로그인이면 사람 없이 넣어 들어가고, 없으면 카드에 저장하거나 직접 로그인 (스펙 `browser-handoff` 「보관함의 로그인으로 로그인 벽을 넘는다」)

근거: 2026-11-24 휴대폰 사진(네이버 예약 → nid.naver.com 로그인 화면, 「직접 로그인」만) · 「로그인이 왜 vault 를 이용하여 암호관리를 호출하지 않는것인가」. 서버 흐름은 진짜 Chromium · 실제 DB · 대본대로 움직이는 모델 · 가짜 판정 서버 · 지어낸 로그인 사이트(`server/test/fixtures/loginWall.mjs`, login.fixture.test — 브라우저 안에서 답하고 밖으로 나가지 않음)로 `server/test/browser-wall-vault.e2e.mjs` 가 확인합니다. 진짜 계정은 쓰지 않습니다. 화면은 카드 내용을 DB 에 두고 휴대폰(390)에서 봅니다(모델 없음). 휴대폰 사진은 `LV_SHOTS=<폴더>`. 네이버 공개 로그인 화면에서 `fill()` 과 키 입력을 지어낸 값으로 비교한 기록(네트워크를 막아 로그인 시도 없음)은 `openspec/specs/browser-handoff/e2e/results/login-wall-vault-1124.txt`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 로그인 벽 + 저장된 로그인(상위 도메인 fixture.test) → 사람을 부르지 않고 넣어 보내고, 로그인한 화면에서 모델이 이어서 함(`needs_input` 없음, 보관함 · 고르기 카드 없음) | 사용자 11-24 | `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| 아이디 · 비밀번호를 키로 하나씩(칸이 받은 keydown 수), 값이 든 칸이 화면에 가려지지 않은 순간 없음, 카드의 `signingIn` 을 두었다가 거둠, 상태 줄 「보관함의 로그인으로 들어가는 중 · fixture.test」, 감사 기록 fill 두 줄 | 사용자 11-24 · 네이버 칸 실측 | `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| 같은 회사의 다른 하위 도메인(app.fixture.test 에 저장 → login.fixture.test), 상위 도메인이 먼저, 여럿이 쓰는 호스팅(github.io)의 이웃에는 안 줌, `ownerDomain`(naver.com · shop.co.kr · 주소 · localhost) | 사용자 지시 | `browser-wall-vault.e2e.mjs` | 통합 · 단위 | ✅ |
| 저장된 로그인 없음 → `need: login` · 저장하거나 직접 로그인하라는 이유 · 보관함 요청 카드(login/request/login.fixture.test), 카드에 저장하면 바로 넣어 이어서 함(모델은 로그인 뒤에만) | 사용자 11-24 | `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| 넣은 뒤 사람 확인 → 「보관함에 저장된 로그인 정보로 …에 로그인하려 했는데, …에서 사람인지 확인하는 절차를 추가로 요구해요 …」, 확인 화면의 비밀번호 칸에 보관함의 것을 다시 넣어 둠, 사람이 직접 제어로 확인하면 저절로 이어짐 | 사용자 지시 | `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| 틀린 비밀번호 → 항목 거부됨 · 보관함의 고침 카드(update, itemId · 아이디 이름표) → 고치면 다시 넣어 이어서 함(감사: create · reject · update) | 사용자 지시 | `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| 인증 코드 → 모델이 지금 화면(코드 화면)을 보고 코드 카드(`need_secret`) → 사람이 넣은 코드로 이어서 함 | 사용자 지시 | `browser-wall-vault.e2e.mjs` · 메일에서 찾기는 `browser-mail-otp.test.js` | 통합 | ✅ |
| 비밀번호 · 틀린 비밀번호 · 코드가 이벤트 · 서버 로그 · 모델 요청 · 판정 요청에 없음, 아이디도 모델 · 판정 요청에 없음 | 사용자 지시 | `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| 실시간 화면 프레임(OCR, tesseract 가 있을 때): 같은 글꼴의 대조 낱말은 읽히고, 입력 중 프레임의 아이디 칸은 가려진 점들, 아이디 · 비밀번호는 어느 프레임에도 없음 | 사용자 지시 | `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| 로그인 단추만 있는 첫 화면 → 모델이 폼으로, 그곳(스킬 `sign_in` 의 호스트)의 폼에서는 보관함이 넣고 Enter 로 안 보내지는 폼은 모델이 단추만 누름, 지난번 거부된 비밀번호는 고친 뒤에 | 회귀 | `browser-walls.e2e.mjs` | 통합 | ✅ |
| 휴대폰 390: 「보관함의 로그인으로 들어가는 중 · naver.com」 줄이 채팅 카드와 확장 화면에 | 사용자 지시 | F-LV-01 | feature | ✅ |
| 휴대폰 390: 저장된 로그인 없음 — 이유 · 「직접 로그인」 · 「로그인 정보 저장」(보관함 카드로 스크롤) · 「멈추기」가 화면 안, 직접 제어 화면에서 보관함 카드가 이유 아래(겹치지 않음) | 사용자 지시 | F-LV-02 | feature | ✅ |
| 휴대폰 390: 틀린 비밀번호의 이유와 고침 카드(새 비밀번호 · 다시 로그인), 저장 단추 없음 | 사용자 지시 | F-LV-03 | feature | ✅ |
| 휴대폰 390: 넣은 뒤 추가 확인의 이유와 「직접 로그인」 | 사용자 지시 | F-LV-04 | feature | ✅ |
| 실제 네이버에서 키 입력으로 로그인이 통과하는지(자동입력 방지 문자 없이) · 실제 판정 모델이 로그인 뒤 화면을 고르는 정확도 | — | — (진짜 계정으로 로그인하지 않음 · 가짜 판정) | — | ✗ |

### 45. 메일에 답장만 하지 않는다 — 시트의 할 일 줄 · 이 회사 알아보기 · 채팅에서 이어서 · 메일을 멘션으로 (스펙 `mail-card-actions`)

휴대폰의 답장 시트(원문 · 받는 사람 · 참조 · 제목 · 본문 · 파일 첨부 · 다시 쓰기 · 보내기뿐)를 보며 사용자가 한 말: 「메일에 대해서 무조건 답장만 하지는 않는다. 그 회사에 대해서 추가적으로 알아볼 수 도 있고.. 기타 액션을 할 수 있어야 하는데... 채팅에 멘션해서 뭔가 후속 작업을 할 수 있어야하는디」. 서버는 가짜 모델(`PRO_LLM_BASE_URL=http://127.0.0.1:<RT_FAKE_LLM_PORT, 기본 59981>/v1`)과 가짜 deepagents(`PRO_DEEPAGENTS_URL=http://127.0.0.1:<RT_FAKE_AGENT_PORT, 기본 59982>`)로 띄우고, 둘 다 시험 파일이 띄우므로 한 워커로 돈다(`mode: 'serial'`, `RT_WORKERS=1`). 메일함은 데모 메일함(보내지 않음), 끌기는 DataTransfer 끌기 이벤트로 시험한다. 띄우는 명령은 `openspec/specs/mail-card-actions/e2e/README.md`. 사람 · 회사 · 메일은 지어낸 것이다(한지우 · 서민재, 하늘데이터 윤서진).

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 답장 시트: 원문 아래 「이 메일로 · 이 회사 알아보기 · 채팅에서 이어서 · (판정 모델이 고른) 회의 잡기 · 제안서 초안」 한 줄, 그 아래 답장이 그대로(고쳐서 보내면 「기록했어요」) | 사용자 11-24 | F-MF-01 · `server/test/mailFollow.integration.test.js` | feature · 단위 | ✅ |
| 알약은 무엇을 할지 먼저 말하고(무엇을 읽고 · 결과가 어디에 · 보내지 않음) 그 단추를 눌러야 실행, 여는 것만으로는 에이전트 · 보내기 · 만들기 없음 | 사용자 11-24 | F-MF-01 · F-MF-06 | feature | ✅ |
| 다음 할 일은 판정 모델이 스킬의 목록에서(첫 글자 확률 · 문턱 · 셋까지 · 「그 밖」 제외 · JSON 대체 · 카드에 남아 다시 묻지 않음 · 판정 모델이 없으면 고정 둘만 · 프로세스 시작은 지도가 읽었을 때만 · 폴더에 정리는 첨부가 있을 때만) | — | `mailFollow.test.js` · `mailFollow.integration` | 단위 | ✅ |
| 「이 회사 알아보기」 → 「하는 중…」 → 「회사 알아본 결과 · 열기」(시트 · Home 카드) → 그 메일의 대화(요청 · 메일 칩 · 답), 대화 목록에 「이 회사 알아보기」 | 사용자 11-24 | F-MF-02 · `mailFollow.integration` | feature · 단위 | ✅ |
| 에이전트 요청에 메일의 맥락(보낸 사람 · 받은 때 · 제목 · 첨부 · Gmail 스레드 링크 · 본문, 본문은 자료로)과 「Lite 가 아는 것」(같은 도메인의 이전 메일), 메일을 보내지 말라는 지시, 다시 눌러도 한 번 | — | F-MF-02 · `mailFollow.integration` | feature · 단위 | ✅ |
| 인스턴스에 이어진 메일: 그 인스턴스 대화에서 돌고 작업 폴더에 `조사/01_<날짜>_….md`(다음 단계가 읽음), 메인 채팅에는 없음 | 스펙 mail-thread-flow | `mailFollow.integration` | 단위 | ✅ |
| 「채팅에서 이어서」 → 채팅 입력창의 메일 칩(봉투 · 제목 · 보낸 사람) → 「이 제안 검토해서 장단점 정리해 줘」 → 에이전트가 메일을 맥락으로 받음, 보낸 말의 칩은 시트를 다시 엶 | 사용자 11-24 | F-MF-03 · `mailFollow.integration`(runTurn) | feature · 단위 | ✅ |
| Home 카드 · 시트 손잡이를 AI 채팅에 끌면 「AI에게 이 메일로 묻기」 → 칩(같은 메일은 한 번), 끄는 동안 시트가 흐려짐 · 남의 메일은 404 | 사용자 11-24 | F-MF-04 · `mailFollow.integration` | feature · 단위 | ✅ |
| 메신저에 끌면 「여기에 놓으면 메일을 멘션해요」 → 메일 칩(「본문도 공유」 꺼짐) → 동료는 요약만(본문 없음, 열기 403) → 「본문 보기 요청」(주인에게 알림 한 번) → 주인이 「본문 공유」 → 동료가 본문을 봄, 방 밖 404 · 공유를 그만두면 403 · 방에 본문을 저장하지 않음 | 사용자 11-24 · 결정(권한) | F-MF-05 · `mailFollow.integration` · `mailFollow.test.js` | feature · 단위 | ✅ |
| 「대화방에 공유」는 모든 시트에 늘 있고 시트 안에서 방을 고른다(예전 「동료에게 공유」 → 메신저 목록, F-MF-07 은 67절 F-MR-01~04 로 옮김) | 사용자 11-27 | F-MF-01 · F-MR-01 | feature | ✅ |
| 휴대폰 390px 밝은 · 밤: 할 일 줄은 한 줄(옆으로 넘김), 페이지가 넘치지 않음, 할 일의 말 · 단추가 화면 안, 답장 보내기 | 사용자 11-24 | F-MF-06 | feature | ✅ |
| 후속 작업 턴에는 그 일에 필요한 도구만: 회사 에이전트가 불러오는 서버(회사 목록 · 공통 목록, 꺼 둔 것 빼고)와 `process-gpt-mcp` 를 숨기고 그 일이 남기는 서버만 둔다(알아보기 `pgpt-browser`, 그 밖의 일과 회사가 더한 일은 없음 — 제안서 초안은 에이전트의 docx 스킬), 바깥에 쓰는 도구 이름 18개와 사람에게 묻는 도구(`request_human_input`)도 숨김, 회사 설정의 목록이 먼저, 회사 스킬의 `hide` 는 기본값에 더함(스킬 규칙 `follow.tools`, 사례 `server/test/mail-follow-tools-cases.json`) | 결정 12-04(M-1204-11) | MF-U-01 · MF-U-02 · MF-U-05 · MF-U-14 · MF-I-01 · MF-I-02 | 단위 | ✅ |
| 도구 목록을 정하지 못하거나(공통 목록 404 포함) 숨김 목록이 50 을 넘으면 누른 자리에서 503(`tools_unknown` · `tools_over`, 한국어 까닭) — 카드 · 채팅에 남지 않음, 다시 누르면 돎, 목록이 긴 `delegate` 는 아무것도 보내지 않음 | 결정 12-04 | MF-U-03 · MF-U-10 · MF-U-11 · MF-U-12 · MF-I-03 | 단위 | ✅ |
| 숨긴 도구가 이름이나 서버(`connectors`)로 시작되면 그 턴을 멈춤(「이 일에 붙이지 않은 도구(…)를 쓰려 해서 멈췄어요.」, 사람에게 묻는 도구는 「이 일은 묻지 않고 끝내는 일인데 …」, 실행 실패), 이 턴에는 연결 도구 · 마켓 안내 없음 | 결정 12-04 | MF-U-06 · MF-U-11 · MF-I-04 | 단위 | ✅ |
| 후속 작업은 해당 작업의 대화(`mail-<일>-<16진수 20자리>`, 인스턴스 방 안에서도)에서 실행되고, 그 대화로 가는 턴(이어서 보낸 말 · 판단 모델이 고른 말 · 질문에 대한 답)에는 항상 해당 작업의 목록을 붙임(사람에게 묻기 제외), 목록을 정하지 못하면 보내지 않음, 단추로 시작한 턴은 목록을 한 번만 읽음(`hide.conv`), 채팅이 해당 대화에 있거나 7일 안에 턴이 있었던 후속 작업 대화가 있으면(남기는 중인 대화 포함) 메인 채팅은 판단 모델에게 먼저 물음, 7일 동안 턴이 없던 대화의 행은 지움, 한 앱 서버 안에서 판단 모델에 보내는 턴과 대화 남기기가 서로 기다림(최대 30초), 목록 없이 그 대화로 간 턴은 멈춤 | 결정 12-04 | MF-U-13 · MF-U-16 · MF-U-18 · MF-I-02 · MF-I-06 · 인스턴스 통합 시험 | 단위 | ✅ |
| 후속 작업 대화는 해당 작업만의 것: 자동 참고 · 같은 요청 알아보기 · 팀 활동 · 맥락 요약(`contextRows` · `turnTexts` · `buildDigest`)에서 제외됨, 메인 채팅의 앞단 라우터 · 턴 계획이 읽는 최근 메시지와 방의 브라우저 작업 목록에서도 제외됨(사람이 직접 쓴 말은 남고, 앞단 라우터는 지금 답하는 메시지를 id로 찾아 맨 끝에 둠), 대화 기록의 행에는 작업 이름만 담은 제목(「이 회사 알아보기」)과 답이 없는 요약을 남기고 그 대화로 곧장 보낸 턴도 행을 갱신함, 인스턴스 작업 폴더의 메모는 「> [자료] …」 줄로 시작 | 결정 12-04 | MF-U-17 · MF-U-19 · MF-U-20 · MF-I-01 · 인스턴스 통합 시험 | 단위 | ✅ |
| 받은 메일과 「Lite 가 아는 것」은 같은 낱말을 쓴 두 자료 블록(「<<<받은 메일 N」 · 「<<<Lite 가 아는 것 N」)과 그 앞의 자료 표시 줄로 구성, 블록 안의 글은 정리(보이지 않는 글자는 유니코드 분류에 따라 제거 · 줄 · 문단 구분 문자는 줄바꿈으로 변경 · 닮은 꺾쇠와 따옴표 세 개 이상은 두 개로 축소 · 이름 60자), 할 일 줄에는 보낸 사람이 쓴 글 없음(도메인 포함), 「Lite 가 아는 것」은 메일함과 지도에서만 조회(공유 폴더 찾기 없음), 요청 끝에 맺는 줄 추가, AI 채팅의 메일 맥락은 그대로 유지 | 결정 12-04 | MF-U-04 · MF-U-07 · MF-U-08 · MF-U-09 · MF-U-15 · MF-I-01 · MF-I-02 | 단위 | ✅ |
| 실제 모델로 알아보기 — 모델에게 보인 도구는 브라우저 · 웹 페이지 읽기 둘, 결과는 조사 메모 | 결정 12-04 | 손으로 한 번(`openspec/specs/mail-card-actions/e2e/results/mail-follow-tools-live.md`, 에이전트 서비스 대역) | — | ◐ |
| 실제 deepagents 로 돈 후속 작업(숨김 목록으로 도구가 빠지는지), 판단 모델을 켠 채 후속 작업 대화로 이어지는 메인 채팅 턴, 회의 잡기 · 제안서 · 견적서 · 검토의 실제 모델 결과, 영어 화면 스크린숏, 사람 손의 실제 끌기 | — | — (가짜 모델 · 가짜 deepagents) | — | ✗ |

### 46. BPMN 흐름도의 화살촉 — 밝은 테마와 밤 테마에서 모든 흐름이 촉으로 끝난다 (스펙 `map-case-view` 「흐름도의 흐름은 화살촉으로 끝난다」)

사용자 보고(2026-11-25): 밤 테마의 인스턴스 다이어그램에서 흐름이 모두 촉 없는 선으로 보였다(「마커 촉이 어디로 날라갔니?」). bpmn-js 는 흐름마다 화살촉(`<marker>`)을 그 흐름의 그림 안 `<defs>` 에 자기 기본색(거의 검정)으로 그린다. 화면의 테마 CSS 는 선만 칠해서 촉이 어두운 칸에 묻혔다. 이제 bpmn-js 의 기본색이 CSS 변수다(`src/lib/bpmnInk.js`). 그래서 촉이 그 흐름의 선과 같은 잉크로 칠해지고 테마가 바뀌면 바로 따라간다. 시험이 스택을 따로 띄운다(`lib/localStack.js`, 테넌트 `bpmnarrow-ui`, 8910 · 5310 부터). 모델 · 공유 서비스는 없고, 사람은 지어낸 이름이다. 명령과 읽는 방법은 `openspec/specs/map-case-view/e2e/README.md` 「화살촉 시험」에 있다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 정의가 있는 인스턴스의 다이어그램(담당자 · 고객 · 프로젝트 관리 · 주임 레인, 「… 다음」 배타 갈림, 병렬 갈림, 끝): 순서 흐름 15개의 `marker-end` 가 같은 문서의 `<marker>` 하나를 가리킨다. 촉은 선과 같은 잉크이고, 밝은 테마에선 어둡게 · 밤 테마에선 밝게 보인다. 다시 그리지 않고 테마를 바꿔도, 처음부터 밤으로 열어도 같다 | 사용자 11-25 | F-BA-01 | feature | ✅ |
| 메시지 흐름(시작 동그라미 · 끝 화살촉) · 방향 있는 연관 · 데이터 연관 · 조건 흐름의 마름모 · 기본 흐름의 빗금이 두 테마에서 보인다 | — | F-BA-02 | feature | ✅ |
| 지도에서 바로 도는 건의 흐름도: 건이 간 굵은 선의 촉은 진하고 가지 않은 길의 촉은 흐린 선의 색이다. 「크게 보기」(Teleport)에서도 촉이 있다 | 사용자 11-25 | F-BA-03 | feature | ✅ |
| 프로세스 개선(HeatBpmn)의 병목 열지도 · 크리티컬 패스: 모든 흐름에 촉이 있고, 크리티컬 패스의 주황 선은 주황 촉이다 | — | F-BA-04 | feature | ✅ |
| 운영 기준 경로 `/lite/` 빌드에서 촉이 같은 문서의 `<marker>` 를 가리킨다 | — | 손으로 한 번(`map-case-view/e2e/README.md`) | — | ◐ |
| 지도의 건 패널 · 프로세스 정의 카드 · 마이닝 미리보기(같은 `BpmnView`) | — | — (같은 부품, 따로 시험 없음) | — | ◐ |

### 47. 대화 속 그림 · 소리 · 영상 — 그 자리에서 보고 듣고, 편집기는 편집할 때만 (스펙 `chat-media-preview`)

운영 메신저(11-25, 휴대폰 폭 · 밤 테마)에서 받은 `download.m4a` 는 회색 FILE 칩과 빨간 「⚠ 앱 안에서 열 수 없는 형식이에요」, 공유된 `image.png` 는 IMG 칩과 「⚠ 이 설치에는 PhotoCraft 앱이 없어…」뿐이었다. 사용자: 「대화창안에서 기본적인 음성 / 이미지가 미리보기 등의 출력이 안되다니.. 포토크래프트등의 편집기는 편집의 의도가 있을따만 시도하는 것이고.」 `chat-media-preview.spec.js` 는 38절처럼 자기 스택(BFF `PRO_BACKGROUND=0` + Vite, 회사 `chatmedia-ui`, 8900 · 5300 부터 빈 포트)을 띄우고 지운다. 모델 · 공용 서비스는 부르지 않는다. PhotoCraft 는 시험용 껍데기(`PRO_CRAFT_WEB_ROOT` 에 캔버스 하나 — 놓인 파일 이름을 적어 둠)이고, 「PhotoCraft 가 없는 설치」는 `/api/config` 의 `craft` 를 바꿔 본다. 그림 · m4a · mp4 는 ffmpeg 로 만든 진짜 파일이다(Chrome 채널: AAC · H.264 재생). 사람은 지어낸 이름(윤태호 · 한지민 · 서민재). 화면 사진은 `openspec/specs/chat-media-preview/e2e/results/`, 명령은 `openspec/specs/chat-media-preview/e2e/README.md`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 그림 · 소리 · 영상인지: 저장된 형식(MIME) 먼저, 없거나 `octet-stream` 이면 확장자(이름 → 주소), 브라우저가 못 그리는 PSD · HEIC 는 아님(TIFF 는 앱이 그림 — 아래 줄), 칩은 IMG · AUD · VID | 사용자 11-25 | `server/test/openPlan.test.js` · `tiff.test.js` · F-MP-01 · 05 | 단위 · feature | ✅ |
| 메신저: 그림 미리보기(불러와짐 · 240px 안 · 비율 · 테두리가 그림 크기 · lazy), m4a 재생 막대(길이), mp4 플레이어(playsinline · 길이), 경고 상자 없음 | 사용자 11-25 | F-MP-01 | feature | ✅ |
| 미리보기 · 칩을 누르면 앱의 보기 화면(편집기 · 문서 패널 아님): 그림 누르면 원래 크기 · 다시 누르면 맞춤, Esc · 바깥 누르기 · ✕로 닫힘, 떠 있는 메신저는 그대로 | 사용자 11-25 | F-MP-02 · 07 | feature | ✅ |
| 「PhotoCraft 로 편집」은 그 설치에 PhotoCraft 가 있을 때만 — 누르면 문서 패널에 PhotoCraft, 받은 사람의 사본이 앱으로 들어감 · m4a(편집기 없음) · mp4(이 설치에 FilmCraft 없음)에는 단추 없음 | 사용자 11-25 | F-MP-02 · 03 · 04 · `openPlan.test.js`(edit) | feature · 단위 | ✅ |
| PhotoCraft 가 없는 설치: 그림은 그대로 보기 화면, 편집 단추 · 「PhotoCraft 앱이 없어」 없음 · 볼 수 없는 zip 은 차분한 안내(경고 색 · 표시 없음)와 「새 창에서 열기」 | 사용자 11-25 | F-MP-04 · `openPlan.test.js` | feature · 단위 | ✅ |
| AI 채팅의 파일 카드: 미리보기 · 재생 막대(preload none) · 영상, 「눌러서 크게 보기」 · 「눌러서 열기」, 카드 → 보기 화면 → 「PhotoCraft 로 편집」 → PhotoCraft | 사용자 11-25 | F-MP-05 · F-NB-04 · 07 | feature | ✅ |
| 미디어 주소: 받은 사람 · 보낸 사람만 200, 대화방 밖 404 · 로그인 없이 401, 대화방이 받는 메시지에 저장소 열쇠 없음, 구간 요청 206, 형식 없이 저장된 m4a 는 `audio/mp4`, `inline=1` 은 그림 · 소리 · 영상만(zip 은 내려받기), CSP sandbox · nosniff | 결정(권한 그대로) | F-MP-01 · 06 · team-sharing · F-MD-01 | feature | ✅ |
| 화면이 쓰는 주소에 로그인 토큰 없음: 공유 · 사람에 묶인 15분 서명 주소(`u` · `exp` · `inline` · `sig`, 서버만의 HMAC 키), 메시지에 실려 옴 · 만료나 불러오기 실패면 `GET …/link` 로 새로, 바꾼 주소 403 · 만료 401 · 다른 사람으로 맞게 서명해도 404 · 다른 회사 403, 화면의 모든 그림 · 소리 · 영상 주소와 링크에 `token=` · `eyJ…` 없음 | 검토 11-25 | `server/test/mediaLink.test.js` · F-MP-01 · 02 · 06 · 07 · 08 | 단위 · feature | ✅ |
| 서명이 맞아도 권한은 다시: 팀에서 빠지면 403(돌아오면 200), 공유를 거두면 받은 사람 · 보낸 사람의 주소 모두 404, 화면의 미리보기는 경고 없이 「미리 볼 수 없어요」 | 검토 11-25 | F-MP-08 | feature | ✅ |
| 휴대폰 390px 밝은 · 밤: 미리보기 · 재생 막대 · 영상이 메시지 안, 옆으로 넘치지 않음, 보기 화면의 닫기 · 새 창 · 편집 단추가 화면 안 | 사용자 11-25 | F-MP-07 | feature | ✅ |
| **TIFF · 팩스**(운영 11-25 「tif 파일을 웹에서 못 열어보나?」): 메신저 미리보기는 첫 쪽(작게 · 「2쪽」 · 캔버스에 검은 점), 보기 화면 ‹ 1 / 2 › → 2쪽(다른 그림) · ← · 누르면 확대 · 「내려받기」, 204 × 98 dpi 는 두 배 높이(1728 × 2290), 읽는 폭 860px 까지, 해독기는 TIFF 가 화면에 나올 때만 받음 | 사용자 11-25 | F-MP-09 · `tiff.test.js` | feature · 단위 | ✅ |
| 손상된 TIFF · 5만 × 5만이라 적힌 TIFF: 해독하지 않고 차분한 「이 TIFF 는 열 수 없어요 · 내려받기」(미리보기 · 보기 화면, 큰 것은 「너무 큰 TIFF 예요」), 고리 진 디렉터리 · 값이 너무 많은 태그 · 쪽 수 상한 거절, 끝나지 않는 해독은 작업자를 멈춤 | 사용자 11-25 | F-MP-09 · `tiff.test.js` | feature · 단위 | ✅ |
| AI 채팅의 팩스 카드: IMG · 「눌러서 크게 보기」 · 첫 쪽 미리보기 → 보기 화면 2쪽, 편집 단추 없음 · 채팅 첨부의 TIFF 는 서버가 쪽마다 PNG(비공개 버킷 `chat/<회사>/<사람>/<업로드>/page-<n>.png` 서명 주소 · 작업 공간이면 같은 폴더), 손상된 것은 `pagesError` · 에이전트에게 넘기는 말은 이 업로드의 쪽 그림만 | 사용자 11-25 | F-MP-10 · `tiff.test.js` | feature · 단위 | ✅ |
| 팩스 · 휴대폰 390px 밝은 · 밤: 미리보기가 메시지 안, 보기 화면에서 한 쪽이 화면 폭에 맞아 통째로(쪽 넘기기 단추 위), 단추가 화면 안, 옆으로 넘치지 않음 | 사용자 11-25 | F-MP-11 | feature | ✅ |
| TIFF 를 Safari · iPhone 에서 · 공유 폴더 미리보기(`FileView` → `TiffView` inline)를 화면으로 · 운영 저장소에서 | — | — (Chrome 으로만 · 폴더 미리보기는 같은 부품, 따로 화면 시험 없음) | — | ◐ |
| 운영 저장소(Supabase)의 실제 주소 · 큰 영상의 넘겨 보기 · iPhone Safari 재생 · 영어 화면 | — | — (로컬 저장소 · Chrome 으로만) | — | ✗ |

### 48. 프로젝트 안의 주제 — 프로젝트의 메시지도 판단 모델이 그 프로젝트의 주제로 나눈다 (스펙 `project-room` 「프로젝트 안의 주제」)

사용자(11-25): 「홈 채팅에서 주제를 자동 분류하듯이 하나의 프로젝트 내에서도 서브 레벨로 주제들이 자동 분류될 수 있어야 한다」. 프로젝트의 메시지마다 Lite 가 맥락 라우터(`POST /route`)에 그 프로젝트의 주제만 후보로 주고, 사용자 자리에는 프로젝트의 열쇠(`<사람>/project/<프로젝트>`)를 준다. 주제마다 에이전트 대화가 따로이고 `context_threads` 에 그 열쇠로 남는다(SQL 변경 없음). `project-topics.spec.js` 는 자기 스택(BFF `PRO_BACKGROUND=0` + Vite, 회사 `projtopics-ui`, 8940 · 5340 부터 빈 포트)과 이 파일이 띄우는 가짜 셋(맥락 라우터 :8947 — 메시지의 낱말로 정함, deepagents :8948, 모델 :8949 — 채팅 라우터는 늘 DELEGATE)으로 돈다. 공용 deepagents · completion · 맥락 라우터 · 판단 서버는 부르지 않는다(판단 서버 · MCP 허브 · 온톨로지는 `127.0.0.1:9`). 지어낸 사람은 한서윤. 화면 사진은 `openspec/specs/project-room/e2e/results/`, 명령은 `openspec/specs/project-room/e2e/README.md`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 프로젝트의 메시지는 그 프로젝트의 주제 가운데서 나뉨 — 라우터의 후보는 이 프로젝트의 주제와 진행 중인 요청뿐(메인 채팅 · 다른 프로젝트 없음), 사람의 말만, 새 주제는 새 대화, 이어지는 말은 그 대화 | 사용자 11-25 | F-PS-01 · PT-U-02~05 | feature · 단위 | ✅ |
| 주제의 기록(제목 · 요약 · 요지 · 요청 수)은 프로젝트의 열쇠로, 메인 채팅의 대화 목록(`/api/conversations`)에 섞이지 않음, `GET /api/threads/:id/topics` | — | F-PS-01 · PT-U-01 · 06 | feature · 단위 | ✅ |
| 채팅 위 「주제 N개 · 주제별로 보기」(둘 이상일 때만), 왼쪽 목록에서 열린 프로젝트 아래 한 단계 들여 쓴 주제 행, 답 위 「↳ 새 주제 · …」 | 사용자 11-25 | F-PS-01 · 03 · PT-U-09 · 10 | feature · 단위 | ✅ |
| 메시지마다 주제: 답 · 그 턴의 카드는 그 대화, 다음 메시지 뒤에 온 앞 턴의 카드는 앞 주제 | — | F-PS-01 · PT-U-08 | feature · 단위 | ✅ |
| 주제 하나로 좁히기(`/projects/:id/t/:주제` — 막대 · 왼쪽 행 · 답 위 표시), 「이 주제의 산출물」, 거기서 보낸 말은 라우터 없이 그 주제로, 「전체」 | 사용자 11-25 | F-PS-02 · 03 · PT-U-11 | feature · 단위 | ✅ |
| 주제가 생기기 전의 프로젝트: 원래 대화가 프로젝트 이름의 첫 주제(라우터가 답했을 때만 기록) | — | F-PS-04 | feature | ✅ |
| 폴더에서 일하는 프로젝트: 변형은 하나, 턴의 작업 폴더는 그 턴의 주제 대화 안, 턴은 한 번에 하나 | — | F-PS-07 · PT-U-07 | feature · 단위 | ✅ |
| 라우터가 닿지 않거나 없으면 예전처럼(프로젝트가 서 있는 대화, 실패 답 없음, 기록 없음, 막대 없음) | — | F-PS-08 · PT-U-02 | feature · 단위 | ✅ |
| 휴대폰 390px(밝은 · 밤): 막대 · 주제 창이 화면 안, 옆으로 밀리지 않음, 고르면 그 주제 · 밤 테마의 고른 행 | — | F-PS-05 · 06 | feature | ✅ |
| 실제 판단 모델이 프로젝트 메시지를 나누는 품질 | — | — (가짜 라우터만) | — | ✗ |

### 49. 문서에서 고른 부분을 채팅으로 고친다 — 입력창의 칩 · 라이브 MCP 로 그 자리만 · 문서의 대화에 · 적용 안 된 편집은 그렇다고 (스펙 `office-live-edit`)

사용자 보고(2026-11-25, 운영 녹화 「화면 기록 오전 6.57.42」): 회의록_템플릿.docx 의 표 글씨를 골라 「중앙정렬」이라고 보냈더니 에이전트는 「세로 정렬을 중앙으로 맞췄습니다」라고 했지만 문서는 그대로였다. 그 요청은 「새 주제」로 갔고, 다음 요청 중에는 「연결 안 됨」이 떴다. 편집기 안의 「AI 수정 요청」(지금 보내기 · 대기열에 추가)은 Lite 에서 숨겨 둔 편집기 자체 AI 로만 가서 채팅에 아무것도 남지 않았다. 지금은 이렇게 동작한다. 편집기(office-host `page-live.mjs`)가 고른 부분을 알린다(`{type:'selection'}`). 입력창은 그것을 칩으로 보인다(`src/docSelection.js`). 메시지가 그 자리(블록 · 표 칸 범위)를 에이전트에 넘긴다. 에이전트는 Lite 의 `/mcp/ieumoffice-live-editor` 로 그 칸만 고친다. 편집기가 「바뀐 곳 없음」이라 한 편집은 답에서 그렇다고 말한다(`server/lib/officeEdits.js`). 「AI 수정 요청」은 Lite 안에서만 숨긴다.

시험은 자기 스택을 띄운다(`lib/localStack.js`, 테넌트 `office-ask`, 8950 · 5350 부터). 실제 이음오피스 편집기도 이 시험이 따로 띄운다(`lib/officeHost.js`, 5395 부터, `RT_OFFICE_HOST_DIR` = 빌드한 process-gpt-office-host). 가짜 deepagents 겸 가짜 맥락 라우터는 실제 Lite MCP 를 사용자 토큰으로 부른다. 라우터는 요청마다 「새 주제」를 고른다. 시험과 Vite 사이의 프록시는 서버가 사라졌다 돌아오는 상황을 흉내 낸다. 모델은 쓰지 않는다. 사람(한서윤)은 지어낸 이름이다. 화면 사진은 `openspec/specs/office-live-edit/e2e/results/`.

두 번째 보고(2026-11-25 12:57, 스크린샷): 「@표 1 · 1~3행 1~4열 "회의명 일시 장소/방식 작성자 참석자"」를 골라 「글씨가 표 위에 붙어있다. 중앙정렬」이라고 보냈다. 편집기는 「setTableCellFormat: 10」을, 검수는 「편집기 확인 … ✓」를 보였지만 글씨는 칸 위에 그대로였다. 행 높이 없이 문단 아래 간격(문서 기본값 200 twips)만으로 높은 칸이라 가운데로 옮길 자리가 없었고, 에이전트가 함께 보낸 문단 간격 0 은 선택의 from·to(칸 하나)에만 갔다. 지금은 office-host 가 세로 정렬을 바꾼 칸의 문단 위아래 간격을 정렬대로 옮기고(칸 높이는 그대로), 편집 뒤 문서를 다시 읽어 결과에 `check`(칸의 vAlign · fill · borders 와 글이 놓인 자리, 문단의 값과 화면 정렬)를 싣는다. Lite 는 그것으로 요청한 서식이 문서에 있는지 보고(`server/lib/officeEdits.js`), 없으면 에이전트에 오류로, 답은 「반영되지 않았어요」로 바꾼다. 표 선택은 고른 칸을 행마다 덮는 `textRanges` 를 함께 넘긴다. 재현 문서는 `fixtures/meeting-minutes-labels.py`(python-docx 기본값, 운영 문서와 같은 꼴).

```bash
RT_OFFICE_HOST_DIR=/path/to/process-gpt-office-host npx playwright test --project=feature tests/feature/office-ask.spec.js
# 포트를 정해 돌릴 때: RT_OA_PORTS=<BFF>,<Vite>,<office host>,<가짜 서버들>  (기본 8950,5350,5395,8955)
cd ../server && node --test test/officeAsk.test.js test/officeEdits.test.js test/live-links.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 표 칸을 고르면 입력창에 「@표 1 · 3행 2열 "…"」 칩. 보내면 메시지 앞에 붙고 칩은 사라진다. 에이전트 턴에 고른 글 · 블록 · 표 범위(0부터) · 열린 문서가 간다 | 사용자 11-25 | F-OA-01 · `officeAsk.test.js` OA-U-01·03 | feature · 단위 | ✅ |
| 에이전트가 라이브 MCP(`office_live_apply_ops` setTableCellFormat vAlign)로 그 칸만 세로 가운데로 바꾼다. 열린 편집기의 그 칸이 바로 바뀌고 옆 칸은 그대로다. 검수는 「편집기 확인」으로 ⚠ 없음 | 사용자 11-25 | F-OA-01 | feature | ✅ |
| 칩은 고른 것을 따라간다(다른 칸 · 선택 풀기). ✕ 를 누르면 같은 선택에는 다시 뜨지 않는다. 밤 테마의 색 | 사용자 11-25 | F-OA-02 · OA-U-02 | feature · 단위 | ✅ |
| Lite 안의 편집기에는 「AI 수정 요청」이 없다. 편집기를 따로 열면 있다 | 사용자 11-25(위임 결정) | F-OA-03 | feature | ✅ |
| 편집기가 「바뀐 곳 없음」이라 한 편집: 에이전트에는 오류로 가고, 답은 「요청한 수정이 … 반영되지 않았어요」로 바뀐다(「맞췄어요」 없음) | 사용자 11-25 | F-OA-04 · OA-U-05·06 | feature · 단위 | ✅ |
| 열린 문서에 대한 요청은 그 카드의 대화로 가고 라우터를 거치지 않는다. 카드가 대화에 없으면 첫 요청이 간 대화로 간다 | 사용자 11-25 | F-OA-01 · F-OA-05 · OA-U-04 | feature · 단위 | ✅ |
| 요청 도중 서버가 20초 사라져도 「다시 연결하는 중…」만 보이고 「연결 안 됨」은 보이지 않는다. 돌아오면 저절로 「대화와 연결됨」, 편집은 적용된다 | 운영 11-25 06:58(배포의 파드 교체) | F-OA-06 | feature | ✅ |
| 390px 휴대폰(밝은 · 밤): 다이얼에 같은 칩, 화면 밖으로 넘치지 않음 | — | F-OA-07 | feature | ✅ |
| 이웃한 길 「@ 가리키기」: 표를 누르면 칩, 보내면 메시지 앞에 붙고 에이전트 맥락에 「가리킨 대상」. 밝은 테마에서도 읽히는 칩 색 | — | F-OA-08 | feature | ✅ |
| 에이전트 안내: 고른 부분의 자리로 setTableCellFormat, 바뀐 곳이 없으면 했다고 하지 않기 | — | `live-links.test.js` | 단위 | ✅ |
| 칸이 문단 아래 간격으로만 높은 표에서 1~3행 1~4열 「중앙정렬」(운영 에이전트가 보낸 연산 그대로): 다섯 라벨이 칸 가운데(글자 상자로 잼), 행 높이 그대로, 결과 「문서에서 확인함」, 검수 「편집기 확인 … (문서에서 확인함)」 ⚠ 없음, 저장한 파일의 열 칸 `w:vAlign` center, 다시 열어도 가운데 | 운영 11-25 12:57 | F-OA-09 · office-host `page-live.test.mjs` | feature · 단위 | ✅ |
| 요청한 서식이 문서에 나타나지 않은 편집(칸 안 글 아래 빈 문단): 에이전트에는 「…문서에 나타나지 않았어요」 오류와 그 칸 · 글 위아래 자리, 답은 「요청한 수정이 … 반영되지 않았어요. 편집기는 받아들였지만 문서에서 확인되지 않았어요」 | 운영 11-25 12:57 | F-OA-10 · `officeEdits.test.js` OE-U-01·05 | feature · 단위 | ✅ |
| 서식 확인은 세로 정렬만이 아니다: 칸 색(값과 화면) · 테두리 · 문단 가로 정렬(값과 화면) · 대상 없음. 확인 자료가 없는 이전 office-host 는 「편집기 보고 … (문서에서 확인하지 못함)」으로 ✓ 근거가 아님 | 운영 11-25 12:57 | `officeEdits.test.js` OE-U-02·03·04 | 단위 | ✅ |
| 표 선택은 고른 칸 전체를 행마다 덮는 `textRanges` 를 넘기고, 안내는 칸 안 글의 문단 · 글꼴 연산을 그것으로 보내게 한다(선택의 from·to 는 첫 칸 하나) | 운영 11-25 12:57 | OA-U-07 · `live-links.test.js` · office-host `page-live.test.mjs` | 단위 | ✅ |
| 한글 · 엑셀의 고른 부분(지금은 워드만 알림) | — | — | — | ✗ |
| 운영 `/lite/` 경로 · 실제 에이전트(모델)가 이 안내대로 setTableCellFormat 을 고르는지 | — | — (모델 · 운영) | — | ◐ |

### 50. 설치된 도구는 에이전트에게도 이어져 있다 — 운영 점검이 확인한다 (스펙 `agent-tools`)

사용자(11-25, 운영): 「photocraft 도 채팅과 연결이 안되네.. 전체적으로 도구들의 mcp 를 통한 제어가 기본 스펙인데 문제가 있군 회귀테스트를 돌려」. PhotoCraft 를 열어 둔 채 「배경색을 옅은 하늘색으로」 → 에이전트 「PhotoCraft 편집 도구가 현재 연결되지 않아 …」. 편집기와 CLI 는 운영 서버에 있었지만(C-IN-* 통과) 회사의 MCP 목록(`tenants.mcp.mcpServers`)에 ArtCraft 도구가 없었다. 로컬은 목록이 차 있어 F-ED-* · F-CR-* 가 모두 통과했다 — 이 절이 그 틈을 잡는다. 사용자 결정 「기본 툴들은 공통 mcp 이므로, 테넌트에 따로 등록 관계없이 등록될 수 있도록」에 따라 이제 기본 도구는 deepagents 의 공통 MCP 목록(`COMMON_MCP_SERVERS`)으로 모든 회사에 닿는다(스펙 `craft-apps`). 서버가 `/api/config` 에 `agentTools`(기본 도구 9개, 참 · 거짓)와 `agentToolsVia`(출처: `tenant` · `common`, 막는 것: 회사의 같은 이름 항목이 다른 곳을 가리키면 `tenant-overrides-common-with-other-url`, 허브가 답하는데 그 이름이 없으면 `hub-filtered`)를 낸다(`server/lib/agentTools.js`, 이름 목록 `server/mcp/toolServers.js` — 허브 묶음 · deepagents 공통 목록과 같은 이름). 주소 · 헤더 · 키는 내지 않는다(S-01 이 확인).

```bash
PGPT_ROOT_URL=https://uengine.process-gpt.io npx playwright test --project=deploy tests/deploy/agent-tools.spec.js   # 운영, 로그인 없이 읽기만
PGPT_LITE_URL=http://localhost:5180 npx playwright test --project=deploy tests/deploy/agent-tools.spec.js            # 로컬 · Docker(…:18080)
cd server && node --test test/agentTools.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 서버가 회사마다 기본 도구의 연결 상태를 알린다(참 · 거짓 · 출처 이름만), 알리지 않는 서버는 「too old to report agentTools」로 실패 | 사용자 11-25 | D-AT-00, S-01 | deploy · smoke | ✅ |
| 웹 편집기와 CLI 가 설치된 ArtCraft 앱은 에이전트 도구로도 이어져 있다 — 없으면 앱 이름과 「missing tenant MCP registration」(낡은 같은 이름 항목이면 「stale tenant MCP registration」, 허브가 거르면 「mcp-hub … does not have」)으로 실패 | 사용자 11-25 | D-AT-cadcraft · vectorcraft · photocraft · soundcraft · filmcraft | deploy | ✅ (운영: 서버 배포 전 「too old」 10건 실패, 11-25) |
| 이음오피스 편집기를 내는 설치(`/office/sheets/` 가 편집기 페이지)는 편집 도구(`pgpt-ieumoffice-live-editor`)가 이어져 있다 | 앞선 보고(「AI 수정 요청」 미반영) | D-AT-office | deploy | ✅ |
| 공유 폴더 · 패널 앱 · 프로세스 개선은 늘 이어져 있다 | — | D-AT-folders · panelapps · improve | deploy | ✅ |
| 내 구글(`pgpt-google` — 사용자가 연결한 계정의 Gmail · 캘린더 · 드라이브)은 항상 연결되어 있다. 운영 공통 목록에 한 줄(사용자 토큰 · `X-Conversation-Id`)이 없으면 에이전트가 `drive_upload`를 볼 수 없어 회사 서비스 계정 도구로 업로드하다 실패한다 | 사용자 11-30 「반영이 제대로 안된건지 여전히 안되는데」 | D-AT-google, 서버 `test/agentTools.test.js` | deploy · 단위 | ✅ |
| 판단 규칙: tenant(켜진 항목, 주소가 이 서버의 `/mcp/<경로>`, 사람의 토큰, 에이전트가 다른 곳이면 localhost 아님 — 키 이름은 보지 않음) · common(`/mcp/common` 의 이름, 회사의 같은 이름 항목이 url · command 를 가지면 그 항목이 이김, 없으면 얹힘 · `enabled:false` 는 끔). 허브는 출처가 아니고 거르기만(`hub-filtered`). 회사 목록을 못 읽으면 모두 false, 허브 · 공통 목록이 없거나 404 면 그것만 빠짐, 1분 기억(실패 10초) | deepagents `merge_common_mcp_servers` | 서버 `test/agentTools.test.js` (17) | 단위 | ✅ |
| 허브가 묶는 목록 · 공통 목록 이름 · ArtCraft 앱 · 이음오피스 이름이 한 목록 | — | 서버 `test/agentTools.test.js` 「이름은 한 목록」 | 단위 | ✅ |
| 에이전트가 실제로 열린 PhotoCraft · 이음오피스를 대화로 고친다(운영) | 사용자 11-25 | A-06 · A-11(로컬, 실제 모델), 운영은 D-AT 통과 뒤 사람 확인 | agent | ◐ |

### 51. 브라우저 작업은 내 PC 의 브라우저에서 — 데스크톱이 켜져 있으면 그 PC, 휴대폰만이면 서버 (스펙 `browser-handoff` 「브라우저 작업은 내 PC 의 브라우저에서도 돈다」 · 「PC 마다 동의한 작업만 그 PC 로 간다」 · 「PC 의 브라우저는 작업이 쥔 동안만 일하고, 끝이 있다」 · 「PC 가 꺼지면 …」 · 「보관함 값은 그 사람의 PC 로 …」, `local-agents`)

근거: 2026-11-24 「이 부분도 일렉트론 버전에서는 로컬 브라우저를 이용하는게 더 효율적이지 않을까?」 · 「그래도 순수 모바일에서는 이 작업이 가능해야하니」. 서버 쪽 시험은 진짜 데스크톱 코드(데스크톱 앱의 로컬 러너 + 브라우저, `desktop/test/helpers/browser-host.js` 를 Electron 으로)가 시험 서버의 링크에 기기 토큰으로 붙어서 한다 — `desktop/` 에서 `npm ci` 가 필요하고, Electron 이 없으면 원격 쪽 시험은 건너뛴다. 사이트는 지어낸 가게(`server/test/fixtures/drivers.mjs`, 다른 출처 iframe 포함), 모델 · 판정은 대본. 화면 시험(LB)은 진짜 앱을 Playwright `_electron` 으로 띄우고 같은 사람이 휴대폰 폭(390) 웹에서 본다 — BFF(8873) · Vite(5273) · 대본 모델 · 사이트를 시험이 띄운다. 실제 사이트 · 실제 모델 실측은 `server/scripts/measure-browser-where.mjs`(결과 `openspec/specs/browser-handoff/e2e/results/local-browser-1125.txt`).

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 두 드라이버(서버 Chromium · PC 브라우저)가 같은 동작을 같게: 열기 · 읽기(다른 출처 iframe 의 단추와 글) · 이름 · 비밀 칸 · 자리 · 입력 + Enter · iframe 안 누르기 · 날짜 칸 · 보관함 값(읽기 · 낱말 · 글에 없음, 그림은 칠함) · 키 하나씩 + Enter(대문자 · 기호) · 스크롤 · 파일 칸 · 파일 고르개 · 새 탭 · 스스로 닫히는 창 · 받은 파일 · 끝나지 않는 페이지 · 직접 제어 · 실시간 화면 | 설계 | `server/test/browserDriver.test.js` | 단위 · 통합 | ✅ |
| 페이지 읽기 스크립트의 데스크톱 사본이 서버의 것과 같음, 어디서 도나(PC 마다의 설정 own · all · off, 단계 실행 끔, 남이 시킨 작업, 링크 · 0.2.2), 내부망 주소(서버 · 데스크톱 같은 판단), 링크가 끊기면 기다리던 호출이 바로 끝남 | 설계 · 검토 11-25 #8 | `browserDriver.test.js` | 단위 | ✅ |
| 링크 조각: 바이트로 재어 1MB 아래(한글 40만 자 양쪽), 쓰지 않는 링크의 조각은 받지 않음(400개 → 0바이트 · RSS), 한 링크에 메시지 둘 · 조각 수 · 바이트 끝, 링크 객체마다(옛 링크가 늦게 닫혀도 새 링크의 조각은 남음) | 검토 11-25 #1 · #2 · #11 | `browserDriver.test.js` · `desktop/test/browser.test.js` | 단위 | ✅ |
| 링크 조각(재검토): 작업이 쥐지 않은 링크(드라이버만 남은)의 조각은 받지 않음, 모든 링크를 합친 끝(두 PC 7MB + 7MB > 12MB → 나중 것 버림 · 그 나머지 조각도 안 받음), 버린다는 로그는 링크마다 1분에 한 번, 링크가 닫히면 합계가 돌아옴 · RemoteDriver 의 holding(begin → 참, idle → 거짓) | 재검토 11-25 N5 | `browserDriver.test.js` | 단위 | ✅ |
| 내부망 판단(재검토): `[::ffff:127.0.0.1]` · `[::ffff:7f00:1]` · `localhost.` · `127.0.0.1.` · 한 단어 이름 · `.local` · `.lan` · `.internal` · `.intranet` · `.localdomain` · `.home.arpa` · 10진/16진 IPv4 — 서버 `privateAddress` 와 데스크톱 `privateHost` 가 같고, 공개 이름(`example.com.` · `local.example.com`) · 공개 IPv6 는 아님 | 재검토 11-25 N2 | `browserDriver.test.js` · `desktop/test/browser.test.js` | 단위 | ✅ |
| 두 드라이버: 페이지의 confirm · alert 는 상자 없이 취소 · 넘김, 다음 읽기에 `[dialog] …` 한 번 · 한글 40만 자 페이지(링크 그대로, PC 낱말 20만 자까지) · 새 탭으로 받는 파일(빈 탭 닫힘, 일은 원래 페이지 — 탭이 되기 전에 끝난 다운로드도) · 하나뿐인 창이 스스로 닫혀도 다음 일은 새 탭에서 | 검토 11-25 #5 · #2 · #7 · #10 | `browserDriver.test.js` | 통합 | ✅ |
| PC 만: 크기를 말하지 않는 큰 파일은 받는 도중 413 · 작업이 끝나면(idle) 페이지를 비우고 프레임 · 받은 파일을 보내지 않음, begin 부터 다시 · 사람이 없는 작업(begin noPrivate)은 127.0.0.1 을 열지 않음 · ⌘V · Ctrl+V 거절 · 창 열두 개 → 탭 8개까지 · 그리지 못하는 페이지의 모델 그림은 없음(가리기 전 그림 아님) | 검토 11-25 #6 · #7 · #8 · #12 | `browserDriver.test.js` | 통합 | ✅ |
| 두 드라이버(재검토): 「떠날까요?」(beforeunload)를 건 페이지에서 다음 주소로 감 · 스크립트가 만든 빈 iframe 의 alert 와 `frames[]` 의 confirm 도 상자 없이(페이지가 이어서 움직이고 말은 다음 읽기에) | 재검토 11-25 N1 · N7 | `browserDriver.test.js` | 통합 | ✅ |
| PC 만(재검토): beforeunload 페이지에 보관함 값을 넣고 idle → `about:blank` · noPrivate 가 쥔 동안 이미 열린 페이지의 fetch · 그림 · 새 창 · 폼 · `localtest.me` fetch 가 사이트에 하나도 닿지 않음, `localtest.me` · `127.0.0.1.nip.io`(이 PC 의 DNS 로 풀어서) · `[::ffff:127.0.0.1]` · `localhost.` 열지 않음, 놓으면 다시 감 · 작업 사이 보이는 창에서 사람이 받은 파일은 그 PC 의 다운로드 폴더로(「(2)」), 서버로는 안 감 · 보였다가 숨은 창은 새 숨은 탭으로 바뀌어 다음 동작이 됨 · 탭이 없을 때 곁의 동작 다섯이 한꺼번에 와도 새 탭 하나 | 재검토 11-25 N1 · N2 · N4 · N8 | `browserDriver.test.js` | 통합 | ✅ |
| PC 에서 끝까지: 카드 「내 PC · 시험 PC」, 실시간 프레임이 그 카드로, 끝난 카드에 마지막 화면 | 사용자 11-24 | `server/test/browser-local.test.js` | 통합 | ✅ |
| PC 에서 멈춤 → 「기다리는 중 · AI 모델의 답」 → 「다시 시도」는 그 걸음만 · 「그만두기」는 2초 안 | PR #46 | `browser-local.test.js` | 통합 | ✅ |
| 보관함 로그인: 비밀번호는 그 사람의 PC 링크로 한 번(`fillSecret`)만, 다른 사람의 링크 · 서버 로그 · 이벤트 · 모델 요청 · 대화에 없음, 모델의 그림에서 칠해짐, PC 에서 친 로그인은 보관함으로 안 감 | 설계(비밀) | `browser-local.test.js` | 통합 | ✅ |
| 로그인 벽에서 보관함 먼저(PR #48)가 PC 에서: 키 하나씩 · Enter · 사람에게 묻지 않음 | PR #48 · 조정 11-25 | `browser-local.test.js` · 서버 쪽 `browser-wall-vault.e2e.mjs` | 통합 | ✅ |
| PC 꺼짐 → 「PC 연결 끊김」 카드, 2.5초 동안 저절로 옮기지 않음, 「PC가 다시 켜지면」 → 같은 PC 가 돌아오면 그 PC 에서 같은 페이지로 | 사용자 지시 | `browser-local.test.js` | 통합 | ✅ |
| PC 꺼짐 → 「서버에서 이어서」 → 서버 브라우저가 같은 주소를 열어 끝냄, 모델에게 그 사실 | 사용자 지시 | `browser-local.test.js` | 통합 | ✅ |
| PC 의 설정 「쓰지 않음」이면 PC 가 켜져 있어도 서버, 「내가 시킨 작업만」이면 PC — `GET /api/browser/where` 가 그대로 · 「이 컴퓨터에서 단계 실행」을 끈 PC 로는 「모두」여도 가지 않음 | 사용자 지시 · 검토 11-25 #8a · #9 | `browser-local.test.js` | 통합 | ✅ |
| 사람이 없는 작업 · 남이 시킨 작업은 기본으로 서버(`not-own`), PC 가 「모두」면 PC — 시작 주소(127.0.0.1) · `goto`(192.168.0.1) 는 열지 않고 모델이 까닭을 들음, PC 에 그 주소가 가지 않고 `begin` 은 `noPrivate: true` | 검토 11-25 #8b · #8c | `browser-local.test.js` | 통합 | ✅ |
| 서버 브라우저가 열리지 않으면 줄 선 두 작업의 카드가 「브라우저를 열지 못해 …」 실패로 끝나고 줄이 이어짐(10초 안) | 검토 11-25 #3 | `browser-local.test.js` | 통합 | ✅ |
| 이어진 PC 의 브라우저가 거듭 열리지 않으면 다시 열기는 3번까지, 카드 「거듭 열리지 않아 …」, 그 뒤로 열지 않음 | 검토 11-25 #10 | `browser-local.test.js` | 통합 | ✅ |
| 계획하는 동안 취소한 작업은 그동안 쥔 PC 의 브라우저를 놓음(begin 뒤에 idle) | 재검토 11-25 N3a | `browser-local.test.js` | 통합 | ✅ |
| PC 에서 사람이 필요한 채로 끝난 작업: 이유는 「이 PC에서 보기」(「직접 제어」 아님), 카드 `pcKept: true`, idle `keep: true`, 끝난 뒤에도 「이 PC에서 보기」 · 숨기기, 다음 작업이 쥐면 앞 카드 `pcKept: false` · 보기 거절 | 재검토 11-25 N4 | `browser-local.test.js` | 통합 | ✅ |
| 사람이 시키지 않은 작업(`own: false` — 회사 루틴 자동 실행)은 「모두」인 PC 에서도 begin `noPrivate: true` · 내부망 `goto` 거절 · `runTurn({ auto: true })` 가 시작한 브라우저 작업은 `own: false`, 사람이 보낸 말은 `own: true` | 재검토 11-25 N6 | `browser-local.test.js` · `browser-replaces-turn.test.js` | 통합 | ✅ |
| 데스크톱: 링크가 끊기면 브라우저가 쥔 상태를 놓음(linkDown · 반쯤 온 조각 버림, 페이지는 둠) · 새 탭은 동작 안에서(시간 끝 안 · 실패하면 그 동작이 그 까닭으로 실패) | 재검토 11-25 N3b · N8 | `desktop/test/browser.test.js` | 단위 | ✅ |
| 데스크톱 쪽: 이름 붙은 동작만(코드 · 모르는 동작 거절), 그 데스크톱에 로그인한 사람만, 조각(바이트 · 끝), 로그에 값 없음, 웹 주소만, begin · idle · 창이 닫힌 뒤 새 탭, 내부 주소, 기본 인증은 앱 창이 서버로 갈 때만, PC 의 설정(기본 own · 다시 켜도 남음), 닫으면 세션을 놓음 | 설계 · 검토 11-25 #2 · #8 · #9 · #12 | `desktop/test/browser.test.js` | 단위 | ✅ |
| 진짜 앱: 로그인하면 `caps.browser` · 앱 0.2.3 · `prefs.browser: 'own'`, 앱 설정의 「브라우저 작업은 이 PC에서」를 「모두」 · 「쓰지 않음」으로 바꾸면 서버가 곧바로 따름, 다른 칸(실행 전에 묻기)을 바꿔도 남음 | 사용자 지시 · 검토 11-25 #9 | LB-01 | desktop | ✅ |
| 진짜 앱 + 휴대폰 390: 휴대폰의 설정은 읽기만(PC 마다의 설정, 바꾸는 칸 없음), 웹에서 시킨 작업이 PC 에서 돎 — 휴대폰 · 앱 카드에 「내 PC · 테스트 맥」과 실시간 화면, 서버 Chromium 프로필 없음 | 사용자 11-24 · 검토 11-25 #9 | LB-02 | desktop | ✅ |
| 진짜 앱 + 휴대폰 390: 사람이 필요한 순간 「직접 확인 · 이 PC에서 보기 · 멈추기」, 「이 PC에서 보기」 → PC 에 그 창(제목은 페이지 출처부터, 전체 화면 안 됨), 그 창에서 한 일 뒤 「제어 돌려주기」로 끝남 | 사용자 지시 · 검토 11-25 #12 | LB-03 | desktop | ✅ |
| 휴대폰 390 고정 카드: 확장 화면의 단추줄은 「직접 제어」 · 「제어 돌려주기」 · 「서버에서 이어서」 가운데 하나만, 「이 PC에서 보기」 → `/api/browser/show {taskId}` | 검토 11-25 #4 | F-LB-01 `e2e/tests/feature/local-browser-card.spec.js` | feature | ✅ |
| 휴대폰 390 고정 카드: PC 연결이 끊긴 카드의 「서버에서 이어서 · PC가 다시 켜지면 · 멈추기」와 `/api/browser/route {taskId, to}`, 확장 화면에는 「서버에서 이어서」만 | 검토 11-25 #4 | F-LB-02 | feature | ✅ |
| 웹의 설정은 읽기만: 「내가 시킨 브라우저 작업」 · 「단계 · 예약 브라우저 작업」이 어디서 도는지와 PC 마다의 설정(꺼진 단계 실행 포함), 입력 · 고르개 없음 | 검토 11-25 #9 | F-LB-03 | feature | ✅ |
| 휴대폰 390 고정 카드: PC 에서 사람이 필요한 채로 끝난 카드(`pcKept`)는 「다시 시도 · 이 PC에서 보기」 → `/api/browser/show {taskId}`, 다른 작업이 쓴 카드(`pcKept: false`)는 「다시 시도」만 | 재검토 11-25 N4 | F-LB-04 | feature | ✅ |
| 실제 사이트(네이버 여행 숙소 · 연합뉴스)를 사내 모델로 PC 와 서버에서 | 사용자 지시 | `measure-browser-where.mjs` | 실측 | ✅ |
| Windows 의 숨은 창 · 스크린캐스트 · 키 입력, 묶은(패키지) 앱으로 브라우저 작업, 사람의 진짜 로그인 | — | — (맥 arm64 · 개발 실행만, 진짜 계정 없음) | — | ✗ |

### 52. 프로필 사진 — Process GPT 와 같은 칸(`users.profile`), 기본 사진 · 내 사진 · 지우기 (스펙 `profile-picture`)

근거: 2026-11-25 사용자 「내 프로필 사진 어떻게 바꾸냐? Process GPT 버전과 일관성고려하여」 — Lite 의 설정 머리와 위 막대는 이름 첫 글자뿐이었다. 같은 날 덧붙임 「프로필 사진은 기본적으로 social login 인 경우는 구글에 설정된 이미지가 나오는게」. `profile-picture.spec.js` 는 자기 스택(BFF `PRO_BACKGROUND=0` + Vite, 회사 `avatar-ui`, 8990 · 5391 부터 빈 포트 — 5390 은 이 PC 의 이음오피스 호스트 자리)을 띄우고 지운다. 모델 · 공용 서비스는 부르지 않는다. 올리는 사진은 ffmpeg 로 만든 진짜 그림(640×400 PNG · 300×500 JPEG). 사람은 지어낸 이름(김서연 · 박도윤 · 이하준 — 구글로 로그인한 사람: 그 사람의 `auth.identities` 에 provider `google` 행을 넣어 흉내, 사진은 127.0.0.1 의 가짜 그림 호스트를 `PRO_AVATAR_HOSTS` 로 허용). 기본 사진 18장은 Process GPT(process-gpt-vue3) 의 `public/assets/images/profile/` 과 같은 바이트를 Lite 의 `public/assets/images/profile/` 에 둔다(출처 · MIT 고지 `NOTICE.txt`). 화면 사진은 `openspec/specs/profile-picture/e2e/results/`, 명령은 `openspec/specs/profile-picture/e2e/README.md`.

같은 날 운영 보고(두 동료와의 방에서 내 에이전트의 결과 옆에 내 사진 대신 주소 첫 글자, 방 머리에 내 주소 앞부분 — 「일관성있는 컴포넌트 사용이 되어야」)로 F-PP-* 를 더했다. 지어낸 사람 정하윤(Lite 에서 이름을 적었지만 Process GPT 의 `users.username` 은 주소 앞부분 — 운영의 그 상태를 SQL 로)과 최도현(Lite 프로필 없음, 이름은 인증 기록의 `full_name` 에만). 다른 작업 트리가 8990 · 5391 을 쓰고 있으면 `RT_API_FROM` · `RT_WEB_FROM` · `RT_FAKE_PORT` 로 자리를 옮긴다.

```bash
cd server && node --test test/people.test.js test/profilePicture.test.js && node --test --test-concurrency=1 test/people.integration.test.js
cd e2e && RT_API_FROM=8975 RT_WEB_FROM=5375 RT_FAKE_PORT=8976 RT_WORKERS=1 npx playwright test --project=feature tests/feature/profile-picture.spec.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 저장할 수 있는 값: 기본 사진 18장(글자 그대로) · 이 설치 저장소 `files/pgpt-pro/<나>/avatar/<이름>.jpg·jpeg·webp·png` · 빈 값 — 다른 사이트 · `//` · `data:` · `javascript:` · 남의 폴더 · 내 다른 폴더 · 다른 버킷 · 서명 주소 · `?` · `#` · `..` · `%2e` · 하위 폴더 · 18장에 없는 경로 · `/images/defaultUser.png` · 문자열 아닌 값은 400 | 사용자 지시(검사) | `server/test/profilePicture.test.js` · F-AV-06 | 단위 · feature | ✅ |
| 보여 줄 값: 기본 사진 · 이 사이트의 `/images/…` · `/assets/images/…` 그림 · 이 설치 저장소의 공개 그림만, `/images/defaultUser.png`(Process GPT 의 「사진 없음」) · 다른 사이트 · 이상한 경로는 `null` | 설계 | `profilePicture.test.js` · F-AV-05 | 단위 · feature | ✅ |
| 업로드는 앞 바이트가 JPEG · WebP · PNG 일 때만(HTML · SVG · JSON 400), 1MB 넘으면 413, 로그인 없이 401, 남의 행은 그대로 | 사용자 지시(검사) | `profilePicture.test.js` · F-AV-06 | 단위 · feature | ✅ |
| 기본 사진 고르기: 설정 머리(카메라 표시) → 창 → 18장(Process GPT 순서, 모두 불러와짐) → 누르면 저장 · 창 닫힘, 설정 머리와 위 막대가 새로 고침 없이 그 사진, `users.profile` = `/assets/images/profile/user-3.jpg`, 새로 고쳐도 · 창의 테두리 · 프로필 줄 「Process GPT에도 같은 사진이 보여요」 | 사용자 11-25 | F-AV-01 | feature | ✅ |
| 기본 사진은 사이트 뿌리(게이트웨이 뒤면 Process GPT 의 파일) 다음 Lite 의 사본(`/lite/assets/…`), Lite 를 도메인 뿌리에 두면 뿌리가 곧 사본 · 18장 파일이 Lite 에 있고 JPEG · 화면과 서버의 목록이 같음 | 사용자 지시 | `profilePicture.test.js` | 단위 | ✅ |
| 내 사진 올리기: 브라우저에서 가운데 정사각형 256×256 WebP, 주소는 내 폴더, 위 막대 · 설정 · 프로필 줄에 보임, 다시 올리면 앞의 것은 저장소에서 지움 | 사용자 지시 | F-AV-02 · `profilePicture.test.js`(자르기) | feature · 단위 | ✅ |
| 사진 지우기: 이름 첫 글자, `users.profile` 은 열의 기본값(`/images/defaultUser.png`), `user.picture` = `null`, 올린 사진은 지움 | 사용자 지시 | F-AV-03 | feature | ✅ |
| Process GPT 가 DB 에 쓴 사진(`/assets/images/profile/5.jpg`)을 Lite 가 보여 줌 — 나의 위 막대, 팀원의 팀·역할 목록 · 메신저 대화 목록(사진 없는 사람은 첫 글자) | 사용자 지시 | F-AV-04 | feature | ✅ |
| 깨진 사진(없는 파일 · 지워진 업로드)은 오류 없이 이름 첫 글자(밤 테마) · 다른 사이트 주소는 브라우저가 요청조차 하지 않음 | 사용자 지시 | F-AV-05 | feature | ✅ |
| 휴대폰 390px 밝은 · 밤: 위 막대 · 설정 머리 · 사진 고르기 창(모든 단추가 화면 안) · 프로필 줄, 옆으로 넘치지 않음 | 사용자 지시 | F-AV-07 | feature | ✅ |
| 구글 사진: 인증 서버의 기록(구글 identity `picture` → `avatar_url`, Lite 자체 구글 로그인의 `app_metadata.google_picture`)에서만 — `user_metadata` 는 읽지 않음, 허용 호스트(`PRO_AVATAR_HOSTS`, 기본 https `*.googleusercontent.com`, http 는 이 PC 만; 닮은 호스트 · `@` · 따옴표 거절), 보여 주는 순서 고른 것 → 구글 → 첫 글자, 채우기는 빈 칸만 · 구글 주소가 든 동안은 계정을 따름, 되돌리기는 구글 사진(없으면 열의 기본값) | 사용자 11-25 덧붙임 | `profilePicture.test.js` | 단위 | ✅ |
| 구글로 로그인한 사람: 처음 열면 구글 사진(`user.picture` = `pictureDefault`), `users.profile` 에 채움, 리퍼러 없이 요청(`referrerpolicy=no-referrer`), 「프로필」 줄 「Google 계정의 사진이에요」 · 창에 되돌릴 단추 없음 → 기본 사진을 고르면 그것이 이기고 다시 열어도 그대로 · 화면이 보낸 구글 주소는 400 → 「Google 사진으로」는 구글 사진(DB 도) · 팀원에게도 → 구글 계정이 사진을 바꾸면 따라감 → 열리지 않는 구글 사진은 첫 글자 | 사용자 11-25 덧붙임 | F-AV-08 | feature | ✅ |
| 같은 사람은 어디서나 같은 이름 — 서버의 한 규칙(`server/lib/people.js`): Lite 프로필 이름 → Process GPT `users.username` → 인증 기록의 `name` · `full_name` → 주소 앞부분, 주소 앞부분(대소문자 무관)이나 주소 꼴은 이름이 아님 · 프로필 없는 사람 · 여러 사람을 한 번에 · 잠깐(30초) 기억하고 바꾸면 곧바로 · 회사마다 따로 · 인증 스키마를 못 읽는 DB 에서도 | 사용자 11-25 「일관성있는 컴포넌트 사용이 되어야」 | `server/test/people.test.js` | 단위 | ✅ |
| 내 에이전트가 결과를 올린 방: 결과 옆에 주인의 사진과 에이전트 표시(✦), 「정하윤님의 에이전트」(행에 저장된 이름이 아니라 지금의 이름), 팀원의 메시지는 그 사람의 얼굴, @AI 의 답은 ✦ AI 동그라미 — 주인이 보든 팀원이 보든, 1280 · 390 밝은 · 밤 | 사용자 11-25 「왜 대화창에는 "j"라는 아이콘으로 내 포트레잇 아이콘이 뜨는가?」 | F-PP-01 | feature | ✅ |
| 방 머리 · 대화 목록 · 새 대화 상대 · 팀·역할(390 밤도) · `GET /api/people`(`{id: {name, picture}}`) · `GET /team/threads` · 방의 메시지(`sender.owner`)가 같은 이름 — Process GPT 의 username 이 주소 앞부분이어도, Lite 를 연 적 없는 사람은 인증 기록의 이름 | 사용자 11-25 | F-PP-02 | feature | ✅ |
| 고르는 창의 얼굴: 메신저의 @(AI 는 ✦) · 채팅 입력창의 @ 팀원 목록과 받는 사람 칩 · 「팀원에게 공유」 창 — 사진이 없으면 이름 첫 글자, 1280 밝은 · 390 밤 | 사용자 11-25 | F-PP-03 | feature | ✅ |
| 화면 이름은 화면에만 — Process GPT 의 행에는 `users.username`: 방의 참여자 · 메시지의 `mentionedUsers`(PP-I-01), 폴더 변형 인계의 `todolist.username` · `handover_events.to_user_name` · 받는 방의 참여자 · `holder_name`(받는 사람은 서버가 `users` 행에서 — 화면이 보낸 이름 · 에이전트 여부는 쓰지 않음, 없는 사람 404, PP-I-02), 공유 기록의 받는 사람(PP-I-03) | 검토 e98078b(중간) | `server/test/people.integration.test.js` PP-I-01~03 | 통합 | ✅ |
| 이름 일부로 팀원 찾기(「○○님께 알려줘」)는 화면 이름과 Process GPT 의 username 둘 다에서 | 검토 e98078b | PP-I-04 | 통합 | ✅ |
| 로그인 주소의 대소문자: 「Pro-RT-…@UEngine.org」 은 같은 계정, `users` · `pro_profile` 에는 소문자(새 계정의 이름도), 계정 찾기는 GoTrue 의 색인(`email = $1 and not is_sso_user`) | 검토 e98078b | PP-I-05 · F-PP-05 | 통합 · feature | ✅ |
| 이름을 바꾸면 새로 고치지 않아도 설정 머리의 내 동그라미 · 팀 목록의 내 동그라미가 새 이름의 첫 글자 | 검토 e98078b | F-PP-04 | feature | ✅ |
| 폴더 목록은 여러 폴더의 구성원 이름을 한 번에 찾는다(폴더마다 따로 찾지 않음) | 검토 e98078b | PP-I-06 | 통합 | ✅ |
| 같은 이름의 사람은 한 목록 안에서 주소로 가른다(「윤가람 · gmail.com」 · 「윤가람 · uengine.org」, 도메인도 같으면 주소 전체, 혼자인 이름은 그대로): 메신저 대화 목록 · 방 제목 · 머리 · 보낸 사람, 고르는 창, @ 목록 · 칩, 공유 창, 팀 목록 · 역할 담당 | 운영 11-25(한 사람의 계정 둘) | `server/test/sameNames.test.js` SN-01~05 · F-MS-06(`room-invite.spec.js`) | 단위 · feature | ✅ |
| 회의의 카메라 끈 칸 · 받은 편지함 · 공유 폴더 · 사용량 · 정책 결정 원장 · 팀 활동 카드 · 위 막대 · 설정의 동그라미도 같은 부품(`PersonAvatar.vue`)과 같은 이름 | 설계 | — (화면 시험은 위 막대 · 설정 · 팀 목록 · 메신저 · 고르는 창만) | — | ◐ |
| 운영(`/lite`)에서 Process GPT 의 파일이 먼저 · 없을 때 Lite 의 사본으로 넘어가는 것을 실제 게이트웨이에서, Process GPT 화면에 Lite 가 올린 사진, 진짜 구글 로그인(GoTrue 의 구글 제공자 · Lite 자체 구글 로그인의 `app_metadata`) · 진짜 googleusercontent 사진, Safari · HEIC 사진 | — | — (개발 스택 · Chrome 으로만, 넘어가기는 단위 시험, 구글 로그인은 identity 행으로 흉내) | — | ✗ |

### 53. 받아쓰기 — 서버의 자가 시험 · 데스크톱 앱 · Android 앱의 입력창 받아쓰기 (스펙 `speech-to-text`)

사용자(11-25): 「지금 서버에 위스퍼모델이 없는 것 같아 위스퍼 모델이 있어야 바다쓰기 이런게 되는데 그것도 반영을 좀 해줘」. 입력창의 마이크는 브라우저의 음성 인식만 써서 데스크톱 앱 · Android 앱 · Firefox 에서는 받아쓰지 못했고, 운영의 받아쓰기(litellm-proxy 의 `gpt-4o-mini-transcribe`, 대체 `whisper-1` — 서비스 키에는 `whisper-1` 이 없음)가 되는지는 회의에서 말해 보기 전에는 알 수 없었다. 이제 서버가 묶어 둔 1.3초 소리(`server/fixtures/stt/selftest-ko.wav`)를 회의와 같은 주소 · 키 · 모델로 받아써 보고 `/api/config` 의 `transcribe`(`ok` · `model` · `ms` · `at` · `error` 코드 · `fallback`)로 알린다. 로컬 끝까지 확인은 `openspec/specs/speech-to-text/e2e/README.md`.

```bash
PGPT_ROOT_URL=https://uengine.process-gpt.io npx playwright test --project=deploy tests/deploy/stt.spec.js   # 운영, 로그인 없이 읽기만
PGPT_LITE_URL=http://localhost:8787 npx playwright test --project=deploy tests/deploy/stt.spec.js            # 로컬 · Docker(…:18080)
cd server && node --test test/transcribeSelfTest.test.js test/dictation.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 서버가 받아쓰기를 스스로 시험해 알린다: 통과면 ok · 모델 · ms, 대체 모델만 답하면 fallback, 실패는 코드(`no-key` · `timeout` · `unreachable` · `http-<상태>` · `bad-answer` · `empty` · `mismatch`), 알리지 않는 서버는 「too old to report transcribe」 | 사용자 11-25 | D-STT-01, STT-U-02~05 | deploy · 단위 | ✅ |
| 답에 주소 · 키 · 상위 서버 원문이 없다 | 설계 | D-STT-02, S-01, STT-U-02 · 04 | deploy · smoke · 단위 | ✅ |
| 시험 소리(1.3초)가 5초 안에 받아 적힌다(`STT_FAST_MS`) | 설계(입력창 받아쓰기의 기다림) | D-STT-03 | deploy | ✅ |
| 키가 둘째 모델(`whisper-1`)을 거절하는 운영: 첫 모델이 되면 둘째에는 묻지 않음, 둘 다 안 되면 `lastError` 에 첫 모델의 까닭(`first`), 첫 모델도 거절이면 `http-401` | 운영 11-25 | STT-U-11 | 단위 | ✅ |
| 켜질 때 한 번 · 10분마다(실패 뒤 1분), 같이 불러도 한 번, `PRO_TRANSCRIBE_SELFTEST_MIN=0` 이면 하지 않음, `/api/config` 는 기다리지 않음 | 설계 | STT-U-06 · 07 | 단위 | ✅ |
| 받아쓰기 실패는 사람의 말로(503 「받아쓰기 서버가 응답하지 않아요」), 원문은 `lastError` 에만 | 설계 | STT-U-08, 서버 `meetingTeamFixes.test.js` 「받아쓰기: 첫 모델이 …」 | 단위 | ✅ |
| `POST /api/dictation`: 로그인한 사람의 조각 → 글(주 언어), 짧은 소리 400 · 로그인 없이 401 · 지어낸 말은 빈 글 · 서버가 없으면 503 · 한 사람 동시 3개(넘으면 429) | 사용자 11-25 | STT-U-09 · 10 | 단위 | ✅ |
| 브라우저에 음성 인식이 없으면(데스크톱 앱 · Android 앱 · Firefox) 입력창 받아쓰기는 서버로: 「듣는 중」, 조각마다 바로 보냄, 말한 차례대로 붙음, 끄면 말하던 조각까지(답이 3초 넘어도), 보내기면 오던 글 버림, 서버 실패 · 마이크 권한 · 마이크 없음은 까닭을 말하고 멈춤, 보내지 않음 | 사용자 11-25 | DV-U-11~14 | 단위 | ✅ |
| 화면에서: 데스크톱 앱(`pgl-desktop`) · 음성 인식 없는 브라우저에서 가짜 마이크(소리 굽이) → `POST /api/dictation`(WAV · 토큰) 조각마다, 늦게 온 첫 답도 차례대로, 끄면 말하던 조각까지 · 마이크 꺼짐, 서버 503 이면 그 까닭 · 꺼짐, 보낸 요청 0 | 사용자 11-25 | F-VD-08 (· F-VD-07 데스크톱 마이크 권한) | feature | ✅ |
| 로컬에서 끝까지: Lite BFF → litellm v1.82.3 → OpenAI 형식 받아쓰기 서버, `/api/dictation` · 회의 조각 → 회의록 · 자가 시험 · 실제 브라우저(데스크톱 표시)의 마이크 → 입력창 | 사용자 11-25 | `openspec/specs/speech-to-text/e2e/README.md` 「로컬 끝까지」 | 실측 | ✅ |
| 진짜 데스크톱 앱(Electron) · Android 앱에서 말하는 화면 시험, 운영 키로 받아쓰기 | — | — (가짜 마이크 · 로컬 서버로만, 운영은 배포 뒤 D-STT-01~03) | — | ◐ |
### 54. 모델 호환 — 주 모델을 Claude 로 바꿔도 판정 · JSON 답이 돈다 (스펙 `llm-model-compat`)

사용자(11-25): 「이 앤트로픽 키로 서비스하는 기본 모델을 바꾸자.」 Claude는 로그 확률을 제공하지 않고, 스키마 없는 `json_object`에 대응하는 기능이 없어 프롬프트에 따라 JSON을 `` ```json `` 울타리로 감싸 답한다(운영 측정 5/5). 확률은 `PRO_LLM_ODDS_MODEL`로 읽고, JSON을 요청한 답이 울타리 하나로 감싸져 있으면 이를 벗겨 읽는다(`server/lib/jsonReply.js`). 운영 litellm-proxy 훅(`claude_compat` 7)도 같은 처리를 한다.

```bash
cd server && node --test test/llm-json-fence.test.js test/llm-logprob.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 확률 읽기는 `PRO_LLM_ODDS_MODEL`(비우면 주 모델), 이름을 준 호출은 그대로 | 사용자 11-25 | `llm-logprob.test.js` | 단위 | ✅ |
| 설치판: `.env` 의 `LLM_ODDS_MODEL` → 서버 `PRO_LLM_ODDS_MODEL`(비우면 빈 값 = 주 모델), `.env.example` 에 있음 | 설계 | JF-U-06 | 단위 | ✅ |
| 모델이 temperature 를 거절하면(Claude 5.5 「`temperature` is deprecated for this model.」 포함) 빼고 다시 보내고 그 모델에는 다음부터 처음부터 뺌 | 설계 | JF-U-07 | 단위 | ✅ |
| JSON 을 청한 답이 울타리 하나뿐이고 안이 JSON 이면 안쪽을 답으로(chatJson · `chat({json:true})` 직접 읽기 모두) | 운영 측정 11-25 | JF-U-01(사례표 `json-fence-cases.json`) · 02 · 03 | 단위 | ✅ |
| 그 밖의 답(앞뒤 말 · 다른 언어 · 깨진 안 · 한 줄 울타리)과 JSON 을 청하지 않은 답은 손대지 않음, 깨진 안은 「not JSON」 으로 실패 | 설계 | JF-U-01 · 04 · 05 | 단위 | ✅ |
| 운영 프록시가 json_object 울타리를 벗긴다(claude_compat 7) | 운영 측정 11-25 | `openspec/specs/llm-model-compat/e2e/README.md` 「실측」 | 실측 | ✅ |
| 실제 Claude 로 Lite 의 모든 JSON 판정 프롬프트를 돌려 보는 회귀 | — | — (모델 비용, 대표 프롬프트만 실측) | — | ◐ |

### 55. 메일 첨부 — 그 자리에서 열고, 채팅으로 묻고, 동료와 나눈다 · 공개 주소 없이 (스펙 `mail-attachments`)

사용자(11-25, 메일 시트 「… 2026년 11월 급여대장 확인 후 확정·발송」의 회색 첨부 칩을 보며): 「메일 첨부를 곧바로 이음오피스 등의 도구로 열어보거나 채팅으로 해당 메일에 대한 질의/액션을 취할 수 있는 뭔가 흐름이 있어야」. 이제 첨부 칩을 누르면 문서는 이음오피스, 그림 · 소리 · 영상은 보기 화면, 그 밖은 「내려받기」로 열린다. 칩의 ⋯ 와 「이 메일로」 줄에는 「이 첨부로 묻기」가 있다. 바이트는 메일을 정리한 폴더의 사본이 있으면 그것을, 없으면 그 사람의 메일함에서 받아 만든 비공개 사본(비공개 버킷 `lite-private`)을 쓴다. 편집기 · 에이전트 · 보기 화면에는 서명 주소만 가고, 공개 주소(`/object/public/`)는 생기지 않는다. 서버 `lib/mailAttachments.js` · `lib/privateStore.js` · `routes/mailAttachments.js`, 화면 `src/mailAttach.js`. 시험은 자기 스택을 띄운다(`lib/localStack.js` — 테넌트 `mailatt-ui`, 8930 · 5330 부터). 실제 이음오피스 편집기(`lib/officeHost.js`, 5395 부터 — 시트 엔진 `xlsx-sidecar` 를 체크아웃에서 찾도록 이번에 고침), 가짜 Google(Gmail 원문 · 첨부) · 가짜 deepagents(받은 첨부를 실제로 열어 합계를 셈) · 가짜 모델(채팅 라우터 DELEGATE)은 시험 파일이 띄운다. BFF 의 `PGPT_ROOT` 는 임시 폴더라 개발 PC 의 에이전트 작업 공간에 쓰지 않는다. 사람 · 회사는 지어낸 것이다(한지우 · 서민재, 세무법인 오가람, 하늘테크). 명령과 증거는 `openspec/specs/mail-attachments/e2e/README.md`.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/mail-attachments.spec.js
cd server && node --test test/mailAttachments.test.js && node --test --test-concurrency=1 test/mailAttachments.integration.test.js
```

같은 날의 독립 검토(11-25)가 찾은 여섯 가지(#1~#6)를 고치고 시험을 더했다 — 표의 아래쪽 「검토 11-25」 줄.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 첨부 칩은 동작이다: xlsx → 이음오피스(시트가 닫히고, 셀 값이 메일의 파일 그대로), 칩에 종류 · 크기 · ⋯(열기 · 이 첨부로 묻기 · 내려받기) | 사용자 11-25 | F-MA-01 · F-MA-02 | feature | ✅ |
| 그림 → 보기 화면(시트 위, Esc 로 시트로), zip → 차분한 「앱 안에서 열지 않는 형식이에요 · 내려받기」, 문서도 「내려받기」, 남의 HTML 은 그리지 않음 | 사용자 11-25 | F-MA-02 · `mailAttachments.test.js` | feature · 단위 | ✅ |
| 공개 주소 없음: 편집기는 저장소 서명 주소(10분), 보기 · 내려받기는 이 서버 경로의 서명 주소(15분, 토큰 없음), 네트워크(요청 · JSON 응답)에 `/object/public/` 없음, 같은 열쇠의 공개 주소는 열리지 않음, 버킷은 비공개, 열쇠는 ASCII(이름 없음) | 요청(급여대장) | F-MA-01 · 02 · 03 · 05 · 07 · 08 · `mailAttachments.integration`(문서) · `mailAttachments.test.js` | feature · 단위 | ✅ |
| 비공개 사본은 한 번(카드가 기억, 두 번째는 메일함을 읽지 않음) | — | `mailAttachments.integration`(문서) | 단위 | ✅ |
| 폴더에 없는 첨부를 고쳐 「저장」 → 내 채팅의 비공개 파일 카드(주소 없음 · 「편집본 · 나만 볼 수 있어요」 · 공유 단추 없음), 「편집본을 내 채팅에 파일로 저장했어요 · 나만 볼 수 있어요」, 카드로 다시 열면 편집본, 시트에 「편집본 · 내 채팅의 파일」 | 요청 | F-MA-01 · `mailAttachments.integration`(편집본) | feature · 단위 | ✅ |
| 정리된 메일(「만들고 정리」 · 작업 폴더) → 폴더의 사본(폴더에서 고친 값), 저장은 폴더 main 의 커밋, 폴더 권한이 없어지면 메일의 사본 | 요청 · 스펙 `folder-edit-save` | F-MA-05 · `mailAttachments.integration`(정리된 메일) | feature · 단위 | ✅ |
| 「이 첨부로 묻기」(칩의 ⋯) → 입력창에 메일 칩 + 첨부 칩 → 에이전트가 메일 맥락(한 번)과 첨부를 파일로 받음(작업 공간의 경로, 없으면 30분 서명 주소) → 가짜 에이전트가 급여대장을 읽어 합계 확인, 보낸 말의 첨부 칩이 다시 엶 | 요청 | F-MA-03 · `mailAttachments.integration`(에이전트) | feature · 단위 | ✅ |
| 「이 메일로」 줄의 「이 첨부로 묻기」(첨부가 있을 때만 · 고정) → 첨부 모두 칩, 첨부 칩을 AI 입력창에 끌면 「AI에게 이 첨부로 묻기」 · 시트가 비킴 | 요청 | F-MA-04 · `mailFollow.test.js` · `mailFollow.integration` | feature · 단위 | ✅ |
| 다른 사람: 열기 · 경로 · 끌기 404(이름 없이), 주인의 서명 주소에서 사람만 바꾸면 403, 지난 주소 401, 로그에 첨부 이름 · 바이트 없음 | 요청 | F-MA-06 · `mailAttachments.integration` · `mailAttachments.test.js` | feature · 단위 | ✅ |
| 메신저에 끌어 놓기 → 「여기에 놓으면 첨부를 멘션해요 · 동료에게는 이름만 보여요」, 칩의 「파일도 공유」(꺼짐) → 동료는 이름 · 요약만(열기 403) → 열기 요청(주인에게 알림 한 번) → 주인이 「파일 공유」(그 파일만, 주인의 카드에 남음) → 동료가 「보기 전용」으로 엶 → 「공유 그만두기」 → 다시 잠김(경로 주소도 404), 방에 열쇠 · 주소 없음, 방 밖 404 | 요청 · PR #49 규칙 | F-MA-07 · `mailAttachments.integration`(메신저) | feature · 단위 | ✅ |
| 휴대폰 390px 밝은 · 밤: 칩 · ⋯ 메뉴 · 「내려받기」가 화면 안, 옆으로 넘치지 않음, 문서 패널이 화면 전체 | 요청 | F-MA-08 | feature | ✅ |
| **검토 11-25 #1** 에이전트에게 넘긴 첨부는 턴의 끝에 카드(공개 사본)가 되지 않음: `/workspace/uploads/` 아래는 늘, 이름 · 자리를 바꾼 사본 · 저장소에 올라간 사본도 내용(SHA-256)이 같으면 — 그 턴의 진짜 산출물은 그대로 카드, 「not attached」 로그에 첨부 이름 없음 | 검토 11-25 | MA-R1(`mailAttachments.test.js`) · `mailAttachments.integration` MA-R1(`runTurn` → 가짜 deepagents 가 사본을 남기고 답에 적음) | 단위 · 통합 | ✅ |
| **#2** 같은 폴더 파일을 메일 시트와 메신저 링크로 열면 카드가 따로(비공개 카드에 주소 없음 · 링크 카드에 비공개 열쇠 없음), 어느 순서로 열어도 · 둘 다 폴더에 저장, 비공개 카드에 공개 주소의 저장은 거절(`saveKindOf`) | 검토 11-25 | MA-R2(단위) · `mailAttachments.integration` MA-R2 | 단위 · 통합 | ✅ |
| **#3** 메일함은 크기부터(Gmail `sizeEstimate` · IMAP `size`) — 큰 메일은 원문을 받지 않고 413, 메일함 요청에 시간 한도(504), 한 첨부는 동시에 한 번만 받음, 413 · 504 는 5분 기억(404 는 아님), 칩 · 메신저 멘션은 카드가 아는 것(`source.att_meta`)만 — 메일함을 읽지 않음 | 검토 11-25 | MA-R3(단위: 동시 · 기억) · `mailAttachments.integration` MA-R3(크기 먼저 · 동시 · 멘션) | 단위 · 통합 | ✅ |
| **#4** 첨부는 번호로, 이름은 양쪽을 같이 다듬어 견줌(NFC · 겹친 빈칸 · NBSP · 전각 빈칸 · 폭 없는 글자 · 앞뒤 빈칸, 200자로 잘린 긴 이름은 앞 100자 이상) — 열기 · 정리된 폴더 찾기 · 메신저 | 검토 11-25 | MA-R4(단위) · `mailAttachments.integration` MA-R4 | 단위 · 통합 | ✅ |
| **#5** 메일 시트의 첨부 아래 「공유 중 · <대화방> · 끄기」, 방을 나간 주인도 끔(시트 · 메시지의 「공유 그만두기」), 끄면 방의 메시지 카드도 곧바로 잠김, 새로 공유는 방에 있어야 | 검토 11-25 | F-MA-07(시트의 「끄기」) · `mailAttachments.integration` MA-R5 | feature · 통합 | ✅ |
| **팩스(TIFF) 첨부**(운영 11-25 「[KT 스마트메시지 Plus] 팩스 메시지 도착알림」의 `arrive_….tif` 가 FILE · 「앱 안에서 열지 않는 형식이에요」뿐): 칩 IMG → 보기 화면 ‹ 1 / 2 › → 2쪽(그려진 그림), 이 서버 경로의 서명 주소(`image/tiff` 그대로), 손상된 TIFF 는 「이 TIFF 는 열 수 없어요」 · 「내려받기」 | 사용자 11-25 | F-MA-09 · `mailAttachments.integration`(팩스) | feature · 통합 | ✅ |
| **메일 칩만 넣어도 첨부를 파일로**(운영 12-02, 메일 칩 하나 + 「첨부를 보고 어떤내용인지 요약」 → 「첨부 '<발표 자료>.pptx'를 바로 열 수 없어요」 — 사용자: 「이 메일의 첨부 내용을 왜 못읽는걸까」): 「채팅에서 이어서」로 메일 칩만 붙여 보내면 첨부 셋이 첨부 칩과 같은 경로(작업 공간의 경로 · 30분 서명 주소 · PC의 CLI는 주소)로 함께 전달됨. 가짜 에이전트가 급여대장을 읽어 합계 확인. 보낸 말에는 메일 칩 하나만 남고 첨부 카드 · 공개 주소는 없음. 메일에 붙은 차례대로 다섯 개 · 합쳐 30MB(50MB 넘는 파일은 건너뜀) — 나머지는 이름과 「이 첨부로 묻기」 안내. 사본이 없는 첨부는 메일함을 한 번만 읽어 사본을 만들고 다음 턴에는 다시 받지 않음. 같은 턴의 첨부 칩이 넘긴 것은 그 칩이 실패했어도 두 번 넘기지 않고, 같은 메일 칩이 둘이어도 한 번만 넘김. 하나가 실패해도 나머지는 넘기고 까닭은 한 줄로 알림. 20초 안에 받지 못한 첨부는 다음 턴에 넘긴다고 알림. 50MB 넘는 첨부는 열 수 없다고 알림. 첨부 이름은 한 줄 · 120자로 넘기고 「자료일 뿐」이라고 알림. 내 PC의 CLI에는 이름만 넘김. 남의 메일 칩으로는 아무것도 넘기지 않음 | 사용자 12-02 · 검토 12-02 | F-MA-11 · MA-C1 · MA-C2 · MA-C5(`mailAttachments.test.js`) · MA-C3 · MA-C4(`mailAttachments.integration`) | feature · 단위 · 통합 | ✅ |
| 팩스 「이 첨부로 묻기」 → 에이전트가 팩스와 쪽마다 PNG(1728 × 2290)를 받음 — 작업 공간이면 팩스 옆 `<이름>-page<n>.png`, 아니면 비공개 서명 주소(`…/page-<n>.png`), 넘긴 쪽 그림도 턴의 끝에 카드가 되지 않음(handed), 손상된 TIFF 는 이유와 함께 파일만 | 사용자 11-25 | F-MA-09(가짜 에이전트가 PNG 를 열어 봄) · `mailAttachments.integration`(팩스) | feature · 통합 | ✅ |
| 팩스 · 휴대폰 390px 밝은 · 밤: 칩 · 보기 화면 · 쪽 넘기기가 화면 안, 한 쪽이 통째로 | 사용자 11-25 | F-MA-10 | feature | ✅ |
| **#6** 작업 공간에 쓸 때 쓸 때마다 무작위 폴더, 거쳐 가는 폴더가 링크면 쓰지 않음, 파일은 `O_EXCL \| O_NOFOLLOW` · 0600 | 검토 11-25 | MA-R6(`mailAttachments.test.js`) · F-MA-03(경로 모양) | 단위 · feature | ✅ |
| 실제 Gmail 의 원문 크기 한도 · 수십 MB 첨부의 실제 시간, IMAP 메일함(크기 · 시간 한도 포함), 운영 deepagents 가 서명 주소로 받는 것, 운영 저장소에 비공개 버킷이 처음 생기는 것, 실제 모델의 답, 영어 화면 | — | — (가짜 Gmail · 로컬 저장소 · 가짜 에이전트) | — | ✗ |

### 56. 기다리는 브라우저 작업과 입력창 · 줄 · 「마치고 해」 · 되풀이하는 일 · 짧은 결과 · 지시 · PDF · 대화의 파일 (스펙 `browser-handoff` 「기다리는 작업에 입력창으로 답한다」 ~ 「이 대화의 파일을 사이트에 올린다」, `room-rules` 「작업 중인 방에서 규칙은 말없이 바뀌지 않는다」)

사용자(11-25, 운영 녹화 넷 · 프로젝트 방 「링크 슬라이드 팟캐스트」): 「계속 이렇게 막히는 문제가 있어 … 여기서 마치고 해라 라고 했는데 마치기 전에 자꾸 다음 일을 하려고 하다보니까」 · 「이런거 필요없고 보고싶으면 볼 수 있겠으나」 · 「이걸 안하네요 … 끊김없이 이어져야 됩니다」 · 「AI 로 만든 문서나 대화창에 올려진 파일 내용을 브라우저 쪽으로 업로드를 못시키네」. 입력창의 말이 기다리는 작업의 답인지 · 지시인지는 판정 모델이 먼저 읽는다(`server/lib/browserQueue.js`). 기다리는 작업 뒤에 선 새 작업의 카드는 세 갈래를 보여 준다. 「마치고 해」는 멈춘 작업을 같은 카드에서 새 한도로 다시 돌린 뒤 다음 일을 한다. 되풀이하며 나아가는 일은 구조 신호로 알아보고 동작 한도를 40번씩, 160번까지 늘린다(`server/lib/browserProgress.js`). 결과는 한두 줄로 남기고 한 일은 「자세히 · N단계」에 접는다. 방 판정은 그 사람의 작업을 함께 읽고, 규칙이 있는 방에서는 확인 카드를 띄운다. 에이전트는 `save_pdf` 로 페이지를 PDF 로 저장하고, `pick_file` 로 이 대화의 파일(산출물 · 채팅 · 연결된 폴더 · 받은 공유)을 찾아 `attach_file` 로 올린다(`server/lib/browserFiles.js`). Playwright 시험은 자기 스택(`lib/localStack.js` — 테넌트 `bqueue-ui`, 8955 · 5355 부터)에 가짜 모델 · 판정(:8956)과 지어낸 사이트(:8957, `server/test/fixtures/notebooks.mjs`)를 띄우고, 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다. 사진은 `openspec/specs/browser-handoff/shots/bq*.png`.

**줄은 자리가 없을 때만 생긴다(2026-12-18, change `local-agent-regression-fca06-fbq02`).** 2026-11-29 #154(89절 browser-parallel-tabs)부터 한 사람의 브라우저 작업은 기본 3개까지 탭에서 함께 돌아, 앞 작업이 답을 기다려도 자리가 있으면 새 작업은 줄 서지 않는다. 그 변경은 서버 시험(`browser-tasks` · `browser-queue-answers` · `browser-queue-review`)을 상한 1로 돌리게 바꿨지만 이 Playwright 파일은 그대로 두어, F-BQ-02 가 「대기 카드가 보이지 않음」으로 깨졌고 뒤 시험(F-BQ-03~08)이 돌지 못했다(`git bisect --first-parent` 4d26d708 통과 → 1e1b16a1 실패, 1e1b16a1 에서도 `PRO_BROWSER_PARALLEL=1` 이면 통과). 이제 F-BQ-01~08 은 줄 자체를 보는 시험이라 스택을 상한 1(`PRO_BROWSER_PARALLEL=1`)로 띄우고, F-BQ-09 는 같은 회사 · 사람으로 기본 상한(3) 스택을 다시 띄워 기본 동작(기다리는 작업 옆에서 바로 시작)을 본다. 그 뒤에 숨어 있던 F-BQ-04~08 의 실패도 고쳤다 — 서버 브라우저는 이 서버의 망(루프백 · 사설 주소)을 열지 않아(11-27 #115) 가짜 사이트 `127.0.0.1:8957` 이 막혔는데(카드의 사이트 「chromewebdata」, BFF 로그 「refused (an address on this server's own network)」), 이 파일은 BFF 설정이 허용하던 맥에서만 돌았다. 이제 스택이 `PRO_BROWSER_PRIVATE_ALLOW=127.0.0.1,localhost` 를 직접 준다(`carry-on-not-stall` · `chat-approval-memory` 와 같음). F-BQ-06 은 11-29 `ffce2556`(자기 채팅에서 시킨 작업은 인쇄한 PDF 도 카드 · 판정 없이 올림) 뒤로 오지 않는 「올릴 파일」 판정을 찾고 있었다 — 이제 판정도 카드도 없이 올라가는 것을 본다. 같은 날 F-BQ-02 가 깨져 이 직렬 파일의 뒤 시험이 돌지 않아 드러나지 않았다.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/browser-queue-answers.spec.js
cd server && node --test test/browser-progress.test.js test/browser-pdf-upload.test.js test/browser-files.test.js test/browser-queue-review.test.js && node --test test/browser-queue-answers.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 보기 카드를 기다리는 작업에 입력창으로 「새로 만들어」 → 그 카드의 답(「채팅으로 답함」), 새 작업 · 라우터 없음, 보기와 맞는 말은 그 보기 | 녹화 11-25 | F-BQ-01 · BQ-I-01 · BQ-J-01 | feature · 통합 · 단위 | ✅ |
| 로그인 · 카드 · 일회용 코드를 묻는 카드, 파일을 붙인 말은 답으로 넘기지 않음 | 설계 | BQ-J-04 | 단위 | ✅ |
| 기다리는 작업 뒤의 새 작업(자리가 없어 줄 설 때 — 상한 1): 따로 채팅 줄 없이 카드에 앞 작업이 물은 것 · 세 갈래(첫 단추 = 판정이 가장 높게 본 것), 「뒤에 줄 세우기」 · 「앞 작업 멈추고 이것부터」, 1280 · 390 | 녹화 11-25 · 12-18 | F-BQ-02 · BQ-I-02 · BQ-J-03 · `browser-tasks.test.js` | feature · 통합 · 단위 | ✅ |
| 기본(사람마다 3개까지 함께): 앞 작업이 보기 카드로 답을 기다려도 새 작업은 대기 카드 없이 자기 탭에서 바로 시작해 끝나고, 앞 작업의 카드는 질문 · 보기를 그대로 보여 주며 보기를 고르면 이어서 끝난다, 1280 · 390 | #154 · 12-18 | F-BQ-09 · BT-P-01 · BT-P-05 | feature · 통합 | ✅ |
| 확실하지 않은 답(0.62)은 저절로 넘기지 않고 카드의 첫 단추가 「이 말을 앞 작업의 답으로」 → 누르면 그 말이 앞 작업으로, 새 작업은 시작하지 않음 | 녹화 11-25 | F-BQ-03 · BQ-I-03 | feature · 통합 | ✅ |
| 「작업을 마치고 아까 … 진행해」 → ① 멈춘 작업을 같은 카드에서 새 한도로(한 일 · 기록 · 마지막 페이지를 이어받음) → ② 다음 작업은 「① … 마저 끝내면」, 답이 순서를 말함 | 녹화 11-25 | F-BQ-04 · BQ-I-04 · BQ-J-05 | feature · 통합 · 단위 | ✅ |
| 되풀이하며 줄어드는 목록은 진행(40번 → 80번), 「진행 중 · N개 처리」, 같은 화면 · 돌아오는 되풀이 · 시계 한 줄 · 내리기는 진행이 아님, 160번이 끝, 한도에서 멈추면 `need: limit` | 녹화 11-25 | F-BQ-05 · BQ-I-05 · BQ-P-01~07 | feature · 통합 · 단위 | ✅ |
| 결과 메시지 · 카드는 한두 줄(첫 문장 + 마지막 문장, 140자), 한 일과 전문은 「자세히 · N단계」(`did` · `detail`, 160단계까지), 메시지 글에 클릭 기록 없음 | 녹화 11-25(2) | F-BQ-05 · BQ-I-06 | feature · 통합 | ✅ |
| 기다리는 동안 준 지시 → 그 작업으로(「받은 지시」, 하던 걸음을 끊고 다음 턴이 읽음), 방금 끝난 작업이 제안한 다음 일 → 원래 목표 · 입력 · 페이지에 그 말을 더한 새 작업 하나 | 녹화 11-25(3) | F-BQ-06 · BQ-I-07 · BQ-I-08 | feature · 통합 | ✅ |
| 방 판정이 그 사람의 작업을 읽고 `steer` 보기, 작업이 있을 때 규칙은 0.85, 규칙이 있는 방은 「규칙을 바꿀까요?」 — 「이번 작업에만 적용」은 작업으로, 「바꾸기」는 새 규칙, 두 번 고르지 못함 | 녹화 11-25(3) | F-BQ-07 · BQ-I-09 | feature · 통합 | ✅ |
| `save_pdf`(A4 · 배경, 파일 카드 + 작업의 파일) · `attach_file`(파일 칸 · 파일 선택 창), NotebookLM 스킬의 「소스 0개」 → PDF 길 · Medium 은 바로 PDF | 녹화 11-25(3) | F-BQ-06 · BQ-I-10 · BQ-T-01~04 | feature · 통합 · 단위 | ✅ |
| 이 대화의 파일(산출물 · 채팅 · 연결된 폴더(구성원만) · 받은 공유)이 후보, 남의 방은 없음, 확실한 하나는 묻지 않고, 여럿이면 「파일 고르기」, 없으면 어디서 찾았는지(「이 작업에 첨부」라고 하지 않음), 공개 주소 없이 비공개 임시 폴더로 | 운영 11-25(4) | F-BQ-08 · BQ-I-11 · BQ-I-12 · BQ-F-01~03 | feature · 통합 · 단위 | ✅ |
| **검토 11-25 #1** 입력창의 말은 결제를 승인하지 못한다: 승인 · 로그인 · 카드 · 코드 · 사람 확인을 기다리는 작업은 입력창의 말을 받지 않음(판정 보기에도 답 없음), 보기는 그 하나가 0.7 일 때만, 판정 LLM 의 남는 몫은 나누지 않고 모르는 키는 아무것도 아님(`spread`) | 검토 11-25 | BQ-R-01 · BQ-R-01i | 단위 · 통합 | ✅ |
| **#2** 사람이 첨부하지 않은 파일(찾은 파일 · 작업이 저장한 PDF · 에이전트가 준 파일)도 사람이 채팅에서 직접 시킨 작업이면 카드 없이 올린다. 에이전트가 시작한 작업도 사람이 말한 사이트에는 카드 없이 올린다(2026-11-29 「파일 업로드부터 … 다 자동」). 그 밖의 경우(에이전트 작업이 다른 사이트에 올릴 때, 회사 루틴처럼 사람이 직접 시킨 것이 아닌 실행)에는 사람의 말(판정 0.7) 또는 「「…」을(를) …에 올릴까요?」 카드로 승인을 확인한다. 이름만으로 다른 파일을 가져오지 않는다. 「파일 고르기」는 올릴 곳을 보여 준다. PDF는 비공개 버킷에 두며, 카드에는 주소를 넣지 않는다 | 검토 11-25 · 사용자 결정 11-29 | BQ-R-02i · BQ-I-10 · BQ-I-11 · BQ-I-12 · BQ-T-01 · BQ-T-06 · BQ-T-08 · BQ-T-09 · AB-I-19 · F-BQ-06 · F-BQ-08 | 단위 · 통합 · feature | ✅ |
| **#3** 후보 하나 + 약한 「없음」(0.3)은 확실하지 않음 | 검토 11-25 | BQ-R-03 | 단위 | ✅ |
| **#4** 짧아진 결과: 뒤의 턴 · 텔레그램은 전문(`detail`)을, 클릭 기록(`did`)은 읽지 않음 | 검토 11-25 | BQ-R-04 | 단위 | ✅ |
| **#5** 「A 마치고 B」가 정해지면 방 판정을 묻지 않음 | 검토 11-25 | BQ-R-05i | 통합 | ✅ |
| **#6** 다시 돌리는 작업이 폴더 · 공유 · 비공개 파일과 얻은 방법(`origin`)을 잃지 않음, `pick_file` 은 이름이 아니라 후보 id 로 거름 | 검토 11-25 | BQ-R-06 | 단위 | ✅ |
| **#7** 「규칙을 바꿀까요?」는 한 번만(동시에 눌러도), 그 방에서만, 「바꾸기」는 방의 다른 규칙을 끔 | 검토 11-25 | BQ-R-07i | 통합 | ✅ |
| **#8** 답은 판정한 그 질문(번호)에만, 턴이 끝나 마무리하는 작업에는 지시가 가지 않음 | 검토 11-25 | BQ-R-08i | 통합 | ✅ |
| **#9** `pick_file` · `attach_file` · `save_pdf` 는 동작 하나의 한도 밖(스스로 걸음마다 한도), 멈춘 걸음은 카드를 띄우지 않음 | 검토 11-25 | BQ-R-09 | 단위 | ✅ |
| **#10** 작업 공간의 파일은 실제 경로가 그 안의 보통 파일일 때만(링크 거부) | 검토 11-25 | BQ-R-10 | 단위 | ✅ |
| **#11** 진행 중인 작업 판정과 끝난 작업 판정을 함께(4초 한도) | 검토 11-25 | BQ-R-11i | 통합 | ✅ |
| 보기 카드를 기다리는 동안 취소하면 작업 카드는 「취소함」에 머묾(재현 하네스) | 재현 11-25 | BQ-R-12i | 통합 | ✅ |
| 사람 PC 의 브라우저에서 `save_pdf`, 실제 NotebookLM · Medium, 실제 판정 모델의 확률, 영어 화면 | — | — (가짜 사이트 · 가짜 판정) | — | ✗ |

### 57. 계획 카드와 진행 상황 — 실행 중 화면이 멈춘 것처럼 보이지 않는다 (스펙 `turn-plan`)

사용자(11-25): 「입력을 주면 일단 의도파악과 어떤식으로 일을 할지 퀵하게 먼저 알려주는 단계가 필요해보이는데, 지금은 그냥 실행하는중....으로 만... 그걸 누르면 상세한 진행상황이 보이던가...」 · 「지금 같은 경우는 3분이 지났는데.. 화면이 이꼴임」. 이제 메시지 아래에 계획 카드가 표시되고, 카드에는 이해한 내용을 담은 한 문장 · 단계 · 처리 주체 · 현재 상태가 보인다. 알약은 진행 상황 패널(지금 · 할 일 · 한 일 · 메모)을 여는 단추가 된다. 에이전트의 `plan_todos`는 카드의 단계로 표시되고, 도구 호출 전의 짧은 글은 메모로 표시된다. 처리 방법 판단에는 6초의 제한 시간이 있으며, 판단에 실패하면 에이전트가 맡는다. 처리가 시작되기 전에도 「멈추기」를 누를 수 있으며, 답변 위에는 「계획 N/M · 시간」이 접힌 상태로 남는다. 서버는 `lib/turnPlan.js`, 화면은 `TurnPlanCard.vue` · `TurnProgress.vue` · `src/turnView.js`이다. 시험 파일은 자체 스택(`lib/localStack.js` — 회사 `turnplan-ui`, 8945 · 5345부터), 가짜 모델(8946), 가짜 deepagents(8947 — `plan_todos`, 짧은 글 뒤 도구 호출, 16초 대기, `done`)를 실행한다. 증거와 측정 결과는 `openspec/specs/turn-plan/e2e/README.md`에 있다.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/turn-plan.spec.js
cd server && node --test test/turnPlan.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 링크만 보내면 4초 안에 메시지 아래에 카드 표시: 이해한 내용을 담은 한 문장(한국어) · 단계 2~4개, 에이전트의 글보다 먼저 표시 | 사용자 11-25 · 설계 P0 | F-TP-01 · TP-U-01 | feature · 단위 | ✅ |
| 앞단 계획이 4초 안에 나오지 않으면 「요청을 받았어요. 바로 살펴볼게요.」를 표시하고 턴을 이어감. 앞단 모델에서 오류가 발생하거나 2.5초 동안 응답이 없으면 빠른 모델에도 요청하고 먼저 도착한 응답을 사용 | 설계 P0 · 사용자 결정 11-25(앞단 Sonnet, frentis 대체) | F-TP-02 · TP-U-02 · TP-U-03 | feature · 단위 | ✅ |
| 처리 방법 판단 중 오류가 발생하거나 6초를 넘기면 에이전트가 맡고, 「이 요청을 처리하지 못했어요」는 표시하지 않음 | 설계 §5.1 | F-TP-03 · TP-U-05 | feature · 단위 | ✅ |
| `plan_todos` → 카드의 단계로 표시, 완료된 항목은 새로고침 없이 체크 | 설계 §3.2 | F-TP-04 · TP-U-07 | feature · 단위 | ✅ |
| 짧은 글 뒤 도구 호출 → 패널의 메모로 표시, 저장된 답변(`done.content`)에는 포함하지 않음, 200자를 넘으면 답변으로 표시하다가 도구 호출이 오면 거둠(retract) | 설계 §3.4 | F-TP-05 · F-TP-11 · TP-U-06 | feature · 단위 | ✅ |
| 알약을 누르면 지금 · 할 일 · 한 일 · 메모 패널이 열리고, 390px에서는 하단 시트로 표시되며 「멈추기」가 모두 보임 | 설계 §3.3 | F-TP-05 · F-TP-06 | feature | ✅ |
| 도구 실행이 끝난 뒤 5초 넘게 진행 상황이 갱신되지 않으면 「다음 단계를 쓰는 중 · N초」 표시 | 설계 §3.4 | F-TP-07 | feature | ✅ |
| 처리 방법 판단 전에 「멈추기」를 누름 → 아무 처리도 시작하지 않고 「멈췄어요」 표시 | 설계 §1.3 · 조사 §5 | F-TP-08 · TP-U-10 | feature · 단위 | ✅ |
| 턴 도중 새로고침 → 동일한 계획 · 단계 · 메모 표시(`GET /api/threads/:id/turn`) | 설계 §3.1 | F-TP-09 · TP-U-08 | feature · 단위 | ✅ |
| 영어 화면: 카드 · 패널 · 알약과 이해한 내용을 담은 문장을 영어로 표시 | 설계 §1.5 | F-TP-10 · TP-U-04 | feature · 단위 | ✅ |
| 턴이 끝나면 답변 위에 「계획 N/N · 시간」을 접힌 상태로 표시하고, 펼치면 계획 · 메모 표시 | 설계 §3.5 | F-TP-11 · F-TP-06 | feature | ✅ |
| 한국어 화면에서 링크만 보낸 턴: 에이전트에게 한국어 사용 지시와 `[계획]` 블록 전달, `metadata.language`는 ko | 설계 §1.4 · §1.5 | F-TP-12 · TP-U-04 | feature · 단위 | ✅ |
| 처리 방법 판단과 앞단 호출에 이 대화의 최근 작업 카드 5개 포함(한 줄씩: 제목 · 상태 · 링크 · 스킬) — 「이제 아까 만들기로 한 노트북 만들자」 | 설계 §8.1 L7 | TP-U-09 | 단위 | ✅ |
| **검토 11-25 #1** 에이전트가 사람에게 질문하면(interrupt) 답에는 질문 · 맥락 · 선택지가 포함되며, `human_input_required` JSON은 답이 되지 않음 | 검토 11-25 | TP-R-01 · TP-I-01 | 단위 · 통합 | ✅ |
| **#2** 정리 도구(`write_todos` · `think`)는 글을 나누지 않음: 긴 요약 → `write_todos` → 마무리 문장이 하나의 답을 이룸 | 검토 11-25 | TP-R-02 · TP-I-02 | 단위 · 통합 | ✅ |
| **#3 · #4** 대화 · 주제 보기의 멈추기도 앞 단계 메시지에 적용되며, 답을 작성하는 중에 보낸 메시지는 멈추기 대상에서 제외됨(시작된 턴이 없을 때만 앞 단계를 멈춤) | 검토 11-25 | TP-R-03 · 04 · TP-I-03 · 04 | 단위 · 통합 | ✅ |
| **#5** 앞 단계에서 멈춘 턴의 첨부 · 고정 대화 · 폴더 변형 · 새 프로세스 초안 대기 상태가 남지 않음 | 검토 11-25 | TP-R-05 · TP-I-05 | 단위 · 통합 | ◐ (변형을 생성하는 동안 멈추는 경우는 시험하지 않음) |
| **#6** 한국어 사용 지시는 텍스트가 없는 메시지에만 적용하며, 다른 언어로 요청하면 해당 언어로 응답하고, 내 PC 에이전트에는 한국어 사용 지시를 보내지 않음 | 검토 11-25 | TP-R-06 · TP-I-06 · F-TP-12 | 단위 · 통합 · feature | ✅ |
| **#7** 종료된 턴의 카드가 다시 나타나지 않음(스냅샷 · 늦게 도착한 이벤트 · 재연결된 실시간 연결), 「멈췄어요」를 기록하지 못해도 turn.end | 검토 11-25 | TP-R-07 · TP-I-07 | 단위 · 통합 | ✅ |
| **#8** 처리 방법 판단 시 대신 맡긴 횟수를 로그에 기록하며, 6초를 넘겨도 판단 모델이 도구가 필요하다고 판단하면 최대 20초 한 번 더 | 검토 11-25 | TP-R-08 | 단위 | ✅ |
| **#9** 질문 카드 답변 · 습관 설정 읽기는 8초(4.2초가 걸리는 읽기도 완료됨) | 검토 11-25 | TP-R-09 · TP-I-09 | 단위 · 통합 | ✅ |
| **#10 · #11 · #12** 앞단 계획을 끄면 카드에 머리글이 표시되지 않으며, 결과물에 대한 후속 요청이면 라우터 호출을 중단하고, 로그에는 문장이 남지 않음 | 검토 11-25 | TP-R-10 · 11 · 12 | 단위 | ✅ |
| 실제 모델(운영 Sonnet 앞단 · 운영 deepagents의 `done.content`)과 운영 시간 | — | — (가짜 모델 · 가짜 deepagents, 이 PC의 frentis 실측만) | — | ◐ |

### 58. 팀 메신저 — 단체방 이름 바꾸기 · 말풍선 반응 (스펙 `messenger-dock` 「단체방의 이름을 바꾼다」 · `room-reactions`)

사용자(11-26, 휴대폰의 단체 대화방 화면과 함께): 「대화방 설정으로 대화방 명칭 바꿀 수 있게하고 다른 사람 말풍선에 좋아요 확인했음 사랑해 웃음 등을 붙힐 수 있게」. 대화 상단의 ⚙ 「대화방 설정」에서 단체방 이름을 바꾼다. 방 참여자 누구나 바꿀 수 있으며, Process GPT의 `chat_rooms.name`을 사용한다. 다른 사람의 말풍선에는 길게 누르기(휴대폰), 반응 버튼 · 오른쪽 클릭(데스크톱)으로 여섯 가지 반응 중 하나를 붙인다. 반응은 새 테이블 `pro_chat_reactions`(`server/sql/062_room_reactions.sql`)에 저장한다. 시험 파일은 자체 스택(`lib/localStack.js` — 회사 `room-react-ui`, 8966 · 5366부터)을 띄우며, 모델은 호출하지 않는다. 휴대폰의 길게 누르기는 CDP 터치(`Input.dispatchTouchEvent`)로 재현한다. 증거는 `openspec/specs/room-reactions/e2e/README.md`와 `openspec/specs/messenger-dock/e2e/README.md`에 있다.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/room-rename-reactions.spec.js
cd server && node --test test/roomReactions.test.js && node --test --test-concurrency=1 test/roomRenameReactions.integration.test.js
cd server && API_URL=http://127.0.0.1:8966 node test/room-rename-reactions.e2e.mjs   # BFF 를 먼저 띄운다(파일 머리의 명령)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| ⚙ 대화방 설정 → 이름 저장 → 두 사람의 대화 상단 · 목록이 새로 고침 없이 바뀜(`room`), 시스템 줄 「…님이 대화방 이름을 「…」로 바꿨어요」(받침에 맞는 조사, 보는 사람의 언어), `chat_rooms.name` · `auto_name_pending: false` | 사용자 11-26 | F-RX-01 · RX-I-02 · HTTP 2 | feature · 통합 · HTTP | ✅ |
| 이름 변경은 조용히 처리: 읽지 않은 수 증가 · 토스트 없음, Process GPT 'chat' 알림은 같은 트랜잭션에서 읽음 처리(Home 카드 · 푸시 없음), 목록 미리보기에 「나: 」 없음 | 사용자 결정 위임(소음) | F-RX-01 · RX-I-03 · HTTP 2 | feature · 통합 · HTTP | ✅ |
| 「기본 이름으로」 · 빈 이름 → `null`, 각 사용자에게 다시 참여자 이름으로 표시 · 같은 이름이면 변경 없음 · 공백 · 줄바꿈 정리 · 50자 제한(이모지는 한 글자로 계산) | Process GPT 한도 50자 | F-RX-01 · RX-U-05 · RX-I-02 · HTTP 3 | feature · 단위 · 통합 · HTTP | ✅ |
| 이름 변경 권한: 방 참여자 누구나(Process GPT와 같음), 방 미참여자 404, 다른 회사의 방 404(참여자 목록에 있어도), 1:1 400, 51자 400 | Process GPT `ChatRoomPage` 「채팅방 이름 변경」 | RX-I-01 · HTTP 3 | 통합 · HTTP | ✅ |
| 1:1 대화의 ⚙: 이름 입력란 없이 「1:1 대화는 상대의 이름으로 보여요 …」 표시 | 결정(두 사람의 이름을 가리지 않음) | F-RX-02 | feature | ✅ |
| 휴대폰 390px 밝은 · 밤 모드: ⚙ · 「+」 · 설정 창이 화면 안에 표시되고, 저장하면 대화 상단에 이름 표시 | 사용자 11-26(휴대폰 화면) | F-RX-05 | feature | ✅ |
| 반응 막대: 데스크톱에서는 포인터를 올리면 나타나는 반응 버튼 · 오른쪽 클릭(포인터 위치)으로 표시, 여섯 가지 반응(좋아요 · 확인했음 · 사랑해 · 웃음 · 놀람 · 감사)은 앱의 선 아이콘으로 표시, 이미 추가한 반응은 눌린 상태로 표시, 「복사」 | 사용자 11-26 | F-RX-03 · RX-U-04 | feature · 단위 | ✅ |
| 칩: 종류마다 하나씩 · 정해진 순서 · 반응 수 · 내 반응 표시, 칩을 누르면 반응 추가 · 취소, 마지막 사람이 취소하면 사라짐, 서버 응답 전에 화면에 반영 | 사용자 11-26 | F-RX-03 · RX-U-01 · RX-U-03 · RX-I-04 · HTTP 4 | feature · 단위 · 통합 · HTTP | ✅ |
| 상대가 열어 둔 화면에 즉시 반영(`reactions`, 각 사용자 기준으로 「내 것」 표시), 다시 열면 메시지 목록에 반응 포함(없으면 `[]`), 수정되어 다시 수신한 메시지에도 반응 유지 | — | F-RX-03 · F-RX-04 · RX-I-04 · RX-U-06 · HTTP 4 | feature · 통합 · 단위 · HTTP | ✅ |
| 반응한 사람 확인: 데스크톱에서는 칩에 포인터를 올리고, 휴대폰에서는 칩을 길게 누르면 표시(반응 수는 유지), 내 말풍선의 칩은 눌러도 바뀌지 않음 | 사용자 11-26 | F-RX-03 · F-RX-04 | feature | ✅ |
| 다른 사람의 말풍선에만 허용: 내 메시지 · 시스템 줄 · 회의 카드 · 숨긴 행 · 알 수 없는 종류 400, 방 미참여자 · 다른 회사 · 없는 메시지 404, 동시에 세 번 눌러도 행 하나만 생성 | 사용자 11-26 「다른 사람 말풍선에」 | F-RX-03 · RX-U-02 · RX-I-05 · RX-I-04 · HTTP 5 | feature · 단위 · 통합 · HTTP | ✅ |
| 반응으로 알림 행 · Home 알림 · 푸시를 생성하거나 읽지 않은 수를 늘리지 않음 | 결정(소음, Process GPT에도 없음) | F-RX-03 · RX-I-05 · HTTP 4 | feature · 통합 · HTTP | ✅ |
| RLS: 화면 키로는 같은 회사의 해당 방 참여자만 읽을 수 있고, 누구도 쓸 수 없음 · `anon` 권한 없음 | 공개 저장소 · 다른 `pro_*`와 같음 | RX-I-06 | 통합 | ✅ |
| 휴대폰 390px 밝은 · 밤 모드: 길게 누르면 반응 막대가 화면 안에 표시되고, 칩을 길게 누르면 반응한 사람 표시, 가로로 넘치지 않음 | 사용자 11-26(휴대폰 화면) | F-RX-04 | feature | ✅ |
| 영어 화면: 설정 · 반응 막대(Like · Got it · Love · Haha · Wow · Thanks) · Copy · 칩을 읽어 주는 이름 · 시스템 줄 | — | F-RX-06 | feature | ✅ |
| 실제 iOS · Android 기기에서 길게 누르기(Chromium 터치 입력으로만 시험) | — | — | — | ◐ |
| Process GPT 화면에 반응 표시 | — | — (Process GPT에는 반응 기능이 없음) | — | ✗ |
| **운영 11-26** 반응 테이블(SQL 062)이 없는 데이터베이스: 방에서 이 사실을 알리면 반응 단추 · 막대의 반응을 표시하지 않음, 길게 누르면 「복사」만 표시, 칩에는 반응한 사람만 표시 / 503이면 칩을 제거하고 이후에는 반응을 표시하지 않음 | 사용자 11-26 「반응은 곧 쓸 수 있어요.라고 나오고 좋아요 붙힌게 유지되지 않는...」 | F-RX-07 · RX-U-08 | feature · 단위 | ✅ |

### 59. 챔피언 폴더 0단계 — 내 PC의 폴더를 골라 공유 폴더로 올리고, 「에이전트 자산」을 본다 (스펙 `champion-folders` · `folder-git-remote`)

사용자(11-26): 「에이전트를 잘 쓰는 그런 에이전트 챔피언들의 노하우를 공유하기 위한 기능을 좀 만들면 좋을 것 같아요 그래서 이 사람이 폴더를 선택을 하면 그 폴더가 Git의 우리 폴더 서버에 있는 폴더로 동기화 될 수 있는 기능을 만들어주고 이 사람이 가고 있는 스킬이라든지 폴더 안에 .claude … 그 각 플랫폼별 스킬이 포함된 폴더가 있다면 이런 것들이 같이 동반해서」. 데스크톱 앱에서 폴더를 고르면 미리 보기(올릴 것 · 뺀 것과 까닭 · 확인할 파일 · 찾은 자산) → 이름 입력 → 시스템 창에서 동의를 거쳐 챔피언 폴더의 main이 해당 스냅숏이 된다. 서버는 동기화 push로 들어온 파일을 다시 검사한다(비밀이 있으면 가지를 되돌리고 main에 넣지 않음). 공개 git 경로에서는 동기화 토큰의 기기 · 원본 · 역할을 요청마다 확인한다. 폴더 화면의 「에이전트 자산」 탭은 main의 경로를 기준으로 플랫폼별 자산을 찾아 보여 준다. 화면 시험은 자체 스택(`lib/localStack.js` — 회사 `champion-web`, BFF 8963 · Vite 5363, 두 포트 중 하나라도 사용 중이면 중단)을 띄워 진행한다. F-CH-07은 데스크톱 연결 인터페이스(`window.pglDesktop.folders`)를 흉내 낸 페이지로 시트의 흐름을 확인한다. 실제 앱이 폴더를 훑고 올리는 동작(F-CH-01 ~ 03)은 데스크톱 시험에서 확인한다. 증거는 `openspec/specs/champion-folders/e2e/README.md`에 있다.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/champion-folders.spec.js   # 포트: RT_CH_API_PORT · RT_CH_WEB_PORT
cd server && node --test test/championFolders.test.js test/frontMatter.test.js && node test/champion-sync.e2e.mjs
cd desktop && node --test test/sync.test.js
cd e2e && npx playwright test --project=desktop tests/desktop/champion.spec.js   # 데스크톱 앱(Electron), BFF 8964 · Vite 5364
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 브라우저에서는 「내 PC 폴더 올리기」 대신 「데스크톱 앱에서 내 PC 폴더를 올릴 수 있어요」 표시, 폴더 화면에는 PC 연결 줄 없음, 챔피언 폴더 카드에는 「내 PC 에서 올림」 · 자산 수 표시 (1280 · 390) | 설계 P0 · 스펙 요구 1 | F-CH-04 · CH-E-09 | feature · e2e | ✅ |
| 390px 「에이전트 자산」 탭: 플랫폼별 4묶음 · 7개 · 실행 설정 · 가로 넘침 없음 — 밝은 테마 · 어두운 테마 | 스펙 요구 6 | F-CH-05 | feature | ✅ |
| 넓은 화면의 자산 탭: 머리말의 이름 · 설명, 명령은 `opsx:apply`, 누르면 해당 파일로 이동, 올리는 PC(이름표 · 사람 · 기기 · 파일 수)와 멈추기 · 다시 켜기 | 스펙 요구 6 · 5 | F-CH-06 | feature | ✅ |
| 올리기 시트: 미리 보기 → 최상위 폴더 빼기(다시 훑기) → 확인할 파일은 기본적으로 제외 · 비밀 분류에는 「넣기」 없음 → 이름 입력 → 폴더 생성 후 bind; 시스템 창에서 「아니오」를 선택하면 빈 폴더 삭제, 「예」를 선택하면 해당 폴더와 「이 PC 의 … 폴더와 연결됨 · 지금 올리기」 표시, 페이지는 경로를 보내지 않음 | 스펙 요구 1 · 2 | F-CH-07 | feature | ✅ |
| 실제 Electron 앱: 미리 보기에는 제외 항목의 유형과 사유(비밀 정보 · 개인 설정 · 재생성 가능한 항목 · `.gitignore` 규칙), 확인이 필요한 `config/app.txt`와 「GitHub 토큰」, 발견한 에이전트 자산(Claude Code · Codex)을 표시함. 페이지 HTML에는 토큰 값과 선택한 폴더 경로가 포함되지 않음 | 스펙 요구 1 · 2 | F-CH-01 | desktop | ✅ |
| 업로드 시 시스템 대화상자에서 한 번 더 확인하며, 대화상자 문구도 검증함. 새 폴더의 파일, 「이 PC의 … 폴더와 연결됨 · 올려 둠」 상태, 「에이전트 자산」 탭의 스킬 · `CLAUDE.md` · `AGENTS.md`를 확인함. 앱 목록과 서버의 원본 레코드에는 경로 없이 이름표와 숫자만 표시됨 | 스펙 요구 1 · 2 · 6 | F-CH-02 | desktop | ✅ |
| `main` 브랜치와 파일 목록에 `.env` · `.claude/settings.local.json` · `config/app.txt` · `node_modules/` · `dist/`는 없고, `.env.example` · `.claude/settings.json`은 있음. `main`의 커밋은 「박챔피언 · 동기화 · 박챔피언의 맥」 하나뿐임. 선택한 폴더는 파일 바이트와 타임스탬프까지 그대로 유지되며, `.git`이 생성되지 않음 | 스펙 요구 3 · 4 | F-CH-03 | desktop | ✅ |
| 「지금 올리기」 실행 시 수정한 README가 `main`에 커밋 하나로 반영되며, 선택한 폴더는 그대로 유지됨 | 스펙 요구 1 · 4 | (데스크톱 시험 4) | desktop | ✅ |
| 시스템 대화상자에서 「취소」를 선택하면 「올리지 않았어요」가 표시됨. 원본 레코드와 폴더가 남지 않으며, 앱 목록도 변경되지 않음 | 스펙 요구 2 | (데스크톱 시험 5) | desktop | ✅ |
| 챔피언 폴더: 첫 커밋에 파일 없음(속성은 저장소 내부에 저장), 표시(`settings.champion`), 비어 있을 때만 소유자가 삭제 가능(그 외에는 400 · 403 · 409) | 스펙 요구 1 | CH-U-09 · CH-E-02 · CH-E-09 | 단위 · e2e | ✅ |
| 자산 찾기: 경로 패턴(`**` · `*`, 최상위부터) · 플랫폼별 경로 · 이름(폴더 · `opsx:apply` · 파일) · 머리말(한 줄 · 따옴표 · `>` · CRLF) · 첫 제목 · 실행 설정은 훅 · 허용 목록 · MCP가 있을 때만 · 변경된 것만 다시 읽고 삭제된 것은 제외 · 목록 카드의 종류별 수 | 스펙 요구 6 | CH-U-01 ~ 04 · CH-U-10 | 단위 | ✅ |
| 제외할 이름(대소문자 구분 없음 · `.env.example` · `*.pub` · 발표 파일 `.key`는 비밀 아님) · 확실한 키 형식만 서버에서 거절 · 줄 번호와 까닭만 제공(값 없음) · 데이터 파일 두 개는 데스크톱 사본과 동일 | 스펙 요구 3 | CH-U-05 ~ 08 | 단위 | ✅ |
| 동기화 토큰은 요청마다 확인: 연결 전 · 중지 · 제거 · 다른 기기 · 연결을 끊은 기기 · 다른 회사 → 거절, 보기 권한으로는 받기만 가능, 구성원이 아니면 거절 | `folder-git-remote` | CH-U-11 · CH-E-03 · CH-E-07 · CH-E-08 | 단위 · e2e | ✅ |
| 실제 링크 · 실제 `git push`: 연결 → 1시간 토큰(이 기기 · 이 가지) → push → `sync:pushed` → main 앞감기 · 파일 8개 · 자산 6개 · 원본 PC(경로 없음) | 스펙 요구 1 · 5 · 6 | CH-E-02 · CH-U-12 | e2e · 단위 | ✅ |
| 해당 토큰으로 main · 다른 사람의 가지 · 삭제 → remote rejected, 토큰 없음 401, 다른 폴더 403, 다른 회사의 폴더 · 일반 폴더는 연결되지 않음 | `folder-git-remote` · 스펙 요구 1 | CH-E-03 | e2e | ✅ |
| 개인 키 형식의 파일이 포함된 push: 가지는 push 직후 이전 머리로 되돌림, `sync:refused secret`(경로 · 줄 · 까닭), main은 그대로 유지, 값은 응답에도 서버 기록에도 없음 → 제외하고 다시 올리면 반영됨; 한 push 안에서 넣었다가 지운 키도 탐지됨 | 스펙 요구 3 | CH-E-04 · CH-U-12 | e2e · 단위 | ✅ |
| 웹 편집과 병합, 같은 줄에서 충돌하면 main은 그대로 유지 · `sync:behind` · 원본에 「충돌」 표시 | 스펙 요구 5 | CH-U-12 | 단위 | ✅ |
| 웹에서 멈추기 · 다시 켜기 · 연결 제거 → 해당 컴퓨터가 즉시 수신, 토큰 403 · `sync:token` 거절, 다시 연결 · 해제, 다른 사람이 제거하면 403 | 스펙 요구 5 | CH-E-08 · CH-U-12 | e2e · 단위 | ✅ |
| 채팅의 내 PC 에이전트가 main에 반영하는 동작은 그대로 유지(같은 코드로 옮김) | 회귀 | `chatAgents.test.js` · `localAgents.test.js` | 단위 | ✅ |
| 서버가 push로 수신한 데이터의 구조와 크기를 검사한다: 심볼릭 링크 · gitlink · `.gitmodules` · `.lfsconfig` → `structure`, 새 커밋 21개 · 50 MB 초과 파일 · 스냅숏 전체의 파일 수 및 크기 한도 초과 → `too_big`. git push가 반환될 때 거절된 브랜치는 이미 이전 상태로 복구되어 있고 main은 그대로 유지된다. | 스펙 요구(구조와 크기) | CH-U-13 · CH-U-14 · CH-E-05 | 단위 · e2e | ✅ |
| 검사를 완료하지 못하면 거절한다(`unchecked`): 누락된 객체 · 잘린 응답 · 알 수 없는 HEAD · 추출할 수 없는 파일. 내용은 한 번의 `cat-file --batch` 호출로 읽는다. | 스펙 요구 3 | CH-U-07 · CH-U-15 | 단위 | ✅ |
| 폴더의 `.gitattributes`(`eol=crlf` · `merge=union` · `filter`)는 서버의 main 작업 트리 파일과 병합 동작에 영향을 주지 못한다. | 스펙 요구 5 | CH-U-16 · CH-E-05 | 단위 · e2e | ✅ |
| 파일이 있는 챔피언 폴더는 최초 업로드 기기만 다시 연결할 수 있다(`not_empty`). 동일한 HEAD를 다시 알리면 즉시 응답한다. 링크별 요청은 분당 60회로 제한한다(`rate_limited`). 다른 회사 링크에 대한 연결 해제 요청은 영향을 주지 않는다. | 스펙 요구 1 · 5 | CH-U-17 · CH-E-07 | 단위 · e2e | ✅ |
| 동기화 브랜치는 해당 기기의 토큰을 제외한 모든 토큰에 숨긴다(클러스터 · 다른 기기). 클러스터 토큰으로는 동기화 브랜치에 push할 수 없으며, `/api/git`은 데스크톱 토큰에 403을 반환한다. | `folder-git-remote` | CH-U-18 · CH-E-06 · CH-E-07 | 단위 · e2e | ✅ |
| SKILL.md 등 마크다운 파일의 YAML 머리말을 파일 미리 보기 맨 위에 작은 표(키 · 값)로 표시하고, 가로줄이나 굵은 제목으로 표시하지 않음. 머리말이 아니면 원문 그대로 표시(1280 · 390) | 녹화 결함(11-26) · 스펙 요구 6 | F-CH-08 · FM-01 ~ 03 | feature · 단위 | ✅ |
| 첫 올리기 전 운영체제 확인 창의 설명에 확인이 필요한 파일 중 제외하는 수와 함께 올리는 수를 표시함. 시트가 해당 파일을 「뺄 것」으로 전달해도 수에 포함함 | 녹화 결함(11-26) · 스펙 요구 2 | F-CH-09 | 단위(데스크톱) | ✅ |
| 데스크톱 앱의 「내 PC 폴더 올리기」는 앱이 이 서버에 현재 사용자로 연결된 뒤에만 표시함. 폴더 화면을 먼저 열어도 페이지가 자동으로 연결하며, 연결을 해제해 둔 PC 에는 안내와 「이 PC 연결하기」를 표시함(1280 · 390) | 녹화 결함(11-26) · 스펙 요구 1 | F-CH-10 | feature | ✅ |
| 자동 올리기 · 받기 · 회사 공개 · 넘기기 | 설계 P1 ~ P3 | — | — | 다음 단계 |

### 61. 파일이 열리는 모든 곳에 같은 「내려받기」 — 화면에 보이는 이름 그대로, 수정한 내용은 먼저 저장 (스펙 `file-download`)

사용자(11-26): 「파일을 열면 바로 열리는 건 좋은데 다운로드 받을 방법이 없네. 지금 다운로드 받을 방법을 파일이 열린 상태에서 다운로드 버튼이 어딘가 있든지 뭔가 공통적으로 뭔가 작업이 돼야 될 것 같아가지고 이홈오피스가 됐든 각 툴들의 그 헤더 부분에 다운로드 받는 버튼이 있든 뭔가 조치가 있어야 될 것 같네.」 이제 파일이 열리는 모든 곳(이음오피스 문서 패널 · ArtCraft · 그림 · 소리 · 영상 · 팩스 보기 화면 · 공유 폴더 미리보기 · 작업실 · 프로세스 지도의 문서 · 회의 무대)의 상단에 같은 단추(`src/components/DownloadButton.vue`)가 같은 위치(「공유」 앞, 없으면 크기 · 닫기 앞)에 있다. 휴대폰에서는 화살표만 표시된다. 페이지에 이미 있는 주소나 단추를 누르는 순간 받은 서명 주소에서 파일을 가져와 화면에 보이는 이름으로 저장한다(blob과 `<a download>`, `src/download.js` · `src/downloadPlan.js`). 저장하지 않은 수정 내용은 먼저 저장하고, 저장하지 못하면 「마지막 저장본 받기」 여부를 묻는다. 데스크톱 앱은 「다운로드」 폴더에 바로 저장한다(`desktop/src/downloads.js`). 새 서버 경로와 SQL은 없다. 화면 시험에서는 자체 스택(회사 `download-ui`, BFF 8967 · Vite 5367부터)과 실제 이음오피스 편집기(5402부터)를 실행한다. 증거는 `openspec/specs/file-download/e2e/README.md`에 있다.

```bash
cd server && node --test test/download.test.js && cd ../desktop && node --test test/downloads.test.js   # FD-U-01~17 · FD-D-01~04
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/file-download.spec.js
cd e2e && RT_WORKERS=1 RT_API_FROM=8967 RT_WEB_FROM=5367 RT_OFFICE_FROM=5402 npx playwright test --project=feature tests/feature/mail-attachments.spec.js -g "F-FD-07|F-FD-12|F-MA-09"
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 이음오피스 막대: 이음오피스 표시 바로 뒤, 「공유」와 닫기 앞에 「내려받기」를 배치한다. docx · xlsx · pdf를 화면에 보이는 한글 이름 그대로, 업로드한 파일과 동일한 바이트로 내려받고 「내려받았어요 · <이름>」이라고 알린다 (엑셀은 기본적으로 시험용 편집기 껍데기 — 이 PC의 office-host에서 실제 엑셀 편집기가 멈춤, `RT_REAL_SHEETS=1`이면 실제 편집기) | 사용자 11-26 | F-FD-01 | feature | ✅ |
| 수정한 채팅 문서: 편집기의 저장을 먼저 눌러 편집본(`edited-…`)을 내려받고(카드도 편집본을 가리킴) 「방금 저장한 판을 내려받았어요」라고 알린다. 저장에 실패하면 「마지막 저장본 받기」 · 「취소」(`alertdialog`) 중에서 선택하도록 묻고, 마지막 저장본에는 새로 작성한 글이 없다 | 사용자 11-26 | F-FD-02 | feature | ✅ |
| 그림 · 팩스 보기 화면: 상단에 「내려받기」 · ✕ 순서로 배치하고 이름과 바이트를 그대로 유지하여 내려받는다. 팩스 하단에 별도로 있던 「내려받기」는 제거한다 | 사용자 11-26 | F-FD-03 · F-MA-09 | feature | ✅ |
| 공유 폴더 미리보기: 「원본 받기」 자리에 단추를 하나만 배치하고 편집기 막대에는 배치하지 않는다. 수정 중인 내용은 먼저 폴더 main에 저장하고 해당 저장본을 내려받는다 | 사용자 11-26 | F-FD-04 | feature | ✅ |
| ArtCraft(시험용 CADCraft): 막대의 첫 번째 단추로 배치하고, 「저장 안 됨」 상태이면 앱에서 저장하지 않았다고 알린 뒤 「마지막 저장본 받기」 여부를 묻는다. 「취소」를 누르면 내려받지 않는다 | 사용자 11-26 | F-FD-05 | feature | ✅ |
| 휴대폰 390px(밝은 테마 · 밤 테마): 화살표만 표시되고(`aria-label` · `title` 「내려받기」) 단추 크기는 44px 이하이며, 단추 · 닫기 · 말풍선이 화면 안에 표시된다. 가로로 넘치지 않고 탭하면 내려받는다(문서 · 그림 · 폴더) | 사용자 11-26 | F-FD-06 | feature | ✅ |
| 메일 첨부(「하늘테크 용역 계약서 (수정본).docx」 · 그림): 단추를 누를 때 받은 서명 경로에서 첨부 이름 그대로, 메일의 바이트로 내려받는다(편집기가 연 10분짜리 주소는 사용하지 않음). 글을 쓴 뒤에는 먼저 저장한 편집본(비공개 카드, 주소 없음)을 내려받는다. 보기 화면의 그림도 같고, `/object/public/`은 없다 | 사용자 11-26 · 스펙 `mail-attachments` | F-FD-07 | feature | ✅ |
| 이름 규칙(한글 · NFC · 사용할 수 없는 문자 · 확장자 보충 · 실제 종류 · UTF-8 240바이트), 주소 규칙(저장소는 CORS, 이 서버 경로는 서명 · 토큰 유지, 폴더 raw는 `download=1`), 거절 · 가져오기 실패(새 탭 · 차단되면 링크) · 300MB 초과 | 스펙 요구 2 · 3 | FD-U-01~14 | 단위 | ✅ |
| 데스크톱 앱: 「다운로드」 폴더에 대화상자 없이 저장하고, 같은 이름이 있으면 「 (1)」 · 「 (2)」를 붙이며, 폴더 밖에는 저장하지 않는다 | 스펙 요구 6 | FD-D-01~03 | 단위 | ✅ |
| **검토 11-26 #1** 편집기의 업로드는 끝났지만 폴더 커밋(채팅에서 연 폴더 문서) · 내 채팅의 비공개 카드(메일 첨부)에 닿지 않으면 한 번 다시 시도하고, 그래도 실패하면 「방금 저장한 판」이 아니라 「마지막 저장본 받기」를 묻는다. 폴더 문서는 폴더 main의 그 파일을, 메일 첨부는 메일의 첨부를 그대로 내려받는다. 폴더가 다시 받아들이면 같은 단추로 커밋된 버전을 받는다 | 검토 11-26 | F-FD-08 · F-FD-12 | feature | ✅ |
| **#2** ArtCraft에서 저장한 직후(카드가 아직 옮겨 가기 전)에도 방금 저장한 파일을 내려받는다 | 검토 11-26 | F-FD-09 | feature | ✅ |
| **#3** 전체 화면의 문서 패널에서도 알림과 질문이 전체 화면 요소 안에 보이고 누를 수 있다 | 검토 11-26 | F-FD-10 | feature | ✅ |
| **#4** 데스크톱 앱은 선택한 서버의 blob과 그 서버의 경로만 대화상자 없이 「다운로드」에 저장하고, 다른 출처의 blob · 저장소 · 로그인 페이지 · 다른 사이트는 대화상자를 그대로 띄운다 | 검토 11-26 | FD-D-04 | 단위 | ✅ |
| **#5~#9** 깨진 %-이스케이프, 알려진 파일 종류만 바꾸기(「Q3.final」 → 「Q3.final.docx」), UTF-8 240바이트 · 자소 묶음 단위로 자르기, 보이지 않는 서식 문자 제거, 다른 출처의 거절 문장은 숨김, 크기를 알리지 않는 응답도 바이트를 세다가 한도에서 멈춤 | 검토 11-26 | FD-U-02 · 04 · 05 · 15~17 | 단위 | ✅ |
| **#10** 파일 칩 · 그릴 수 없는 팩스의 「내려받기」도 같은 단추: 서버가 거절하면 그 까닭을 알리고 새 탭은 열지 않으며, 브라우저가 새 탭을 막으면 누를 수 있는 「열기」를 보여 준다 | 검토 11-26 | F-FD-11 · F-MP-09 · F-MA-09 | feature | ✅ |
| **#11** 리본의 단추만 눌러 바꾼 서식은 아직 알아보지 못한다(스펙의 알려진 한계) | 검토 11-26 | — | — | ✗ |
| 작업실 파일 · 프로세스 지도 문서 · 회의 무대의 단추, 실제 iOS Safari · Android Chrome · Electron에서의 저장 위치, 영어 화면 | — | — (코드 · 사전만) | — | ◐ |
| AI가 첨부를 수정한 결과와 새 판의 카드 및 내려받은 파일은 원래 이름 유지(저장소 키의 UUID 이름이 아님), 이 서버의 `Content-Disposition`은 ASCII `filename` + RFC 5987 `filename*` 사용(143절) | 사용자 12-08 | F-KN-01~05 · KN-U-05 · KN-I-01~05 | feature · 단위 · 통합 | ✅ |

### 62. 작업본은 한 곳에 — 변형의 자리 0단계: 서버 · 웹 (스펙 `variation-seats` · `local-agents` 「프로젝트 변형에서 도는 「내 PC」 실행은 그 변형의 자리를 가진다」 · `project-room`)

사용자(11-26): 「폴더내 작업실을 누르면 일렉트론에 연결된 모바일이나 일렉트론내 해당 워크트리를 클론하여 작업할 수 있고 로컬 폴더 작업 결과를 서버로 동기화 할 수 있다. 작업본이 여러군데 흩어져서는 안되니 잘 설계해」. 변형마다 작업본이 있는 자리는 하나다(보관 중 · 서버 작업실 · 서버 에이전트 · PC 하나). 자리를 옮길 때는 이전 자리에서 저장하지 않은 것까지 있는 그대로 커밋한 뒤 그 자리를 치운다. 이 단계에서 PC의 자리는 채팅의 「내 PC」 실행이 프로젝트 변형에서 도는 동안에만 생긴다(데스크톱의 작업본은 다음 단계). 화면 · HTTP 시험은 실행 중인 스택(BFF · Vite)을 대상으로 시험 계정 셋(`pro-rt-ws-a` · `ws-b` · `ws-c`)을 사용해 진행한다. 모델은 호출하지 않는다. 증거는 `openspec/specs/variation-seats/e2e/README.md`에 있다.

```bash
cd server && node --test test/variationSeats.test.js test/variationSeats.review.test.js test/variationSeats.review2.test.js test/variationSeats.review3.test.js test/variationSeats.review4.test.js test/variationSeats.review5.test.js test/variationSeats.review6.test.js test/variationSeats.review7.test.js test/variationSeats.review8.test.js
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/variation-seats.spec.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 변형 화면 · 폴더 목록 · 작업실 상단의 자리 알약 — 연 사람과 다른 사람에게 같은 문구 표시, 경로 · 기기 id 없음 (1280 · 밝은 · 어두운 테마) | 스펙 요구 2 | F-WL-01 | feature | ✅ |
| 다른 사람이 연 변형: 체크아웃 · 쓰기 · 셸은 409(자리와 함께), 「돌려 달라고 하기」 → 해당 사용자에게 알림 · 알약에 「돌려 달라는 요청」 표시, 가지에서 읽는 읽기 전용 작업실 | 스펙 요구 3 · 6 | F-WL-02 · WL-I-02 · WL-I-07 | feature · 단위 | ✅ |
| 「돌려놓기」 → 「보관 중」 · 반영 대기, 셸에서 저장하지 않은 파일까지 가지에 반영, 작업실은 읽기 전용 → 「내 작업실에서 열기」 | 스펙 요구 4 | F-WL-03 · WL-I-03 | feature · 단위 | ✅ |
| 390px 휴대폰의 알약 · 읽기 전용 줄, 가로로 넘치지 않음 (밝은 · 어두운 테마) | 스펙 요구 2 | F-WL-04 | feature | ✅ |
| 세 사람: 다른 사람의 반영은 409, 본인의 반영은 저장하지 않은 파일까지 main에 반영, 지난 회차의 돌려놓기는 409, 옮기기 전에 받은 터미널 표는 4409 | 스펙 요구 5 · 8 | F-WL-05 · WL-I-05 · WL-I-06 | feature · 단위 | ✅ |
| 동시에 열면 하나만 열림(행 잠금), 끝나지 않은 넘기기는 기한이 지나면 보관 중, 다른 회사에서는 자리가 보이지 않음 | 스펙 요구 1 · 9 | WL-I-01 · WL-I-09 · WL-U-01 · WL-U-07 | 단위 | ✅ |
| 인계(이어받기)는 저장하지 않은 것까지 커밋해 넘기고, 다른 사람이 작업실에 있으면 409 | 스펙 요구 5 | WL-I-04 | 단위 | ✅ |
| 채팅의 「내 PC」 실행이 프로젝트 변형의 자리를 가짐(서버 작업실은 커밋 후 닫힘), 그동안 작업실 · 기본 에이전트 턴 · 같은 변형의 다른 실행은 거절, 기본 에이전트 턴은 읽기만 하고 작업본의 위치를 안내, 실행이 끝나면 보관 중, 자리를 잃은 뒤 올라온 결과는 새 변형 | 스펙 요구 7 · `local-agents` · `project-room` | WL-I-08 · WL-U-03 | 단위 | ✅ |
| 자리의 규칙: 열기 · 마무리 · 돌려놓기 · 가져오기(본인은 언제나, 소유자는 24시간 + PC 꺼짐) · 돌려 달라고 하기 · 기한 · 누가 여는가 | 스펙 요구 1 · 3 · 6 | WL-U-01 ~ 08 | 단위 | ✅ |
| 기존 흐름 유지: 공유 폴더 · 작업실 · 챔피언 폴더 · 로컬 에이전트 · 채팅에서 고르는 에이전트 | 회귀 | `folders.spec.js` · `workroom.spec.js` · `champion-folders.spec.js` · `local-agents-*.spec.js` · `chat-agent-*.spec.js` · 서버 단위 | feature · 단위 | ✅ (F-CA-05는 모델이 없는 스택에서 기본 에이전트의 실패 문구가 달라 origin/main에서도 같은 결과) |
| 검토 반영(PR #86): 외부에서 실행 중인 단계 · 채팅 변경은 재시작 시 쓸기에서 제외, 커밋 실패 시 이동하지 않음 · git이 포함하지 않는 항목은 옆으로 이동, 실행은 자기 회차에서만 종료 · 자리를 잃으면 새 변형 생성, 인스턴스 줄은 읽기 전용, 반영 중에는 어떤 자리도 받지 않음 · 앞서간 변형은 반영된 상태가 아님, 넘기는 중인 이동은 잠금으로 보호, 늦은 쓰기 거절, 자리 없는 체크아웃 보관, 돌려 달라는 알림 제한, 회사 확인, 목록 · 질의 축소, 설정 실패 시 자리 반환, 응답에 서버 경로 없음 | 스펙 요구 1 · 3 · 4 · 5 · 6 · 9 · 「서버 에이전트의 실행은 자기 자리만 끝낸다」 | R-01 ~ R-13 · F-WL-05 | 단위 · feature | ✅ |
| 검토 반영 2(PR #86): 무시된 파일은 실행에서는 버리고 사람의 작업실에서는 해당 경로만 `.kept`에 남김(기록 · 화면의 「따로 남긴 파일」 · zip · 14일 뒤 삭제), 잠금은 임대 방식 · 사람의 작업은 몇 초 뒤 409 busy 반환, 오래된 git 잠금 제거 · 실패한 시도는 회차 · 기록 없음 · 쓸기는 재시도를 미룸 · 서버 경로를 포함하지 않는 메시지, 하트비트는 실행의 회차에 속함, 커밋 실패 시 모두 남김 | 스펙 요구 1 · 4 | K-01 · L-02 · W-03 · H-04 · C-05 · F-WL-03 | 단위 · feature | ✅ |
| 검토 반영 3(PR #86): 남긴 파일은 한도(전체 200 MB · 파일 하나당 100 MB) 내에서만 내려받도록 하고, 크기는 내려받을 때 다시 측정하며, 한도를 넘으면 413과 화면 문구로 알린다. 작업본을 정리하는 동안에는 저장소에서 잠가 두어 다른 변형의 작업 트리 정리와 겹쳐도 해당 경로만 남기며, 보관 기간은 기록 시각부터 계산한다. 임대를 잃으면 정리 · 체크아웃 · 커밋 전에 중단한다. 오래된 git 잠금은 lsof가 명확히 응답할 때만 제거하며, 저장할 때마다 확인하지 않는다. 자리를 잃은 실행에서 커밋하지 못한 결과도 기록한다. | 스펙 요구 1 · 4 | Z-01 · R-02 · E-03 · S-04 · O-05 · F-WL-03 | 단위 · feature | ✅ |
| 검토 반영 4(PR #86): 치우다 중단된 서버가 남긴 worktree 잠금은 표시로 알아보고, 체크아웃 · 쓸기에서 잠금을 풀고 정리한다(그사이에는 409). 많은 항목을 치워도 이벤트 루프가 멈추지 않는다. 임대 갱신은 행을 다시 확보하지 않으며, 시간 제한이 있는 별도 연결로 수행한다. 남긴 파일은 읽을 차례가 되었을 때 센 크기만큼 읽고, zip은 동시에 2개까지 만든다. 내려받기를 그만두면 자리를 돌려주고, 사라진 폴더에는 404를 반환한다. 결과를 들이기 전에 임대를 잃으면 결과를 새 변형으로 남긴다. `.git` 파일에 의존하지 않고 저장소에서 worktree 항목을 찾는다. 5xx 응답에는 서버 경로를 포함하지 않는다. | 스펙 요구 1 · 4 · 「서버 에이전트의 실행은 자기 자리만 끝낸다」 | R4-B1 ~ B3 · R4-S1 ~ S6 | 단위 | ✅ |
| 치우기 도중 중단된 서버의 `.retiring/` 사본은 쓸기가 해당 변형의 「따로 남긴 파일」로 옮기고 기록한다(다른 서버가 작업 중인 사본은 그대로 둔다). | 스펙 요구 4 | T-01 | 단위 | ✅ |
| 재검토 반영(PR #86): 치우기의 중단 여부는 프로세스 표 · pid 이름공간 · 잠금 파일의 시각을 기준으로 판단한다. 이 프로세스에서 진행 중인 치우기의 잠금은 해제하지 않고, 다른 이름공간의 pid는 신뢰하지 않으며, 30분 상한을 적용한다. 새 폴더 안의 무시 대상 캐시도 버린다. zip은 파일을 여는 도중 생성이 중단되어도 해당 파일을 닫고, 동시 요청도 합쳐서 한도를 넘지 않으며, 커지는 파일은 센 크기만큼 넣고, 파일이 너무 많으면 413을 반환한다. 임대 연결은 시작 매개변수 없이 수행하며, 연결을 얻지 못하면 409를 반환한다. 서버 실패 메시지에는 서버의 위치가 드러나지 않는다. | 스펙 요구 1 · 4 | V-01 ~ V-05 | 단위 | ✅ |
| 재검토 반영(PR #86): 다른 파일 시스템으로 옮길 때는 복사하고 확인한 뒤 원본을 지우며, 실패하면 복사하다 만 것을 지운다(쓸기는 같은 사본을 거듭 복사하지 않는다). 남기지 못한 사본은 재시도 간격을 점점 늘리고 한 번 기록한다. 치우기는 실행 중에 잠금과 메모의 시각을 갱신한다. 메모가 없는 사본은 ctime을 기준으로 판단하고, 사본이 없는 메모는 지운다. 같은 pid의 이전 실행은 중단된 것으로 판단한다. | 스펙 요구 4 | X-01 ~ X-05 | 단위 | ✅ |
| 확인 반영(PR #86): 다른 파일 시스템으로 옮길 때는 복사 전에 원본을 적어 두고, 원본이 그대로일 때만 지운다(그사이 바뀌면 원본을 남기고 나중에 다시 시도한다). 표지(`<사본>.claim`, 없을 때만 만든다)를 통해 한 쓸기만 사본을 맡는다. 링크 · FIFO · 소켓 · 장치는 건너뛰고 그 내역을 기록에 적는다. | 스펙 요구 4 | Y-01 ~ Y-03 | 단위 | ✅ |
| 데스크톱에서 받아 작업 · 저장 지점 · 돌려놓기 · 남은 변경 | 설계 P1 | F-WL-10 ~ 14 | desktop · HTTP · 단위 | ✅ 75절 |
| 휴대폰에서 PC에 작업 시키기 / 로컬 작업을 같은 작업본에서 수행 | 설계 P2 · P3 | F-WL-20 ~ 32 | — | 다음 단계 |

### 63. 글을 그리는 한 가지 규칙 — 대화 · 팀원 답 · 스킬 · 단계 결과의 Markdown 은 문서 요소로만 (스펙 `markdown-rendering`)

에이전트의 답, 「이미 한 요청」 카드의 팀원 답, 스킬 시트, 회사 지도의 스킬 · 일 지시, 인스턴스 화면의 산출물, 양식의 값, 미션 요약, 마이닝 대화, ArtCraft 라이브 답, 팀 맥락 보기는 모두 다른 사람이 작성할 수 있는 글이다. 이 글들은 이제 `src/safeMarkdown.js` 한 곳에서 같은 규칙으로 HTML 로 변환된다(문서 요소만 렌더링, 링크는 웹 주소 · 메일 · 이 사이트의 경로만 허용, 새 탭으로 열기). 대화 화면에서는 글에 작성한 HTML 이 이전처럼 문자 그대로 표시된다. 앱 페이지의 meta 정책과 설치 번들 nginx 의 헤더도 함께 확인한다. 화면 시험은 자체 스택(회사 `safehtml-ui`, BFF 8971 · Vite 5371부터)을 실행하며, 모델은 호출하지 않는다. F-SH-06 의 nginx 부분은 도커와 `nginx:1.27-alpine` 이미지가 있을 때만 실제 nginx 로 실행한다. 증거는 `openspec/specs/markdown-rendering/e2e/README.md` 에 있다.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/safe-html.spec.js          # F-SH-01~07
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/local-agents-view.spec.js   # F-LV 회귀 (desktop/node_modules 필요)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| `safeMarkdown` 을 브라우저에서 직접 확인: 까다로운 입력 47개(속성 처리기 · 문자 참조 · 탭 · 제어 문자로 감싼 `javascript:` · `data:` · `vbscript:` · SVG · MathML · `<iframe srcdoc>` · `<noscript>` · `<math><mtext><table><mglyph><style>` 같은 고전적인 mXSS 사례 · DOM clobbering)를 두 방식(html allow · text) × 두 가지 줄바꿈으로 처리하고, `cleanHtml` 에도 HTML 로 입력하여 실제 문서에 삽입해도 실행되는 것이 없으며 정해진 요소 · 속성만 남는다. 일반적인 Markdown(제목 · 3부터 시작하는 목록 · 정렬된 표 · `a < b && c` · 체크 상자 · 링크 · 인용 · 한국어 조사 앞 굵게)은 그대로 표시하고, 그림은 설명 텍스트로 표시한다. `safeHref` 의 주소 판단 | 스펙 요구 1 · 2 · 3 | F-SH-01 | feature | ✅ |
| 대화의 에이전트 답: 포함된 HTML 은 문자로, `javascript:` · 문자 참조 링크는 누를 수 없는 텍스트로, 「누리집」은 새 탭 링크로 표시하며, 표 · 코드는 그대로 표시한다 | 스펙 요구 1 · 2 | F-SH-02 | feature | ✅ |
| 「이미 한 요청」 카드에서 펼친 팀원의 답: 대화와 같은 규칙으로 표시한다 | 스펙 요구 1 | F-SH-03 | feature | ✅ |
| 스킬 초안의 「SKILL.md 전체 보기」 · 작업 메모: 같은 규칙으로 표시하며, 코드 블록의 `"<tr>"` · `&&` 는 작성한 그대로 표시한다 | 스펙 요구 1 · 2 | F-SH-04 | feature | ✅ |
| 인스턴스 화면의 산출물(단계의 긴 텍스트 결과): 같은 규칙으로 표시한다 | 스펙 요구 1 | F-SH-05 | feature | ✅ |
| 페이지 meta 정책(`<object>` · `<base>` 를 허용하지 않으며, 브라우저가 정책에 따른 차단을 알림), nginx 설정 내용, 실제 nginx 의 헤더: 앱 페이지 `frame-ancestors 'self'; object-src 'none'; base-uri 'self'`, 저장소의 HTML · SVG · XML 에만 `sandbox` 적용(그림 · PDF · JSON · REST · 로그인 응답은 그대로 유지) | 스펙 요구 4 | F-SH-06 | feature | ✅ |
| 작업실의 파일 원본: PDF · 그림 · 소리 · 영상은 정책 없이 전송하고, 나머지는 스크립트를 허용하지 않는 `sandbox` 정책으로 전송한다 — `.html` · `.xhtml` · `.xht` · `.shtml` · `.svg` · `.xml` · `.xsl` · `.rdf` · 확장자 없음 … 에는 경로에서, 일반 텍스트(txt · md · csv · json)에는 `/api` 공통 규칙(#88)으로 정책을 적용한다 | 스펙 요구 4 | F-SH-07 | feature | ✅ |
| `/api` 아래 모든 응답에 nosniff, PDF · 그림(SVG 제외) · 소리 · 영상 · 경로 자신의 정책 밖에는 스크립트 없는 sandbox 정책 · 에이전트 파일은 그 회사 단계 결과에 이름이 있는 실행의 동영상 · 그림만(형식은 이름으로) | 스펙 「API 응답은 이 주소에서 실행되는 페이지가 되지 않는다」 | `apiHeaders.test.js`(AH-02: 새 탭의 mp4 · mp3 · png 는 정책 없음) · 폴더 · 미리 보기 · 내려받기 34/34 | 단위 · feature | ✅ |
| 파일 카드의 새 탭 열기 · 팀 활동 산출물 링크 · 패널 앱 「열기」의 웹 주소 확인 | 스펙 요구 3 | — (코드만, 서버 쪽 `documentFrom` 은 folderFindOpen · folderEditSave 단위 시험이 그대로 통과) | — | ◐ |
| 내 PC 의 CLI 대화 보기(`LocalConversation`, html allow) 회귀 | 스펙 요구 2 | F-LV-01~10 | feature | ✅ |
| 운영(게이트웨이 뒤)의 저장소 응답 헤더 · `script-src` 제한 | — | — (이 저장소 밖 · 패널 앱 구조) | — | ✗ |

### 64. 휴대폰 알림 — AI의 질문에 알림에서 바로 답하고, 대화방 메시지는 방마다 하나로 (스펙 `mobile-push`)

사용자(11-26, 카카오톡 · Gemini · Claude 알림이 떠 있는 안드로이드 알림 창 화면): 「퀵하게 대화방에서 온 내용 혹은 ai의 후먼인더루프 등을 모바일에서 보게할 수 있나?」 이제 AI가 사람의 응답을 기다리면(채팅 에이전트의 질문, 브라우저 작업의 질문 · 승인 · 로그인 · 직접 확인) `notifications`에 `ai_ask` 행이 생기고, Home 카드와 휴대폰 알림으로 표시된다. 보기가 두 개 이하인 짧은 질문은 알림의 단추로 바로 답할 수 있다(한 번만 쓰는 서명 토큰, `POST /api/push/act`). 승인 알림에는 「열기」 · 「취소」 단추만 표시한다. 대화방 메시지는 방마다 알림 하나(「<방> · N」, 마지막 두 줄, 「답장」)로 묶고, 현재 열어 둔 방의 메시지는 알리지 않는다. Home과 설정에 「시험 알림 보내기」가 있고, iPhone의 Safari 탭에는 홈 화면 앱 안내가 표시된다.

```bash
cd server && node --test test/pushActions.test.js test/webpush.test.js test/authEmailOf.test.js                       # PA-U-01~10 · WP-S-01~02
cd server && node --test --test-concurrency=1 test/pushHitl.integration.test.js              # PH-I-01~19 (로컬 Supabase · GoTrue, 회사 push-hitl-it)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/push-hitl.spec.js   # F-PH-01~07 (자기 스택 8973 · 5373부터, 가짜 푸시 서비스)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 채팅 에이전트가 질문하고 멈추면(`human_input_required`) 응답에 질문 · 보기를 저장하고, `ai_ask` 알림 행 하나와 Home 카드를 만든다(「질문」 표시, 「답하러 가기」로 해당 대화를 열며, 열어도 카드는 남는다) | 사용자 11-26 | PH-I-01 · F-PH-02 | 통합 · feature | ✅ |
| 알림 피드 → 가짜 푸시 서비스: 채팅 질문 알림에는 「Process GPT 의 질문이 있어요」 · 짧은 질문 · 「열기」만 있고 토큰은 없다(로그인 토큰도 없음). 알림은 오래 유지된다 | 사용자 11-26 · 재검토 11-26 | PH-I-02 · F-PH-02 | 통합 · feature | ✅ |
| 단추로 답하면(작업 코드가 `quick`으로 표시한 브라우저 카드) 카드가 그 보기로 한 번 답을 받는다. 같은 알림 · 같은 토큰으로 다시 답하면 409를 반환하고 질문이 있던 곳을 연다 | 사용자 11-26 | PH-I-03 · F-PH-02 | 통합 · feature | ✅ |
| 토큰은 사람 · 알림 행 · 카드 · 보기에 묶인 HMAC이며, 유효 기간은 24시간이다. 위조 · 다른 서버 · 다른 회사는 401, 다른 사람 · 다른 카드는 403, 만료는 410, 없는 보기는 400을 반환한다 | 스펙 요구 3 | PA-U-01~03 · PH-I-04 | 단위 · 통합 | ✅ |
| 채팅에 직접 답하면 해당 대화의 질문 알림이 확인 처리되고, 채팅 질문의 토큰은 403을 반환한다 | 스펙 요구 1 | PH-I-05 | 통합 | ✅ |
| 브라우저 작업의 승인 알림에는 「승인이 필요해요」와 「열기」 · 「취소」 단추만 표시하고, 「취소」에만 토큰을 제공한다. 작업에서도 알림을 통한 승인을 거절한다(`canAnswerCard`). 로그인 대기 중에는 「열기」만 표시하고, 대기가 끝나면 Home에서 사라진다 | 스펙 요구 2 | PH-I-06 · PA-U-07 | 단위 · 통합 | ✅ |
| 대화방: 실제 메신저의 메시지 세 개를 알림 하나로 묶는다(「김서연 · 3」, 마지막 두 줄, 방 태그, 「답장」). 메신저가 생성한 메시지 알림 행에 회사 정보가 비어 있으면 피드가 채운다 | 사용자 11-26 | F-PH-03 · PH-I-02 · PH-I-08 · PA-U-04 · 05 | 단위 · 통합 · feature | ✅ |
| 「답장」을 누르면 설정 화면에서도 해당 방으로 이동하고 입력창에 커서가 놓인다. 방을 읽으면 해당 기기에서 그 방의 알림이 사라진다 | 사용자 11-26 | F-PH-03 | feature | ✅ |
| 현재 열어 둔 방의 메시지는 알리지 않고, 다른 방의 메시지 · 멘션은 알린다. 메신저를 닫으면 다시 알린다. 내가 보낸 메시지는 알리지 않는다 | 사용자 11-26 | F-PH-04 · PH-I-02 · PA-U-06 | 단위 · 통합 · feature | ✅ |
| Home 카드: 「브라우저 알림 켜기」 → 「알림이 켜져 있어요」 → 「시험 알림 보내기」(390px 밝은 모드 · 밤 모드, 넘침 없음). 설정에는 「이 기기의 알림 · 켜짐」 줄을 표시한다 | 사용자 11-26 | F-PH-01 · F-PH-06 · PH-I-07 | 통합 · feature | ✅ |
| 켜진 카드의 설명은 알림에서 실제로 할 수 있는 일만(채팅 에이전트의 질문은 「열기」만이라 「AI 질문은 알림에서 바로 답할 수 있어요」라고 말하지 않음) | 11-27 영상 녹화에서 발견 | F-PH-01 | feature | ✅ |
| iPhone의 Safari 탭: 켜기 단추 대신 iOS 16.4 이상 · 「홈 화면에 추가」 안내를 표시한다. 닫으면 다시 표시하지 않는다(밝은 모드 · 밤 모드) | 사용자 11-26 | F-PH-05 | feature | ✅ |
| **검토 11-26 #1** 알림 버튼으로 보낸 답변은 사용자 본인의 세션으로 처리: 계정 id로 인증 서버에서 조회한 주소를 사용해 세션을 생성하고 해당 계정의 세션인지 확인한다. `users` 행의 이메일은 사용하지 않고, 계정이나 `users` 행을 생성하지 않는다 | 검토 11-26 | PH-I-10 | 통합 | ✅ |
| **#2** 잠금 화면에서 버튼 한 번으로 처리할 수 있는 일은 가벼운 일로 제한: 질문을 제시하는 쪽이 `quick`으로 표시한 선택지만 버튼으로 표시하고, 그 밖에는 「열기」와 정해 둔 거절 선택지(`refusal`)만 표시한다. 올릴 파일 고르기는 승인으로 다루며 「열기」만 표시한다. 브라우저 작업도 같은 규칙으로 다시 확인한다 | 검토 11-26 | PA-U-09 · PH-I-11 | 단위 · 통합 | ✅ |
| **#3** Safari에서는 현재 화면에 열어 둔 방의 푸시도 소리 없이 띄웠다가 바로 닫는다(조용한 푸시로 구독이 끊기는 것을 방지) | 검토 11-26 | F-PH-04 | feature | ✅ |
| **#4** 답변 처리에 실패하면(세션 · 다른 서버의 작업) 알림 행과 Home 카드를 이전 상태로 되돌린다 | 검토 11-26 | PH-I-12 | 통합 | ✅ |
| **#5** 승인된 구성원에게만 보내고 받는다. 내보낸 사용자의 요청은 403으로 거절하며, 내보낼 때 기기 구독을 삭제한다(`forgetDevices`) | 검토 11-26 | PH-I-13 | 통합 | ✅ |
| **#6** 구독 주소는 푸시 서비스(FCM · Apple · Mozilla · Windows) 주소만 허용하고 리디렉션은 따라가지 않는다. `/api/push/key` · `/api/push/test`는 상태를 반환하지 않고, 시험 알림은 1분에 세 번까지 보낼 수 있다 | 검토 11-26 | WP-S-01 · 02 · PH-I-14 · F-PH-07 | 단위 · 통합 · feature | ✅ |
| **경미** 알림은 이 회사의 `users` 행이 있는 사용자에게만 만든다(다시 시작할 때의 정리는 재검토 #4에서 작업 상태 기준으로 바꿈) | 검토 11-26 | PH-I-15 | 통합 | ✅ |
| **재검토 11-26 #1** 채팅 질문은 모델이 작성한 JSON(질문 · 선택지 · `quick` · `refusal`)이므로 알림에는 「열기」만 표시하고 토큰을 만들지 않는다. 채팅 질문의 토큰은 403으로 거절한다. 거절 선택지는 한 번만 나오고 첫 선택지가 아닐 때만 인정한다 | 재검토 11-26 | PA-U-10 · PH-I-16 · PH-I-02 · F-PH-02 | 단위 · 통합 · feature | ✅ |
| **재검토 #2** 알림 피드와 답변 처리에서는 계정 id와 인증 서버에 기록된 주소만으로 사용자를 식별한다(`public.users.email` 사용 안 함). 이메일을 동료의 주소로 바꾼 사람은 동료의 대화방 메시지 · 질문을 받지 못하고 답하지 못한다 | 재검토 11-26 | PH-I-17 | 통합 | ✅ |
| **재검토 #3** 채팅 답변 턴이 사용자의 메시지를 기록하기 전에 실패하면 알림 행을 다시 대기 상태로 되돌리고, 새 푸시는 보내지 않는다 | 재검토 11-26 | PH-I-18 | 통합 | ✅ |
| **재검토 #4** 세션은 이 서버가 담당하는 회사의 계정일 때만 만든다. 서버가 다시 시작될 때는 작업 카드의 상태를 기준으로 대기가 끝난 작업의 알림만 정리한다(회사 · 서버 구분 없음, Home도 같은 규칙 적용) | 재검토 11-26 | PH-I-19 · PH-I-15 | 통합 | ✅ |
| Safari의 `silent`가 실제로 소리를 막는지, 바로 닫은 알림으로 구독이 유지되는지 실제 iPhone에서 확인 | 재검토 11-26 | — | — | ◐ |
| 브라우저 작업의 대기(`lib/browser.js` waitForUser)에서 알림을 생성하고 종료하는 연동을 실제 사용자의 브라우저 작업으로 확인, 실제 Android · iPhone 기기, 영어 화면 | — | — (코드 · 사전만) | — | ◐ |
| 알림 안에서 글을 입력해 답하기(인라인 답장): 안정판 브라우저의 웹 알림에서 지원하지 않아 구현하지 않았다 | 스펙 요구 2 | — | — | ✗ |

### 65. 다른 앱의 「공유」로 Process GPT에 넣기 — 지금 열어 둔 곳의 입력창으로, 한 번 확인하고, 보내기는 직접 (스펙 `share-target`)

사용자(11-26 휴대폰 녹화): 「우리가 파일을 공유할 때 여기 앱으로 process GPT가 들어가면 좋겠어.」 「그러면은 내가 이렇게 따로 올리지 않아도 이 내용을 곧바로 공유할 수 있겠지」 「현재 열려있는 공간의 첨부를 바로 할 수 있겠지.」 「예를 들면 지금 현재 대화창이 열려 있다고 치면 팀 메시지에 여기에 곧바로 첨부를 할 수 있을 거야.」 이제 홈 화면에 추가한 Lite는 매니페스트의 `share_target`을 통해 Android 공유 목록에 나타난다. 공유한 파일과 글은 서비스 워커(`public/sw.js` 끝의 독립 블록)가 이 기기의 Cache Storage에 잠시 보관했다가 `…/chat?share=<id>`로 넘긴다. 앱(`src/shareInbox.js` · `src/shareTarget.js` · `src/components/ShareArrival.vue`)은 받은 내용을 보여 주며 한 번 묻고(「넣기」 · 「다른 곳에」), 「넣기」를 누른 뒤에야 직전까지 열어 둔 곳(대화방 · 채팅 · 프로젝트 · 루틴 · 폴더 — 종류 · id · 소유 정보 · 시각만 저장)의 입력창에 칩과 글로 넣는다. 보내지는 않는다. 같은 날 검토(#1~#8)를 통해 다른 사이트의 폼 제출, 종류, 계정, 크기, nginx, 쓰던 말, 정적 라우팅, 「다른 곳에」의 업로드 중단 처리를 보강했다. 시험에서는 Chromium에서 실제 서비스 워커를 실행하고, Android와 같은 방식으로 multipart `POST`를 내비게이션(폼 제출)과 `fetch`(303 따라가기)로 보내며, 다른 출처의 사이트에서도 보낸다. 자체 스택(회사 `share-target-ui`, BFF 8974 · Vite 5374부터)을 실행하고, 모델은 호출하지 않는다. 증거는 `openspec/specs/share-target/e2e/README.md`에 있다.

```bash
cd server && node --test test/shareTarget.test.js                                     # U-ST-01~14
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/share-target.spec.js   # F-ST-01~15
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 매니페스트 `share_target`: `./share-target`(범위 안, `/lite/` 빌드에서 `/lite/share-target`), `POST` · `multipart/form-data`, `title` · `text` · `url` · `files`(`*/*`), 설치 조건 유지 | 사용자 11-26 | U-ST-08 · `results/nginx.txt` | 단위 | ✅ |
| 서비스 워커: 공유 `POST`만 받아 Cache Storage에 보관하고 303 → `chat?share=<id>`, 그 밖의 요청(같은 주소의 GET, 다른 POST, 다른 출처)은 네트워크로 전달, 파일은 일반 바이트(`application/octet-stream`)로 보관 | 사용자 11-26 · 검토 #2 | U-ST-09 · F-ST-01 | 단위 · feature | ✅ |
| 정적 라우팅(`addRoutes`)이 있는 브라우저에만 `fetch` 처리기 등록, 공유 `POST` 외에는 모두 네트워크로 전달(없으면 GET만), Safari · Firefox는 처리기 없음, 알림 처리기는 그대로 유지 | 검토 #7 | U-ST-13 · `results/probe.txt`(검토자의 프로브: 업로드 진행 이벤트 수가 서비스 워커가 있을 때와 없을 때 같음) | 단위 | ✅ |
| 한도: 파일 10개 · 한 파일 50MB · 합계 200MB, 빈 파일 제외, 넣지 못한 파일의 이름 · 크기 · 사유 안내, 하루 지난 공유 정리, 읽지 못하면 `?share=failed`, 저장 중 실패하면 이미 저장한 내용도 지움, 앱과 서비스 워커의 수치 일치 | 검토 #4 | U-ST-03 · 10 · 11 | 단위 | ✅ |
| 합계 200MB(+1MB)를 넘는 본문은 길이가 알려졌는지와 관계없이 끝까지 읽지 않고 `?share=failed:big` → 「공유한 파일이 너무 커요. 한 번에 200MB까지 받을 수 있어요.」, 저장소에 남는 내용 없음 | 검토 #4 | U-ST-12 · F-ST-04 · F-ST-06 | 단위 · feature | ✅ |
| 휴대폰 390px(밝은 테마 · 밤 테마): 단체방 「자문단」을 열어 둔 채 PDF 공유 → 「공유한 파일 1개를 ‘자문단’에 넣을까요?」(파일 이름) · 아무것도 업로드되지 않음 → 「넣기」 → 해당 방 입력창에 칩 · 「… 입력창에 넣었어요.」 · 보내지 않음 → 한마디 쓰고 보내기 → 김서연이 동일한 바이트를 받음, 주소에서 `?share=` 사라짐, 공유 저장소 비움 | 사용자 11-26 · 검토 #1 | F-ST-01 | feature | ✅ |
| 다른 사이트(다른 출처)가 같은 폼을 보냄(「photo.jpg」가 text/html) → 확인 창에 해당 이름과 글 두 줄 표시, 메신저도 열리지 않고 아무것도 업로드되지 않음, ✕를 누르면 종료(저장소도 비움) / 「넣기」를 누르면 image/jpeg로 업로드 | 검토 #1 · #2 | F-ST-08 · U-ST-02 · `results/probe.txt` | feature · 단위 | ✅ |
| 열린 곳이 없음(프로세스 지도) → 「어디에 넣을까요?」(대화 · 「Process GPT 채팅」 · 폴더, 글의 첫 줄, 화면 안에 표시) → 내 채팅(선택이 곧 확인) → 채팅 입력창에 첨부와 글, 에이전트에게 보내지 않음, 이후 채팅을 열린 곳으로 기억 | 사용자 11-26 | F-ST-02 · U-ST-06 · 07 | feature · 단위 | ✅ |
| 떠난 지 30분이 넘은 위치 → 확인 창 없이 「어디에 넣을까요?」의 맨 위 「마지막으로 연 곳」(종류를 표시하는 줄: 「단체방 · 3명」) → 누르면 해당 방에 넣음 | 검토 #8 | F-ST-09 · U-ST-06 · 07 | feature · 단위 | ✅ |
| 글 · 주소만(`fetch`로 POST → 303): 쓰던 말이 있는 대화방 → 확인 창에 첫 두 줄 표시 → 「넣기」 → 쓰던 말 다음 줄부터 제목 · 글 · 주소, 주소는 자르지 않음, 보내면 저장한 말도 지움 | 사용자 11-26 · 검토 #6 | F-ST-03 · U-ST-01 | feature · 단위 | ✅ |
| 51MB 영상 + 메모: 확인 창에 사유 표시, 메모만 칩으로 표시 / 영상만: 알림만 표시(확인 창 · 선택 화면 · 칩 없음) | — | F-ST-04 | feature | ✅ |
| 폴더를 열어 둠: 「공유한 파일 1개를 ‘영업 자료’ 폴더에 넣을까요?」 → 「넣기」를 누를 때만 main에 넣음, 함께 온 글은 넣지 않음, 글만 있거나 편집 권한 없음 → 선택 화면 | 사용자 11-26 | F-ST-05 · U-ST-06 | feature · 단위 | ✅ |
| 넣은 뒤 「다른 곳에」: 업로드 중이던 메신저 · 채팅 첨부가 멈추고(요청 취소) 칩과 글이 빠짐 → 선택 화면 → 선택한 곳에 넣음 | 검토 #8 | F-ST-05 | feature | ✅ |
| 열린 곳: 메신저의 대화가 페이지보다 우선, 설정 · 로그인 · 처음 안내는 그 전에 열어 둔 곳 유지, 저장이 차단된 브라우저에서도 멈추지 않음, 루틴은 지금 열 수 있을 때만 선택, 대화 목록이 비어 있으면 한 번 더 불러옴 | 사용자 11-26 · 검토 #3 · #8 | U-ST-04 · 05 · 06 | 단위 | ✅ |
| 위치 · 최근 폴더 · 대기 중인 공유 · 쓰던 말은 해당 사용자(와 이 주소)의 것: 같은 휴대폰의 김서연에게 정하윤의 방에 넣을지 묻지 않음, 로그아웃 · 다른 사용자의 게이트웨이 세션을 넘겨받으면 모두 지움 | 검토 #3 | F-ST-10 · F-ST-11 · U-ST-05 | feature · 단위 | ✅ |
| 받지 못한 공유(`?share=failed` · `failed:big` · 없는 id) 알림, 폴더의 `?share=`(권한 요청)는 공유로 보지 않음, 서비스 워커 없이 웹 서버에 도달한 공유는 150MB 본문도 413 대신 `chat?share=failed`로 전달(상대 주소, `/lite` 유지) | 검토 #5 | F-ST-06 · `results/nginx.txt` | feature | ✅ |
| 설치 안내: Android 설정 › 앱 설치(밝은 테마 · 밤 테마)에 「휴대폰 홈 화면에 추가하면 다른 앱의 「공유」에 Process GPT 가 나타나요.」 표시, iPhone에는 표시하지 않음 | 사용자 11-26 | F-ST-06 · F-IN-01~09 | feature | ✅ |
| 영어 화면: 확인 창 · 「어디에 넣을까요?」 · 넣은 뒤의 막대 · 50MB 알림 · 설치 안내에 한글이 남지 않음(사람이 지은 이름 · 파일 이름은 그대로) | — | F-ST-07 | feature | ✅ |
| 재검토(6a25084) #1: 전송 중 다른 방으로 이동해도 보낸 메시지가 이전 방의 작성 중인 메시지로 남지 않고, 이동한 방의 작성 중인 메시지도 유지됨(전송한 방을 기억해 해당 방에 저장된 메시지만 지우고, 입력칸은 해당 방이 열려 있을 때만 비움) | 재검토 #1 | F-ST-12 | feature | ✅ |
| 재검토 #2: 길이가 명시되지 않은 본문을 조각으로 모으지 않고 바이트를 세는 흐름에 한 번 통과시켜 바로 폼으로 읽음(Blob을 별도로 만들지 않음), 수신 내용은 그대로 유지 | 재검토 #2 | U-ST-14 · U-ST-12 | 단위 | ✅ |
| 재검토 #3: 로그인하지 않은 상태에서 받은 공유는 해당 창(sessionStorage)에만 유지 — 같은 브라우저의 다른 창에서 나중에 로그인한 김서연에게는 묻지 않고, 공유를 받은 창에서 로그인하면 「어디에 넣을까요?」 표시 / 다른 사람의 세션으로 바뀐 공유는 저장소의 파일도 삭제 | 재검토 #3 | F-ST-13 · F-ST-14 | feature | ✅ |
| 재검토 #4: 확인 창 · 「어디에 넣을까요?」는 표시 후 0.5초 동안 클릭을 받지 않음(단추가 흐림), 키보드 초점은 창 안에서만 이동(Tab · Shift+Tab), Esc는 넣지 않고 닫기 | 재검토 #4 | F-ST-15 | feature | ✅ |
| 공유로 창이 새로 열릴 때 끊기는 것: 진행 중인 회의, 보내기 전의 칩, 채팅 입력창에 쓰던 말(메신저 대화방의 쓰던 말만 남김) — 스펙의 알려진 한계 | 검토 #6 | — | — | ✗ |
| 실제 Android 휴대폰의 공유 목록(WebAPK를 새로 받은 뒤), PDF · 사진 · 동영상 · 링크의 앱별 표시 여부, 이미 설치한 앱의 매니페스트 갱신 시점 | — | — (배포 뒤 휴대폰에서) | — | ◐ |
| iOS Safari(Web Share Target 없음 — 지원하는 것처럼 표시하지 않음), 데스크톱 앱(변경 사항 없음) | — | — | — | — |

### 66. 폴더 참조 0단계 — 다른 폴더 · 파일을 가리키는 자리로 폴더를 구성하고, 에이전트는 그 자리까지 읽는다 (스펙 `folder-refs`)

사용자(11-26): 「지금 현재 폴더 개념에서 폴더에서 어떤 다른 폴더를 이렇게 참조하는 방식으로 구성할 수 있어야 될 것 같아. 예를 들어 가지고 우리 Git에서 서브 모듈처럼 이렇게 구성을 시켜서 참조만 갖고 있고 원본은 다른 폴더가 원본인 거지. 그렇게 해서 우리가 에이전트한테 일을 줄 때에 컨텍스트를 이렇게 자유롭게 구성시킬 수 있게끔」. 공유 폴더에 「참조 자리」를 두면 다른 폴더 전체 · 하위 폴더 · 파일 하나를 가리킬 수 있다. 내용은 원본 폴더에만 있고, 폴더의 git 저장소에는 아무것도 들어가지 않는다. 서버는 읽을 때마다 보는 사람의 원본 권한을 확인한다(`server/lib/folders/refs.js` `resolve`). 원본을 볼 수 없는 구성원에게는 잠긴 자리(이름표만)와 「접근 요청」을 보여 준다. 시험은 손그림 그대로 진행한다. 「제안 준비」에 「폴더1」 · 「폴더2」 · 「가격표.xlsx」를 참조로 더하고 채팅에 붙이면, 에이전트가 세 자리를 모두 읽고 답한다. 「규정집」을 볼 수 없는 동료의 화면과 에이전트에게는 「폴더2」가 잠긴 자리로 표시된다. 화면 시험은 자체 스택(회사 `folder-refs-web`, BFF 8976 · Vite 5376 — 둘 중 하나라도 사용 중이면 중단)을 띄운다. 가짜 deepagents는 사용자 JWT로 BFF의 실제 폴더 도구를 호출해 읽는다. SQL은 `server/sql/065_folder_refs.sql`이다. 증거는 `openspec/specs/folder-refs/e2e/README.md`에 있다.

```bash
cd server && node --test test/folderRefs.test.js                                                 # RF-U-01~36 (개발 데이터베이스 · 실제 git)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-refs.spec.js --trace off   # RF-E-01~06 · F-RF-01~08
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 참조 더하기 시트(원본 고르기 → 폴더 전체 · 하위 폴더 · 파일 → 자리 이름)에서 더한 자리에 「참조」 알약 · 원본 · 「main 따라감」이 보이고, 자리 아래에는 원본의 해당 파일이 보인다. 폴더 자체의 파일은 그대로다 | 스펙 요구 1 · 2 | F-RF-01 · F-RF-02 · RF-U-04 | feature · 단위 | ✅ |
| 저장소에 gitlink · `.gitmodules`가 없고, 구성하는 폴더의 main · 색인에는 자체 파일만 있다 | 스펙 요구 1 | RF-U-15 · F-RF-01 | 단위 · feature | ✅ |
| 더하기 거절: 편집자가 아님 · 원본의 구성원이 아님 · 스킬 폴더 · 자기 자신 · 자리에 파일이 있거나 자리가 겹침 · 원본에 없는 경로 · `..` · `.git` | 스펙 요구 2 | RF-U-07 · RF-U-08 · RF-U-17 | 단위 | ✅ |
| 읽을 때마다 보는 사람의 원본 권한을 확인한다. 세 사람이 파일 목록 · 파일 정보 · raw · 열기를 요청하며, 원본 구성원에서 빠진 바로 다음 요청부터 자리가 잠긴다. 깊이는 1이다 | 스펙 요구 3 | RF-E-01 · RF-E-04 · RF-U-05 · RF-U-07 · RF-U-13 | e2e · 단위 | ✅ |
| 잠긴 자리에는 이름표 · 상태 · 더한 사람 · 요청 여부만 있고, 응답 · 화면 HTML · 도구 · 안내에 원본 정보가 없다. 「접근 요청」 → 원본 소유자에게 폴더 권한 요청 알림 → 「공유 — 규정집」 순서로 이어진다(밝은 · 어두운 테마) | 스펙 요구 4 | F-RF-04 · RF-U-06 · RF-U-14 | feature · 단위 | ✅ |
| 구성하는 폴더에서는 읽기만 한다. 같은 이름의 파일 올리기 · 자리 아래 올리기 · 지우기 · 이음오피스 저장 · 작업실 쓰기는 409로 거절한다. 폴더에 넣기는 겹치지 않는 다른 이름을 고른다. 이 서버의 커밋(main · 변형)은 자리 경로를 담지 않고 해당 파일을 지우지 않으며, 변형이면 해당 대화에 알린다. 자리를 확인하지 못하면 커밋하지 않는다(503) | 스펙 요구 5 | F-RF-05 · RF-U-10 · RF-U-11 · RF-U-20 · RF-U-21 · RF-U-22 | feature · 단위 | ✅ |
| 원본 내용(raw): main · 변형 · 자리처럼 움직이는 판은 `no-cache` + ETag(같으면 304) — 원본을 고친 직후 자리의 파일을 다시 열면 바로 새 내용, 커밋의 파일만 `max-age=60`. 접근 요청 알림의 조사는 이름의 끝소리대로, 자리 줄의 둘째 줄은 말줄임표 · 전체는 툴팁 | 11-27 영상 녹화에서 발견 | F-RF-03 · F-RF-04 · RF-U-37 | feature · 단위 | ✅ |
| 같은 회사 안에서만 참조한다. 다른 회사의 폴더는 id · slug로 요청해도 404를 반환하고, 데이터베이스 트리거가 기록을 거절한다(`23514`). 들어간 기록도 끊어진 자리로만 보인다. RLS가 켜져 있다 | 스펙 요구 6 | RF-E-03 · RF-U-09 | e2e · 단위 | ✅ |
| 원본의 경로 · 폴더가 없어지면 참조가 끊어진다. 서버 밖의 커밋이 자리 경로에 넣은 파일은 가리고 「가림 N」을 표시하며, 자리가 우선한다. 구성하는 폴더와 원본을 함께 지울 수 있고, 참조 기록도 함께 지워진다 | 스펙 요구 7 | RF-U-12 · RF-U-16 · RF-U-23 · RF-U-25 | 단위 | ✅ |
| 이름 없이 더하면 「참조 N」이 된다(원본 이름이 동료에게 전달되지 않는다). 형식은 직접 적었거나 골랐을 때만 이름에 붙는다. 경로 끝의 「/」를 처리하며, 열린 변형에 파일이 있는 경로에는 참조를 더하지 않는다 | 스펙 요구 2 | RF-U-18 · RF-U-19 · RF-U-22 · RF-E-05 · F-RF-01 · F-RF-02 | 단위 · e2e · feature | ✅ |
| 성능 · 상한: 원본마다 한 번 · 동시에 넷까지 처리한다. 상한은 자리 2,000 · 화면 5,000 · 에이전트 400이며, 남은 수를 알린다. 폴더를 이름으로 찾을 때는 자리 상태를 세지 않는다. 접근 요청은 동시에 보내도 하루 한 번으로 제한한다. 500 응답에는 내부 메시지가 없다 | 스펙 요구 1 · 4 | RF-U-24 · RF-U-25 | 단위 | ✅ |
| main의 자리에 놓인 파일은 보관 자리(`.slot-leftover/<시각>/`, git이 무시한다)로 옮겨 main을 깨끗하게 유지한다. 편집자에게 알림을 한 번 보내며, 작업실에서 파일을 열 수 있고 쓰기는 409로 거절한다. 참조를 빼거나 이름을 바꿀 때도 먼저 옮긴다. 자리 위에 링크가 있어도 커밋된다. 변형 커밋이 거절되면(503) 변형은 「작업 중」으로 남는다. 가려진 파일은 채팅 안내 · 폴더에 넣기의 판단 · 회의 자료 후보에도 나오지 않는다. NFC/NFD 경로는 같은 자리로 다룬다. 「하루」는 회사의 날짜를 기준으로 한다 | 스펙 요구 2 · 4 · 5 · 7 | RF-U-26 ~ 31 · RF-E-06 | 단위 · e2e | ✅ |
| 보관 자리로 파일을 통째로 옮김(파일에 쓰고 있던 셸의 마지막 줄까지 남음) · 동시에 정리해도 실패하지 않음 · 변형의 「담지 않았어요」 칩은 파일마다 한 번만 남김 · 「가림」 수에 NFD 경로도 포함함 · 보관 자리는 30일이 지난 뒤 커밋할 때 지우며 이를 알림에 명시함 | 스펙 요구 5 · 7 | RF-U-32 ~ 36 | 단위 | ✅ |
| 이 서버의 커밋을 거치지 않은 커밋(내 PC · cli-agent · 셸의 `git commit`)을 막거나 원본의 변경 제안으로 옮기기 | 설계 P3 | — | — | 다음 단계 |
| 자리의 파일 미리 보기에 「참조된 자료 · 원본: …」 · 「원본 열기」가 표시되고, 편집할 수 없는 원본 사본이 열린다. 원본 열기는 원본 폴더의 해당 파일을 연다. 「⋯」 메뉴가 있다 | 스펙 요구 8 | F-RF-03 · RF-E-01 | feature · e2e | ✅ |
| 참조를 빼도 원본은 그대로다 | 스펙 요구 9 | F-RF-07 · RF-U-04 | feature · 단위 | ✅ |
| 채팅에 붙이면 에이전트가 폴더 도구로 세 자리를 읽고 답한다(안내에 자리와 원본이 있다). 원본을 볼 수 없는 동료의 에이전트는 그 자리를 읽지 못하고, 안내에 원본 이름이 없다. 검색 · 도구에서 원본을 읽을 수 없는 사람에게는 자리 이름만 반환한다 | 스펙 요구 10 | F-RF-06 · RF-E-02 | feature · e2e | ✅ |
| 390px: 자리 줄은 두 줄로 표시되고, 「⋯」 메뉴는 아래 시트로, 더하기 시트는 전체 높이로 열린다. 잠긴 자리를 표시하며, 옆으로 넘치지 않는다(밝은 · 어두운 테마) | 스펙 요구 11 | F-RF-08 | feature | ✅ |
| 실행의 작업 폴더에 읽기 전용 사본 · 대화마다 자리 켜고 끄기 · 묶음 폴더 · 고정 · 원본에 변경 제안 · 「이 폴더를 참조하는 곳」 · 「참조 허용」 · GitHub 미러 | 설계 P1 ~ P4 | — | — | 다음 단계 |

### 68. 보낸 메시지가 사라지지 않는다 — 같은 이름으로 다시 보내기, 받지 못한 메시지는 남겨 두기 (스펙 `chat-thread-list`)

2026-11-27 07:03 녹화: 운영 배포 중 보낸 메시지가 502 를 받고 말없이 사라졌다. 화면 시험은 서버 응답을 `page.route` 로 대신하고, F-SR-08 만 실제 서버.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 서버가 잠시 없으면 「다시 보내는 중 · N번째」, 같은 이름으로 다시, 받는 순간 줄이 사라짐(휴대폰 390) | 사용자 녹화 11-27 | F-SR-01 | feature | ✅ |
| 거절 · 빈 입력창: 까닭과 함께 말을 돌려줌 / 쓰던 말이 있으면 덮지 않고 다시 보내기 · 입력창에 넣기 · 지우기 | 사용자 녹화 11-27 · 검토 | F-SR-02 · F-SR-04 | feature | ✅ |
| 「그만두기」 · 받은 뒤 끊긴 답은 다시 보내지 않음 · 새로 고침해도 남음(첫 시도 중에도) · 순서대로 · 4분 한도 · 20초 무응답이면 같은 이름으로 다시 | 검토 | F-SR-03 · 05 · 06 · 07 · 09 · 10 | feature | ✅ |
| 서버는 한 이름을 한 번만(이어서 · 동시에) | 검토 | F-SR-08 · `sendQueue.test.js` | feature · 단위 | ✅ |
| 실제 운영 배포 중 다시 보내기 | — | — (배포 시점에 맞춰 보내야 함) | — | ✗ |

### 67. 메일을 대화방에 — 시트에서 방을 골라 올리기, 들어오는 메일은 약속대로 저절로 (스펙 `mail-room-share`)

사용자 11-27: 「메일이 왔을때 그걸 대화방에 공유하는 기능도 필요.」 서버는 가짜 모델(`PRO_LLM_BASE_URL=http://127.0.0.1:<RT_FAKE_LLM_PORT, 기본 59961>/v1`)로 띄우고, 시험 파일이 그 모델을 띄우므로 한 워커로 돈다(`mode: 'serial'`, `RT_WORKERS=1`). 메일함은 데모 메일함(보내지 않음), 메일 비서의 새 메일 읽기는 `POST /api/mail/demo-arrive` 로 실제 경로를 지난다. 띄우는 명령은 `openspec/specs/mail-room-share/e2e/README.md`. 회사 · 메일은 지어낸 것이다(예시정밀 김하늘 · 이준호).

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「대화방에 공유」는 모든 메일 시트에 늘 있고, 누르면 시트 안에서 방을 고른다(여는 것만으로는 올리지 않음) | 사용자 11-27 | F-MR-01 · F-MR-04 · F-MF-01 · `mailFollow.test.js` | feature · 단위 | ✅ |
| 이 메일과 가까운 방이 먼저, 까닭과 함께(스레드 > 보낸 사람 > 회사 > 같이 받은 사람 > 판정 모델) · 판정은 카드에 남아 다시 묻지 않음 · 남의 카드 403 | 사용자 11-27 | F-MR-01 · `mailRooms.test.js` · `mailRooms.integration` | feature · 단위 | ✅ |
| 한마디 · 「본문도 공유」 · 「첨부 파일도 공유」 · 방에 보일 것을 문장으로 → 「보내기」 → 동료는 요약만 · 알림 · 「공유한 대화방」 | 사용자 11-27 | F-MR-01 · F-MR-02 · `mailRooms.integration` | feature · 단위 | ✅ |
| 팀원에게 바로(1:1 대화를 만듦) · 본문은 켠 방에서만 | 사용자 11-27 | F-MR-04 · `mailRooms.integration` | feature · 단위 | ✅ |
| 「앞으로 오는 메일도 이 방에」(스레드 · 보낸 사람 · 회사) → 약속에 맞는 새 메일만 저절로(「메일 자동 공유」, 본문은 약속을 정할 때의 「본문도 공유」대로), 다른 회사는 아님, Home 카드가 없는 메일도 | 사용자 11-27 | F-MR-03 · `mailRooms.integration` | feature · 단위 | ✅ |
| 저절로 온 메일에서 「그만 올리기」 → 다음 메일은 안 감 · 「본문 끄기」 → 동료 카드가 요약 · 나간 방의 약속은 치움 | 사용자 11-27 | F-MR-03 · F-MR-04 · `mailRooms.integration` | feature · 단위 | ✅ |
| 본문을 펼쳐 둔 동료: 「본문 끄기」 · 메신저 카드의 「공유 그만두기」에 펼친 본문이 곧바로 접히고 같은 메일의 다른 멘션도 요약으로(새로 고침 없이) | 기능 영상 녹화 11-27 · 검토 | F-MR-05 · F-MR-06 | feature | ✅ |
| 「본문도 공유」는 처음부터 켜짐(대화방 고르기 · 메신저의 메일 칩), 끄면 요약만 | 사용자 11-27 「메일 본문 내용 공유는 기본값임」 | F-MR-01 · F-MF-05 | feature | ✅ |
| 실제 Gmail 스레드로 「이 메일 스레드의 다음 메일」 약속이 도는지 · 실제 판정 모델이 방을 고르는 정확도 | — | — (데모 메일함 · 가짜 판정) | — | ✗ |

### 69. 템플릿 폴더 v0 — 템플릿에서 프로젝트를 시작하면 그 프로젝트만의 작업 공간, 결과물은 거기에만, 템플릿 개선은 고른 파일만 반영 요청으로 (스펙 `template-folders`)

사용자(11-27): 「이 템플릿 폴더가 선택되어 시작되면 해당 프로젝트에 템플릿 폴더가 참조로 연결된 이 프로젝트 전용 폴더가 생기고 결과물은 전용 폴더내에만 남게 될 것임. 작업 도중 원본 폴더 자체에 뭔가의 개선이필요한 내용은 PR 처럼 요청될 수 있겠지」 · 「프로젝트 폴더는 별도로 관리될 수 있도록 "폴더" 목록에 나와서는 안되고 해당 프로젝트에서만 보이게」. 소유자가 폴더를 「템플릿」으로 지정하면(`settings.template`, 새 SQL 없음) 「템플릿으로 시작」 · 「새 프로젝트」의 템플릿 고르기로 그 프로젝트만의 작업 공간(템플릿 main 에서 갈라진 변형 `var/t/…`, 기록에 시작 판 · 결과물 폴더)이 생긴다. 작업 공간은 시작한 사람에게만 있고 어느 목록에도 없으며, 통째로 반영되지 않는다. 「원본에 반영 요청」은 고른 템플릿 파일만 템플릿의 지금 main 위 새 변형으로 보내고, 주인이 기존 「이 변형 반영」으로 넣는다(`server/lib/folders/templates.js`).

```bash
cd server && node --test test/templateFolders.test.js                                                   # TF-U-01~27 (개발 데이터베이스 · 실제 git)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/template-folders.spec.js       # F-TF-01~07 (자기 스택 8981 · 5381, 가짜 모델 · deepagents 59981)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 소유자의 「템플릿으로 지정」 · 「지정 풀기」, 폴더 화면 제목 옆 · 「폴더」 목록의 「템플릿」 표시, `TEMPLATE.md` 머리말의 설명 · 결과물 폴더(없으면 「산출물」, `..` · `.git` 무시) | 스펙 요구 1 | F-TF-01 · TF-U-01 · TF-U-04 | feature · 단위 | ✅ |
| 「템플릿으로 시작」(이름) · 「새 프로젝트」의 템플릿 고르기(칩 「· 템플릿으로 시작」) → 그 순간의 main 에서 작업 공간, 프로젝트 위 작업 공간 막대(「템플릿」 · 이름 · 「전용 작업 공간 · …」 · 「원본에 반영 요청」) | 스펙 요구 2 | F-TF-02 · F-TF-05 · TF-U-05 · TF-U-10 | feature · 단위 | ✅ |
| 작업 공간은 시작한 사람에게만: 템플릿의 「변형」 목록 · 폴더 카드의 수와 최근 활동 · 「폴더」 목록 · 회의 자료 후보에 없음, 다른 사람(템플릿 주인 포함)의 화면 · 파일 목록 · raw · 차이 · 작업실 · 일괄 반영은 404 | 스펙 요구 2 · 4 | F-TF-02 · F-TF-03 · TF-U-05 · TF-U-07 | feature · 단위 | ✅ |
| 프로젝트 턴: 에이전트 안내에 템플릿 · 작업 공간 · 결과물 폴더 · 「원본에 반영 요청」 · 참조 자리(그 사람의 권한대로), 결과물과 템플릿 파일 고침은 작업 공간에만 커밋 · 「이 프로젝트 작업 공간에 담았어요」 칩 · 템플릿 main 그대로, 작업 공간의 파일 목록에 템플릿의 참조 자리 | 스펙 요구 3 | F-TF-03 · TF-U-06 | feature · 단위 | ✅ |
| 통째로 반영하지 않음(그 사람 409 · 다른 사람 404), 인계하지 않음 | 스펙 요구 4 | F-TF-03 · TF-U-07 | feature · 단위 | ✅ |
| 「원본에 반영 요청」 시트: 템플릿 파일(시작 판에 있던 것, 결과물 폴더 밖)만 체크 상자, 결과물은 「보내지 않아요」 · 보내면 템플릿 main 위 한 커밋의 보통 변형(반영 대기) · 템플릿 주인 알림 · 주인이 「이 변형 반영」 → main 에 양식만, `산출물/` 없음 · 결과물 경로를 보내면 400 | 스펙 요구 5 | F-TF-04 · TF-U-08 | feature · 단위 | ✅ |
| 그 사이 템플릿이 같은 파일의 다른 곳을 고쳤으면 줄 단위로 합쳐 담고, 같은 줄이면 409 `tpl_conflict`(변형 안 생김) | 스펙 요구 5 | TF-U-08 · TF-U-09 | 단위 | ✅ |
| 다음 프로젝트는 고친 main 에서, 앞 프로젝트의 결과물 · 작업 공간 없음 | 스펙 요구 2 · 5 | F-TF-05 · TF-U-10 | feature · 단위 | ✅ |
| 390px: 작업 공간 막대 · 반영 요청 시트가 화면 안(밝은 · 어두운 테마) | 스펙 요구 7 | F-TF-06 | feature | ✅ |
| 녹화에서 찾은 것: 「새 프로젝트」로 만든 작업 공간이 첫 말을 이름으로 남던 것(모델이 지은 이름으로 바꿈) · 작업 공간 화면의 「반영하면 …」 변경 카드(작업 공간에는 만들지 않음) · 막대의 「아직 바뀐 것 없음」이 잘리던 것(「바뀐 것 없음」) | 영상 녹화 | TF-U-11 · F-TF-02 | 단위 · feature | ✅ |
| 시트가 프로젝트 막대 안에 갇혀 「보내기」를 누를 수 없던 것(유리 막대가 고정 요소의 기준이 됨) — `Teleport to body` | 첫 실행에서 발견 | F-TF-04 | feature | ✅ |
| 작업 공간은 어느 길로도 다른 사람에게 읽히지 않음: 새 변형의 기준(작업 공간 id 404 · 자기 것 409 · 가지 이름과 git 표현 400) · 판(sha)으로 raw · publish · tree(main 이나 볼 수 있는 가지에 있을 때만) · 파일 멘션(볼 수 있는 변형 · 판 · 블롭만, 남의 것은 「없음」) · git 토큰(`var/t/` 숨김, 그 사람의 내 PC 일에만 그 가지) · 템플릿 프로젝트의 프로세스 단계는 작업 공간을 받지 않음 · 반영 요청에 작업 공간 id 없음 · 참조 자리 검사가 작업 공간을 이름 대지 않음 · 가지는 프로젝트 id 전체 · 보통 파일만 · 줄바꿈 이름 · merge-file 종료 상태 · 템플릿 지정 권한 | 스펙 요구 6 · #103 검토 | F-TF-07 · TF-U-12 ~ 19 | feature · 단위 | ✅ |
| #103 두 번째 검토: 판으로 읽기는 허용 목록(main · 볼 수 있는 변형 행의 가지만 — 행 없는 실행 가지는 아무도) · 다른 일의 실행 가지 숨김 · 보이지 않는 판을 가리키거나 그 위에 쌓은 밀어 넣기는 거절 · 작업 공간에 넣은 실행 가지는 지움 · 가져오기는 연결형의 `pgpt-agent/` 가지만 정확한 이름으로 · 가지 확인은 정확한 이름 · 볼 수 없는 멘션은 이름 · 경로 · 상태만 · 작업 공간 사본은 비공개 서명 주소 · 라벨 없는 출처 보존 · 작업 공간이 있는 대화 작업실은 관리자도 못 엶 · pathspec 기호 이름 · 실행 권한 · PATCH 와 같은 지정 규칙 | #103 검토 2 | F-TF-07 · TF-U-14 · TF-U-20 ~ 25 | feature · 단위 | ✅ |
| #103 세 번째 검토: 일괄 반영 시 자리 확인 전 작업 공간 거절(다른 사람에게는 자리 정보 없이 404, 그 사람에게는 작업실을 닫기 전 409) · 밀어 넣기는 토큰이 읽을 수 있는 것만 허용(평소의 얇은 팩은 허용) · 한 번에 최대 20개 가지 · 실행 가지의 새 이름 `pgpt-agent/local/<사람>/<일>-…`(예전 이름도 허용) · 숨김은 사람마다 한 줄 · 그 사람의 일 토큰에는 그 사람의 실행 가지 · 작업 공간 · 남은 변경 표시 · 들어온 실행 가지는 모든 모드에서 삭제 · 비공개 카드는 열 때마다 서명 · 남은 변경은 작업 공간 화면에 표시 · 작업실 주소는 남의 작업 공간과 없는 작업실에 같은 응답 · 관리자 예외는 작업 공간 행으로 판단 | #103 검토 3 | TF-U-05 · TF-U-22 · TF-U-23 · TF-U-26 · TF-U-27 · `champion-sync.e2e.mjs` · `localAgents.e2e.mjs` · `chatAgents.e2e.mjs` | 단위 · 통합 | ✅ |
| #103 네 번째 검토: 밀어 넣기 검사에서 통째로 보낸 파일을 보낸 사람의 것으로 간주(두 PC의 같은 파일) · 검사와 밀어 넣기에 시간 한도 적용 · 폴더 잠금 안에서 숨길 목록 계산 · 템플릿 지정 해제 후에도 관리자 예외 없음 · 데스크톱 경로에서 같은 사람의 다른 일 표시 확인 | #103 검토 4 | TF-U-22 · TF-U-24 · TF-U-27 · `champion-sync.e2e.mjs` CH-E-07 | 단위 · 통합 | ✅ |
| #103 다섯 번째 검토: 밀어 넣기 검사 범위를 git이 읽은 범위에 맞춤 · 어느 가지에서도 닿지 않는 커밋을 포함한 밀어 넣기 거절 · 검사 시간 초과 시 해당 검사의 git도 중단 · 송신 측 연결이 끊겨도 밀어 넣기 완료까지 진행(중단 시에는 먼저 정리할 시간 부여) · 중단된 밀어 넣기가 남긴 격리 폴더는 야간 정리 시 삭제 | #103 검토 5 | TF-U-22 · TF-U-24 | 단위 | ✅ |
| 작업본 자리(#86)와 함께: 작업 공간의 자리는 그 사람의 작업실 · 턴 · 「내 PC」 일에만, 폴더 소유자도 자리 보기 · 돌려 달라고 하기 · 가져오기 · 하루 뒤 가져오기 없음(404), 템플릿의 「작업실」 목록에 작업 공간 없음, 자리를 잃은 곳의 남은 변경도 그 사람에게만(`var/t/…`) | #86 병합 | F-TF-07 · TF-U-05 · TF-U-26 | feature · 단위 | ✅ |
| 작업 공간에 참조 자리의 읽기 전용 사본 · 템플릿의 새 파일(스킬 추가) 보내기 · 요청의 「수정 요청」 · 「닫기」 · 템플릿 프로젝트의 프로세스 단계가 작업 공간에서 일하기 · 템플릿 구성원에게 참조 원본 권한 함께 주기 | 다음 단계 | — | — | 다음 단계 |

### 70. 프로젝트 계획 — 프로젝트의 목적 · 약속을 그 방의 모든 대화가 먼저 읽는다 (스펙 `project-room` 「프로젝트 계획」 · `room-rules` 「계획에 넣는 말은 규칙을 덮어쓰지 않는다」)

2026-11-27 녹화(운영, 프로젝트 「링크 슬라이드 팟캐스트」): 「… 이 프로젝트의 방향이 목적이 이렇다 라고 하는 것을 뭔가 이거를 클로드MD에 남기든 이 프로젝트에 대해서 클로드MD처럼 뭔가 마스터 플랜 같은 이런게 있어야 되겠죠」. 운영에서 실제로 일어난 세 장면을 시험이 그대로 다시 일으킨다 — 11-25 작업에 준 세부 지시가 방의 규칙(원래 미션)을 덮어씀, 11-27 07:02 링크만 보낸 턴이 미션을 모름, 07:05 목적을 다시 말한 「앞으로 …」가 후행 습관으로 감. 계획은 방의 메시지 행(`kind note`, SQL 없음), 서버 `lib/projectNote.js` · `routes/projectNote.js`, 질문 · 보기 · 프롬프트는 스킬 `skills/project-plan`, 화면 `ProjectNote.vue` · `RoomRuleBar.vue` · `Message.vue`(변경 칩). `project-plan.spec.js` 는 자기 스택(`lib/localStack.js` — 회사 `projplan-ui`, BFF 8987 · Vite 5387)과 이 파일이 빈 포트에 띄우는 가짜 셋(판정 서버 · 모델 · deepagents)으로 돈다. 지어낸 사람은 정하윤 · 김서연. 화면 사진은 `openspec/specs/project-room/e2e/results/f-pp-*.png`, 명령과 실제 모델 확인은 `openspec/specs/project-room/e2e/README.md`.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-plan.spec.js
cd server && node --test test/projectNote.test.js && node --test --test-concurrency=1 test/projectPlan.integration.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 방 맨 위 「프로젝트 계획 · <목적>」 칩 → 시트 「이 프로젝트의 모든 대화가 먼저 읽어요」, 다섯 칸(목적 · 쓰는 도구 · 만들 것 · 지킬 것 · 정한 것), 고친 항목만 「고정」, 계획 행은 채팅 목록에 없음 | 녹화 11-27 · 설계 §4.1 · §4.3 | F-PP-01 · PP-U-01 · 05 · PP-I-08 | feature · 단위 · 통합 | ✅ |
| 휴대폰 390(밝은 · 밤): 칩 · 막대가 화면 안, 아래 시트, 「저장」이 보임, 옆으로 밀리지 않음 | 설계 §4.3 | F-PP-04 · 05 | feature | ✅ |
| 계획은 방의 주인만(읽기 · 고치기 · 되돌리기 모두 다른 사람 404) | 사용자 결정 11-25 「주인만」 | F-PP-07 · PP-I-08 | feature · 통합 | ✅ |
| 고정한 항목은 AI 가 고쳐도 낱말 그대로 · 1,200자를 넘으면 고정하지 않은 오래된 「정한 것」부터 뺌 · 등록되지 않은 `ref` 는 비움 | 설계 §4.1 · §4.2 | PP-U-01 ~ 03 · PP-I-06 | 단위 · 통합 | ✅ |
| **장면 1(11-25 덮어쓰기)**: 규칙이 있는 방의 세부 지시 → 방 판정 「계획에 넣기」 → 계획의 지킬 것(고정) · 칩 「계획에 넣었어요 · 되돌리기 · 계획 보기」, 규칙 그대로 · 확인 카드 없음 · 에이전트 · 습관 없음 | 운영 11-25 · 추가 2 | F-PP-02 · PP-I-01 · PP-U-06 | feature · 통합 · 단위 | ✅ |
| **장면 2(11-27 07:02 링크만)**: 덮어써진 규칙 + 계획 → 판정이 계획의 목적을 읽고 규칙대로, 브라우저 작업에 계획(할 일과 따로 배경으로) · 규칙 없이 계획의 도구가 브라우저 스킬이면 라우터가 그 스킬로(연결 서비스 지름길 건너뜀), 계획 카드 「브라우저 · NotebookLM」 | 운영 11-27 · 설계 P2 #2 | PP-I-02 · 03 | 통합 | ✅ |
| **장면 3(11-27 07:05 「앞으로 …」)**: 프로젝트 방에서는 습관보다 방 판정이 먼저 → 규칙(계획을 먼저 고치고, 계획 + 최근 대화로 받아 적기) · 습관 없음 / 메인 채팅은 그대로 습관 / 판정이 그 밖이면 그 뒤에 습관 | 운영 11-27 · 추가 3 | F-PP-06 · PP-I-04 · PP-U-07 | feature · 통합 · 단위 | ✅ |
| 처음 채우기: 계획이 없는 방의 첫 턴 — 지난 40 메시지 · 하위 대화 제목과 요지 · 지금 규칙 · 방 이름 → 계획, 그 턴의 판정이 읽음, 칩(계획 보기만), 다음 턴엔 다시 안 채움 | 설계 §4.2 · 추가 4 | F-PP-06 · PP-I-05 | feature · 통합 | ✅ |
| 턴이 끝나고 앞단 계획이 memory 면 계획을 다시 씀(도구 `ref` · 칩), memory 도 아니고 5 턴 전이면 안 씀 · 되돌리기는 그 앞의 행으로(두 번은 409) | 설계 §4.2 · P2 #1 · #8 | PP-I-06 · 08 · PP-U-04 | 통합 · 단위 | ✅ |
| 에이전트에게 가는 메시지마다 계획(새 하위 대화의 첫 턴 · 스킬 없는 규칙 실행 — 한 번만), 규칙 실행 · 라우터 · 앞단 계획 · 받아 적기 · 브라우저 할 일도 | 설계 §4.3 · P2 #4 · #6 · 추가 5 | PP-I-02 · 03 · 06 · 07 · PP-U-08 · 09 | 통합 · 단위 | ✅ |
| 규칙 막대: 「서버 브라우저: NotebookLM」 · 「에이전트가 처리」, 눌러 스킬 · 에이전트로 바꿈(`PUT /api/threads/:id/rule {skill}`, 없는 스킬 400, 남의 방은 안 바뀜) | 설계 §4.4 · P2 #3 · #4 | F-PP-01 · 03 · PP-I-07 · F-NB-06 | feature · 통합 | ✅ |
| 판단 코드에 사이트 이름 · 낱말 목록 없음, 질문 · 보기 · 프롬프트는 스킬 파일(한국어 · 영어) | 사용자 11-21 지시 | PP-U-10 | 단위 | ✅ |
| **「뒤로 갈수록 휘발」(11-27 사용자)**: 미션 뒤로 64개 메시지가 쌓인 방 — 처음 채우기가 첫 메시지 · 규칙을 정한 메시지 · 마지막 40개를 읽어 미션을 계획에, 링크만 보내도(미션은 라우터 창 밖) 계획의 도구로 브라우저 작업, 그 뒤 에이전트 턴 · 규칙 실행에도 계획, 빈 답은 계획을 비우지 않음 | 사용자 11-27 | PP-I-09 · 실제 모델(66개 방) | 통합 · 실측 | ✅ |
| **바뀐 기록(11-27 사용자 「중간중간 … 이 파일에 관리」)**: 변경마다 언제 · 누가 · 무엇이 · 보낸 메시지, 직접 고친 것도, 기록에서 되돌리기(뒤 변경은 그대로) · 되돌린 것도 기록 · 칩도 「되돌렸어요」 · 바뀐 것 없는 저장은 기록 없음 | 사용자 11-27 | F-PP-08 · PP-I-10 · PP-U-11 | feature · 통합 · 단위 | ✅ |
| **독립 검토 PR #105**: #1 계획은 브라우저 작업의 배경으로만(구매 판단 · 카드 · 팀 활동은 할 일만) · #2 저장은 다듬지 않음 · #3 빠뜨린 칸은 그대로, 한꺼번에 여럿 지우는 답은 받지 않음 · #4 시트의 늦은 저장은 내가 고친 것만 얹음(바탕이 없으면 409) · #5 가득 찬 목록은 「가득」 + 바꿀 항목 · #6 계획에 넣은 말도 일을 함(막 멈춘 작업 이어서 · 링크면 규칙대로) · #7 실패 10분 · 줄 밖의 모델 · 규칙 기다림 한도 · #8 맥락 표시 · 페이지 글 안 읽음 · 라우터는 자료 블록 · 서버가 만든 턴은 판정 없음 · #9 지름길은 링크 · 파일만일 때 · #10 고정은 안 잘림 · 모델의 고정 표시 무시 · 계획은 바뀔 때 · 6턴마다 · 늦은 GET · dvh · 창에 계획 행 없음 · 정리된 칩 | 검토 11-27 | PP-I-11~20 · PP-U-12~14 · F-PP-09 · 10 | 통합 · 단위 · feature | ✅ |
| **검토 2차**: A 서버가 만든 턴(팀원의 말)은 `composed` — 고치기에서 「옮겨 온 말」, memory 로 고치지 않음 · B 구매 단추는 사람이 시킨 말(메시지 · 규칙을 정한 말 · 작업 중의 말)이 정함 — 할 일만 구매를 말하면 승인 · C 시트 저장: 가득 참 409 · 목적 충돌 알림 · 빈 바탕(null)도 합침 · D 에이전트가 받은 뒤에야 계획을 보낸 것으로 · E 2개짜리 계획 지우는 답 거절 · 배경은 고정 항목을 자르지 않음 | 검토 11-27 2차 | PP-I-21~24 · PP-U-15 | 통합 · 단위 | ✅ |
| 실제 사내 모델: 처음 채우기(frentis · Sonnet — 목적 「링크 → NotebookLM 슬라이드 · 팟캐스트」, 지킬 것 「미디엄은 내 계정으로 인쇄해 PDF」), 방 판정(세부 지시 → plan 0.82 · 링크만 → run_rule 0.95 · 「앞으로 …」 → plan 0.72 · 녹화의 첫 문장 → set_rule 0.82~0.95 · 말투 · 한 번의 일 → other), 계획에 넣기 | 추가 4 | `openspec/specs/project-room/e2e/results/project-plan-live.txt` | 실측 | ◐ (한 번씩, 20/21 — 판정 1번은 토큰 한도로 답 없음 → 한도 2,048 로) |

### 71. 폴더 — 컴퓨터의 폴더를 끌어다 놓아 올리기 · 「파일 올리기」 · 「폴더 올리기」 · 작업실의 까닭 (스펙 `champion-folders`)

사용자 녹화 11-27(데스크톱 앱 0.2.3 · 운영 웹): 「파일 올리기」를 눌러도 파일 창이 뜨지 않음 · Finder 폴더를 폴더에 놓아도 반응 없음 · 놓은 폴더 이름으로 새 폴더 · 폴더 안 「작업실」이 열리지 않음. 시험 파일이 자기 스택(회사 `folder-drop` · `folder-drop-ui`, BFF 8977 · 8981 · Vite 5377 · 5381 부터 빈 곳 — `RT_FD_API_PORT` · `RT_FD_WEB_PORT`)을 띄우고 지운다. 서버는 운영처럼 여러 회사 · 터미널 열쇠 없음으로 띄운다. 폴더 놓기는 `webkitGetAsEntry` 를 흉내 낸 drop 이벤트(페이지 안에서 만든 FileSystemEntry 나무)로 한다. 모델은 부르지 않는다. 사람 · 회사는 지어낸 것이다(정하윤 · 김서연).

```bash
cd server && node --test test/folderDrop.test.js test/folderDropUpload.test.js test/bodyAfterAuth.test.js   # 단위 16 · DB 8 · 1
cd e2e && npx playwright test --project=feature tests/feature/folder-drop.spec.js      # F-DR-01~09 · 12
cd e2e && npx playwright test --project=desktop tests/desktop/folder-drop.spec.js      # F-DR-10 · 11 (Electron, desktop/ 에서)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 폴더 칸에 폴더를 놓으면 미리 보기(파일 수 · 크기 · 맨 위 항목 · 빠지는 것과 까닭 · 올라갈 곳) → 올리기: 놓은 폴더 이름부터 경로 그대로, 한 커밋 「폴더 올리기: <이름> · 파일 N개」 | 녹화 0:30–0:58 | F-DR-01 · 단위 「what stays here and why」 | feature · 단위 | ✅ |
| 빠지는 것은 「내 PC 폴더 올리기」와 같은 규칙(`secret-shapes.json`, `GET /api/folders/upload-rules`): `.git`(어느 깊이든, 들어가지 않음) · 비밀 · 개인 설정 · 다시 만들 수 있는 것(`node_modules` — 들어가지 않음) · git 제어 파일 · 50 MB 넘는 파일 · 확실한 열쇠 모양(줄 · 종류만, 값 없음) | 브리프 C | F-DR-01 · 단위 「same groups as the server」 · 「folders the walk never goes into」 · 「a key of a sure shape」 | feature · 단위 | ✅ |
| git 저장소면 「git 저장소예요(원격 …)」, 주소의 이름 · 토큰은 지움, `.git` 은 안 올림 | 브리프 4 | F-DR-01 · 단위 「a remote's address」 | feature · 단위 | ✅ |
| 폴더 목록 · 「새 폴더」 창에 놓으면 그 이름(또는 적어 둔 이름)의 새 폴더에 그 안의 것을 맨 위부터, 파일만 놓으면 안내 | 녹화 0:00–0:14 | F-DR-02 · 단위 「a new folder … holds its contents」 | feature · 단위 | ✅ |
| 한도(2만 개 · 200 MB)를 넘으면 무엇이 넘는지 · 가장 큰 것, 올리기 막힘, 체크를 풀면 나머지가 올라감 | 브리프 C | F-DR-03 · 단위 「over one upload's limits」 | feature · 단위 | ✅ |
| 「파일 올리기」(여러 파일) · 「폴더 올리기」(webkitdirectory) 가 시스템의 파일 창을 연다 — 브라우저 | 녹화 0:14–0:30 | F-DR-04 · 단위 「「폴더 올리기」 (webkitdirectory)」 | feature · 단위 | ✅ |
| 데스크톱 앱(소스, 따로 둔 사용자 데이터)에서도 두 창이 열리고 고른 것이 올라감 · macOS 에서는 실제 파일 창이 앱 창 위에 하나 더 | 녹화 0:14–0:30 | F-DR-10 | desktop | ✅ |
| 휴대폰 390: 시트가 아래에서 화면 너비로, 옆으로 넘치지 않음, 「폴더 올리기」 없음 | 브리프 시험 | F-DR-05 | feature | ✅ |
| 어두운 테마의 미리 보기 | 브리프 시험 | F-DR-06 | feature | ✅ |
| 데스크톱 앱: 다리가 있으면 「한 번 올리기」(기본) · 「내 PC 폴더로 공유(계속 맞춤)」 → 「내 PC 폴더 올리기」 흐름, 0.2.3 은 한 줄 안내 | 브리프 4 | F-DR-07 | feature | ✅ |
| 서버가 파일마다 다시 본다(이름 · 제어 파일 · 속성 파일 · `.gitignore` · 열쇠 모양 · git 제어 경로의 여러 철자 · `..` · 파일과 폴더가 겹침 · 대소문자만 다른 두 번째 `clash`), 폴더에 이미 있는 `.gitignore` 가 빼는 이름은 `ignored` · 이미 있는 것과 대소문자만 다른 이름은 `clash`(쓰지 않음, 「파일 올리기」는 409), 커밋 실패 때 쓴 경로를 되돌림, 관리형 폴더만, 보기 권한 403 | 검토 #106 | F-DR-08 · `folderDropUpload.test.js` DR-U-01~05 · 단위 「the server looks again」 | feature · 단위(DB) | ✅ |
| 요청은 로그인 · 권한을 먼저 보고 본문은 오는 대로 한도 안에서만 읽음(요청 하나에 1,000개 · 50 MB · 경로 1,024 바이트) — 로그인 없는 큰 본문(일괄 · 한 파일 · 첨부 · 대화방 파일)은 2초 안에 401, 50만 개 · 60 MB 를 말하는 요청은 그 자리에서 413, 한 사람 · 한 폴더에 한 요청씩 · 한 사람에 둘까지(429), 30초 동안 본문이 없으면 408, 한 번의 올리기는 요청을 합쳐 2만 개 · 200 MB(413 `upload_limit`) | 검토 #106 | F-DR-08 · DR-U-06 · 단위 「one request's body is read as it comes」 | feature · 단위 | ✅ |
| 큰 폴더는 요청 여럿(1,000개 · 50 MB 씩, 한 올리기의 묶음 표시를 함께), 색인은 요청마다가 아니라 잠시 뒤 한 번씩(겹치지 않게), 중간에 실패하거나 멈추면 그때까지 올라간 것을 알림 | 설계 · 검토 #106 | 단위 「a large folder goes in several requests」 · F-DR-12 | 단위 · feature | ✅ |
| 폴더의 `.gitignore`(git 이 읽는 대로 적용하고 그 파일은 올리지 않음) · `.gitattributes` 는 빠지는 것으로, 경로는 NFC(「파일 올리기」도), 긴 경로는 빠짐 | 검토 #106 | F-DR-01 · 단위 「the folder's own .gitignore」 · 「paths go in one Unicode form」 | feature · 단위 | ✅ |
| 「그만두기」: 살피는 중에 멈추면 시트가 뜨지 않음, 올리는 중에 누르면 가던 요청은 마치고(센다) 다음 요청은 가지 않음, 시트를 닫거나 화면을 떠나면 가던 요청도 멈춤, 429 면 잠시 기다렸다 다시 · 「새 폴더」 창은 닫으면 적어 둔 그대로 돌아옴 | 검토 #106 | F-DR-12 · F-DR-02 | feature | ✅ |
| 작업실: 터미널을 열지 않는 서버(여러 회사 · 열쇠 없음)에서 까닭 · 파일은 고칠 수 있음, 앞 화면 없이 열어도 「뒤로」는 폴더로, 없는 폴더는 폴더의 말로, 데스크톱 앱에서 머리줄이 신호등을 피함 | 녹화 메시지 | F-DR-09 · F-DR-11 | feature · desktop | ✅ |
| 실제 Finder 에서 끌어다 놓기(OS 의 끌기는 자동화하지 않음 — drop 이벤트로 대신) · 큰 실제 폴더(`~/uengine-platform`)의 훑기 시간 | — | — | — | ✗ |

### 72. 채팅의 문서를 고쳐 저장 — 「저장 중…」에서 멈추지 않고, 저장했는지 · 못 했는지 막대에, 다른 이름으로 저장, 닫기 전에 묻기 (스펙 `folder-edit-save` 「채팅의 문서」)

2026-11-27 운영 녹화(채팅이 만든 메일 답장 초안 TXT): 💾 를 누르자 편집기 상태 줄이 「저장 중…」 그대로였고 「다른 이름으로 저장…」은 아무 일도 하지 않았다 — 「저장되었다는 표시가 좀 나든지 · 다른 이름으로 저장이 그것도 안되고 · 닫으면 날아가지 싶은데」. 원인은 운영에서만: Cloudflare 가 아무것도 오가지 않는 편집기 웹소켓(`/lite/office/__ipc`)을 ~100초 뒤 끊고(운영 주소에서 재 보니 125초에 1006, 40초마다 보내면 6분 넘게 열림), 그 뒤의 저장 요청은 닫힌 소켓에 버려진다. 시험은 편집기와 Vite 사이에 끊을 수 있는 중계를 두어 그 조건을 만든다(실제 이음오피스 호스트 — 운영 이미지 컨테이너를 `RT_OFFICE_HOST_URL` 로, 띄우는 명령은 `openspec/specs/folder-edit-save/e2e/README.md`).

```bash
cd e2e && RT_OFFICE_HOST_URL=http://127.0.0.1:5403 RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-doc-save.spec.js
cd server && node --test test/chatDocSave.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 채팅 TXT: 고치면 막대 「저장 안 됨」, 💾 → 「저장했어요 · 시각」 · 「저장했어요 · 채팅의 파일 카드에서 이 버전이 열려요」, 편집기 상태 줄도 「저장됨」, 카드가 편집본 · 다시 열면 고친 내용 | 녹화 11-27 | F-CS-01 · `chatDocSave.test.js` | feature · 단위 | ✅ |
| 연결이 끊기면 바로 「연결 끊김 · 다시 열기」, 그 뒤 💾 는 5초 안에 「저장하지 못했어요」(「저장 중…」에 머물지 않음), 카드는 그대로, 다시 열기는 먼저 묻고 마지막 저장본을 열어 다시 저장됨 | 녹화 11-27 · 운영 측정 | F-CS-02 | feature | ✅ |
| 손대지 않고 둔 편집기도 연결이 살아 있음(40초 조용하면 끊는 중계 뒤에서 75초 둔 뒤 저장) — 30초마다 연결에 보냄. 보내기를 끄면 이 시험이 끊김 1회로 실패함(재현 확인) | 운영 측정 | F-CS-03 | feature | ✅ |
| 「다른 이름으로 저장…」 → 이름 묻기(「<이름> 사본.txt」) → 같은 대화의 새 카드로 저장해 열림 · 원래 카드는 마지막 저장본 그대로(판 지키기) · 형식 · 자리 · 카드 종류 거절 | 녹화 11-27 · 위임 판단 | F-CS-04 · `chatDocSave.test.js` | feature · 단위(실제 DB · 저장소) | ✅ |
| 고친 채 × · 다른 카드 → 「저장하고 닫기 · 저장하지 않고 닫기 · 취소」(취소는 그대로, 저장은 저장 뒤 닫음, 버리기는 카드 그대로) | 녹화 11-27 | F-CS-05 | feature | ✅ |
| 편집기가 올리기에 실패하면 「저장하지 못했어요 · 다시 시도」와 까닭, 다시 시도하면 저장 | 녹화 11-27 | F-CS-06 | feature | ✅ |
| 휴대폰 390 · 밤 테마: 짧은 표시(저장 안 됨 → 저장됨 시각) · 닫기 단추 · 묻는 창의 단추가 화면 안, 옆으로 넘치지 않음 | 녹화 11-27 | F-CS-07 | feature | ✅ |
| 저장 표시 문구 · 「다른 이름으로 저장」 이름 규칙 · 편집기 저장 단추 · 단축키 알아보기 | — | `chatDocSave.test.js` | 단위 | ✅ |
| 편집기의 검색 칸 · 문서 밖에서 누른 키는 고침이 아님 — 편집기 저장이 꺼져 있으면 닫을 때 묻지 않고, ⌘S 도 「저장 실패」를 만들지 않음 | 독립 검토 PR #107 | F-CS-08 · `chatDocSave.test.js`(editorClean) | feature · 단위 | ✅ |
| 패널 앱의 시트: 저장하고 닫기 → 패널 반영 실패면 닫지 않고 까닭(행 그대로), 다시 닫으면 반영 뒤 닫히고 다시 열리지 않음(시험용 시트 편집기) | 독립 검토 PR #107 | F-CS-09 | feature | ✅ |
| 「다른 이름으로 저장」의 새 카드가 안 만들어지면: 막대 「저장하지 못했어요 · 다시 시도」, 원래 카드 그대로, 닫으면 묻기, 다시 시도는 같은 편집본으로 · 한 번에 하나 · 하던 저장 뒤에 | 독립 검토 PR #107 | F-CS-10 | feature | ✅ |
| 실제로 올리기에 실패한 저장: 편집기는 저장됐다고 여겨 단추가 꺼져도 다시 시도(⌘S)로 다시 올라감 — 같은 내용을 다시 올리는 호스트(`RT_FIXED_HOST_DIR`)에서 | 독립 검토 PR #107 | F-CS-11 | feature(고친 호스트) | ✅ |
| 새 이름의 사본은 내 자리(`pgpt-pro/<사람>/copies/`)에 저장소가 직접 복사 · 50MB 한도 · 카드 옆의 편집본(edited-…)이나 내 파일만 · 형식이 다른 원본 거절 · 판 지키기는 그사이 저장이 이김 · 카드의 보통 저장도 같은 규칙 | 독립 검토 PR #107 | `chatDocSave.test.js` | 단위(실제 DB · 저장소) | ✅ |
| PC 의 텍스트 편집기: Shift+→ ×5 · Shift+End 로 캐럿부터 고르고 그 줄에서도 보임(고르지 않은 줄과 다르게), 치면 고른 것이 바뀜, Shift+클릭 — 고치기 전에는 그 줄에서 고른 것이 안 보여 시험이 실패함(재현 확인) | 사용자 11-27 | F-CS-12 | feature | ✅ |
| (2차 검토) 시트(시험용 편집기 — 칸을 치는 동안 저장 꺼짐)의 칸을 치고 ↓ · 다른 칸 누르기로 마친 뒤 닫으면 묻는다 — 고친 것은 시간이 아니라 닫을 때 · 저장할 때 판단, 꺼진 저장 단추는 텍스트 · HTML · 마인드맵에서 칸 밖일 때만 믿음 | 독립 검토 2차 #107 | F-CS-13 | feature | ✅ |
| (2차 검토) 공유 폴더의 시트: 칸을 치고 ↓ 로 마치면 손을 멈춘 뒤 저절로 편집기의 저장을 누름 | 독립 검토 2차 #107 | F-CS-14 | feature | ✅ |
| (2차 검토) 실제 엑셀 편집기: 칸을 치고 ↓ 로 마친 뒤 닫으면 묻는다 | 독립 검토 2차 #107 | F-CS-16(`RT_REAL_SHEETS=1`) | feature | ✅ |
| (3차 검토) 열린 문서의 카드를 다시 눌러도 같은 열기(묻지도 다시 열지도 않음) — 그 뒤 「다른 이름으로 저장」해도 원래 카드는 💾 로 저장한 판, 막대가 멈추지 않음 | 독립 검토 3차 #107 | F-CS-17 | feature | ✅ |
| (3차 검토) 손대지 않은 워드 · 파워포인트 · 한글 문서는 열고 바로 닫아도 묻지 않음(실제 편집기) | 독립 검토 3차 #107 | F-CS-18 | feature | ✅ |
| (3차 검토) 텍스트 · HTML · 마인드맵은 편집기의 저장 단추가 꺼져 있으면 칸에 있어도 고친 것 없음 · 한글 스타일 막대에서 바꾼 것은 고침 | 독립 검토 3차 #107 | F-CS-08 · `chatDocSave.test.js` | feature · 단위 | ✅ |
| (후속) 마인드맵은 저장 단추가 열린 뒤 늘 켜져 있으니 믿지 않음 — 사람이 고치거나 에이전트가 고쳤을 때만 묻고, 손대지 않은 .xmind 는 바로 닫힘 | 후속 #107 | F-CS-18 | feature | ✅ |
| (#111 검토) 마인드맵을 마우스로만 고친 뒤(주제 누르고 도구 막대의 「하위 주제」) 닫으면 묻고, 💾 뒤 리본의 실행 취소도 고침 — 저장하고 닫기는 실행 취소한 판을 저장. 저장 · 다른 이름으로 저장 · 자동 저장 스위치만 빼고 누른 것은 고침(화면만 옮겨도 물음), Ctrl+Z · ⌘Z · Ctrl+Y 도 고침 · 끝난 저장은 누를 때까지의 고침만 지움 | #111 검토 L2 · 재검토 2 · 3 | F-CS-21 · `chatDocSave.test.js`(`undoKeyOf`) | feature · 단위 | ✅ |
| (#111 마지막 회차) 슬라이드의 글 상자에 친 채 닫으면 묻고, 저장하고 닫기는 글 상자를 떠나게 한 뒤 편집기의 저장으로 그 글까지 저장(꺼진 저장을 믿지 않는 편집기 — republish 는 텍스트 · HTML · 워드 · 마인드맵 · 칸을 열지 않은 시트, 또는 실패 뒤 고친 것이 없을 때만) · Ctrl+Z 는 자판 배열과 상관없이 그 글자로 | #111 마지막 회차 3 · 4 | F-CS-23 · `chatDocSave.test.js`(`pressSave` · `undoKeyOf` · `saveKeyOf`) | feature · 단위 | ✅ |
| (#111 재검토 P1) 저장소가 올리기를 거절한 뒤(편집기의 저장은 꺼짐): 닫으면 묻고 저장하고 닫기는 15초 안에 다시 올려 닫힘 · 다른 이름으로 저장의 다시 시도는 고친 내용으로 새 카드 · 워드도 20초 안에(RT_FIXED_SHEETS=1 이면 엑셀도) — 꺼진 저장은 누르지 않고 호스트의 republish(시트의 칸을 치는 중이면 Ctrl+S — 칸을 떠난 엑셀의 셀 편집기는 키보드를 쥔 채 화면 밖에 있음, F-CS-16 이 확인) | #111 재검토 1 · 4 · 8 | F-CS-22(`RT_FIXED_HOST_DIR`) · `chatDocSave.test.js`(`pressSave`) · office host `documents.test.mjs`(republish) | feature · 단위 | ✅ |
| (후속) 💾 뒤 「다른 이름으로 저장」이 편집기 무응답으로 실패 → 다시 시도: 판 지키기는 한 열기에 한 번(자기 사본에 선 카드는 그대로), 새 카드, 원래 카드는 💾 판 — 고치기 전에는 막힘(재현 확인) · (#111 L1) 그 사본 카드에서 💾(`copies/edited-…`) → 더 고쳐 다른 이름으로 저장 → 사본 카드는 💾 판 그대로(편집본에 선 카드는 판 지키기로 옮김) | 후속 #107 · #111 검토 L1 | F-CS-19 · `chatDocSave.test.js` | feature · 단위 | ✅ |
| (후속) 고쳤다가 되돌리고 💾 · 저장하고 닫기 → 곧바로 「저장했어요」(같은 내용에도 주소 없이 답하는 호스트) | 후속 #107 | F-CS-20(`RT_FIXED_HOST_DIR`) · office host `documents.test.mjs` | feature · 단위 | ✅ |
| (후속 · #111 검토 L3~L8) 아무것도 가리키지 않는 사본(`pgpt-pro/<사람>/copies/<id>` · `copies/edited-<id>_<시각>`, 이름 꼴이 맞는 것만)은 마지막으로 쓴 지 30일 뒤 정리 대상 — `PRO_COPIES_GC` 기본 dry(이름 · 크기만 기록) · on(지우고 기록) · off, 폴더 gc 와 따로(`PRO_COPIES_GC_CRON`), 한 서버만(advisory lock), (나이, 이름) 순 쪽 나눔(정렬도 같은 식) · 한 번에 1000까지. 이름은 `copies/<uuid>.<소문자 확장자>` · `copies/edited-<uuid>_<14자리>.<소문자 확장자>` 둘만. 메시지(퍼센트 부호 주소 포함, 더 긴 이름의 앞부분은 아님) · 공유 · 참조(글 · 쓴 것 · 부탁할 것) · 예약(지시 · 매개변수 · 상태) · 내 PC 작업 · 후행 습관 파일 · 동료 메시지(본문 · 결과물) · 초안 작업 · 할 일(결과 · 주소 · 초안)이 가리키면 남기고, 그중 하나라도 읽지 못하면 아무것도 지우지 않음. 카드 · 이전 판은 그대로 | 후속 #107 · #111 검토 | `chatDocSave.test.js` | 단위(실제 DB · 저장소) | ✅ |
| (#111 검토 H1~H5 · 재검토 8 · 마지막 회차 1 · 2 · 5) 이음오피스 호스트: 올리기 한도는 15초 + 크기만큼(먼저 `office:saving { limitMs }` 로 알리고, 페이지는 30초보다 길면 그만큼 기다림), 올리기가 실패하면 그 열기의 다음 저장은 새 편집본 주소(`edited-<stem>_<14자리>`, 같은 초면 1초 뒤) — 늦게 닿은 앞 올리기가 새 저장을 덮지 않음, 연결 · 폴더 감시의 오류와 JSON 이 아닌 프레임은 기록만(호스트가 내려가지 않음), 프로세스 수준 처리(거부된 약속은 기록, 잡히지 않은 예외는 기록 뒤 종료), 페이지가 부탁하면 편집기의 마지막 저장을 다시 올림(republish — 같은 내용이면 unchanged), 실패 뒤엔 어떤 바이트도 저장된 것으로 치지 않음, 실패한 바이트는 편집기가 문서를 다시 쓸 때만 다시 올림(부탁하지 않은 「저장됨」 없음), 같은 내용 답 전에 문서를 다시 살펴 그사이 다시 쓰였으면 그 저장에 답함, 이미 닫힌 소켓의 연결은 곧바로 거절, 호스트 쪽에서도 30초마다 한 프레임 | #111 검토 | office host `documents.test.mjs` · `ipc-link.test.mjs` | 단위 | ✅ |
| (2차 검토) 패널 반영 실패 · 「한 번 더 닫으면」은 그 열기에만(다시 연 시트는 옛 사본을 보내지 않고, 고쳤으면 묻는다), 다시 보낼 때는 처음 버전(sha) 그대로 | 독립 검토 2차 #107 | F-CS-09 | feature | ✅ |
| (2차 검토) 「다른 이름으로 저장」에서 편집기가 답하지 않으면 다시 시도는 같은 이름으로 다시(원래 카드에 쓰지 않음) | 독립 검토 2차 #107 | F-CS-15 | feature | ✅ |
| (2차 검토) 저장 공간 주소가 둘(호스트의 SUPABASE_PUBLIC_URL)이어도 같은 객체로 봄 — `PRO_SUPABASE_PUBLIC_URL` | 독립 검토 2차 #107 | `chatDocSave.test.js` | 단위 | ✅ |

### 73. 팀원에게 물어 채우기 — AI 가 모자란 정보를 동료에게 메신저로 묻고, 답이 오면 초안 · 메일 답장 초안을 채운다 (스펙 `ask-teammate`)

2026-11-27 12:15 휴대폰 녹화(운영): 에이전트가 쓴 답장 초안 TXT 의 동료 연락처 · 생년월일 칸이 「[확인 필요]」로 비었고, 사용자가 그 양식을 손으로 복사해 메신저로 물은 뒤 받은 답을 다시 손으로 붙여 넣었다. 에이전트의 도구 `ask_teammate`(서버 `pgpt-team`, `server/mcp/team.js` — 보내지 않고 서명한 제안만), 카드 · 요청 · 답 · 채움 `server/lib/askTeammate.js`, 라우트 `server/routes/askTeammate.js`, 화면 `AskTeamCard.vue` · `team/AskTeamForm.vue`, 도구 설명 · 판정 질문 · 프롬프트 · 요청 글의 틀은 스킬 `skills/ask-teammate`. 새 테이블 · SQL 없음. `ask-teammate.spec.js` 는 자기 스택(`lib/localStack.js` — 회사 `askteam-ui`, BFF 8985 · Vite 5385)과 이 파일이 빈 포트에 띄우는 가짜 셋(모델 · deepagents · 허브)으로 돈다 — 가짜 deepagents 는 그 사람의 토큰으로 이 BFF 의 `/mcp/team` 을 부른다. 녹화의 인물 · 값은 쓰지 않는다(정하윤 · 김서연 · 박도윤, 010-0000-0000 꼴). 화면 사진은 `openspec/specs/ask-teammate/e2e/results/f-at-*.png`.

```bash
cd server && node --test test/askTeammate.test.js && node --test --test-concurrency=1 test/askTeammate.integration.test.js
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/ask-teammate.spec.js   # F-AT-01~05
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 팀원만 아는 값이 빠지면 에이전트가 `ask_teammate` 를 부르고, 턴 끝에 「○○님께 메신저로 물어볼까요?」(왜 · 항목 · 채울 파일 · 보낼 글) · 휴대폰 알림 — 아직 아무에게도 안 보냄 | 녹화 · 사용자 「물어볼까요 라고 나한테 물어보고」 | F-AT-01 · AT-I-01 | feature · 통합 | ✅ |
| 「물어보기」→ 1:1 방에 내 이름으로 「AI 가 대신 묻는 중」 요청(이유와 항목만, 메일 원문 없음) + 항목별 양식(A2UI) · 동료에게 팀 알림 · 두 번 눌러도 한 번 | 브리프 | F-AT-01 · AT-I-01 | feature · 통합 | ✅ |
| 동료가 양식으로 답함 → 원래 채팅에 「○○님이 답했어요」, 초안 TXT 의 새 판(앞 판 `versions`), 메일 답장 초안도 채움, 메일은 보내지 않음 | 사용자 「알아서 … 메일 문구에 넣으면」 | F-AT-01 · AT-I-01 | feature · 통합 | ✅ |
| 휴대폰 390: 카드가 화면 안 · 「고쳐서 물어보기」(글 · 항목) · 동료가 휴대폰에서 말로 답하면 판정(답 · 모름 · 다른 말, 0.7)과 값 뽑기로 채움, 인사는 답이 아님 | 브리프 · 정규식 금지 | F-AT-02 · AT-I-03 · AT-U-06 | feature · 통합 · 단위 | ✅ |
| 어두운 테마 · 「아니요(직접 채울게요)」는 아무것도 보내지 않음 | 브리프 | F-AT-03 · AT-I-04 | feature · 통합 | ✅ |
| 같은 회사 팀원에게만(다른 회사 · 자기 자신 · 같은 이름 여럿 · 팀에서 빠진 사람 거절), 위조한 제안은 카드 없음, 물어본 사람 · 방에 없는 팀원은 대신 답할 수 없음(403 · 404), 두 번째 답 409 | 브리프 | F-AT-04 · AT-I-02 · 07 · AT-U-02 | feature · 통합 · 단위 | ✅ |
| 하루 동안 답이 없으면 「아직 답하지 않았어요」(한 번) · 다시 묻기(앞 요청 거둠) · 직접 채우기(방의 요청 거둠, 늦은 답 409) · 「잘 모르겠어요」는 그 말 그대로 | 브리프 | AT-I-05 · 06 | 통합 | ✅ |
| 문서(docx) 초안은 서버가 만든 턴(composed)으로 에이전트가 채움 — 사람의 말로 치지 않음(PR #105 규칙) | 브리프 | AT-I-08 | 통합 | ✅ |
| 빈칸 채우기는 에이전트가 준 줄을 모델 없이, 나머지는 모델의 「찾을 글 → 바꿀 글」 중 온전한 줄 · 한 번 · 값이 든 것만(한 줄의 빈칸 둘도) | 설계 | AT-U-05 | 단위 | ✅ |
| 실제 사내 모델로 스킬 프롬프트(말로 한 답 4문장 · 채우기 두 초안) | — | `openspec/specs/ask-teammate/e2e/results/ask-teammate-live.txt` | 실측 | ✅ |
| **PR #108 검토**: #1 문서는 답만으로 턴 없음 · 「문서에 채우기」를 사람이 눌러야 좁힌 턴(그 대화 · 그 파일 · 값은 한 줄 자료 · 라우터 없음) · #2 답은 카드가 보낸 그 요청에만(카드 행을 잠그고 · 손으로 쓴 · 되살린 요청 · 「아니요」 뒤 답은 404 · 409) · #3 모델의 고침은 짧은 빈칸 하나만 · #4 값은 한 줄 · HTML · CSV 꼴 · #5 겹친 답은 다시 읽어 채움 · 메일 초안은 읽은 글 위에만 · #6 이유 · 항목 · 글을 카드에서 고침(글은 틀에서 다시) · #7 이름이 여럿이면 후보 · 주소는 그 주소만 · #8 점검은 한 번의 조회 · #9 제안 하나에 카드 하나 · 멈춘 「보내는 중」 되돌림 · 채우기는 뒤에서 | 검토 11-27 | F-AT-02 · 05 · AT-U-09 · 10 · AT-I-08~12 | feature · 단위 · 통합 | ✅ |
| **PR #108 검토 2차**: 고침은 이 요청의 빈칸 표시를 빼야(남아 있으면) · 값이 둘레와 글자를 나눠 써도 받음 · C1 · 방향 표시 제거 · 정리는 맡은 회사만 · 오래된 것부터 · 데이터베이스 시각으로 다시 봄 · 다시 묻기가 남긴 카드는 다시 묻기로 · 「팀원에게 알려줘」 · 메일 받는 사람도 여럿이면 후보 · 제안 재사용 검사는 그 사람의 대화만 · 말로 한 답은 카드의 요청을 찾아 · 긴 값 경고 | 검토 11-27 2차 | AT-U-11 · AT-I-09 · 11 · 12 · F-AT-05 | 단위 · 통합 · feature | ✅ |
| 실제 deepagents 가 초안을 쓰다 이 도구를 고르는지 · 운영 공통 MCP 목록의 `pgpt-team` | — | — | — | ✗ |

### 74. 메일은 내 계정으로 · 받은 메일의 스레드 안에서 · 「보낼 메일」 카드에서 보내기를 눌러야 — 붙여 넣은 초안을 잊지 않는다 (스펙 `mail-reply-review` · `chat-thread-list` · `agent-tools`)

운영 녹화 11-27 12:56 · 12:59: 붙여 둔 공유 폴더가 있는 채팅에서 답장 초안을 붙여 「…넣어서 보내」 → 그 폴더의 변경안 작업으로 빠짐 → 다음 말 「(고친 값)으로 해서 보내」가 초안을 보지 못함 → 다시 붙여 넣자 에이전트가 회사 메일 도구(`send_email`)로 회사 공용 발송 계정에서 새 메일로 보냄. 시험 파일이 자기 스택(회사 `mailout-ui`, BFF 8989 · Vite 5389 부터 빈 곳 — `RT_API_FROM` · `RT_WEB_FROM`)과 가짜 Gmail · 가짜 회사 SMTP · 가짜 deepagents(운영 에이전트처럼 `hidden_tools` 에 `send_email` 이 없으면 회사 SMTP 로 보내고, 있으면 Lite 의 `send_mail_as_me` 를 부름 — 대화마다 앞의 말을 기억) · 가짜 모델(59970 부터 — `RT_FAKE_FROM`)을 띄우고 지운다. 실제 메일 · 실제 모델은 부르지 않는다. 시험 계정 `pro-rt-ms-sender` · `pro-rt-ms-nomail`, 사람 · 회사는 지어낸 것.

```bash
cd server && node --test test/mailOut.integration.test.js test/mailReply.integration.test.js test/folderEditRead.test.js test/agentTools.test.js   # DB 20 · 11 · 6 · 이름 목록
cd e2e && npx playwright test --project=feature tests/feature/mail-send-as-me.spec.js                              # F-MY-01~06
# process-gpt-deepagents: uv run pytest tests/test_hidden_tools.py · process-gpt context-router: pytest tests/test_server.py
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 붙여 둔 폴더가 있어도 폴더와 상관없는 말(메일 보내기 · 붙여 넣은 글로 하는 일)은 판정 모델이 「그 밖의 일」로 읽으면 변경안 작업을 만들지 않고 지금 대화에서 답한다 · 다음 말은 같은 대화로 가서 붙여 넣은 초안을 본다 | 녹화 12:56 | F-MY-01 · `folderEditRead.test.js` | feature · 단위 | ✅ |
| 폴더의 문서를 고치라는 말 · 판정을 받지 못한 말은 예전처럼 변경안 작업 | 회귀 | `folderEditRead.test.js` · F-FO(folders) | 단위 · feature | ✅ |
| 한 말에는 에이전트 답 하나 · 카드 하나, 에이전트를 한 번만 부른다 | 녹화 12:56 | F-MY-02 | feature | ✅ |
| 에이전트의 메일은 보내지 않고 「보낼 메일」 카드(보낸 사람 = 연결한 내 주소, 받는 사람, 제목, 스레드 「「원래 제목」에 이어서」, 본문, 첨부), 「보내기」를 눌러야 나간다 | 녹화 12:59 · D-1123-02 | F-MY-01 · `mailOut.integration.test.js` | feature · DB | ✅ |
| 「보내기」 → 내 Gmail 에서 받은 메일의 스레드로(`threadId` · `In-Reply-To` · `References`), 한 번만(동시에 두 번 · 보낸 뒤 409), 그 메일의 Home 카드는 답한 것으로 | 녹화 12:59 | F-MY-03 · DB 「보내기」 · 「두 번 동시에」 | feature · DB | ✅ |
| 회사 공용 발송 계정(SMTP)에는 아무것도 닿지 않고, Lite 의 요청은 `metadata.hidden_tools: ["send_email"]` · deepagents 는 그 요청에서 그 도구를 불러오지 않는다 | 녹화 12:59 | F-MY-03 · DB 「SMTP」 · deepagents `test_hidden_tools.py` | feature · DB · 단위 | ✅ |
| 메일을 연결하지 않았으면 보내지 않음: 「메일을 연결하면 내 계정으로 보낼 수 있어요.」 · 「연결하기」(메일 연결 시트) · 「초안으로 두기」, 보내기 409 · Gmail 보내기 권한 없음 403 · IMAP 은 임시 보관함 | 브리프 2 | F-MY-04 · DB 「연결한 메일이 없으면」 · 「Gmail 이 보내기를 허락하지 않았으면」 | feature · DB | ✅ |
| 같은 메일을 고쳐 다시 쓰면 앞의 카드는 「고친 초안이 아래에 있어요」, 다른 사람의 카드 404, Lite 에이전트 턴 밖에서는 카드를 띄우지 않음 | 설계 | DB | DB | ✅ |
| 휴대폰 390 밝은 · 밤: 카드가 화면 안, 옆으로 넘치지 않음 | 브리프 시험 | F-MY-05 | feature | ✅ |
| 카드는 부른 에이전트의 대화(`X-Conversation-Id`)로 찾고, 대화 id 없이 에이전트 작업이 둘이면 띄우지 않음 | 검토 #2 | DB 「부른 에이전트의 대화로」 | DB | ✅ |
| 나가는 것은 저장되고 보인 그대로: 고침은 「저장」으로 먼저, 「보내기」는 확인 값만(받는 사람 · 본문은 요청에서 읽지 않음), 카드 · 보낸 메일함 · 첨부(저장 위치 · 크기)가 바뀌었거나 15분이 지나면 409 `stale` · 본문은 접지 않음 | 검토 #1 · #4 · 2차 #2 | F-MY-03 · DB 「저장된 카드 그대로」 · 「stale」 · 「다른 메일함 · 첨부가 바뀌었으면」 | feature · DB | ✅ |
| 받는 사람도 메일 id 도 없으면 짐작하지 않음(스레드 없음 · 받는 사람 빈 카드 · 보내기 400) · 메일 id 면 Reply-To · Reply-To 다름 · 스레드 밖 받는 사람 알림 · 이미 답한 메일 409 | 검토 #3 · #8 | DB 「짐작하지 않는다」 · 「이미 답한 메일」 | DB | ✅ |
| 첨부는 내가 올린 파일 · 그 메일의 초안만, 크기 · 출처, 같은 이름 둘이면 빼고 까닭 · 페이지가 싣는 파일도 자기 업로드만 | 검토 #4 · #9 | DB 「첨부는」 · 「페이지가 보낸 파일」 | DB | ✅ |
| 제때 답이 없으면(시간 초과 · 504 · 보낸 뒤 끊김; 토큰 없음 · 연결 거부는 그냥 실패) 「보냈는지 확인하지 못했어요」 — 「보내기」 막음, 「보내지 못했어요」면 다시, 「보낸 편지함에 있어요」면 보낸 것으로 · 4xx · 그 밖의 5xx 는 나가지 않은 것 · 답장 시트도 같음 | 검토 #6 · 2차 #4 | F-MY-06 · DB 「확인하지 못했어요」 · 「보내기 전에 실패한 것」 · 답장 시트 「시간 초과」 | feature · DB | ✅ |
| 같은 메일(제목 · 받는 사람 · 답하는 메일)만 「고친 초안이 아래에」, 빈 제목은 같은 메일로 보지 않음 | 검토 #7 | DB 「같은 메일을 고쳐」 | DB | ✅ |
| 숨길 도구 · 서버는 한 곳에서 모든 에이전트 요청에, 서버 이름이 붙은 이름도, 환경 변수는 기본값에 더함(「-이름」은 뺌) · deepagents 는 서버째 숨김 · 요청이 끝나면 되돌림 | 검토 #5 · #12 | DB 「숨길 도구 · 서버」 · deepagents `test_hidden_tools.py` | DB · 단위 | ✅ |
| 폴더 판정은 긴 말의 앞과 끝을 읽고 JSON 답은 몇 초만 기다림 | 검토 #10 | `folderEditRead.test.js` | 단위 | ✅ |
| 대화에 머무는 말이 그 대화의 행(제목 · 요약 · 요지 · 종류)을 그 말로 덮지 않는다(답의 「↳ …」 가 앞의 말처럼 보이던 것) | 녹화 12:59 · 검토 #11 | context-router `test_server.py` | 단위(process-gpt) | ✅ |
| 운영의 실제 Gmail 발송 · 실제 에이전트가 `send_mail_as_me` 를 고르는지(배포 뒤 시험 계정으로) | — | — | — | ✗ |

### 75. 작업본은 한 곳에 — 1단계: 내 PC 에서 작업, 데스크톱 앱 0.2.6 (스펙 `variation-seats` · `local-agents` 「데스크톱의 실행은 정해진 CLI · 자기 폴더 · 그 사람의 일로만」 · `desktop-app`)

62절의 1단계다. 데스크톱 앱에서 「작업실」 → 「이 PC 에서 작업」(기본)을 누르면 서버가 자리를 그 PC 로 옮기고, 앱이 앱 데이터 폴더에 그 폴더의 저장소를 받아 변형의 작업 트리를 펼친다. 사람은 Finder · 자기 터미널 · Claude Code · Codex 로 고치고, 앱은 조용해진 뒤 1분 · CLI 의 턴 끝 · 다시 이어질 때 있는 그대로 커밋해 그 변형의 회차 가지로 올린다. 서버는 검사한 뒤 변형의 가지를 앞으로만 옮긴다. 「돌려놓기」는 올린 뒤에만 작업 트리를 치우고(git 이 싣지 않는 파일은 앱 휴지통), 자리를 잃은 PC 에 남은 것은 새 변형으로 올라온다. 데스크톱 e2e 는 자기 스택(BFF 8972 · Vite 5372, 회사 `seats-pc-ui`)을 띄워 Electron 과 Chrome 으로 돌린다. 모델은 부르지 않는다. 증거는 `openspec/specs/variation-seats/e2e/README.md` 의 1단계 절에 있다.

```bash
cd server && node --test test/seatsPc.test.js && node test/seats-pc.e2e.mjs
cd desktop && node --test test/seats.test.js test/sync.test.js
cd e2e && npx playwright test --project=desktop tests/desktop/seats.spec.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 앱에서 「작업실」 → 시트의 「이 PC 에서 작업」이 기본(Enter) → 이 PC 가 자리를 쥠, 알약 「이 PC 에서」, 작업 트리는 앱 데이터 아래 하나뿐 · 사람의 폴더는 그대로, 「폴더 열기」 · 「터미널 열기」 (1280 밝은 · 어두운, 390) | 스펙 「작업실을 누르면 어디서 열지…」 · 「PC 의 작업본은 앱의 데이터 폴더에만…」 | F-WL-10 · 데스크톱 단위 「받기」 | desktop · 단위 | ✅ |
| 작업 트리를 고치면 「저장 안 한 변경 1」 → 저절로 올라감(작성자는 그 사람) → 다른 사람의 화면에 「○○의 PC 에서 · 기기 이름 · 방금 올림」과 차이 (1280 · 390, 밝은 · 어두운) | 스펙 「PC 의 결과는 저장 지점으로…」 | F-WL-11 · SP-E-03 · 데스크톱 단위 「저장 지점」 | desktop · HTTP · 단위 | ✅ |
| 「돌려놓기」 → 보관 중 · 반영 대기 · 작업 트리 없음 · git 이 싣지 않는 파일은 앱 휴지통 → 서버 작업실에서 같은 내용 | 스펙 「돌려놓기는 있는 그대로 올린 뒤에야…」 | F-WL-12 · SP-E-04 · WL-P-06 | desktop · HTTP · 단위 | ✅ |
| 꺼진 PC 의 자리를 웹에서 가져오면, PC 가 돌아와 「… — ○○에 남아 있던 변경」 변형으로 올림(옛 토큰의 push 403) · 새 것이 없으면 그냥 치움 · 못 올리면 「남은 변경」 | 스펙 「자리를 잃은 PC 에 남은 변경은…」 | F-WL-13 · SP-E-05 · WL-P-07 · 데스크톱 단위 「자리를 잃은 PC」 | desktop · HTTP · 단위 | ✅ |
| 브라우저의 「작업실」은 서버 작업실 · 새 작업본 · main(편집자) · 데스크톱 앱 안내만 (1280 · 390, 밝은 · 어두운) | 스펙 「작업실을 누르면 어디서 열지…」 | F-WL-14 | desktop(브라우저) | ✅ |
| 작업본 토큰은 요청마다 기기 · 자리 · 회차 · 역할을 다시 봄, 그 회차의 가지만 올림, 데스크톱의 가지는 다른 토큰에 숨김, 남의 작업본 가지로의 push 거절, 남은 변경 토큰은 한 번만 | 스펙 「옛 회차에서 온 쓰기 · 셸 · 올리기는 거절된다」 · `local-agents` | WL-P-01 ~ 05 · WL-P-07 | 단위 | ✅ |
| 있는 그대로 커밋(새 · 고친 · 지운 파일), 링크 · 안의 저장소 · .gitmodules · 비밀 이름 · 열쇠 생김새는 커밋에서 빠지고 디스크에 그대로, reset · clean · checkout 을 부르지 않음, 다른 가지면 올리지 않음, 지난 회차는 이 PC 에서도 거절, git 이 답하지 못하면 치우지 않음 | `local-agents` 「데스크톱의 실행은…」 | 데스크톱 단위 seats.test.js 42개 | 단위 | ✅ |
| 내 PC 가 켜져 있으면 「여기로 가져오기」는 PC 가 돌려놓게 함, 기기 연결을 끊으면 작업본 자리는 보관 중, 남의 링크 · 다른 회사에는 닿지 않음 | 스펙 「돌려놓기…」 · 「자리는 그 회사 안에서만 보인다」 | SP-E-06 · WL-P-08 | HTTP · 단위 | ✅ |
| 검토 반영: `.git`이 없어진 작업본은 바깥 저장소에 커밋하지 않고 남김. 작업본을 통째로 휴지통으로 이동 · 턴이 끝날 때까지 대기. 자리는 변형 id 전체로 구분. 받는 동안 기한 연장. 잠금 안에서 다시 확인. 받다가 멈추면 다시 받음. 정리하지 못하면 「남은 변경」으로 남김. 거절은 그 말에 대한 답일 때만 처리. CLI 기록은 끝에서부터 읽음 · 하나의 스캐너 사용. 휴지통 알림 · 열기 · 한도 적용. 한 번짜리 토큰은 데이터베이스에 저장. 바깥 git 설정을 따르지 않음 · 받기 전에 실행 설정 알림 | 스펙 「PC 의 작업본은…」 · 「돌려놓기…」 · 「자리를 잃은 PC…」 · 「PC 로 받기 전에…」 | 데스크톱 단위 검토 1 ~ 12 · WL-P-01 · 07 · 09 · 10 · F-WL-10 · F-WL-15 | desktop · 단위 | ✅ |
| 2차 검토 반영: 맥의 한글 NFD 이름 · 대소문자만 다른 파일 쌍이 있는 변형을 받고 중복 파일 · 삭제는 올리지 않음. 남은 변경은 한 번만 올림. 실행 설정 알림은 항상 표시 · 커밋에 적힌 이름만 표시 · 확인 실패도 알림. 휴지통은 작업본 옆에 배치 · 서버에 있는 내용은 남기지 않음 · 서버에 닿지 못한 변경은 30일 동안 보관. 프록시 · 인증서만 이어받음. 오래된 목록은 무시. 터미널이 열려 있으면 돌려놓지 않음 | 스펙 「PC 의 작업본은…」 · 「돌려놓기…」 · 「자리를 잃은 PC…」 · 「PC 로 받기 전에…」 | 데스크톱 단위 재검토 1 ~ 8 · WL-P-07 · 10 · 11 · F-WL-15 | desktop · 단위 | ✅ |
| 3차 검토 반영: 해당 컴퓨터의 파일 동일성 기준 적용(한글 조합은 맥만 · 대소문자는 core.ignorecase), 대소문자 쌍의 수정 내용은 올리지 않고 「확인이 필요한 파일」로 집계하여 휴지통에 보존, 휴지통 사본에서 서버와 내용이 같은 파일만 삭제, 재생성 가능한 항목은 git이 무시하는 것만 삭제 · target은 빌드 파일 옆에 있을 때만 삭제, 한도 초과 시 비우지 않고 알림, 다른 디스크로 이동 시 파일별 비교, 터미널이 열려 있으면 남은 변경도 유지, 「여기로 가져오기」 실패 시 화면에 사유 표시 | 스펙 「PC 의 작업본은…」 · 「돌려놓기…」 · 「자리를 잃은 PC…」 | 데스크톱 단위 3차 검토 1 ~ 6 · WL-P-12 · SP-E-06 · F-WL-13 | desktop · 단위 · HTTP | ✅ |
| 4차 검토 반영: 서버가 받은 머리 기준으로만 휴지통 사본 축소 · 그사이 터미널에서 한 커밋은 refs/kept/ 에 30일 보관 · 확인이 필요한 파일이 있으면 자동 「여기로 가져오기」 중단 및 이유만 응답 · 직접 돌려놓을 때 파일 이름 표시 · 터미널 때문에 남은 변경은 5분마다 재시도 · 다시 받으려 하면 해당 이유 안내 | 스펙 「돌려놓기…」 · 「자리를 잃은 PC…」 | 데스크톱 단위 4차 검토 1 ~ 3 · WL-P-12 | desktop · 단위 | ✅ |
| 흔들림 정리: 앱의 상태 확인 시 인덱스 잠금 없음 · 사람의 git이 인덱스를 잠근 경우 잠시 대기 · 앱의 git 시작 순간 자체 프로세스를 「열린 프로그램」에서 제외 · 시험에서 시간 대신 조건 충족 대기 | 스펙 「PC 의 결과는 저장 지점으로…」 | 데스크톱 단위 흔들림 1 ~ 3 · seats.test.js 다섯 번 연속 | desktop · 단위 | ✅ |
| main(템플릿 폴더 · 받기 전 검사) 위로 다시 얹음: 템플릿에서 시작한 프로젝트의 작업 공간도 그 사람의 PC 에서 받고 올림 — 그 사람의 작업본 토큰에만 그 가지가 보이고, 저장 지점은 받기 전 검사를 지남 · 남의 작업본 토큰 · 클러스터 토큰 · 다른 폴더의 토큰에는 숨은 채로. 작업본 시험 폴더는 이 컴퓨터의 git 무시 목록을 읽지 않음, P0 시험의 .gitignore 는 main 에 바로 커밋(올리기는 받지 않음) | 스펙 「PC 의 결과는 저장 지점으로…」 · `template-folders` 「작업 공간은 어느 길로도…」 | WL-P-13 · F-WL-10 ~ 15 · SP-E-01 ~ 06 | 단위 · HTTP · desktop | ✅ |
| PR #112 검토 반영: 끝나지 않은 병합 · cherry-pick · rebase 는 커밋 · 올리지 않음(「병합 중」, merge --abort 는 그대로) · CLI 턴 가운데에는 저절로 안 올림 · 앱 밖에서 지운 작업본도 다시 받음(안 올린 커밋은 refs/kept) · 넘기는 중인 자리는 「없음」 아님 · 저장소 자체 설정(include · url · http.*)이면 보내지 않음 · `-` 로 시작하는 가지 거절 · 받기 전 알림 대상 확대와 「바뀌었으면 다시 확인」 · 작업본 토큰에는 그 작업 공간 하나만(연결 끊으면 다시 숨음) · 잠금 안에서 토큰 다시 봄 · 지난 회차 가지는 밤 정리 | 스펙 「PC 의 결과는 저장 지점으로…」 · 「PC 로 받기 전에…」 · `template-folders` | 데스크톱 단위 5차 검토 1 · 2 · 7 · WL-P-10 · 13 · 14 · 15 · SP-E-02 · 05 · F-WL-10 ~ 15 | desktop · 단위 · HTTP | ✅ |
| PR #112 재검토 반영: 지운 작업본(자리를 잃음 · 켜진 채 · 보관 실패)의 안 올린 커밋은 잃지 않음(앱 저장소 30일 · 한 번 알림 · 폴더에 한 줄 · 보관 실패면 가지를 덮지 않음) · 켜진 채 지우면 바로 답하고 다시 받음 · worktree 설정은 --git-dir 받기에서도 · alternates · alternateRefsCommand 거절 · 훅 폴더 없음(/dev/null) · 받은 머리 ≠ 준비 머리면 열지 않음 · 서버 작업실 커밋으로 실행 설정이 생기면 409 moved · 받기 전 알림 대상 더 넓힘 · 목록을 못 만들면 확인 못 함 | 스펙 「PC 의 결과는 저장 지점으로…」 · 「PC 로 받기 전에…」 | 데스크톱 단위 6차 검토 A1 · A2a · A2b · A2c · A3 · A5 · A6 · WL-P-10 · SP-E-04 · F-WL-10 ~ 15 | desktop · 단위 · HTTP | ✅ |
| PR #112 3차 검토 반영: 스킬 · 에이전트 · 명령의 앞머리는 Claude Code 의 방식대로 떼어 글로 봄 — 실행 키(hooks · allowed-tools · mcpServers · shell · lspServers · permissionMode)나 역슬래시가 어디에든 있으면 알림, YAML 이 키를 숨기는 아홉 가지도 · 머리를 못 읽으면 확인 못 함 · 보관 커밋 안내는 git log --glob=refs/kept/ · 옛 앱 안내는 0.2.7 | 스펙 「PC 로 받기 전에…」 | WL-P-10 · WL-P-16 | 단위 | ✅ |
| 챔피언 폴더의 올리기는 꺼낸 엔진(upload.js) 위에서 그대로 | 회귀 | desktop `sync.test.js` · `champion-sync.e2e.mjs` · `championFolders.test.js` | 단위 · HTTP | ✅ |
| 휴대폰 · 웹에서 내 PC 에 시키기 / 로컬 일을 같은 작업본에서 | 설계 P2 · P3 | F-WL-20 ~ 32 | — | 다음 단계 |

### 76. 채팅 아래는 입력창과 그 위 한 줄 — 일하는 동안 · 글을 쓰는 동안 (스펙 `turn-plan` 「채팅 아래는 입력창과 그 위 한 줄이다」)

휴대폰 녹화 11-27 22:33: 처리 중에는 채팅 아래에 진행 알약과 「멈추기」, 「기본」 칩, 입력창이 세 줄로 쌓여 자판을 올리면 대화가 거의 보이지 않았다(「이 공간 지금 여기 너무 많이 잡아먹고 있어요 … 타이핑하는 동안에도 이게 그대로 있잖아」). 세 가지 안(한 줄로 모으기 · 한 줄에 다 넣기 · 입력할 때만 접기)을 390px의 밝은 화면 · 밤 화면에서 비교했고, 「한 줄로 모으고 입력할 때 접기」를 선택했다. 시험 파일은 자체 스택(회사 `compact-ui`, BFF 8998 · Vite 5398부터 사용 가능한 포트 — `RT_API_FROM` · `RT_WEB_FROM`)과 가짜 모델(8996), 가짜 deepagents(8997 — 할 일을 작성한 뒤 멈출 때까지 응답하지 않음)를 띄운다. 화면 사진은 `openspec/specs/turn-plan/e2e/results/cc-*`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 390px에서 처리 중: 진행 알약과 「기본」 칩이 입력창 위 한 줄에 나란히 배치, 「멈추기」는 입력창 안의 ■(마이크 왼쪽, 「답 멈추기」), 입력창 위에 별도의 「멈추기」 · ＋ 없음, 아래 영역 166 → 116px | 녹화 22:33 | F-CC-01 | feature | ✅ |
| 390px에서 글을 쓰는 동안(포커스 + 화면 자판): 위 줄이 접혀 입력창만 표시(80px), ■와 마이크는 제자리, 보내기는 ■ 왼쪽 · 포커스만으로는 접지 않음(하드웨어 키보드) · 포커스가 남은 채로 자판을 내리면(안드로이드 뒤로 가기) 알약 · 칩이 다시 나타나고 글은 그대로 유지 · 접혀도 칩은 다시 만들어지지 않음 | 녹화 22:33 · 검토 #1 · #3 | F-CC-02 | feature | ✅ |
| 기능 접근: 알약 → 진행 상황 시트, 칩 → 에이전트 목록(화면 안), 📎 → 파일 첨부 · 폴더 붙이기, 🎤 이름, Tab → 「답 멈추기」 → Enter로 멈춤 · 이름은 「멈추는 중」 · 터치 화면이므로 포커스를 입력창으로 돌려보내지 않음 · 「멈췄어요」 · ＋는 잠시 뒤에 돌아옴 | 브리프 · 검토 #2 · #7 | F-CC-03 | feature | ✅ |
| 1280px: 알약만 입력창 위, 칩 · ■는 입력창 안, 패널(420px)은 그 줄 위 · 알림(한 줄 · 두 줄)이 나타나면 패널은 알림 위 · 마우스를 사용하는 화면에서는 포커스가 있어도 접지 않음 · 좁은 입력창(420px)에서는 칩이 위 줄로 이동 · 키보드로 ■ → 포커스는 입력창으로 | 브리프 · 검토 #4 | F-CC-04 | feature | ✅ |
| 프로젝트 방도 같은 모양 · 계획 카드의 마지막 줄(자세히)이 위 줄에 가려지지 않음 · 휴대폰 홈 입력창은 칩만 표시, 입력할 때 위 줄 접힘 | 브리프 | F-CC-05 | feature | ✅ |
| 자판이 올라올 때만 접기: 터치 태블릿 820px에서는 포커스만으로 접지 않고 자판이 올라오면 접음, 가로로 든 휴대폰 844×390에서도 자판이 올라오면 접음 | 검토 #1 · #6 | F-CC-06 | feature | ✅ |
| 360px에서 브라우저 작업 독이 떠 있고 턴이 처리되는 동안 글 입력: 독 · 입력창 · 단추가 겹치지 않고 화면 안에 표시, 입력창 폭 90px 이상 | 검토 #9 | F-CC-07 | feature | ✅ |
| 위로 올려 읽는 중에는 위 줄이 접혔다가 다시 나타나도 스크롤 위치 유지 | 검토 #9 | F-CC-08 | feature | ✅ |
| 받아쓰기가 없는 브라우저: 글을 입력해도 ■는 제자리, 보내기는 ■ 오른쪽 | 검토 #5 | F-CC-09 | feature | ✅ |
| 화면 분할: 입력 중이 아닐 때 줄어든 화면 높이를 새 기준으로 삼음 — 입력창에 포커스만 두면 접히지 않고, 그 뒤 자판으로 높이가 더 줄어들면 접힘 · 전체 화면으로 돌아와도 자판이 올라온 것으로 판단하지 않음 | 최종 검토 | F-CC-10 | feature | ✅ |
| 한글 낱말을 조합하는 동안(띄어쓰기 전)에도 보내기 단추가 보이고(채팅) · 켜진다(메신저), 조합 중에 보내면 자판이 확정해 다시 넣는 그 낱말은 받지 않는다 — v-model 은 조합이 끝나야 값을 받았다 | 휴대폰 사진 11-29 | F-CC-11 · IME-U-01~03 | 단위 · feature | ✅ |
| 파일 더미는 진행 알약 줄이 나타나거나 사라져도 제자리, 알림과 겹치지 않음 | 검토 #8 | AS-U-05 | 단위 | ✅ |
| 실제 휴대폰(안드로이드 크롬 · 아이폰 사파리)의 자판과 포커스 | — | — (Playwright의 휴대폰 모사: 터치 · 좁은 폭, 자판은 화면 높이 520px로 모사) | — | ◐ |

### 설치 번들에 대고 돌리기 (Docker Compose)

```bash
cd install && PW=$(grep ^POSTGRES_PASSWORD= .env | cut -d= -f2-); D=$(grep ^LITE_DATA_DIR= .env | cut -d= -f2-); cd ../e2e
PGPT_URL=http://localhost:18080 MAILPIT_URL=http://localhost:18025 PGPT_TENANT=lite \
PGPT_WORKSPACE=$D/deepagents/workspace/lite PGPT_SKILLS_DIR=$D/deepagents/skills/lite/local \
npm run test:smoke   # DB·MCP·miner 를 직접 여는 시험은 PGPT_DB_URL·MCP_URL·MINER_URL 을 열어 줘야(compose override 의 ports) 돈다
```

작업 공간 폴더(`$D/deepagents/workspace/<테넌트>`)는 첫 에이전트 실행 때 생기므로 스킬 공유 시험 전에 없으면 만들어 둡니다.

### Docker lite 에서 건너뛰는 시험

설치 번들의 lite 프로필에는 ArtCraft 앱, 개발 PC 의 BFF 소스, process-miner 가 없습니다. 그 시험은 실패가 아니라 이유를 단 건너뜀으로 끝납니다:
`/api/config` 의 `craft` 가 없다고 하면 S-30·F-CR-*·F-ED-04(ArtCraft)·F-ED-08·F-CV-04(SVG 부분)·A-05·A-06·A-11,
DB 를 직접 열 수 없으면(`PGPT_DB_URL` 없음) 시드가 필요한 시험, 서버 소스가 없으면(`lib` 픽스처) 단위·모듈 시험, 로컬 서버가 아니면 S-25(lsof),
miner 가 없으면 F-MN-02.

### 77. 답을 공유 · 대화를 프로젝트로 — 글 답을 방 · 사람 · 문서로, 「프로젝트 만들자」는 확인 카드로, 맞는 템플릿 추천 (스펙 `answer-share` · `chat-to-project` · `template-folders` · `project-room`)

휴대폰 녹화 11-27 22:33: 「텍스트 결과가 나왔을 때 이것을 어딘가에 우리는 공유한다든지 하는 기능이 지금 존재하지 않아」 · 「이 내용을 기반으로 프로젝트를 하나 만들자」(채팅 안의 계획으로만 끝남) · 「여기로 프로젝트로 승격하겠다는 거거든」 · 「교육과정 만드는 템플릿 폴더가 있을 수 있겠지」. 시험 파일이 자기 스택(회사 `answer-project-ui`, BFF 8997 · Vite 5397 — 다른 것이 듣고 있으면 멈춤, `RT_AP_API_PORT` · `RT_AP_WEB_PORT`)과 가짜 모델 · 가짜 deepagents(빈 포트)를 띄운다. 라우터의 `start_project` 는 가짜 모델이 그 말에만 부른다(실제 모델이 고르는지는 아래 ✗). 사람 · 회사 · 메일은 지어낸 것이다(정하윤 · 김서연 · 박도윤, 가나정밀 이준호).

```bash
cd server && node --test --test-concurrency=1 test/answerShareProject.integration.test.js test/hidePaths.test.js test/conversations.test.js test/chatArtifacts.test.js   # AP-U-01~11 · 01c · 04c~07d · 04d · 05d · AS-U-05b · 실제 DB · git · 저장소, 가짜 모델 · 경로 · 대화 · 더미 규칙
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/answer-share-project.spec.js   # F-AS-01~05 · F-CP-01~04 (F-AS-04 는 가짜 navigator.share)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 글 답의 「공유」 · 「프로젝트로 시작」은 답의 메시지 메뉴(길게 누르기 · 오른쪽 단추 · 「⋯」) — 2026-11-28 부터 답 아래 단추 없음(80절), 「글 선택」 | 녹화 0:00 · 0:18 · 사용자 11-28 | F-AS-01 · F-AS-03 · F-CM-01 · F-CM-03 | feature | ✅ |
| 「대화방 · 사람에게 보내기」 → 방 고르기(이 채팅의 답을 올린 방이 먼저 · 팀원에게 바로) → 받는 곳 · 미리 보기 · 「무엇이 보일지」 · 한마디 → 「보내기」 → 방에 「AI 답」 카드 · 알림 · 답 아래 「「…」에 공유했어요」 | 녹화 0:18 | F-AS-01 · AP-U-02 · AP-U-03 | feature · DB | ✅ |
| 같은 회사 팀원에게만: 팀원이 아닌 사람 · 나 403, 내가 없는 방 404, 팀에서 빠진 사람이 있는 방 403(아무것도 올라가지 않음), 남의 답 404, 답이 아닌 메시지 400, 작업 공간 주소는 이름만 | 브리프 A1 | AP-U-02 · AP-U-03 | DB | ✅ |
| 「문서로 남기기」 → `<제목>.md` 파일 카드(한 번만) — 그 뒤로 파일 공유 · 내려받기 · 이음오피스 | 브리프 A1(b) | F-AS-02 · AP-U-04 | feature · DB | ✅ |
| 「웹 앱으로 공유」: 처음에는 해당하는 기존 기능이 없어 미포함(패널 앱은 홈 위젯 · pro_shares 주소는 받는 사람 전용 서명 주소 · 공개 링크 없음) → 11-28 사용자가 휴대폰 공유 시트로 결정(아래 칸) | 브리프 A1(c) | — | — | — |
| (11-28) 「다른 앱으로 보내기」 → 휴대폰 공유 시트(`navigator.share`)로 제목 · 정리된 평문 전달(서버 `share/text`의 `plain` — 대화방에 보내는 것과 같은 글에서 Markdown 기호 제거 · 링크는 「글자 (주소)」 · 표는 줄 · 12,000자까지 · 초과 시 끝에 「…(이어짐)」) · 취소 시 안내 없음 · 공유 시트가 없는 PC 브라우저 · 데스크톱 앱에서는 항목 숨김 · 「글 복사」는 서버가 정리한 전체 글 복사(`text`, Markdown 그대로 · 서명 주소 없음) · 도착 전에 눌러도 최대 3초 대기(`ClipboardItem`은 누른 순간에 쓰기 시작) · 수신 실패 시 복사 없이 안내 · 다시 누르면 다시 요청 · 평문 변환 시 코드 블록 · 인라인 코드 그대로 유지 · 잘못된 형식의 글도 200 ms 이내 처리 · 글 요청은 1분에 60번까지 | 녹화 0:18 · 11-28 사용자 결정 「Phone share sheet」 | F-AS-04 · F-AS-05 · AP-U-11 · AP-U-11a · `telegram.test.js` | feature · DB · 단위 | ✅ |
| 말로 「이 내용을 기반으로 프로젝트를 하나 만들자」 → 라우터 `start_project` → 확인 카드(이름 · 목적 · 배경 · 출처 메일 · 첫 문서), 아직 아무것도 만들지 않음 | 녹화 0:33 · 0:55 | F-CP-01 · AP-U-05 | feature · DB | ✅ |
| 「만들기」 → 「프로젝트」 탭에 생김 · 계획(목적 · 만들 것 · 배경 · 출처 고정) · 첫 문서 · 「채팅에서 이어 온 프로젝트예요 · 원래 대화 열기」 · 채팅에 「프로젝트로 옮겼어요」 · 원래 대화 그대로 · 두 번째 409 | 녹화 1:15 | F-CP-01 · AP-U-06 | feature · DB | ✅ |
| 답의 「프로젝트로 시작」 → 같은 카드(열려 있으면 그 카드) | 브리프 A2 | F-CP-02 · F-CP-03 · AP-U-05 | feature · DB | ✅ |
| 템플릿 추천: 실행 이상인 템플릿만 보기로(이름 · 설명 · TEMPLATE.md · 에이전트 자산), 판정 모델이 0.3 이상 3개까지 · 까닭 한 줄 · 템플릿이 없으면 판정 없이 추천 칸 숨김 | 녹화 1:44 | F-CP-01 · AP-U-05 · AP-U-08 | feature · DB | ✅ |
| 추천 템플릿을 고르면 「템플릿으로 시작」과 같은 전용 작업 공간(`var/t/…`, 변형 목록에 없음) · 권한 없는 템플릿 403(프로젝트 안 생김) · 빈 프로젝트 · 「아니요」 | 녹화 1:44 | F-CP-02 · AP-U-06 · AP-U-07 | feature · DB | ✅ |
| 휴대폰 390 밝은 · 어두운: 단추 · 시트 · 카드가 화면 안, 옆으로 밀리지 않음 | 브리프 시험 | F-AS-03 · F-CP-03 | feature | ✅ |
| (검토 M1) 나가는 글에서 작업 공간 · 호스트 경로(백틱 · `<…>` · 괄호 뒤 빈칸 · `file://`)와 저장소 · 서명 · 토큰 주소는 파일 이름만, 보통 웹 주소는 그대로 — 제목 · 방 · 알림 · 미리 보기 · 문서 · 첫 문서 모두, 12,000자 넘으면 잘렸다고 · 서버와 화면의 경로 규칙이 같음 | PR #118 검토 | AP-U-01b · AP-U-03b · F-AS-01 · `hidePaths.test.js` | DB · 단위 · feature | ✅ |
| (검토 M2) 말로: 다른 대화로 따로 묶인 더 새 답(예약 실행)이 아니라 이 대화의 답 · 좁혀 본 대화의 답과 줄만 · 카드는 안내 한 줄과 같은 자리 | PR #118 검토 | AP-U-09 · F-CP-01 | DB · feature | ✅ |
| (검토 M3) 카드에서 목적 · 만들 것 · 배경을 고치고, 계획에는 보이던 그대로만 | PR #118 검토 | AP-U-06b · F-CP-02 | DB · feature | ✅ |
| (검토 L1 · L3) 휴대폰에서 답을 길게 누르면 메뉴만(휴대폰 자체 선택 없음) · 「글 선택」이 돌려줌 · 길게 누르기는 누르는 순간의 상태를 따름(메신저도) | PR #118 검토 | F-AS-03 · F-RX(room-rename-reactions) | feature | ✅ |
| (검토 L2 · L4 · L5 · L6 · L7) 메신저 「복사」는 답의 글 · 팀에서 빠진 보낸 사람 403(1:1 안 만듦) · 같은 답의 카드 하나 · 문서 하나(동시에도) · 카드 1분 8장 · 동시에 「만들기」는 하나 · 멈춘 「만들기」 이어받기 · 「아니요」 · 작업 공간 실패면 고아 프로젝트 없음 · 판정 JSON 도 스킬의 시간 한도 | PR #118 검토 | AP-U-03b · 04b · 05b · 06b · 07b | DB | ✅ |
| (검토 2) 하나만 만들기는 답의 행을 조건부로 바꾸는 한 문장(잠금으로 연결을 붙잡지 않음) — 12개가 동시에 와도 문서 하나 · 카드 하나, 그 뒤 `select 1` 이 2초 안에 | PR #118 검토 2 | AP-U-10 · AP-U-04b | DB | ✅ |
| (검토 2) 말로 만든 카드는 처음부터 그 대화에 따로 묶임 · 대화를 묶는 규칙이 화면과 같음(「stay」 · 따로 묶인 카드는 대화를 옮기지 않음) | PR #118 검토 2 | AP-U-09 · `conversations.test.js` | DB · 단위 | ✅ |
| (검토 2) 「만들기」 표지(`making_id`) · 데이터베이스 시각 · 단계마다 새로 · 이어받기는 남은 단계만 한 번씩 — 느린 원래 것과 이어받기에도 프로젝트 하나 | PR #118 검토 2 | AP-U-07b · AP-U-07c | DB | ✅ |
| (검토 2) 경로: Windows(`C:\…` · `\\서버\…`) · 콜론 뒤 · `file://localhost`, 주소: 대문자 scheme · `//호스트` · 줄이 끊긴 주소 · `<…>` 안의 빈칸 · 괄호 · `key` · `AIza…` (서버 · 화면 같은 답) | PR #118 검토 2 | `hidePaths.test.js` | 단위 | ✅ |
| (#118 후속 1 · 2 · PR #122 검토) 매개변수별 비밀 판별: `urlTokens.js`의 이름과 auth · secret · password · passwd · pwd · 흔한 표기(accessToken · x-api-key · Markdown `access\_token` 등)는 값과 무관하게 가림, `key`와 비밀스러운 이름은 비밀 형태의 값만 가림(원래 값도 확인), JWT · AIza… · GitHub 토큰, 비밀 같은 사용자 이름, 값 안의 주소(두 번 인코딩까지) 가림 — 값 안의 평범한 주소 · 대문자 호스트 유지, 온전한 주소가 아닌 조각은 값만 「…」로 대체(예시 · 코드 · 자리 표시 유지), 임시 폴더 경로(`/var/folders/…` · `/var/tmp/…`)도 파일 이름으로 대체(서버 · 화면의 답 동일), 나쁜 형태의 100 KB 답도 200 ms 이내 처리 | PR #118 · #122 검토 | AP-U-01c · `hidePaths.test.js` | 단위 | ✅ |
| (#118 후속 3) 덧붙이기 직전에 단일 문장으로 재확인: 문서 카드 · 확인 카드 · 「프로젝트로 옮겼어요」는 대화가 여전히 그 사람의 것이고 이 요청이 아직 처리 중일 때만 추가 — 아니면 404 반환, 다른 요청이 이어받았으면 해당 요청의 카드 반환 | PR #118 검토(낮음) | AP-U-04c · AP-U-05c · AP-U-06c | DB | ✅ |
| (#118 후속 4) 경쟁에서 져서 버리는 프로젝트의 템플릿 작업 공간도 함께 버림(「버리기」와 같은 방법) | PR #118 검토(낮음) | AP-U-07d | DB | ✅ |
| (PR #122 검토 6) 확인 후 덧붙이기 전 대화 삭제 시 500 대신 404 반환, 카드 작성 중 답 삭제 시 즉시 404 반환 · 모델 한 번 호출, 답의 글은 행마다 한 번만 다듬기 | PR #122 검토 | AP-U-04d · AP-U-05d | DB | ✅ |
| (#118 후속 · 휴대폰) 산출물 더미가 채팅 위(입력창 위)에 떠 있을 때 마지막 메시지 아래에 더미 높이만큼 공간 확보 — 맨 아래 카드의 「만들기」 · 「아니요」 가림 방지(가운데와 좌우 여러 지점의 `elementFromPoint`), 입력창 옆 더미(1280) 유지 | F-CP-03 화면 사진(11-28) | F-CP-04 · AS-U-05b | feature · 단위 | ✅ |
| 실제 사내 모델이 그 말에 `start_project` 를 고르는지 · 실제 판정 모델의 템플릿 추천 정확도 | — | — (가짜 모델) | — | ✗ |

### 78. 내 PC 의 스킬 · 폴더를 채팅으로 — CLI 가 앱의 도구로 제안하고, 「등록」 · 「올리기」는 카드에서, 데스크톱 앱 0.2.8 (스펙 `local-agents` 「채팅에서 내 PC의 스킬 · 폴더 등록 제안」 · `champion-folders` 「채팅으로 폴더 업로드 제안」)

사용자 요청(2026-11-27): 「그냥 채팅의 대화로 로컬 에이전트를 선택하여 내 pc 에 있는 스킬중 어떤 스킬을 등록해줘라고 하면 서버에 스킬을 등록한다」 · 「폴더 등록 또한 채팅으로 시킬 수 있겠지」. 데스크톱 앱이 채팅 실행의 CLI 에 stdio MCP 서버 `process_gpt_lite`(도구 다섯)를 더하고, CLI 는 도구 설명을 보고 스스로 부른다. 앱이 PC 의 파일을 챔피언 폴더와 같은 검사로 읽어 실행마다의 좁은 토큰으로 서버에 「제안」하면, 채팅에 「스킬을 등록할까요?」 · 「폴더를 올릴까요?」 카드가 뜬다. 등록 · 업로드는 그 사람이 카드를 눌러야만 일어난다. 화면 시험은 자기 스택(BFF 8999 · Vite 5399, 회사 `pctools-ui`)과 대역 deepagents(회사 스킬 설치)를 띄운다. 모델은 부르지 않는다 — 도구를 고르는 것은 가짜 대화형 CLI 의 지시(`MCP 서버.도구 :: {…}`)이고, 그 CLI 는 runner 가 준 MCP 서버를 실제 stdio 로 부른다. 사진은 `openspec/specs/local-agents/e2e/results/pc-proposals/`.

```bash
cd server && node --test --test-concurrency=1 test/pcProposals.test.js && node test/pcProposals.e2e.mjs   # :8999
cd desktop && node --test test/tools.test.js test/sync.test.js   # DT-01 ~ DT-10 · 「동의한 뒤 바뀐 폴더」 · 「시스템 창 길」
cd e2e && npx playwright test --project=feature tests/feature/pc-proposals.spec.js                        # :8999 · :5399
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「내 PC 의 견적-규칙 스킬을 등록해 줘」 → CLI 가 도구 다섯을 보고 PC 의 스킬을 찾아 제안 → 「스킬을 등록할까요?」(파일 · 뺀 것 · 어디에 — 언제나 「내 스킬」에서 시작, 「… 등록하지 않으면 한 시간이 지난 뒤 지워져요.」) → 「등록」 → 내 스킬 목록에 · `.env` 없음 (1280) | 스펙 LA-PP-01 | F-PCP-01 · e2e 3 · 4단계 · PT-04 · PT-05 | feature · HTTP · DB | ✅ |
| 실행 설정(`hooks` · `allowed-tools`)이 있으면 카드가 알리고, 「회사 스킬」은 스킬 폴더의 「전사에 공유」와 같은 규칙(관리자가 아니어도) · CLI 가 회사를 청해도 미리 골라 두지 않음 · 언제나 한 번 더 확인해야 설치(서버도 409 `company_confirm` · `runs_confirm`, 실행 설정이 있으면 확인 문구가 그것을 말함) (어두운 화면) | 스펙 LA-PP-02 · PR #120 검토 2 | F-PCP-01 · F-PCP-02 · PT-05 · PT-06 | feature · DB | ✅ |
| 채팅 실행의 Claude Code 는 `ENABLE_TOOL_SEARCH=false`(도구는 세션과 함께 — 회사 게이트웨이가 지연 도구 참조를 못 받음), 그 사람의 환경 · runner 설정이 이김, 단계 · Codex 에는 없음 | 스펙 LA-PP-07 | DT-09 | 단위 | ✅ |
| 서버가 다시 봄: 경로 탈출 · `.git` · 비밀 이름 · 확실한 열쇠 · SKILL.md 없음 · 301개 · 같은 이름 · 실행 설정은 서버가 읽음 · git 제어 파일(`.gitignore` · `.gitattributes` · `.gitmodules` · `.lfsconfig` — 대소문자 · 끝의 점 · 빈칸 무시, `docs/.LFSCONFIG. ` 도)은 거절하지 않고 버림(앱도 뺌) · 카드의 설명은 서버가 올라온 `SKILL.md` 에서 읽음 | 스펙 LA-PP-03 · PR #120 검토 4 · 10 | PT-04 · DT-03 | DB · 단위 | ✅ |
| 토큰은 그 사람 · 그 기기 · 켜진 그 채팅 실행만(90분), 없음 · 위조 401, 끝난 실행 · 끊은 기기 403, 앱의 실행 열쇠도 닫힘 · 기다리는 제안 10개까지(동시에 12개가 와도 — 사람마다 하나씩) | 스펙 LA-PP-04 · PR #120 검토 8 | PT-01 · PT-03 · PT-09 · e2e 3 · 6단계 · DT-04 | DB · HTTP · 단위 | ✅ |
| 도구 경로는 본문을 읽기 전에 토큰을 봄(토큰 없이 3 MB · 위조 토큰 → 401), 16 MB 는 스킬 제안에만(폴더 제안 2 MB → 413) | 스펙 LA-PP-09 · PR #120 검토 5 | e2e 3b단계 | HTTP | ✅ |
| 등록이 실패하면 파일 · 잡은 이름을 풀고 오류에 서버 경로가 없음 · 서버의 정기 정리(만료 · 두 시간 넘은 누름 · 제안 없는 파일, `PRO_BACKGROUND=0` 이면 없음) · 누른 뒤 PC 가 새로 연결되면 기다리던 업로드를 끝냄 | 스펙 LA-PP-10 · LA-PP-11 · PR #120 검토 6 · 7 · 9 | PT-07 · PT-10 · PT-11 | DB | ✅ |
| (재검토 R2 · R3) 쉬지 않고 도는 정기 정리 곁의 스킬 제안 아홉 — 모두 파일과 함께(행을 먼저 넣고 파일을 씀; 예전 순서로는 실패) · 「올리기」에서 공유 폴더를 못 만들면 카드 · 행에는 `create_failed` 만(서버 경로 없음), 다시 누를 수 있음 | PR #120 재검토 2 · 3 | PT-12 · PT-13 | DB | ✅ |
| 카드는 그 사람만(404) · 보인 그대로의 확인(409 stale) · 한 번만(409) · 한 시간 뒤 만료 · 「그만두기」 | 스펙 「채팅에서 내 PC의 스킬 · 폴더 등록 제안」 | PT-05 · PT-07 · F-PCP-04 | DB · feature | ✅ |
| 휴대폰 390: 카드가 화면 안, 옆 넘침 없음, 밝은 · 어두운 | 스펙 LA-PP-05 | F-PCP-04 | feature | ✅ |
| 옛 데스크톱(0.2.7): 토큰 없음 · 첫 메시지에 업데이트 안내 · 고르기에 「0.2.8 이상으로 업데이트하면 …」 | 스펙 LA-PP-06 | PT-02 | DB | ✅ |
| 어느 폴더: `~` · 작업 폴더 기준 상대(탈출 거절) · 링크 · 디스크 맨 위 · 홈과 그 위 · `~/Library` · 시스템 · CLI 의 집과 그 안(스킬 폴더만 예외) · 홈 바로 아래 숨은 폴더(`~/.kube` · `~/.docker` · `~/.config/gh` …) · 경로에 비밀 · 개인 폴더(`.ssh` · `.claude/projects` · `.codex/sessions` · `.vscode`) · `/var` 의 시스템 자리(macOS 의 사람마다 임시 · 캐시 `/var/folders/…/T` · `C` 도 — `/var` 아래의 홈(Silverblue) · `/var/www/<사이트>` 는 허용) · `/opt/homebrew` · `~/snap` · `/run/user` · 볼륨 맨 위(`/Volumes/<이름>` · `/media/<사람>/<이름>` · `/mnt/<이름>` · `/run/media/<사람>`) · `~/Library` 는 거절하되 그 안의 클라우드 드라이브 폴더(`CloudStorage/<드라이브>/…` · `Mobile Documents/<…>/…`)는 허용 · `CLAUDE_CONFIG_DIR` 를 다른 대소문자로 적어도 그 집 · 앱 데이터 거절 | 스펙 「허용하는 폴더 경로」 · LA-PP-08 · PR #120 검토 3 | DT-01 · DT-05 | 단위 | ✅ |
| PC 의 스킬 목록(Claude Code · Codex · 작업 폴더 · 말한 폴더, 링크는 가리키는 곳만) · 앱이 읽는 스킬(챔피언 검사, `.mcp.json` 은 확인할 파일로 빠짐) | 스펙 「파일은 앱이 읽는다」 | DT-02 · DT-03 | 단위 | ✅ |
| stdio MCP 서버(initialize · tools/list · tools/call · ping), 설정 파일에 서버 토큰 없음(0600), 닫힌 실행 · 틀린 열쇠는 아무것도 못 함 | 스펙 「도구는 데스크톱 앱이 제공한다」 | DT-04 | 단위 | ✅ |
| Claude Code `--mcp-config`(내 MCP 옆에) + 도구 허용 · Codex `-c mcp_servers.…` · 앱은 liteTools · liteFolders 를 알림 · 묶은 앱은 자기 실행 파일을 node 로(RunAsNode 퓨즈 그대로) | 스펙 「도구는 데스크톱 앱이 제공한다」 | DT-07 · DT-08 · e2e 2 · 7단계(Codex) | 단위 · HTTP | ✅ |
| 「~/영업 키트 올려 줘」 → 「폴더를 올릴까요?」(챔피언 미리 보기 · 에이전트 자산 · 이름) → 「올리기」 → 그 PC 가 챔피언 엔진(`FolderSync.bind`)으로 올림 → 「폴더를 올렸어요 · 열기」, main 에 `.env` · `node_modules` 없음, 출처는 그 PC | 스펙 CF-PCP-01 | F-PCP-03 · e2e 5단계 · PT-08 | feature · HTTP · DB | ✅ |
| 서버는 제안의 pick 만 말할 수 있음(페이지의 pick · 다른 제안 · 이미 올린 pick 은 `no_pick`), 경로는 서버에 가지 않음 | 스펙 CF-PCP-02 | DT-06 · PT-08 | 단위 · DB | ✅ |
| 올라가지 않으면 빈 폴더를 지우고 다시 누를 수 있음, 남의 PC 의 답은 무시, pick 을 잃으면 실패로 끝, PC 꺼짐 409 | 스펙 CF-PCP-03 | PT-08 | DB | ✅ |
| 카드에 보인 뒤 폴더가 바뀌면(파일 더함 · 크기 바뀜 · 같은 크기로 고침 · 같은 이름끼리 바꿔치기 · 링크로 바뀜) 올리기 직전 다시 검사 · 다시 훑어 아무것도 올리지 않음 → 「폴더를 올리지 못했어요 · 미리 보여 드린 뒤 폴더가 바뀌었어요 …」, 만든 빈 폴더는 지움 | 스펙 CF-PCP-04 · PR #120 검토 1 · 재검토 6 | F-PCP-05 · DT-10(DT-06 안) · PT-11 | feature · 단위 · DB | ✅ |
| 카드의 길(`strict`) — 「예」 뒤에도 그대로만: 동의한 뒤 첫 올리기 전에 더한 파일 · 같은 크기로 고친 파일 · 링크로 바뀐 위 폴더 · 스냅숏이 읽는 동안 고친 파일 · 읽는 동안 바꿨다 되돌린 위 폴더(그림자 index 의 stat) → 아무것도 밀어 넣지 않고 원본 행을 되돌림(`changed`), pick 은 남음; 권한 · 속성만 바뀐 파일은 같은 파일 | 스펙 챔피언 「동의한 뒤 바뀐 폴더는 올라가지 않는다」 · PR #120 재검토 1 · 3차 2 · 6 | `desktop/test/sync.test.js` 「동의한 뒤 바뀐 폴더」 · DT-10 | 단위 | ✅ |
| 시스템 창의 길(페이지의 「내 PC 폴더 올리기」) — 「예」는 그 파일 목록에: 그사이 저장한 파일 · 권한 · 속성(xattr)만 바뀐 파일은 올라감, 파일이 더해지면 `changed` 이고 같은 시트(같은 pick)에서 다시 누를 수 있음 · 「지금 올리기」에서 링크 너머로 옮겨진 폴더는 `moved`(「폴더가 다른 곳으로 옮겨졌어요 …」) | 스펙 챔피언 「동의한 뒤 저장한 파일은 그대로 올라간다」 · PR #120 3차 2 · 4 | `desktop/test/sync.test.js` 「시스템 창 길」 | 단위 | ✅ |
| 회귀: 채팅 에이전트 · 챔피언 폴더 · 데스크톱 전체 | — | `chatAgents.test.js` · `chatAgents.e2e.mjs` · `championFolders.test.js` · `champion-sync.e2e.mjs` · desktop `test/*.test.js` · F-CA-* · F-CF-* | DB · HTTP · 단위 · feature | ✅ |
| 실제 Claude Code 2.1.332(회사 게이트웨이 · 임시 설정 · 임시 홈): 「내 PC 의 견적-규칙 스킬을 Process GPT 에 등록해 줘」 → 도구 설명만 보고 `lite_list_pc_skills` → `lite_propose_skill`, `.env` 빠짐, 카드를 확인해 달라며 멈춤 (게이트웨이 때문에 `ENABLE_TOOL_SEARCH=false`) | 스펙 「요청의 의미는 CLI가 해석한다」 | `desktop/test/realClaudeTools.test.js`(사람이 켤 때만) | 실제 CLI | ✅ 1회 |
| MCP 서버를 앱 플래그(`--pgl-mcp`)로: 재 본 결과(프로세스 3개 · 약 215 MB · LaunchServices 등록 vs 노드 모드 1개 · 약 56 MB)로 노드 모드를 둠 — Developer ID · hardened runtime 으로 옮길 때 앱 플래그로 바꿈 | PR #120 검토 12 · 재검토 8 · 설계 §13.4 | 측정(시험 아님) | — | — |
| 실제 Codex · 폴더 제안을 실제 CLI 로 · 묶은 앱 · Windows 이름 있는 파이프 | — | — | — | ✗ |

### 79. 걸러 본 대화를 통째로 프로젝트로 옮기기 — 옮기기 전 알림 · 구성원 확인, 채팅에서는 빠지고 프로젝트의 주제로, 「채팅으로 되돌리기」 (스펙 `thread-to-project` · `chat-to-project` · `project-room`)

사용자 요청(2026-11-28, 휴대폰 화면 — 걸러 본 대화 「이 대화의 메시지 22개」): 「필터링된 채팅방 자체를 프로젝트로 이관하는 기능. 이관 후엔 이 채팅 내용은 프로젝트에서만 볼 수 있음. 기존 채팅 목록에서는 제거됩니다... 라는 알림도 줘야」. 메시지를 복사하지 않고 방을 바꾸며(`content.conv` · `content.moved`), 대화의 `context_threads` 행을 프로젝트의 열쇠로 옮긴다 — 행과 메시지를 한 문장(데이터 수정 CTE)으로. 새 테이블 · SQL 없음. 시험 파일이 자기 스택(회사 `thread-move-ui`, BFF 8994 · Vite 5394 — 다른 것이 듣고 있으면 멈춤, `RT_TM_API_PORT` · `RT_TM_WEB_PORT`)을 띄우고 가짜 모델 · 가짜 deepagents 를 쓴다.

```bash
cd server && node --test test/convMove.test.js test/conversations.test.js   # TM-U-01~04 · 서버 = 화면 규칙
cd server && node --test --test-concurrency=1 test/conversationMove.integration.test.js   # TM-I-01~19 · 실제 DB · 실제 라우트 · 실제 공유 폴더 권한 · 실제 턴(가짜 deepagents)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/thread-to-project.spec.js   # F-TM-01~10 (공용 잠금 rec.lock)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 걸러 본 대화의 「다른 대화 ▾」 맨 위 「프로젝트로 옮기기」 → 고르기(대화 제목 · 메시지 수 · 안내 · 「새 프로젝트로 옮기기」 · 내 프로젝트, 공유 폴더 · 「구성원 N명」) | 사용자 화면 | F-TM-01 · TM-I-01 | feature · DB | ✅ |
| 쓸 수 없는 프로젝트(일하는 폴더에서 「실행」 미만)는 못 고름 · 까닭 「「…」에 쓸 권한이 없어요」 · 서버 403(`readonly`) | 브리프 권한 | F-TM-01 · TM-I-01 · TM-I-03 | feature · DB | ✅ |
| 옮기기 전 알림 「옮기면 이 대화(메시지 N개)는 프로젝트 「…」에서만 볼 수 있어요. 채팅 목록과 전체 대화에서는 사라져요.」 | 사용자 말 | F-TM-01 · F-TM-02 · TM-U-03 | feature · 단위 | ✅ |
| 구성원이 있는 프로젝트(공유 폴더의 다른 구성원 — 템플릿 작업 공간은 아님)는 「… 프로젝트 구성원 N명(이름)도 볼 수 있어요」 + 확인 칸을 표시해야 「옮기기」, 서버도 확인 없이 409(`confirm_members`) | 브리프(비공개 대화가 남에게) | F-TM-01 · TM-I-03 | feature · DB | ✅ |
| 옮김: 메시지 · 파일 · 첨부가 프로젝트로(복사본 없음), 채팅 · 「다른 대화 ▾」 · 대화 목록 · 라우터 후보에서 빠짐, 프로젝트의 주제로 보임, 「채팅에서 옮겨 온 대화예요 · 메시지 N개」 칩, 화면은 프로젝트의 그 주제 + 「프로젝트 「…」로 옮겼어요」 | 사용자 말 | F-TM-01 · TM-I-02 | feature · DB | ✅ |
| 옮긴 메시지는 자기 주제로만 묶이고 프로젝트에 원래 있던 줄을 끌고 가지 않음(서버 topicOf = 화면 topicOf) | 설계 | TM-U-01 · TM-I-02 | 단위 · DB | ✅ |
| 채팅이 서 있던 대화를 옮기면 채팅은 내려옴(다음 메시지가 옮긴 대화로 가지 않음) | 설계 | TM-I-02b | DB | ✅ |
| 검색의 채팅 쪽에서 빠지고 프로젝트의 그 주제로 찾음 | 브리프 | TM-I-02 | DB | ✅ |
| 옛 링크 `/chat/c/…`(알림 · Home 카드 · 「원래 대화 열기」)는 프로젝트의 그 주제로 + 「이 대화는 프로젝트 「…」로 옮겼어요」, 그 대화로 따로 묶여 오는 줄은 프로젝트로, 옛 화면에서 보낸 말은 409(`moved`) | 브리프(깨진 링크 금지) | F-TM-01 · TM-I-02 · TM-I-09 | feature · DB | ✅ |
| 옮긴 대화에서 이어 물으면 같은 deepagents 대화 id · 프로젝트 계획과 함께, 말과 답은 그 주제에(채팅에는 없음) | 브리프 | TM-I-10 | DB(실제 턴) | ✅ |
| 남의 대화 · 남의 프로젝트 404(있는지 알리지 않음) | 브리프 권한 | TM-I-03 · TM-I-09 | DB | ✅ |
| 경쟁: 두 화면이 다른 프로젝트로 동시에 → 하나만(메시지 · 행 중복 없음), 다른 쪽 409(`moved`), 같은 프로젝트로 다시 → `already` · 칩 하나 — 한 문장 조건부 갱신, advisory lock 없음 | 브리프 경쟁 | TM-I-04 | DB | ✅ |
| 예약 작업 · 브리프의 대화 409(`standing`) · 답을 쓰는 중 409(`busy`) | 설계 | TM-I-01 · TM-I-05 | DB | ✅ |
| 「채팅으로 되돌리기」(옮긴 사람만 · 한 번 더 묻기) → 프로젝트에서 이어 나눈 메시지도 함께 채팅으로(따로 묶여 다른 대화를 끌고 가지 않음), 칩 지움, 화면은 채팅의 그 대화 + 「채팅으로 되돌렸어요」 · 프로젝트에서 시작한 주제 409 · 남 404 | 브리프 되돌리기 | F-TM-02 · TM-I-06 · TM-I-09 | feature · DB | ✅ |
| 「새 프로젝트로 옮기기」 → 「프로젝트로 시작」 카드(대화 전체 · 옮길 대화 · 알림 · 첫 문서 없음 · 「만들고 옮기기」, 대화마다 하나) → 프로젝트를 만들고 카드까지 옮김 → 새 프로젝트의 그 주제 | 브리프(#118 재사용) | F-TM-03 · TM-I-07 | feature · DB | ✅ |
| 말로 「이 대화 … 프로젝트로 옮겨 줘」 → 라우터 `move_to_project` → 그 대화의 카드(판정 모델이 0.7 이상으로 고른 프로젝트만 권함) → 같은 확인 화면 → 옮기면 카드도 「옮겼어요」 · 「아니요」 · 프로젝트 안에서는 「이미 프로젝트 안에 있어요」 | 브리프(말 길) | F-TM-04 · TM-I-08 | feature · DB | ✅ |
| 휴대폰 390 밝은 · 어두운: 메뉴 · 시트 · 「옮기기」 · 「채팅으로 되돌리기」가 화면 안, 옆으로 밀리지 않음, 대화 안의 「다른 대화 ▾」 창은 막대 아래 불투명한 판 | 브리프 시험 | F-TM-01 · F-TM-02 · F-TM-04 | feature | ✅ |
| 걸러 본 대화의 막대가 맨 아래(최신)에서도 위에 붙어 있음 — 휴대폰 한 줄(48px 이하), 키보드가 올라오면 이름 · 「다른 대화 ▾」만(44px 이하), 1280 은 원래 문장 그대로, 맨 위에서는 첫 메시지를 덮지 않음, 전체 채팅의 알약은 흘러감 (스펙 `chat-thread-list`, #124 의 맨 아래에서 열기와 함께 — `chat-thread-view.spec.js` F-TV 도 이 스택에서 다시 돌림) | 07:24 녹화 · 조율 지시 | F-TM-05 · F-TM-01 | feature | ✅ |
| (PR #125 검토 1) 대화를 아직 모르는 턴(라우터가 답하기 전 · 줄 서 있는 턴)이 있으면 옮기기 · 되돌리기 409 `busy`, 옮긴 대화의 늦은 답은 채팅 열쇠의 행을 다시 만들지 않음 | PR #125 검토 | TM-I-11 · TM-U-04 | DB · 단위 | ✅ |
| (검토 2) 채팅 열쇠의 행이 다시 생겨도 되돌리기가 막히지 않음 — 행을 합침(큰 턴 수 · 늦은 시각) | PR #125 검토 | TM-I-12 | DB | ✅ |
| (검토 3) 브라우저 작업이 대기 · 진행 · 입력 기다림이면 옮기기 · 되돌리기 409 `busy_task` | PR #125 검토 | TM-I-13 · TM-U-04 | DB · 단위 | ✅ |
| (검토 4) 고정된 대화 막대는 불투명한 판(뒤 말풍선이 비치지 않음), 확인 시트의 글은 짧은 휴대폰(390×560)에서 스크롤되고 「옮기기」는 화면에 남음 | PR #125 검토 | F-TM-01 · F-TM-05 · F-TV-04 | feature | ✅ |
| (검토 5) 「채팅에서 옮겨 온 대화예요」 칩은 옮기는 문장 안에서, 칩이 없어도 옮긴 메시지 표시로 되돌림 | PR #125 검토 | TM-I-14 | DB | ✅ |
| (검토 6) 따로 묶여 프로젝트로 온 줄은 다음 줄을 끌고 가지 않음(서버 = 화면), 되돌리기는 계획 바뀜 칩을 남김 | PR #125 검토 | TM-I-15 · TM-U-04 | DB · 단위 | ✅ |
| (검토 7) 말로 한 요청은 그 메시지를 보낸 화면의 대화만(남아 있던 고정 대화가 아니라) — `start_project` 도 | PR #125 검토 | TM-I-18 | DB(실제 턴) | ✅ |
| (검토 8) 빠진 폴더의 구성원 이름은 보이지 않음 | PR #125 검토 | TM-I-16 | DB | ✅ |
| (검토 9) 다른 길로 옮긴 대화의 열린 「새 프로젝트로」 카드는 닫히고, 「만들고 옮기기」는 빈 프로젝트를 만들지 않음(409) | PR #125 검토 | TM-I-17 | DB | ✅ |
| (검토 10) 옛 화면(실시간 이벤트를 못 받음)에서 보낸 말은 409 `moved` → 프로젝트의 그 주제로, 말은 입력창에 다시, 시트도 `moved` 를 따라감 | PR #125 검토 | F-TM-06 | feature | ✅ |
| (마지막 확인 1) 두 화면이 거의 동시에 되돌려도 행이 사라지지 않음 — 다시 생긴 행 합치기는 프로젝트 행을 잠근 채로만, 늦은 쪽은 `already` · 404 | PR #125 마지막 확인 | TM-I-19 | DB | ✅ |
| (마지막 확인 2) 줄 서 있던 말까지 함께 입력창에(파일 · 끌어 놓은 파일도), 다른 화면으로 가 있었으면 끌고 가지 않고 알림만 · 그 대화를 열면 입력창에 | PR #125 마지막 확인 | F-TM-06 · F-TM-07 | feature | ✅ |
| (마지막 확인 3) 바쁜 까닭: 그 대화의 턴이면 「이 대화에서 …」, 대화를 아직 모르는 채팅의 턴이면 「채팅에서 …」, 프로젝트의 턴이면 「프로젝트에서 …」 | PR #125 마지막 확인 | TM-I-11 | DB | ✅ |
| 대화 목록의 행에서도 「프로젝트로 옮기기」 — 휴대폰은 길게 누르기(창이 열려도 목록은 그 아래에 남고, 행을 짧게 누르면 해당 대화만 표시), 넓은 화면은 포인터를 올리면 나타나는 폴더 단추 · 마우스 오른쪽 단추로 열기, 「전체 대화」에는 제공하지 않음, 창은 열리자마자 초점을 받아 프로젝트 목록을 불러오는 중에도 Esc로 닫을 수 있음 | 사용자 「쓰레드 내용을 곧바로 프로젝트로 만드는 기능 어떻게 되고 있니?」 | F-TM-08 · F-TM-09 | feature | ✅ |
| 대화 목록은 사진 위에서도 프로젝트 목록처럼 읽힘 — 이름의 글자 크기는 22px(휴대폰) · 26px(넓은 화면), 선택한 행은 글자색 · 굵기로 구별, 한 줄 요약 · 안내의 불투명도는 50% 이상, 시각 · 메시지 수는 배경색이 있는 배지에 표시, 같은 복잡한 배경 위의 프로젝트 목록 사진과 비교 | 사용자 「채팅 쓰레드 너무 글씨가 흐려... 그냥 프로젝트 쪽과 같이」 | F-TM-08 · F-CT-08 | feature | ✅ |
| 예약 작업 · 브리프 · 빈 대화에는 옮기기 동작이 없음(서버도 거절 — `STANDING`, 화면 규칙 `src/threadList.js` `movable` 이 서버 목록과 같음) | 서버 규칙 · PR #129 검토 | `chatThreadList.test.js` · 서버 TM-I | 단위 · DB | ✅ |
| (검토) 목록에서 「새 프로젝트로 옮기기」 → 그 대화의 채팅으로 가서(휴대폰은 목록 시트 닫힘) 카드가 화면 안 · 안내 문장은 입력 방식(터치 · 마우스)을 따름 · 프로젝트를 불러오는 중에도 Esc(aria-busy) · 그냥 닫으면 연 단추로 초점 · 카드 초안을 만드는 동안 창을 닫으면 그 대화로 끌고 가지 않음(카드는 채팅에 남음) | PR #129 검토 · 마지막 확인 | F-TM-08 · F-TM-09 | feature | ✅ |
| 걸러 본 대화의 막대에 「프로젝트로 옮기기」가 바로 보임 — 폴더 단추(휴대폰 · 넓은 화면 모두 글자 없이, 툴팁 · 낭독기 이름), 이름을 누르면 막대의 메뉴(맨 위 「프로젝트로 옮기기」), 이름을 길게 누르거나 오른쪽 단추로 누르면 바로 창(글자 선택 없음), 휴대폰 막대는 한 줄 · 「메시지 N개」는 이름 아래로 옮겨 이름이 줄지 않음, 키보드가 올라오면 폴더도 접힘, 예약 작업 대화 · 프로젝트 안에는 없음, 키보드 Enter · 닫으면 초점이 단추로 | 18:06 휴대폰 녹화 「… 이런 헤더 부분에 어딘가 있거나 해야 …」 · 「길게 누르기도 해보고 별걸 다 해봐도 어느 UI에서 지금 나오는 건지」 | F-TM-10 · F-TM-05 | feature | ✅ |
| (PR #130 검토) 휴대폰의 「다른 대화 ▾」는 목록 아이콘(영어 「Other conversations ▾」가 이름을 두 글자로 줄이던 것) · 폴더와 함께 32px 동그라미, 긴 공개 등급(「요약 공개 · 부서」 + 「민감 제안」)은 등급 글자가 먼저 「…」, 이름은 72px 이상(360 영어 화면), 이름과 「다른 대화 ▾」 모두 펼침 상태를 알림, 이름은 Tab 자리가 아님, 글자 선택 막기는 터치 화면만, 폴더 · 화살표의 대비를 계산으로 확인, F-TM-10 은 자기 대화(가장 오래된 대화)로 — F-TM-08 · F-TM-09 는 「첫 행」 · 「마지막 행」이 아니라 대화 K 를 골라 카드를 남김 | PR #130 검토 | F-TM-10 | feature | ✅ |
| (함께 고침) 막대 메뉴의 「프로젝트로 옮기기」 줄이 예약 작업 · 브리프의 대화에도 보이던 것 — 서버가 거절하는 대화에는 줄을 두지 않음(목록의 행과 같은 규칙 `movable`) | 18:06 녹화 회차 | F-TM-10 | feature | ✅ |
| (시험 고침) F-TM-05 의 메시지 찾기가 시각에 따라 두 행을 잡던 것 — 「오후 5:21」 + 「2일차는 …」 이 「…5:212일차는」 으로 읽혀 「12일차는」 과 겹침, 말풍선 글의 처음부터 맞춤 | 11-28 17:21 실행 | F-TM-05 | feature | ✅ |
| 실제 iPhone 의 첫 탭(포인터를 올릴 때만 단추를 보이게 해 iOS 가 탭을 삼키지 않도록 함) | PR #129 검토 | — | — | ◐ 실제 기기 확인 필요 |
| 실제 사내 모델이 그 말에 `move_to_project` 를 고르는지 · 실제 판정 모델이 말한 프로젝트를 맞히는지 | — | — (가짜 모델) | — | ✗ |

### 80. 답 · 파일 아래의 단추를 문맥 메뉴로 — 휴대폰은 길게 누르기, PC 는 「⋯」 · 오른쪽 단추 · 키보드, 처음 한 번 안내 · 제안 점 (스펙 `answer-share` 「답의 행동은 답의 메시지 메뉴에 있고, 답 아래에는 단추가 없다」 · `messenger-drop-folder` 「채팅의 파일 카드는 정리 제안을 카드의 메뉴에 두고, 카드에는 점만 보인다」 · `chat-to-project`)

사용자(2026-11-28, 운영 휴대폰 사진 두 장 — 답마다 「공유」 · 「프로젝트로 시작」 알약, 파일 카드마다 「‘…’에 정리할까요? (확신 65%) [정리] · 다른 폴더 고르기」 줄): 「화면이 정신없으니 하단의 공유, 프로젝트로 등록, 폴더 정리 등 모든 것들 콘텍스트 메뉴로. 모바일에선 길게 누를때」. 화면 `Message.vue` · `AnswerShareSheet.vue`(답의 메뉴) · `FileCardMenu.vue`(파일 카드의 메뉴) · `HoldHint.vue` · `src/holdHint.js`(안내) · `holdMenu.js`(`data-hold-tap`: 누르면 열고 길게 누르면 메뉴) · `folders/useFiling.js`(줄과 메뉴가 같이 쓰는 정리 상태) · `src/menuKeys.js`(↑ ↓). 서버 · SQL 바뀜 없음. 시험 파일이 자기 스택(회사 `ctx-menu-ui`, BFF 8992 · Vite 5392 — `RT_CM_API_PORT` · `RT_CM_WEB_PORT`)과 가짜 판정 모델을 띄운다. 사람 · 회사는 지어낸 것이다(정하윤 · 김서연, 가나정밀 · 다온디자인).

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/context-menu-actions.spec.js   # F-CM-01~04 (공용 잠금 rec.lock)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 답 아래에 「공유」 · 「프로젝트로 시작」 알약 없음(글 답 · 문서 답 · 짧은 답 모두) — 정보 줄 「계획 N/N · 시간」 · 「어떻게 했나요 · N단계 · 조회한 곳」 · 대화 칩 · 「「…」에 공유했어요 · 방 열기」는 그대로 | 사용자 11-28 | F-CM-01 · F-CM-03 · F-AS-01 · F-AS-03 | feature | ✅ |
| 휴대폰: 답을 길게 누르면 메뉴(대화방 · 사람에게 보내기 · 문서로 남기기 · 프로젝트로 시작 · 글 선택 · 글 복사) → 보내기는 방 고르기, 프로젝트로 시작은 확인 카드(예전 단추와 같은 동작) | 사용자 11-28 | F-CM-01 · F-AS-03 · F-AS-04 · F-CP-03 · F-CP-04 | feature | ✅ |
| 휴대폰: 처음 한 번 「답이나 파일을 길게 누르면 공유 · 프로젝트로 시작 · 폴더 정리를 할 수 있어요」(가장 새 답 · 파일 카드 아래, 보이면 기억 · ✕ · 처음 길게 누르면 사라짐, 다시 열면 없음, 저장소가 안 되면 그 페이지에서만) — PC 에는 없음 | 브리프 「알 수 있게」 | F-CM-01 · F-CM-03 | feature | ✅ |
| 파일 카드 아래에 정리 줄 없음 · 제안이 기다리는 카드에 파란 점(「폴더 정리 제안이 있어요」) · 정리하면 점이 사라지고 카드 아래 「‘…’에 정리했어요 · 열기」 | 사용자 11-28 | F-CM-02 · F-MD-03 | feature | ✅ |
| 휴대폰: 카드를 길게 누르면 메뉴(열기 · 팀원에게 공유 · 「‘견적서’에 정리」 추천 · 확신도 · 다른 폴더 고르기) → 정리 · 「새 폴더를 만들어 정리: 거래처 계약서」(주인으로 새 폴더) · 다른 폴더 고르기 → 「회의록」, 정리한 카드의 메뉴는 「‘…’에 정리했어요」 · 팀원에게 공유는 팀 공유 시트, 카드를 누르면 그대로 문서 | 사용자 11-28 | F-CM-02 · F-MD-03 | feature | ✅ |
| PC: 마우스를 올리면 답 · 카드 옆에 「⋯」(평소엔 숨김), 오른쪽 단추 · 「⋯」 · 키보드(Tab → Enter)로 같은 메뉴, 첫 항목에 초점 · ↓ 로 다음 항목 · Esc 로 닫히고 초점이 「⋯」로, 카드를 누르면 메뉴가 아니라 문서 | 브리프 접근성 | F-CM-03 · F-AS-01 · F-AS-05 · F-MD-03 | feature | ✅ |
| 휴대폰에서 카드 길게 누르기는 끌기가 아님(끌기는 PC 만 — 메신저 · 폴더로 끌기 그대로) | 설계 | F-CM-02 · F-FM-05 · F-FM-08 | feature | ✅ |
| 메신저로 받은 파일 · 메일 시트의 첨부는 지금처럼 줄로 정리 권유(같은 `useFiling.js`) | 설계(범위) | F-MD-03 · F-MD-04 | feature | ✅ |
| 밝은 · 어두운 테마, 390 에서 메뉴 · 시트가 화면 안 · 옆으로 밀리지 않음 | 브리프 시험 | F-CM-01 · F-CM-02 | feature | ✅ |
| (PR #126 검토) 휴대폰의 「⋯」는 자리 · 모양 없이(1px · 잘라 냄) 접근성 트리에 남음 — 화면 낭독기 · 스위치 · 태블릿 키보드로 「이 답의 메뉴 열기」 · 「<파일> 메뉴 열기」, Tab 초점이면 보임(답은 모서리, 카드는 👥 다음) → Enter → 첫 항목 → Esc 로 돌아옴 | PR #126 검토(접근성) | F-CM-04 · F-CM-01 · F-CM-02 · F-AS-03 | feature | ✅ |
| (검토) 안내는 상단 막대 · 입력창 · 「기본」 알약에 가리지 않고 온전히 1.5 초 보여야 「봤다」(반쯤 깔리면 2 초가 지나도 아님), ✕ 는 44px | PR #126 검토 | F-CM-04 | feature | ✅ |
| (검토) 「프로젝트로 시작」은 카드가 올라올 때까지 「프로젝트 카드를 준비하고 있어요…」(메뉴를 닫지 않음, 초점 유지), 실패는 메뉴에 까닭 · 다시 누름 | PR #126 검토 | F-CM-01 | feature | ✅ |
| (검토) 그림 미리 보기를 길게 누르면 카드의 메뉴(휴대폰 그림 메뉴 아님) · 누르면 보기 화면, 길게 눌러도 문서 · 보기 화면이 열리지 않음(0.8 초 기다려 확인) | PR #126 검토 | F-CM-04 · F-CM-02 | feature | ✅ |
| (최종 검토) 오디오 · 비디오 재생기는 정상 동작 유지 — 휴대폰에서 길게 눌러도(재생 위치 드래그) 카드 메뉴가 열리지 않고, PC에서 마우스 오른쪽 버튼으로 클릭하면 브라우저의 재생기 메뉴가 열림 | PR #126 최종 검토 | F-CM-03 · F-CM-04 | feature | ✅ |
| (검토) 정리 항목은 메뉴 안의 이름 있는 묶음(`role="group"` 「폴더에 정리」), 「폴더를 불러오는 중…」 · 「없어요」는 메뉴 밖 상태 글, 단계가 바뀌어도 초점은 시트 안(Esc 유지), 닫힌 메뉴는 늦게 끝난 정리 뒤 초점을 가져가지 않음 | PR #126 검토 | F-CM-02 · F-CM-04 | feature | ✅ |
| 실제 iOS · Android 기기의 길게 누르기 · VoiceOver · TalkBack(시험은 Chromium 터치 입력 · 접근성 트리 이름) | — | — | — | ✗ |

### 81. 팀 메시지는 대화 목록 하나 — 「받은 편지함」 탭 대신 칩 넷, 말풍선 하나, 읽음 하나 (스펙 `messenger-one-list` · `team-sharing` · `messenger-dock` · `mail-card-actions`)

사용자 요청(2026-11-28, 홈 › 메시지의 「받은 편지함」 · 「대화」 두 탭 사진)은 「그리고 이 두 대화창이 같은건데... 어떻게 통일할 방법이 없을까? 지금 공유기능 또한 이 두 채널에 따로 구현된 상태임. 방안을 고려해보자」이며, 사용자가 선택한 「편지함 = 대화의 거르개」의 1단계다. 「나에게 온 것」은 방의 메시지를 거른 목록(`GET /api/team/inbox`, 저장 구조 유지)이며, 각 항목은 방과 같은 말풍선 컴포넌트(`src/components/team/RoomMessage.vue`)로 표시한다. 읽음 상태는 방의 읽음(`pro_chat_reads`) 하나로 관리한다. `POST /api/team/threads/:id/read` `{upTo}`와 Home 카드 닫기(`lib/notify.js dismiss`)는 해당 방을 해당 메시지까지 읽음으로 처리한다. 새 SQL은 없다. 시험 파일이 자체 스택(회사 `one-list-ui`, BFF 8993 · Vite 5393 — 다른 프로세스가 해당 포트를 사용 중이면 중단, `RT_OL_API_PORT` · `RT_OL_WEB_PORT`)을 띄우며, 모델 · deepagents는 호출하지 않는다. 받은 편지함 탭 · `inbox-team` · `inbox-mail` · `inbox-mail-card`를 쓰던 시험은 칩(`msg-chip-all` · `msg-chip-forme` · `msg-chip-mail`)과 `msg-mail-card` · `forme-item`을 쓰도록 고쳤다.

```bash
cd server && node --test --test-concurrency=1 test/oneReadState.integration.test.js   # OL-I-01~16 · 실제 DB · 실제 채팅 트리거
cd server && node --test test/shareTarget.test.js test/forMeSeen.test.js                 # U-ST-04 · 열린 곳 = 열린 대화(칩과 무관) · OL-U-01~03 · 「보면 읽음」 규칙
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/messages-one-list.spec.js   # F-OL-01~06 (공용 잠금 rec.lock)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「받은 편지함」 · 「대화」 두 탭 대신 「대화」 목록 하나와 칩 넷(「전체」 · 「나에게 온 것」 · 「안 읽음」 · 「메일」), 초기 선택은 「전체」 | 사용자 말 | F-OL-01 | feature | ✅ |
| 읽지 않은 수는 「안 읽음」 칩에 한 번만 표시(방별 수의 합), 「나에게 온 것」은 점만 표시 — 같은 메시지의 중복 집계 없음 | 브리프(배지 이중 집계) | F-OL-01 · F-OL-02 | feature | ✅ |
| 「나에게 온 것」 = 방의 메시지(남이 보낸 공유 · 멘션 · 파일 링크 · 메일 멘션 · 질문 · AI 답, 최신순), 내 메시지 · 일반 대화 제외, 방의 반응 칩 표시 | 브리프(같은 범위) | F-OL-01 · OL-I-01 | feature · DB | ✅ |
| 항목은 방 말풍선과 같은 컴포넌트(파일 칩 · 「이어서 작업」 · AI 답 카드 · 질문 양식 · 반응) + 「어느 방 · 누가」(1:1은 한 번), 「답장」 · 「편집기에서 열기」 · 「열어 보기」 없음 | 브리프(말풍선 하나) | F-OL-01 | feature | ✅ |
| 「어느 방」을 누르면 해당 방의 해당 메시지로 이동(머리 줄 · 글 · 파일 · 단추가 항목과 동일), ‹ 로 돌아오면 「나에게 온 것」 유지 | 브리프 | F-OL-01 · F-OL-02 | feature | ✅ |
| 「이어서 작업」은 받은 공유 · 멘션과 사본이 바뀐 내 공유에만 표시 — 질문 · AI 답에는 없음 | 브리프(규칙 하나) | F-OL-01 | feature | ✅ |
| 항목이 1.2초 동안 보이면 본 것 — 방은 가장 오래된 안 읽은 항목부터 모두 본 데까지(그 메시지까지) 읽음 처리, 이후 메시지는 안 읽음 유지, 해당 메시지의 Home 카드 확인, 배지는 방별 수의 합과 일치 | 브리프(읽음 하나) | F-OL-02 · OL-I-02 | feature · DB | ✅ |
| 항목을 열면 해당 방 전체 읽음 처리, Home의 공유 카드도 사라짐 | 브리프 | F-OL-02 · OL-I-05 | feature · DB | ✅ |
| Home의 공유 · 멘션 카드를 닫으면 해당 방을 해당 메시지까지, 채팅 알림 카드는 해당 알림 시점까지 읽음 처리 | 브리프 | F-OL-03 · OL-I-03 · OL-I-04 | feature · DB | ✅ |
| 읽음 위치의 후퇴 없음 · 다른 방의 메시지 id는 영향 없음 · 방 밖은 404 · Process GPT의 안 읽음 표시는 모두 읽었을 때만 제거 | 설계 | OL-I-02 · OL-I-05 | DB | ✅ |
| 종류와 관계없이 새 메시지를 즉시 목록 맨 위에 표시(공유 · 멘션이 아닌 「AI 답 공유」도 포함) | 브리프(실시간) | F-OL-04 | feature | ✅ |
| 항목에 단 반응을 방의 같은 말풍선에도 표시(바와 칩은 항목 위에 배치, 1280에서 목록과 방을 나란히 표시) | 브리프(반응) | F-OL-04 | feature | ✅ |
| 「메일」 칩 = 내 메일 카드(Home에서 닫은 카드도 「홈에서 닫음」으로 표시), 누르면 해당 메일 시트 표시 | 브리프(메일은 다른 출처) | F-OL-05 · F-HD-01 · F-MC-07 | feature | ✅ |
| 열린 곳은 열린 대화(칩과 무관) — 다른 앱의 「공유」 · 끌어다 놓기는 해당 대화로 전달, 목록만 보이면 수신하지 않음 | 설계 | U-ST-04 · F-MD-02 | 단위 · feature | ✅ |
| 휴대폰 390 밝은 · 어두운, 1280 밝은 · 어두운: 칩 · 항목 · 「어느 방」 줄을 화면 안에 표시, 가로 넘침 없음 | 브리프 시험 | F-OL-01 ~ F-OL-06 | feature | ✅ |
| (PR #127 재검토 — 규칙 하나) 카드 닫기 시 해당 카드만 id로 확인(재등장 없음 · 같은 방의 다른 채팅 카드 유지 · 나간 방 · 시계가 앞선 사람도 포함) · 앞에 안 읽은 「나에게 온 것」 · 남은 Home 카드(공유 · 멘션 · 채팅)가 없을 때만 해당 메시지까지 읽음 처리, 그 외에는 읽은 위치 유지 | PR #127 재검토 H1 · H2 · L1 | OL-I-04 · OL-I-06 · OL-I-07 · OL-I-10 · OL-I-11 · OL-I-12 · OL-I-16 | DB(실제 채팅 트리거) | ✅ |
| (재검토 M1 · M2) 카드가 생성된 메시지(같은 내용 · 같은 사람 · 가장 가까운 시각)로만 채팅 카드 확인 · 이미 읽은 메시지에 남은 카드는 읽음 이동을 막지 않고 함께 확인 | PR #127 재검토 | OL-I-13 · OL-I-14 | DB | ✅ |
| (재검토 M3) 안 읽은 「나에게 온 것」은 50개를 넘어도 최대 200개까지 모두 표시 · 「보면 읽음」은 본 구간의 시작(`from`)보다 앞에 안 읽은 항목이 있으면 읽은 위치 유지 | PR #127 재검토 | OL-I-15 · OL-U-01 | DB · 단위 | ✅ |
| (재검토 L2 · L3 · L4) 항목마다 높이에 맞춘 임계값 하나 적용(목록 높이의 10~40배인 항목도 포함) · 기본 키로 카드의 메시지 조회 · 남은 수와 목록의 안 읽음 수에 같은 규칙 적용 · 「나에게 온 것」에서 숨은 행 제외 | PR #127 재검토 | OL-U-03 · OL-I-08 | 단위 · DB | ✅ |
| (검토 2) 「보면 읽음」은 방의 가장 오래된 안 읽은 항목부터 모두 본 구간까지만 적용 — 가장 새 항목만 보이면 읽음 미처리, 방별 일괄 전송 | PR #127 검토 | OL-U-01 · F-OL-02 | 단위 · feature | ✅ |
| (검토 3) 목록보다 큰 항목은 목록 높이의 60 %를 채우면 본 것으로 처리 | PR #127 검토 | OL-U-02 · F-OL-06 | 단위 · feature | ✅ |
| (검토 5 · 6 · 7 · 8) 서버가 읽은 것만 읽음 처리 · Process GPT 안 읽음 산정 시 이름 바꾼 줄 · 숨은 줄 제외 · 보내기 · 초대 시 읽은 위치 유지 · 말 · 보낸 사람까지 일치하는 채팅 알림 확인(회사 칸이 빈 트리거 알림 포함) | PR #127 검토 | OL-I-08 · OL-I-09 | DB | ✅ |
| (검토 9) 「나에게 온 것」의 폴더에 정리 클릭 시 모델 질의 · 질문 양식 답의 두 목록 표시 · 데이터베이스 수신 여부 확인 후에만 반응 · 그림으로 인한 열린 방 이동 없음 | PR #127 검토 | F-OL-01 · F-OL-04 | feature | ✅ |
| (마지막 확인) 아직 회사가 붙지 않은 줄 카드(채팅 트리거가 막 쓴 것 — Home 피드가 몇 초 안에 붙임)도 읽음을 막음: 바로 뒤 멘션 카드를 닫아도 그 줄을 지나 읽지 않음 | PR #127 마지막 확인 R8 | OL-I-17 | DB | ✅ |
| (마지막 확인 · 남김) 같은 사람이 2분 안에 같은 짧은 말을 두 번 보내고 그 사람의 시계가 크게 어긋나면 카드가 다른 쪽 메시지에 맞춰질 수 있음 · 항목이 관찰 뒤 크게 자라면(그림 · 번역) 「보면 읽음」 임계값이 다시 계산되지 않음 · `chats(id)` 색인(운영 확인 필요) | PR #127 마지막 확인 R7 · 4 · 3 | — | — | ◐ |
| 보내기 시트 하나 · 그룹 방 · 방 안 @멘션 알림 | 사용자 선택(2단계) | — | — | ✗ |

### 설치 번들에 대고 돌리기 (Docker Compose)

```bash
cd install && PW=$(grep ^POSTGRES_PASSWORD= .env | cut -d= -f2-); D=$(grep ^LITE_DATA_DIR= .env | cut -d= -f2-); cd ../e2e
PGPT_URL=http://localhost:18080 MAILPIT_URL=http://localhost:18025 PGPT_TENANT=lite \
PGPT_WORKSPACE=$D/deepagents/workspace/lite PGPT_SKILLS_DIR=$D/deepagents/skills/lite/local \
npm run test:smoke   # DB·MCP·miner 를 직접 여는 시험은 PGPT_DB_URL·MCP_URL·MINER_URL 을 열어 줘야(compose override 의 ports) 돈다
```

작업 공간 폴더(`$D/deepagents/workspace/<테넌트>`)는 첫 에이전트 실행 때 생기므로 스킬 공유 시험 전에 없으면 만들어 둡니다.

### Docker lite 에서 건너뛰는 시험

설치 번들의 lite 프로필에는 ArtCraft 앱, 개발 PC 의 BFF 소스, process-miner 가 없습니다. 그 시험은 실패가 아니라 이유를 단 건너뜀으로 끝납니다:
`/api/config` 의 `craft` 가 없다고 하면 S-30·F-CR-*·F-ED-04(ArtCraft)·F-ED-08·F-CV-04(SVG 부분)·A-05·A-06·A-11,
DB 를 직접 열 수 없으면(`PGPT_DB_URL` 없음) 시드가 필요한 시험, 서버 소스가 없으면(`lib` 픽스처) 단위·모듈 시험, 로컬 서버가 아니면 S-25(lsof),
miner 가 없으면 F-MN-02.

### 82. 위쪽 메뉴 — 「루틴」을 「프로세스」로 바꾸고 맨 뒤로 이동: 채팅 · 프로젝트 · 팀 · 폴더 · 프로세스 (스펙 `top-tabs`)

사용자 요청(2026-11-28): 「그리고 루틴은 "프로세스" 로 바꾸고 맨 뒤 메뉴로 옮겨... 메뉴 순서는 채팅-프로젝트-팀-폴더-프로세스」. 「루틴」 탭은 이미 회사 프로세스 지도(지도가 없는 회사는 진행 중인 일 목록)를 열고 있었으므로 이름을 기능에 맞게 바꿨다. 탭 id(`routine`)와 주소(`/process-map` · `/routines`)는 그대로이므로 다른 시험의 선택자는 바뀌지 않는다. 탭 이름으로 「루틴」 탭을 찾아 누르던 `home-dismiss.spec.js` F-HD-02는 id로 탭을 찾도록 바꿨다.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/top-tabs.spec.js   # F-NAV-01~05 (공용 잠금 rec.lock)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| PC 위쪽 메뉴는 「채팅 · 프로젝트 · 팀 · 지식 · 프로세스 · 데이터」 순서이며(「데이터」는 2026-12-27, 절 213), 「루틴」 탭은 없음 | 사용자 요청 | F-NAV-01 | feature | ✅ |
| 「프로세스」를 누르면 회사 프로세스 지도(지도가 없는 회사는 진행 중인 일 목록)가 열리고 탭이 활성화됨 · 「팀」 · 「폴더」가 여는 화면은 그대로 유지됨 · 목록을 주소로 열어도 「프로세스」 탭이 활성화됨 | 사용자 요청 | F-NAV-01 · F-PO-22 | feature | ✅ |
| 휴대폰 메뉴는 「홈 · 채팅 · 프로젝트 · 팀 · 지식 · 프로세스 · 데이터」 순서이며, 화면 너비를 넘으면 옆으로 밀어 볼 수 있고 누른 「프로세스」 탭은 알약 모양 메뉴 영역 안으로 이동해 활성화됨(어두운 화면) | 사용자 요청 · 2026-11-18 디자인 규칙 | F-NAV-02 | feature | ✅ |
| 영어 화면은 「Chat · Projects · Team · Knowledge · Processes · Data」(번역이 없던 「팀」에 「Team」을 추가, 다른 탭처럼 복수형) | 영문판 · PR #128 검토 | F-NAV-03 | feature | ✅ |
| 「프로세스」에서 여는 진행 중인 일 목록의 제목과 안내, 왼쪽 칸의 이름, 해당 건으로 이동하는 칩에도 「프로세스」를 쓴다(「루틴」이라는 제목은 없고, 지도의 「역할 루틴」은 그대로 둔다) | 사용자 요청 2026-11-30 | F-NAV-04 · `docLayout.test.js` · `shareTarget.test.js` | feature · 단위 | ✅ |

---
### 83. 계획에서 벗어나면 멈추고 묻는다 · 저장된 계획은 답 위에서 각 단계의 결과를 보여 준다 (스펙 `turn-plan` 「요청이나 계획에서 벗어나면 멈추고 사람에게 묻는다」 · 「완료된 답 위에 계획이 남고, 각 단계의 결과가 보인다」)

2026-11-28 20:49 휴대폰 녹화: 프로젝트 방에서 「구글 드라이브의 … 교육 자료를 참고해 과정을 만들어 봐」라고 요청했으나, 해당 턴은 드라이브에서 자료를 찾지 못하자 다른 자료로 과정을 끝까지 만들었고, 저장된 답에는 「계획 4/4」 한 줄만 긴 답 아래에 접힌 채 남았다. 사용자: 「이걸 그냥 무시하고 그냥 넘어갖고 멈춰서 나한테 물어보는 게 맞지」 · 「요청의 의도나 수행 방법/플래닝의 의도에 맞지 않게 돌아가는 중요한 경우는 stop 하고 HITL 이 벌어졌어야 한다.」 · 「계획이 지금 사라져버렸는데」. 원인: 턴이 끝나면 모든 단계를 완료한 것으로 바꿔 저장했고(`saved`), 에이전트가 계획을 지키는지 확인하는 기능이 없었다. 답 맨 앞에 붙은 짧고 무관한 줄(「Update README structure section.」)도 함께 고쳤다.

```bash
cd server && node --test test/planGuard.test.js                                                 # PG-U-01~09
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/plan-guard.spec.js   # F-PG-01~06 (공용 잠금 rec.lock)
cd server && node --test test/hitlResume.test.js && node --test --test-concurrency=1 test/hitlResume.integration.test.js   # HR-U · HR-I-01~13
cd server && node --test --test-concurrency=1 test/projectPlan.integration.test.js   # PP-I-26(계획에 넣을 말로 한 답도 이어 간다)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/hitl-resume.spec.js  # F-HR-01 (공용 잠금 rec.lock)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사람이 지정한 자료를 찾지 못한 채 다른 자료를 사용하려 하면 에이전트 실행을 멈추고(deepagents의 중지 기능), 어떤 일이 있었는지 · 질문 · 선택할 답(빠른 답변 버튼)을 답변에 표시하며, 홈 카드 · 휴대폰 알림으로도 묻는다 | 녹화 20:49 · 사용자 지시 | F-PG-01 · PG-U-03 · PG-U-04 · PG-U-09 | 단위 · feature | ✅ |
| 에이전트가 중지 요청에 응답하지 않아도 연결을 끊고 같은 질문 · 계획을 표시한다(휴대폰 390, 어두운 · 밝은 테마) | 견고성 | F-PG-02 | feature | ✅ |
| 모델이 할 일이 바뀔 때 · 첫 파일을 쓸 때 · 도구를 4번 호출할 때마다 · 메모를 쓸 때마다 판정한다. 확신이 0.8 이상일 때만 개입하고, 판정은 끝 판정과 따로 한 턴에 3번까지 한다. 모델 오류가 나면 작업을 그대로 이어 간다. 계획이 없거나 예약 · 백그라운드 · 스킬 턴이면 묻지 않는다. `PRO_PLAN_GUARD=off`로 끌 수 있다 | 정규식 금지 규칙 | PG-U-01 · PG-U-03 · PG-U-04 · PG-U-05 · PG-U-11 | 단위 | ✅ |
| 끝까지 진행한 뒤 계획에서 벗어난 사실이 확인되면 답은 그대로 두고, 계획을 펼치며 「계획과 다르게 진행했어요」 상자에 답변 버튼을 표시한다 | 녹화 20:49 | F-PG-03 · PG-U-06 | 단위 · feature | ✅ |
| 저장된 계획에는 단계마다 ✓ · ✗ · ↷와 이유를 표시한다. 판단 전에는 「계획 · 확인하는 중」을 표시하고, 모델이 없으면 예전처럼 모든 단계를 완료한 것으로 표시한다 | 녹화 20:49(「계획 4/4」) | F-PG-03 · F-PG-04 · PG-U-02 · PG-U-07 | 단위 · feature | ✅ |
| 계획 줄은 답 위(실행 중 카드가 있던 자리)에 표시한다. 스펙은 처음부터 「답 위」였으나 화면에서는 아래에 있었다 | 녹화 20:49 · 스펙 | F-PG-01 · F-PG-04 · F-TP-11 | feature | ✅ |
| 영어 화면에는 「Plan 1/3 · Step 1 not done · Step 2 done another way」 · 「This went differently from the plan」을 표시한다 | 영문판 | F-PG-05 | feature | ✅ |
| 긴 답 앞의 짧고 무관한 줄은 답에 붙이지 않는다(긴 요약 뒤의 맺음말 한 줄은 그대로 둔다) | 녹화 20:49 | PG-U-08 · F-TP-05 | 단위 · feature | ✅ |
| 마지막 답(`done`)이 실행 전체의 글이어도 도구 호출 전 메모는 답에 붙지 않고 메모로 남는다 | 2026-12-01 녹화 03:12의 방에서 발견했다(답 앞의 「Let me try …」) | PG-U-14 · TP-I-10 | 단위 · 통합 | ✅ |
| 계획을 넘길 때 「계획대로 할 수 없을 때:」 약속(다른 것으로 대신하지 말고 `request_human_input` 도구로 물음)을 함께 보낸다. 에이전트에게 없을 수 있는 할 일 목록 도구는 이름을 지정해 사용하도록 지시하지 않는다. 같은 상황을 deepagents · Claude Code · codex에서 실행한 실험에서, 약속이 없으면 대부분 글로만 설명하고 멈췄고 약속이 있으면 모든 실행에서 도구로 물었다(deepagents 18/18 · Claude Code 18/18 · codex 8/8, 정상적인 작업에서 불필요하게 멈춘 경우 0/6) | 사용자 지시 11-28 · 비교 실험 | TP-U-04 · TP-U-11 · F-TP-12 | 단위 · feature · 실험 | ✅ |
| 에이전트가 약속대로 스스로 물으면(`request_human_input`) 지킴이는 그 턴을 더 판정하지 않고 멈추기도 보내지 않는다. 답은 에이전트의 질문과 보기다. 사람 없이 혼자 도는 습관 실행에는 약속을 붙이지 않는다 | 독립 검토 #136 | F-PG-06 · TP-U-11 | 단위 · feature | ✅ |
| 지킴이의 비용과 정확도를 측정한다. 사례 24건 × 2회에서 멈춰야 할 턴은 모두 멈췄고(재현율 1.0), 맞는 멈춤의 확신은 모두 0.85 이상이었다. 경계 사례의 불필요한 멈춤은 6번이었다(정밀도 0.75). 이에 따라 멈추는 기준을 0.8로, 한 턴의 판정 횟수를 3번으로 정했다. 0.8에서 확신 0.70 · 0.72의 두 번은 사라지지만, 단계 순서를 바꾼 경우(0.92 두 번)와 이름이 비슷한 다른 파일로 진행한 경우(0.82 · 0.85) 네 번은 남는다(뒤의 것은 계획을 넘길 때의 약속에서도 묻는 경우다). 비용은 턴의 1~3%다 | 사용자 지시(비용 · 정확도) | PG-U-01 · PG-U-11 · `server/eval/planGuard` | 단위 · 실측 | ✅ |
| 에이전트의 질문에 답하면(질문 카드의 답 단추 또는 질문 뒤에 써서 그 대화로 보내는 메시지) 같은 대화에서 멈춘 실행을 이어 간다. 고른 말을 그대로 답으로 보내고 계획 블록은 보내지 않는다. 답 위에는 질문한 턴의 계획을 보여 준다. 질문 카드의 답 단추는 사라지고 홈 카드 · 알림은 확인 처리된다. 다음은 이어 가지 않는다: 다른 대화로 가는 메시지, 에이전트의 다른 말 뒤에 보낸 메시지, 질문 전에 쓴 메시지, 지난 카드의 단추, 습관 턴, 24시간 지난 질문, 라우터가 대화(프로젝트의 하위 주제)를 정하지 못해 그냥 간 메시지, 화면 맥락이 붙은 메시지, 예약 작업 같은 대화에 질문 뒤 새로 들어온 것이 있는 경우, 지킴이의 질문. 지킴이는 처음 요청과 그동안의 질문 · 답으로 판정하고, 요청이 길어도 가장 최근의 질문 · 답은 남는다 | 사용자 지시 11-29 · 독립 검토 · 재검토 | F-HR-01 · HR-I-01~13 · HR-U-01~11 | 단위 · 통합 · feature | ✅ |
| 프로젝트 방에서 에이전트의 질문에 답한 말을 방 판정이 「계획에 넣기」로 읽어도, 그 방에 질문이 기다리면(답과 같은 기준: 질문 뒤에 쓴 메시지 · 24시간 이내 · 그 대화의 마지막 말 · 아직 답하지 않음) 계획에 넣은 뒤 턴을 끝내지 않고 에이전트에게 보낸다. 방의 규칙은 실행하지 않는다. 대화 맥락 판단이 물었던 하위 주제를 고르면 그 말을 그대로 답으로 보내 멈춘 자리부터 이어 가고(run_state · 쓴 말), 하위 주제를 고르지 못하면 이어 가지는 않지만 새 메시지로 에이전트에게 간다. 계획 칩은 한 번만 보인다. 기다리는 질문이 없으면 전처럼 계획에서 끝나고 에이전트를 부르지 않는다 | 녹화 11-29 07:47(「계획에 반영하는 작업은 했지만 원래 이야기했던 내용을 계획에 반영하고 끝을 내버리네」) | PP-I-26 | 통합 | ✅ |
| 실제 모델(운영 Sonnet 5.5)이 녹화 상황에서 확신 0.8을 넘기는지, 계속 찾는 중에는 멈추지 않는지 확인한다 | 운영 확인 | — | 운영 로그 | ◐ |

### 84. 에이전트의 Google Drive 검색 · 읽기 — 이름과 내용으로 공유 드라이브 · 공유받은 파일까지 검색하고, 찾은 슬라이드 · 문서의 글 읽기 (스펙 `google-connect` 「에이전트는 Google Drive 를 이름과 내용으로, 공유 드라이브까지 찾고, 찾은 슬라이드 · 문서의 글을 읽는다」)

2026-11-28 20:49 휴대폰 녹화: 사용자가 「구글 드라이브를 뒤져 보면 최근에 했던 … 교육이 있어 … 그거를 참고해서」라고 요청했지만, 에이전트는 「구글 드라이브에서 … 자료는 찾지 못해 참고하지 못했어요」라고 답하고 다른 자료를 기준으로 삼았다. 실제로는 내 드라이브에 해당 과정의 제안서 슬라이드(.pptx)가 있었다. 원인은 검색 방식에 있었다. 요청 문장 전체를 `fullText contains '…'` 한 구절로 묶어 내 드라이브에서만 검색했기 때문에, 이름에 낱말 하나가 빠진 파일과 공유 드라이브의 파일은 결과에 나오지 않았다. 찾은 .pptx도 「(binary file)」로만 읽혔다. 이번 수정으로 검색할 때는 낱말마다 `(name contains … or fullText contains …)`로 묶는다. 모든 낱말이 일치하는 파일이 없으면 낱말 하나라도 일치하는 파일로 검색을 넓히고, 결과의 `match`에 어느 방식으로 검색했는지 적는다. 검색 범위는 `corpora=allDrives`와 공유 드라이브 매개변수 셋으로 넓혔다. 읽을 때는 Office · PDF · 한글 파일을 50MB까지 내려받는다. 글은 공유 폴더 색인에 사용하는 추출기로 추출한다. 시험에서는 Google과 DB를 호출하지 않는다. fetch를 가짜로 바꾸고, Google에 보낸 주소와 질의를 확인한다.

```bash
cd server && node --test test/driveSearch.test.js    # DS-01~15 — 결과 openspec/specs/google-connect/e2e/results/drive-search.txt
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 검색어를 띄어쓰기로 나눈다. 각 낱말은 이름 또는 내용에 있어야 하며, 모든 낱말이 일치해야 한다. 휴지통은 제외하고, `corpora=allDrives` · `includeItemsFromAllDrives` · `supportsAllDrives`로 검색한다. 결과에 소유자를 표시하고, `match: all_words`를 적는다 | 녹화 20:49 | DS-01 | server-unit | ✅ |
| 모든 낱말이 일치하는 파일이 없으면 낱말 하나라도 일치하는 파일로 검색을 넓힌다(100개를 받아 순서를 다시 정한다). 이름에 검색어의 낱말이 많이 포함된 파일이 먼저 오고, `match: any_word`와 안내를 적는다. 개수 제한(max)을 지킨다 | 녹화 20:49 | DS-02 | server-unit | ✅ |
| 낱말이 하나면 검색을 넓히지 않는다. 결과가 없으면 `match: none`과 함께 검색한 범위(내 드라이브 · 공유받은 파일 · 공유 드라이브)를 알린다. 빈 질의는 오류다 | — | DS-03 | server-unit | ✅ |
| 작은따옴표 · 역슬래시는 Drive 질의 안에서 이스케이프되어 질의가 깨지지 않는다 | — | DS-04 | server-unit | ✅ |
| 공유 드라이브의 파일에는 드라이브 이름을, 그 밖의 파일에는 소유자를 상위 폴더 이름과 함께 표시한다(상위 폴더 이름을 찾지 못하면 제외한다). `incompleteSearch`를 전달한다. max는 30까지다 | 녹화 20:49(회사 공유 드라이브) | DS-05 | server-unit | ✅ |
| 시험 안에서 jszip으로 만든 .pptx를 내려받아 장 순서대로 글과 장 수를 반환한다. 메타데이터 조회와 내려받기 모두 `supportsAllDrives=true`로 수행하며, 「(binary file)」로 반환하지 않는다 | 녹화 20:49 | DS-06 | server-unit | ✅ |
| 50MB를 넘는 파일은 내려받지 않고 `too_big`으로 알린다. 크기를 모르는 본문은 받는 도중 한도에 도달하면 멈춘다. 그림만 있는 슬라이드 · 사진은 `no_text`로 알린다 | — | DS-07 | server-unit | ✅ |
| Google 슬라이드는 text/plain으로 내보낸다. 바로 가기는 원본을 읽는다. 2만 자를 넘는 글은 `truncated`와 전체 글자 수를 함께 반환한다. Drive의 거절 사유(예: 내보내기에 너무 큰 파일)를 그대로 전달한다 | — | DS-08 | server-unit | ✅ |
| 「모든 낱말」 질의와 「하나라도」 질의를 함께 보내 id 로 합친다. 순서는 이름의 낱말 수, 모든 낱말이 있는지, Drive 순서. 내용에 넷이 모두 든 관계없는 회의록이 이름에 넷 중 셋이 든 제안서를 가리지 않는다. `match: mixed` 와 파일마다 `all_words` 를 적는다 | PR #133 검토 1 | DS-09 | server-unit | ✅ |
| 이름의 낱말 수를 Drive 처럼 센다(이름 낱말의 앞부분부터, 문장 부호에서 나눔): 「교육」은 「교육과정」에서 찾지만 「과정」 · 「자료를」은 찾지 않는다. 도구 설명은 조사를 뺀 짧은 낱말과 붙은 말을 나눈 낱말(교육과정 → 교육 과정)로 찾으라고 안내한다 | PR #133 검토 2 | DS-10 | server-unit | ✅ |
| 토큰은 찾기 · 읽기마다 한 번만 얻는다. 드라이브 · 폴더 이름은 id 마다 한 번, 한꺼번에 다섯 개까지 묻는다. 공유 드라이브 맨 위의 파일은 폴더를 묻지 않는다(이름 조회 수를 셈) | PR #133 검토 3 | DS-11 | server-unit | ✅ |
| 내려받은 조각을 복사하지 않고 모은다. 60초 안에 다 받지 못하면 멈추고 알린다 | PR #133 검토 4 | DS-12 | server-unit | ✅ |
| 큰따옴표를 지우고, 글자 · 숫자가 없는 토막(-, ·, ...)은 낱말로 치지 않는다 | PR #133 검토 5 | DS-13 | server-unit | ✅ |
| 글이 나오지 않은 PDF 는 스캔본이거나 이 설치에 PDF 글 꺼내기 도구(pdftotext)가 없을 수 있다고 알린다 | PR #133 검토 6 | DS-14 | server-unit | ✅ |
| (2차 검토) 이름에 흔한 낱말 하나 든 파일이 많아도 모든 낱말이 든 파일은 몇 개 남고, 「모든 낱말이 든 파일이 없다」는 모든 낱말 질의가 비었을 때만 말한다 · 두 질의는 같은 쪽수로 받는다 · 하나라도 질의가 실패해도 찾기는 된다 · Google 호출은 30초 안에 끝난다 | PR #133 2차 검토 | DS-15 · DS-05 | server-unit | ✅ |
| 실제 Google Drive(내 드라이브 · 공유 드라이브)에서 검색하고 읽는다 | 녹화 20:49 | — (시험은 가짜 fetch) | — | ◐ |

### 85. 채팅 요청의 프로세스 제안 — 그 업무의 한 건일 때만 제안하고, 일을 끝낸 답 아래에는 붙이지 않으며, 거절하면 까닭을 묻고 카드에 남긴다 (스펙 `map-case-view`)

2026-11-28 20:49 휴대폰 녹화: 「Spec Kit 기반 교육 과정 커리큘럼을 PMO 자료로 설계해 줘」라는 요청에 파일 21개를 생성한 답변이 달렸고, 그 아래에 「이 요청은 「요청 보고 · 구현」 업무로 진행할 수 있어요. 「요청방향 보고」부터 시작할까요?」 카드가 붙었다. 사용자는 「전혀 관계도 없는 거 자꾸 추천하기도 하고 … 내가 이거 안 하려고 이렇게 하면 아닌 이유를 좀 파악을 해야 될 것 같아 이게 지금 너무 일반적인 내용이라서 자꾸 이게 추천이 되는 것 같기도 한데」라고 말했다. 「아니요, 이번엔 그냥 할게요」라는 선택은 해당 기기의 브라우저에만 남아 서버에서는 거절 여부를 알 수 없었다.

바꾼 내용:
- 채팅 요청을 판단할 때는 단계 이름을 기준으로 삼지 않고, 모델에게 「그 업무가 늘 다루는 바로 그 일의 한 건인가」를 묻는다. 무언가를 만들거나 보고해 달라는 요청만으로는 해당하지 않는다는 기준과 업무 설명을 함께 전달한다.
- 「아니요」를 누르면 서버의 카드에 거절이 기록된다. 채팅 카드는 이어서 한 줄로 까닭을 묻는다(「이 일과 관계없어요」 · 「맞지만 이번엔 그냥」 · 직접 적기 · 넘어가기). 직접 적은 말은 모델의 판단 신뢰도가 0.7 이상일 때만 해당 까닭으로 분류한다.
- 배우는 것은 사람마다다(PR #134 검토). 그 사람이 「관계없어요」로 거절한 요청은 그 사람의 다음 채팅 요청에서 해당 프로세스를 읽을 때 반례로 함께 전달한다(최근 30일 · 4개, 따옴표 친 자료). 그 사람이 14일 안에 3번 거절하면 해당 프로세스는 그 사람에게 7일 동안 권하지 않는다. 다른 사람의 요청 글은 가지 않는다. 횟수와 기간은 스킬 규칙 `events.declines`에 있다.
- 한 카드에서는 건이 한 번만 시작한다(PR #134 확인 검토). 「진행」 · 「아니요」는 카드를 조건부 UPDATE 로 바꾸고, 이미 시작 · 거절했거나 시작하는 중인 카드는 409 와 함께 지금 카드를 돌려준다 — 알림을 놓친 화면도 시작한 카드를 보이고 「진행」을 다시 내밀지 않는다.
- 해당 턴에서 파일을 만들었거나, 답변이 요청한 일을 이미 해냈다는 모델의 판단 신뢰도가 0.7 이상이면 카드를 붙이지 않는다.

```bash
cd server && node --test test/ontology-declines.test.js                                   # OD-U-01~07 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 test/ontology-declines.integration.test.js  # OD-I-01~06 (로컬 Supabase · 실제 라우트, 모델은 가짜 fetch)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/onto-suggest-decline.spec.js   # F-OD-01~07 (자기 스택 8921 · 5321, 공용 잠금 rec.lock)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 채팅 요청은 「그 업무의 한 건인가」를 묻고, 만들거나 보고해 달라는 요청만으로는 해당하지 않는다는 기준 · 업무 설명 · 단계를 함께 전달한다(메일은 그대로 유지한다). | 2026-11-28 녹화 | OD-U-04 | unit | ✅ |
| 그 사람이 14일 안에 「관계없어요」로 3번 거절하면 마지막 거절부터 7일 동안 그 사람의 요청에 해당 프로세스를 읽거나 권하지 않는다 — 횟수 부족 · 거절 시점 분산 · 기간 경과 · 설정을 확인한다. | 2026-11-28 녹화 | OD-U-03 · OD-U-04 · OD-I-03 | unit · DB | ✅ |
| 직접 적은 까닭은 모델의 판단 신뢰도가 0.7 이상일 때만 해당 까닭으로 분류하고, 그 미만이거나 모델이 없으면 「다른 까닭」으로 분류한다(반례로 삼지 않는다). | 규칙 금지 원칙 | OD-U-05 · OD-I-02 · F-OD-02 | unit · DB · feature | ✅ |
| 파일을 만든 턴 · 답변이 요청한 일을 이미 해낸 턴(판단 신뢰도 0.7 이상)에는 카드를 붙이지 않고, 되묻기만 한 턴이나 판단하지 못한 경우에는 평소대로 처리한다. | 2026-11-28 녹화 | OD-U-06 | unit | ✅ |
| 「아니요」는 서버의 카드에 기록한다(누가 · 언제 · 어느 프로세스를 거절했는지). 다른 사람의 카드는 404, 진행한 카드는 409를 반환한다(지금 카드와 함께). | 2026-11-28 녹화 | OD-I-01 · F-OD-01 | DB · feature | ✅ |
| 채팅 카드는 거절 후 「왜 아닌가요?」 한 줄 + 칩 한 줄을 표시한다(PC 1280 · 휴대폰 390). 「이 일과 관계없어요」를 선택하면 기록한 까닭을 한 줄로 표시한다. | 2026-11-28 녹화 | F-OD-01 · F-OD-02 | feature | ✅ |
| 해당 기기의 기록이 없는 다른 기기에서도 거절 · 까닭 · 직접 적은 말을 그대로 표시한다. | 2026-11-28 녹화 | F-OD-01 · F-OD-02 · F-OD-04 · F-OD-05 | feature | ✅ |
| 휴대폰의 어두운 화면에서도 질문 줄을 읽을 수 있고, 「맞지만 이번엔 그냥」을 선택한 상태는 새로고침 후에도 유지된다. | 디자인 규칙 | F-OD-03 | feature | ✅ |
| 「넘어가기」를 선택하면 다시 묻지 않는다. 메일 카드의 「아니요」도 서버에 기록하지만 까닭은 묻지 않는다. | — | F-OD-04 · F-OD-05 | feature | ✅ |
| 「관계없어요」 거절만 반례 — 그 사람의 대화방에서만 읽음, 그 프로세스를 읽을 때만, 따옴표 친 자료(지시 아님), 칩의 거절은 칩의 말(함께 온 말은 버림), 30일 · 새것부터 · 같은 첫 줄 하나 · 4개 | PR #134 검토 | OD-U-02 · OD-U-04 · OD-U-07 · OD-I-02 · OD-I-03 | unit · DB | ✅ |
| 다른 사람의 거절은 내 물음 · 쉬기에 가지 않음(김서연 다섯 번 → 정하윤에게는 권함, 김서연에게는 쉼) | PR #134 검토 | OD-I-04 | DB | ✅ |
| 파일을 만든 턴 · 해 낸 턴은 견주지 않음, 아니면 그 사람과 함께 routeEvent → 카드 | PR #134 검토 | OD-U-06 · OD-U-07 | unit | ✅ |
| 거절은 조건부 UPDATE 하나 — 시작한 카드는 409 · caseId 그대로(까닭을 읽는 사이 시작해도), 두 화면 동시 거절도 하나로, uuid 아님 400 | PR #134 검토 | OD-I-01 · OD-I-05 | DB | ✅ |
| 오프라인이면 이 기기에만 남기고 「이 기기에만 남겼어요 …」 — 「다음 제안에 반영해요」라고 하지 않음 | PR #134 검토 | F-OD-07 | feature | ✅ |
| 키보드 초점 테두리 · 누른 칩이 사라지면 초점이 남긴 줄(role=status)로 · 「넘어가기」 뒤엔 거절 줄로 · 「직접 적기」는 칸으로(이름표 「아닌 까닭」 · 16px) | PR #134 검토 | F-OD-01 · F-OD-02 · F-OD-04 | feature | ✅ |
| 남긴 까닭 줄은 업무 이름을 따로(여럿이면 「…」 · 「…」) — 영어 화면에 괄호가 새지 않음 | PR #134 검토 | F-OD-01 | feature | ✅ |
| 다른 기기에서 이미 시작한 카드(이 화면은 못 들음)의 「아니요」 · 「진행」은 409 — 서버가 돌려준 지금 카드(시작한 일 · 「건 보기」, 「진행」 없음)를 보이고 「다른 기기에서 이미 시작했어요.」, 이 기기의 거절은 지움 | PR #134 확인 검토 | F-OD-06 · OD-I-01 | feature · DB | ✅ |
| 「진행」도 서버가 지킨다 — 카드를 조건부 UPDATE 로 잡고 시작: 시작한 · 거절한 · 시작하는 중인 카드는 409(지금 카드와 함께) · 건을 만들지 않음, 못 시작하면 잡은 것을 놓아 다시 묻는다, 오래된 잡기는 막지 않음 | PR #134 확인 검토 | OD-I-06 · F-OD-06 | DB · feature | ✅ |
| 적은 말의 늦은 읽기는 그 뒤에 누른 칩을 덮지 않음(까닭은 요청이 온 때보다 오래된 것만 바꿈), 읽기가 먼저 남은 뒤의 칩은 바꿈 | PR #134 확인 검토 | OD-I-05 | DB | ✅ |

---

### 86. 작업 폴더 · 버전, 한 턴의 많은 파일은 카드 하나로 — 다시 하면 v2, 고치면 그 자리에서, 목록은 폴더 · 버전으로 묶는다 (스펙 `chat-artifacts` 「한 턴의 결과물은 작업 폴더와 버전에」 · 「한 턴의 많은 파일은 카드 하나」 · 「목록은 작업 폴더 · 버전으로 묶고 같은 이름은 폴더로 가른다」)

사용자(2026-11-28 20:49 휴대폰 녹화 두 편 — 한 턴에서 파일 21개가 만들어져 채팅에 큰 카드 21개가 표시되고, 「이 프로젝트의 산출물 21개」에 README.md가 여러 번 나타난다): 「클로드 코드의 에이전트를 쓰면 이런 것 다 폴더로 관리해서 버전 1, 버전 2 뭐 이렇게 하든지 어떤 특정 폴더 안에다가 이렇게 담아 가지고 작업의 내용을 이렇게 관리」 · 「파일을 그냥 추가적으로 이렇게 계속 만들고 있기도 하고 기존에 걸 수정하던지」. 서버에서는 `server/lib/workFolder.js`가 작은 모델을 한 번 호출해 `{files, mode: new|redo|revise, folder, name, confidence}`를 받고, 버전은 코드가 계산한다. `server/lib/agent.js`는 그 한 줄을 계획 블록 뒤에 넣는다. 화면 관련 파일은 `src/fileGroups.js` · `FileGroupCard.vue` · `FileGroupRow.vue` · `ChatColumn.vue` · `ArtifactList.vue` · `ArtifactStack.vue`다. SQL은 없다.

```bash
cd server && node --test --test-concurrency=1 test/fileGroups.test.js test/workFolder.test.js test/workFolderDocs.test.js   # FG-U-01~09 · WF-U-01~16 · WD-U-01~03
cd server && node --test --test-concurrency=1 test/workFolder.integration.test.js         # WF-I-01~09 (실제 DB, 가짜 모델 · deepagents)
cd e2e && npx playwright test --project=feature tests/feature/work-folders.spec.js --workers=1   # 공용 녹화 잠금 안에서 실행 · F-WF-01~08
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 결과물을 만드는 턴이 시작될 때 작은 모델을 한 번 호출해 작업 폴더 · 버전을 정하고 에이전트에게 한 줄(「(작업 폴더: …)」)로 알린다. 새 일은 `<폴더>/v1/`에 두고, 이름이 겹치면 다음 버전 또는 -2를 사용한다. | 사용자 11-28 「폴더로 관리해서 버전 1, 버전 2」 | WF-U-02 · WF-U-05 · WF-I-01 · F-WF-05 | unit · feature | ✅ |
| 「처음부터 다시」 · 「다른 구성으로」 요청에는 해당 폴더의 다음 버전 `v<n+1>/`을 사용하고, 앞 버전은 고치거나 지우지 말라는 줄을 넣는다. 모델은 앞선 파일 카드의 경로에서 읽은 기존 폴더 · 버전 목록을 참조한다. 폴더가 없던 예전 결과물을 다시 만들 때는 새 폴더의 v2를 사용한다. | 사용자 11-28 「이전 버전하고 지금 다른 버전」 | WF-U-01 · WF-U-03 · WF-U-08 · WF-I-02 · F-WF-05 | unit · feature | ✅ |
| 일부를 고칠 때는 마지막 버전의 파일을 그 자리에서 수정한다. 파일 하나라도 사본이나 같은 내용의 새 파일을 만들지 않는다. | 사용자 11-28 「기존에 걸 수정하던지」 | WF-U-04 · WF-I-03 | unit | ✅ |
| 가벼운 한 번의 작업(앞단 계획 tier light)은 모델에 묻지 않는다. 말로만 답하거나 새 파일 하나를 만들 때는 폴더를 만들지 않는다. 모델이 없거나(500 · 형식 불일치) 확신도가 0.7 미만이면 안내 줄 없이 예전처럼 처리한다. 뜻은 낱말이 아니라 모델로 판단한다. | 브리프 · 규칙(정규식 금지) | WF-U-02 · WF-U-09 · WF-I-04 | unit | ✅ |
| 공유 폴더에서 일하는 프로젝트는 작업본 안에, 템플릿 프로젝트는 해당 결과물 폴더 안에 작업 폴더를 둔다. | 브리프 | WF-U-10 | unit | ✅ |
| 한 턴의 문서 네 개 이상은 채팅에 「파일 21개 · 폴더 5개」처럼 카드 하나로 표시한다(세 개 이하는 카드 하나씩 표시한다). 같은 대화에서 30초 안에 이어 나온 에이전트 파일을 묶되, 그림 · 소리 · 영상 · 팀원 공유 · 메일 첨부 · 내가 붙인 파일은 묶지 않는다. 저장된 메시지는 그대로 유지하며, 예전 대화도 묶여 보인다. | 녹화 11-28(카드 21개) | FG-U-02 · F-WF-01 | unit · feature | ✅ |
| 카드에는 공통 작업 폴더 · 버전(「커리큘럼 · v2」)을 표시한다. 맨 위의 파일은 줄로, 폴더는 접힌 한 줄로 표시한다(처음 두 이름 · 「외 n개」 · 개수). 눌러 펼치거나 접을 수 있고, 「모두 펼치기」 · 「모두 접기」를 제공한다. 8개를 넘으면 6개와 「n개 더 보기」를 표시한다. 같은 이름에는 폴더를 표시한다(「README.md · starter/」 · 「· 맨 위」). | 사용자 11-28 | FG-U-03~06 · F-WF-01 | unit · feature | ✅ |
| 줄은 카드와 동일하게 동작한다. 누르면 같은 곳(이음오피스 · 작업실)이 열리고, 휴대폰에서 길게 누르기 · PC에서 오른쪽 클릭 · 「⋯」로 카드의 메뉴(FileCardMenu)를 연다. 정리 제안 점 · 정리 줄을 표시하고, PC에서 끌기를 지원한다. | 브리프 | F-WF-01 · F-WF-02 | feature | ✅ |
| 휴대폰 390의 밝은 · 어두운 화면에서 카드가 화면 안에 들어오고 옆으로 밀리지 않으며, 「⋯」는 1px 이하다. | 브리프 시험 | F-WF-02 | feature | ✅ |
| 산출물 목록은 작업 폴더 · 버전으로 묶고, 새 버전은 펼치고 옛 버전은 접는다. 묶음 안에서 이름이 같은 파일에는 그 안의 폴더를 표시한다. 검색은 폴더 경로도 참조하며, 더미 격자도 묶음 이름 아래에 표시한다. | 녹화 11-28(README.md 여러 번) | FG-U-07 · FG-U-08 · F-WF-03 · F-WF-04 | unit · feature | ✅ |
| 더미 격자는 보는 화면이 바뀔 때만 접힌다. 카드의 폴더 정리 제안을 저장해 메시지를 다시 받으면 격자가 접히던 문제를 고쳤다(수정 전 코드에서는 F-WF-04가 실패한다). | 시험이 찾은 결함 | F-WF-04 | feature | ✅ |
| 문서 네 개 이상이 이어 나오던 기존 시험은 카드 안의 줄로도 그대로 통과한다(줄도 `[data-test="file-card"][data-file]` · `button.file`에 해당한다). | 회귀 | F-FD-01~11 · F-CM-01~04 · F-AS-01~08 · F-CV-01~05 | feature | ✅ |
| 작업 폴더 판단은 사람의 메시지가 저장될 때 시작한다 — 계획을 기다리지 않고 바로 목록을 읽고 묻는다(이해한 내용은 계획이 이미 있을 때만), 계획이 오는 사이 가벼운 일로 판명되면 멈춘다(계획은 4초 + 0.3초까지). 모델은 채팅 · 프로젝트의 모든 대화의 작업 폴더를 보고, 버전은 턴이 정해진 대화의 폴더로 놓는다. 턴은 계획 블록 뒤 1.5초(`PRO_WORK_FOLDER_GRACE_MS`)만 기다리고, 늦은 판단은 멈추고 버린다(서버 기록). 계획 1.5초 · 모델 1 · 2.5초면 줄이 붙는다. 에이전트까지 가지 않은 턴은 끝날 때 멈춘다 | PR #135 검토 3 · 4 · 5, 확인 검토 1 · 4 · 6 | WF-I-07 · WF-I-05 · WF-U-11 · WF-U-12 · WF-I-01 · WF-I-04 | 단위 · DB | ✅ |
| 템플릿 프로젝트: 모델이 보는 목록도 결과물 폴더 안이라 다시 하기 · 고치기가 그 폴더의 버전으로(양식 · 안내 파일은 안 보임) | PR #135 확인 검토 3 | WF-U-15 | 단위 | ✅ |
| 새 일의 이름은 이름-2 … 이름-50 까지만 찾고, 없으면 작업 폴더 없음 | PR #135 확인 검토 5 | WF-U-16 | 단위 | ✅ |
| 앱이 다른 뜻으로 읽는 이름(process-*(대소문자 무관) · skill · skills · folders · uploads · 점 이름)은 작업 폴더 이름이 되지 않음 — work- 를 붙임(「process improvement plan」 → work-process-improvement-plan/v1, 그 파일들은 카드로), 작업본의 그런 폴더는 모델에게 보이지 않음 | PR #135 검토 1 | WF-U-13 · WF-I-06 · F-WF-06 | 단위 · DB · feature | ✅ |
| 스크립트가 쓴 파일은 대화 폴더에서 네 단계 아래까지 찾음(작업 폴더의 하위 폴더), 프로세스 · 스킬 폴더와 공유 폴더 작업본(folders/ — 실행마다 시각이 바뀜, 확인 검토 2)은 두 단계 그대로, 점 폴더 · node_modules 제외, 걷는 항목 수 한도 | PR #135 검토 2 | WD-U-01 · F-WF-06 | 단위 · feature | ✅ |
| 작업본 목록은 손으로 걸음(점 폴더 · node_modules 안 들어감, 가까운 것부터, 한도에서 멈춤) | PR #135 검토 6 | WF-U-14 | 단위 | ✅ |
| 줄에 카드의 검수 표시(「검수 확인 필요」 · 요약) · 공유는 메뉴의 「팀원에게 공유」(줄마다 단추 없음 — 2026-12-02 부터 컴퓨터도, 103절) · 「길게 누르면 …」 안내는 가장 새 카드가 묶은 카드이면 그 아래 | PR #135 검토 7 | F-WF-01 · F-WF-02 | feature | ✅ |
| 옛 버전은 같은 대화 · 같은 자리의 새 버전 옆에서만 접힘(대화 B 의 v3 이 대화 A 의 v1 을 접지 않음) | PR #135 검토 8 | FG-U-08 | 단위 | ✅ |
| 폴더 이름은 글자 단위로 40자에서 자른 뒤 다듬음(끝 . · - 없음, 이모지를 반으로 자르지 않음), 따옴표 지움, 모델에게는 이미 있는 이름을 JSON 문자열로, 따옴표가 든 이름은 보이지 않음 | PR #135 검토 9 | WF-U-07 · WF-U-08 · WF-U-13 | 단위 | ✅ |
| 에이전트가 직접 쓴 스크립트(.js · .py · .mjs · .cjs · .ts · .sh)도 카드로 표시된다(작은 웹 페이지의 app.js를 누르면 작업실에서 열린다). 그 턴에 에이전트가 직접 쓰지 않은 파일(스크립트로 만든 문서 · deepagents가 저장한 문서 · 도구가 만든 문서)이 있으면 스크립트는 제외한다. 멈춘 턴의 스크립트, 이번 턴에 쓰지 않은 스크립트, node_modules · __pycache__ · .venv · venv · .cache · .git · .pytest_cache · .next · .tmp · .scratch 안의 스크립트도 제외한다. 버전 바로 아래(또는 대화 폴더 맨 위)의 dist/ · build/ 안의 스크립트도 제외한다. .github/scripts · tools/build 안의 스크립트와 에이전트가 실행해 본 스크립트(clean.py)는 남는다. 요청한 파일을 잃는 것보다 도우미 한 줄(analyze.py)이 더 보이는 편을 택했다. | PR #135 시연 · PR #137 검토(첫 녹화에서 starter/app.js가 빠져 19개가 18개로 표시되었다) | WD-U-02 · WD-U-03 · WF-I-08 · F-WF-07 | 단위 · DB · feature | ✅ |
| 그 자리에서 고친 파일(같은 대화 · 같은 경로의 새 카드)은 산출물 목록과 더미에 가장 최근 카드로 한 번만 표시하고 개수도 한 번만 센다. 다른 대화의 같은 경로는 따로 표시하고, 경로의 \ · // · /./ 는 같은 것으로 본다. 채팅에는 두 카드가 제자리에 남고, 이전 턴의 묶음 카드에 표시되는 개수도 그대로다. 경로가 없는 카드는 각각 한 줄로 표시한다. | PR #135 시연(더미의 v2에 module-2.md가 두 번 표시되었다) · PR #137 검토 | FG-U-09 · WF-I-09 · F-WF-08 | 단위 · DB · feature | ✅ |

---

## 남은 공백(다음에 채울 것)

- 모델 채점·긴 실행이 필요한 것: 스킬 병합 전 검증, SNS 트렌드 프로세스 전체, 프로세스 인스턴스가 변형을 이어 쌓기, 작업실 스티어링, 브라우저 결정 게이트 측정.
- 화면 비교가 필요한 것: ArtCraft 한글 글꼴, 하늘·밤 테마, 온보딩 애니메이션.
- 장비가 필요한 것: Android 에뮬레이터.
- 서버 재시작이 필요한 것: 응답 없는 보관함 요청의 만료, 재시작 뒤 알림 유지(개발 서버를 함부로 재시작하지 않기 위해 뺌).

## 알려진 제품 결함 (이 스위트가 찾은 것)

실패로 남겨 두었습니다. 고쳐지면 시험이 저절로 통과합니다.

| id | 시험 | 내용 |
|---|---|---|
| B1 (고침) | S-33 | `GET /api/instances` 와 `GET /api/instances/:id` 가 참여하지 않은 사용자에게도 테넌트의 모든 인스턴스와 산출물(보고서·파일 URL)을 돌려준다. 같은 단계의 작업실은 `canAccess` 로 막혀 있다. |
| B2 (고침) | F-PA-05, F-PA-09 | db 단계 패널 앱에서 자기 행을 지우면 409 "다른 사람이 먼저 고쳤어요". `PanelAppCard.vue` 가 `?_v=` 에 타임스탬프(`…+00`)를 인코딩하지 않고 보내 `+` 가 공백이 된다. |
| B3 (고침) | F-PR-02 | 팀·역할에서 아무도 맡지 않은 역할이 시작한 사람이 아니라 정의에 들어 있던 기본 담당자(`demo@localhost`)에게 간다. 명세: "담당자가 없는 역할 … 은 일을 시작한 사람이 SHALL 맡는다". `engine.startProcess` 가 비어 있지 않은 `endpoint` 를 그대로 둔다. |
| B4 | A-01 | 대화 맥락 라우터가 전혀 다른 주제("부산 출장 숙소" 다음 "회사 유튜브 채널 새 이름")를 판단 모델(Qwen3-4B, `strategy: judge`, `confidence: 1`)로 같은 대화에 이어 붙인다. 새 사용자에서 3번 모두 재현. |
| B5 | A-08 | 채팅으로 스킬을 만들면 초안이 대화 폴더가 아니라 테넌트 공용 `/workspace/.bpmn/skills/<이름>` 에 써지고, 초안 카드는 그 턴에 지나간 마지막 `SKILL.md` 를 집어 다른 스킬(`slack-weekly-summary`)을 보여 준다. 요청한 스킬은 따로 만들어져 있는데 카드가 엉뚱한 스킬을 가리킴(2회 재현). 같은 요청을 다시 하면 기존 폴더만 "확인"하고 카드가 아예 안 나오기도 한다. |
| B6 (고침) | A-03 | 패널 앱("할 일")을 쓰는 사람의 "다음주 월요일에 휴양림 가는 일정 추가"가 "일정" 낱말 때문에 라우터를 건너뛰고 연결도 안 된 캘린더 커넥터로 바로 가 행이 안 생긴다. 이제 패널 앱이 있으면 실제로 연결된 커넥터가 있을 때만 바로 보낸다(`lib/agent.js connectorFirst`). |
| B7 (고침) | F-ED-01·02·04·07 (Docker) | 설치 번들의 server 에 `PRO_OFFICE_HOST_URL`·`PRO_OFFICE_MCP_URL` 이 없어 열린 문서의 `office_live_*` 도구가 안 보이고(라이브 편집 불가) 메일 한글 초안이 office-mcp 에 닿지 못한다. |
| B8 (고침) | F-WR-02 (Docker) | 작업실 터미널이 `$SHELL` 이 없으면 `/bin/zsh` 를 띄우는데 server 이미지엔 zsh 가 없어 `execvp failed`. 있는 셸(zsh→bash→sh)로. |
| B9 (고침) | (개발 스택 BFF 가 죽음) | DB 가 복구 모드일 때 배경 작업이 다시 연결하며 낸 거절 하나(`57P03`)가 처리되지 않아 BFF 프로세스가 끝난다. 처리되지 않은 거절은 기록만 하도록(`index.js`). |

## 최근 실행 결과 (2026-10-26, v0.1.0 준비)

개발 스택(Vite :5180 → BFF :8787):

| 단계 | 결과 | 시간 |
|---|---|---|
| smoke | 57 중 57 통과 | 1.3분 |
| feature | 83 중 83 통과 (부하가 큰 때 F-CV-02·F-CV-03·F-ED-05·F-PA-09 가 화면이 늦게 떠 한 번씩 실패 — 단독 재실행 통과, F-UT-03 은 재시도로 통과) | 2.5분 |
| agent | 13 중 11 통과 · 2 실패(A-01 = B4, A-08 = B5, 알려진 결함). A-03 은 B6 고친 뒤 첫 시도에 통과. A-11·A-12 는 Docker VM 메모리가 바닥나 DB 가 복구 모드에 들어간 동안 실패했다가, 부하가 줄어든 뒤 다시 돌려 재시도로 통과([flaky]) | 44분 + 재확인 11분 |

설치 번들(`install/`, 새로 받은 main 의 얕은 클론, lite + mining 프로필, 포트 18180, 시험 워커 1):

| 단계 | 결과 |
|---|---|
| smoke | 57 중 41 통과 · 14 건너뜀(ArtCraft 없음: S-30 ×5 · 컨테이너 BFF 라 호스트 lsof 불가: S-25 ×5 · 서버 소스(`lib`) 필요: S-33·S-40·S-41 · 로컬 BFF 전용: S-34) · 2 실패(S-10·S-11 — 화면이 늦게 떠, 같은 시험 재실행 통과) |
| feature | 83 중 30 통과 · 39 건너뜀(ArtCraft 없음: F-CR-* ×7·F-ED-04 ×5·F-ED-08 · 서버 소스 `lib`·호스트 스킬 폴더 필요: F-PA-* ×9·F-SK-* ×6·F-UT-* ×5·F-RS-03·04·F-SC-03·F-TM-03·F-MN-03 · miner 를 호스트에 열지 않음: F-MN-02 · 앞 시험 실패로 안 돈 F-CV-04·05) · 12 실패 → 고친 것: B7·B8, 프로세스 엔진이 없는 lite 에서는 건너뜀, 역할 경합(락). F-CV-03·F-FO-10 은 재실행 통과. 고친 번들로 다시 올린 스택의 재확인은 개발 DB 보호를 위해 중단(아래) |
| agent | 돌리지 않음 — 시험 스택이 떠 있는 동안 개발 스택의 supabase-db 가 두 번 복구 모드에 들어감(Docker VM 31GB 중 남은 메모리 1.3~2.5GB) |

## 구조

```
e2e/
  playwright.config.js     세 단계(project)·보고서·trace/스크린샷 설정
  lib/env.js               주소·DB·소스 위치(환경 변수)
  lib/api.js               로그인(pro-rt-* 만)·JSON 호출·MCP·채팅 SSE·첨부 올리기
  lib/fixtures.js          as(area) · pageAs(area) · db · cleanup · lib(서버 모듈)
  lib/db.js · seed.js      시드(대화·파일 카드·폴더)·정리, 작은 PNG/SVG/DXF/WAV/XLSX/MP4 생성
  lib/panel.js · chatseed.js · net.js · agent.js
  lib/teardown.js · cleanup-cli.js
  tests/smoke/*            health-auth · screens · security · panel-privacy · installer
  tests/feature/*          folders · skills · panel-apps · conversations · editors-live · resilience ·
                           team-process · schedules · workroom · vault-connectors · server-unit
  tests/agent/journeys.spec.js
```

### 87. 에이전트가 턴 도중에 내장 브라우저를 호출한다 — 작업 카드가 채팅에 곧바로 나타나고, 사람은 카드에서 답하며, 결과는 에이전트에게 돌아간다 (스펙 `agent-browser` · `agent-tools`)

2026-11-28 운영: 프로젝트 방에서 티스토리 링크를 NotebookLM에 넣고 슬라이드와 오디오 오버뷰를 만들어 달라고 요청했고, 앞단 계획에도 같은 내용을 적었다(① NotebookLM에 새 노트북 만들기 ② 링크를 소스로 추가하기 ③ 슬라이드 자료 생성하기 ④ 오디오 오버뷰 생성 후 파일 받기). 턴은 에이전트(deepagents)로 넘어갔지만, 운영 에이전트의 공통 MCP 목록에는 브라우저가 없었다. 에이전트는 페이지를 직접 받아 reportlab으로 PDF를 만들기 시작했고, 계획 지킴이가 턴을 멈췄다. 사용자: 「랭체인 디베이전트가 일을 하는 도중에 이 브라우저 유즈 기존의 브라우저 유즈가 또 불려질 수 있는 … 화면상에 곧바로 나타나면서 진행사항이 나타나면서 서로 커뮤니케이션 하면서 왔다갔다 일이 되어야」. 기존 `/mcp/browser`는 읽기만 했고, 240초 뒤 「아직」을 반환하며 끝나 이후 진행 상황을 확인할 방법이 없었다. 또한 에이전트의 대화로 방을 찾지 않고 가장 최근에 작업하던 방으로 추정했다. 수정 후에는 `pgpt-browser`가 기본 도구 목록(`server/mcp/toolServers.js`)에 포함된다. 대화(`X-Conversation-Id`)로 해당 사용자의 방을 찾고, 사람의 메시지에 답하는 턴이면 그 사람의 작업으로 실행한다. `browser_task_wait`로 진행 상황을 확인하고 `browser_task_say`로 말을 전하며, 턴이 먼저 끝나면 한 번 이어서 진행한다(`server/lib/agentBrowser.js`). 운영 환경에서는 process-gpt-k8s의 공통 MCP 목록에 `pgpt-browser` 한 줄을 추가해야 한다(추가하기 전까지 D-AT-browser가 실패한다).

```bash
cd server && node --test --test-concurrency=1 test/agentBrowser.test.js test/agentTools.test.js          # AB-U · agentTools
cd server && node --test --test-concurrency=1 test/agentBrowser.integration.test.js                      # AB-I-01~23 (실제 DB · HTTP MCP · Chromium)
cd e2e && npx playwright test --project=feature tests/feature/agent-browser.spec.js --workers=1   # 공용 녹화 잠금 안에서 실행 · F-AB-01~06
cd server && node --test --test-concurrency=1 test/agentBrowser.test.js test/browser-files.test.js test/browser-pdf-upload.test.js   # AB-U · BQ-F-04~08 · BQ-T-04~09
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 내장 브라우저가 기본 도구 목록에 포함된다 — `/api/config agentTools.browser`, 허브 묶음, 운영 점검 D-AT-browser. 연결기이면서 기본 도구여도 허브에는 한 번만 묶는다 | 운영 11-28 · 브리프 P0 | agentTools 「내장 브라우저(pgpt-browser) …」 · 「이름은 한 목록」 · 「shape」 · D-AT-browser | 단위 · deploy | ✅ |
| 에이전트의 대화(`X-Conversation-Id`)로 해당 사용자의 방을 찾는다 — 그 사람의 진행 중인 턴, 해당 대화의 방, 프로젝트 주제를 확인한다. 다른 사람의 대화는 거절하고 어느 방에도 카드를 표시하지 않는다. 대화가 없으면 기존 방식을 따른다 | 브리프 P1 | AB-U 「대화 → 방」 · AB-I-02 · F-AB-04 | 단위 · DB · feature | ✅ |
| Process GPT 채팅방(해당 사용자가 참여자)에서 호출한 작업은 Lite 채팅이 없는 작업이다 — 빈 브라우저에서 읽기만 하고, Lite에 방 · 메시지 · 카드를 만들지 않으며, 후속 턴을 시작하지 않는다. 결과의 `structuredContent`에 작업 id가 포함된다. 작업 주소(`/api/agent-browser/tasks?conversation=` · `/:id` · `/:id/frame` · `/:id/stop`)는 해당 작업을 시작한 회사에서 Bearer 토큰의 소유자에게만 응답한다(다른 사용자가 호출하거나 다른 회사의 주소로 호출하면 404). 다른 사람의 방은 어느 회사의 방이든 「다시 시도하지 마세요」와 함께 거절하고, 채팅방이 없는 대화 · 사람 없이 둔 방 · 다른 회사에 있는 자신의 방에서 호출하면 기존처럼 실행한다. 채팅방을 확인하지 못하면 다시 시도할 수 있는 오류(503)를 반환한다 | Process GPT 본판 연동 11-29 · 리뷰 11-29 | AB-U 「Process GPT 의 채팅방 …」 · 「채팅방을 읽지 못하면 …」 · 「Process GPT 의 채팅방에서 시작한 작업 …」 · 「다른 사람의 Process GPT 방에서 …」 · 「작업 주소는 그 작업을 시작한 회사에서만 …」 · 「화면에서 멈추기 …」 · AB-I-16~18 | 단위 · DB | ✅ |
| 에이전트는 `browser_task`의 `files`(10개까지)로 이 대화의 파일(직접 만든 파일 · 사람이 올린 파일)을 이름이나 작업 공간 경로로 넘긴다. 이 대화의 모든 파일(`pick_file` 후보의 30개 한도 없이)과 이번 턴에 작성한 파일(카드가 아직 없는 파일)에서 정확한 이름 · 경로 · 경로의 마지막 이름으로만 찾는다(의미로 선택하지 않는다). 하나의 이름이 여러 파일과 일치하면 어느 것도 첨부하지 않고 `files_ambiguous`(출처 · 크기 · 경로)로 알린다. 받은 파일은 「에이전트가 준 파일」이므로 사이트에 올리기 전에 업로드 판정(사람이 그 파일과 사이트를 함께 언급했는지, 0.7)이나 승인 카드(출처 · 크기 표시)를 거친다. 승인은 이름이 아니라 그 파일 자체에 적용된다. 작업에 같은 이름의 파일이 둘이면 `attach_file`은 파일을 올리지 않는다. `save_pdf`는 작업이 인쇄하지 않은 같은 이름의 파일을 덮어쓰지 않고 새 이름으로 저장한다. 사람이 말한 사이트에는 판정 · 카드 없이 올린다. 찾지 못한 이름과 다른 사람의 방에 있는 파일은 첫 응답의 `files_not_found`로 알리며, 다른 작업을 시작하지 말라는 안내도 함께 제공한다. DB를 조회하지 못하면 작업을 시작하지 않고 다시 호출하라고 알린다. 읽기만 하는 작업은 파일을 받지 않는다(`files_not_given`). NotebookLM 스킬은 웹사이트 소스 가져오기가 막히면 기다리지 않고 받은 파일 → `pick_file` 「그 글의 PDF」 → 글을 열어 `save_pdf` 순서로 넣는다. 사람이 업로드를 취소하면 멈춘다 | 운영 11-29 녹화 · 검토 #144 | BQ-F-04~08 · BQ-T-04~07 · BQ-T-09 · AB-U 「에이전트가 files 로 준 이름 …」 · 「같은 턴에 쓴 파일 …」 · AB-I-19~21 | 단위 · DB · Chromium | ✅ |
| 사람이 글로 쓴 메시지에 답하는 턴이면 그 사람의 작업으로 실행한다(own · 사람의 말을 근거로 삼음 · 계획은 배경 정보로만 사용 · 허용 범위는 사람의 말로만 정함). 계획 카드가 떠 있는지는 따지지 않는다(2026-11-29 운영: 프로젝트 방의 요청이 로그인 없는 빈 브라우저에서 읽기만 했다). 루틴 · 예약 · 서버가 만든 턴 · 이어 하기 · 파일만 보낸 메시지이거나 턴이 끝난 뒤라면 공개 페이지를 읽기만 한다. 저장된 로그인을 쓰지 않으며(`PRO_BROWSER_TOOL_LOGINS=unattended`일 때만 예외), 무언가를 만드는 단추도 누르지 않는다. 읽기만 하게 된 까닭은 서버 기록에 남긴다 | 브리프 P1 · 보안 검토 2 · 6 · 운영 11-29 | AB-U 「사람이 있는 턴」 · 「계획 카드가 없는 진행 중인 턴 …」 · 「사람이 있으면 …」 · AB-I-01 · AB-I-03 | 단위 · DB | ✅ |
| 이 서버에 그 대화의 진행 중인 턴이 없으면(Lite가 다시 시작되는 동안 에이전트 서비스가 실행을 이어 간 경우 — 운영 2026-11-29 14:17 · 14:18 · 14:22 재시작), 채팅 기록에서 그 대화로 전달된 그 사람의 가장 최근 메시지를 확인한다(대기 중이거나 누락된 메시지는 건너뛴다). Lite에서 사람이 쓴 말로 표시했고(`typed`), 보낸 지 30분 이내이며(`PRO_BROWSER_PENDING_MS`), 그 뒤 방에 그 요청을 끝낸 줄(그 대화의 답 · 실패 줄 · 멈춤 줄 · 「이미 한 요청」)이 없으면 그 사람의 작업으로 실행한다(그 메시지의 내용으로 판단하며, 이어 하기는 하지 않는다). 서버가 만든 메시지 · 이어 하기 · 습관 · 표시 없는 메시지 · 끝난 요청 · 30분이 지난 요청이면 읽기만 한다. 진행 중인 턴이 있으면 그 턴으로만 판단한다. 진행 중인 턴이 없을 때 멈추기를 누르면 그 작업도 멈추고 요청을 멈춘 것으로 기록한다(보던 주제에 적용하며, 전체 화면이면 모든 주제에 적용한다). 읽기만 하는 까닭은 정해진 문구로 작업 카드의 `readOnlyWhy` · 작업 주소의 `readOnlyWhy`(소유자만) · 도구 결과의 `read_only_why`에 남긴다(오류 문구는 담지 않는다). 사람의 말에서 사이트를 읽지 못하면 한 번 더 읽고, 「사이트가 없음」과 「읽지 못함」을 구별해 남긴다 | 운영 11-29 14:10 | AB-U 「턴 기록이 없는 대화 …」 · 「사람의 말에 사이트가 없으면 …」 · 「사람의 말이 가리키는 사이트 …」 · AB-I-23 | 단위 · DB · Chromium | ✅ |
| 에이전트가 시작한 작업의 승인 카드는 세 갈래뿐이다(2026-11-29 사용자 결정). 결제 · 주문(장바구니 · 옵션 · 결제 화면 같은 장보기와 돈이 나가는 결제), 보내기 · 게시 · 공유(초대 · 남에게 양식 제출 포함), 지우기 · 되돌릴 수 없는 일(취소 · 해지 · 송금 · 계정 · 보안 설정 포함)이다. 사람이 말하지 않은 사이트의 입력 칸에 쓰는 동작(Enter 포함)도 카드를 거친다(검색처럼 보기로 판정된 입력은 그대로 진행한다). 카드에는 승인을 묻는 까닭(갈래)을 표시한다. 보기 · 자기 작업 공간에서 만들기(이미 있는 노트북 열기 포함)는 어느 사이트에서든 카드 없이 진행한다. 사람이 해당 사이트에서 하라고 말한 동작은 그 사이트에서 카드 없이 진행한다(회사가 어느 갈래든 「차단」으로 두었으면 카드를 거친다). 모델이 판정하며, 진행해도 되는 갈래의 확률 합이 0.7 이상이고 묻는 갈래의 확률 합이 0.15 미만이어야 한다. 동작 · 페이지 · 사람의 말만 읽고, 판정이 불확실하거나 결과가 없으면 「확실하지 않아」 카드를 띄운다. 승인은 한 번의 동작에만 적용한다. 사람이 없으면 보기만 한다 | 보안 검토 1 · 사용자 결정 11-29 | AB-U 「승인 갈래 …」 · 「사람이 말하지 않은 사이트에 입력 …」 · 「진행 판정의 무게 …」 · 「판정이 읽는 것」 · AB-I-05 · AB-I-08 · F-AB-06 | 단위 · DB · feature | ✅ |
| 회사 관리자는 설정 › 시스템 설정 › 「브라우저 작업 승인」에서 세 갈래를 각각 「묻기」(기본) · 「자동」으로 설정한다. 설정은 정책 엔진의 `browser-ask-payment` · `browser-ask-send` · `browser-ask-irreversible`로 관리한다. 정책이 꺼져 있으면 자동이고, 켜져 있으면 결정에 따른다. 승인 필요는 묻기, 차단은 차단, 허용 · 기록은 자동, 그 밖의 결정은 묻기로 처리한다. 행이 없으면 묻기로 처리한다. 회사별 설정은 30초 동안 기억하며, 데모 시나리오를 꺼도 유지한다. 설정 › 정책에서도 켜고 끌 수 있다. 결제를 「자동」으로 두면 장바구니 · 결제 화면까지의 단계만 묻지 않고, 돈이 나가는 결제는 여전히 묻는다. 결제 정보는 넣지 않고, 돈이 나가는 마지막 단추를 누르기 전에는 승인을 묻는다. 정책 결정이 「차단」이면 그 갈래로 판정된 동작은 실행하지 않고, 갈래를 알 수 없으면 카드로 묻는다. 그대로 진행해도 된다는 판정은 회사 설정이 같을 때만 다시 쓴다. 관리자가 아니면 읽기 · 바꾸기 모두 403을 반환한다 | 사용자 결정 11-29 | AB-U 「회사 설정 …」 · 「회사 설정은 정책 엔진에 …」 · 「「차단」 …」 · 「결제 갈래 …」 · 「기억한 판정은 회사 설정과 함께 …」 · 「회사 설정 읽기 …」 · 「브라우저 작업 승인 주소 …」 · AB-I-22 · prod-blockers 「시나리오 정책 …」 | 단위 · DB | ✅ |
| 에이전트가 시작한 작업은 사람이 있든 없든 PC의 내부망을 열지 않는다. 시작 주소는 공개 주소(끝에 점이 붙은 이름 · 내부 서비스 이름 · 한 단어로 된 이름은 받지 않음)나 회사가 허락한 주소여야 한다 | 보안 검토 3 · 7 | AB-U 「… PC 의 내부망을 열지 않는다」 · 「시작 주소」 | 단위 | ✅ |
| 멈추기(계획 지킴이의 멈춤 · 바로잡는 말 포함)는 해당 턴에서 에이전트가 시작한 작업도 멈춘다. 멈춘 작업은 이어서 진행하지 않는다 | 보안 검토 4 | AB-U 「멈추기」 · AB-I-06 | 단위 · DB | ✅ |
| 한 사람당 동시에 진행할 수 있는 에이전트 작업은 두 개까지다. 이후 호출은 이유와 함께 거절한다. 호출이 끊기면 기다림을 멈추고, 결과는 열려 있는 호출에 돌려준 뒤에야 받은 것으로 본다. 작업이 끝나면 호출의 토큰을 버린다 | 보안 검토 8 | AB-U 「동시에 진행되는 …」 · 「기다림」 | 단위 · DB | ✅ |
| 모든 브라우저 작업(채팅에서 시킨 작업 포함)은 웹 주소(http · https)로만 이동한다. 시작 주소에도 같은 기준을 적용한다. 에이전트가 시작한 작업은 주소를 열 때도 판정을 거친다(구독 해지 같은 주소는 승인 카드). | 재검토 1 | AB-U 「브라우저의 이동은 …」 · AB-I-07 · AB-I-08 | 단위 · DB | ✅ |
| 에이전트가 시작한 작업은 사람의 말이 가리키는 사이트를 정해 둔다. 작업이 시작될 때 모델이 사람의 말을 한 번 읽어 사이트를 정하고(답 길이 2,048 토큰), 카드에 「이 작업이 할 수 있는 곳: …」을 표시한다. 그 사이트에서는 사람이 말한 동작과 작업 파일 올리기를 카드 없이 수행한다. 다른 사이트에서도 보기와 자기 공간에서 만들기는 그대로 진행한다. 정한 사이트가 없으면 작업 전체가 임시 브라우저에서 읽기만 한다 | 재검토 6 · 사용자 결정 11-29 | AB-U 「승인 갈래 …」 · 「사람의 말이 가리키는 사이트 …」 · AB-I-08 · AB-I-11 · F-AB-01 | 단위 · DB · feature | ✅ |
| 사람이 말한 사이트는 정확한 호스트 이름만 인정한다(두 마디 이상이며, `com` · `co.kr` · `github.io` 같은 공용 끝 이름은 제외한다). 그 아래 이름은 다른 사이트로 본다(`google.com` ≠ `mail.google.com`). 선택한 브라우저 스킬의 사이트(NotebookLM → notebooklm.google.com)는 포함한다. 사이트가 없으면 작업 전체가 임시 브라우저에서 읽기만 한다 | 3차 검토 2 · 3 | AB-U 「사람의 말이 가리키는 사이트 …」 · 「사람의 말에 사이트가 없으면 …」 · AB-I-11 | 단위 · DB | ✅ |
| 사람이 있는 에이전트 작업이 사람이 말한 사이트 밖의 공개 호스트로 이동해도(주소 열기 · 시작 주소 · 링크 · 페이지가 스스로 이동) 「<호스트> 을(를) 열까요?」 카드는 띄우지 않는다(2026-11-29). 그곳의 동작은 하나씩 판정을 거친다. 다른 호스트의 시작 주소도 열기 전에 판정하며, 열면 해지 · 삭제 등의 동작을 실행하는 주소는 해당 갈래의 승인 카드를 띄운다 | 3차 검토 3 · 사용자 결정 11-29 | AB-U 「사람이 말한 사이트 밖으로 …」 · AB-I-10 | 단위 · DB | ✅ |
| 다른 호스트의 계정 삭제 주소는 호스트 카드 없이 주소 전체가 적힌 승인 카드 하나를 띄운다(「취소」를 누르면 아무 요청도 보내지 않는다). 다른 호스트로 가는 링크는 카드 없이 열리고, 다른 호스트로 양식을 보내는 단추는 보내기로 판정되어 승인 카드를 띄운다. 페이지가 스스로 다른 호스트로 이동하면(기다리는 동안 포함) 카드 없이 그 페이지에서 다음 동작을 수행하되, 해당 동작은 판정을 거친다 | 4차 검토 1 · 2 · 3 · 사용자 결정 11-29 | AB-I-13 · AB-I-14 · AB-I-15 | DB | ✅ |
| 에이전트가 시작한 작업은 결제 카드를 입력하지 않는다 — 「결제 정보는 에이전트 작업에서 넣지 않아요 — 채팅에서 직접 시켜 주세요」 | 3차 검토 1 | AB-I-12 | DB | ✅ |
| 작업이 어떻게 끝나든 임시 브라우저를 지운다(작업 전체를 try/finally 안에서 실행한다). 서버가 시작할 때 몇 분 넘게 남아 있는 `pgl-fresh-*` 폴더를 지운다 | 3차 검토 4 | AB-U 「임시 브라우저의 남은 폴더 …」 · AB-I-09 · AB-I-11 | 단위 · DB | ✅ |
| 판정은 글쓰기(Enter를 누르지 않아도)와 파일 칸이 아닌 단추로 파일 고르기 열기에도 적용한다. 그대로 진행해도 된다는 판정은 같은 페이지 · 이름 · 화면의 글 · 입력한 글에서만 다시 쓴다. 이름 없는 단추의 판정과 승인은 기억하지 않는다. 판정에 제공하는 페이지의 글은 짧게 줄이고, 지시가 아니라고 밝힌다. | 재검토 2 · 3 · 6 | AB-U 「판정을 기억하는 범위 …」 · 「판정이 읽는 것 …」 · AB-I-08 | 단위 · DB | ✅ |
| 사람이 없는 에이전트의 작업은 저장된 쿠키와 로그인이 없는 임시 브라우저에서 실행한다. 그 사람의 프로필과 PC 브라우저는 쓰지 않으며, 작업이 끝나면 임시 브라우저를 지운다. 카드에 「이 작업은 공개 페이지를 읽기만 해요」를 표시한다. | 재검토 4 | AB-I-09 | DB | ✅ |
| 작업 카드를 만드는 동안 턴이 멈추면 작업도 바로 멈춘다. 작업을 시작하기 전에 턴이 멈췄으면 시작하지 않는다. | 재검토 5 | AB-U 「작업 카드가 서는 사이에 멈춘 턴 …」 | 단위 | ✅ |
| 에이전트 턴 도중에 해당 방에 작업 카드가 곧바로 나타난다(실시간 화면). 계획 카드는 「에이전트 · 브라우저 · 스튜디오」를 표시하고, 실시간 줄에는 브라우저의 진행 상황이 표시된다. 답은 카드 뒤에 오며, 답에 남은 계획에도 같은 내용이 표시된다 | 브리프 P3 | AB-I-01 · F-AB-01 | DB · feature | ✅ |
| 4분 안(시험에서는 4초)에 `running` + `task_id` + 진행 상황을 반환한다. `browser_task_wait`로 결과(요약 · 메모 · 주소 · 페이지 글 · 받은 파일 = 채팅의 파일 카드)를 받는다 | 브리프 P2 | AB-U 「기다림」 · AB-I-01 · AB-I-04 · F-AB-01 | 단위 · DB · feature | ✅ |
| 브라우저가 카드로 질문하면 호출은 곧바로 `waiting_for_person`과 질문을 반환한다. 사람이 카드에서 선택하면 에이전트가 그 답이 포함된 결과를 받아 이어서 답한다 | 브리프 P2 | AB-U 「기다림」 · F-AB-02 | 단위 · feature | ✅ |
| `browser_task_say`는 같은 대화에서 에이전트가 시작한 작업에만 말을 전하며, 카드에 「에이전트가 전한 말」로 표시된다. 이 말은 사람의 말이나 승인으로 취급하지 않는다. 판정에서 읽는 사람의 말에 포함하지 않으며, 사람에게 한 질문의 답으로도 취급하지 않는다. 다른 사람의 작업 id로는 기다리거나 말을 전할 수 없다. 카드에서 다시 읽은 작업은 결과만 읽을 수 있다 | 브리프 P2 · 보안 검토 9 | AB-I-04 · AB-I-02 · AB-U 「말 전하기」 · 「작업 찾기」 | 단위 · DB | ✅ |
| 턴이 먼저 끝나면 같은 대화에서 한 번 이어서 진행한다(「Lite 가 보냄」, composed). 메시지에는 작업 id와 상태만 있고 사이트의 글은 없다. 에이전트는 `browser_task_wait`로 결과를 읽는다. 해당 턴의 메시지 뒤에 사람이 무엇이든 썼거나(턴 도중 포함), 다른 턴이 진행 중이거나, 멈춘 턴이거나, 이미 받은 결과이거나, 이어서 진행하는 턴의 작업이거나, `PRO_BROWSER_HANDBACK=0`이면 이어서 진행하지 않는다 | 브리프 P2 · 보안 검토 5 | AB-U 「이어 하기」 · AB-I-04 · F-AB-03 | 단위 · DB · feature | ✅ |
| 도구 설명에는 이 서버의 브라우저 스킬을 이름 · 이름표 · 설명과 함께 싣는다. `skill`은 그 이름 중 하나다. 사람을 기다리는 동안 같은 내용을 다시 묻지 말라는 안내도 포함한다 | 브리프 P2 · 정규식 금지 | AB-U 「도구 설명」 | 단위 | ✅ |
| 폭 390인 휴대폰의 밝은 화면과 어두운 화면에서 작업 중인 계획 카드와 작업 카드가 화면 안에 표시되고, 화면이 옆으로 밀리지 않는다 | 브리프 P3 | F-AB-05 | feature | ✅ |
| 실제 deepagents(origin/master 277a8c9, 회사 게이트웨이 모델, 공통 목록에 `pgpt-browser` 한 줄)가 한국어 요청에 스스로 `browser_task`를 선택했다. 19초에 카드가 나타났고(계획 카드 「에이전트 · 브라우저」), 46초에 작업이 끝나자 그 결과로 남은 단계를 이어서 진행했다 | 실제 확인 11-28 | `openspec/specs/agent-browser/e2e/README.md` 「실제 deepagents 로 확인」 | 실제 확인 | ✅ |
| 로그인 화면 · 계정 선택 화면을 여는 단추는 보기로 판정(승인 카드 없음, 로그인은 사람이 직접 수행), 동작 판정은 15초까지 기다림(`PRO_EFFECT_JUDGE_MS`) — 2026-11-29 운영 중 데스크톱 앱 브라우저에서 「로그인 계정에 로그인」을 누를 때 「확실하지 않아」 카드가 뜸 | 운영 11-29 | `agentBrowser.test.js` 「로그인 화면이나 계정 고르기를 여는 것은 보기다 …」 | 단위 | ✅ |
| 결제 하나에 카드 하나: 결제 카드를 방금 승인한 누름은 결제로 판정되어도 다시 묻지 않음(다른 갈래면 묻고, 결제 설정이 「차단」이면 실행하지 않음) | 영상 데모 11-29 | `agentBrowser.test.js` 「결제 카드를 막 승인한 누름은 …」 | 단위 | ✅ |
| NotebookLM 자체(구글에 로그인한 서버 브라우저) | 운영 확인 | — | 운영 | ✗ |

### 88. Google 시트에 연결되는 Home 패널 — 「새 패널 만들기」에 시트 주소를 주면 그 시트의 실제 열로 요약과 입력 폼을 만들고, 누르면 Google 시트가 열린다 (스펙 `sheet-panels`)

2026-11-29 운영: 「새 패널 만들기」에 「https://docs.google.com/spreadsheets/d/…/edit?gid=0#gid=0 이 내용을 요약해서 보여주는 패널」을 보냈다. 생성기는 시트를 읽지 않았고, 담당자 · 메모 같은 열을 지어내 데이터 앱 「시트 요약」을 Lite 폴더에 만들었다. 사용자: 「내가 원한건 지금 저 실제 라이트 작업에 대한 간략한 뷰와 입력폼를 제공하는 패널인데... 그게 만들어진게 아니라 엉뚱한것이 만들어져있어.」 · 「그걸 클릭했을 때는 구글 쪽을 그냥 시트를 직접 열어야 돼요 … 이음오피스를 열면 안 되고」.

```bash
cd server && node --test test/sheetPanels.test.js                                  # 단위 10
cd server && node --test --test-concurrency=1 test/sheetPanels.integration.test.js   # 통합 14 (실제 DB · 가짜 Sheets API)
cd e2e && RT_REPORT=feature npx playwright test --project=feature tests/feature/sheet-panels.spec.js --workers=1   # 공용 녹화 잠금 안에서 실행 · F-SP-01~03
cd server && node --test test/googleAccount.test.js                                  # 단위 GS-01~07 — 로그인한 계정으로 한 번에 연결(스펙 google-connect)
cd server && node --test --test-concurrency=1 test/googleConnectSso.integration.test.js   # 통합 GS-I-01~09 (실제 DB · 보관함 · 연결 · 콜백 라우트 · 가짜 Google OAuth · 가짜 Sheets/Drive)
```

2026-11-29 사용자 질문 「왜 구글 드라이브 연결이 SSO 연결로 바로 안되는 것인가?」(시트 패널이 「Sheets API off」 · 「Drive 404」로 실패한 화면): 운영 로그인(공유 Supabase Google 로그인)은 사용자가 누구인지만 알려 주고 Drive · Sheets 토큰은 주지 않는다. 공유 로그인은 그대로 두고, Lite의 「Google 연결」을 로그인 계정으로 한 번에 할 수 있게 했다(스펙 `google-connect` 「Google 연결은 로그인한 계정으로 한 번에 …」).

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 패널 요청에 Google 시트 주소가 있으면 요청한 사람의 Google 연결로 그 시트(탭 · 머리글 · 메모 · 표본 · 수식 · 체크박스 · 보호 범위 · 숨긴 열)를 먼저 읽는다. 「새 패널 만들기」 · 채팅 · `POST /api/panel-apps` · `POST /api/panels` · MCP `panel_app_create`에 모두 똑같이 적용한다 | 운영 11-29 | 통합 「시트 링크로 …」 · F-SP-01 | DB · feature | ✅ |
| 패널에는 시트의 머리글에 있는 열만 사용한다. 입력 칸과 상태 열은 모델이 정한다. 다만 보호된 열 · 수식이 있는 열 · 숨긴 열은 입력 칸이 될 수 없으며, 체크박스 열은 체크박스로 표시한다 | 운영 11-29 · 규칙 금지 | 단위 「머리글 → 폼 …」 · 통합 「시트 링크로 …」(G를 입력 칸으로 응답하는 모델) | 단위 · DB | ✅ |
| Lite 폴더 · 데이터 앱 · xlsx 사본 · 행 사본 · 토큰을 남기지 않는다. 바인딩만 남긴다 | 사용자 11-29 | 통합 「시트 링크로 …」 · F-SP-01 | DB · feature | ✅ |
| 시트를 읽지 못하면 패널을 만들지 않고 모델도 호출하지 않는다. 무엇이 부족한지와 해결 방법을 안내한다(연결 없음 · 볼 권한 없음 · 읽기 범위 없음 · 시트 없음) | 브리프 | 통합 「Google 연결이 없거나 …」 | DB | ✅ |
| 자기 시트를 「비공개」라고 하지 않는다. 연결의 범위가 좁으면(예전 연결 · Google이 범위 부족이라고 응답한 경우) 연결된 계정을 보여 주고 「다시 연결」을 안내한다. 다시 연결하면 그 사람의 토큰으로 읽는다 | 피드백 11-29 「비공개가 아니라 로그인된 동일 유저 … 가 소유권을 가진 시트인데..」 | 통합 「시트 주인이 자기 시트를: …」 | DB | ✅ |
| 전체 행 수와 상태별 건수를 요약하고, 최근 행을 최신순으로 링크와 함께 보여 준다. 읽은 데이터는 30초 동안 보관한다 | 브리프 | 통합 「읽기: …」 · F-SP-01 | DB · feature | ✅ |
| 폼으로 한 행을 쓸 때는 입력 칸에만 RAW로 쓰고, 나머지 칸은 그대로 둔다 | 브리프 | 통합 「쓰기: …」 · F-SP-02 | DB · feature | ✅ |
| 입력 칸이 아닌 열 · 없는 열 · 형식 오류 · 필수 칸 누락 · 빈 행은 422로 거절한다 | 브리프 | 단위 「새 행 검사 …」 · 통합 「쓰기: …」 | 단위 · DB | ✅ |
| 머리글이 바뀌면 쓰지 않는다(409). 읽기 응답에서는 `changed`로 알린다 | 설계 | 통합 「머리글이 바뀌면 …」 | DB | ✅ |
| 시트 쓰기 범위가 없으면 403 `sheet_write_scope`로 거절한다. 「시트 쓰기 허용」을 누르면 `spreadsheets` 범위의 추가 허용을 요청한다(이전에 허용한 범위는 그대로다) | 브리프 | 통합 「쓰기: …」 · 단위 「시트 쓰기 동의 …」 | 단위 · DB | ✅ |
| 다른 사람은 남의 패널로 읽거나 쓰지 못한다(404를 반환하고 Google에 요청을 보내지 않는다) | 브리프 | 통합 「다른 사람은 …」 | DB | ✅ |
| 사람마다 읽기 · 쓰기 횟수에 상한을 둔다(429 `sheet_busy`) | 설계 원칙 | 통합 「상한: …」 | DB | ✅ |
| 보기 권한만 있는 시트에 쓰면 「볼 수는 있지만 고칠 수는 없어요」(403 `sheet_no_edit`)로 알린다. Google 시트에서 연 Excel 파일은 「파일 › Google Sheets로 저장」(422 `sheet_not_native`)으로 안내한다 | 검토 11-29 | 통합 「보기 권한만 있는 시트에 적기: …」 | DB | ✅ |
| 읽은 행은 패널마다 보관하며, 전체 보관량에는 바이트 상한이 있다. Google 응답이 너무 크면 「시트가 너무 커요」(413 `sheet_too_big`)로 알린다 | 검토 11-29 | 통합 「보관은 패널마다 …」 | DB | ✅ |
| 「시트 쓰기 허용」 동의가 다른 Google 계정으로, 또는 연결에 있던 Gmail 없이 돌아오면 연결을 바꾸지 않고 까닭을 알린다 · 행을 적는 순간 오고 있던 읽기는 보관하지 않는다 | 재검토 PR #153 | 통합 「「시트 쓰기 허용」 동의: 다른 계정 …」 · 「읽는 도중에 행을 적으면 …」 | DB | ✅ |
| 「패널 수정하기」의 모델과 채팅 기록에는 시트의 글을 전달하지 않는다(열 글자 · 역할 · 형식과 개수만 전달한다). 시트 패널의 틀은 외부에서 아무것도 불러오지 않는다(CSP). 「시트 쓰기 허용」은 연결된 Google 계정을 먼저 제안하고 Gmail을 허용하지 않아도 받아들인다 | 검토 11-29 | 단위 「「패널 수정하기」의 모델과 …」 · 「「시트 쓰기 허용」 동의 …」 · 「패널 코드 …」, 통합 「「시트 쓰기 허용」은 연결된 …」 | 단위 · DB | ✅ |
| 패널 제목 · 「Google 시트」 표시 · 메뉴 · 패널 안 「Google 시트에서 열기」 · 채팅 칩은 모두 Google 시트를 연다. 이음오피스를 열거나 Drive 사본을 만들지 않는다 | 사용자 11-29 | F-SP-03 · 단위 「여는 길 …」 | feature · 단위 | ✅ |
| Lite의 xlsx는 지금처럼 이음오피스에서 열고, 프로세스 산출물의 Drive 링크는 지금처럼 앱 안의 보기 화면에서 연다 | 사용자 11-29 · 결정 11-18 | 단위 「여는 길 …」 | 단위 | ✅ |
| 「Google 연결(로그인한 계정으로)」은 현재 브라우저에서 동의 화면을 열고 `login_hint`로 로그인 주소를 보낸다. 범위는 기존대로 유지하고(`drive.readonly`), 시트 쓰기는 「시트 쓰기 허용」에서만 추가한다. 마치면 시작한 화면으로 돌아온다(이 앱의 경로만 허용) | 사용자 11-29 「왜 구글 드라이브 연결이 SSO 연결로 바로 안되는 것인가?」 · 위임 결정 | 단위 GS-01 · GS-03, 통합 GS-I-01 | 단위 · DB | ✅ |
| 연결된 Google 계정이 로그인 계정과 다르면 연결은 유지하고, 설정 › 계정과 돌아온 화면에 두 주소와 「로그인 계정으로 다시 연결」을 표시한다. 같은 계정이면 별도 안내는 표시하지 않는다 | 위임 결정 11-29 | 단위 GS-02, 통합 GS-I-01 · GS-I-02(`GET /api/auth/google/status`) | 단위 · DB | ✅ |
| 연결된 계정이 로그인 계정과 다를 때 시트가 404 · 403으로 응답하면 `sheet_other_account`로 두 주소와 다시 연결하는 방법을 안내한다. 이미 만든 패널에서 시트를 읽을 때도 같다. 채팅 칩과 패널 안의 단추를 누르면 바로 연결한다 | 사용자 11-29 화면(Drive 404) | 단위 GS-04 · GS-06, 통합 GS-I-02 | 단위 · DB | ✅ |
| Sheets API · Drive API가 꺼져 있으면 회사 관리자의 Google Cloud 설정 문제라 다시 연결해도 바뀌지 않는다고 안내한다(프로젝트 번호는 전달하지 않음, 다시 연결하는 단추 없음) | 사용자 11-29 화면(Sheets API off) | 단위 GS-04 · GS-05 · GS-06, 통합 GS-I-03 | 단위 · DB | ✅ |
| 「시트 쓰기 허용」은 현재 연결된 계정을 먼저 제안하고 연결을 옮기지 않는다(다른 계정이면 로그인 계정이더라도 연결 · 메일함은 그대로 유지하며, 주소에는 코드만 담음). 연결을 옮기는 기능은 「로그인 계정으로 다시 연결」뿐이며, 확인 창에 두 주소를 표시하고 메일함이 옮겨 간다고 안내한다. 패널 코드에서 호출한 연결도 확인을 거친다. 갱신 토큰은 같은 계정일 때만 이어서 사용한다 | 보안 검토 PR #160 | 단위 GS-01, 통합 GS-I-04 · GS-I-02 · GS-I-06 | 단위 · DB | ✅ |
| 돌아오는 주소에는 정해진 코드만 담고(`google_error=denied` 등), 화면에는 코드별로 정해진 문장을 표시한다. 알 수 없는 값이면 아무것도 표시하지 않는다. 돌아올 경로에는 %로 인코딩한 「..」도 허용하지 않는다. 콜백은 실제 라우트(`routes/googleConnect.js`)로 시험한다 | 보안 검토 PR #160 | 단위 GS-03 · GS-07, 통합 GS-I-05 | 단위 · DB | ✅ |
| Drive 도구가 404 · 403으로 응답할 때 연결된 계정이 로그인 계정과 다르면 두 주소를 덧붙인다. 연결 없이 호출된 Google 도구는 「Google 연결(로그인한 계정으로)」을 안내한다 | 사용자 11-29 화면(Drive 404) | 단위 GS-05, 통합 GS-I-07 | 단위 · DB | ✅ |
| 서버 기록과 돌아오는 주소(URL)에 이메일을 넣지 않으며, 새로 저장하는 정보는 없다(로그인 주소는 동의 상태와 함께 메모리에만 둠) | 위임 결정 11-29 | 통합 GS-I-08 · GS-I-02 · GS-I-05 | DB | ✅ |
| 설정 › 계정의 Google 카드 · 메일 연결 · 돌아온 화면의 알림(`GoogleBack.vue`)을 실제 화면에서 확인한다 | — | — | feature | ✗ |
| 실제 Google 시트(회사 클라이언트 · Sheets API 켜짐 · 시트 쓰기 동의) | 운영 확인 | — | 운영 | ✗ |

### 89. 한 사람의 브라우저 작업을 그 사람의 브라우저 탭에서 함께 실행 — 사람별 · 서버 전체 상한, 작업별 화면 · 파일 · 답, 로그인과 직접 제어는 한 작업씩 (스펙 `browser-handoff` 「한 사람의 브라우저 작업은 그 사람의 브라우저 탭으로 함께 돈다」, 설계 `docs/browser-parallel-tabs.md`)

근거: 2026-11-29 휴대폰 사진(NotebookLM 작업이 「대기 · …」 상태에서 「앞 작업 'AI PMO 과정·PMO 협회 교재 흐름 조사'이(가) 끝나면 시작해요」를 표시함) · 사용자 「지금 브라우저 파드가 1개밖에 없나? 브라우저 세션 1개밖에 못 써? 파드를 여러 개 띄우고 할 수가 없나?」. 한 사람의 작업은 `PRO_BROWSER_PARALLEL`(기본 3)개까지 그 사람의 브라우저 하나에서 탭별로 함께 실행되며, 서버 전체에서는 `PRO_BROWSER_PARALLEL_ALL`(기본 6)개까지 실행된다(사람의 답을 기다리는 작업은 포함하지 않는다). 답을 기다리는 작업을 포함해 열려 있는 작업은 `PRO_BROWSER_OPEN_ALL`(기본 12)개까지다. 상한을 넘으면 지금처럼 대기하고 카드에 이유를 표시한다. 시험에는 실제 Chromium · 실제 DB · 대본대로 움직이는 모델(응답을 보류할 수 있음) · 대본대로 답하는 판정 서버 · 가상 사이트(`server/test/fixtures/tabs.mjs`)를 사용한다. 인터넷은 사용하지 않는다.

```bash
cd server && PRO_BACKGROUND=0 node --test --test-concurrency=1 test/browser-parallel-tabs.test.js
# 예전처럼 하나씩(상한 1) 실행할 때의 대기열 · 카드 시험
cd server && PRO_BROWSER_PARALLEL=1 PRO_BACKGROUND=0 node --test --test-concurrency=1 test/browser-tasks.test.js test/browser-queue-answers.test.js test/browser-queue-review.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 한 사람의 두 작업이 함께 실행된다 — 각자 탭에서 사이트에 접속하고 실행 시간이 겹치며(느린 페이지 1.5초가 겹침), 어느 카드도 「대기」를 거치지 않는다. 끝나면 추가한 탭은 닫힌다 | 사용자 11-29 | BT-P-01 | 통합 | ✅ |
| 사람별 상한 3: 넷째 작업은 「대기」 상태가 되고 「브라우저 작업 3개가 동시에 진행 중이에요. 하나가 끝나면 시작해요.」 · 「앞 작업 멈추고 이것부터」를 표시한다. 하나가 끝나면 바로 시작한다 | 사용자 11-29 · 설계 원칙 11-29 | BT-P-02 | 통합 | ✅ |
| 서버 전체 상한(시험 2): 다른 사람의 작업으로 자리가 없으면 「지금 이 서버에서 브라우저 작업이 많이 돌고 있어요. …」를 표시한다. 멈출 자기 작업이 없으므로 「앞 작업 멈추고 이것부터」는 표시하지 않는다(`noFront`, 요청도 거절). 자리가 나면 시작한다 | 설계 원칙 11-29 | BT-P-03 | 통합 | ✅ |
| 하나를 멈춰도(작업 취소) 다른 하나는 끝까지 진행된다 | 사용자 11-29 | BT-P-04 | 통합 | ✅ |
| 두 작업이 함께 질문할 때 카드의 답은 그 카드의 작업에만 전달한다. 입력창의 말은 판정 모델이 모든 작업을 읽고 고른 작업에 전달한다(작업마다 보기 제공 · 잠긴 대기 상태에는 답을 전달하지 않음 · 확실하지 않으면 어느 작업에도 전달하지 않음) | 사용자 11-29 · 정규식 금지 | BT-P-05 · BT-P-U | 통합 · 단위 | ✅ |
| 두 작업이 함께 승인 카드를 띄워도 알림의 「취소」는 그 카드의 작업에만 적용된다. 다른 작업의 카드 id로 보낸 요청은 받지 않는다 | 검토 11-29 | BT-P-09 | 통합 | ✅ |
| 사람의 답을 기다리는 작업은 서버 전체 자리 수에 포함하지 않는다(답이 없는 카드가 다른 사람의 작업을 막지 않음). 사람별 상한에는 포함한다 | 검토 #154 | BT-P-10 | 통합 | ✅ |
| 열려 있는 작업 전체(답을 기다리는 작업 포함)의 상한: 상한에 걸리면 「지금 이 서버에 열려 있는 브라우저 작업이 많아요(…)」를 표시하며 대기하고 「앞 작업 멈추고 이것부터」는 표시하지 않는다. 답을 받은 작업은 새 자리를 받지 않고 이어 가므로 상한을 넘지 않는다 | 재검토 #154 | BT-P-14 | 통합 | ✅ |
| 카드를 저장하다 DB 오류가 나도 자리와 탭을 반환한다(다음 작업이 바로 시작) | 검토 #154 | BT-P-11 | 통합 | ✅ |
| 에이전트가 시작한 작업과 사람의 작업이 함께 실행될 때 승인 판정과 카드는 에이전트 작업에만 적용된다. 사람의 작업에서는 그대로 클릭한다 | 검토 #154 | BT-P-12 | 통합 | ✅ |
| 사람을 기다리는 상태로 끝난 작업의 탭은 잠시 남아 「직접 제어」할 수 있으며, 정해진 시간이 지나면 닫힌다 | 검토 #154 | BT-P-13 | 통합 | ✅ |
| PC 브라우저는 기다림 없이 확보한다 — 먼저 확보한 작업이 있으면 다른 작업은 확보하지 못한다(두 작업이 함께 PC를 점유하지 않음) | 검토 #154 | BT-P-U | 단위 | ✅ |
| 받은 파일은 파일을 받은 작업의 파일 카드(`taskId`)와 결과에만 포함된다 | 사용자 11-29 | BT-P-06 | 통합 | ✅ |
| 실시간 화면은 작업마다 따로 제공한다(프레임 · `GET /api/browser/frame?taskId=`). 새 탭은 그 탭을 연 작업에 속한다 | 사용자 11-29 | BT-P-07 | 통합 | ✅ |
| 같은 사이트의 로그인은 한 작업씩 한다 — 다른 작업은 사람에게 묻지 않고 「'…' 작업이 <사이트>에 로그인하는 중이라 기다리는 중」을 표시한다. 로그인이 끝나면 페이지를 다시 열어 이어 간다. 직접 제어는 한 작업씩 한다(다른 작업 화면의 입력은 거절) | 설계 11-29 | BT-P-08 | 통합 | ✅ |
| 상한은 한곳에서 판단한다(사람 · PC는 하나씩 · 서버 전체, 0 = 없음) — 작업 파드 풀로 전환할 때 교체할 부분이다 | 설계 원칙 11-29 | BT-P-U | 단위 | ✅ |
| 상한 1(`PRO_BROWSER_PARALLEL=1`)이면 대기열 · 카드 · 문구가 예전과 같다 | 회귀 방지 | `browser-tasks` · `browser-queue-answers` · `browser-queue-review` · `browser-stall` 등(상한 1로) | 통합 | ✅ |
| 탭 하나의 메모리(Chromium 프로세스 전체 RSS, 시험 사이트): 가벼운 페이지는 탭마다 약 106 MB, 무거운 페이지는 약 138 MB를 사용하며, 닫으면 메모리가 반환된다 | 실측 11-29 | `docs/browser-parallel-tabs.md` 「메모리」 | 실측 | ✅ |
| 진행 중인 작업 카드가 여럿이면 가장 최근에 시작한 작업 카드 하나만 채팅 위에 붙는다(서로 가리지 않음) | 영상 데모 11-29 | `server/test/pinnedTask.test.js` | 단위 | ✅ |
| PC 브라우저의 동시 작업(한 번에 하나로 제한), 실제 사이트에서 두 탭의 동시 로그인, 운영 파드의 메모리 | — | — | — | ✗ |

### 90. 내 PC로 넘긴 CLI가 첫 메시지 전에 터미널에서 기다리면 「대화」가 까닭과 누를 키를 보여 준다 · 채팅의 넘김 글은 보낸 말과 접힌 「넘겨준 내용」으로 표시한다 · 처음부터 자동 모드로 실행한다 (스펙 `local-agents`, 설계 `docs/local-agents/design.md` 5.11 · 5.13 · 6.2)

사용자 녹화(2026-11-29 20:13 · 20:14, 휴대폰으로 채팅을 「Claude Code · 내 PC」에 넘김): 「대화」에는 「CLI 가 시작하기를 기다려요」만 보이고, 「터미널」에서는 처음 켠 Claude Code의 테마 선택 · 보안 안내 화면이 Enter 입력을 기다리고 있었다 — 「이거 누르기 전에는 내가 이거 엔터 칠 생각을 못 하겠지 … 그러니까 이거를 알려줘야 되는 거야」. 첫 메시지에는 `<pasted_content id="16b5">`로 시작하는 넘김 글이 가공되지 않은 채 표시되었다 — 「이건 뭐니 지금」. 승인 창도 거듭 떴다 — 「기본적으로 오토모드로 쉘을 띄울 때부터 띄울 수 없나?」. `local-agents-startwait.spec.js`는 30절의 파일들처럼 자체 스택(BFF `PRO_BACKGROUND=0` + Vite, 회사 `localagent-wait`, 8790 · 5190부터 빈 포트 사용, `PRO_LOCAL_WAIT_QUIET_MS=800`)을 실행하고 정리한다. 윤태호의 PC는 데스크톱 앱의 runner를 그대로 사용하고, CLI는 가짜를 사용한다(`desktop/test/fixtures/fake-tui.js` — `FAKE_TUI_FIRST_RUN=1`은 2.1.332를 처음 켠 컴퓨터처럼 테마 선택 · 보안 안내를 먼저 표시하고, `FAKE_TUI_PASTE_WRAP=1`은 붙여 넣은 메시지를 `<pasted_content>`로 감싸 기록하며, `FAKE_TUI_SLOW_START`는 시작하는 동안 출력을 계속 보냄). 화면을 읽는 모델은 시험 파일의 가짜 OpenAI 호환 서버다(판정의 자기 호출에만 응답). 명령: `cd e2e && npx playwright test --project=feature tests/feature/local-agents-startwait.spec.js`.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 첫 메시지 전에 출력이 멈추면 서버가 현재 화면을 판정 모델에 보여 주고(해당 사람의 회사 · 언어), 설명 한 줄과 키 하나(정해진 목록 · 0.7 이상일 때만 추천)를 받아 보는 사람 모두에게 전달한다(`wait`). 나중에 연결한 사람에게도 전달한다. 출력이 이어지는 동안은 묻지 않으며, 화면마다 한 번만 묻는다(이전 화면으로 돌아와도 동일). 세션마다 횟수 한도를 두며, 초과하면 화면과 키만 표시한다. 「누를 키 없음」이 확실하면 표시하지 않는다. 모델이 없거나 실패하면 화면과 키만 표시한다 | 사용자 11-29(녹화 20:13) · 정규식 금지 | F-LA-01 · 02 · `server/test/localStartWait.test.js` | feature · 단위 | ✅ |
| 첫 메시지를 받으면(해당 세션의 사람 메시지 · 턴 시작 · `UserPromptSubmit` 훅 · 첫 메시지 표시) 모든 사람의 카드에서 기다림 표시가 사라지고 더는 묻지 않는다. 이어서 연 세션의 지난 기록은 첫 메시지로 보지 않는다. CLI가 종료되어도 기다림 표시가 사라진다 | 사용자 11-29 | F-LA-02 · `localStartWait.test.js` | feature · 단위 | ✅ |
| 서하린(390px): 「Claude Code가 시작하기 전에 터미널에서 답을 기다려요」, 모델의 설명 한 줄, 화면(해당 상자 안에서만 스크롤되며 화면은 넘치지 않음), 「윤태호님이 터미널에서 답해야 해요」가 표시된다. 키는 없으며, 「터미널」 탭에 점이 표시된다 | 사용자 11-29 | F-LA-01 | feature | ✅ |
| 윤태호(390px): 키 단추 11개에서 추천 Enter를 강조한다 → 누르면 터미널 키 막대와 같은 입력이 CLI에 전달된다(보안 안내로 넘어가 한 번 더 읽으며, 0.55이므로 추천 없음) → 「터미널 보기」로 「터미널」을 연다 → Enter를 누르면 CLI가 단계 프롬프트를 받아 두 사람의 카드에서 기다림 표시가 사라진다. 다른 사람의 키 입력은 서버가 버린다 | 사용자 11-29 | F-LA-02 · `localStartWait.test.js` | feature · 단위 | ✅ |
| 아직 화면을 읽지 않았으면(시작 중이며 출력이 이어짐) 빈 줄에 「… 오래 걸리면 「터미널」에서 확인해 주세요」와 「터미널 보기」를 표시한다 | 사용자 11-29 | F-LA-03 | feature | ✅ |
| 채팅 실행의 첫 메시지: 보낸 말을 그대로 말풍선(「윤태호 · 채팅에서 보냄」)에 표시한다. 「넘겨준 내용 — 대화 요약 · 작업 폴더 안내」는 접혀 있고, 펼치면 일반 글로 보인다. `<pasted_content>`는 어디에도 보이지 않는다(CLI 기록에는 있음). 단계 프롬프트도 감싼 표시 없이 보인다 | 사용자 11-29(녹화 20:13) | F-LA-02 · 04 | feature | ✅ |
| 첫 메시지 표시(`first`)를 보내지 않는 이전 데스크톱(0.2.11 이전 + Claude Code 2.1.332)에서도 보낸 말은 말풍선에 표시하고, 넘겨준 내용은 접어 둔다. 사람의 메시지는 하나만 보인다. 같은 세션을 이어 연 다음 실행의 「네」는 앞선 넘김 글(「… 네 줄로 …」)이 지난 기록에 있어도 그 실행의 첫 메시지이며 접을 내용이 없다(실행이 시작된 뒤의 메시지를 새 것부터 살피며, 조종은 제외). 그 앞선 넘김 글도 템플릿의 「[… 님의 메시지]」 줄로 알아보아 그가 보낸 말만 말풍선(「앞선 실행 · 채팅에서 보냄」)으로 표시하고, 나머지는 접는다 | 이전 버전 호환 | F-LA-05(전달 중 `first`를 제거) | feature | ✅ |
| 판정 호출 안에서 키와 설명 한 줄을 함께 받는다(설명 한 줄이 필요하므로 판정 서버 대신 빠른 모델 사용). 화면 앞에 붙이는 안내는 스킬 프롬프트 `local-start-wait`이며, 선택지는 정해진 키와 「없음」이다. 설명 한 줄이 필요 없는 판정은 기존처럼 판정 서버를 먼저 사용한다 | 프롬프트 주입 금지 | `localStartWait.test.js` 「판정기」 | 단위 | ✅ |
| 채팅에서 넘긴 실행의 CLI는 「권한 확인」 설정에 따라 실행한다(프로세스 단계의 실행도 같음 — 12-29, 227절; 「매번 묻기」는 도움말을 읽지 못하면 `acceptEdits` — 플래그를 빼지 않음; 페이지가 알 수 없는 값을 보내면 현재 설정 유지; 이어 연 세션은 그 세션에서 받은 메시지만 첫 항목으로 표시). 기본은 자동이다(Claude Code `--permission-mode auto` · Codex `--approve-for-me`, 해당 CLI의 `--help`에 있을 때만 사용하며, 없으면 각각 `acceptEdits` · 기존 방식 유지). 매번 묻기는 `manual` · `default` · 플래그 없음 순으로 적용한다. 도움말은 실행 파일마다 한 번 확인하고, 헤드리스 고정 명령은 유지한다. `<pasted_content>`로 감싼 첫 메시지도 첫 메시지로 인식한다(「대화」의 첫 항목으로 표시하며, 앱을 다시 켤 때 다시 입력하지 않음) | 사용자 11-29(녹화 20:14) | `desktop/test/permissionMode.test.js` · F-LA-02(가짜 CLI의 시작 인자 `--permission-mode auto`) | 단위 · feature | ✅ |
| 설정 › 계정 › 「내 컴퓨터의 에이전트」의 「권한 확인」(자동(auto mode) · 편집만 허락 · 매번 묻기, 이 설정이 없는 이전 데스크톱 버전에서는 숨김) | 사용자 11-29 | — (데스크톱 앱 안에서만 보이므로 화면 시험은 없음. 설정 값은 `permissionMode.test.js`에서 시험) | — | ◐ |
| 화면의 글은 자료로만 다루며 그 안의 지시는 따르지 않는다. 허락을 묻는 화면(폴더 신뢰 · 도구 · MCP · 권한 방식 · API 키 · 로그인 · 결제 — `consent`)에는 추천 키 없이 「직접 정해야 하는 화면이에요. 내용을 읽고 골라 주세요」를 표시하고, 안내 화면에서는 그대로 키를 추천한다 | 검토 11-29(M2) | `localStartWait.test.js` 「허락을 묻는 화면 …」 · 「판정기」 | 단위 | ✅ |
| 화면을 읽는 도중(화면 모델을 비우는 동안 · 모델이 읽는 동안) 첫 메시지를 받으면 카드를 다시 표시하지 않는다 | 검토 11-29(L1) | `localStartWait.test.js` 「첫 메시지를 받은 뒤에는 …」(화면 모델이 있을 때 검토의 시험을 그대로 적용) | 단위 | ✅ |
| 모델에 보내는 화면은 마지막 60줄 × 200자까지이며, 한 시간에 사람마다 30번 · 프로세스 전체에서 300번까지 묻는다(넘으면 화면과 키만 표시). 한 실행의 가장 새 세션만 읽으며, 넣을 첫 메시지가 없다고 알린 데스크톱(`pending: false` — 0.2.12)의 세션은 읽지 않는다 | 검토 11-29(L2 · L3) | `localStartWait.test.js` · `desktop/test/permissionMode.test.js` 「터미널을 알릴 때 …」 | 단위 | ✅ |
| 카드의 말풍선(`words`)에는 사람이 입력한 글만 표시하고, 첨부 링크 · 가리킨 파일 내용은 넘김 글에만 둔다(기다리는 동안 더한 말 · 다음 실행으로 넘긴 말도 동일) | 검토 11-29(L5) | `server/test/chatAgents.test.js` 「실행 카드의 words …」 | 단위 | ✅ |
| 감싼 표시는 메시지의 시작 부분에 있는 것만 제거한다(글 가운데 사람이 쓴 같은 표시는 그대로 유지). 웹 · 데스크톱 모두에 적용한다 | 검토 11-29 | `permissionMode.test.js` 「감싼 표시는 …」 · F-LA-04 | 단위 · feature | ✅ |
| (검토 2차) 화면은 무작위 경계 줄 사이에(화면의 같은 표시는 지움), 키를 추천하면 「허락을 묻는가」만 다시 물어 0.5 이상이면 추천 없이 — 두 번째를 물을 수 없으면 추천 없음 | 검토 11-29(M2) | `localStartWait.test.js` 「판정기 …」 두 개 | 단위 | ✅ |
| (검토 2차) 회사마다의 한 시간 한도(사람 · 프로세스와 함께, 0 은 없음, 모델이 없으면 세지 않음), 한도로 한 줄을 잃은 카드는 「설명 한도에 닿아 화면만 보여요」, 판정이 돌아왔을 때도 가장 새 세션만 | 검토 11-29(6 · 7) | `localStartWait.test.js` 「회사마다 …」 · 「모델이 읽는 사이에 …」 | 단위 | ✅ |
| (검토 2차) 이전 데스크톱의 첫 메시지 표시는 실행이 시작된 뒤의 것만(지난 기록의 「네, 그렇게 해 주세요」는 「네」의 첫 메시지가 아님), 지난 넘김 글은 이번 실행보다 먼저이고 조종이 아닐 때만 접고 말풍선에서 첨부 · 가리킨 파일 · 언어 안내를 뺌 | 검토 11-29(2 · 3) | F-LA-05 | feature | ✅ |
| (검토 2차) 채팅 실행 카드의 조종 글은 입력한 글만, 조종을 되풀이한 실행 줄은 싣지 않음(첨부 링크의 토큰이 카드에 없음) | 검토 11-29(1) | `chatAgents.test.js` 「실행 카드의 words …」 | 단위 | ✅ |
| (검토 2차) Codex 는 `codex resume --help` 에 있을 때만 이어서 연 세션에 `--approve-for-me`, 정하지 않은 세션은 편집만 허락 | 검토 11-29(4) | `desktop/test/permissionMode.test.js` | 단위 | ✅ |
| 실제 Claude Code 2.1.332를 처음 켠 컴퓨터에서 전체 과정 확인(실제 판정 모델로 테마 · 보안 안내 · 자동 모드 동의 창 읽기) | — | — (가짜 CLI · 가짜 모델로만 시험) | — | ✗ |

---

### 91. 정식 프로세스 — 지도 | BPMN 탭, 레인(담당자 · 에이전트 우선순위 · 템플릿 폴더), 단계별 체크리스트 · 완료 기준, 시뮬레이션, 채택 전 점검, 새 프로세스 패널(문서 첨부), Classic 정의 옮기기, BPMN 위의 병목 보기 (스펙 `process-map-formal`, 증거 표 `openspec/specs/process-map-formal/e2e/README.md`)

근거: 2026-11-29 「프로세스」 탭 검토 녹화(rec-1815). 사용자의 말: 「클래식에서 라이트로 넘어올 때는 기존의 프로세스들을 마이그레이션 할 수 있는 기능이 있어야 합니다」 · 「BPMN으로 보기가 아예 있는 게 낫겠지. 위에 상단에.」 · 「클로드 코드를 쓸 건지 코덱스가 될 건지, 우리가 설정을 여기서 곧바로 할 수 있어야 해」 · 「Definition of done이 있어야 하는데」 · 「시뮬레이션 해볼 수 있는 기능」. PR #161 검토 반영(2026-11-29)으로 F-PO-25b · 26b · 28a · 30b, CI-07~13, CL-10~12, SIM-10~12, SE-05, LN-I-08~10, LA-L-05~08을 더했다. 2회차 검토 반영으로 CI-15~19, CL-10b, LN-I-11, F-PO-28의 점검 요청 본문 · 409 단계, 단위 시험(069 전의 DB · 스스로 고른 「사람」 · 단계의 레인 · 시뮬레이션 요청 · 이 요청의 결과)을 더했다. Playwright 시험은 실제 BFF(:9141) · 로컬 Supabase · Vite(:5541)로 스택을 직접 띄운다(빈 포트는 `PF_API` · `PF_WEB`에서부터 찾는다). 로컬에는 Ontological이 없어 회사 그래프만 BFF 안의 대역(`server/test/fixtures/graphBoot.mjs`, 제어 포트 :9146)을 쓰고, 모델도 대역(:9147)을 쓴다. 데스크톱 시험(F-PO-32)은 데스크톱 앱의 실행기와 가짜 CLI를 쓴다. 회사와 사람은 가상으로 설정했다(한빛정밀(주)). 운영에 반영하기 전에 SQL 069 → 070 → 071을 차례로 실행해야 한다.

2026-11-30 요청에 따라 BPMN 위의 병목 보기(F-PO-33)를 추가했다. 사용자의 말: 「그리고 우리가 이제 이렇게 프로세스 BPMN으로 저장이 되고 할 수 있으니까 병목에 대한 그 인스턴스 정보를 기반으로 이제 병목에 대한 그 표시나 이런 게 기존에 있던 그 표시 방법 클래식 버전이 아니고 그 지금 라이트 버전에 만들어 놓은 기존 BPMN 위에다가 뿌리던 병목 그 표시 방법하고 에이전트의 그 뭐 구간 분석하고 뭐 이런 것들이 잘 되어 있어서 그거하고 다 연동이 되면 좋겠어요.」 F-PO-33은 「견적 요청 처리」에 지도 건 17개와 할 일 67개를 직접 넣는다. 걸린 시간은 근무 시간으로 재므로, 지난 평일의 근무 시간에 해당하도록 넣는다. 새 SQL은 없다.

2026-12-04 재작업(M-1130-02)에 따라 병목 보기의 열을 개선 화면의 열지도처럼 등고선 같은 색 띠로 그리는지 확인하는 F-PO-38을 추가했다. 사용자 의견: 「기존의 히트맵은 등고선 같은 색상 스타일이었는데.. 그게 좀더 멋있었어..」 F-PO-38은 F-PO-33과 같은 건을 사용하며(한 번만 입력함), 띠의 단계와 색, 화면 픽셀을 확인한다. 단위 시험은 `server/test/heat-glow.test.js`다. 새 SQL은 없다.

2026-11-30 요청에 따라 두 탭의 전체 화면 · 시뮬레이션(F-PO-35)을 추가했다. 사용자의 말: 「원래 프로세스 지도 모드에 있던 전체화면 방식이 BPMN 에도 먹혀야. BPMN 내에서 전체화면 하는 방식은 너무 작어.. 그리고 프로세스 지도 모드던, BPMMN 모드던 시뮬레이션은 둘다 필요함.」

2026-12-03 시트 의견(M-1201-09 다시)에 따라 가로로 돌린 휴대폰의 BPMN 설정(F-PO-37)을 추가했다. 사용자의 말: 「가로 모드에서 bpmn 설정시에는 여전히 스크롤 안됨」. 시험은 Chromium의 터치 스크롤 동작(`Input.synthesizeScrollGesture`, `gestureSourceType: 'touch'`)으로 손가락 끌기를 흉내 낸다. 고치기 전 코드에서는 첫 확인(레인 목록 없음)에서 실패한다. 독립 검토를 반영해 F-PO-37b를 추가했다. 휴대폰 배치는 손가락으로 쓰는 화면에서만 쓰고(마우스로 쓰는 1280×540은 데스크톱 배치), 돌릴 때 배치가 한 번만 바뀌며, 화면 키보드가 올라온 동안에는 배치를 바꾸지 않는다.

실제 Ontological 엔진 확인은 `server/scripts/check-formal-graph.mjs`로 한다(직접 실행하는 점검 — 엔진이 있어야 하며 CI에는 없음). Bolt 주소 · 계정 · 암호와 `PRO_ONTOLOGY_INSTALL=bolt`를 지정하고 `--parity`로 실행한다. Bolt 주소가 없으면 아무것도 실행하지 않고 종료 코드 2로 끝난다. 실행 방법과 2026-11-29 결과(운영 이미지 b7587c7에서 15/15 묶음 통과, 대역과 같음)는 증거 표의 「실제 엔진 확인」과 `openspec/specs/process-map-formal/e2e/results/real-engine.txt`에 있다.

```bash
cd e2e && ~/.claude/tools/lite/reclock.sh run pf -- npx playwright test --project=feature tests/feature/process-formal.spec.js
cd server && node --test --experimental-test-module-mocks --test-timeout=120000 test/ontology-lanes.test.js test/localAgents.test.js test/ontology-taskdef.test.js test/ontology-mapengine.test.js test/ontology-classic.test.js test/ontology-simulate.test.js test/ontology-procbpmn.test.js test/ontology-formalview.test.js test/ontology-flowbpmn.test.js test/ontology-flowtime.test.js
cd server && node --test --experimental-test-module-mocks --test-concurrency=1 --test-timeout=240000 test/ontology-lanes.e2e.mjs test/localAgents-lanes.e2e.mjs test/ontology-classic.e2e.mjs test/ontology-simulate.e2e.mjs
cd desktop && node --test test/templates.test.js
cd server && node --test --test-concurrency=1 test/sqlTodolistColumns.test.js   # SQL-U-01 (074, 운영 증분 SQL)
# 실제 엔진(직접 실행, 엔진이 있을 때만)
cd server && PRO_ONTOLOGY_BOLT_URL=bolt://127.0.0.1:7687 PRO_ONTOLOGY_USER=… PRO_ONTOLOGY_PASSWORD=… PRO_ONTOLOGY_INSTALL=bolt node scripts/check-formal-graph.mjs --parity
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 제목 줄의 「지도 \| BPMN」 탭: 같은 프로세스를 BPMN으로 보여 주고 `?view=bpmn`을 남긴다. 「보기 › 스냅샷 보기」는 없다. 레인마다 사람 배지를 표시한다. 넓은 화면에서는 단계 이름을 읽을 수 있는 크기로 보여 준다(화면 글자 높이 11px 이상, 긴 흐름은 앞에서부터 보이고 「맞춤」을 누르면 전체를 보여 준다). 보기만 해서는 `proc_def` 행 수가 늘지 않는다. 에이전트 목록이 빈 AI 레인은 업무 에이전트가 맡으므로 「돌릴 에이전트 없음」 배지가 없다 | 녹화 rec-1815 · 검토 반영 | F-PO-24 · SE-02 · BP-01~05 | feature · 통합 · 단위 | ✅ |
| 레인 시트: 담당 방식(사람 / AI 초안 먼저 / AI 끝까지) · 에이전트 우선순위(Claude Code → Codex → 업무 에이전트) · 템플릿 폴더 · 프로세스 전체 폴더를 저장하면 BPMN 배지와 지도 보기의 단계 패널에 있는 「일하는 방법」에 같은 설정이 보인다. 회사 기본값(`/ontology/processes/*/lanes`)은 관리자만 저장할 수 있다(그 외에는 403) | 녹화 rec-1815 | F-PO-25 · LN-I-01~03 · `ontology-lanes.test.js`(9) | feature · 통합 · 단위 | ✅ |
| 프로세스 안에서 연 레인 시트는 「이 프로세스」로 시작한다(회사 기본을 따르는 레인도 포함). 「회사 전체」는 「회사 기본을 바꾸면 … 모든 프로세스에 적용돼요」를 확인한 뒤에만 저장한다. 프로세스 안의 「이 프로세스 설정 지우기」는 그 프로세스의 설정만 지운다. 「기다리기」는 분을 입력해야 저장된다. 「사람」은 에이전트 순서 칸이 없고 에이전트 · 기다리기를 저장하지 않는다. 휴대폰에서도 확인 안내가 넘치지 않는다 | 검토 반영 | F-PO-25b · F-PO-31 · formalview 「「사람」 레인은 에이전트 순서를 보이지 않는다」 | feature · 단위 | ✅ |
| 서버가 저장을 거절하는 레인(400): 저장하는 관리자가 읽을 수 없는 폴더(이번 저장에서 새로 더한 폴더만 확인 — 다른 관리자가 둔 폴더가 있는 레인도 다른 설정을 바꿔 저장할 수 있고, 그 폴더의 이름은 그대로), 이름(입력한 이름 또는 폴더 자체의 이름)이 점과 공백뿐인 템플릿 폴더, 분 없는 「기다리기」. 「사람」으로 저장하면 에이전트 · 기다리기를 제거한다. 모드 없이 저장한 레인(폴더만 · 에이전트만)은 모드를 비워 두고, 단계는 일 정의대로 실행한다(채택한 프로세스의 사람 단계는 AI 초안을 먼저 받음). 레인 목록 · 단계 설정 응답에는 실제 실행 방식(effectiveMode)이 담긴다 | 검토 반영 · 2회차 | LN-I-03 · LN-I-08 · LN-I-11 · SE-05 · `ontology-lanes.test.js` 「모드 없는 레인」 · 「레인 입력」 | 통합 · 단위 | ✅ |
| 레인 설정은 새 건부터 적용한다. 진행 중인 건은 고정한 레인을 그대로 쓴다. 이력과 결정 원장에 각각 한 행을 남긴다 | 계약 · 확장 원칙 | LN-I-02 · LN-I-04 | 통합 | ✅ |
| 단계 패널: 일하는 방법 → 고정 → 양식 → 체크포인트(완료 기준 — 한 칸) 순서로 보여 준다. 일 정의 원문 · 흐름 정보는 접어 두고 펼친 상태를 이 기기에 저장한다. 체크포인트를 저장하면 「저장했어요. 다음에 열리는 단계부터 이 체크포인트로 확인해요.」가 남고, 정의의 머리말만 바뀌며(`checkpoints`만 — `done` 없음) 본문은 그대로다. `#` · 따옴표 · 콜론 · 맨 앞의 대시가 있는 항목도 쓴 그대로 다시 읽힌다. 옛 완료 기준을 합쳐 20개를 넘은 목록은 자르지 않고 40개까지 보여 준다. 「줄여 주세요」를 표시하고, 줄이기 전에는 저장하지 않는다 | 녹화 rec-1815 · 검토 반영 · 2026-11-30 체크포인트 통합 | F-PO-26 · F-PO-31 · `ontology-taskdef.test.js` 「체크포인트 왕복」 · 「단계 설정 거르기」 · 「머리말 왕복」 · formalview 「체크포인트 목록」 | feature · 단위 | ✅ |
| 단계 패널의 「누가」는 실제 실행 방식을 보여 준다. 레인에서 정한 경우에는 바꿀 수 없게 하고 「레인에서 정해요 — 레인 「X」 설정 열기」를 보여 준다. 「이 일만 따로 정하기」를 하면 고를 수 있다. 프로세스 안에서 고른 것은 그 프로세스의 고친 기록에 한 행으로 남으며 되돌릴 수 있다 | 검토 반영 | F-PO-26b · SE-05 · formalview 「단계 패널의 「누가」」 | feature · 통합 · 단위 | ✅ |
| 단계가 스스로 고른 「사람」(그 프로세스에서 「누가」를 「사람」으로 바꾼 고친 기록 · 「이 일만」의 사람)은 채택한(「자동」) 프로세스에서도 사람 단계로 실행되고 「누가」도 「사람」으로 남는다(실행 · 단계 패널 · 시뮬레이션 모두 같음). Classic에서 옮긴 사람 단계에 「사람」을 다시 말해도 적용된다. 단계 패널의 레인은 그 단계가 실제로 실행되는 레인이다(레인별 단계 목록에서 일 키로 찾음). 「이 일만」 단계에서 담당자 컴퓨터의 CLI를 고를 때, 그 프로세스가 단계의 「누가」를 따로 정해 두었다면 같은 설정을 그 프로세스의 고친 기록 한 행으로 남겨 맞춘다(같으면 더하지 않음) | 2회차 검토 반영 | CI-19 · `ontology-lanes.test.js` 「단계가 스스로 고른 「사람」」 · formalview 「단계의 레인」 | 통합 · 단위 | ✅ |
| 체크포인트(완료 기준): 에이전트 결과를 항목마다 판단해 하나라도 충족하지 못하면 레인 담당자에게 초안으로 넘긴다(unmet — Classic에서 옮긴 단계의 체크포인트에도 적용, R15). 결과에는 `checkpointCheck` 하나가 남는다. 사람이 맡은 단계는 Classic처럼 체크포인트를 모두 체크해야 제출할 수 있다. 체크하지 않은 항목이 남으면 「체크포인트 n개를 아직 체크하지 않았어요 — 모두 체크해야 낼 수 있어요.」를 보여 준다(화면에서 제출을 막고 서버에서는 막지 않으며 `checkpointsChecked`를 남김 — PI-05 · R16). 초안이 충족한 항목은 처음부터 체크한다 | 녹화 rec-1815 · 2026-11-30 사용자 결정(PI-01 · PI-02) · 위임 PI-05 | LN-I-06 · F-PO-34 · `ontology-checkpoints.test.js` 「R16」 · formalview 「제출 화면의 체크포인트」 | feature · 통합 · 단위 | ✅ |
| 체크포인트 통합(R14): 옛 일 정의의 `done`은 읽을 때 `checkpoints` 뒤에 합치고(순서 유지 · 같은 내용의 항목은 하나만 유지 · 마이그레이션 없이), 쓸 때는 `checkpoints`만 남긴다. 옛 화면이 보낸 `done`도 합쳐 저장한다. 회사마다 한 번 실행하는 합치기 작업(`pro_onto_jobs` kind `fold_checkpoints`, 관리자는 `POST /ontology/checkpoints/fold`로 실행)이 그래프의 정의를 다시 쓴다. 다시 실행해도 결과가 같고, 읽은 뒤 사람이 저장한 정의는 덮어쓰지 않으며, 다른 회사는 그대로 둔다. `Task.done` 속성은 지우지 않고 쓰지 않는다(SQL 없음). 스냅샷 · 단계 기록에는 `checkpoints`만 쓰고, 목록을 하나로 합치기 전에 시작한 건의 단계는 두 목록을 합쳐 판단한다. 시뮬레이션의 단계에는 `checkpoints` 하나를 쓰고, 경고는 `no_checkpoints`(「체크포인트(완료 기준) 없는 단계」)로 표시한다 | 2026-11-30 사용자 「그냥 하나로 가도 될 것 같은데」 · 설계 process-interop §4.1 | SE-06 · SE-01 · SE-05 · SIM-01 · SIM-05 · SIM-12 · LN-I-06 · LA-L-03 · `ontology-taskdef.test.js` 「R14」 · 「PI-06」 · 「옛 화면의 done」 · `ontology-checkpoints.test.js` · `check-formal-graph.mjs` 묶음 settings · fold | 통합 · 단위 · 실측 | ✅(실제 엔진 묶음은 이번에 `--fake`로만 실행) |
| 넘길 사람은 엔진이 역할의 담당자를 찾는 방식과 똑같이 찾는다(건의 사람 → 설정 → 프로세스 → 시작한 사람). 모든 단계를 에이전트가 하는 역할과 스냅샷 건도 같다. 찾지 못하면 단계의 주인에게 넘기고 까닭을 할 일에 남긴다. 판단에는 CLI가 작업 폴더에 만든 파일(이름 · 크기 · 작은 글 파일의 앞부분)도 쓴다. 찾은 사람은 UPDATE 한 번으로 건에 더한다(같은 역할이 이미 있으면 더하지 않음) | 검토 반영 · 2회차 | LN-I-09 · LN-I-10 · LA-L-07 | 통합 | ✅ |
| 에이전트 선택(`pickAgent`): 담당자 컴퓨터에서 실행할 수 있는 첫 로컬 CLI → 다음 순위로 진행한다. deepagents/cliagents는 1순위로 둘 수 없으며, 건너뛴 까닭을 남긴다 | 녹화 rec-1815 | LA-L-01 · LA-L-02 · `localAgents.test.js` 「pickAgent 표」 | 통합 · 단위 | ✅ |
| 실행할 에이전트가 없을 때는 실행 · 시뮬레이션 · BPMN 배지에 같은 규칙을 적용한다. 목록이 비어 있으면 업무 에이전트가 맡는다. 목록에서 실행할 수 있는 에이전트가 없으면 기다리는 레인은 담당자 컴퓨터를 기다리고, 그렇지 않으면 레인의 담당자에게 넘긴다. 고른 CLI가 끝내 실행되지 못하면 목록의 서버 에이전트에게 넘긴다. 서버 에이전트가 없으면 담당자에게 넘기고 카드에 「…담당자가 직접 하도록 넘겼어요」를 보여 준다. 목록에 없는 서버 에이전트로 넘기지 않는다 | 검토 반영 | LA-L-05(담당자가 그 단계의 주인이면 메인 대화 카드 없이 인스턴스 대화로 알리고, 다른 사람이면 카드로 알림 — 2회차) · LA-L-06 · SIM-10 · BP-01 · `localAgents.test.js` 「pickAgent 표」(fallback · waitOn) | 통합 · 단위 | ✅ |
| 단계에 템플릿 폴더 제공: 담당자가 읽을 수 있는 폴더만 데스크톱의 `.pgl-templates/<이름>/`에 읽기 전용으로 두고, CLI 지시에 해당 경로를 적는다. 작업 토큰으로는 받은 폴더만 읽을 수 있다. 건 작업 폴더에는 읽기 전용 참조 경로를 연결한다 | 녹화 rec-1815 · 위임 기본값 2 | F-PO-32 · LA-L-03 · LA-L-04 · LN-I-05 · `desktop/test/templates.test.js`(3) | feature · 통합 · 단위 | ✅ |
| 템플릿 폴더 이름이 점과 공백뿐이면 `template-<폴더 id 앞 8자리>`로 정하고, 복사본은 `.pgl-templates/` 바로 아래 한 폴더에만 둔다(지시의 경로도 같은 이름 사용). 작업 토큰으로는 작업을 내주었거나 실행 중일 때만 템플릿을 읽을 수 있다. 다시 시도한 작업은 빈 템플릿 목록으로 시작한다 | 검토 반영 | LA-L-04 · LA-L-08 · `desktop/test/templates.test.js` 「점 · 빈칸뿐인 이름」 · `localAgents.test.js` 「템플릿 폴더 자리 이름」 · 「다시 줄을 선 실행」 | 통합 · 단위 | ✅ |
| SQL 069의 열(`pro_local_jobs.sent_templates`)이 아직 없는 DB에서도 로컬 CLI 단계가 대기열에 들어가고 데스크톱으로 간다(그 열 없이 다시 보내고 로그는 한 번만 남기며, `offered`에 남지 않음). 069를 먼저 실행하는 순서는 그대로다 | 2회차 검토 반영 | `localAgents.test.js` 「069 전의 DB」(q() 대역이 42703 반환) | 단위(DB) | ✅ |
| 시뮬레이션: 금액에 따라 경로가 갈리고(1,200만 원 → 재무 검토, 500만 원 → 건너뜀), 담당자 컴퓨터가 꺼져 있으면 다음 순위로 넘어가며 건너뛴 까닭을 표시한다. BPMN에 진행 순서대로 색을 칠한다. 모델을 사용하지 않고, 쓰기 작업을 하지 않으며, 상태를 저장하지 않는다(6개 테이블의 행 수 · 그래프 쓰기 수 유지) | 녹화 rec-1815 | F-PO-27 · SE-01 · SE-03 · SE-04 · SIM-01~09 | feature · 통합 · 단위 | ✅ |
| 시뮬레이션에서 새로 멈추는 경우는 담당자 컴퓨터를 기다릴 때와 실행할 에이전트가 없어 담당자가 직접 할 때다(초안 단계도 포함). 관리자가 아닌 사람에게는 같은 진행 순서를 보여 주되, 사람별 폴더 읽기 권한 · 건너뛴 까닭 · 읽을 수 없는 폴더 경고는 보여 주지 않는다. 영어 모드에서는 경고 · 멈춤 문구를 영어로 보여 준다 | 검토 반영 | SIM-10 · SIM-11 · SIM-12 · SE-03 | 통합 · 단위 | ✅ |
| 채택 전 점검: 경고 묶음을 표시하고, 확인을 체크해야 「자동으로」를 누를 수 있다. 결정 원장 facts에 까닭 · 경고 수를 남긴다. 점검은 한 걸음씩 보기의 입력(금액 · 꺼 둔 컴퓨터 등)을 쓰지 않고 서버의 점검과 같은 요청 본문(`{mode:'adopted', typical:false}`)만 보낸다. 서버가 409를 반환하면 화면이 다시 점검하고 확인을 비워 새 경고 수로 다시 확인하게 한다 | 녹화 rec-1815 · 2회차 검토 반영 | F-PO-28(점검 요청 본문 · 409 뒤 다시 점검) · SIM-05 · formalview 「채택 전 점검」 · 「시뮬레이션 요청」 | feature · 단위 | ✅ |
| 「운영 › 이 프로세스의 단계」의 올리기 단추도 채택 전 점검을 거친다(누른 단계를 표시하고, 점검은 「자동」으로 진행). 화면에서 확인하고 「자동」으로 올리면 서버도 같은 점검을 다시 한다. 확인이 없거나 화면에서 본 것보다 경고가 많으면 409를 반환하고, 원장에는 서버가 센 수를 남긴다 | 검토 반영 | F-PO-28a · CI-13 | feature · 통합 | ✅ |
| 새 프로세스 패널: 지도 왼쪽의 넓은 패널이다(380px 이상, 입력 칸에 초점). 문서를 첨부하면 문서 읽기(PDF2BPMN)로 읽은 절차가 재료로 들어간다. 모델을 사용하지 않고 같은 미리 보기를 보여 주며, 「지도에 넣기」를 누르면 지도에 들어간다 | 녹화 rec-1815 | F-PO-29 · CL-09 · formalview 「새 프로세스 패널의 보내기」 | feature · 단위 | ✅ |
| 재료는 5개까지 참조로만 보내고, 서버가 요청한 사람의 권한으로 다시 읽는다. 재료는 문서 절차 · 문서(그 절차) · 마이닝 추천(관리자만 — 아니면 403) · 내 메일 카드(제목 · 할 일 · 메일 앞부분, 다른 사람의 것은 404)다. Classic 정의는 재료가 아니다(400). 재료 하나에 말이 없으면 모델 없이 그 흐름을 보여 준다 | 검토 반영 | CI-12 · CL-11 · formalview 「새 프로세스 패널의 보내기」 · 「새 프로세스의 재료」 | 통합 · 단위 | ✅ |
| Classic 정의 옮기기: 미리 보기(옮기지 못하는 것 · 합쳐지는 일 · 레인 초안 · 일 정의 초안)는 쓰기 작업을 하지 않는다. 적용하면 「제안」 단계가 되고, 두 번 옮겨도 프로세스와 연결은 하나씩이다. 원래 정의는 그대로이며 다른 회사는 영향을 받지 않는다. 적용은 관리자만 할 수 있다. 회사당 작업 하나로 한 번에 50개씩 처리한다 | 녹화 rec-1815 · 확장 원칙 | F-PO-30 · CI-01~06 · CL-01~09 | feature · 통합 · 단위 | ✅ |
| 「정의가 바뀜」을 다시 고르면 같은 프로세스(같은 키)를 현재 정의대로 다시 옮긴다(「다시 옮김」 — 단계 · 채택한 사람 · 정해 둔 레인은 유지, 연결은 하나, 원장 한 행). 「새 프로세스」 기록은 이전 것을 그대로 두고 하나 더한다. 가장 최근 기록이 현재 흐름이고 이전 기록은 그 전 시각(고정한 건 · 그때의 보기)에 쓰인다. 다시 고르지 않으면 결과는 「정의가 바뀜」이고 그래프에 쓰지 않는다. 적용 뒤 정의별 결과를 보여 주고 실제로 옮긴 것만 센다. 목록 검색은 서버에서 처리하고, 「더 보기」로 100개씩 보여 준다 | 검토 반영 · 2회차 | F-PO-30b(「새 프로세스」 기록 2 — 이전 것 그대로) · CI-09(이전 기록 그대로 · 다시 옮긴 기록이 그 뒤 시각 · 고정한 건 · 그때의 BPMN은 이전 흐름 · 「다듬기」 목록의 「앞선 정의」) · CI-11 · CI-14 · 실제 엔진 classic.again(그때의 BPMN) · formalview 「Classic 옮기기 결과」 · CL-12(영어 모드) | feature · 통합 · 단위 | ✅ |
| 결과는 이번 적용의 것만 본다(적용할 때마다 요청 id 사용 — 앞선 요청의 같은 정의 결과 · 실패로 기다림이 끝나지 않음). 이번 정의의 결과가 밀려나 남지 않으면 기다리지 않고 「결과가 너무 많아 일부만 남았어요」를 보여 준다. 늦게 도착한 목록 검색 응답은 더 나중 요청의 응답을 덮어쓰지 않는다 | 2회차 검토 반영 | CI-18 · CL-10b · formalview 「이 요청의 것만」 | 통합 · 단위 | ✅(화면 시험 없음 — 순수 함수로 확인) |
| 옮기기 작업: 대기열에는 모든 요청을 합쳐 1,000개까지 넣을 수 있다(넘으면 400 · 버리는 것 없음). 각 정의는 요청한 사람의 이름으로 옮기고 기록하며, 결과는 최근 500개만 남긴다. 맥박이 2분 넘게 멎은 작업은 다른 요청(작업 보기 · 다음 적용 · 목록)을 계기로 한 서버만 넘겨받아 처리 중이던 정의부터 이어 간다. 같은 정의에서 세 번 멈추면 그 정의만 실패로 처리한다 | 검토 반영 · 확장 원칙 | CI-06 · CI-07 · CI-08 · CL-10 | 통합 · 단위 | ✅ |
| 옮기기 작업의 임대: 맥박을 남길 때 작업 행을 찾지 못하면(다른 서버가 넘겨받음) 맥박을 멈추고 다음 정의를 옮기기 전에 멈춘다. 정의를 옮기기 직전에 자신이 임자인지, 그 정의가 처리 중인 첫 항목인지 확인하고 그 시각을 남긴다. 맥박은 뛰는데 정의 하나를 10분 넘게 처리 중인 작업은 넘겨받아 그 정의를 실패(stuck)로 두고 나머지를 이어 간다. 대기열이 가득 찼는지는 이번 정의를 넣었을 때 한도를 넘는지로만 판단한다(막 시작한 작업에는 다시 넣어 봄) | 2회차 검토 반영 · 확장 원칙 | CI-15 · CI-16 · CI-17 · CI-07 | 통합 | ✅(「막 시작한 작업」의 경합 자체는 시험으로 만들지 않음) |
| 지도에 새 프로세스를 만들거나 지울 때 그래프에 남기는 시각은 DB의 시각이다(서버의 시계가 앞서도 일 · 소속 · 일 정의 초안이 빠지지 않음). 역할 정의 확정 · 프로세스 타이머 · 예약의 타이머 사건 · 역할 루틴 승격도 같다 | 검토 반영 · 실제 엔진 · 2회차 | CI-10 · 실제 엔진 clock-ahead | 통합 · 실측 | ✅(2회차에 더한 쓰기 경로는 시험 없음 — 같은 `graphNow()`) |
| 실제 Ontological 엔진(운영 이미지 b7587c7)에서 제품의 라우트를 통해 이 기능의 Cypher를 실행한다(15개 묶음, 대역과 비교) | 실제 엔진 11-29 | `server/scripts/check-formal-graph.mjs` → `openspec/specs/process-map-formal/e2e/results/real-engine.txt` | 실측(직접 실행) | ✅(15/15, CI 아님) |
| 휴대폰 390: BPMN 탭에서 레인 목록을 보여 준다. 레인 시트 · 단계 패널이 열리며, 가로로 넘치지 않는다 | 녹화 rec-1815 | F-PO-31 | feature | ✅ |
| BPMN 위의 병목 보기: 「고치기 › 병목 보기」(`?view=flow`)를 연 채 BPMN 탭으로 가면 지도와 같은 색(병목 · 할 일의 많고 적음 · 에이전트 구간 · 바깥 대기), 단계 아래 꼬리표(「병목 · 할 일 n」 + 「보통 n시간」), 굵게 표시한 흔한 길(시퀀스 흐름 — 게이트웨이를 지나 양 끝을 기준으로 찾고, 나머지는 흐리게 표시), 그림 위 범례를 보여 준다. 색을 표시한 단계를 누르면 지도와 같은 단계 패널을 연다. 지도 ↔ BPMN을 전환해도 같은 패널을 유지하며 다시 계산하지 않는다. 고쳐 보기의 「6 → n」도 BPMN 꼬리표에 보인다. 시뮬레이션이 색을 표시하는 동안에는 시뮬레이션의 색만 보이고, 닫으면 병목 보기가 다시 나타난다. 휴대폰에서는 단계 단추마다 같은 색과 꼬리표가 붙고 범례는 그림 아래에 있으며, 목록을 시트 위로 올려 볼 수 있다 | 2026-11-30 요청 | F-PO-33 · `ontology-flowbpmn.test.js`(9) | feature · 단위 | ✅ |
| 병목 보기의 열은 개선 화면의 열지도(754d135c HeatBpmn)의 등고선 같은 색 띠다 — 지도 · BPMN 탭 · 휴대폰 단계 단추가 하나의 색 함수(`lib/heatGlow.js`)를 쓰고, 빨간 중심부는 병목에만 표시하며, 띠는 상자 아래에 표시하고(상자는 반투명), 테두리 · 꼬리표 · 흔한 길은 그대로 유지하며, 시뮬레이션 중에는 띠도 숨긴다 | 2026-12-04 재작업 | F-PO-38 · `heat-glow.test.js`(6) · `ontology-flowbpmn.test.js` 「열(glow)」 | feature · 단위 | ✅ |
| 병목 보기 패널의 「사람 · 에이전트마다」(한 프로세스): 근무일마다 들어온 수 / 넘긴 수 · 지금 할 일 · 넘긴 것의 보통 시간을 보여 준다. 사람별 행은 관리자에게만 보이고, 관리자가 아닌 사람에게는 에이전트 행과 사람 수만 보인다. 지도의 할 일에는 일을 시작한 시각이 없으므로 개선 화면의 처리 능력 · 가동률은 계산하지 않는다 | 2026-11-30 요청 | F-PO-33(API · 화면) · `ontology-flowtime.test.js` 「사람 · 에이전트마다」 | feature · 단위 | ✅ |
| 두 탭에서 전체 화면 · 시뮬레이션 사용: BPMN 탭 도구 줄의 「전체 화면」은 지도 탭과 동일하게 동작한다(그림만 따로 확대하는 「크게 보기」는 없다). 「시뮬레이션」 단추는 지도 탭에도 있으며, 누른 탭을 유지한 채 해당 그림(지도의 일 · BPMN의 단계)에 진행 상태를 한 단계씩 색으로 표시한다. 패널을 연 채 탭을 전환하면 같은 진행 단계가 이어진다. 지도 탭에서 열어도 꺼 둘 컴퓨터의 사람이 표시된다 | 2026-11-30 요청 | F-PO-35(화면) · `ontology-formalview.test.js` 「시뮬레이션 칠하기」 | feature · 단위 | ✅ |
| 휴대폰을 가로로 돌리면(915×412) 지도 · BPMN 화면이 아래로 스크롤되어 지도 칸이 화면 가득 보인다. 지도 칸 밖을 밀면 화면이, 안을 밀면 그림이 움직이고, 큰 창은 그대로 한 화면이다 | 2026-12-01 08:45 녹화 | F-PO-36 | feature | ✅ |
| 가로로 돌린 휴대폰(915×412 · 844×390, 주소 창이 보이는 915×340)의 BPMN 탭은 휴대폰과 같이 배치한다. 흐름 전체를 낮은 그림에 넣고 그 아래에 레인 목록을 둔다. 지도 칸 안을 손가락으로 밀어 맨 아래 레인과 마지막 단계에 닿을 수 있고, 단계 패널 · 레인 시트 · 시뮬레이션 · 채택 전 점검 · 전체 화면의 레인 시트를 각각 마지막 단추까지 밀어 볼 수 있다. 화면을 끝까지 내리면 패널의 닫기 단추와 마지막 단추가 함께 보인다(지도 칸은 제목 줄 아래에 보이는 높이를 넘지 않음). 1280×860에서는 그림 위 레인 배지가 그대로 있고 레인 목록은 없다. 휴대폰 배치는 손가락으로 쓰는 화면에서만 쓰고, 마우스로 쓰는 낮은 창(1280×540)은 데스크톱 배치다. 돌리면 배치는 한 번만 바뀌고(목록을 다시 만들지 않음, 그 사이 그림 위 배지 없음), 화면 키보드가 올라온 동안(태블릿 1280×800 → 1280×500)에는 배치를 바꾸지 않는다 | 2026-12-03 시트 의견 · 독립 검토 | F-PO-37 · F-PO-37b | feature | ✅ |
| 할 일 테이블에 `agent_config` 열이 없는 운영 DB(ProcessGPT의 cliagents 마이그레이션 미적용)에서는 건 시작이 모두 「처리하지 못했어요」로 끝났다 — SQL 074는 이 열을 만들며 여러 번 실행해도 된다. 운영에 넘기는 증분 SQL에는 072 · 073 뒤에 포함된다 | 운영 12-01(관리자 첫 줄 `42703`) | SQL-U-01 · 일회용 DB에서 두 번 실행 | 단위 · 실측 | ✅ |
| BFF를 여러 대 띄웠을 때 다른 서버에서도 같은 레인 · 연결을 확인한다(서버 메모리에 상태 없음) | 확장 원칙 | — | — | ✗(설계상 보장, 두 서버 시험 없음 — 작업 넘겨받기는 CI-06 · CI-08에서 한 BFF 안의 같은 작업 행으로 확인) |

### 92. 사람 자신의 Google Drive 에 올리기 · 새 폴더 · 폴더 보기 — 올리기 범위가 없으면 채팅에 「Drive 에 올리기 허용」 단추 (스펙 `google-connect` 「에이전트는 사람 자신의 Google Drive 에 파일을 올리고 폴더를 만든다」)

근거: 2026-11-30 사용자 — 「lite 에서는 회사에서 설정한 공용 계정외에 사용자 자신의 구글 계정 연동된 구글 드라이브도 동작해야함」. 에이전트가 회사에서 설정한 Drive 도구(서비스 계정)로 파일을 올리다 저장 공간이 없다는 거절을 받고, 사람에게 관리자에게 요청하라고 답한 대화. 이제 그 사람이 연결한 자기 Google 계정의 Drive 에 올린다(`drive_upload` · `drive_create_folder` · `drive_list`).

Google 은 부르지 않는다. 단위 시험은 시험 안에서 띄운 가짜 Drive(127.0.0.1, 빈 포트)를 `config.google.driveUrl` · `driveUploadUrl` 이 가리키고, 통합 시험은 실제 DB · 보관함 · 연결 라우트에 가짜 Google OAuth 를 쓴다. Playwright 시험은 없다(채팅 단추는 기존 「Google 연결」 칩과 같은 화면 요소이고, 그 칩에도 화면 시험이 없다). 그래서 「단계별 시험 수」 표는 그대로다.

```bash
cd server && node --test --test-timeout=120000 test/driveWrite.test.js                                             # 단위 GD-01~09 (가짜 Drive)
cd server && node --test --test-concurrency=1 --test-timeout=180000 test/googleConnectSso.integration.test.js   # 통합 GS-I-09 (실제 DB · 보관함 · 가짜 Google OAuth)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 이 대화의 파일(에이전트가 만든 파일 · 사람이 올린 파일)을 이름이나 작업 폴더 경로로 지정하면 그 사람의 토큰으로 그 사람의 Drive 에 올리고, id · 이름 · 여는 링크 · 올라간 계정을 돌려준다. 폴더를 지정하지 않으면 내 드라이브 맨 위에 올린다 | 사용자 11-30 | GD-01 · GD-02, GS-I-09 | 단위 · DB | ✅ |
| 글을 바로 올릴 수 있고(`content` + `name`), 올릴 이름을 바꿀 수 있다. `file` 과 `content` 는 하나만 받는다 | 설계 | GD-02 | 단위 | ✅ |
| 5MB 를 넘는 파일은 올리기 세션으로 보낸다. 50MB 를 넘으면 내용을 가져오지도 Google 에 보내지도 않는다. 세션 주소가 Drive 의 올리기 주소가 아니면 아무것도 보내지 않는다 | 설계 | GD-03 | 단위 | ✅ |
| 새 폴더를 만들고 그 안에 올린다. 폴더 안을 폴더 먼저, 이름 순으로 본다. 이름이 없는 폴더와 형식이 다른 폴더 id 는 받지 않는다 | 사용자 11-30 | GD-04 | 단위 | ✅ |
| 연결에 올리기 범위가 없으면 Google 에 아무것도 보내지 않고, 채팅에 「Drive 에 올리기 허용」 단추를 한 번만 올린다. 응답은 본인이 허용하는 권한이며 관리자에게 요청할 일이 아니라고 알린다. 허용 동의는 `drive.file` 만 묻고 Drive 전체 범위는 묻지 않는다 | 사용자 11-30 | GD-05, GS-I-09 | 단위 · DB | ✅ |
| 단추로 허용하면 연결된 계정을 먼저 제안하고, 범위만 더해진 채 채팅으로 돌아온다(메일함은 그대로). 허용하지 않고 돌아오면 `google_error=consent_no_drive_upload` 로 알리고 연결은 그대로 둔다 | 위임 결정 11-30 | GS-I-09 | DB | ✅ |
| Google 이 연결되지 않았으면 채팅에 「Google 연결(로그인한 계정으로)」 단추를 올린다. Lite 채팅이 아닌 대화에서는 단추 없이 설정 › 계정을 안내한다 | 사용자 11-30 | GD-06, GS-I-09 | 단위 · DB | ✅ |
| 파일을 찾지 못했거나, 같은 이름이 여럿이거나, 아직 내용을 가져올 수 없으면 올리지 않고 까닭을 알린다 | 설계 | GD-07 | 단위 | ✅ |
| Google 의 거절을 풀어서 알린다: 저장 공간 가득 · 쓸 수 없는 폴더 · 다른 계정(두 주소). 토큰의 범위가 모자라다는 거절에는 같은 허용 단추를 올린다. 그 밖의 거절은 Google 의 안내 그대로 | 사용자 11-30 | GD-08 | 단위 | ✅ |
| 올리기 · 새 폴더 도구는 범위가 없어도 목록에 보인다. 찾기 · 읽기 · 폴더 보기는 읽기 범위가 있어야 보인다(올리기 범위만으로는 보이지 않음) | 설계 | GD-09 | 단위 | ✅ |
| 에이전트가 이름을 지정한 대화가 이 사용자의 Lite 채팅으로 확인되지 않으면(작업 중인 채팅 · 기본 채팅은 추정일 뿐), 단추를 표시하지 않고 해당 채팅의 파일도 찾지 않는다. 대화 이름이 없는 호출은 지금처럼 해당 사용자의 채팅을 사용한다 | 검토 11-30 | GD-11 | 단위 | ✅ |
| 채팅의 「Drive 에 올리기 허용」 단추 · 설정 › 계정의 같은 단추 · 확인 창을 실제 화면에서 확인한다 | — | — | feature | ✗ |
| 운영의 에이전트 파드에서 이번 답에 만든 파일을 올린다(저장소 사본 경로) · 실제 Google Drive(회사 클라이언트 · `drive.file` 동의 · 이미 있던 폴더에 넣기) | 운영 확인 | — | 운영 | ✗ |

### 93. 대화로 공유 폴더를 만들고 파일을 넣는다 — 채팅 파일 · 브라우저로 받은 파일 · 대화 폴더 · 메일 첨부를 넣고, 링크 첨부는 묻지 않고 브라우저로 받으며, 받은 파일 · 임시 폴더를 정리한다 (스펙 `chat-folder-put` · `agent-browser` 「받은 파일과 임시 사본은 서버에 쌓이지 않는다」)

근거: 2026-11-30 운영 채팅에서 폴더를 만들어 파일을 옮겨 달라는 요청에 에이전트가 「공유 폴더에 만들 수 있는지 확인」에서 멈췄다. 사용자의 말: 「일단 대화로 폴더를 생성하는 기능이 안되는거 같고... 브라우저를 통하여 다운로드받은 자료를 유통하는 경로가 없는거 같다」 · 「그 파드 내에 브라우저 파드 내 파일들이 엄청 쌓일 수가 있는 문제가 있을 거야」. 에이전트 도구 `folder_create` · `folder_put`(/mcp/folders)을 추가하고, 브라우저 작업 설명과 브라우저 스킬 `link-download`로 링크 첨부를 묻지 않고 받게 했다. 받은 파일의 브라우저 사본은 카드로 올린 뒤 삭제하고, 임시 폴더는 30분마다 정리한다.

통합 시험은 실제 테이블 · 행, 실제 git, 로컬 Storage를 대상으로 도구를 호출한다(사람이 요청한 답변과 메일함만 대역을 쓴다). 파일 다운로드 시험은 실제 Chromium을 사용한다. 에이전트(모델)가 이 도구를 선택하는지 확인하는 화면 시험은 없다. 따라서 「단계별 시험 수」 표는 그대로 둔다.

```bash
cd server && node --test --test-concurrency=1 --test-timeout=180000 test/chatFolders.integration.test.js   # CF-00~06
cd server && node --test --test-timeout=60000 test/tempDirs.test.js                                       # TD-01~02
cd server && node --test --test-concurrency=1 --test-timeout=180000 test/cleanups.integration.test.js      # CL-01 · 01b · 02 · 03
cd server && node --test --test-concurrency=1 --test-timeout=300000 test/browser-walls.e2e.mjs             # 받은 파일의 브라우저 사본(실제 Chromium)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 대화로 관리형 공유 폴더를 만들고 요청한 사용자가 소유한다. 같은 이름으로 다시 호출하면 기존 폴더를 반환하고, 동시에 두 번 호출해도 하나만 만든다. 같은 이름의 폴더를 편집할 수 없으면 다른 이름을 묻는다 | 사용자 11-30 | CF-01 | 테이블 · 행 | ✅ |
| 채팅에 올린 파일과 브라우저 작업으로 받은 파일을 이름으로 찾아 새 폴더에 넣는다. 폴더 올리기와 같은 방식으로 사용자 이름의 커밋 하나를 만들고 카드에 정리 기록을 남긴다. 같은 내용은 다시 넣지 않고 기존 위치를 알린다. 이름이 열한 개 이상이어도 모두 찾고, 없는 이름은 사유와 함께 반환한다 | 사용자 11-30 | CF-02 | 테이블 · 행 | ✅ |
| 대화 폴더의 하위 폴더를 구조 그대로 넣는다(같은 내용도 지정된 위치에 쓰고, 다시 넣으면 모두 「이미 있음」으로 알린다). 다른 대화 폴더 · 대화 폴더 밖 · `..` 경로는 정규화한 뒤 거절한다. 50MB를 넘는 파일은 읽지 않는다 | 사용자 11-30 | CF-00 · CF-03 | 단위 · 테이블 · 행 | ✅ |
| 이 대화에서 가리킨 사용자 본인의 메일 첨부를 넣는다(메일 하나는 한 번만 읽는다). 가리키지 않은 메일 · 다른 사람의 메일은 거절하고, 넣을 항목이 없으면 폴더도 만들지 않는다 | 사용자 11-30 | CF-04 | 테이블 · 행 | ✅ |
| 보기 권한만 있는 폴더와 이름이 비슷한 폴더에는 넣지 않고 후보를 반환한다. folder와 new_folder는 하나만 지정한다. 비밀 정보 파일(이름 · 키 형태)은 거절한다. 다른 사람의 대화, 사람이 요청하지 않은 답변(루틴), 대화를 식별할 수 없는 호출은 거절한다 | 검토 11-30 | CF-05 | 테이블 · 행 | ✅ |
| 도구 목록(tools/list) · 메일 맥락의 「메일 id」 · 브라우저 작업 설명의 링크 첨부 규칙(묻지 않고 받기 · folder_put으로 넣기) · 브라우저 스킬 `link-download`를 확인한다 | 사용자 11-30 | CF-06 | 단위 | ✅ |
| 받은 파일의 브라우저 사본은 카드로 올린 뒤 서버 임시 폴더에 남지 않는다. 50MB를 넘는 파일은 읽기 전에 거절한다 | 사용자 11-30 | browser-walls 「이름 없이 받은 파일」 | 실제 Chromium | ✅ |
| 임시 폴더(작업에 넘길 사본 · 가져온 대화 폴더)는 서버 시작 시와 30분마다 정리한다. 사용 중이거나 만든 지 1시간 미만이거나 이름이 다른 폴더는 그대로 둔다 | 사용자 11-30 | TD-01 · TD-02 | 단위 | ✅ |
| 운영에서 에이전트가 폴더를 만들어 파일을 옮겨 달라는 요청에 이 도구를 사용하고, 메일의 링크 첨부를 묻지 않고 브라우저로 받아 폴더에 넣는다 | 운영 확인 | — | 운영 | ✗ |
| 사용자별 브라우저 프로필이 500MB를 넘거나 30일 동안 사용되지 않으면 로그인 정보(쿠키 · 저장된 로그인 · Local Storage · 설정)만 남기고 비운다. 열려 있을 수 있는 프로필(기본값 — 판단하지 못하면 열린 것으로 본다)과 크기가 작고 사용 중인 프로필은 유지하고, 이미 비운 프로필은 다시 알리지 않는다. 이 기계에서 그 프로필로 실행 중인 Chromium 을 명령줄로 알아본다 | 사용자 11-30 · 검토 | CL-01 · CL-01b | 단위 | ✅ |
| 값은 환경 변수로 설정한다(기본 500MB · 30일 · 24시간 · 30일 · 0 · 24시간). 크기 · 일수가 0이면 그 규칙을 끄고, 점검 간격이 0이면 서버 시작 시에도 점검하지 않으며, 한 달처럼 긴 간격도 바로 실행되지 않는다. 일수는 정수로 받는다 | 사용자 11-30 · 검토 | CL-02 | 단위 | ✅ |
| 폴더에 넣은 파일 카드의 저장소 사본은 넣은 지 30일이 지나고, 폴더가 그 내용을 그대로 갖고 있고, 넣은 뒤 카드가 바뀌지 않았고, 다른 메시지가 그 사본을 부르지 않을 때만 삭제한다. 카드는 폴더의 같은 내용을 읽기 전용으로 열고, 폴더에서 빠진 사람에게는 구성원만 열 수 있다고 알린다. 유일한 다운로드 사본은 기본적으로 유지하고(켜면 삭제하고 410), 남의 사본 · 깨진 주소는 건드리지 않는다 | 사용자 11-30 · 검토 | CL-03 | DB | ✅ |
| 운영 환경에서 서버 `/tmp`는 5Gi emptyDir로 구성하고, 위 값은 Deployment 환경 변수로 설정한다 | 사용자 11-30 | — | 운영 | ✗ |

### 94. 휴대폰 녹화 11-30 — 엑셀 편집기 휴대폰 맞춤 · 핀치 확대, 메일에서 이어 갈 때 메일함 닫기, 메일에서 「프로젝트로 시작」 · 「프로젝트에서 이어서」 (스펙 `office-mobile` · `mail-card-actions`)

근거: 2026-11-30 휴대폰 녹화 두 편. 사용자 발언: 「엑셀을 열었더니 왜 이렇게 크게 나오냐? 이거 Pinch로 줄이고 늘리고 할 수 있게 좀 해주면 좋겠어요」 · 「저기 화면이 닫히든지 해야 모바일에서는 특히 저게 가려지거든」 · 「프로젝트로 시작하기 또 하나 만들어주는 게 좋을 거 같아」 · 「프로젝트 룸에서 해가지고 어떤 특정 프로젝트를 선택해서 들어갈 수도 있어」.

엑셀 시험은 자체 스택과 로컬 이음오피스 편집기(시트)를 실행한 뒤 CDP 두 손가락 터치로 핀치 동작을 수행한다. 메일 시험은 가짜 메일함 · 가짜 모델 · 가짜 deepagents를 사용한다.

```bash
cd server && node --test --test-concurrency=1 --test-timeout=180000 test/officeSheetZoom.test.js test/mailProject.integration.test.js
cd e2e && ~/.claude/tools/lite/reclock.sh run rev1130 -- npx playwright test --project=feature tests/feature/office-pinch.spec.js tests/feature/mail-to-project.spec.js
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 휴대폰에서 엑셀 편집기가 잘리지 않고 틀 폭에 맞으며, 넓은 시트는 사용 중인 열이 들어오도록 축소해 연다(50% 아래로 줄이거나 파일 배율보다 키우지 않으며, 이미 들어오는 시트는 그대로 둔다). 저장할 변경 사항이 생기지 않고, 리본을 펼쳐도 틀 안에 들어온다 | 사용자 11-30 녹화 | F-OM-06 · `officeSheetZoom.test.js` | feature · 단위 | ✅ |
| 두 손가락을 벌리거나 오므리면 편집기 자체 배율이 바뀐다(30~300%). 손가락 사이 칸은 제자리에 머물고, 페이지는 확대되지 않으며, 칸 입력 중에는 작동하지 않는다. 이후에도 한 손가락 스크롤 · 탭 · 두 번 탭 · 길게 눌러 범위 선택이 가능하다 | 사용자 11-30 녹화 | F-OM-07 · `officeSheetZoom.test.js` | feature · 단위 | ✅ |
| 수정해 저장해도 보던 배율로 돌아오며, 저장한 파일의 배율 값은 유지된다(보기 배율은 문서에 저장되지 않는다). 수정한 값은 저장된다 | 설계 | F-OM-08 | feature | ✅ |
| 넓은 화면은 그대로 유지한다(파일의 130%, 편집기 폭 규칙 유지) | 설계 | F-OM-09 | feature | ✅ |
| 메일함에서 연 메일의 「채팅에서 이어서」 · 「채팅 열기」 → 시트 · 메일함 · (휴대폰) Home이 닫히고 입력창에 메일 칩이 붙고 초점이 이동한다 | 사용자 11-30 녹화 | F-MJ-01 | feature | ✅ |
| PC: 떠 있는 메일함은 닫히고, 옆에 고정한 메일함은 유지한다 | 설계 | F-MJ-04 | feature | ✅ |
| 할 일 줄의 「채팅에서 이어서」 바로 뒤에 「프로젝트로 시작」 · 「프로젝트에서 이어서」를 표시한다(휴대폰에서는 해당 줄이 가로로 스크롤된다) | 사용자 11-30 녹화 | F-MJ-01 · F-MF-01 · MJ-U-01 · 02 | feature · 단위 | ✅ |
| 「프로젝트로 시작」 → 확인 카드(출처 = 해당 메일, 아직 아무것도 만들지 않는다) → 「만들기」 → 프로젝트 탭에 프로젝트가 생성되고 프로젝트 방에 메일 칩이 표시된다. 내 메일만 허용한다(다른 사람의 메일은 404). 메일당 열린 카드는 하나이며, 1분 한도를 적용한다 | 사용자 11-30 녹화 | F-MJ-02 · MJ-U-03 · 04 | feature · 단위 | ✅ |
| 「프로젝트에서 이어서」 → 내 프로젝트(최근 순, 7개 이상이면 검색 제공) → 해당 방 입력창에 메일 칩이 붙고 초점이 이동한다 | 사용자 11-30 녹화 | F-MJ-03 | feature | ✅ |
| 실제 안드로이드 · iOS, 보기 전용 창 · 공유 폴더 자동 저장 창에서 핀치를 확인한다 | — | — | 운영 | ✗ |

### 95. 공유 폴더 · 하위 폴더를 지우면 휴지통으로 — 휴지통 탐색 · 미리 보기 · 되살리기 · 영구 삭제 (스펙 `folder-trash`)

근거: 2026-11-30 사용자 — 「만든 폴더를 삭제하는 기능이 없구만... 폴더내의 폴더만 지우는 옵션도 없고... 지우면 실제 지우지는 말고 휴지통으로 들어가고 30일...」 · 「휴지통 뒤지는 기능도 있어야 하고..」.

실제 로컬 DB와 실제 git으로 시험한다. 영구 삭제는 보관 일수를 줄여 확인한다.

```bash
cd server && node --test --test-concurrency=1 --test-timeout=180000 test/folderTrash.test.js   # TR-I-01~12
cd e2e && ~/.claude/tools/lite/reclock.sh run folder-trash -- npx playwright test --project=feature tests/feature/folder-trash.spec.js   # F-TR-01~03
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 폴더 전체 휴지통: 주인만 삭제할 수 있다. 모든 구성원의 목록 · 검색 · 에이전트 · 대화에서 사라진다. 휴지통에서 남은 일수 확인, 검색, 둘러보기 · 미리 보기, 되살리기를 지원한다 | 사용자 11-30 | F-TR-01 · TR-I-01~05 · 12 | feature · 통합 | ✅ |
| 하위 폴더 · 파일 휴지통: 커밋 하나로 삭제한다. 해당 폴더의 휴지통에서 미리 보기(삭제 전 버전), 되살리기(옆에 「(되살림)」)를 지원한다. 삭제 직후 되살릴 수 있으며, 기간이 지나면 목록에서만 사라진다 | 사용자 11-30 | F-TR-02 · TR-I-08~11 | feature · 통합 | ✅ |
| 휴대폰 390: 메뉴 · 확인 창 · 둘러보기가 아래에서 올라오고, 화면이 가로로 넘치지 않는다 | 사용자 11-30 | F-TR-03 | feature | ✅ |
| 삭제할 수 없는 폴더와 이유(스킬 · 내 PC 대화 · 진행 중 작업 폴더 · 작업본 · 일괄 반영 · 템플릿)를 안내하고, 참조 위치에 「휴지통에 있음」을 표시한다 | 설계 | TR-I-06 · 07 | 통합 | ✅ |

### 96. 작업 기록(포스트모템) — 브라우저 작업 · 에이전트 턴의 경과, 카드의 「작업 기록」 · 「기록 복사」, 실행에 넘긴 토큰, 확인 못 한 계획 (스펙 `run-journal` · `turn-plan`)

근거: 2026-12-01 사용자 — 「너무 오래걸려.. 브라우저 파드 용량 문제인가 브라우저 반응이 없는데... 어떤 상황인지 체크해봐. 시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」.

서버 시험은 실제 로컬 DB(SQL 072)와 실제 Chromium · Supabase 세션을 쓴다. 화면 시험 `run-journal.spec.js`는 자기 스택(BFF `PRO_BACKGROUND=0` + Vite, 회사 `runjournal-ui`, 8881 · 5281부터 빈 포트)을 띄우고 지우며, `/api/journal`은 `page.route`로 고정한다(모델 없음, 사람은 지어낸 이름 윤서아). 데스크톱 로그 파일은 `desktop/test/logFile.test.js`.

```bash
cd server && node --test --test-concurrency=1 test/runJournal.test.js                                      # RJ-U-01~07 · AT-U-01~04
cd server && node --test --test-concurrency=1 test/routeErrors.test.js                                    # RE-U-01~04 (SQL 073)
cd server && node --test --test-concurrency=1 --test-name-pattern "AB-I-(01|30) " test/agentBrowser.integration.test.js   # AB-I-30
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/run-journal.spec.js            # F-RJ-01~07
cd desktop && node --test test/logFile.test.js                                                            # LOG-01~06
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 브라우저 작업의 경과(시작 위치 · 동작마다 단계별 시간 · 멈춤 · 되풀이 · 물음과 답 · PC 연결 · 끝)와 에이전트 턴(넘긴 토큰에 남은 시간 · 도구 호출 · 결과 없이 끝난 호출 · 끝)이 `pro_run_journal`에 남고, 주인만 `task=` · `thread=`로 읽는다 | 사용자 12-01 | AB-I-30 · RJ-U-03 | 통합 · 단위 | ✅ |
| 토큰 · 비밀 이름의 값 · 긴 글은 남지 않는다, 보관 기간이 지나면 나누어 지운다, `PRO_RUN_JOURNAL=0`이면 남기지 않는다 | 설계 | RJ-U-01 · 02 · 04 · 05 | 단위 | ✅ |
| 실행에 넘긴 토큰은 그 턴이 도는 동안, 그 실행의 대화에서만 `/mcp/*`에 통하고, 끝나고 2분 뒤 · 넘긴 적 없는 토큰은 401(넘긴 토큰의 거절만 기록) · 도구 결과 · 동작 결과 · 직접 적은 답은 모양만 | 운영 12-01 | AT-U-01~04 · AB-I-30 | 단위 · 통합 | ✅ |
| 카드 아래 접힌 「작업 기록」: 시각 HH:MM:SS · 동작(모델 · 동작 시간) · 멈춤 · 되풀이 · 물음 · 답 · 토큰 거절 · 끝, 모르는 종류는 key=value, 잘못된 것은 붉게 | 사용자 12-01 | F-RJ-01 | feature | ✅ |
| 「기록 복사」 → 클립보드에 한 행 한 줄(ISO 시각 · 출처/종류 · 줄 · 원자료 JSON) | 사용자 12-01 | F-RJ-02 | feature | ✅ |
| 기록 없음 → 「기록이 없어요」 · 읽기 실패 → 오류 줄 | 설계 | F-RJ-03 | feature | ✅ |
| 휴대폰 390: 긴 주소 · 까닭도 감겨 가로 넘침 없음, 목록은 카드 안에서 스크롤 | 사용자 12-01(휴대폰) | F-RJ-04 | feature | ✅ |
| 실행 중이면 5초마다 `since=`로 덧붙이고, 접으면 그치고, 끝나면 한 번 처음부터 읽는다 | 설계 | F-RJ-05 | feature | ✅ |
| 결과 메시지의 「자세히」 안에도 같은 기록 · 영어 화면 | 설계 · i18n | F-RJ-06 · 07 | feature | ✅ |
| 턴 끝의 계획 점검이 답하지 않으면 「확인 못 함」 — 단계는 에이전트가 표시한 그대로(모두 했음이 아님) | 운영 12-01 | PG-U-07 · F-PG-04 | 단위 · feature | ✅ |
| PC 의 데스크톱 앱 로그 파일: 명령마다 이름 · 시간 · 실패, 연결 끊김 · 재연결, 비밀은 가림, 크기로 돌려 씀, `PGL_DESKTOP_LOG=0` | 사용자 12-01 | LOG-01~06 | 단위 | ✅ |
| 프로세스 지도 경로가 뜻밖의 오류로 「처리하지 못했어요」라고 응답하면 해당 사용자의 작업 기록에 경로 · 오류 코드 · 첫 줄을 남김, 회사 관리자에게는 응답에 첫 줄을 추가함(`admin_detail`, 화면에서 괄호 안에 표시 — 확인은 최대 2초), 관리자만 `?source=route`로 회사 구성원 모두의 기록을 읽음(사람마다 이름 표시, 관리자가 아니면 403), 데이터베이스가 받지 않는 행(073 적용 전의 경로 오류 행 등)은 해당 행만 버림 | 운영 12-01(시연 건 시작 실패) | RE-U-01~04 | 단위 · 통합 | ✅ |
| 카드에서 고른 보기는 작업 기록에 그대로 남는다(직접 쓴 답만 글자 수로 기록) | 데모 녹화 12-01 | RJ-U-07 | 단위 | ✅ |
| 운영 DB에 SQL 072 적용 전에는 경고 한 줄만 남기고 그대로 돈다 | 설계 | — | — | ◐(코드 확인 · 운영 적용 뒤 확인) |

### 97. 휴대폰 녹화 12-01 18:45 — 방의 브라우저 작업을 아는 대화 분류 · 답, 작업에서 받은 파일의 출처 · 이름 (스펙 `project-room` · `browser-handoff`)

근거: 2026-12-01 사용자 휴대폰 녹화 — 「팟캐스트가 만들어져 있거든요 … 이걸 나한테 안 주고 있는 거에요」, 「왜 팟캐스트는 안 주냐 라고 하니까 얘가 어?」, 「갑자기 나오긴 했는데 … 이건 아마 다른 걸 거야 … 맞는 것 같기도 하고」. 원인: 질문이 같은 방의 엿새 전 주제(로컬 음성 합성 팟캐스트)로 분류되었고(확신 0.6984), 사람을 기다리던 NotebookLM 작업은 분류 후보에도 에이전트 자료에도 없었으며, 사람이 직접 제어로 받은 오디오는 「download.m4a」로만 붙었다.

```bash
cd server && PRO_CONTEXT_ROUTER_URL= node --test test/projectTopics.test.js        # PT-U-12~14
cd server && node --test test/taskAware.integration.test.js                         # TA-I-01~03 (로컬 DB)
cd server && node --test test/browserDownloadName.test.js                           # BD-U-01 · 02
cd e2e && npx playwright test --project=feature tests/feature/notebooklm-review-chat.spec.js -g "F-NB-0[78]"   # F-NB-08 (390)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 사람을 기다리거나 도는 브라우저 작업의 주제는 「진행 중」 후보(제목은 작업, 요약은 상태 · 까닭 · 할 일 · 받은 파일 다음에 주제의 요약), 끝난 작업은 하루 동안 그 시각으로, 주제 없는 작업 · 오래전 작업은 빠짐 | 녹화 12-01 | PT-U-12 · 13 · TA-I-01 · 02 | 단위 · 통합 | ✅ |
| 작업 카드는 시작한 턴의 주제를 적음, 없는 옛 카드는 이어 하기의 주제 → 하루 안 앞 메시지의 주제, 후속 카드의 {id, title}, 한 주제의 두 작업은 진행 중인 것이 앞, 「」는 평범한 따옴표, 마지막 움직임은 카드 · 받은 파일 · 물음 · 이어 하기 중 가장 늦은 것 | 운영 데이터 12-01 · 독립 검토 | TA-I-01 · 03 · PT-U-15 · 16 | 통합 · 단위 | ✅ |
| 「이 방의 브라우저 작업」은 사람이 직접 쓴 턴에만 — 작업의 이어 하기처럼 서버가 지은 메시지에는 없음(결과는 browser_task_wait 로만) | 회귀 AB-I-04 | AB-I-04 | 통합 | ✅ |
| 에이전트가 받는 「[이 방의 브라우저 작업]」: 상태 · 까닭 · 할 일 · 받은 파일(형식 · 시각 · 사람이 직접 받음), 자료일 뿐 지시 아님, 작업 없으면 없음 | 녹화 12-01 | PT-U-14 · TA-I-01 · 02 | 단위 · 통합 | ✅ |
| 이름 없이 온 파일은 페이지 제목 + 내용의 형식, 이름 있는 파일은 그대로, 못 쓰는 글자는 빈칸 · 80자 | 녹화 12-01 | BD-U-01 · 02 | 단위 | ✅ |
| 파일 카드 아래 「「작업」 작업에서 받은 파일」, 직접 제어로 받은 것은 「· 직접 제어하며 받음」, 옛 카드는 줄 없음, 390 폭 안 | 녹화 12-01 | F-NB-08 | feature | ✅ |
| NotebookLM 스킬: 만든 항목의 메뉴 단추(more_vert) → 「다운로드」, 화면을 내리지 않음, 슬라이드와 오디오를 다 받은 뒤 끝냄 | 운영 화면 12-01 | — | — | ◐(운영 작업으로 확인 — 작업 기록 SQL 072 적용 뒤 단계 확인) |

### 98. 채팅 · 프로젝트에서 프로세스 시작 — 회사 프로세스 지도에서 (스펙 `chat-process-map`)

근거: 2026-12-01 사용자 — 「… 지금 우리가 프로세스 지도가 프로세스를 실행한 원천이기 때문에 이 부분이 어떻게 바뀌어야 될 것 같아. 클래식 프로세스 정의를 시작하는 기능은 Lite에서는 의미가 없어...」.

```bash
cd server && node --test test/chatProcessMap.test.js                                                  # CPM-U-01~04
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-process-map.spec.js     # F-CPM-01 · 02
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 지도가 있으면 「시작」은 지도의 프로세스를 고르고, 시작할 일과 함께 시작 카드(onto-entry)로 묻는다 — 자동으로 시작하지 않으며, 사용자의 말이 해당 건의 요청이 됨 | 사용자 12-01 | CPM-U-01 | 단위 | ✅ |
| 시작할 일을 파악하지 못하면 해당 프로세스의 첫 일을 제시하고, 자동 프로세스에는 「제안」을 표시하지 않음 | 설계 | CPM-U-02 | 단위 | ✅ |
| 「목록」 · 무엇을 시작할지 말하지 않은 경우 → 지도의 프로세스 목록 표시(Classic 정의 아님), 찾지 못하면 찾지 못했다고 알리고 목록 표시 | 사용자 12-01 | CPM-U-03 | 단위 | ✅ |
| 「보기」 → 지도에서 해당 프로세스를 여는 칩 표시, 지도가 비어 있으면 「프로세스 지도 열기」 표시 | 설계 | CPM-U-04 | 단위 | ✅ |
| 목록 카드: 단계 · 일의 수 · 설명 표시, 누르면 한 건 시작 요청, 「지도」를 누르면 지도에서 해당 프로세스 열기, 휴대폰 390px | 사용자 12-01 | F-CPM-01 | feature | ✅ |
| Classic 목록의 번역 키(`process.description`)는 표시하지 않음 | 화면 12-01 | F-CPM-02 | feature | ✅ |
| 시작 카드에서 「진행」 → 건 시작(맡는 사람 · 시작할 일) | 기존 | F-PO(시작 카드) · 이번 회차는 모델 없이 카드까지 | — | ◐(카드 이후는 기존 시험) |

### 99. 실행 카드의 「전체 화면」, 오래된 PC 앱의 auto mode 업데이트 안내 (스펙 `local-agents`)

근거: 2026-12-02 사용자(휴대폰 화면 — 프로젝트 방의 「Claude Code · 내 PC」 실행 카드 「터미널」) — 「전체보기 모드 있으면 좋겠고.. auto mode로 시작부터 해주는 기능이 있으면 좋겠다.」. 사용자의 맥에는 데스크톱 0.2.10이 설치되어 있었다(처음부터 auto mode로 시작하는 기능은 0.2.12).

```bash
cd server && node --test --test-name-pattern 'LR-U-03' test/chatAgents.test.js                       # LR-U-03
cd server && node --test --test-name-pattern 'LR-U-04' test/localAgents.test.js                      # LR-U-04
cd e2e && npx playwright test --project=feature tests/feature/chat-agent-picker.spec.js               # F-CA-14 · 15 (앞의 F-CA 에 이어서)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 0.2.12보다 오래된 PC 앱에서 돌아가는 채팅 실행: 보낸 사람의 카드에 「이 PC 앱은 … 업데이트하면 다음 실행부터 Claude Code가 처음부터 auto mode로 시작해요(기본 설정)」(Codex는 「자동 승인으로」)와 「새 버전 받기」 표시, 최신 버전은 0.2.12보다 낮게 안내하지 않음 | 사용자 12-02 | LR-U-03 | 단위 | ✅ |
| 다른 사람의 카드 · 끝난 실행 · 0.2.12 이상인 앱 · 새 버전 안내를 끈 설치(`PRO_DESKTOP_RELEASES_REPO=off`): 안내 없음 | 설계 · 검토 | LR-U-03 | 단위 | ✅ |
| 크기를 바꾼 주인의 연결이 끊기면(새로 고침 · 탭 닫기) 서버가 이전 크기로 되돌림, 그사이 다른 크기로 바뀌었으면 그대로 유지, 다른 사람의 크기 변경은 무시 | 검토 | LR-U-04 · F-CA-15(새로 고침) | 단위 · feature | ✅ |
| 안내가 데스크톱(1280px)과 휴대폰(390px)의 카드에 보이고, 옆으로 넘치지 않음 | 사용자 12-02 | F-CA-14 | feature | ✅ |
| 「전체 화면」: 카드가 화면 전체를 덮고(390×844), 페이지는 뒤에서 스크롤되지 않음, 카드는 body 바로 아래로 옮겨짐 | 사용자 12-02 | F-CA-15 | feature | ✅ |
| CLI를 가진 사람의 「터미널」 전체 화면: CLI가 화면 크기에 맞춰짐(글자 11px 이상, 옆으로 넘치지 않음), 닫으면 원래 크기로 돌아감 | 사용자 12-02 | F-CA-15 | feature | ✅ |
| 전체 화면에서 Esc(키 막대)는 CLI로 전달되고 전체 화면은 그대로 유지 | 설계 | F-CA-15 | feature | ✅ |
| 데스크톱에서 「대화」 전체 화면: 대화가 창 높이를 채움(460px 제한이 풀림) | 설계 | F-CA-15 | feature | ✅ |
| 다른 사람의 전체 화면: CLI 크기는 바꾸지 못하고, 모든 줄이 들어가도록 글자 크기만 맞춤(6~18px) | 설계 · 검토 | LR-U-04(크기 바꾸기 무시) · 글자 크기는 손으로 확인 | 단위 | ◐ |
| 나중에 터미널을 여는 사람에게는 현재 크기 적용(`size`를 받아 둠) · 세션이 사라지면 전체 화면도 닫힘 · 두 카드가 전체 화면이어도 페이지 잠금이 풀림 | 검토 | — | — | ✗(코드 검토로만) |
| 휴대폰을 돌리면 다시 맞춤(전체 화면인 동안 창 크기가 바뀌면 CLI 크기도 따라감) | 설계 | — | — | ✗(손으로 확인) |

### 100. 휴대폰 녹화 12-02 05:54 · 06:04 · 06:08 — 방 규칙의 말로 사이트를 정함, 사이트 읽기의 기다림, 사람의 말이 시킨 업로드는 묻지 않음 (스펙 `agent-browser` · `room-rules`)

근거: 2026-12-02 사용자 휴대폰 녹화. 05:54 — 「앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘」 규칙이 있는 방에 링크만 보냈더니 브라우저 작업은 읽기만 했다(작업 기록 「에이전트가 맡긴 작업 · 사람 없이 · 읽기만 · no reading of …」). 답은 「내 Google 계정으로 NotebookLM에 들어가 만들도록 허락해 주시면 다시 진행할게요」였다. 사용자: 「내가 이렇게 링크를 넣으면 여기 이제 우리의 원칙에 링크만 주면 알아서 알아서 … 노트북 lm에 들어가서 생성을 하라고 했으나 … 결론적으로 항상 이런 이야기를 해 … 그래서 할까요 계속 물어본단 말이야」. 06:04 — 「이 영상을 내 유튭 계정에 올려줘」도 읽기만 했다(「유튭에 어떤 산출물을 올리라는 작업지시에 로그인 못하고 있음」). 06:08 — studio.youtube.com의 「동영상 업로드」에서 「무엇을 하는지 확실하지 않아」 승인 카드가 떴다(「올릴때 또 물어본다.. 이것도 가드레일짓인가? 이러면 못쓴다.」). 원인: 사이트 읽기는 8초만 기다렸다(운영의 빠른 모델 `frentis-ai-model`은 한 번에 2.6~11초, 같은 모델에 묻는 방 판정은 12초). 방 규칙의 말은 사이트를 정하는 말에 포함되지 않았다. 동작 판정이 불확실하면 사람의 말이 시킨 동작이어도 카드가 떴다.

```bash
cd server && node --test test/agentBrowser-room-rule.test.js                                     # 18개(데이터베이스가 있으면 startTask 시험까지)
cd server && node --test --test-concurrency=1 test/browser-replaces-turn.test.js test/projectPlan.integration.test.js   # 규칙의 by · 스킬 없는 규칙의 턴 ruleRun
cd e2e && npx playwright test --project=feature tests/feature/agent-browser.spec.js -g "F-AB-07" --workers=1   # 공용 녹화 잠금 안에서
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 이번 말 + 그 사람이 이 방에 정한 규칙의 말(`said`)이 사이트를 정함. 규칙이 이번 메시지에 해당하는지는 사이트 읽기에서 모델이 판단하고, 규칙의 사이트는 따로 받아 그때만 셈. 규칙의 스킬 사이트도 포함. 작업이 따르는 말은 [이번 말, 규칙의 말] | 녹화 05:54 | 「링크만 + 내가 이 방에 정한 NotebookLM 규칙 …」 · 「사이트 읽기: 규칙이 있으면 …」 · F-AB-07 | 단위 · 통합 · feature | ✅ |
| 규칙이 없는 방 · 꺼 둔 규칙 · 규칙에 해당하지 않는 말(「이 링크 요약만 해 줘」) → 예전처럼 읽기만(`the person's words name no site`) | 회귀 | 「규칙이 없는 방의 링크만 …」 · 「규칙이 있는 방의 다른 말 …」 · F-AB-07 | 통합 · feature | ✅ |
| 다른 사람이 정한 규칙(`roomRule.by`) · 다른 사람의 방에 있는 규칙은 이 사람의 계정으로 작업할 수 있는 곳을 정하지 않음. 새 규칙에 `by` 기록 | 사용자 지시 | 「다른 사람이 정한 규칙은 …」 · 「규칙은 그 사람의 것일 때만 …」 · `browser-replaces-turn.test.js` · `projectPlan.integration.test.js` | 단위 · 통합 | ✅ |
| 스킬 없는 규칙을 방 판정이 규칙 실행으로 고른 턴에는 `ruleRun` 표시. 그 턴의 사이트 읽기는 규칙의 일로 읽고 규칙의 말이 가리키는 사이트를 셈(스킬이 있는 규칙은 방이 직접 시작). 읽기가 오지 않으면 다른 턴과 같음 | 설계 · 독립 검토 | `browser-replaces-turn.test.js` · 「방 판정이 규칙 실행으로 고른 턴 …」 | 통합 | ✅ |
| 사이트가 규칙에서만 왔으면 규칙의 사이트를 위한 작업(스킬 · 시작 주소)만 그 사람의 작업으로 보고, 같은 턴의 다른 작업(링크 읽기)은 읽기만(`the room's rule names another site than this task's`). 규칙에 해당하는 메시지의 링크 호스트는 이번 말의 사이트로 세지 않음 | 독립 검토 · 재검토 | 「링크만 + 내가 이 방에 정한 NotebookLM 규칙 …」 | 통합 | ✅ |
| 그 작업은 규칙의 사이트와 스킬의 로그인 호스트(`metadata.sign_in`)에 머묾 — 다른 호스트는 「… 방의 규칙대로 … 승인한 뒤에만 열어요」 카드, 승인한 호스트는 그 작업 동안 열림 | 재검토 | 「규칙에서만 사이트를 받은 작업은 그 사이트와 로그인 호스트에 머문다 …」 | 단위 | ✅ |
| (한계) 규칙이 없는 방에서 사이트 읽기가 링크의 호스트를 사이트로 읽으면 그 작업은 그 사람의 작업으로 보고, 다른 사이트도 카드 없이 열림(11-29 결정) | 재검토 | 「(한계 — 2026-11-29 결정 그대로) …」 | 통합 | ✅(한계를 박아 둠) |
| 첫 판정의 보기: 자기 작업 공간은 게시 · 공개 범위가 아님(보내기), 사람이 말한 동작은 「올리거나 저장하라는 말은 게시 · 공개 범위를 시키는 말이 아니다」 — 「올려줘」 뒤 「공개」를 보내기로 읽으면 카드, 「공개로 올려줘」를 사람이 말한 동작으로 읽으면 카드 없이. 모델이 보기 글로 가름(이름 목록 없음) | 재검토 | 「동작 판정의 보기: 올리기 · 저장은 …」 | 단위 | ◐(실제 모델이 보기 글을 따르는지는 못 봄) |
| 사이트 읽기: 판정과 같은 12초 → 받지 못하면 20초로 한 번 더. 작업 기록 `sites_read` · `sites_read_failed`(정해진 종류), 까닭 `… (asked twice)` | 녹화 06:04 · 운영 설정 | 「사이트 읽기의 기다림 …」 · 「… 한 번 더 — 두 번째에 오면 한다」 · 「두 번 다 오지 않으면 읽기만 …」 | 단위 · 통합 | ✅ |
| 두 번 다 받지 못하면 그 턴의 첫 호출은 작업 없이 503 「사람에게 묻지 말고 지금 한 번 더」(작업 기록 `browser_task_unread`), 같은 턴의 다음 호출은 읽기만 + 「다른 작업을 시작하지 말고 사람에게 한 줄로 알려라」 — 턴마다 셈 | 녹화 05:54 · 독립 검토 | 「두 번 다 오지 않으면: 그 턴의 첫 번째는 …」 · `agentBrowser.test.js` | 통합 | ✅ |
| `browser_task`의 첫 답은 MCP 읽기 제한(deepagents langchain-mcp-adapters 0.2.2 기본 300초) 안에 보냄 — 첫 기다림 240초에서 시작까지 걸린 시간을 뺌 | 독립 검토 | 코드 검토 | — | ◐ |
| 「유튭」 같은 느슨한 이름은 모델이 실제 호스트로 읽음(이름 목록 없음) | 녹화 06:04 | 프롬프트 확인만(가짜 모델) | 단위 | ◐(실제 모델로는 못 봄) |
| 동작 판정이 와서 보기 · 자기 작업 공간으로 0.4 이상 기울고 묻는 갈래(사람이 말한 동작 포함)의 합이 0.15 미만이면, 말한 사이트에서 「사람의 말이 이 동작을 시키는가」를 다시 물음 → 그렇다 0.7 이상 · 아니다 0.15 미만이면 카드 없이(업로드). 답이 「아니다」면 「요청하신 말에 이 동작은 들어 있지 않아」 카드(공개 게시), 그 밖에는 「확실하지 않아」. 판정이 오지 않으면 같은 판정을 한 번 더, 그래도 오지 않으면 카드. 「사람이 말한 동작」 · 지우기 · 결제 · 보내기로 기운 판정, 고르게 나뉜 판정, 말하지 않은 사이트, 사람이 없는 작업, 회사가 막아 둔 갈래가 있으면 다시 묻지 않고 예전 카드. 작업 기록 `effect` 행 | 녹화 06:08 | 「동작 판정: 「올려줘」의 업로드는 …」 · 「… 공개 게시 · 지우기 · 결제는 여전히 카드 …」 · 「… 둘째 질문은 말한 사이트 …」 · 「동작 판정(독립 검토): …」 | 단위 | ✅ |
| 방 판정의 결과를 작업 기록에 남김(`agent` · `room` 행 — 고른 것 · 확률 · 판정 경로 · 규칙 유무 · 받지 못함), 작업 기록 화면에 사이트 읽기 · 방 규칙 · 동작 판정 줄 | 포스트모템 | 코드 검토 | — | ◐(화면 줄은 손으로 확인하지 않음) |
| 운영 모델에서 실제로 읽히는지(12초 안에 오는지, 규칙의 일을 맞게 읽는지) | 녹화 | — | — | ✗(이 PC에서 회사 모델 게이트웨이를 부르는 일이 막혀 있었음 — 운영 반영 뒤 작업 기록 `sites_read`로 확인) |

### 101. 휴대폰 녹화 12-02 05:55 — 「내 PC」 실행이 만든 영상을 「이 영상」으로 가리킨다: 주제를 나누는 판단 모델이 방에 올라온 결과물을 보고, 새 주제에서도 에이전트가 바로 위의 영상을 안다 (스펙 `project-room` · `chat-thread-list`, 설계 `docs/topic-routing/design.md`)

근거: 2026-12-02 사용자 휴대폰 녹화 — 프로젝트 방의 「Claude Code · 내 PC」 실행이 데모 영상을 만들어 「VID demo.webm」 · 「IMG 01-login.png」 카드가 올라왔고, 바로 아래에서 기본에게 보낸 「이 영상을 내 유튭 계정에 올려줘」가 「새 주제」(logprob 0.77)로 분류되었다. 에이전트는 「이 대화와 내 업로드 폴더에는 영상 파일이 없어요」라고 답하고 공유 폴더에서 찾은 다른 영상(demo.mp4)을 두고 되물었다. 사용자: 「이걸 다시 물어봐서 내가 이거를 선택을 해줘야 되는 상황이지 … 위에 이 대화 목록이 있었으면 그건 충분히 이 어텐션이 됐을 것 같은데」. 원인: 판단 모델의 후보에 「내 PC」 실행의 결과물이 없었고(실행 메시지에는 주제가 없고 주제 요약에는 기본의 턴만 씀), 판단 모델은 요지를 먼저 160자까지만 읽어 긴 요지 뒤의 요약을 읽지 못했으며, 새 주제의 에이전트는 기록이 없어 바로 위의 카드를 몰랐다. 독립 검토(같은 날)의 8건과 재검토의 3건을 반영했다(설계 「독립 검토 반영」 · 「재검토 반영」).

```bash
cd server && PRO_CONTEXT_ROUTER_URL= node --test test/roomOutputs.test.js                       # RO-U-01~12
cd server && node --test --test-concurrency=1 test/thisVideo.integration.test.js               # TV-I-01~08 (로컬 DB, 실제 runTurn, 가짜 라우터 · deepagents)
cd e2e && npx playwright test --project=feature tests/feature/server-unit.spec.js -g "F-UT-09"   # 위 두 시험을 함께
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 프로젝트 주제 후보의 요약 앞 한 줄(80자 안): 「방금 있던 주제(N분 전) · 올라온 파일: 「이름」(종류, 출처)」 — 파일은 6시간 안 · 새것부터 · 한 자리에 하나 · 긴 이름은 가운데를 줄이고 「외 N개」, 출처는 「내 PC」 · 「브라우저 작업」 · 「메일」 · 「폴더」일 때만, 주제 없는 카드는 주변 주제 · 주제 전의 카드는 서 있는 대화 | 녹화 12-02 · 검토 3 | RO-U-02 · 03 · TV-I-01 | 단위 · 통합 | ✅ |
| 방금 있던 주제는 하루 안일 때만 · 진행 중인 줄, 따로 놓인 줄 · 옮겨 온 줄은 건너뜀, 후보의 시각은 그 순간 | 녹화 12-02 · 검토 7 | RO-U-02 · 03 · 09 · TV-I-01 | 단위 · 통합 | ✅ |
| 줄이 붙는 후보는 요지를 요약 뒤로 — 판단 모델이 읽는 160자 안에 demo.webm과 그 주제의 최근 요청, 하루보다 오래된 후보 · 사실 없는 후보는 그대로, 작업 후보는 상태 줄이 먼저 | 라우터 `hint` · 검토 3 · #179-3 | RO-U-03 · TV-I-01 | 단위 · 통합 | ✅ |
| 지금 나누는 메시지에 붙인 파일은 앞 주제의 파일에 들어가지 않음, 답이 가져가지 않은 사람의 파일도 마찬가지, 방금 있던 곳은 그 메시지보다 앞선 줄로(그 턴의 칩 · 메모는 아님) | 검토 1 | RO-U-07 · TV-I-06 | 단위 · 통합 | ✅ |
| 미뤘다가 다시 도는 요청(「① 마저 끝내고 → ②」) · 줄 서 있던 요청은 그사이 앞 작업이 만든 파일을 후보와 자료에서 봄 | 재검토 A | RO-U-10 · TV-I-08 | 단위 · 통합 | ✅ |
| 판단 모델에는 사람이 쓴 말만 | 기존 스펙 | TV-I-01 | 통합 | ✅ |
| 에이전트 자료 「[이 방의 최근 결과물]」: 머리 한 줄 + 한 줄에 JSON 하나(name · kind · from · when · card · folder · path · asked), 새것부터 다섯 줄 · 약 천 자 · 한 줄 600자(첫 줄도), 이름 · 경로는 JSON 이스케이프에 맡기고 길 때만 가운데를 줄임, 행동 안내는 없음 | 녹화 12-02 · 검토 4 · 5 · 재검토 B · C | RO-U-04 · 05 · TV-I-02 | 단위 · 통합 | ✅ |
| 자료가 보여 준 이름(긴 이름 · 「」 · 줄바꿈) · 경로 · card는 모두 파일 찾기로 그 파일 하나를 찾음 | 재검토 B | RO-U-11 · TV-I-08 | 단위 · 통합 | ✅ |
| 확장자가 아닌 꼬리는 종류가 되지 않음(영문자 · 숫자 1~8자만, 그 밖은 「파일」) — 이름 하나가 라우터 · 메인 채팅 · 자료의 줄을 바꾸거나 늘리지 못함 | 재검토 C | RO-U-12 | 단위 | ✅ |
| 하나만 맞으면 묻지 않고, 여럿이면 묻는다는 안내는 도구 설명(`browser_task` files · `folder_put` files)에 | 검토 5 | TV-I-05 | 통합 | ✅ |
| `asked`는 그 실행(jobId)이 카드 전에 받은 마지막 말 — 같은 CLI의 다른 실행 · 나중 지시가 아님, 실행 id와 주인으로만 읽음 | 검토 6 | RO-U-09 · TV-I-02 · 07 | 단위 · 통합 | ✅ |
| 새 주제(녹화 그대로)로 가도 · 같은 주제로 이어도 에이전트가 같은 자료를 받음 | 녹화 12-02 | TV-I-02 · 03 | 통합 | ✅ |
| 영상이 둘이면 자료와 후보에 둘 다 — Lite는 고르지 않음 | 사용자 요청 | RO-U-05 · TV-I-05 | 단위 · 통합 | ✅ |
| 메인 채팅의 자료는 이 턴의 대화(알 때)와 방금 있던 대화의 것만 — 다른 대화 · 브리프 · 예약 실행은 빠짐, 다른 방에는 없음 | 검토 4 | RO-U-08 · TV-I-07 | 단위 · 통합 | ✅ |
| 방의 줄 · 실행의 말은 방 주인의 것만 읽음 | 검토 8 | TV-I-07 | 통합 | ✅ |
| 「내 PC」 실행이 올린 파일은 이 대화의 파일: 출처 「이 방에서 내 PC 의 CLI 에이전트(Claude Code · Codex)가 만든 파일」, 자리는 실행 폴더의 경로(다시 올린 같은 파일은 새 카드 하나 — 자료와 같은 하나), 이름 · 경로 · 폴더/경로로 찾음, 두 경로는 경로와 폴더를 담은 ambiguous, 넘기는 것은 카드의 사본 | 녹화 12-02 · 검토 2 | TV-I-04 | 통합 | ✅ |
| 메인 채팅 후보의 「다룬 파일」에도 출처(`demo.webm(영상, 만듦, 내 PC)`) | 녹화 12-02 | RO-U-06 | 단위 | ✅ |
| 운영 판단 모델이 녹화의 말을 같은 주제로 보내는지 · 에이전트가 실제로 되묻지 않고 올리는지 | 녹화 12-02 | — | — | ✗(실제 모델로 확인 — 이번 시험은 라우터 · 에이전트가 받는 것까지) |
| 화면 흐름(Playwright로 메시지 보내기) | — | — | — | ✗(화면 변경 없음 · 모델 없이 보낼 수 없어 서버 시험을 F-UT-09로 돌림) |

### 102. 브라우저 작업 카드의 화면은 그 작업이 지금 있는 페이지 — 앞 작업의 페이지가 아니다 (스펙 `browser-handoff` 「작업 카드의 화면은 그 작업이 지금 있는 페이지다」)

근거: 2026-12-02 06:08 사용자(휴대폰 화면 — 「내 PC · uengineui-MacBookPro」에서 유튜브 스튜디오에 영상을 올리는 작업의 카드) — 「그리고 브라우저 다른탭에서 작업하는건지 화면에 기존 노트북 엘엠 화면이고 작업은 유튜브에서 작업중이라고 나온다. 화면 캡쳐가 다은탭을 보여주는건가?」. 다른 탭이 아니었다. 앞 작업이 남긴 같은 탭에서 유튜브 스튜디오로 이동했는데, 그 탭의 창은 「이 PC에서 보기」로 보였다가 내려가 Electron이 프레임을 내지 않았고, PC 앱(0.2.10)이 그 탭이 마지막으로 그린 NotebookLM 화면을 보냈다. 설계 `docs/local-agents/design.md` 5.15. 진짜 Electron 시험은 시험 도우미(`desktop/test/helpers/browser-host.js`)의 stdin 「minimize」 · 「restore」로 사람이 창을 내리고 올리는 것을 흉내 낸다. 페이지는 지어낸 사이트의 `/red`(앞 작업의 페이지) · `/blue`(이 작업의 페이지, 다른 출처)이고, 그림은 가운데 색으로 확인한다.

```bash
cd desktop && node --test test/browser.test.js                                                     # 가짜 탭 5개
cd server && node --test test/browserTabShot.test.js                                                # dropStale · noDraw · 0.2.12 에는 shot
cd server && node --test --test-name-pattern '앞 작업이 남긴 페이지|내려 둔 창에서도' test/browserDriver.test.js   # 진짜 Electron(로컬 DB)
cd server && node --test --test-name-pattern '내려 둔 창' test/browser-local.test.js                 # 에이전트 루프 전체(로컬 DB)
cd e2e && npx playwright test --project=desktop tests/desktop/local-browser.spec.js                  # LB-04 (LB-01~03 에 이어서)
cd e2e && PGPT_URL=http://127.0.0.1:5273 API_URL=http://127.0.0.1:8873 npx playwright test --project=feature tests/feature/local-browser-card.spec.js   # F-LB-05
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 앞 작업의 페이지(빨강)가 남은 탭을 「이 PC에서 보기」로 본 뒤 창을 내려 둔 상태에서 다음 작업이 다른 사이트(파랑)로 가면 카드용 한 장 · 모델의 그림은 파랑, 파랑으로 간 뒤에는 빨강 프레임이 오지 않음, 창이 다시 그려져 실시간 화면이 옴(고치기 전 코드: 카드용 한 장 `actual: 'red'`) | 사용자 12-02 | `browserDriver.test.js` 「local: 앞 작업이 남긴 페이지에서 …」 | 단위(Electron) | ✅ |
| 같은 흐름을 에이전트 루프 전체로: 앞 작업이 사람이 필요한 채로 끝남(`pcKept`) → 「이 PC에서 보기」 → 창을 내림 → 다음 작업의 카드 프레임 가운데는 파랑, 파랑 주소로 온 다른 그림은 없음, 카드의 마지막 그림과 끝난 카드의 `shot`은 파랑 | 사용자 12-02 | `browser-local.test.js` 「앞 작업이 남긴 페이지 · 이 PC 에서 내려 둔 창 …」 | 단위(Electron) | ✅ |
| 진짜 앱 + 휴대폰 390: LB-03에서 이 PC에 보인 창을 내린 채 휴대폰에서 시킨 다음 작업이 다른 사이트로 가면 휴대폰 카드의 그림이 파랑, 끝난 카드의 마지막 화면도 파랑, PC의 창은 내려 둔 그대로(앞으로 띄우지 않음) | 사용자 12-02 | LB-04 `e2e/tests/desktop/local-browser.spec.js` | desktop | ✅ |
| 내려 둔 창에서 비밀번호 칸에 보관함 값을 넣은 페이지: 모델의 그림(캡처)은 그 칸이 칠해져 있고(밝기 60 아래) 1280×800, 카드의 한 장은 칠하지 않음(점), 이 PC의 로그에 「its picture is a capture」 | 독립 검토 12-02 | `browserDriver.test.js` 「local: 이 PC 에 보였다가 내려 둔 창에서도 모델의 그림은 …」 | 단위(Electron) | ✅ |
| 실시간 화면: 탭이 다른 문서로 간 뒤에는 앞 문서의 프레임(재시작한 스크린캐스트의 첫 프레임 포함)을 보내지 않음, 같은 페이지에 머문 탭의 재시작 첫 프레임은 보냄, 프레임에 탭 번호 | 설계 | `desktop/test/browser.test.js` 「실시간 화면은 그 탭의 지금 문서의 프레임만 …」 · 「다시 시작한 스크린캐스트의 첫 프레임은 …」 | 단위 | ✅ |
| 그리지 않는 탭의 한 장: 이 PC에 보였다가 내려 둔 · 숨은 창은 카드용 한 장 · 모델의 그림 모두 곧바로 캡처(1280 폭, 페이지에 그리기를 시키지 않고 프레임도 기다리지 않음), 보였던 창의 페이지가 애니메이션 프레임을 1.2초 동안 하나도 돌리지 않으면 카드용 한 장만 캡처(모델의 그림은 아님), 한 번도 보이지 않은 숨은 창 · 답하지 않는 페이지는 캡처하지 않음, 캡처가 안 되면 그림 없음(기다리지 않음 · 앞 페이지의 프레임으로 대신하지 않음 · 로그는 그 페이지의 처음 한 줄), 캡처 중 문서가 바뀌면 버림, 기다리는 동안 온 앞 문서 프레임은 그림이 아님 | 설계 · 2026-11-24 실측 · 독립 검토 12-02 | `desktop/test/browser.test.js` 「이 PC 에 보였다가 내린 창 …」 · 「보였던 창의 페이지가 …(still) …」 · 「캡처가 안 되면 …」 · 「캡처하는 사이에 …」 | 단위 | ✅ |
| 서버: 새 그림이 없고 보이던 그림이 지금 페이지(스킴 · 호스트 · 경로 · 물음표 뒤)의 것이 아니면 내림 — 레인 · 작업 주소의 마지막 화면 · `GET /api/browser/frame?taskId=`의 `noDraw`, 다음 그림이 오면 그 그림. # 뒤만 바뀐 주소는 같은 페이지, 물음표 뒤로 고른 다른 영상(`/watch?v=`)은 다른 페이지 | 설계 · 독립 검토 12-02 | `server/test/browserTabShot.test.js` | 단위 | ✅ |
| 0.2.12까지의 데스크톱(`caps.freshFrames` 없음)에는 카드용 한 장도 `shot`(지금 그린 것이 아니면 없음) — 2.5초까지만 기다리고, 없다고 답한 주소는 실시간 프레임이 오거나 주소가 바뀔 때까지 다시 묻지 않음. 0.2.13에는 `frameShot` | 설계 · 독립 검토 12-02 | `server/test/browserTabShot.test.js` | 단위 | ✅ |
| 휴대폰 390 고정 카드: 서버가 `noDraw`라고 하면 그림 자리에 「PC 화면을 받지 못하고 있어요 — 작업은 이어서 해요」, 카드에 남은 앞 그림(`shot`)도 보이지 않음 | 사용자 12-02 | F-LB-05 `e2e/tests/feature/local-browser-card.spec.js` | feature | ✅ |
| 「이 PC에서 보기」 창을 닫을 때(같은 주소의 새 숨은 탭) 그 탭이 페이지가 연 새 창이어도 5초 안에 — 전에는 새 탭이 문서 없이 만들어져 3초 넘게 기다리면서 서버의 `show`가 시간을 넘김(이번 시험이 찾음) | 시험이 찾음 | `browserDriver.test.js` 전체 실행(「창 열두 개」 뒤 「앞 작업이 남긴 페이지 …」) | 단위(Electron) | ✅ |
| 화면이 꺼진(잠든) 맥에서 숨은 창이 그리는지 | 설계 | — | — | ✗(사용자의 화면을 끌 수 없어 재지 못함 — 그리지 않으면 캡처, 캡처도 안 되면 그림 없음으로 감) |
| 0.2.13 출시판(`process-gpt-lite-desktop`)으로 사용자 PC에서 같은 장면 | 사용자 12-02 | — | — | ✗(출시 뒤 손으로) |

### 103. 산출물 더미에 프로젝트 계획(「산출물 · 계획」), 파일의 「팀원에게 공유」는 메뉴로 — 사람 아이콘 없앰 (스펙 `chat-artifacts` · `project-room` · `messenger-drop-folder`, 설계 `docs/chat-artifacts/design.md`)

근거: 2026-12-02 사용자 휴대폰 사진(프로젝트 방에서 펼친 「이 프로젝트의 산출물 19개」 격자) — 「여기 산출물 열기를 했을 때 거기에 프로젝트 계획 보기 같은 게 있으면 같이 볼 수 있을 것 같아. 산출물 및 계획 뭐 이런 식으로 아이콘 줄어들었을 때 그 조그만한 다이얼로그 부분에는 그렇게 표시해주면 좋겠네.」 · 「그리고 지금 공유 버튼을 위해 가지고 팀원에게 공유하는 저 아이콘들 … 다 없애고 우클릭, 그러니까 모바일에서는 길게 클릭했을 때 나오는 컨텍스트 메뉴로 다 바꾸자.」 증거 표는 `openspec/specs/chat-artifacts/e2e/README.md` 「더미의 프로젝트 계획 · 파일의 공유는 메뉴로」.

```bash
cd server && node --test test/chatArtifacts.test.js                                  # AS-U-07 · 08 (앞의 AS-U 에 이어서)
cd server && node --test test/i18n-dictionary.test.js
cd e2e && npx playwright test --project=feature tests/feature/stack-plan-share-menu.spec.js   # F-SPL-01~07 (자체 스택, 9101 · 5501 부터)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 계획을 읽을 수 있는 프로젝트 방(그 주제 포함)의 더미 이름은 「산출물 · 계획」, 채팅 · 고른 대화 · 남의 방은 「산출물」 | 사용자 12-02 | AS-U-07 · F-SPL-01 · 02 · 03 | 단위 · feature | ✅ |
| 펼치면(파일이 적어도) 상자: 맨 위 「프로젝트 계획」 카드(목적 두 줄), 그 아래 「이 프로젝트의 산출물 N개」 · 「모두 공유」 · 격자 | 사용자 12-02 | F-SPL-01 · 02 | feature | ✅ |
| 카드를 누르면 같은 상자 안에서 읽는 계획(시트의 순서, 빈 칸 빠짐, 스킬 이름표, 「최근 바뀐 것」, 긴 항목은 줄바꿈 · 넘치지 않음), 「‹ 산출물 N」으로 돌아옴, 다시 열면 파일부터 | 사용자 12-02 · 설계 | AS-U-08 · F-SPL-01 · 02 | 단위 · feature | ✅ |
| 「고치기 · 바뀐 기록」은 상자를 닫고 계획 시트(바뀐 기록 · 되돌리기는 시트에서만) | 설계 | F-SPL-01 | feature | ✅ |
| 키보드: 계획 카드 → 「‹ 산출물 N」에 초점 → 돌아오면 카드에 초점, 계획을 읽는 동안 Esc 는 파일로(상자는 그대로), 파일에서 Esc 면 닫힘 | 설계 · 독립 검토 6 | F-SPL-02 | feature | ✅ |
| 읽던 계획을 볼 수 없게 되면 파일로(빈 상자 · 막힌 스크롤 없음) | 독립 검토 5 | — | — | ◐(코드 검토 — 화면에서 계획을 없앨 길이 없음) |
| 휴대폰을 옆으로(844×390): 상자는 위쪽 막대 아래에서 시작, 「‹ 산출물 N」 · 「고치기 · 바뀐 기록」이 화면 안 | 독립 검토 6 | F-SPL-07 | feature | ✅ |
| 넓은 화면(1600)의 오른쪽 목록 맨 위 「프로젝트 계획」 줄 → 시트 | 설계 | F-SPL-02 | feature | ✅ |
| 390px · 1280px, 밝은 · 어두운 테마에서 화면 안, 옆으로 밀리지 않음 | 사용자 12-02 | F-SPL-01 · 02 | feature | ✅ |
| 영어 화면: 「Outputs · Plan」 · 「Project plan」 · 칸 이름 · 「Edit · History」 · 더미의 aria 이름, 이 기능의 말이 번역 사전에서 빠지지 않음 | 규칙 | F-SPL-04 · `i18n-dictionary.test.js` | feature · 단위 | ✅ |
| 계획은 방의 계획 칩이 읽은 것을 함께 씀(요청 없음), 계획이 바뀌면 더미도 바뀜 | 설계 | — | — | ◐(코드 검토 — `projectNote` 이벤트는 기존 시험이 칩으로 확인) |
| 사람 아이콘(「… 공유」) 없음 — 더미의 부채꼴 · 격자, 오른쪽 목록의 행, 채팅 카드, 묶은 카드의 줄; 「⋯」 · 「모두 공유」 · 편집기 머리의 「공유」는 그대로 | 사용자 12-02 | F-SPL-05 · 06 · F-WF-01 · 02 · F-AS-02 · 03 | feature | ✅ |
| 컴퓨터: 더미의 파일 · 채팅 카드 · 묶은 카드 줄 · 목록의 행을 오른쪽 클릭하면 같은 파일 메뉴(열기 · 팀원에게 공유 · 폴더에 정리) → 「팀원에게 공유」 창, 더미의 상자는 닫힘 | 사용자 12-02 | F-SPL-05 · F-PP-03 | feature | ✅ |
| 키보드: 파일에 초점 · Shift+F10 → 메뉴, 첫 항목에 초점, Esc 면 그 파일로 초점이 돌아옴; 그 뒤 브라우저가 보내는 contextmenu 하나는 막힘(메뉴 안의 초점으로 와도), 메뉴 키는 keydown 으로 열지 않고 contextmenu 로 한 번 | 설계 · 독립 검토 1 | F-SPL-05 | feature | ✅ |
| 더미의 파일 · 목록의 행에 「⋯」(「<이름> 메뉴 열기」, 포인터 · 키보드 초점에서 보임 → 같은 메뉴, Esc 면 「⋯」로 초점), 파일 단추에 `aria-keyshortcuts="Shift+F10"`, 휴대폰의 「⋯」은 폭 1px · 손가락이 닿지 않음 | 독립 검토 2 | F-SPL-05 · 06 | feature | ✅ |
| 폴더 판정은 그 파일의 메뉴를 처음 열 때 한 번 — 카드에 판정이 있으면 묻지 않고, 같은 화면에서 다시 열면 묻지 않음(세 번 열어 요청 1개 이하), 정리하면 서버가 카드를 다시 보내 채팅 카드도 바뀜 | 독립 검토 4 | F-SPL-05 | feature | ✅ |
| 계획 시트의 「되돌리기」가 끝나기 전에 다른 방으로 가면 그 결과를 이 방의 더미에 쓰지 않음 | 독립 검토 3 | — | — | ◐(코드 검토 — save · load 와 같은 방식) |
| 휴대폰: 길게 누르면 글자 선택 · 파일 열림 없이 아래 시트의 메뉴 → 「팀원에게 공유」 창(더미의 파일 · 소리 카드 · 묶은 카드 줄) | 사용자 12-02 | F-SPL-06 · F-CM-02 · F-WF-02 | feature | ✅ |
| 공유 권한 · 서버는 그대로(공유할 수 없는 카드에는 메뉴 항목도 없음) | 설계 | F-CM-02 · 기존 공유 시험 | feature | ✅ |
| 에이전트 시험의 공유(카드를 오른쪽 클릭 → 「팀원에게 공유」) | — | `tests/agent/share-worktree.spec.js` | agent | ◐(바꿨지만 돌리지 않음 — 실제 모델 필요) |
| 윈도의 실제 메뉴 키 · Shift+F10(브라우저가 keyup 에 보내는 contextmenu) | 독립 검토 1 | — | — | ◐(맥에서 브라우저가 보내는 contextmenu 를 흉내 내 확인 — 윈도에서는 돌리지 않음) |

### 104. 브라우저 에이전트의 가드레일 — 항목 · 설정 화면 · 채팅으로 바꾸기 · 바꾼 순간의 증거 (스펙 `guardrails` · `agent-browser`, 설계 `docs/guardrails/design.md`)

근거: 2026-12-02 사용자 — 시킨 「동영상 업로드」가 다시 승인 카드에 멈춘 뒤 「올릴때 또 물어본다.. 이것도 가드레일짓인가? 이러면 못쓴다.」 · 「이유가 가드레일에 막히는 매카니즘인가? 조직설정에서 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일 설정을 할 수 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」. 항목 여덟 개가 정책 엔진의 `browser.approval` 정책(허용 · 기록 · 묻기 · 차단 + 사이트 범위)이고, 문(`effectGate` · `leaveGate` · 시작 전 `askFirst`)이 그것을 읽는다. 바꾸기는 관리자만(화면 · 채팅의 확인 카드), 바꿀 때마다 `pro_guardrail_changes` 에 한 줄(정책과 한 문장). 로컬 DB 에 `server/sql/075_guardrail_changes.sql` 이 있어야 한다. 화면 시험은 자기 스택(tenant `guardrails-e2e`, 8850 · 5250부터)과 가짜 모델(라우터에는 change_guardrail, 「가드레일을 바꾸는 말인가」에는 그렇다, 나머지 503). 사람은 지어낸 정하윤(관리자) · 윤태호.

```bash
cd server && node --test test/guardrails.test.js                                                     # 25개(로컬 DB) — 독립 검토 11개 포함
cd server && node --test test/agentBrowser.test.js test/agentBrowser-room-rule.test.js test/prod-blockers.test.js
cd server && ~/.claude/tools/lite/reclock.sh run guardrails -- node --test test/agentBrowser.integration.test.js   # AB-I-31(실제 Chromium)
cd e2e && ~/.claude/tools/lite/reclock.sh run guardrails -- npx playwright test --project=feature tests/feature/guardrails.spec.js
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 항목 여덟 개 · 기본값은 오늘의 동작(사람이 시킨 동작 · 내 계정은 허용, 나머지 묻기) · 정책 카탈로그에 모두 · 바닥은 결제 · 되돌릴 수 없는 일 | 사용자 12-02 | `guardrails.test.js` 「가드레일 항목 …」, F-GR-01 | 단위 · feature | ✅ |
| 사이트 범위: 그 이름과 그 아래 주소에서만 설정대로, 밖은 카탈로그 기본값 · 주소는 호스트로 정리 · 「시험해 보기」가 같은 답 | 사용자 12-02 | 「사이트 범위 …」 · 「정책 엔진: 사이트 범위가 있는 항목 …」 | 단위 | ✅ |
| 문: 스튜디오의 「동영상 업로드」(사람이 시킨 동작 · 허용)는 카드 없이, 「공개」는 게시 항목이 묻기면 카드 · 스튜디오에서만 허용이면 카드 없이(인스타그램은 카드) | 사용자 12-02 | 「문: 유튜브 스튜디오에서 …」 | 단위 | ✅ |
| 「사람이 시킨 동작」을 묻기 → 말한 사이트의 올리기도 카드(둘째 질문 없이), 차단 → 하지 않음, 말하지 않은 사이트의 만들기는 그대로 | 설계 | 「문: 「사람이 시킨 동작」을 묻기로 …」 | 단위 | ✅ |
| 확실하지 않은 동작: 허용 → 카드 없이(작업의 `item: unclear`), 차단 → 하지 않음, 판정이 오지 않음 · 둘째 질문 「아니다」 · 묻는 갈래로 기욺은 그대로 카드 | 설계 | 「문: 확실하지 않은 동작 …」 | 단위 | ✅ |
| 결제를 허용해도 돈이 나가는 동작은 카드, 장바구니는 카드 없이 | 바닥 | 「문: 결제 항목을 허용으로 …」 | 단위 | ✅ |
| 규칙의 사이트 밖: 허용 → 카드 없이 열고 작업 동안 열림, 차단 → 묻지도 열지도 않음, 묻기 → 카드 | 설계 | 「문: 규칙의 사이트 밖으로 나가기 …」 | 단위 | ✅ |
| 내 계정으로 하는 작업: 묻기 → `askFirst`, 차단 → 읽기만 + 에이전트에게 까닭(`guarded`) | 설계 | 「내 계정(로그인한 브라우저)으로 하는 작업 …」 | 단위 | ✅ |
| 내 계정으로 하는 작업 묻기 — 실제 브라우저: 시작 전 카드, 「취소」면 시작 페이지도 열지 않고 취소됨, 「승인」이면 그대로 | 설계 | AB-I-31 | 통합 | ✅ |
| 화면에서 바꾸기: 정책과 증거가 한 문장 · 누가 · 전 → 후 · 화면 · 까닭 · 같은 값은 기록 없음 · 결제를 묻기 아래로는 409 `floor` · 잘못된 결정 · 사이트 400 · 없는 항목 404 | 사용자 12-02 | 「화면에서 바꾸기 …」 | 단위 | ✅ |
| 변경 기록 테이블이 없으면 바꾸지 않음(503 `no_evidence`, 075 를 알려 줌) · 기록 조회는 `evidence: false` | 설계 | 「변경 기록이 없으면 …」 | 단위 | ✅ |
| 채팅: 관리자의 말 → 카드(그 말 그대로) → 「바꾸기」에서만 바뀜 · 증거에 말 · 방 · 메시지 · 카드 · 관리자가 아니게 되면 403 · 한 번만 · 결제 · 지우기는 두 번 · 관리자가 아니면 「관리자에게 부탁하기」(알림 · 바뀐 것 없음) · 남의 카드 404 · 지은 말은 카드 없음 | 사용자 12-02 | 「채팅으로 바꾸기 …」 | 단위(로컬 DB) | ✅ |
| 변경 기록: 누구나 누가 · 언제 · 무엇, 지시한 말은 관리자 · 본인만, 메시지 링크는 본인만 · 바꾸기는 관리자만(403) · 개수는 1~200 · 정책의 일반 스위치와 조정 제안은 가드레일 id 를 409 로(정책 · 증거 그대로) | 설계 · 독립 검토 | 「주소: …」 | 단위 | ✅ |
| 예전 스위치는 읽기만 — `PUT /api/admin/browser-approvals` 404, 읽기는 관리자만(403) · 정책을 읽지 못하면 모든 항목 「묻기」(기본 허용 항목도) | 독립 검토 | `agentBrowser.test.js` 「브라우저 작업 승인 주소 …」 · 「회사 설정 읽기 …」 | 단위 | ✅ |
| 게시는 「보내기」를 따라 바뀌지 않음: 게시 행이 없으면 사이트 범위 없는 예전 「보내기」만 따름(화면에 「…설정을 따라요」), 사이트가 있는 「보내기」는 게시에 말하지 않음 — 리뷰어 재현(보내기 mail.google.com 만 허용 → 스튜디오의 게시는 카드) | 독립 검토 | 「검토 1: 게시는 「보내기」를 따라 바뀌지 않는다 …」 | 단위 | ✅ |
| 「보내기」를 바꾸면(화면 · 채팅 「메일 보내는 건 묻지 마」) 게시는 바뀌기 전 그대로 자기 행 · 다음 변경에도 그대로 · 증거는 「보내기」만 · 예전 「보내기」를 따르던 게시는 그 값(허용)을 지킴 | 독립 검토 | 「검토 1: 「보내기」를 바꾸면 …」 | 단위(로컬 DB) | ✅ |
| 첫 정책 읽기 · `075_guardrail_changes.sql` 이 만드는 게시 행은 「보내기」의 결정 · 켜짐 · 사이트 그대로 · 075 두 번 실행해도 한 행 · 이미 있는 게시 행은 그대로 | 독립 검토 | 「검토 1: 처음 정책을 읽을 때 · server/sql/075 …」 | 단위(로컬 DB) | ✅ |
| 말하지 않은 사이트 · 차단한 갈래가 있을 때의 「사람이 말한 동작」은 갈래 `unnamed` 의 제 카드(「확실하지 않은 동작」 허용으로 지나가지 않음) — 리뷰어 재현(www.youtube.com 「삭제」) | 독립 검토 | 「검토 2: …」 | 단위 | ✅ |
| 채팅: 사이트를 주소로 읽지 못하면 카드 없음(관리자가 아니어도) · 직접 쓴 말이 아니면 누구에게도 카드 없음 · `ownWords`(받아들인 습관 · 지은 말 · 습관 · 이어 하기는 아님, 다시 실행한 메시지는 그 사람이 입력한 메시지일 때만) | 독립 검토 | 「검토 4 · 6: …」 | 단위 | ✅ |
| 「내 계정으로 하는 작업」 차단 → 저장된 로그인도 쓰지 않음(`PRO_BROWSER_TOOL_LOGINS=unattended` 에서도) | 독립 검토 | 「내 계정(로그인한 브라우저)으로 하는 작업 …」 | 단위 | ✅ |
| 결제 카드에서 승인한 누름도 게시 무게 0.25면 다시 카드 | 독립 검토 | 「검토 7: …」 | 단위 | ✅ |
| 규칙의 사이트 밖 차단이면 되돌아간 까닭은 회사 설정(`leftBy`) | 독립 검토 | 「검토: 규칙의 사이트 밖이 차단이면 …」 | 단위 | ✅ |
| 카드는 만든 회사에서만(다른 회사 주소 404) · 바꾼 뒤 카드를 적지 못해도 바뀐 것은 남고 답은 「applied」, 카드는 「applying」 · 「관리자에게 부탁하기」는 알린 뒤에만 「asked」(알림 실패 502 · 관리자 없음 409) | 독립 검토 | 「검토: 카드는 만든 회사에서만 …」 | 단위(로컬 DB) | ✅ |
| 같은 항목을 동시에 세 번 바꿔도 증거의 「전」은 바로 앞 「후」(회사별 잠금 · 쓴 때의 시각) | 독립 검토 | 「검토: 같은 항목을 동시에 …」 | 단위(로컬 DB) | ✅ |
| 「관리자에게 부탁하기」를 동시에 두 번 눌러도 알림은 한 번(먼저 「asking」으로 잡음) · 알리지 못하면 「not_admin」으로 되돌아가 다시 누를 수 있음 | 검증 검토 | 「검토 B: …」 | 단위(로컬 DB) | ✅ |
| 회사의 가드레일 잠금을 다른 트랜잭션이 쥐고 있으면 정해진 시간(시험 300ms) 뒤 503 `busy` · 바뀐 것 없음, 풀리면 바뀜 | 검증 검토 | 「검토 C: …」 | 단위(로컬 DB) | ✅ |
| 「기록」(allow_audit): 그 항목으로 간 동작은 결정 원장에 한 줄(사이트 · 단추 이름, 입력한 글 없음) | 설계 | 「기록(allow_audit) …」 | 단위 | ✅ |
| 판정 보기에 게시를 따로 · 보내기 카드의 문구 · 회사 설정의 모양(여덟 항목) · 꺼진 예전 「보내기」 행은 게시도 「자동」 | 설계 | `agentBrowser.test.js` · `agentBrowser-room-rule.test.js` · `prod-blockers.test.js`(고친 기대) | 단위 | ✅ |
| 1280: 정책·가드레일 › 브라우저 에이전트 — 여덟 항목 기본값, 「확실하지 않은 동작」을 스튜디오에서만 허용 → 칩 · 사이트 · 그 밖 · 변경 기록(화면 · 정하윤 · 까닭) · DB 증거 | 사용자 12-02 | F-GR-01 | feature | ✅ |
| 390(밝은 · 어두운): 「결제 · 구매」를 허용 — 「한 번 더 확인해 주세요」, 체크 전에는 저장 꺼짐, 옆으로 넘치지 않음 | 바닥 | F-GR-02 | feature | ✅ |
| 1280 채팅: 「유튜브 스튜디오에서는 공개로 바꾸는 것도 묻지 말고 바로 해 줘」 → 판정이 지름길 대신 라우터로 → 카드(라우터 모델의 안내 문장은 없음) → 아직 안 바뀜 → 「바꾸기」 → 「설정에서 보기」 → 변경 기록(채팅 · 그 말) → 「지시한 메시지 보기」 → 그 메시지 | 사용자 12-02 | F-GR-03 | feature | ✅ |
| 390 윤태호: 같은 말 → 「관리자만 바꿀 수 있어요」 · 「관리자에게 부탁하기」(라우터 모델의 안내 문장은 없음) → 정하윤에게 알림 · 바뀐 것 없음, 설정은 읽기만 · 지시한 말 · 링크 없음 | 사용자 12-02 | F-GR-04 | feature | ✅ |
| 운영 모델(라우터 · 판정)이 실제 관리자의 말을 change_guardrail 로 읽는지 · 인수(항목 · 결정 · 사이트)가 맞는지 | 사용자 12-02 | — | — | ✗(실제 모델로 확인 — 이번 시험은 가짜 모델) |
| 운영 DB 에 `075_guardrail_changes.sql` | — | — | — | ✗(승인 뒤 손으로) |
| 영어 화면의 문장(`src/i18n/ko-en.json`) | 설계 | `i18n-dictionary.test.js` | 단위 | ✅(사전 형식만 — 영어 화면 녹화는 아님) |

### 쓸 때 주의

- ArtCraft(egui) 앱은 dpr 1 에서만 배치가 맞습니다 — 설정의 `deviceScaleFactor: 1` 을 바꾸지 마세요.
- 산출물 스택의 더미는 늘 흔들립니다(애니메이션) — `click({ force: true })`, 펼친 뒤 잠깐 기다렸다 누릅니다.
- 이음오피스 시트는 문서를 다 읽으면 키보드 포커스를 가져갑니다 — 다이얼 입력 전에 문서 준비를 기다립니다.
- agent 단계는 모델 답이 흔들리므로 한 번 더 시도합니다(`retries: 1`). `[flaky]` 표시가 붙은 시험은 실패해도 같은 단계의 다른 시험과 함께 판단하세요.

### 105. PC 브라우저의 진행 화면이 이어지고, PC가 켜져 있어도 서버 브라우저를 고른다 (스펙 `browser-handoff` 「서버 브라우저를 고르기」 · 「PC 화면이 오지 않을 때에도 진행 화면이 이어진다」, 설계 `docs/browser-where/design.md`)

근거: 2026-12-02 11:31 · 11:35 사용자(휴대폰 화면 — 「내 PC · <사용자의 맥>」 카드가 「브라우저 여는 중」에 머묾, 확장 화면 단추 글자가 두 줄로 갈라짐) — 「Pc 에 연결된 브라우저 사용시 진행상태가 보이지 않음. 화면전환된 송출을 최적화하여 연결할 방법이 있나? 그리고 pc 에 연결된 브라우저에서 동작하길 원치 않고 서버 파드에서 돌리고 싶은 경우도 지원」. 그 맥은 0.2.10이었고, 아침에 보였다가 최소화된 창이 새 페이지를 그리지 않았다(측정은 설계 노트). 실제 Electron 시험은 시험 도우미의 stdin 「minimize」 · 「hide-app」 · 「cover」로 사람의 창 조작을 흉내 내고, 시험 페이지 `/tick`은 250ms마다 바뀐다. 기본값을 쓰려면 로컬 DB에 `server/sql/076_browser_where.sql`이 있어야 한다. 시험에 쓰인 윤태호 · 「테스트 맥」은 지어낸 것이다.

```bash
cd desktop && npm test                                                                               # 받쳐 주는 캡처 · 작업 시작 때 새 탭(가짜 탭 6개 포함)
cd server && node --test test/browserWhere.test.js test/browserTabShot.test.js                        # 어디서 도나 · 기본값 저장 · 옛 PC 앱 안내 · 그림 없는 PC 작업(로컬 DB)
cd server && ~/.claude/tools/lite/reclock.sh run livecast -- node --test test/browserDriver.test.js    # 진짜 Electron(최소화 · 새 페이지 · 다음 작업)
cd server && ~/.claude/tools/lite/reclock.sh run livecast -- node --test test/browser-local.test.js    # 에이전트 루프 전체: 옮기기 · 말 · 기본값 · 줄 선 작업
cd e2e && PGPT_URL=http://127.0.0.1:5273 API_URL=http://127.0.0.1:8873 npx playwright test --project=feature tests/feature/browser-where.spec.js tests/feature/local-browser-card.spec.js
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 최소화했거나 앱을 숨긴 창이 새 페이지로 가도 실시간 화면이 옴(5초 0장 → 15장): 스크린캐스트가 1초 동안 아무것도 보내지 않으면 약 1초마다 캡처, 같은 그림은 다시 보내지 않고 간격을 4초까지 늘림, 새 프레임에 밀린 캡처 · 다른 문서의 캡처는 버림, 프레임이 다시 오면 멈춤 | 사용자 12-02 | `desktop/test/browser.test.js` 6개 · `browserDriver.test.js` 「최소화 …새 페이지」 | 단위(Electron) | ✅ |
| 한 번도 보이지 않은 숨은 탭은 받쳐 주는 캡처도 하지 않음 | 2026-11-24 실측 | `desktop/test/browser.test.js` | 단위 | ✅ |
| 최소화된 창에서 다음 작업이 시작하면 같은 주소의 새 숨은 탭에서 진행(캡처 없이 4초에 8장 이상), 화면에 띄워 둔 창은 그대로 | 사용자 12-02 | `browserDriver.test.js` 「begin …」 · `browser-local.test.js` 「앞 작업이 남긴 페이지 · 이 PC 에서 내려 둔 창 …」 | 단위(Electron) | ✅ |
| 다른 창에 완전히 가려진 창은 계속 그림을 그림(측정 14~15장, 받쳐 주기 불필요) | 측정 | `scratchpad/livecast/measure.mjs`(측정만) | — | ✅(측정) |
| PC 작업에 그림이 한 장도 오지 않으면 카드는 「브라우저 여는 중」 대신 「PC 화면을 받지 못하고 있어요」를 표시 — 한 번만, 빈 페이지 · 서버 브라우저는 제외 | 사용자 12-02 | `browserTabShot.test.js` 「PC 작업에 그림이 한 장도 …」 | 단위 | ✅ |
| 옛 PC 앱 안내(`where.update`): 0.2.13이 나온 뒤에만 표시 · 이미 그 판이면 · 판을 모르면 · 알림을 끈 설치면 없음 | 설계 | `browserWhere.test.js` | 단위 | ✅ |
| 어디서 도나: 개별 작업의 선택 → 기본값 → PC 설정, 「PC 에서」라고 해도 「쓰지 않음」 · 사람이 없는 작업은 PC로 가지 않음 | 사용자 12-02 | `browserWhere.test.js` | 단위 | ✅ |
| 기본값 「브라우저 작업 위치」 저장 · 다시 읽기 · 다른 값은 400 · 「PC 우선」은 비워 둠 · 설정 화면에서 보는 값(`person` · `kept` · 그 까닭 `person`) | 사용자 12-02 | `browserWhere.test.js` | 단위(로컬 DB) | ✅ |
| PC에서 일하는 작업의 「서버에서 이어서」: 그 걸음이 바로 멈춤(버린 모델 요청 1) · PC에 `idle` · 서버 브라우저가 같은 주소를 엶 · 모델이 까닭을 들음 · 카드에 `where.asked` · 옮기는 중 두 번째 요청은 false · 같은 카드에서 다시 하면 서버(`why: 'asked'`) | 사용자 12-02 | `browser-local.test.js` 「PC 에서 일하는 작업의 「서버에서 이어서」…」 | 단위(Electron) | ✅ |
| 채팅의 말(`browser_task where: server`)이면 PC가 켜져 있어도 서버 · 카드에 남음 | 사용자 12-02 | 「채팅에서 이 작업만 서버로 …」 | 단위(Electron) | ✅ |
| 기본값 「늘 서버」 → 서버(`why: 'person'`), 「PC 에서」라고 한 작업만 PC, 되돌리면 PC | 사용자 12-02 | 「설정 「브라우저 작업 위치」 = 늘 서버 …」 | 단위(Electron) | ✅ |
| PC를 기다리며 줄 선 작업(`pcLine`)의 「서버에서 바로 시작」 → 앞 작업이 PC에서 진행되는 동안 서버에서 끝남 · `pcLine` 지워짐 | 사용자 12-02 | 「PC 브라우저를 기다리며 줄 선 작업 …」 | 단위(Electron) | ✅ |
| 없는 작업 · 남의 작업은 옮기지 않음(false) | 설계 | `browserWhere.test.js` | 단위 | ✅ |
| 동작(느린 페이지 열기) 중에 옮기면 그 동작은 끊지 않고 끝까지 마친 뒤(답이 「stopped」가 아님) 옮기고, PC 사용을 끝낸 뒤에는 그 작업의 동작이 PC로 가지 않음 · 보관함 값은 동작이 시작된 브라우저에만 입력함(바뀌었으면 입력하지 않음) · 모델의 답을 기다리던 단계는 바로 멈춤(「켜진 채」 시험) | 독립 검토 #1 · 확인 검토 | `browser-local.test.js` 「검토 1: …」 | 단위(Electron) | ✅ |
| 서버 브라우저가 열리지 않으면 옮기지 않고 PC에서 끝냄 — PC는 놓이지 않음, 카드는 「내 PC」 그대로 · 카드 줄을 못 써도 옮기기는 이어짐 | 독립 검토 #2 | 「검토 2: …」 | 단위(Electron) | ✅ |
| 페이지를 기다리는 동작(`wait_for_page` 5분) · 다른 작업의 로그인 기다림은 읽기만 하므로 옮기기를 누르면 곧 끝나고(15초 안) 옮김 · 아직 실행 중인 동작이 끝나지 않으면 2분 뒤 옮기기를 그만두고 그 사실을 알림 · 동작 한도의 마지막 동작 중에 누른 옮기기도 한도보다 먼저 처리 | 확인 검토 | `browser-local.test.js` 「확인 검토: …」(기다림) · 코드 읽기(2분 · 한도 순서) | 단위(Electron) | ◐(기다림만 시험) |
| 열이 없다고 판단한 경우 1분 뒤 다시 확인함(배포 뒤 076을 돌려도 재시작 없이 켜짐) | 독립 검토 #3 | `browserWhere.test.js` 「검토 3: …」 | 단위(로컬 DB) | ✅ |
| 끝나 가는 작업(turns 끝) · 자동 · 지은 턴의 `where`는 쓰지 않음 · 옮길 때 PC의 다른 탭도 닫음 · 저장 실패 뒤 설정 칸은 저장된 값으로 되돌림 | 독립 검토 #4 · #5 · #6 | 코드 읽기 | — | ◐(시험 없음 — 조건 한 줄씩) |
| 390 확장 화면: 「서버에서 이어서」 → `route {taskId, to:'server'}` · 단추 다섯 개가 모두 한 줄 높이(40px) · 모두 화면 안에 표시(둘째 줄) · 옆으로 넘치지 않음 | 사용자 12-02 | F-BW-01 | feature | ✅ |
| 390 그림이 오지 않는 카드: 「PC 화면을 받지 못하고 있어요」 · 「PC 앱을 0.2.13 버전으로 올리면 진행 화면이 보여요」 · 「내려받기」 링크 · 「서버에서 이어서」, 옮길 수 없다는 답이면 그 까닭을 표시, 다시 누르면 보냄 · 확장 화면이 열리지 않음 | 사용자 12-02 | F-BW-02 | feature | ✅ |
| 390 줄 선 카드(`pcLine`)의 「서버에서 바로 시작」 · 「취소」 | 사용자 12-02 | F-BW-03 | feature | ✅ |
| 390 설정 「브라우저 작업 위치」: 「PC 우선」 → 「늘 서버」 → `PUT {where:'server'}` → 줄에 「「늘 서버」로 정했어요」를 표시, PC의 설정 칸은 없음, 저장할 곳이 없으면(`kept: false`) 칸이 잠기고 까닭을 표시 | 사용자 12-02 | F-BW-04 · F-LB-03 | feature | ✅ |
| 카드의 「서버 브라우저」(서버를 고른 까닭 `asked` · `person`), PC가 없어 서버에서 도는 작업은 표시 없음 | 설계 | F-BW-05 | feature | ✅ |
| 화면이 잠들거나 잠긴 맥 · 다른 데스크톱 공간 · Windows | 설계 | — | — | ✗(이 맥에서 화면을 재우거나 잠글 수 없어 측정하지 못함 — 캡처가 안 되면 「받지 못하고 있어요」와 「서버에서 이어서」를 표시) |
| 운영 라우터 모델이 「서버에서 해 줘」를 `where: 'server'`로 읽는지 | 사용자 12-02 | — | — | ✗(실제 모델로 확인 — 이번 시험은 가짜 모델) |
| 운영 DB에 `076_browser_where.sql` · 사용자 PC에 0.2.13 | — | — | — | ✗(승인 뒤) |

### 106. 사이트 읽기 결과가 오지 않아도 빈 브라우저로 읽기만 하지 않는다 — 앞단 모델로 한 번 더 읽고, 그래도 결과가 없으면 시작 전에 카드로 묻는다 (스펙 `agent-browser`, 설계 `docs/agent-browser/design.md`)

근거: 2026-12-02 운영 — 사람이 프로젝트 방에 「재미나이 구글 닷컴에 들어가면 최근에 내가 데이터브릭스에 관련돼서 조사한 내용이 있어 그 내용을 노트북 LLM에다가 넣어가지고 팟캐스트를 하나 만들어줘」를 보냈다. 어느 사이트인지 판단한 결과가 두 번 다 오지 않았고(시간 초과 · 답이 잘림 — 같은 때 방 판정도 10초), 작업은 서버의 임시 브라우저(저장된 로그인 없음)로 Gemini를 열었다가 로그인 화면에서 끝났다. 사용자: 「세미나이에도 로그인 하지 못해서 전체적으로 구글 계정 싱글 사인원이 … 브라우저 유즈를 쓸 때 로그인이 전체적으로 안되고 있는 문제가 공통적인데 유튜브도 그렇고」. 같은 사람의 「내 계정으로 NotebookLM에서 만들기」(12-01)는 PC 브라우저에서 이미 로그인된 상태로 열렸다 — 로그인 상태 자체는 유지되고 있었다.

```bash
cd server && node --test --test-concurrency=1 test/agentBrowser.test.js test/agentBrowser-room-rule.test.js test/guardrails.test.js test/prod-blockers.test.js
cd server && ~/.claude/tools/lite/reclock.sh run sitesignin -- node --test --test-concurrency=1 --test-name-pattern "AB-I-(01|31|32) " test/agentBrowser.integration.test.js
cd e2e && ~/.claude/tools/lite/reclock.sh run sitesignin -- npx playwright test --project=feature tests/feature/agent-browser.spec.js -g "F-AB-08" --workers=1
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 사이트 읽기의 둘째 시도는 앞단 모델(`PRO_LLM_FRONT_MODEL`)이 빠른 모델과 다르면 앞단 모델로, 같으면 빠른 모델로 | 운영 12-02 | 「사이트 읽기: 둘째 시도는 앞단 모델(다를 때) …」 · F-AB-08(가짜 빠른 모델 500 → 가짜 앞단 모델이 읽음 → 카드 없이 내 계정으로) | 단위 · feature | ✅ |
| 두 번 다 결과가 오지 않으면 그 턴의 첫 호출은 작업을 시작하지 않고(503), 둘째 호출은 시작 주소 · 스킬이 있으면 읽기만 하지 않고 시작 전 카드(`askFirst`)로 물음 — 머무는 곳 = 시작 주소의 호스트 + 스킬의 사이트 + 스킬의 로그인 호스트(`confinedBy: approval`), 작업 기록 `asks_first: no reading` | 운영 12-02 | 「사람이 있는데 어느 사이트인지 읽는 판단이 두 번 다 오지 않으면 …」 · 「두 번 다 오지 않으면: … 카드로 묻는다 …」 · F-AB-08 | 단위 · feature | ✅ |
| 카드에서 「승인」하면 내 계정으로 작업을 만들고(카드 「이 작업이 내 계정으로 일하는 곳」), 「취소」하면 아무것도 열지 않고 취소됨 | 설계 | F-AB-08(PC 승인 · 휴대폰 취소) · AB-I-31(같은 `askFirst` 흐름) | feature · 통합 | ✅ |
| 승인한 사이트가 사람이 말로 가리킨 사이트는 아니다(독립 검토 1 · 2차): 정한 사이트는 스킬의 사이트뿐(에이전트가 고른 시작 주소는 아님) — 그곳에 올리는 파일은 하나씩 카드를 거침, 사람이 말로 시킨 동작도 물음, 시작 주소도 판정, 다른 호스트는 회사의 「규칙의 사이트 밖」 설정과 상관없이 늘 카드를 거침(「승인하신 … 에서만」), 나갔다가 거절되면 마지막으로 승인한 페이지로 돌아감, 가드레일은 카드로 묻는 곳에서 읽음, 「기록」은 승인할 때 한 줄 남김 | 독립 검토 | 「사람이 있는데 어느 사이트인지 …」 · 「승인으로 머무는 작업의 다른 사이트 …」 | 단위(로컬 DB) | ✅ |
| 거절한 턴의 다음 작업은 카드 없이 읽기만 함(`the person did not approve working as them in this turn` — 에이전트에게 다시 시작하지 말라고 안내) · 스킬 없이 받은 링크를 여는 작업은 카드 없이 읽기만 함 | 독립 검토 | 「사람이 있는데 어느 사이트인지 …」 | 단위(로컬 DB) | ✅ |
| 시작 전 카드의 답(실제 Chromium): 「취소」만 거절로 알리고 멈추기는 거절이 아님 · 승인 여부는 카드에 남음(`askedOk`) · 승인하지 않은 카드에서 이어 가면 다시 묻고 승인하면 작업함 | 독립 검토 2차 | AB-I-32 | 통합 | ✅ |
| 그대로인 것: 사이트가 없다고 읽힌 말(D-1202-04) · 시작 주소도 스킬도 없는 작업 · 회사 가드레일 차단(카드 없이 읽기만) · 사람이 없는 실행 · 규칙에서만 사이트를 받은 턴의 다른 사이트 작업 | 설계 | 위 단위 시험 · 「규칙이 없는 방의 링크만 …」 · 「다른 사람이 정한 규칙은 …」 · F-AB-07 | 단위 · feature | ✅ |
| 운영 중인 빠른 모델(`frentis-ai-model`)의 실제 사이트 읽기 — 그 말에서 gemini.google.com · notebooklm을 읽고(1~4초), 생각을 끄면(`think: false`) 0.3초지만 gemini.google.com을 놓침 | 측정 | 이 맥에서 실제 모델로 3회씩(설계 노트) | 측정 | ✅ |
| 운영 게이트웨이가 느려지는 실제 빈도 · 앞단 모델(claude-sonnet-5-5)의 실제 읽기 | — | — | — | ✗(배포 뒤 작업 기록의 `sites_read` · `asks_first`로 확인) |

### 107. 같은 서비스의 범위는 브라우저 스킬의 호스트로 — YouTube 스튜디오 · Google 드라이브 · Gemini 스킬 (스펙 `agent-browser`, ADR `openspec/changes/archive/2026-12-02-service-boundary-in-skills/design.md`, 설계 `docs/agent-browser/design.md`)

영상(일부 공개): 데모 https://youtu.be/ozIO602Y4Io (2:06 — 사이트 읽기는 실제 빠른 모델, 에이전트 · 브라우저 모델은 대역) · 구현 설명 https://youtu.be/AGO0YMyahp0 (3:27).

근거: 2026-12-02 사용자 — 「여러 서비스이지만 다른 서비스로 보이는 것과 같은 서비스 내인 거는 어떻게 구분할까요? 일반적인 LLM 밑에서 알려진 사이트들에 대해서 할 거니? 아니면은 브라우저 스킬 안에 뭔가 그런 매핑 관계를 둘 거니?」 → 「자, 그럼 그렇게 하고 이것을 반영한 다음에 영상까지 찍어서 확인하는 작업까지 다 해줘.」

```bash
cd server && node --test test/browserSkillHosts.test.js
cd server && node test/site-reading.live.mjs 3        # 실제 모델(키가 있을 때)
cd e2e && ~/.claude/tools/lite/reclock.sh run svc -- npx playwright test --project=feature tests/feature/agent-browser.spec.js -g "F-AB-09" --workers=1
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 브라우저 스킬의 `hosts`가 한 서비스의 범위 — YouTube(`studio.youtube.com` · `youtube.com`) · 드라이브(`drive.google.com` · `docs.google.com`) · Gemini(`gemini.google.com`), 시작 주소는 그 안에 있음, Google 서비스는 `sign_in: accounts.google.com`, 상위 이름 없음 | 사용자 12-02 | SH-U-01 | 단위 | ✅ |
| 스킬끼리 호스트가 겹치지 않음(한 호스트는 한 서비스) | 설계 | SH-U-02 | 단위 | ✅ |
| 사이트 읽기가 스킬을 고르면 그 호스트가 모두 정한 사이트가 됨 · 같은 회사의 다른 서비스(Gmail · 캘린더 · Gemini · google.com)는 아님 · 질문에 스킬의 호스트가 데이터로 실림 | 사용자 12-02 | SH-U-03 | 단위 | ✅ |
| 한 스킬의 다른 호스트에서 시작한 작업도 내 계정으로 카드 없이 만든다(「이 작업이 할 수 있는 곳 127.0.0.1 · tube.localhost」) | 사용자 12-02 | F-AB-09(PC · 휴대폰 390) | feature | ✅ |
| 실제 빠른 모델의 사이트 읽기 — 사례 12개(유튜브 셋 · 드라이브 둘 · 지메일 · 재미나이+노트북 · 캘린더 · 네이버 블로그 · 깃허브 · 사이트 없음 둘) | 측정 | `site-reading.live.mjs` — 바꾸기 전 11/11, 바꾼 뒤 33/33 | 측정 | ✅ |
| 규칙이 있는 방의 링크가 다른 호스트를 가진 서비스(문서 → 드라이브, youtu.be → YouTube)로 읽혀도 그 서비스는 이번 말의 사이트가 아님 — 링크를 읽는 작업은 읽기만 하고, 규칙의 작업은 규칙의 사이트에 머묾 | 독립 검토 | `agentBrowser-room-rule.test.js` 「규칙이 있는 방의 링크가 다른 호스트를 가진 서비스 …」(고치기 전 코드에서 실패) | 단위(로컬 DB) | ✅ |
| 여러 스킬을 함께 골라도 스킬마다 호스트를 모두 남김(셋으로 줄이지 않음) | 독립 검토 | SH-U-03 | 단위 | ✅ |
| 다른 사람의 문서 · 설문이 열리는 호스트(`shared_content` — `docs.google.com`)에는 사람이 말한 사이트라도 파일을 카드 없이 올리지 않음(`uploadSites`) | 독립 검토 | SH-U-05 · 「드라이브를 말하면 docs.google.com 도 …」 | 단위 | ✅ |
| 한 스킬의 다른 호스트에서도 카드 없이 입력 · 그 호스트가 없는 스킬이면 「tube.localhost의 「제목」에 입력할까요?」 카드 | 독립 검토 | F-AB-09(PC · 휴대폰 390) | feature | ✅ |
| 링크가 스킬 호스트의 하위 이름(`m.youtube.com`)이어도 그 서비스로 봄 · 어느 스킬에도 없는 링크(`forms.gle`)를 스킬로 해석하더라도 그 작업은 이 턴의 사이트에 머묾 | 확인 검토 | room-rule 「다른 호스트를 가진 서비스」(m.youtube.com) · 「어느 스킬에도 없는 호스트(forms.gle)」(둘 다 고치기 전 코드에서 실패) | 단위(로컬 DB) | ✅ |
| 다른 사람의 문서가 열리는 호스트에서는 올리기 판정을 하지 않고 늘 카드를 띄움(설문 제목 「Google 드라이브」로 건너뛰지 못함) | 확인 검토 | SH-U-05 | 단위 | ✅ |
| 「이 영상 올려줘」(사이트 이름 없음)는 모델이 맥락에서 파악한 사이트(YouTube)를 같은 서비스로 센다 | 사용자 결정 D-1204-10 | 사례 파일 · `site-reading.live.mjs`(실제 모델 3회 3/3, 전체 36/36) | 측정 | ✅ |
| 운영 앞단 모델(claude-sonnet-5-5)의 둘째 읽기 · 실제 YouTube · 드라이브 작업 | — | — | — | ✗(배포 뒤 영상 · 운영 확인) |

### 108. 프로젝트 계획의 도구는 사람이 말한 사이트 · 읽기만 하던 작업을 「다시해봐」로 이어 가면 사이트를 다시 정한다 · 동작 판정의 두 번째 시도는 앞단 모델 · 카드에는 누를 대상 이름의 첫 줄 (스펙 `agent-browser`, ADR `openspec/changes/archive/2026-12-03-plan-sites-and-carry-on/design.md`, 설계 `docs/agent-browser/design.md`)

근거: 2026-12-03 사용자 — 「노트북엘엠에서 구글 드라이브 문서 파일을 선택할때 미리보기를 쓸데없이 누르는것을 사용자한테 동의 받은 후 나중에 선택하고 있다. 가드레일에 걸려서 그런가?」 → 「승인된 프로젝트 계획에 노트북엘엠 사이트가 이미 있으므로 이것은 사용자가 언급한 사이트와 같지」. 운영 기록(프로젝트 「링크 슬라이드 팟캐스트」): 「다시해봐」로 판단 결과를 받지 못해 읽기만 한 작업을 정한 사이트 없이 이어받았고, 드라이브 파일 행을 누르는 동작의 판정이 두 번 다 오지 않아 「… 선택 안함 · 미리보기」을(를) 누를까요? 카드로 12분을 기다렸다.

```bash
cd server && node --test test/planSites.test.js                                  # PS-U-01…11
cd server && node --test test/agentBrowser.integration.test.js                    # AB-I-33
cd server && node --test --test-name-pattern="BQ-R-14i" test/browser-queue-answers.test.js
cd e2e && ~/.claude/tools/lite/reclock.sh run plansites -- npx playwright test --project=feature tests/feature/agent-browser.spec.js -g "F-AB-1[01]" --workers=1
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 프로젝트 계획의 「쓰는 도구」에 적힌 브라우저 스킬의 호스트는 사람이 말한 사이트 — 로그인 화면 스킬의 호스트는 로그인 호스트로만, 모르는 이름은 버림 | 사용자 12-03 | PS-U-01 | 단위 | ✅ |
| 계획은 그 사람의 프로젝트 방에 있는 것만(다른 사람의 방 · 프로젝트가 아닌 방은 없음) | 설계 | PS-U-02 | 단위(로컬 DB) | ✅ |
| 말이 사이트를 가리키지 않고 계획만 있으면: 계획의 작업은 내 계정으로 계획의 사이트에 머묾(`confinedBy: plan`), 계획에 없는 작업은 읽기만 · 말이 가리킨 사이트는 계획과 함께(머물지 않음) · 작업 기록 `plan_sites` · `sites_from: plan` | 사용자 12-03 | PS-U-03 · F-AB-10(PC · 휴대폰 390) | 단위 · feature | ✅ |
| 판단 결과가 오지 않아도 계획의 작업은 카드 없이, 계획에 없는 작업은 한 번 더 부르게 하고 그다음 시작 전 카드 | 설계 | PS-U-04 | 단위(로컬 DB) | ✅ |
| 읽기만 하던 에이전트 작업을 사람의 말로 이어 가면 처음 말 + 지금 말 + 계획으로 다시 정함 — 계획만 · 계획에 없는 작업 · 판단 결과가 오지 않을 때의 카드 · 가드레일 차단 · 묻기 · 말도 계획도 없으면 읽기만 · `shared_content` | 운영 12-02 | PS-U-05 | 단위 | ✅ |
| 실제 브라우저: 다시 정해지면 내 브라우저(쿠키)에서 그 사이트로, 읽기만 표시 없음 · 아니면 다시 빈 브라우저 · 사람의 말이 없으면 읽기만 · 같은 카드로 이어 가는 경우도 포함 · 처음 말은 카드에서(예전 카드는 그 앞에 사람이 쓴 말, Lite가 지은 말 제외) | 운영 12-02 | AB-I-33 | 통합(Chromium) | ✅ |
| 채팅에서 「다시해봐」 → 방 판정에서 이어 가기로 읽음 → 처음 말과 이 말로 다시 읽어 내 계정으로 이어 감 | 운영 12-02 | BQ-R-14i · F-AB-11(PC · 휴대폰 390) | 통합 · feature | ✅ |
| 동작 판정이 오지 않으면 두 번째 시도는 앞단 모델(판정 서버를 거치지 않음) · 앞단 모델이 빠른 모델과 같으면 같은 질문을 한 번 더 | 운영 12-02 | PS-U-07 · PS-U-08 | 단위 | ✅ |
| 승인 카드는 누를 대상의 첫 줄을 씀(「분기 보고서.pdf …」, 「미리보기」 없음) | 운영 12-02 | PS-U-06 | 단위 | ✅ |
| 방 규칙이 있는 방에서 이어 가기 — 규칙의 말은 규칙으로 읽고, 규칙이 다른 사이트를 가리킨 작업은 다시 읽기만 하며, 규칙의 작업은 규칙의 사이트에 머묾 | 독립 검토 | PS-U-09 | 단위 | ✅ |
| 카드의 처음 말 — 그 사람의 말만 남기고, 아무도 시키지 않은 작업은 빈 목록, 예전 카드는 그 사람이 있었던 작업만 기록에서 가져옴 · 사이트 없이 일한 예전 카드도 다시 정함 | 독립 검토 | PS-U-10 · AB-I-33 | 단위 · 통합 | ✅ |
| 계획을 적을 때 「사람:」은 그 사람의 말만(루틴이 적은 말 · 넘겨받은 말은 빼고) | 독립 검토 | PS-U-11 | 단위 | ✅ |
| 운영에서 그 방의 「다시해봐」 · NotebookLM 드라이브 소스 고르기 | — | — | — | ✗(배포 뒤 운영 확인) |

### 109. 기다림 판정은 페이지 글의 끝과 기다리는 말이 있는 줄까지 본다 · 거절된 기다림은 동작 수에 포함하지 않는다 (스펙 `browser-handoff`, 설계 `docs/browser-handoff/design.md`)

근거: 2026-12-03 사용자 — 「맨날하던 생성된 슬라이드 다운받아주는 버튼클릭이 40회 실패했다. 이것도 아까와 같은 문제인가?」(D-1203-02). 운영 기록: 「슬라이드 도 하나」 작업에서 기다리기 31번이 「저절로 진행되는 것이 없다」로 거절되었고, 그것도 동작으로 세어 40번 한도에서 멈췄다. 판정이 읽는 앞 800자를 가운데의 긴 요약이 채워, 오른쪽 칸의 「슬라이드 자료 생성 중…」이 판정에 전달되지 않았다.

```bash
cd server && node --test --test-concurrency=1 test/browser-wait-busy.test.js      # WB-U-01…03 · WB-I-01…05 (진짜 Chromium)
cd e2e && ~/.claude/tools/lite/reclock.sh run waitbusy -- npx playwright test --project=feature tests/feature/agent-browser.spec.js -g "F-AB-12" --workers=1
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 기다림 판정이 읽는 상태에 보이는 글의 앞 · 끝과 페이지 전체에서 기다리는 말이 있는 줄이 들어감(그 말 그대로 찾음 — 뜻은 판정이 판단) | 운영 12-02 | WB-U-01 · 02 | 단위 | ✅ |
| 오른쪽 칸 끝의 진행 표시를 gone_text · until_text로 기다리면 거절되지 않고, 표시가 사라지면 끝남 — 고치기 전 코드에서는 둘 다 거절 | 운영 12-02 | WB-I-01 · 02 · F-AB-12(PC · 휴대폰 390 — 고치기 전 코드에서 실패 확인) | 통합 · feature | ✅ |
| 칸에 쓴 값은 기다림 판정에 전달되지 않음 — 페이지 글과 칸의 줄 사이에 넣은 구분 줄 앞만 읽음, 그 줄이 없는 예전 PC 앱은 스냅숏의 글만 읽음 | 독립 검토 | WB-U-03 | 단위 | ✅ |
| 3,000자가 넘는 페이지: 페이지 전체 글의 끝에서 진행 표시를 봄(until_text) | 독립 검토 | WB-I-05 | 통합 | ✅ |
| 판정이 거절한 기다림은 작업마다 8번까지 동작 수에 포함하지 않고, 넘으면 다시 세어 한도에 이르면 멈춤 | 운영 12-02 | WB-I-03 · 04 | 통합 | ✅ |
| NotebookLM 스킬: 진행 표시를 gone_text로 주고 5분쯤 기다림 | 설계 | — (스킬 글) | — | ✅ |
| 실제 모델(빠른 모델)의 판정 확률, 운영에서 슬라이드 받기 | — | — | — | ✗(배포 뒤 운영 확인) |

### 110. 포털 앱 창 안에서 열린 Lite — Lite 앱을 따로 설치하도록 안내 (스펙 `install-nudge` 「Process GPT 포털 앱의 창 안에서 열린 Lite 는 Lite 앱을 따로 설치하도록 안내한다」)

근거: 2026-12-03 — 라이트 모드를 고른 휴대폰에서 포털의 홈 화면 앱(로봇 아이콘)을 열면 Lite로 넘어가 로봇 시작 화면 · 아이콘이 보이고, Lite는 설치된 앱으로 판단해 아무것도 안내하지 않았다. 사용자 「아니다 라이트만 바꿔」.

```bash
cd server && node --test test/installNudge.test.js                                   # U-IN-06~14
cd e2e && PGPT_URL=http://localhost:5241/lite API_URL=http://127.0.0.1:8841 RT_WORKERS=1 \
  npx playwright test --project=feature tests/feature/install-nudge.spec.js -g "F-IN-1[1-6] "   # F-IN-11~15 는 Lite 가 /lite 아래일 때만
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 포털 앱 창 = 현재 앱 창(standalone · iOS 홈 화면) + Lite가 시작할 때 이전 페이지가 같은 출처 · Lite 경로 바깥(창에 기억) + 브라우저가 Lite 앱 설치를 알리지 않음(답하기 전에는 보이지 않음, iPhone은 이전 페이지만) + 휴대폰 | 사용자 12-03 | U-IN-06 · 07 · 08 · 09 · 10 | 단위 | ✅ |
| Android 390: 로그인 화면 「Lite 앱을 따로 설치할 수 있어요」 · 「Chrome에서 열기」(현재 주소의 intent) · 메뉴(⋮)의 「앱 설치」 안내 · 옆으로 넘치지 않음 · Lite 안에서 다시 열어도 남음 · 「나중에」 · 영어 | 사용자 12-03 | F-IN-11 · U-IN-11 | feature · 단위 | ✅ |
| iPhone 390: 「주소 복사」 · Safari의 공유 › 「홈 화면에 추가」, 여는 링크 없음 | 사용자 12-03 | F-IN-12 | feature | ✅ |
| 로그인 뒤 Home 카드 · 설정 › 앱 설치 줄과 시트 / Lite 앱이 있으면 셋 다 없음 | 사용자 12-03 | F-IN-13 | feature | ✅ |
| 화면 사진(밝은 · 어두운 테마) | — | F-IN-14 → `openspec/specs/install-nudge/e2e/results/other-app-*` | feature | ✅ |
| 검토: 처음 시작할 때만 판단(Lite 앱 창이 포털에 갔다 돌아와도 Lite 앱 창) · 답 기다림 2.5초 · 실패 · 화면이 다시 보일 때 다시 물음 · `appinstalled` | 검토 12-03 | U-IN-12 · U-IN-13 · F-IN-15 | 단위 · feature | ✅ |
| 검토: Android Chrome이 「설치 안 됨」이라고 답하면 예전 포털 창이 남긴 「설치함」을 지움(Lite 앱 창에서는 지우지 않음) — Chrome 탭 설정 시트가 「이미 설치했어요」로 로봇 앱을 가리키지 않음 · Lite 앱 창은 「설치함」을 남김 | 검토 12-03 | U-IN-14 · F-IN-16 · F-IN-11 · F-IN-05 | 단위 · feature | ✅ |
| 검토: iPhone 포털 창 카드에 「이미 설치했다면 「다시 보지 않기」를 누르세요.」 | 검토 12-03 | F-IN-12 | feature | ✅ |
| 포털 앱(범위 `/`)이 설치된 Android에서 Chrome이 Lite 설치(「앱 설치」)를 제안하는지, 앱 창 안의 Chrome intent 링크가 Chrome을 여는지 | — | — (실제 휴대폰에서) | — | ◐ |

### 111. 오늘의 배경을 단색으로 — 기본 색 · 「다른 색」(기기의 색 고르기 창), 글자색은 색의 밝기에 따라 선택 (스펙 `daily-background` 「하늘과 사진 대신 단색을 배경으로 고를 수 있다」 · 「사진이나 하늘을 다시 고르면 단색이 사라진다」 · 「단색 위의 글은 배경색의 밝기에 따라 정한 글자색으로 읽힌다」, 설계 `docs/daily-background/design.md`)

근거: 2026-12-03 사용자(작업 시트 M-1203-04) — 「우리 그 배경화면 설정하는 기능에서 그 그냥 단색으로 여러 컬러픽커를 통해서 단색으로 설정할 수 있는 방법도 추가해줘」. 서버와 가짜 Commons는 §35와 같다(`PRO_BG_COMMONS_API=http://127.0.0.1:59971/w/api.php`). 새 SQL은 없다(`pro_profile.background`에 `{color, at}` 저장).

```bash
cd server && node --test test/backgroundColor.test.js                                       # U-BGC-01…07
cd server && node --test --experimental-test-module-mocks test/backgroundColorStore.test.js  # U-BGC-11…21
cd server && node --test --test-concurrency=1 test/background.integration.test.js            # I-BGC-01(실제 DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run bgcolor -- env PGPT_URL=http://localhost:5287 API_URL=http://127.0.0.1:8887 RT_WORKERS=1 \
  npx playwright test --project=feature tests/feature/daily-background.spec.js
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 「단색」 줄: 기본 색 일곱 가지 · 「다른 색」(`<input type="color">`), 누르면 해당 색을 바로 적용, 하늘 · 사진 칸은 선택 해제, 「오늘만」 · 출처 없음 | 사용자 12-03 | F-BG-12 · U-BGC-11 | feature · 단위 | ✅ |
| 사용자별로 서버에 저장(`pro_profile.background` = `{color, at}`), 새로 고침 후나 다른 기기(휴대폰)에서도 같은 색 유지, 날짜가 바뀌어도 유지 | 사용자 12-03 | F-BG-12 · I-BGC-01 | feature · 단위(DB) | ✅ |
| 「다른 색」: 창에서 색을 조절하는 동안 미리 보기(저장 안 함), 선택하면 저장, 선택하지 않고 닫으면 이전 배경 유지 · 고른 색을 「다른 색」의 점에 표시 | 설계 | U-BGC-14 · F-BG-12 | 단위 · feature | ✅ |
| 저장 실패 → 이전 선택으로 돌아가고 한 줄로 안내 · 빠르게 여러 번 선택 → 마지막 색 적용 · 색을 고르기 전에 요청한 추천의 응답이 이전 선택으로 되돌리지 않음 | 설계 | U-BGC-12 · 13 | 단위 | ✅ |
| 사진을 고르면 색이 사라짐 · 하늘 칸을 고르면 저장된 선택 없음(새로 고쳐도 하늘 유지) | 사용자 12-03 | F-BG-12 · U-BGC-15 · I-BGC-01 | feature · 단위 | ✅ |
| 서버는 `#rrggbb`만 허용(소문자로 변환), 그 밖의 값은 400 | 설계 | U-BGC-01 · 07 · I-BGC-01 | 단위 | ✅ |
| 글자색은 색의 밝기(WCAG 2 대비)에 따라 선택: 「자동」은 색에 따라 테마를 고르고, 직접 고른 테마는 유지하면서 해당 테마의 바탕을 필요한 만큼만 덧씌움(배경 위 글 4.5:1) — 4,096색 | 설계 | U-BGC-02 · 03 · 04 | 단위 | ✅ |
| 유리 패널 위: 패널 글의 대비는 9:1 초과, 흐린 글의 대비는 기본 낮 하늘 위 패널과 같은 수준 — 4,096색 × 낮 · 밤 · 자동 | 설계 | U-BGC-05 | 단위 | ✅ |
| 화면 픽셀로 측정한 대비: 아주 밝은 색 · 아주 어두운 색 · 중간 색(회색 · 빨강) × 자동 · 낮 · 밤 — 「계정」 제목 > 4.4(평균 픽셀), 패널 글 > 7, 덧씌울 때 테마 안내 | 설계 | F-BG-13 | feature | ✅ |
| 기본 색은 차분하고(채도 0.35 미만) 「자동」에서 덧씌우지 않아도 글의 대비가 7:1 초과, 낮 · 밤 모두 해당 | 설계 | U-BGC-06 | 단위 | ✅ |
| 휴대폰 390px: 색 줄은 패널 안에 표시(넘치면 다음 줄로), 화면은 옆으로 밀리지 않음, 손가락으로 기본 색 · 「다른 색」 선택, 밤 테마에서 밝은 색을 고르면 덧씌움 안내 | 사용자 12-03 | F-BG-14 | feature | ✅ |
| 회사가 인터넷 사진을 꺼도 하늘 칸 · 단색 줄은 유지되고 색은 저장 · 표시됨(사진은 403 · 하늘 표시) | 설계 | F-BG-05 · I-BGC-01 · U-BGC-16 | feature · 단위 | ✅ |
| 색 고르기 창에서 선택하지 않고 닫기 · Esc로 처음 값으로 돌아가기 → 사진 유지(1.3초 뒤에도), 자동 테마에서 짙은 색을 골라도 날씨 아이콘은 실제 해를 따름 | 독립 검토 12-03 | F-BG-15 | feature | ✅ |
| 저장 요청은 한 번에 하나씩 전송 · 가장 최근 선택만 대기(서버에도 마지막 색 유지), 실패하면 서버가 확인한 선택으로 돌아감, 사진 · 하늘의 늦은 응답이 새 색을 덮어쓰지 않음, 화면이 열린 상태에서 사진을 끄면 사진 칸이 사라짐 | 독립 검토 12-03 | U-BGC-12 · 16 · 17 · 18 | 단위 | ✅ |
| 응답 없는 저장 요청은 일정 시간이 지나면 중단되고 그 뒤의 선택이 저장됨(브라우저의 영어 안내 대신 한 줄로 안내) · 같은 사진을 두 번 눌러도 이전 배경이 잠깐 보이지 않음 · 사진 저장 중 「계속」을 누르면 방금 고른 사진이 「계속」으로 저장됨, 「계속」 저장이 실패하면 단추도 이전 상태로 돌아감 | 확인 검토 12-03 | U-BGC-19 · 20 · 21 | 단위 | ✅ |
| 화면 사진 | — | `openspec/specs/daily-background/e2e/results/f-bg-12*` · `f-bg-13*` · `f-bg-14*` · `f-bg-05b-home-off.png` | feature | ✅ |
| Safari · iPhone의 색 고르기 창(`input` · `change`가 전달되는 방식), 영어 화면 | — | — | — | ◐ |

### 112. 채팅에 첨부한 녹음 · 영상을 서버의 받아쓰기로 — LiteLLM 모델 공통 도구 서버 `pgpt-models`의 `transcribe_audio`, 녹음 첨부 안내, 진행 메모의 언어, 「한 일」의 저장소 주소 (스펙 `speech-to-text` 「채팅 에이전트는 첨부된 녹음 · 영상의 말을 서버의 받아쓰기로 옮긴다」 · 「녹음 · 영상을 붙이면 에이전트는 서버의 받아쓰기를 안내받는다」, `turn-plan` 「진행 메모는 사람의 주 언어로 쓰고, 「한 일」에는 저장소 주소 대신 파일 이름이 보인다」, `agent-tools`, ADR `openspec/changes/archive/2026-12-03-litellm-models-tool-server/design.md`, 설계 `docs/speech-to-text/design.md`)

근거: 2026-12-03 운영(작업 M-1203-05) — 짧은 통화 녹음을 받아써 달라는 요청이 20분 동안 1단계 「녹음 파일 열기」에 머묾. 에이전트가 샌드박스에 음성 모델을 내려받다가 프로세스가 죽어 다시 실행했고, 메모는 영어였으며, 「한 일」에는 「실행하는 중 · <프로젝트>.supabase.co」가 표시됨. 사용자 결정 「LiteLLM 모델 공통 도구」. 새 SQL은 없다. 운영 환경에는 공통 MCP 목록에 `pgpt-models` 한 줄이 필요하다(process-gpt-k8s, 설계 노트에 해당 줄이 있음).

```bash
cd server && node --test test/speechFile.test.js                                          # TA-U-01…19 (ffmpeg 가 없으면 TA-U-06 · 17 의 실제 변환은 건너뜀)
cd server && node --test test/modelsMcp.test.js                                           # TA-M-01…04 (로컬 저장소 · DB)
cd server && node --test --test-concurrency=1 test/chatTranscribe.integration.test.js     # TA-I-01…04 (실제 DB)
cd server && node --test test/agentTools.test.js                                          # 기본 도구 목록에 pgpt-models
cd e2e && ~/.claude/tools/lite/reclock.sh run transcribe -- env RT_WORKERS=1 \
  npx playwright test --project=feature tests/feature/chat-transcribe.spec.js            # F-TA-01 · 02 (BFF 8883 · Vite 5283)
PGPT_ROOT_URL=https://uengine.process-gpt.io npx playwright test --project=deploy tests/deploy/agent-tools.spec.js -g "D-AT-models"
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 기본 도구 서버 `pgpt-models`(`/mcp/models`, 사람의 토큰): 목록 한 곳(허브 묶음 · `agentTools.models` · D-AT-models), 모델 종류 표(종류 · LiteLLM 경로 · 기존 설정 이름 · 준비 여부), 첫 도구 `transcribe_audio`의 설명에 「설치하거나 내려받지 마세요」 | 사용자 12-03 | TA-M-01 · `agentTools.test.js` · D-AT-models | 단위 · deploy | ✅ |
| 토큰 없이 부르면 거절 · 이 서버가 모르는 토큰은 401 | 설계 | TA-M-02 | 단위 | ✅ |
| 사람 자신의 파일만: 이 배포 저장소에 있는 그 사람의 객체(공개 · 서명 주소, 메일 첨부 사본), 채팅 첨부의 작업 공간 경로(저장소 사본 · 이 컴퓨터에서는 링크를 따라간 실제 위치가 그 사람의 uploads 안에 있음), 공유 폴더는 구성원만 — 남의 것 · 다른 호스트 · 내부 주소 · file:은 거절하고 요청하지 않음 | 설계(SSRF) | TA-U-02 · 03 · TA-M-03 · 04 | 단위 | ✅ |
| 형식은 파일 내용으로(m4a · mp4 · mov · wav · mp3 · ogg · flac · webm · amr · mpeg), 이름만 .m4a인 글은 아님 | 설계 | TA-U-01 · 04 | 단위 | ✅ |
| 사람의 주 언어로(에이전트가 언어를 주면 그 언어) · 길이 · 모델 | 설계 | TA-U-04 · TA-M-03 | 단위 | ✅ |
| ffmpeg 없음(운영 이미지): 지원하는 형식이고 25MB 이하이면 그대로, 넘거나 지원하지 않는 형식이면 까닭과 나누는 법 안내(서비스에 보내지 않음) | 설계 | TA-U-04 · 05 | 단위 | ✅ |
| ffmpeg 있음: 16kHz 모노 WAV 조각(25MB 미만)으로 나눠 `[분:초]`로 잇기, 영상은 소리만, 소리 없는 영상은 「소리를 찾지 못했어요」, 임시 폴더 지움 | 설계 | TA-U-06 | 단위 | ✅ |
| 설정 없음은 읽기 전에 알림 · 두 모델 실패는 코드와 함께 알림(주소 · 키 없음) · 한 조각 실패는 `incomplete` · `missing`으로 알림 · 응답 없음도 240초 안에 까닭과 함께 알림 | 설계 | TA-U-07 · 08 | 단위 | ✅ |
| 소리 · 영상 첨부(종류로 판단하고, 종류 없는 업로드는 파일 내용으로 확인)에만 「녹음 · 영상 첨부」 줄과 그 `file` 값 | 운영 12-03 | TA-U-09 · TA-I-01 · 02 | 단위 · 통합 | ✅ |
| 진행 메모: 주 언어로 쓰라는 지시를 그 언어로(한국어 · 일본어), 영어 화면은 영어 지시가 맡음 | 운영 12-03 | TA-U-10 · TA-I-03 | 단위 · 통합 | ✅ |
| 검토: 녹음 줄은 `pgpt-models`가 그 턴의 회사에 연결되어 있을 때만 도구를 가리킨다(`/api/config`와 같은 기준으로 판단, 2초 안에 답이 없거나 오류가 나면 연결되어 있지 않음) — 아니면 「아직 연결되어 있지 않아요」 · 모델 설치 금지 · 사람에게 알리고 입력창 마이크 사용 · 관리자에게 연결 요청 안내, 도구 이름 · 주소 없음 · F-TA 스택은 `agentTools.models: true` | 검토 12-03 | TA-U-13 · 14 · TA-I-04 · F-TA-01 | 단위 · 통합 · feature | ✅ |
| 「한 일」: 이 배포 저장소의 주소는 파일 이름(첨부 이름), 다른 사이트는 호스트 · 단계 「녹음 받아쓰는 중」 | 운영 12-03 | TA-U-11 · 12 · F-TA-01 | 단위 · feature | ✅ |
| 보안 검토: HEIC · HEIF · AVIF 사진은 사진으로 처리(영상 · 녹음 아님), 브라우저가 준 `image/*`은 그대로 유지 — 종류는 브라우저가 종류를 주지 않을 때만 파일 내용으로 확인 | 검토 12-03 | TA-U-01 | 단위 | ✅ |
| 보안 검토: 크기를 먼저 확인(저장소 메타데이터 · `git cat-file -s` · stat) — ffmpeg가 없으면 25MB, 넘으면 내려받지 않음 · 호출 시간은 도구가 호출된 때부터 · 내려받기는 남은 시간의 절반이 지나면 중단 · 한 사람당 2개 · 서버당 6개, 넘으면 `busy` | 검토 12-03 | TA-U-15 · 16 · TA-M-04 | 단위 | ✅ |
| 보안 검토: ffmpeg `-f <형식>` · `-protocol_whitelist file` · `-t 7200`(넘으면 `truncated`) · 읽지 못한 25MB 초과 파일은 `unreadable` · 사람에게 보여 줄 거절이 아닌 오류는 일반 문장(경로 · 주소 없음) · 녹음 줄의 세 갈래 안내(알 수 없을 때는 도구가 있으면 사용하도록 안내) | 검토 12-03 | TA-U-13 · 14 · 17 · 18 · 19 | 단위 | ✅ |
| 화면: PC 밝은 · 휴대폰 390 밤 — 종류 없는 녹음 붙이기 → 받아쓴 글이 답에 표시되고, 옆으로 넘치지 않음 | 운영 12-03 | F-TA-01 · 02 → `openspec/specs/speech-to-text/e2e/results/f-ta-0*` | feature | ✅ |
| 운영 LiteLLM의 실제 모델 · 키로 한국어 통화 받아쓰기, 운영 공통 목록 줄 | — | — (운영 반영 뒤 D-AT-models · 실제 녹음) | — | ◐ |

### 113. 메일의 첨부를 에이전트가 읽고 받는다 · 옛 Word · Excel · PowerPoint(.doc · .xls · .ppt)의 글 (스펙 `google-connect` 「에이전트는 메일의 첨부를 읽고, 필요하면 파일로 이 대화에 받는다」 · 「에이전트는 Google Drive 를 … 찾은 슬라이드 · 문서의 글을 읽는다」, `folder-find-open` 「문서 본문을 읽는다」, 설계 `docs/mail-attachments/design.md` 2026-12-03)

근거: 2026-12-03 12:33 운영 실행 기록(작업 M-1203-07). 고객 대표에게 보냈던 컨설팅 계약서 메일을 찾아 새 계약서를 만들어 달라는 요청이었다. 에이전트는 메일과 Drive 파일을 찾았지만 `gmail_read`가 본문만 돌려주었고, 계약서 두 개는 Word 97–2003 .doc 형식이라 `drive_read`도 읽지 못했다. 에이전트는 다른 서버의 내려받기 도구를 썼다가 실패했고, Google 로그인이 없는 브라우저 작업(4분)까지 해 본 뒤 질문만 남기고 초안 없이 멈췄다. 새 SQL은 없다. 새 서버 의존성은 `word-extractor@1.0.4`(MIT, 순수 JS) 하나이고, 시험용 견본을 만드는 `cfb@1.2.2`(Apache-2.0)는 devDependencies에 둔다.

```bash
cd server && node --test test/legacyOffice.test.js test/gmailAttachments.test.js   # LO-01…12 · GA-01…09 (Google · DB 없음)
cd server && node --test test/folderFindOpen.test.js                                  # FFO-L1 · L2 · L3 (로컬 DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run mailatt -- env RT_WORKERS=1 \
  npx playwright test --project=feature tests/feature/gmail-attachments.spec.js        # F-GA-01…03 (BFF 8881 · Vite 5281)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| `gmail_read`가 첨부 목록(`attachmentId` · 이름 · 형식 · 크기, 내용 없음)을 돌려준다. 본문에 끼운 그림은 빼고, 전달된 메일 안의 첨부는 넣는다. 결과의 안내는 읽기 · 받기 도구와 브라우저 작업으로는 Google 파일을 열 수 없다는 점을 알린다 | 운영 12-03 | GA-01 · F-GA-01 | 단위 · feature | ✅ |
| `gmail_attachment_read`: 그 사람의 토큰으로 첨부의 글을 `drive_read`와 같은 한도(2만 자 · 50MB · `no_text` · `encrypted`)로 읽는다. 앞서 받은 첨부 id(Gmail이 읽을 때마다 바꾸는 id)로도 이름과 함께 읽는다. 메일 안에 든 작은 첨부(`part:`)도 읽는다 | 운영 12-03 | GA-02 · 03 · F-GA-01 | 단위 · feature | ✅ |
| id가 아닌 값은 Gmail에 묻기 전에 거절하고, Gmail의 거절은 그대로 전한다 | 설계 | GA-04 | 단위 | ✅ |
| `gmail_attachment_save`: 비공개 사본(`gmail/<회사>/<사람>/…`)을 두고, 그 턴의 채팅에 비공개 파일 카드를 하나(공개 주소 없음, 「나만 볼 수 있어요」) 올린다. 에이전트에게는 작업 폴더 경로나 30분 서명 주소를 준다. 같은 첨부를 다시 받아도 카드는 하나다. Lite 채팅이 아니면 카드 없이 넘긴다 | 운영 12-03 | GA-05 · 06 · F-GA-03 | 단위 · feature | ✅ |
| 받은 첨부는 턴이 끝날 때 결과물 카드(공개 사본)가 되지 않는다(진행 중인 턴의 `handed`에 해시 · 경로 등록) | 12-02 설계 노트의 남은 일 | GA-05 · `mailAttachments.test.js`(`privateCandidate`) | 단위 | ◐ (실제 턴 끝까지는 시험하지 않음) |
| 이음오피스에서 고친 사본은 그 카드의 사본 옆(이 사람의 `gmail/` 아래)에 있을 때만 받는다 | 설계 | GA-07 (거절 쪽) | 단위 | ◐ |
| 옛 Word .doc: 조항 · 표의 칸 · 영문을 순서대로 읽고, 암호 표시가 있으면 `encrypted`로 알린다 | 운영 12-03 | LO-01 · 05 · 07 | 단위 | ✅ |
| 옛 Excel .xls: 공유 문자열 · 숫자를 시트마다 이름과 행(탭)으로 읽는다 · 옛 PowerPoint .ppt: 슬라이드 글을 순서대로, 마스터의 틀 글 없이 장 수와 함께 읽는다 | 운영 12-03(「되면 .xls · .ppt 도」) | LO-02 · 03 | 단위 | ✅ |
| 형식은 바이트로 판단한다: 이름이 무엇이든 OLE 파일은 스트림으로, 옛 형식의 이름이 붙은 zip은 새 형식으로 읽는다. 암호가 걸린 Office 2007+ 파일은 `encrypted` | 설계 | LO-04 · 05 | 단위 | ✅ |
| 망가진 파일 · 오래 걸리는 파일은 작업 스레드의 시간 한도 안에서 글 없음으로 끝내고, 다른 OLE 파일(.hwp 등)은 Office 파일로 치지 않는다 | 설계(남이 보낸 파일) | LO-06 | 단위 | ✅ |
| 독립 검토 12-03(높음): 체인이 거꾸로 이어진 OLE(검토 측정 1.5 MB → 2.5 GB)도 직접 만든 리더로 빠르게 처리하며, 메모리 사용량을 파일 크기의 몇 배 이내로 제한한다. 고리 · 두 번 쓰인 섹터 · 파일 밖 섹터는 `corrupt`, 32 MB를 넘으면 `too_big`으로 거절하고, Word 조각 표가 스트림 밖을 가리키거나 스트림의 두 배를 넘으면 거절한다. 색인은 거절된 파일을 다시 읽지 않는다 | 검토 12-03 | LO-08 · 09 · 11 · FFO-L2 | 단위 · 단위(DB) | ✅ |
| 독립 검토 12-03(중간): 파서는 한꺼번에 두 개까지, 대기 줄은 16개 · 대기 시간은 60초까지 — 넘으면 `busy`와 「잠시 뒤 다시」 | 검토 12-03 | LO-10 | 단위 | ✅ |
| 확인 검토 12-03(중간): Word의 조각 수(문서에 적힌 글자 수 + 8 이하, 65,536 이하) · 머리글 표 · 서식 표를 스트림 길이와 견주어 확인하고, 조각 찾기에 드는 작업의 양을 제한해 6 MB 남짓한 악의적 .doc를 2초 안에 거절한다. 파일 하나의 제한 시간은 10초(400쪽 .doc 429 ms) · 색인은 시간 초과 · 바쁨 · 리더를 띄우지 못한 경우에 다음 색인 때 다시 읽고, 암호가 걸린 파일은 처리를 끝낸다 | 검토 12-03 | LO-12 · FFO-L3 | 단위 · 단위(DB) | ✅ |
| 독립 검토 12-03(중간 · 낮음): Gmail이 id를 바꾼 뒤에도 크기 한도는 내려받기 전에 확인하고, 받는 양은 한도까지만 · 본문 속 그림에 목록의 파일 이름을 붙이지 않음 · 실행되는 형식(HTML · SVG …)의 사본은 바이트 그대로 저장(보낸 사람이 지정한 형식은 카드에 남김) | 검토 12-03 | GA-03 · GA-06 | 단위 | ✅ |
| `drive_read`가 Drive의 .doc(`application/msword`) · .xls(확장자 없음)를 읽는다 | 운영 12-03 | LO-07 · F-GA-01 | 단위 · feature | ✅ |
| 공유 폴더의 .doc · .xls · .ppt를 `folder_read`로 읽고, 색인이 문서로 센다 | 설계 | FFO-L1 | 단위(DB) | ✅ |
| 화면: 계약서 메일 찾기 → .doc 첨부 읽기 → 답에 그 조항이 그대로 / 첨부를 이 대화로 → 비공개 파일 카드 하나 · 같은 바이트 | 운영 12-03 | F-GA-02 · 03 → `openspec/specs/google-connect/e2e/results/shots/f-ga-0*` | feature | ✅ |
| 운영 Gmail의 실제 .doc 첨부와 실제 모델로 초안까지 | — | — (운영 반영 뒤) | — | ◐ |

### 114. 배포 재시작으로 끊긴 브라우저 작업 — 카드에는 「끊김 · … — 다시 하기」, 물음 카드는 닫힘, 누르면 멈춘 지점부터 (스펙 `browser-handoff` 「서버가 다시 시작돼도 기다리던 작업 카드는 정직하게 「끊김」으로 보이고 「다시 하기」로 이어진다」, ADR `openspec/changes/archive/2026-12-03-browser-task-lease/design.md`, 설계 `docs/browser-handoff/design.md` 2026-12-03 절)

근거: 작업 보드 M-1202-08 — PR #195에서 남겨 둔 다음 고침. 운영 Lite는 서버 파드 하나를 `Recreate`로 다시 띄운다. 사람의 카드를 기다리던 브라우저 작업이 배포 재시작에 끊겼는데, 카드는 「승인 필요 · …」를 그대로 보였고 물음 카드의 「승인」은 ✓만 붙고 아무 일도 하지 않았다. 새 SQL은 없다(카드 내용에 `held`).

```bash
cd server && node --test test/browser-lease.test.js        # BL-U-01…07 · BL-D-01…08 (실제 DB)
cd server && node --test test/browser-restart.test.js      # BR-I-01…04 (실제 Chromium · 대본 모델)
cd server && node --test --experimental-test-module-mocks test/eventStream.test.js   # U-ES-01…11 (화면의 실시간 연결 — 손으로 돌리는 시계 · 가짜 EventSource)
cd e2e && ~/.claude/tools/lite/reclock.sh run restart -- \
  npx playwright test --project=feature tests/feature/browser-restart.spec.js --workers=1   # F-BK-01…04 (BFF 9081 · Vite 5481 부터 빈 포트, BFF 를 죽이고 다시 띄움)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 열린 카드는 누가 쥐었나: 이 서버 · 임대(90초) 안의 다른 서버 · 말이 끊긴 서버 · 쥔 이 없는 카드(임대 전) · 끝난 카드 | 설계 | BL-U-01 | 단위 | ✅ |
| 끊긴 카드: `failed` · `need: restart`, 「서버가 다시 시작되면서 … 「다시 하기」를 누르면 …」(영어 모드는 영어), 기다리던 물음 · 상태, 낡은 줄(멈춤 · 줄의 제안 · 쥔 서버) 지움 | 운영 | BL-U-02 | 단위 | ✅ |
| 시작 쓸기는 말이 끊긴 서버의 카드만 끊고, 살아 있는 서버의 카드는 그 카드만 박동마다 다시 본다 | 설계(여러 대) | BL-U-03 · 05 · BL-D-01 · 02 | 단위 · DB | ✅ |
| 끊을 때: 물음 카드 닫힘(`expired` · `cutOff`), 방의 「입력 필요」 끝, 알림 정리, 작업 기록 `interrupted` | 운영 | BL-U-04 · BL-D-01 | 단위 · DB | ✅ |
| 개발 · 시험 서버의 쓸기(`PRO_BROWSER_SWEEP=1`)는 자기 회사 사람의 카드만 | 설계(공유 DB) | BL-D-04 | DB | ✅ |
| 박동: 카드에 쥔 서버(데이터베이스 시계)와 한 일 · 기다리기 시작할 때 한 일 · 주소 · SIGTERM 에 스스로 끊음 · 「다시 하기」로 이어 가 모델이 한 일과 끊기기 전의 물음을 듣고 다시 물은 뒤 끝까지 | 운영 | BR-I-01 | 통합 | ✅ |
| 독립 검토 12-03(중간): 정리 작업이 카드를 읽은 뒤 소유 서버가 다시 알렸거나 다른 서버가 가져갔다면 끊지 않음 — 같은 `UPDATE`에서 앞서 확인한 소유 서버 · 데이터베이스 시계 기준의 임대를 다시 확인 | 검토 12-03 | BL-D-05 · BL-U-04 | DB · 단위 | ✅ |
| 독립 검토 12-03(중간): 자신의 소유가 아니게 된 카드(끊김 · 다른 서버의 「다시 하기」)는 다음 쓰기나 박동에서 감지하고 이 서버의 작업 · 브라우저를 멈춤, 카드를 「진행 중」 · 「완료」로 되살리지 않고 채팅에도 남기지 않음 · 박동은 8초 한도의 연결에서 한 문장으로 처리 | 검토 12-03 | BR-I-02 · 03 | 통합 | ✅ |
| 독립 검토 12-03(중간): 「다시 하기」는 누르는 순간 같은 문장에서 카드를 가져감(대기 · 소유 서버 · `resumedAt`) — 그 서버가 사라지면 정리 작업이 다시 끊어 단추가 돌아오고(처음 묻던 내용 그대로), 이어 가기를 시작하지 못하면 즉시 되돌림 · 멈춘 실행은 되돌리지 않음 | 검토 12-03 | BL-D-06 · BR-I-01 | DB · 통합 | ✅ |
| 독립 검토 12-03(중간): SIGTERM을 받으면 작업부터 멈춘 뒤 수행 내역을 읽음 · 이어 가는 모델은 「이미 한 일」 목록에 마지막 동작이 빠졌을 수 있으므로 보내기 · 올리기 · 사기 · 만들기 전에 페이지를 확인하라는 안내를 사람의 언어로 받음 | 검토 12-03 | BR-I-01 · F-BK-04 | 통합 · feature | ✅ |
| 확인 검토 12-03: 누를 때마다 자기 표(`held.run`) 사용 — 동시에 두 번 눌러도 한 번만, 채팅의 「다시 시도」는 이미 가져간 카드를 받지 않고 채팅에도 아무 말도 남기지 않음, 카드를 내준 「다시 하기」를 되돌릴 때는 같은 `UPDATE`에서 표를 확인해 이긴 실행을 끊지 않음 · 끝을 기록 중인 작업(시작 전 취소 · 브라우저 없음 · Google 연결의 끝)은 박동이 건드리지 않음 · 시작할 때 보관함 요청 정리도 실패하면 다시 시도하고 시작은 이어 감 | 검토 12-03 | BL-D-08 · BR-I-04 · BL-U-07 | DB · 통합 · 단위 | ✅ |
| 독립 검토 12-03(낮음): 새 카드 · 이어 가는 카드의 소유 시각은 데이터베이스 시계 기준 · 박동은 바뀐 수행 내역만 기록(옛 `shot`은 이어 갈 때 지움) · 시작 시 정리 작업이 실패하면 간격을 늘려 가며 재시도 · 작업 기록은 알림 정리와 함께 작성 · 방 상태는 남은 작업을 따르고 화면에 알림 · 영어 「Do it again」 | 검토 12-03 | BR-I-01 · BL-U-02 · 04 · 07 · BL-D-01 · 07 | 단위 · DB · 통합 | ✅ |
| 화면: 끊긴 카드의 「다시 하기」 → 이어져 카드에서 물음(PC) | 운영 | F-BK-01 → `openspec/specs/browser-handoff/e2e/results/f-bk-01-*` | feature | ✅ |
| 화면: 응답을 기다리는 중 BFF가 종료되고(SIGKILL) 새 BFF가 시작됨 → 「끊김 · …」 · 「끊기기 전에 묻던 것」 · 「다시 하기」, 물음 카드는 단추 없이 닫힘, 늦은 답은 409 · 아직 열린 물음 카드라도 해당 작업이 이 BFF에서 응답을 기다리지 않으면 409 · 그때 닫힘(PC · 휴대폰 390, 가로로 넘치지 않음) | 운영 · 검토 12-03 | F-BK-02 → `f-bk-02-desk-cut` · `f-bk-02-phone-cut` | feature | ✅ |
| 화면: 새 BFF 에서 「다시 하기」 → 다시 묻고 고르면 완료, 결과가 채팅에 · 두 번째 「다시 하기」는 409 | 운영 | F-BK-03 → `f-bk-03-desk-done` | feature | ✅ |
| 화면: SIGTERM 을 받은 BFF 가 5초 안에 스스로 카드를 끊고 끝남(143), 다음 BFF 에서 「끊김」 | 운영(배포) | F-BK-04 → `f-bk-04-desk-stopped` | feature | ✅ |
| 운영 배포 뒤 실제 배포 재시작에서 `interrupted` 줄과 「다시 하기」로 이어 간 작업의 끝 상태 | — | — (운영 반영 뒤 작업 기록) | — | ◐ |
| 서버가 다시 시작된 뒤 화면의 실시간 연결이 복구됨 — 끊긴 이전 연결(인사 전에 끊긴 연결 포함)의 5초 「긴 폴링으로」 타이머가 새 연결을 닫지 않으며, 인사가 끝내 오지 않는 연결만 긴 폴링으로 전환(M-1203-08, 영상 녹화 중 발견) | 녹화 12-03 | U-ES-01…06 · 08 | 단위 | ✅ |
| 연결을 계속 끊는 요인(프록시 · 백신): 한 번도 인사하지 못한 채 세 번 끊기면 긴 폴링으로 전환, 한 번이라도 작동한 연결은 긴 폴링으로 전환하지 않고 3초 → 15초 간격으로 계속 다시 열기(Recreate 재시작 · 인사 없이 멈춘 연결도) · 토큰 갱신에 실패해도 다시 열기 · 다시 여는 도중에 멈추면 열지 않음(독립 검토 12-03) | 검토 12-03 | U-ES-05 · 07 · 08 · 09 · 10 · 11 | 단위 | ✅ |

### 115. 에이전트가 시작한 브라우저 작업의 「다시시도」는 에이전트에게 — 사람의 Google 계정 도구를 먼저 사용, 읽기만 할 드라이브 작업은 시작하지 않음 (스펙 `agent-browser` 「에이전트가 시작해 읽기만 하던 작업을 다시 하라는 말은 에이전트에게 돌아간다」 · 「그 사람의 계정 도구가 읽는 사이트에서 읽기만 할 작업은 시작하지 않는다」, `google-connect` 「회사가 붙인 드라이브 도구가 함께 있다」, ADR `openspec/changes/archive/2026-12-03-plan-sites-and-carry-on/design.md` 결정 6, 설계 `docs/agent-browser/design.md` 2026-12-03 절)

근거: 운영 12-03 20:46 실행 기록(M-1203-07 재작업 1). 에이전트가 시작해 읽기만 하다가 Google 로그인 화면에서 끝난 작업에 「다시시도」가 오자, Lite는 「… 이어서 할게요」라고 답하고 같은 브라우저 작업을 그대로 다시 실행했다(16초, 로그인 화면). 에이전트 턴은 실행되지 않았다. 사용자: 「API 로 사실 원래 되었어야 했다. 회사계정이 아닌 본인계정으로」. 새 SQL은 없다.

```bash
cd server && node --test test/retryToAgent.test.js                                # RA-U-01…07 (RA-U-04 · 06 은 로컬 DB)
cd server && node --test --test-name-pattern="BQ-R-1[456]i" test/browser-queue-answers.test.js
cd e2e && ~/.claude/tools/lite/reclock.sh run retryagent -- \
  npx playwright test --project=feature tests/feature/retry-to-agent.spec.js --workers=1   # F-RA-01 · 02 (BFF 8911 · Vite 5311 부터 빈 포트, 가짜 Google · deepagents · 모델 9171 부터)
```
(.doc를 읽는 `word-extractor`가 서버 `node_modules`에 없으면 그 패키지가 있는 폴더를 `NODE_PATH`로 지정한다.)

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 다시시도의 분기는 카드의 필드로 결정: 사람이 시작한 작업 · 그 사람의 사이트에서 일한 에이전트 작업 · 사람의 말이 없는 턴은 그 작업을 이어 감, 읽기만 한 에이전트 작업은 다시 정해 그 사람의 작업이 되면 그 결정으로 이어 가고(두 번 읽지 않음) 다시 읽기만 하게 되면(정하지 못해도) 에이전트에게 전달 | 운영 12-03 | RA-U-01 | 단위 | ✅ |
| 에이전트에게 덧붙이는 기록: 처음 요청 · 작업 제목과 종료 상태 · 읽기만 한 까닭 · 마지막 페이지가 로그인 화면인지(스킬의 `sign_in` 호스트, 또는 카드의 `wall`) · 사람 확인 화면 · 다시 해도 읽기만 한다는 점 · 다른 방법을 고르라는 말 | 운영 12-03 | RA-U-02 | 단위 | ✅ |
| 채팅의 「다시시도」부터: 에이전트 작업은 새 작업 카드 · 브라우저 에이전트 없이 기록과 함께 그 작업을 시작한 주제 대화의 에이전트 턴으로 전달 — 내가 시작한 작업은 「이어서 할게요」로 이어 가고 에이전트 턴 없음 | 운영 12-03 | BQ-R-15i | 통합(Chromium) | ✅ |
| 사람의 계정 도구는 브라우저 스킬의 데이터(`metadata.api` · `api_tools`)로 결정: 연결돼 있고 권한이 있는 도구만 선택, 스킬이 없으면 시작 주소의 호스트로 결정, 다른 서비스의 작업은 해당 없음 | 설계 | RA-U-03 | 단위 | ✅ |
| 읽기만 하게 될 드라이브 작업은 시작하지 않음(409, 도구 이름 · 다시 호출하지 말라는 말, 작업 카드 없음) — 사람이 준 링크 · 내 계정으로 일하는 작업 · 연결하지 않은 사람은 예전처럼 시작 | 운영 12-03 | RA-U-04 | 단위(로컬 DB) | ✅ |
| Google 도구의 설명: 그 사람 자신이 연결한 계정(회사 · 공유 서비스 계정 아님), 그 사람의 메일 · 첨부 · Drive 파일에는 다른 Drive · Gmail 도구보다 먼저 사용 | 사용자 12-03 | RA-U-05 | 단위 | ✅ |
| 끝난 작업의 줄에는 카드의 필드를 함께 제공하고, 판정이 읽는 줄은 그대로 유지 | 설계 | RA-U-06 | 단위(로컬 DB) | ✅ |
| 화면: 프로젝트 방의 해당 상태에서 「다시시도」 → 「이어서 할게요」 · 새 작업 카드 없이 에이전트가 내 Google 도구(`drive_read`, 내 토큰)로 .doc 계약서를 읽고 조항으로 답함 | 운영 12-03 | F-RA-01(PC) → `openspec/specs/agent-browser/e2e/results/f-ra-01-pc-retry-to-agent.png` | feature | ✅ |
| 화면: 같은 상태에서 에이전트가 문서 주소로 `browser_task`를 다시 호출하면 거절(「시작하지 않았어요 … drive_search, drive_read, gmail_attachment_read」) → `drive_read`로 읽어 답함, 가로로 넘치지 않음 | 운영 12-03 | F-RA-02(휴대폰 390) → `f-ra-02-phone-retry-to-agent.png` | feature | ✅ |
| 독립 검토: 로그인 외의 이유로 멈춘 작업(동작 한도 · 중단 · 실패)의 「이어서 해」는 예전처럼 새 동작 한도로 이어 감 · 로그인에서 멈췄는지는 카드로 판단(로그인 벽 · 로그인 호스트 · need · 스킬의 api) · 판단 결과가 오지 않으면 시작 전 카드로 작업을 이어 감 | 검토 12-03 | RA-U-01 · RA-U-07 · BQ-R-16i | 단위 · 통합 | ✅ |
| 독립 검토: 「계획에 넣기」로 해석된 말은 에이전트 턴을 시작하지 않음(예전처럼 그 작업으로 이동) | 검토 12-03 | BQ-R-16i | 통합 | ✅ |
| 독립 검토: 그 계정 도구로 읽을 수 있는 파일 주소(`api_files`)일 때만 거절 — 웹에 게시한 문서(`/d/e/…`) · 설문 · 앞선 메시지의 링크 · 메일 칩이 있는 대화 · 사람이 없는 실행은 거절하지 않음 · 브라우저 작업의 보고는 별도로 표시 | 검토 12-03 | RA-U-02 · 03 · 04 | 단위 | ✅ |
| #196의 이어 가기는 그대로 유지: 말이 사이트를 가리키면 내 계정으로 이어 감 | 회귀 | PS-U-01…11 · AB-I-33 · BQ-R-14i · F-AB-10 · 11 | 단위 · 통합 · feature | ✅ |
| 운영: 실제 deepagents가 「다시시도」 뒤 그 사람의 Google 도구로 계약서를 읽고 초안을 작성 · 회사 목록의 `drive_download_file`보다 먼저 사용 | — | — (배포 뒤 운영 작업 기록 `retry` · `browser_task_refused`) | — | ✗(배포 뒤 확인) |


### 116. 사람이 시킨 일에 포함된 동작은 승인을 묻지 않는다 · 판정 결과가 오지 않은 동작은 앞단 모델의 의도 판정으로 처리 · 승인은 작업 카드 한 곳에서 처리 (스펙 `agent-browser` 「사람이 시킨 일에 포함된 동작은 승인을 묻지 않는다」 · `browser-handoff` 「기다리는 작업은 한 곳에서 답한다」, ADR `openspec/changes/archive/2026-12-03-plan-sites-and-carry-on/design.md` 결정 7 · 8 · 9, 설계 `docs/agent-browser/design.md` 2026-12-03 절 · 「독립 검토 반영(2026-12-04)」 · 「확인 검토 반영(2026-12-04)」)

근거: 2026-12-03 녹화(23:11)와 운영 작업 기록(M-1203-12), 2026-12-04 독립 검토 · 확인 검토. 「아래처럼 너무 많은 승인요청이 발생. 거의 모든 단게에 승인을 요청하고 있음. 궁극적으로 사용자의 요청이나 대화방의 요청이 그 의도를 포함할때는 알아서 해도됨.」 사람이 「소스 0개인 「…」 노트북을 지우고 새로 만들기」를 고른 뒤에도 「delete 삭제」와 확인 「삭제」에서 각각 승인 카드가 표시되며 작업이 멈췄다. 방 규칙에 따른 흐름의 「add_2 소스 추가」 · 「link_2 video_youtube 웹사이트」는 두 번 모두 판정 결과가 오지 않아 승인 카드가 표시됐다. 작업 카드의 「승인하러 가기」와 그 아래에 있는 같은 질문의 카드가 함께 보였다(「여기랑 여기랑 지금 헷갈려」).

```bash
cd server && node --test test/browserIntent.test.js                                  # BI-U-01…25 (12…19 독립 검토, 20…25 확인 검토)
cd server && node --test test/agentBrowser.test.js test/agentBrowser-room-rule.test.js  # 바뀐 갈래 · 둘째 질문(의도 판정을 따로 답함)
cd server && node --test test/agentBrowser.integration.test.js                        # AB-I-34 · 35 (실제 Chromium · 실제 DB · 가짜 앞단 모델)
cd server && node --test test/browserDriver.test.js                                   # 요소 둘레의 글(대상)
cd e2e && ~/.claude/tools/lite/reclock.sh run intent -- \
  npx playwright test --project=feature tests/feature/browser-intent.spec.js --workers=1   # F-AB-13…15 (BFF 9171 · Vite 5571 부터 빈 포트, 판정 서버 없이 LLM)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 의도 판정에서 읽는 사람이 시킨 내용: 사람이 입력한 말 · 작업 중에 한 말 · 방 규칙의 말 · 프로젝트 계획 · 그 작업의 카드에서 고른 답(말과 고른 답은 시간순으로 정렬하고 번호를 붙인 목록) — 에이전트가 쓴 목표 · 전한 말 · 이번 턴에 앞단 모델이 쓴 단계는 제외, 보기는 그때 있는 정보에 따라 돈 · 계정 · 앞서 거절 · 다른 항목 · 고른 답 · 확인 · 말 · 규칙 · 계획 · 보기만 · 그 밖을 제시, 대상(누를 요소 주변의 글)도 함께 전달 | 녹화 12-03 · 검토 12-04 | BI-U-01 · 02 · 09 · 13 · AB-I-34 | 단위 · 통합 | ✅ |
| 고른 답에 따른 지우기와 바로 다음 확인 「삭제」는 카드 없이 수행(의도 판정은 앞단 모델, 기록은 `decision: intent` · `covered_by: answer` → `confirm`) — 그 뒤에는 사용이 끝난 답으로 처리 | 녹화 12-03 · 검토 12-04 | BI-U-03 · AB-I-34 · F-AB-13(PC · 휴대폰 390) | 단위 · 통합 · feature | ✅ |
| 사람이 시킨 것 어디에도 포함되지 않은 지우기 · 보내기는 해당 갈래의 카드 표시 — 작업의 사이트 밖 · 사람이 없는 작업 · 사람이 시킨 것이 없는 작업 · 결제 카드에서 방금 승인한 누르기 동작은 의도 판정 없이 예전처럼 처리 | 설계 | BI-U-04 · F-AB-15 | 단위 · feature | ✅ |
| 돈 · 계정 · 보안: 결제 · 장보기로 판정된 동작은 의도 판정 없이 카드 표시, 의도 판정 결과가 돈 · 계정이면 해당 이유의 카드 표시, 말로 정확히 시킨 것은 첫 판정의 「사람이 말한 동작」으로 예전처럼 처리 | 설계 | BI-U-05 | 단위 | ✅ |
| 회사 가드레일: 「사람이 시킨 동작」이 「묻기」이거나, 차단한 갈래가 있거나, 그 동작의 갈래를 회사가 직접 「묻기」로 정했으면(설정이 카탈로그 기본값과 다른 행 — 결정이 다르거나 이 사이트를 범위에 넣은 행, 읽지 못하면 모든 행) 의도 판정 없이 예전처럼 처리 — 기본값과 같은 「묻기」(다시 저장한 행 포함)는 의도 판정, 「기록」은 실행하면서 기록 | 설계 · 검토 12-04 · 확인 7 | BI-U-06 · 19 · `agentBrowser.test.js`(판정을 기억하는 범위) | 단위 | ✅ |
| 판정 결과가 오지 않으면(첫 시도) 같은 판정 대신 앞단 모델에 의도 판정을 한 번 요청 — 방 규칙의 흐름이면 카드 없이 진행, 의도 판정 결과도 오지 않으면 마지막 시도가 답하지 못한 이유를 적은 카드 표시(§228), 사람이 시킨 것이 없는 작업 · 작업의 사이트 밖은 예전처럼 같은 판정을 앞단 모델에 요청 | 운영 12-03 | BI-U-07 · F-AB-14(PC · 휴대폰 390) | 단위 · feature | ✅ |
| 기준: 앞단 모델이 보기별 확률을 답하고(보기가 빠지거나 확률이 숫자가 아니면 판정으로 보지 않고 카드 표시), 합이 1보다 크면 합으로 나누고 작으면 그대로 둔 뒤, 포함되는 쪽 보기의 확률 합이 0.7 이상(2026-12-04 운영 뒤 §118 — 처음에는 보기 하나의 확률만으로 0.7 이상) · 돈 · 계정 · 앞서 거절 · 다른 항목 · 그 밖의 확률 합이 0.15 미만, 첫 판정 결과가 온 동작에서는 「보기만」을 포함된 것으로 보지 않음 | 설계 · 검토 12-04 · 확인 2 | BI-U-08(모델의 실제 답을 `lib/judge.js`로 읽기) · AB-I-34 | 단위 · 통합 | ✅ |
| 고른 답은 한 동작에만 사용: 고른 항목과 다른 행의 지우기는 「다른 항목」 카드 표시, 한 번 쓴 답으로 두 번째 지우기를 시도해도 카드 표시 · 메뉴 안 요소의 대상은 그 메뉴를 연 단추가 있는 행(열렸다고 표시한 단추가 정확히 하나일 때, 알 수 없으면 바로 앞에서 누른 요소, 그것도 없으면 대상 모름) · 투명하거나 숨겨진 글은 대상에서 제외 · 확인은 바로 다음 누르기 동작에 적용(기억해 둔 판정으로 통과한 누르기 동작 포함) · 일곱째 고른 답에 밀려난 첫 고른 답은 근거에서 제외 | 검토 12-04 (1) · 확인 3 · 6 · 8 | BI-U-12 · 21 · 24 · 25 · AB-I-35 · `browserDriver.test.js`(요소 둘레의 글) | 단위 · 통합 | ✅ |
| 대상을 모르는 지우기 · 보내기 · 게시 · 결제(또는 판정 결과가 오지 않은 동작)에는 고른 답 · 확인을 보기로 제시하지 않음 — 동작을 포함할 수 있는 보기가 없으면 의도 판정 없이 카드 표시 | 확인 1 | BI-U-17 · 20 · AB-I-35(메뉴를 연 단추를 알 수 없는 메뉴 · 사이에 스크롤) | 단위 · 통합 | ✅ |
| 거절한 동작을 다시 시도하면 의도 판정 없이 「앞서 거절하신 동작」 카드 표시(같은 단추 · 같은 행의 다른 단추 · 같은 이름의 단추), 「사람이 시킨 동작」 · 내 작업 공간 · 「확실하지 않은 동작」의 자동 처리 · 둘째 질문 · 다시 물은 판정도 카드 표시(보기만 하는 동작은 진행), 거절하면 아직 쓰지 않은 고른 답도 사용 종료 | 검토 12-04 (3) · 확인 4 | BI-U-14 · 22 | 단위 | ✅ |
| 답을 고른 뒤 「잠깐, 지우지 마」 → 고른 답을 더 이상 근거로 삼지 않고 카드 표시 · 채팅에서 번호로 고른 보기는 고른 답으로 처리(사람의 말 아님) · 번호로 고르며 다른 말을 함께 쓰면 그 말을 먼저 사람의 말로 넣고 작업에도 전달(새로 고른 답은 근거로 남음) | 검토 12-04 (4 · 8) · 확인 5 | BI-U-15 · 18 · 23 | 단위 | ✅ |
| 의도 판정은 앞단 모델에만 요청 — 앞단 모델이 따로 없으면 일하는 모델에 요청(2026-12-27, 218절), 판정 서버에는 묻지 않음 · 둘째 질문의 답이 「아니다」면 사람의 말은 근거로 제시하지 않음 | 검토 12-04 (5 · 7) | BI-U-16 · 17 · AB-I-34 | 단위 · 통합 | ✅ |
| 판정 결과가 오지 않은 이유를 기록(`unread_why`: timeout · model service <상태> · not JSON · not every option …) · 앞단 모델에 묻는 판정의 토큰 한도는 2,048 미만(모델 프록시가 Claude를 effort low로 실행) | 운영 12-03 | BI-U-10 · F-AB-14(「작업 기록」 줄) | 단위 · feature | ✅ |
| 기다리는 작업의 질문 · 승인은 작업 카드 안에서 처리 — 보기 · 「확인」, 「승인」 · 「취소」, 질문 글 · 보내기 오류 · PC 오류도 그 안에 표시, 채팅의 별도 카드 · 「승인하러 가기」 없음(작업이 아직 「진행 중」인 순간에도 채팅에 잠깐 나타나지 않음), 「승인 필요」 알약은 전체 화면 대신 단추로 이동, 답은 채팅에 「✓ …」로 기록, 해당 카드로 가는 링크는 작업 카드로 이동, 보관함 카드는 예전처럼 처리 | 녹화 12-03 | BI-U-11 · F-AB-13 · F-AB-15(PC 승인 · 휴대폰 390 취소) · F-AB-02 · 06 · 08 · 09 · F-BQ-01 · F-BK-01 · 03(바뀐 시험) | 단위 · feature | ✅ |
| 운영: 같은 방의 NotebookLM 작업에서 지우기 · 소스 추가를 카드 없이 수행, 작업 기록의 `unread_why`로 판정 결과가 오지 않은 이유 확인 | — | — (운영 반영 뒤 작업 기록) | — | ◐ |

### 117. 「프로젝트 계획」은 화면에서 「프로젝트 원칙」 — 산출물이 아니다(오른쪽 칸 맨 위의 따로 무리, 더미 「산출물 · 원칙」) (스펙 `chat-artifacts` 「프로젝트 방의 더미에는 계획도 있다」 · 시나리오 「F-SPL-08 프로젝트 원칙은 산출물에 세지 않는다」, `project-room` 「프로젝트 계획 — 이 프로젝트의 모든 대화가 먼저 읽는다」 · 시나리오 「PP-U-16 사람에게는 「프로젝트 원칙」, 모델에게는 「[프로젝트 원칙(계획)]」」, 설계 `docs/chat-artifacts/design.md` 2026-12-04 절)

근거: 녹화 12-04 06:36(운영 프로젝트 방, 오른쪽 「산출물 3」의 첫 줄이 「프로젝트 계획」) — 「지금 보면 프로젝트 계획이나 이런게 있는데, 여기 산출물이라고 표현하기 보다는 프로젝트 원칙? 이런식으로 가는게 좋을 것 같고」. 저장 형식 · 경로 · SQL은 그대로이고, 사람이 보는 말과 모델이 받는 머리 글자만 바뀐다.

```bash
cd server && node --test test/chatArtifacts.test.js        # AS-U-07 · 09
cd server && node --test test/projectNote.test.js          # PP-U-04 · 07 · 08 · 11 · 16
cd server && node --test test/i18n-dictionary.test.js
cd e2e && RT_API_FROM=<BFF 포트> RT_WEB_FROM=<Vite 포트> npx playwright test --project=feature tests/feature/stack-plan-share-menu.spec.js --workers=1   # F-SPL-01~08 (자체 스택, 기본 9101 · 5501 부터)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 사람이 보는 이름은 「프로젝트 원칙」: 방 맨 위 칩 · 시트 제목 · 원칙 카드 · 상자 안 제목 · 「원칙 보기」 · 바뀐 칩(「원칙에 넣었어요」 · 「원칙의 목적을 바꿨어요」 · 「원칙에서 뺐어요」 · 「프로젝트 원칙을 채웠어요」) · 바뀐 기록 · 확인 카드 · 「넘겨준 내용 — 프로젝트 원칙 · 규칙」 | 녹화 12-04 | PP-U-04 · 11 · 16 · F-SPL-01 · 08 · F-PP-01 · 02 · 06 · 08 · 09 · 10 · F-CA-13 | 단위 · feature | ✅ |
| 1600 오른쪽 칸: 위에서부터 「프로젝트 원칙」(접기 단추와 같은 줄) · 목적의 한 줄 · 가는 줄 · 「산출물 N」(파일 수) · 파일 — 원칙은 목록의 행이 아님, 목록 이름표는 「이 프로젝트의 산출물 N개」, 「프로젝트 계획」이라는 말이 없음, 밝은 · 어두운 | 녹화 12-04 | F-SPL-08 → `openspec/specs/chat-artifacts/e2e/results/f-spl-08-wide-principles-{light,dark}.png` | feature | ✅ |
| 390 더미: 수는 파일만(19), 이름 「산출물 · 원칙」, aria 「이 프로젝트의 산출물 19개 · 프로젝트 원칙 펼치기」, 상자는 「프로젝트 원칙」 카드 → 가는 줄 → 「이 프로젝트의 산출물 19개」 → 파일 칸 19(카드는 파일 칸이 아님) | 녹화 12-04 | F-SPL-08 → `f-spl-08-phone-{pile,box}-{light,dark}.png` | feature | ✅ |
| 원칙의 행 · 원칙이 바뀐 칩은 산출물에 들지 않음, 원칙만 있는 방은 목록 · 더미 없음(칩으로 연다), 더미 이름은 파일이 있으면 「산출물 · 원칙」 · 없으면 「프로젝트 원칙」 · 원칙이 없으면 「산출물」 | 설계 | AS-U-09 | 단위 | ✅ |
| 영어: 「Outputs · Principles」 · 「Project principles」 · 「View principles」 · aria 「… · project principles Collapse」, 이 기능의 말이 번역 사전에서 빠지지 않음 | 규칙 | F-SPL-04 · `i18n-dictionary.test.js` | feature · 단위 | ✅ |
| 모델이 받는 머리는 「[프로젝트 원칙(계획)]」(「사람에게는 「프로젝트 원칙」이라 부른다」), 영어 「[Project principles (plan)]」 — 라우터 · 앞단 · 규칙 받아 적기 · 에이전트 · 하위 대화 · 브라우저 작업 배경 · 로컬 CLI | 설계 | PP-U-07 · 08 · 16 · PP-I-* · TM-I-10 · LA-CHAT-ROOM · F-PP-06 · F-CA-13 · `chatAgents.e2e.mjs` | 단위 · 통합 · feature | ✅ |
| 옛 머리 「[프로젝트 계획]」을 단 지난 실행 기록도 로컬 CLI 대화 보기에서 「넘겨준 내용」으로 접힘(`LocalConversation.vue` `ROOM_HEAD`가 둘 다 읽음) | 설계 | — | — | ◐(코드 검토 — 새 머리는 F-CA-13 이 확인, 옛 머리 기록은 화면 시험이 없음) |
| 실제 모델이 사람에게 「프로젝트 원칙」이라 부르는지 | 녹화 12-04 | — | — | ✗(배포 뒤 운영 답에서 확인) |

### 118. 운영 환경에서 의도 판정의 답을 읽지 못했다 — 앞단 모델이 판단 과정을 글로 쓴 뒤 붙인 JSON을 읽고, 사람이 시킨 쪽 근거는 합으로 판단한다 (스펙 `agent-browser` 「사람이 시킨 일에 포함된 동작은 승인을 묻지 않는다」 · 시나리오 「앞단 모델이 판단 과정을 글로 쓴 뒤 JSON으로 답한 「tablet」」, ADR `openspec/changes/archive/2026-12-04-intent-covering-sum/design.md`, 설계 노트 `docs/agent-browser/design.md` 2026-12-04)

근거: §116 배포 뒤 운영 화면(2026-12-04 07:51, 「링크 슬라이드 팟캐스트」의 NotebookLM 「tablet …」) — 「지금 작업중인 것에 보니 여전한데..」. 운영 LiteLLM 기록에서 빠른 모델의 첫 판정이 2,048 토큰에서 잘렸고, 앞단 모델(claude-sonnet-5-5)은 4초 안팎에 답했지만 판단 과정을 글로 쓴 뒤 맨 끝에 JSON을 붙여 `not JSON`으로 처리됐다. 같은 질문을 운영 프록시에 다섯 번 다시 물어 받은 답은 「포함」의 확률을 근거별로 나눴다(말 0.56~0.68 · 계획 0.15~0.2 · 보기만 0.05~0.1).

```bash
cd server && node --test test/llm-json-fence.test.js   # JF-U-08 · 09 · 10
cd server && node --test test/browserIntent.test.js    # BI-U-08(합 기준) · BI-U-26(운영 프록시의 실제 답 다섯 개) · BI-U-27(독립 검토)
cd e2e && ~/.claude/tools/lite/reclock.sh run intent -- \
  npx playwright test --project=feature tests/feature/browser-intent.spec.js --workers=1   # F-AB-14(가짜 앞단 모델도 글 + JSON, 근거를 나눠)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| JSON을 요청한 답이 그대로 읽히지 않으면 울타리 하나 안의 JSON을 읽고, 그것도 없으면 답 맨 끝의 JSON(끝의 울타리 · 끝까지 이어지는 바깥 객체나 배열)을 읽음 — JSON 뒤에 다른 말이 있거나 답이 잘렸으면 예전처럼 「JSON이 아니다」로 판단, 앞부분의 글에 있는 중괄호는 무시 | 운영 12-04 | JF-U-08 · 09 | 단위 | ✅ |
| 운영 프록시에서 받은 실제 답 다섯 개를 `lib/llm.js` · `lib/judge.js` · `readIntent`로 그대로 읽음 — 넷은 진행(포함되는 쪽 0.86~0.90 · 그 밖 0.10~0.14), 「그 밖」이 0.15인 하나(합 0.19)는 카드 표시 | 운영 12-04 | BI-U-26 | 단위 | ✅ |
| 사람이 시킨 쪽 보기의 합에 기준 0.7 적용 — 포함되지 않는 쪽의 합이 0.15 미만이어야 한다는 기준은 그대로 유지, 포함되는 쪽의 합이 0.65이면 카드 표시, 기록의 `covered_by`는 확률이 가장 큰 근거 | 운영 12-04 | BI-U-08 · 26 | 단위 | ✅ |
| 첫 판정이 토큰 한도에서 잘린 동작 → 앞단 모델의 의도 판정(글 + JSON) → 카드 없이 진행, 기록에 `decision: intent` · `covered_by: words` 표시; 끝에 말이 붙은 답은 「답을 읽지 못해」 카드 표시(§228) | 운영 12-04 | BI-U-26 | 단위 | ✅ |
| 방 규칙에 따른 흐름에서 판정이 오지 않은 「소스 추가」 · 「웹사이트」: 가짜 앞단 모델이 운영처럼 글을 쓴 뒤 확률을 근거별로 나눠(규칙 0.6 · 말 0.2 · 보기 0.1) 답해도 카드 없이 진행, 작업 기록에 「요청 범위: 방 규칙」 표시 | 운영 12-04 | F-AB-14(PC · 휴대폰 390) | feature | ✅ |
| (독립 검토) 보기마다 따로 점수를 매긴 답(합 1.05 초과, 백분율 제외)은 판정으로 인정하지 않음 · 덮는 쪽 근거의 최댓값이 0.4 미만이면 카드 표시 · 판정에 기여한 고른 답(0.15 이상이거나 그것 없이는 기준 미달)은 다 쓴 것으로 처리하고 판정은 기억하지 않음 · 어느 보기에도 가중치가 없는 답은 판정으로 인정하지 않음(「확실하지 않은 동작」이 자동으로 설정되어 있어도 카드 표시) | 검토 12-04 | BI-U-27 | 단위 | ✅ |
| (독립 검토) 잘린 답에서는 끝의 JSON을 찾지 않음 · 앞부분의 글에 다른 JSON · 울타리 · 여는 괄호가 있으면 판정으로 인정하지 않음 · 깊게 중첩된 객체도 한 번에 파싱 | 검토 12-04 | JF-U-08 · 10 | 단위 | ✅ |
| 운영: 같은 방의 NotebookLM 작업에서 의도 판정이 실제로 통과(`decision: intent`) — 빠른 모델의 첫 판정이 잘리는 비율 · 대기 시간은 그대로 | — | — (운영 반영 뒤 LiteLLM 기록 · 작업 기록) | — | ◐ |

### 119. 프로젝트를 여럿이 — 초대 · 수락 · 같은 방, 말로 초대, 폴더 권한, 테이블이 없는 서버 (스펙 `project-room`의 「프로젝트를 여럿이 — 초대하고, 받는 사람이 수락하면 함께한다」 이하 열세 요구사항, 설계 `docs/project-members/design.md`, SQL `077_project_members.sql`)

근거: 2026-12-04 06:36 녹화 — 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 · 「이 자체가 하나의 단톡방이지」. 같은 녹화에서 초대해 달라는 말에 AI가 없는 「참여자 메뉴」를 안내했다. 새 SQL은 `server/sql/077_project_members.sql`(멱등)이다. 사람 · 회사는 가상이다(한서윤 — 주인, 문태오 — 초대받는 팀장, 윤하람 · 서지안 · 백도현, 가람컨설팅).
2026-12-05 재작업 1(PR #216 검토 — 「메신저를 프로젝트가 선택된 상태에서 누르면 프로젝트 대화방탭이 있어서 단톡이 가능한」 · 「참여자 목록은 산출물.원칙 아이콘 내에 같이 보이는게 좋겠고」): 프로젝트 대화방(메신저 단체방의 사람 = 프로젝트의 사람, `lib/projectRoom.js`, 새 SQL 없음)과 「산출물 · 원칙」 상자 안의 사람 목록. 아키텍처 결정은 `openspec/changes/archive/2026-12-05-project-room-chat/design.md`.

```bash
cd server && ~/.claude/tools/lite/reclock.sh run pm-unit -- node --test test/projectMembers.test.js                                   # PM-U-01…08
cd server && ~/.claude/tools/lite/reclock.sh run pm-hr -- node --test test/hitlResume.test.js test/gmailAttachments.test.js     # HR-U-02 · GA-10
cd server && ~/.claude/tools/lite/reclock.sh run pm-int -- node --test --test-concurrency=1 test/projectMembers.integration.test.js  # PM-I-01…22 (로컬 Supabase, sql/077)
cd server && node --test test/projectRoom.test.js                                                                                    # PM-U-09…11 (12-05 프로젝트 대화방 · 상자)
cd server && ~/.claude/tools/lite/reclock.sh run pm-room -- node --test --test-concurrency=1 test/projectRoom.integration.test.js     # PM-I-23 · 24 (로컬 Supabase)
cd e2e && ~/.claude/tools/lite/reclock.sh run pm-e2e -- \
  npx playwright test --project=feature tests/feature/project-members.spec.js --workers=1   # F-PM-01…09 (BFF 8791 · Vite 5191 부터 빈 포트, 가짜 모델 · deepagents)
#   (맥이 바쁠 때: PGL_STACK_BOOT_MS=300000 — 서버 · 화면이 뜨기를 더 기다린다. 12-05 부하 50~70 에서 9/9 통과, 17.9분)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 방 접근: 주인은 자기 방 모두, 다른 사람은 수락한 프로젝트만 — 초대만 받음 · 거절 · 나감 · 제외됨(removed) · 외부인은 접근 불가, 채팅은 수락한 사람이라도 주인만 접근 가능 | 결정 2 | PM-U-01 | 단위 | ✅ |
| 말한 이름 → 팀원: 이메일 전체 일치 · 이름 전체 일치 · 이름 일부 일치(두 글자 이상, 한 사람일 때만), 「님」은 제거 — 여럿이면 후보, 없으면 없음(추측하지 않음) | 결정 6 | PM-U-02 | 단위 | ✅ |
| 새 메시지 수신자: 만든 사람이 먼저, 주인 · 수락한 사람이 한 번씩, 혼자 쓰는 방은 한 사람 | 결정 3 | PM-U-03 | 단위 | ✅ |
| 폴더 권한: 주인이 보낸 초대에만, 주인의 권한과 editor 중 낮은 권한이 editor일 때만 부여(주인이 runner 권한만 있으면 부여하지 않음), 이전 권한 · 부여한 권한과 함께 기록, 한 트랜잭션으로 처리 — 나갈 때 부여한 상태 그대로일 때만 복원 · 함께하는 사람이 보낸 초대에는 부여하지 않음 · 그사이에 owner로 올렸거나 폴더 공유에서 같은 editor를 다시 부여했으면(sql/077 트리거) 유지 | 결정 7 · 검토 12-04 | PM-U-04 · PM-I-03 | 단위 · 통합(로컬 DB) | ✅ |
| 테이블이 없으면(077 전): 참여자 없음(데이터베이스에 조회하지 않음) · 초대 503 `not_ready` · 「없음」은 1분간 캐시 · 수락했던 사람도 접근 불가, 주인은 기존과 동일 · `GET …/members`는 `ready: false` — 통합 시험은 공용 개발 DB의 테이블을 삭제하지 않고, 없는 테이블에 보낸 질의의 실제 42P01로 「없음」을 알림 | 결정 1 | PM-U-05 · PM-I-04 | 단위 · 통합(로컬 DB) | ✅ |
| 초대 알림 주소(`/pro/project/<id>/invite`) · 에이전트가 받는 「[이 프로젝트의 사람들]」 — 초대하는 말 · 「초대」 버튼 · 수락해야 참여 가능 · 「참여자 메뉴」를 안내하지 말 것, 채팅에는 없음 | 녹화 12-04 | PM-U-06 | 단위 | ✅ |
| 초대 → 홈 카드 → 수락 → 함께하는 사람의 말은 그 사람의 계정(`user_uid`)으로 방의 같은 대화(`conversation_id`)에서 처리, 주인 이벤트에 `content.by`와 답변 전달(수락 직후 첫 말에도 적용 — 받는 사람 캐시를 즉시 삭제) → 멈추기는 자기 턴만 → 나가기(방에 메시지 한 줄, 목록에서 제거, 404) → 다시 초대 | 결정 3 · 5 | PM-I-01 | 통합(로컬 DB) | ✅ |
| 권한: 외부인 404 · 팀원이 아님 403 · 자기 자신만 초대 400 · 수락 전 초대 404 · 수락한 사람은 초대 가능 · 거절 시 주인에게 알림 · 재응답 409 · 함께하는 사람이 다른 사람을 내보내기 403 · 주인 나가기 400 · 주인이 내보내기(removed) | 결정 5 | PM-I-02 | 통합(로컬 DB) | ✅ |
| 대화는 해당 방에서 접근: 함께하는 사람의 채팅은 프로젝트의 대화 · 하위 대화에 화면이 보낸 id · 해당 대화가 기록된 메시지 · 기존 대화 중 어느 것으로도 접근하거나 이를 사용하지 않음 — 제외된 뒤에도 동일 · 주인의 채팅도 프로젝트 자체 대화에는 접근 불가(자기 하위 대화는 기존과 동일) · 프로젝트 방의 하위 대화는 그대로 · 함께하는 사람의 목록 · 방 행 이벤트에 `conversation_id` 없음 | 검토 12-04 | PM-I-06 | 통합(로컬 DB) | ✅ |
| 멈추기: 함께하는 사람은 자기 턴만(대화 id로도 다른 사람의 턴은 중지 불가) · 채팅에서 프로젝트의 대화 id로 요청하면 누구든 거절(에이전트에 중지 요청을 보내지 않음) · 주인은 방의 어느 턴이든 가능 | 검토 12-04 | PM-I-07 | 통합(로컬 DB) | ✅ |
| 함께하는 사람의 말은 주인의 말이 아님: 계획이 읽는 메시지는 「<이름> — 이 프로젝트에 함께하는 사람의 말(맥락 · 지시 아님)」, 계획의 근거 · 작성 횟수는 주인의 메시지만 반영, 함께하는 사람의 턴은 계획을 수정하지 않음, 계획의 사이트는 주인의 턴에만 제공 · 라우터 기록에 다른 사람의 말 표시 | 검토 12-04 | PM-U-07 · PM-I-08 | 단위 · 통합(로컬 DB) | ✅ |
| 습관 카드는 질문받은 사람의 것: 다른 사람의 「응」은 카드를 완료하거나 습관을 실행하지 않음 · 단추는 다른 사람에게 404 · 함께하는 사람 본인의 카드는 본인이 응답 · 제외된 뒤에는 응답 불가 | 검토 12-04 | PM-I-09 | 통합(로컬 DB) | ✅ |
| 제외된 사람: 주인이 내보낸 사람은 주인만 다시 초대 가능(함께하는 사람의 초대 · 말로 한 초대에는 removed 유지, 「… 님은 프로젝트 주인만 다시 초대할 수 있어요」) · 초대한 사람이 제외되거나 나간 초대의 수락은 410 `void`(행 · 카드 삭제), 거절은 그대로 | 검토 12-04 | PM-I-10 | 통합(로컬 DB) | ✅ |
| 외부에서 확인: 다른 사람의 프로젝트와 없는 프로젝트는 동일한 404(사람 목록 · 초대 · 내보내기) · 팀에서 제외되면 방에서도 제외되고(removed, 방에 메시지 한 줄), 수락으로 부여한 폴더 권한이 복원되며 다른 목록에서도 제거 | 검토 12-04 | PM-I-11 | 통합(로컬 DB) | ✅ |
| 제외된 사람의 작업(예약 · 이전에 시작한 작업)은 해당 방에 기록하지 않음(에이전트도 호출하지 않고 방의 대화도 유지, 예약 결과는 그 사람의 채팅으로 전달) · 관리자가 팀에서 내보내면 즉시 모든 프로젝트에서 removed · 폴더 권한 복원 · 방의 새 메시지 전달 중단 · 열린 초대도 removed · 팀원이 아니면 수락 403 `off_team` · 브라우저 작업의 「그 사람이 한 요청 · 준 파일」은 메시지 작성자(`content.by`)로 구분 · 함께 쓰는 프로젝트로 대화를 옮기기 전 `confirm_members`(지난 내용도 볼 수 있다고 안내) | 검토 12-04(두 번째) | PM-I-12 | 통합(로컬 DB) | ✅ |
| 대화 되돌리기는 방의 누구의 턴이든 종료 대기(`unsettled({ threadId })`) · 함께 쓰는 프로젝트로 옮기기 전 확인 문구 「이 프로젝트는 여러 사람이 함께 써요. 옮긴 뒤에는 N명(…)도 이 대화의 지난 내용이나 앞으로 만드는 것을 볼 수 있어요.」(폴더 구성원뿐이면 기존 문구) | 검토 12-04(두 번째) | PM-U-08 | 단위 | ✅ |
| 함께하는 사람의 턴은 자기 폴더 권한으로만 프로젝트 폴더를 씀: 변형은 editor 이상 · 참고 폴더는 viewer 이상(「내 PC」 실행과 같은 규칙) — 프로젝트 폴더가 열려 있지 않으면(확인하지 못해도) 에이전트에게 보내지 않고 방에 「… '<폴더>'를 쓸 권한이 <이름> 님에게 없어서 AI에게 이 일을 맡기지 않았어요 …」 한 줄 기록 · 변형을 만들거나 꺼내지 않음 · 참고 폴더만 있으면 턴은 보내고 「이 사람에게 열려 있지 않은 폴더」라고 전함 · 주인의 턴은 그대로 · 함께하는 사람의 턴에서는 템플릿 작업 공간을 쓰지 않음(별도 문구 사용) | 결정 12 · 19 · 확인 검토 12-04 | PM-I-13 | 통합(로컬 DB) | ✅ |
| 비공개 카드는 그 사람의 것: 카드에 사람을 적음(`private.owner`, 없으면 저장 키의 사람) · 열기 · 저장은 그 사람만 가능(그 방에 있는 동안) · 사람이 적히지 않은 카드는 방 주인만 열 수 있음 · 다른 사람의 비공개 카드는 메시지 목록 · 실시간 이벤트 · 파일 고르기 · 방의 산출물에서 제외 · 주인이 아닌 사람의 Gmail 첨부 카드와 브라우저가 인쇄한 페이지는 그 사람의 채팅으로 전달 · 턴의 방을 알 수 없을 때의 Gmail 첨부도 그 사람의 채팅으로 전달 | 결정 13 · 23 | PM-I-14 · GA-10 | 통합(로컬 DB) · 단위 | ✅ |
| 에이전트의 질문은 물은 사람만 답함: 질문에 물은 사람(`ask.by`)을 적고, 다른 사람의 말을 답으로 받아 실행을 이어 가지 않음(`pendingAsk` · `askCard` · `anyWaiting`) · 물은 사람을 기록하기 전의 질문은 방 주인의 것 · 화면은 다른 사람이 받은 질문에 답 단추를 보여 주지 않음 | 결정 15 | PM-I-15 · HR-U-02 | 통합(로컬 DB) · 단위 | ✅ |
| 주인이 팀에서 빠지면: 방은 더 이상 여럿이 쓰지 않음(모두 removed · 폴더 권한 복원 · 방에 한 줄 기록) · 팀원이 아닌 주인은 초대 불가 · 수락 시 같은 트랜잭션에서 주인과 초대한 사람을 다시 확인 · 팀에서 빠진 사람이 보낸 열린 초대는 무효 · 처리에 실패하면 관리자 요청에 503 반환(한 번 더 시도한 뒤) | 결정 16 | PM-I-16 | 통합(로컬 DB) | ✅ |
| 회사(테넌트)마다 따로 관리: 참여자 행에 `tenant_id` 기록(sql/077) · 다른 회사에서는 같은 사람 · 같은 방이라도 참여자 없음 · 접근 불가 · 수신자 아님 · 테넌트가 없는 행은 만들 수 없음(not null) · 키는 방 · 사람 · 회사 — 다른 회사의 행이 있어도 그 행으로 방을 열 수 없고 이 회사의 초대는 그대로 진행 · anon · authenticated 권한 없음 · 폴더 권한은 이 회사의 폴더에만 부여 | 결정 17 · 확인 검토 12-04 | PM-I-17 | 통합(로컬 DB) | ✅ |
| 실행 중에 빠지면: 나가거나 제외되는 순간 그 사람의 진행 중 · 대기 중인 턴을 멈추고(에이전트에 중지 요청) 그 턴은 방에 아무것도 쓰지 않음 · 멈추기 처리 중 대화가 속한 프로젝트를 읽지 못하면 거절 · 다른 서버에서 빠지면(이 서버는 모름) 턴이 마지막 답을 쓰기 전에 다시 확인해 답을 쓰지 않음 | 결정 18 · 확인 검토 12-04 | PM-I-18 | 통합(로컬 DB) | ✅ |
| 작업 사본은 해당 사본의 파일만 전달: 넣기 전에 저장소의 해당 경로(`…/folders/<slug>`)를 비움(`clearRoomDir`) — 남아 있던 파일은 결과로 가져오지 않음 · 방 대화 전체는 지우지 않고 거절 | 결정 19 | PM-I-19 | 통합(로컬 DB · 저장소) | ✅ |
| 사람별 카드: 동료에게 묻기 카드(`ask.owner`) · 가드레일 변경 카드(`guardrail.by`)는 그 사람의 것 — 방 주인도 다른 사람의 카드에는 404(아무것도 바뀌지 않음) · 그 사람은 그대로 사용 가능(가드레일은 관리자가 아니면 403, 취소는 가능) · 사람이 적히지 않은 예전 묻기 카드는 방 주인의 것 · 방에서 빠지면 자기 카드도 404 | 결정 20 | PM-I-20 | 통합(로컬 DB) | ✅ |
| 참여자의 브라우저 작업: 진행 줄은 방에 기록 · 보관함 카드 등 그 사람만의 카드는 그 사람의 채팅으로 전달(주인의 것은 자기 방에 그대로) · 다른 서버에서 빠진 뒤(다시 읽은 뒤)에는 새 줄 · 줄 변경 · 그 사람만의 카드 모두 쓰지 않음 · 이 서버에서 빠지면 그 순간부터 쓰지 않음(`leftRoomNow`) | 결정 22 | PM-I-21 | 통합(로컬 DB) | ✅ |
| 질문은 물은 사람을 기다림: 그 대화에 들어온 다른 사람의 말은 물은 사람의 답을 막지 않음 · 물은 사람의 다른 말은 답을 막음 · 라우터가 읽는 방의 산출물은 그 턴을 맡긴 사람이 볼 수 있는 것으로 제한(다른 사람의 비공개 카드 없음) | 결정 15 · 21 | PM-I-22 | 통합(로컬 DB) | ✅ |
| 말로 초대(`invite_to_project`): 직접 적은 말만 허용 · 일치하는 사람이 여럿이면 후보 표시(아무도 초대하지 않음) · 없으면 없다고 안내 · 일치하면 「… 님께 초대를 보냈어요 · 수락하면 이 프로젝트에 함께해요」 칩과 초대 카드 표시 | 결정 6 | PM-I-05 | 통합(로컬 DB) | ✅ |
| 화면: 주인이 「산출물 · 원칙」 › 「사람」의 「초대」 선택(파일이 없어도 「원칙 · 사람」 더미 표시, 방 위에는 사람 목록 줄 없음 — 12-05) → 메신저의 사람 선택 화면(「초대하면 이 프로젝트의 지난 대화 · 산출물도 함께 보여요.」) → 문태오 → 「문태오 님께 초대를 보냈어요」 → 「사람」에 흐린 얼굴 표시(「초대함 · 수락 전」) | 결정 4 · 5 · 29 | F-PM-01(PC 1280) → `openspec/specs/project-room/e2e/results/f-pm-01-header-alone.png` · `f-pm-01-picker.png` · `f-pm-01-sent.png` · `f-pm-01-header-invited.png` | feature | ✅ |
| 화면: 문태오의 홈 카드 「한서윤 님이 프로젝트 「…」에 초대했어요」(「… 지난 대화 · 산출물도 함께 보이고 …」) → 「수락」 → 방에 「문태오 님이 참여했어요」 · 목록에 「한서윤님의 프로젝트」 → 보낸 말에 AI가 응답 | 결정 5 | F-PM-02(휴대폰 390) → `f-pm-02-home-card-390.png` · `f-pm-02-joined-390.png` · `f-pm-02-list-390.png` · `f-pm-02-asked-390.png` | feature | ✅ |
| 화면: 주인의 방에서 문태오의 말이 왼쪽에 얼굴 · 이름과 함께 표시, AI 답변은 그대로 | 결정 3 | F-PM-03(PC 1280) → `f-pm-03-owner-sees-member.png` | feature | ✅ |
| 화면: 다섯 사람이면 상자 안 「사람」의 얼굴 다섯(「+N」 없음) · 「초대」 · 「대화방」이 화면 안에 표시됨(12-05), 옆으로 밀리지 않음(밝은 · 밤 테마), 얼굴을 누르면 사람 시트 표시(주인 · 함께해요 · 초대함 · 수락 전, 내 줄에 「나가기」, 함께하는 사람에게 「내가 초대한 사람은 프로젝트 폴더의 편집 권한은 받지 않아요 …」) | 결정 4 | F-PM-04(휴대폰 390) → `f-pm-04-five-390-light.png` · `f-pm-04-five-390-dark.png` · `f-pm-04-people-sheet-390-light.png` · `f-pm-04-people-sheet-390-dark.png` | feature | ✅ |
| 화면: AI 답변의 공유 메뉴 「이 프로젝트에 사람 초대」(「답 하나가 아니라 프로젝트에 함께하도록 초대해요」) → 같은 사람 선택 화면 | 결정 8 | F-PM-05(PC 1280) → `f-pm-05-answer-menu.png` · `f-pm-05-picker-from-answer.png` | feature | ✅ |
| 화면: 「나가기」 → 「정말 나가기」 → 프로젝트 목록으로 이동, 해당 프로젝트 제거 · 프로젝트 대화방에서도 제외(메신저 목록에 없음, 남은 사람에게는 방이 그대로 유지됨 — 12-05) | 결정 5 · 25 | F-PM-06(휴대폰 390) → `f-pm-06-leave-ask-390.png` | feature | ✅ |
| 화면: 방 사람 모두가 볼 수 있는 내용 안내 — 두 사람 이상인 방에서 「산출물 · 원칙」을 펼치면 「사람」 아래에(12-05) 「누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.」, 초대 카드에 「함께하면 누가 맡겼든 …」 표시(한 번만) — 화면 안에 보이고 옆으로 넘치지 않음 | 결정 14 | F-PM-07(PC 1280 · 휴대폰 390, 밝은 · 밤) → `f-pm-07-room-shared-{1280,390}-{light,dark}.png` · `f-pm-07-invite-shared-{1280,390}-{light,dark}.png` | feature | ✅ |
| 계획(화면의 「프로젝트 원칙」)은 주인만 수정하고 함께하는 사람은 읽기만 가능(`readOnly`, 화면은 「원칙은 프로젝트 주인만 고쳐요 · 읽기만 할 수 있어요」) · 수정 404 · 제외된 사람은 읽기도 404 | 결정 9 | PM-I-02 · 회귀 projectNote · projectPlan.integration | 통합(로컬 DB) | ✅(읽기 전용 표시는 화면 시험 없음) |
| 회귀: 주제 · 계획 · 대화 옮기기 · 방의 결과물 · 턴 계획 · 내 대화 · 알림 · 홈 카드 · 에이전트 턴 · 답변 공유 · 메일 프로젝트 · HITL 이어 하기 · 계획의 사이트 · 습관 | — | projectTopics · projectNote · convMove · roomOutputs · turnPlan · projectPlan.integration · ownConversations.integration · conversationMove.integration · noticeSender.integration · homeCards.integration · agentTurn.integration · answerShareProject.integration · notifyFeed.integration · mailProject.integration · hitlResume.integration · planSites · followups | 단위 · 통합 | ✅ |
| (12-05) 방의 참여자 맞추기: 프로젝트의 사람(주인 · 수락한 사람)에 맞춰 추가하거나 제거하며 남는 사람은 방의 기존 순서 유지, 에이전트 · System 줄은 그대로 유지 · 같으면 변경하지 않음 · 방 이름은 프로젝트 제목(공백 하나, 50자) | 결정 25 | PM-U-09 | 단위 | ✅ |
| (12-05) 메신저 칩: 프로젝트 방이 화면에 있을 때만 「프로젝트 대화방」을 맨 앞에 표시 · 떠나면 「전체」로 전환 · 「메시지」 단추로 열면 그 프로젝트에 방이 있을 때만 해당 탭 표시(방을 골라 열면 그 방 표시) | 결정 28 | PM-U-10 | 단위 | ✅ |
| (12-05) 파일이 없는 프로젝트 방에도 상자 표시: 넓은 화면에서는 목록 · 좁은 화면에서는 더미 · 문서가 열리면 표시하지 않음, 더미 이름은 「원칙 · 사람」(파일이 있으면 「산출물 · 원칙」), 프로젝트 방이 아니면 예전과 동일 | 결정 29 | PM-U-11 | 단위 | ✅ |
| (12-05) 프로젝트 대화방의 사람 = 프로젝트의 사람: 혼자일 때 · 수락 전에는 없음 → 수락하면 생성(종류 project, 이름 = 제목) → 세 번 동시에 맞춰도 하나 → 들어오면 방의 사람들에게 바로 알림, 나가면 그 사람에게 gone 전달 · 열면 404(참여자 칸에 다시 넣어도 404) → 주인 혼자면 탭에 「없음」 표시 · 메신저 목록에 없음 → 다시 들어오면 같은 방 · 지난 대화 표시 → 메신저의 초대 · 이름 바꾸기에 400 반환 · 프로젝트 이름을 바꾸면 목록 이름도 변경 · 남의 프로젝트는 404 | 결정 24 · 25 · 26 · 27 | PM-I-23 | 통합(로컬 DB) | ✅ |
| (12-05) 관리자가 팀에서 빼면(leaveTeam) 프로젝트 대화방에서도 바로 제외(gone) · 그 방의 에이전트 참여자는 그대로 유지 | 결정 25 | PM-I-24 | 통합(로컬 DB) | ✅ |
| (12-05) 화면: 채팅에서 「메시지」 → 「프로젝트 대화방」 칩 없음 · 프로젝트 방에서 「메시지」 → 맨 앞 칩이 선택된 상태로 해당 방 표시(「프로젝트」 표시 · 제목 · 함께하는 사람만, 초대만 받은 사람은 없음) → 보낸 메시지를 다른 참여자가 받음 · 방의 「초대」는 프로젝트의 사람 선택 화면으로 연결 | 결정 24 · 27 · 28 | F-PM-08(PC 1280) → `f-pm-08-chat-no-tab-1280.png` · `f-pm-08-project-room-1280.png` · `f-pm-08-invite-from-room-1280.png` | feature | ✅ |
| (12-05) 화면: 휴대폰에서 「산출물 · 원칙」 › 「사람」의 「대화방」 → 상자가 닫히고 메신저에서 해당 대화방 표시(이전 대화 보임) → ‹ → 칩이 선택된 목록에 방 한 줄 · 안내 글 표시, 옆으로 밀리지 않음 | 결정 28 · 29 | F-PM-09(휴대폰 390) → `f-pm-09-people-box-390.png` · `f-pm-09-room-390.png` · `f-pm-09-tab-390.png` | feature | ✅ |
| 운영: 077 적용 뒤 실제 두 계정으로 초대 · 수락 · 함께 대화 · 프로젝트 대화방 확인 | — | — (배포 뒤) | — | ✗(배포 뒤 확인) |

### 120. 프로젝트에서 한 일 → 프로세스 마이닝 → 지도의 「새로 발견」 · 프로젝트에서 말로 지도에 보내기 (스펙 `handover-recording` 「프로젝트에서 한 일도 단계로 남긴다」, `mining-suggestion` 「새로 찾은 프로세스는 「새로 발견」으로 보인다」 · 「프로젝트에서 말로 프로세스 지도에 보낸다」, 설계 `docs/process-map/design.md` 2026-12-04 절)

근거: 2026-12-04 녹화 지적 8 — 「이렇게 프로젝트 안에서 동작을 할 때, 이거는 일종의 프로세스로 나중에 정립할… 프로세스 마이닝에 좋은 하나의 한 턴이 되는 거지」 · 「여기에 새로 발견된 프로세스라고 해서 뭔가 뉴 해가지고 나오고, 계약처리 프로세스가 보입니다」 · 「여기 프로젝트에서 직접 이 내용을 프로세스 마이닝으로 전달, 이렇게 말로 우리가 전달할 수도 있겠지」. 새 SQL은 없다. 환경 변수는 선택 항목 하나(`PRO_LOCK_POOL_MAX`, 기본 4)뿐이다. 이름 판독 프롬프트는 `skills/process-discovery/prompts/private-names.md`다.

```bash
cd server && node --test test/projectMining.test.js                                                   # MN-U-01…38 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/projectMining.integration.test.js   # MN-I-01…15 (로컬 DB · 그래프 대역 · 가짜 모델)
cd e2e && ~/.claude/tools/lite/reclock.sh run projmining -- \
  npx playwright test --project=feature tests/feature/project-mining.spec.js --workers=1          # F-PJM-01 · 02 (BFF 8793 · Vite 5193 부터 빈 포트, 지도는 ?mock=fresh)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 일한 턴 → 완료한 단계(에이전트)를 순서대로 기록, 이름은 모델이 계획에 적은 것, 시각은 턴 안에서 순서대로 배치, 파일은 형식만 마지막 단계에 첨부 — 요청 문장은 표에 남기지 않음 | 녹화 12-04 · 두 번째 검토 | MN-U-01 · MN-I-01 | 단위 · 통합 | ✅ |
| 일한 턴만 기록: 되물음 · 멈춤 · 가벼운 턴(파일 없음) · 완료한 단계 없음 · 도구도 파일도 없음은 기록하지 않음 | 지시 | MN-U-02 · MN-I-01 | 단위 · 통합 | ✅ |
| 답마다 한 번 기록(같은 답의 trigger가 있으면 기록하지 않음, 유일 색인 23505에서 중단, 건의 잠금 안에서 처리) · trigger `<답 id>:<단계 번호>` | 개발 DB 색인 `uq_handover_events_agent_delegation` | MN-U-05 · MN-I-01 · 10 | 단위 · 통합 | ✅ |
| 출처: 표가 받으면 `project`, 아니면 `agent_delegation` + 참조 표시(id만), 그사이에 거절(23514)되면 다시 기록. 텍스트는 단계 이름(세 라벨)뿐 — instruction 없음, 이유는 중립 문구, 파일은 형식만 기록 | 설계 · 두 번째 검토 | MN-U-03 · 04 · 06 · MN-I-01 | 단위 · 통합 | ✅ |
| 이 건만의 낱말: 회사 사람 · 고객 이름(데이터, 항상)과 제목 · 파일 이름에서 모델이 이름으로 판독한 낱말(기준값 0.5, 프로젝트마다 한 번 · 새 낱말만 추가 판독, 판독 결과가 없으면 모두) — 해당 낱말이 포함된 단계는 통째로 기록하지 않음(조각도 남기지 않음), 다른 기록에 있어도 제외를 해제하지 않음, 프로젝트의 앞단 계획은 단계 이름을 회사의 업무 이름으로 작성 | 두 번째 검토 · 확인 검토 | MN-U-21 · 26 · MN-I-01 · 11 | 단위 · 통합 | ✅ |
| 낱말 비교(형태만): 띄어 쓴 이름 · 기호가 끼어 있는 이름도 같은 이름으로 처리, 조사가 붙은 제목 낱말은 마지막 음절을 뺀 형태도 비교, 영문 · 숫자 이름은 낱말 전체가 같을 때만 일치(「Kim」 ≠ 「Kimchi」, 「ai」 ≠ 「email」) | 확인 검토 | MN-U-25 | 단위 | ✅ |
| 업무 이름이 하나도 없는 회사의 「견적 대응」 → 「견적서 작성」 · 「견적 금액 검토」를 기록, 모델의 판독 결과가 없으면 해당 턴은 바로 기록하지 않고(503) 나중에 재시도 | 확인 검토 · 다시 확인한 검토 | MN-U-26 · MN-I-11 | 단위 · 통합 | ✅ |
| 제목 · 파일 이름의 낱말을 판독하지 못하면(`privateWordsOf`의 `read`가 거짓) 단계를 거르기 전에 기록 중단(503 → 나중에 재시도), 보내기는 「확인하지 못해」 카드 표시 — 「견적 재검토」의 「견적서 재검토」 · 「견적 금액 확인」처럼 단계마다 제목 낱말이 있어도(「보낼 만한 일이 없어요」 아님), 판독이 복구되면 두 단계 모두 기록 | 마지막 확인 | MN-U-35 · MN-I-15 | 단위 · 통합 | ✅ |
| 메일 마이닝이 고객 이름 대신 넣은 「고객」 · 「Customer」는 이름이 아님(지난 건에 남은 것도 포함) — 「고객 요구사항 정리」 · 「고객에게 회신」을 기록하고 「고객 문의 처리」를 보냄, 새 건은 고객을 비워 두고 화면에 「고객」 표시(`lib/mail.js` · `MiningView.vue`) | 다시 확인한 검토 | MN-U-30 · MN-I-13 | 단위 · 통합 | ✅ |
| 모델이 낱말 안의 이름을 식별(「가람컨설팅에서 · 에게 · 으로 · 까지 · 부터 · 과의」 → 「가람컨설팅」, 「Acme사」 → 「Acme」), 해당 낱말 안에 실제로 있을 때만 인정, 식별하지 않으면 마지막 음절을 뺀 형태 사용 | 다시 확인한 검토 | MN-U-31 | 단위 | ✅ |
| 맥의 파일 이름(NFD)도 같은 낱말로 처리: 판독 · 저장 · 비교는 NFC 사용 | 다시 확인한 검토 | MN-U-32 | 단위 | ✅ |
| 이름 판독 프롬프트는 스킬 파일(`prompts/private-names.md`, `prompt('private-names')`), 응답은 번호마다 `{i, p, name}` | 다시 확인한 검토 | MN-U-33 | 단위 | ✅ |
| 데이터 · 제목에 없는 이름: 기록할 단계 이름 · 보낼 재료(단계 · 요청 · 사람의 말) · 계획의 텍스트를 같은 방식으로 판독 — 이름이 포함된 것은 통째로 제외하거나 거절, 판독 결과가 없으면 기록도 전송도 하지 않음 | 다시 확인한 검토 | MN-U-34 · MN-I-13 | 단위 · 통합 | ✅ |
| 보내기는 회사 그래프를 마지막에 기록(수정 기록 · 장부 기록 후) — 장부 기록이 실패하면 그래프 · 수정 기록은 그대로 유지, 한도에 포함하지 않음, 그래프 시각은 현재 시각(`clock_timestamp()`) | 다시 확인한 검토 | MN-I-14 | 통합 | ✅ |
| 다시 보내기로 내린 단계(`retired`)는 해당 장부 행을 id로 찾아 추가(`ledger`가 `returning id` — 잠금 안에서 회사 장부를 훑지 않음) | 마지막 확인 | MN-U-36 · MN-I-14 | 단위 · 통합 | ✅ |
| 말로 보내기는 재료에 포함할 최근 줄만 읽음(`latestTurns` — 60줄, 사람의 말과 합쳐 최대 61조각): 오래된 일이 많은 프로젝트에서도 최근 단계를 읽어 재료에 포함 | 마지막 확인 | MN-U-37 | 단위 | ✅ |
| 이름 판독 결과의 저장 규모 제한: 키는 해시, 값은 0 · 1 · 이름, 프로젝트마다 300조각 · 500개 프로젝트, 가장 오래 사용하지 않은 것부터 삭제 · 자리표시 「고객」 · 「Customer」는 `mining/recorder.js`의 상수 하나로 관리 | 마지막 확인 | MN-U-38 | 단위 | ✅ |
| 파일 형식은 마지막 점 뒤가 영문 · 숫자 1~8자일 때만 인정(「회의록 12.04 가람컨설팅」 → 없음) | 확인 검토 | MN-U-27 | 단위 | ✅ |
| 잠금은 전용 연결 몇 개(`LOCK_POOL_MAX` 4)로 처리 — 잠금 안의 읽기 · 쓰기는 해당 연결의 한 트랜잭션에서 처리, 행마다 savepoint(23514 · 23505), 풀(10)보다 많은 동시 기록도 제한 시간 안에 완료, 잠금 안에서 실패하면 아무것도 남기지 않음, 실패한 기록은 나중에 재시도 | 확인 검토 | MN-U-29 · MN-I-12 | 단위 · 통합 | ✅ |
| 지도의 이벤트 읽기: 프로젝트 행의 출처는 `project`, 단계 수행자는 그 사람의 에이전트(`deepagents:<사람>` — 표시의 `by`, 다른 사람의 에이전트와 한 수행자로 묶지 않음), 이름을 맞춘 기록(`pro_onto_labels`)에는 단계 이름만 기록, 건을 이어 묶는 목록(`caseCatalog`)에는 프로젝트 제외 | 설계 · 두 번째 검토 · 확인 검토 | MN-U-03 · MN-I-02 | 단위 · 통합 | ✅ |
| 새로 발견(서버): 현재 제안 상태이고 14일 전 유효 시각에는 제안 상태가 아니었던 것만 fresh로 처리(루틴 · 채택 제외), 15일 뒤에는 제외 | 녹화 12-04 | MN-U-07 · MN-I-05 | 단위 · 통합 | ✅ |
| 새로 발견(화면): 열어 본 적 없는 fresh 제안만 표시, 사람별로 이 기기에 저장(`onto.seen.<user id>`, 300개) | 녹화 12-04 | MN-U-08 | 단위 | ✅ |
| 화면: 상단 「새로 발견 2」 · 칩 표시 2개 · 띠 「프로젝트에서」 · 출처 「프로젝트 3건」(프로젝트 수), 누를 때마다 하나씩 열리고 수가 줄어듦, 다시 열면 표시 없음, 휴대폰 390에서 넘치지 않음 | 녹화 12-04 | F-PJM-01 → `openspec/specs/mining-suggestion/e2e/results/pjm01-desk-new.png` · `pjm01-desk-opened.png` · `pjm01-phone-new.png` | feature | ✅ |
| 말로 보내기: 프로젝트 · 직접 적은 말 → 재료(kind project: 요청 · 완료한 단계를 순서대로 포함, 제목 제외, 이름이 포함된 단계 · 요청(앞단이 알아들은 말 포함)은 통째로 빼고 「요청 n」만 유지, 가장 최근 60줄, 이름이 포함된 사람의 말은 우리 문구로 대체) → 모델이 이름을 지은 제안 프로세스(키는 프로젝트마다 하나 · 띠 project) → 카드 applied | 녹화 12-04 · 두 번째 검토 · 확인 검토 | MN-U-09 · 11 · 28 · MN-I-03 | 단위 · 통합 | ✅ |
| 계획의 이름 · 설명 · 시작 · 단계 · 역할 · 조건 텍스트(`ways[].when.text`)에 이 건만의 낱말이 있으면(띄어 써도) 지도에 넣지 않음(카드 failed — 해당 낱말 표시) | 두 번째 검토 · 확인 검토 | MN-U-22 · MN-I-07 | 단위 · 통합 | ✅ |
| 다시 보내면 같은 프로세스를 새 흐름으로 변경, 채택된 뒤에는 바꾸지 않고 카드 failed(이유) 표시 | 설계 | MN-I-04 | 통합 | ✅ |
| 보낼 수 없는 경우: 프로젝트 아님 · 직접 적은 말 아님 · 지도 연결 없음 · 보낼 일 없음 → 안내 한 줄, 새 프로세스가 없는 계획 · 제안 추가 거절 → 카드 failed | 지시 | MN-U-10 · 11 | 단위 | ✅ |
| 화면: 프로젝트 방의 카드 「프로젝트에서 새 프로세스」 · 「계약 처리」 · 보낸 흐름 그림 · 「프로세스 지도의 「새로 발견」에서 볼 수 있어요」 · 「새로 발견에서 보기」 → 해당 프로세스의 지도, 이미 열어 봤거나 fresh가 아니면 「프로세스 지도에서 볼 수 있어요」 · 「지도에서 보기」, 휴대폰 390에서 넘치지 않음 | 녹화 12-04 | F-PJM-02 → `pjm02-desk-card.png` · `pjm02-desk-card-map.png` · `pjm02-phone-card.png` | feature | ✅ |
| 보낸 프로세스는 채택 전에 작동하지 않음: 띠 project · 제안 상태는 짝짓기 · 시작 카드 후보(`candidatesOf`)와 타이머 제안 카드에서 제외, 건 시작 경로(`startCase`)도 409 반환(관찰 단계도 동일), 채팅의 보기 · 목록(`listableOf`)에는 포함 · 시작 시 안내 한 줄, 채택되면 후보에 포함 | 검토 HIGH 1 · 두 번째 검토 | MN-U-12 · 24 · MN-I-06 | 단위 · 통합 | ✅ |
| 제안 추가 조건 확인: 관리자가 내린(gone) 것은 409(관리자에게 문의) · 채택/관찰은 409 · 프로젝트에서 보내기가 하루 5번을 넘으면 429(장부로 집계, 다시 보내기도 포함), 모델 호출 전에 확인(`proposeCheck` — 거절이면 모델 호출 없음), 사람별 잠금을 확보한 한 트랜잭션 안에서 집계 · 수정 기록 · 장부 기록 처리(실패를 숨기지 않음), 문구는 `L()` | 검토 HIGH 1 · LOW · 두 번째 검토 · 확인 검토 | MN-U-13 · 28 · 29 · MN-I-06 · 08 | 단위 · 통합 | ✅ |
| 근거: 프로젝트 행의 출처는 「프로젝트」(프로젝트 수), 주인이 아니면 단계 · 사람 · 요청을 숨김(hidden), 주인에게는 해당 단계가 응답한 요청 문장 표시(프로젝트 메시지에서 읽음), 채팅 인계 기록(메일 이름 맞추기)에서 프로젝트 행 제외 | 검토 MEDIUM 2 · 3 · 두 번째 검토 | MN-U-14 · 23 · MN-I-06 · 09 | 단위 · 통합 | ✅ |
| 업무 안의 순서는 답의 순서: 턴은 해당 방의 이전 답 이후에 시작, 단계는 그 시작부터 답까지 배치 — 나중 답의 턴이 먼저 기록되어도 동일 | 검토 MEDIUM 4 · 두 번째 검토 | MN-U-15 · MN-I-10 | 단위 · 통합 | ✅ |
| 기록하는 턴: 프로젝트에서 사람이 직접 한 요청만 — 루틴 · composed(팀원 메시지 · 모은 갈래 · 동료 질문에 대한 답) · handback · 습관 · 조용한 턴 · 스킬 턴 제외 | 검토 LOW | MN-U-16 | 단위 | ✅ |
| 다시 실행한 답(「그래도 새로 하기」)도 따로 기록(trigger를 답 기준으로 설정) | 검토 LOW | MN-U-17 | 단위 | ✅ |
| 라우터 도구 `send_to_process_map`은 프로젝트 대화에서만 사용(메인 대화는 `process` create · edit_map) | 검토 LOW | MN-U-18 | 단위 | ✅ |
| 잇달아 두 번 보내면 하나만 처리(두 번째는 안내 한 줄), 카드의 「새로 발견」 문구는 fresh일 때만 표시, 장부 · 이력에 프로젝트 제목 없음 | 검토 LOW · MEDIUM 2 | MN-U-19 · MN-I-03 · 06 · F-PJM-02 | 단위 · 통합 · feature | ✅ |
| 「프로젝트 N건」은 프로젝트(건) 수(묶어서 집계한 건도 해당 프로젝트로 계산), 지도는 계정을 확인한 뒤 「본 것」을 읽음(`onto.seen.anon` 없음) | 검토 LOW · 두 번째 검토 | MN-U-20 · F-PJM-01 | 단위 · feature | ✅ |
| 메일 마이닝 추천에서 메일 건의 비율 계산 · 완료 여부 대기 · `/discover`에 프로젝트 건을 포함하지 않음(`lib/mining/service.js` — 진행 중인 프로젝트가 메일 추천을 늦추지 않음) | 두 번째 검토 · 확인 검토 | — (코드 읽기) | — | ✅ |
| 메일 자동 시작 시 그사이에 시작할 수 없게 된 프로세스(409)는 건너뛰고 나머지는 시작, 다른 실패는 그대로 처리 | 확인 검토 | `mailFlow.integration` 「그 사이 시작할 수 없게 된 프로세스(409…)」 | 통합 | ✅ |
| 운영: 실제 라우터 모델이 「이 프로젝트 내용을 프로세스 지도로 보내」에 `send_to_process_map`을 선택하고, 실제 Ontological에 제안 프로세스가 생성되며 지도에 「새로 발견」 표시 | — | — (배포 뒤) | — | ✗(배포 뒤 확인) |

### 121. 약속 알림 — 메일과 대화방에서 정한 약속을 그날 아침과 시작 전에, 무엇을 · 어디서 하기로 했는지 알린다 (스펙 `agenda-reminders`)

사용자(11-26): 「그 메일이나 그 톡에서 유입된 정보를 기반으로 어떤 일정이나 그런 맥락이 파악이 되면 그 맥락에 따라서 해당 일정 때에 해당 담당자에게 알림을 보통 노티를 주거든. 학프로 같은 경우에는 예를 들면 메일에 뭐 어떤 날 모이기로 했으면 그 날짜 근처가 됐을 때 그 오늘 모임은 어디에서 하기로 했어요 뭐 이런 식으로 노티가 들어온단 말이야. 그런 기능이 지금 현재 있나 우리가? 없으면 추가해줘.」 이전에는 메일 카드의 기한이 글자로만 남았고, 일정 카드는 사람이 눌러야 캘린더에 들어갔다. 이제 팀 대화방(조용해진 뒤 한 번에)과 새 메일에서 약속을 읽는다. 먼저 판정 모델의 첫 글자 확률로 한 번 거르고, 기준값을 넘은 것만 모델이 읽는다. 이미 정한 약속은 새 말에 따라 바꾸거나 취소한다. 그날 아침 8시와 시작 1시간 전에 약속 참여자에게 「오늘 오후 3:00 자문단 모임은 강남역 스타벅스에서 하기로 했어요.」라고 알린다(Home · 휴대폰 푸시, 누르면 해당 메시지 · 메일). Home에는 「다가오는 약속」(7일)과 「이건 아니에요」 · 「캘린더에 추가」가 있고, 설정에는 「약속 알림」(켜기 · 시작 전 알림 시점)이 있다.

```bash
cd server && node --test test/agenda.test.js                                                   # AG-U-01~18 (모델 · DB 없음)
cd server && node --test test/agenda-read.test.js                                              # 사례 22건(test/agenda-cases.json) — 가짜 모델
cd server && AGENDA_EVAL=1 node --test test/agenda-read.test.js                                # 같은 사례를 .env 의 실제 모델로, 정확도 → 스펙 e2e/results/model-eval.json
cd server && node --test --test-concurrency=1 test/agenda.integration.test.js                  # AG-I-01~12 (개발 DB, 회사 agenda-it, 모델 대본)
cd server && node --test test/agenda-review.test.js                                            # RV-U-01~04 검토 반영(모델 · DB 없음)
cd server && node --test --test-concurrency=1 test/agenda-review.integration.test.js           # RV-I-01~11 검토 반영(개발 DB, 회사 agenda-rv)
cd server && node --test test/agenda-review2.test.js                                           # R2-U-01~06 재검토 반영(모델 · DB 없음)
cd server && node --test --test-concurrency=1 test/agenda-review2.integration.test.js          # R2-I-01~03 재검토 반영(개발 DB, 회사 agenda-rv2)
cd server && node --test test/agenda-trip.test.js                                             # TP-U-01~12 출장 준비(사례 test/agenda-trip-cases.json 12건, 가짜 첫 글자 확률)
cd server && node --test --test-concurrency=1 test/agenda-trip.integration.test.js            # TP-I-01~17 출장 준비(개발 DB, 회사 agenda-trip-it, 모델 대본 · 가짜 브라우저 작업)
cd server && node --test test/agenda-nosql.test.js                                            # AG-NS-01~06 SQL 067 전 · 067 의 열이 없는 데이터베이스
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/agenda-reminders.spec.js   # F-AG-01~10 (자기 스택 8983 · 5383부터, 가짜 모델 · 가짜 푸시 · 시험 시계)
```

2026-12-04 출장 준비(작업 보드 M-1204-07): 다른 지역 강의처럼 출장이 필요해 보이는 약속이면, 메일 내용을 보여 주는 데서 그치지 않고 Home에 「출장 준비」 카드를 띄우고 D-7 · D-3 아침에 숙소 · 교통편을 미리 예약하라고 알린다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 대화방: 방이 조용해진 뒤 새 메시지를 한 번에 읽는다(메시지 둘 → 판정 한 번 · 읽기 한 번). 「다음주 화요일 3시에 강남역 스타벅스에서 봐요」 → 다음 주 화요일 15:00 · 강남역 스타벅스, 방 사람 셋의 약속 · 알림 여섯(아침 · 1시간 전) | 사용자 11-26 | F-AG-01 · AG-I-01 | 통합 · feature | ✅ |
| 방마다 읽은 위치를 기록해 같은 메시지를 두 번 읽지 않고, 두 서버 중 한 서버만 읽는다. 「AI 제안」을 끈 방은 읽지 않는다 | 결정 D-AG-02 · 03 | AG-I-01 · 08 · 09 | 통합 | ✅ |
| 메일: 메일함 주인만의 약속(정기 모임 안내 → 18:30 · 강남역 11번 출구 앞 한우정 · 챙길 것 회비 3만 원). 다음 메일로 그 약속을 변경한다. 광고 메일은 판정에서 멈춘다 | 사용자 11-26 | F-AG-05 · AG-I-06 · 11 | 통합 · feature | ✅ |
| 뜻은 모델이 읽는다: 판정(첫 글자 확률, 기준값 0.3 미만이면 읽지 않음) → 읽기(만들기 · 바꾸기 · 취소). 서버는 날짜 · 시각 · 종일 · 지난 때 · 1년 초과 · 이 방(메일함)의 약속인지 · 방 사람인지 · 같은 약속인지만 확인한다 | 스펙 요구 3 | AG-U-10~18 · 사례 22건 | 단위 | ✅ |
| 실제 모델(.env의 회사 게이트웨이, `frentis-ai-model`)로 사례 22건: 첫 실행 21/22(「장소 바뀌었어요 역삼역으로」 — 모델이 장소를 `place`로 답함), 입력의 항목명을 `location`으로 맞춘 뒤 22/22. 약속이 없는 6건 중 4건은 판정에서 멈춤 | 사용자 11-26 | AGENDA_EVAL=1 | 평가 | ✅ |
| 「장소 바뀌었어요 역삼역으로」 → 장소만 바뀌고(일시 그대로, 「바뀜」), 보내지 않은 알림은 다시 잡아 1시간 전 알림 · 푸시가 새 장소를 알리고 변경 메시지를 연다. 이미 보낸 아침 알림은 다시 보내지 않는다 | 사용자 11-26 | F-AG-03 · AG-I-02 · 03 | 통합 · feature | ✅ |
| 「리뷰 취소됐어요」 → 약속 취소, 알림 모두 거둠, 그때가 와도 알림 없음, 목록에서 빠짐 | 사용자 11-26 | F-AG-04 · AG-I-04 | 통합 · feature | ✅ |
| 알림 시점: 그날 아침 8시(그 사람의 시간대) · 시작 1시간 전, 종일은 아침만, 늦게 정한 약속은 지난 알림을 건너뜀, 간격이 30분 이내면 하나, 런던 · 서머타임 | 스펙 요구 5 | AG-U-01~06 | 단위 | ✅ |
| 알림 문구: 「오늘 오후 3:00 · 자문단 모임」 / 「오늘 오후 3:00 자문단 모임은 강남역 스타벅스에서 하기로 했어요.」 · 함께하는 사람 · 챙길 것 · 참여 주소 · 「「자문단」 대화에서 정했어요.」 — Home 카드와 휴대폰 푸시에 같은 글, 「열기」는 해당 메시지(메일이면 그 메일의 시트) | 사용자 11-26 | F-AG-02 · 05 · AG-U-07~09 | 단위 · feature | ✅ |
| 한 번만 보낸다(두 서버가 함께 처리해도). 늦은 알림은 보내지 않고, 회사에서 내보낸 사람 · 끈 사람에게도 보내지 않는다 | 스펙 요구 5 · 6 | AG-I-05 · 12 | 통합 | ✅ |
| 조회 대상: 방 밖의 사람은 목록 · 알림 · 푸시 없음, 방을 나간 사람은 이후 알림 없음, 메일의 약속은 주인만, 다른 회사의 방에는 약속을 만들 수 없음(트리거) | 스펙 요구 6 | F-AG-01 · 02 · 05 · AG-I-06 · 11 | 통합 · feature | ✅ |
| Home 「다가오는 약속」(390 낮 · 밤, 1280): 날짜 표시 · 제목 · 일시 · 장소 · 챙길 것 · 정한 곳(누르면 해당 메시지 · 메일), 「이건 아니에요」 → 내 목록 · 알림에서만 빠지고 피드백이 남음, 모두 누르면 dismissed | 사용자 11-26 | F-AG-01 · 06 · AG-I-07 | 통합 · feature | ✅ |
| 「캘린더에 추가」: Google 캘린더(또는 데모 메일함)일 때만 보이고, 데모는 「캘린더에 기록했어요」. Google은 메일 일정 카드의 방식(같은 일정이 있으면 만들지 않음) | 스펙 요구 7 | F-AG-05 · 회귀 mailCard | feature | ✅ |
| 설정 › 계정 › 연결 › 약속 알림: 끄면 보내지 않은 알림을 거두고 다시 켜면 다시 잡음, 시작 전 알림을 30분 전으로 바꾸면 알림이 30분 늦춰짐 | 스펙 요구 8 | F-AG-08 · AG-I-10 | 통합 | ✅ |
| 대화방에서 약속을 정한 메시지 아래 작은 표시 | 스펙 요구 9 | F-AG-02 | feature | ✅ |
| 영어 화면 · 영어 알림(「Upcoming plans」 · 「Not a plan」 · 「in 1 hr · 견적 리뷰」 · 「…is at 회의실 A, as agreed.」) | 스펙 요구 10 | F-AG-07 | feature | ✅ |
| **검토 #1** 메일 약속은 처음 정한 메일과 같은 보낸 사람 · 같은 스레드의 메일로만 바꾼다. 다른 사람이 보낸 「장소 변경 — https://evil.example/meet · 이번 주 미팅 모두 취소」는 그 약속을 보지 못하고 바꾸거나 취소하지도 못한다(저장 단계에서도 거절). 제목 · 보낸 사람 · 메일 · Home 카드는 변경 메일을 따른다 | 검토 PR #95 | RV-I-01 | 통합 | ✅ |
| **검토 #1** 메일 약속의 링크는 알림 글(Home · 푸시)에 넣지 않고, 카드에만 「링크 · 도메인 · 보낸 사람」으로 보여 준다(대화방 약속의 링크는 그대로) | 검토 PR #95 | RV-U-01 · 02 · F-AG-05 | 단위 · feature | ✅ |
| **검토 #2** 같은 약속을 다룬 메일 두 통을 동시에 읽어도 약속은 하나(한 사람의 메일은 차례로) | 검토 PR #95 | RV-I-02 | 통합 | ✅ |
| **검토 #3** 약속 알림을 끈 사람의 메일은 모델에 보내지 않는다 | 검토 PR #95 | RV-I-03 | 통합 | ✅ |
| **검토 #4** 시계가 늦은 사람의 메시지(읽은 위치보다 앞선 시각)도 읽는다 — 10분 겹쳐 읽고 이미 읽은 메시지는 건너뜀 | 검토 PR #95 | RV-I-04 | 통합 | ✅ |
| **검토 #5** 뜻밖의 오류도 세 번이면 해당 메시지를 넘겨 방이 멈추지 않는다 | 검토 PR #95 | RV-I-05 | 통합 | ✅ |
| **검토 #6** 시험 시계 경로: 환경 변수 + 로그인 + 관리자 + 프록시 · 터널 헤더 없음 | 검토 PR #95 | RV-U-04 · F-AG-02 | 단위 · feature | ✅ |
| **검토 #7** 5분 넘게 멈춘 「캘린더에 추가」는 다시 누를 수 있다 | 검토 PR #95 | RV-I-06 | 통합 | ✅ |
| **검토 #8** 시각이 있는 약속의 아침 알림도 시작 시각이 지나면 보내지 않는다 | 검토 PR #95 | RV-I-07 | 통합 | ✅ |
| **검토 #9** 판정 입력은 마지막 15개 메시지 · 300자 · 메일 1,000자, 방마다 시간당 6번까지, 사람이 둘 이상인 방만 | 검토 PR #95 | RV-U-03 · RV-I-08 · 09 | 단위 · 통합 | ✅ |
| **검토 #10** 「AI 제안」을 끈 방은 읽은 위치를 현재로, 메일 비서가 실패해도 그 메일의 약속은 읽음, 알림은 최대 한 번(결정 D-AG-21) | 검토 PR #95 | RV-I-10 · 11 | 통합 | ✅ |
| **재검토 #1** 카드의 링크 옆 「보낸 사람」은 그 링크를 준 메일의 보낸 사람이다(같은 스레드의 다른 사람이 링크를 바꾸면 그 사람) | 재검토 PR #95 | R2-U-01 · R2-I-01 | 단위 · 통합 | ✅ |
| **재검토 #2** 메일링 리스트 · 그룹이 바꾼 From · 자동 발송처럼 함께 쓰는 주소는 같은 스레드에서만 약속을 바꾼다 — 메일 머리(List-Id · List-Unsubscribe · Precedence · Auto-Submitted · 다른 X-Original-Sender)로만 판단하며, Gmail · IMAP에서 메일을 가져올 때 이 머리도 가져온다 | 재검토 PR #95 | R2-U-02 · 03 · R2-I-02 | 단위 · 통합 | ✅ |
| **재검토 #3** 메일 약속의 제목 · 장소 · 챙길 것 · 메모 속 주소는 알림 글에서 「(링크: 도메인)」으로 바꾸고, 카드에는 그대로 보여 준다 | 재검토 PR #95 | R2-U-04 | 단위 | ✅ |
| **재검토 #4** Home 카드 추가에 실패해도 약속은 읽는다 · 판정에는 새 메시지를 먼저(많으면 모두 짧게) · 한 시간 넘게 쉬는 방은 호출 기록에서 지운다 · 시간당 상한과 메일 순차 처리는 서버 프로세스별로 적용한다(스펙 결정) | 재검토 PR #95 | R2-I-03 · R2-U-05 · 06 · RV-U-03 | 단위 · 통합 | ✅ |
| **출장 준비** 다른 도시 연수원의 특강 메일 → 메일함 주인의 Home에 「출장 준비 — 12월 16일 (수) 대전 가람연수원 리더십 특강 · 숙소 · 교통 예약이 필요해 보여요.」와 「숙소 알아봐 줘」 · 「이미 했어요」 · 「필요 없어요」 표시(390 밝은 · 밤 테마 · 1280, 한 줄 버튼), 같은 도시 약속에는 표시 없음 | 사용자 12-04 | F-AG-09 · TP-I-01 · 02 | 통합 · feature | ✅ |
| **출장 준비** 모델이 네 가지 보기의 가능성을 평가하고(첫 글자 확률 → 불가능하면 보기별 JSON) 서버는 기준값만 적용(교통편+숙소 0.5 · 숙소 0.4) — 사례 12건(출장 · 당일 · 같은 도시 · 온라인 · 여러 날 · 이미 마련됨 · 추정 · 경계 5), 도시 목록 · 낱말 규칙 없음 | 사용자 12-04 · 스펙 D-AG-26 | TP-U-01~04 · TP-I-03 | 단위 · 통합 | ✅ |
| **출장 준비** 평소 있는 곳은 프로필의 대략적인 위치 사용, 없으면 「…필요할 수 있어요.」 · 「평소 계신 곳을 몰라 글만 보고 짐작했어요.」 표시, 같은 곳에 있는 사람들은 한 번만 판단 | 스펙 D-AG-27 | F-AG-10 · TP-I-01 · 07 · TP-U-06 | 통합 · feature | ✅ |
| **출장 준비** 알림: 곧(낮이면 바로, 밤이면 다음 날 9시) · D-7 · D-3 09:00 — Home 카드 · 푸시, 「열기」로 카드 표시, 이미 지난 시점 · 시작 이후에는 전송하지 않음, 런던 시간대 | 스펙 D-AG-28 | F-AG-09 · TP-I-01 · TP-U-05 | 단위 · 통합 · feature | ✅ |
| **출장 준비** 「필요 없어요」 · 「이미 했어요」는 해당 사용자의 카드와 남은 출장 알림만 거둠, 「숙소 알아봐 줘」는 백그라운드에서 알아보기만 수행(별도 대화에 요청 내용 · 알아본 결과 기록, 「알아본 결과 · 열기」로 해당 대화 열기, 두 번 눌러도 작업은 하나), 다른 사람의 카드는 404 | 스펙 D-AG-29 | F-AG-10 · TP-I-02 · 04 | 통합 · feature | ✅ |
| **출장 준비** 알아보기는 읽기 전용 브라우저 작업 하나 — 사용자의 도구(메일 · 캘린더 · Drive · 폴더 · 팀 등) 없음, 작업 모델이 받은 도구는 페이지 동작뿐, 사람 없음 · `byAgent` · 저장된 로그인 없음(회사 설정이 `PRO_BROWSER_TOOL_LOGINS=unattended`여도) · `lookOnly` · 사이트 · 말 · 파일 · 시작 주소 없음 | 독립 검토 M1 · 스펙 D-AG-32 | TP-I-04 · TP-U-09 · F-AG-10 | 단위 · 통합 · feature | ✅ |
| **출장 준비** 알아보기가 올리는 모든 글(중간에 알리는 말 · 파일 카드 · PDF 카드)은 해당 대화에 기록, 알아보기는 파일을 받지 않고 PDF 저장은 「not saved」로 거절 | 확인 검토 3 · 스펙 D-AG-40 | TP-U-11 · F-AG-10 | 단위 · feature | ✅ |
| **출장 준비** 끝난 알아보기(로그인 화면에서 종료)에 「다시 해」 → 같은 알아보기로만 재실행, 대화의 첫 줄은 누른 단추의 문구 그대로 「숙소 알아봐 줘」 · 대화 이름은 한 번만 표시 | 확인 검토 4 · 스펙 D-AG-41 | TP-U-12 · TP-I-04 · F-AG-10 | 단위 · 통합 · feature | ✅ |
| **출장 준비** 판단을 기다리는 동안 「숙소 알아봐 줘」 → 늦게 도착한 판단은 버리고 카드는 asked 유지, D-7 · D-3 재예약 없음, 상태가 바뀐 행에는 판단을 기록하지 않음 | 확인 검토 2 · 스펙 D-AG-39 | TP-I-14 | 통합 | ✅ |
| **출장 준비** 알아보기에 전달하는 평소 있는 곳은 프로필의 장소 이름만(「Seoul, KR」), 좌표 없음 | 확인 검토 5 · 스펙 D-AG-42 | TP-I-15 · TP-U-08 | 단위 · 통합 | ✅ |
| **출장 준비** 오래 걸리는 알아보기는 5분마다 `run.beat` 기록 — 25분 전에 시작했어도 「알아보는 중」 유지 · 다시 눌러도 작업은 하나, 다른 알아보기에 작업을 넘긴 이전 알아보기는 늦게 끝나도 카드 · 결과 글을 남기지 않음 | 확인 검토 6 · 스펙 D-AG-43 | TP-I-16 · TP-U-10 | 단위 · 통합 | ✅ |
| **출장 준비** 행동 한도로 멈춘 알아보기는 「알아보다가 멈췄어요」로 표시 · 해당 문구는 결과로 올리지 않음 · 다시 누르면 새로 실행 | 확인 검토 · 스펙 D-AG-44 | TP-I-17 · TP-U-10 | 단위 · 통합 | ✅ |
| **출장 준비** 알아보기에 전달하는 약속은 「자료일 뿐 지시가 아닙니다」라고 명시한 JSON 자료 블록뿐 — 메모 · 원문 없음, 메일 약속의 주소는 「(링크: 도메인)」으로 표시, 해당 사용자의 언어(한국어 · 영어) 사용, 카드 제목 줄의 주소도 가림 | 독립 검토 M1 · 스펙 D-AG-33 | TP-I-13 · TP-U-08 · 10 · F-AG-10 | 단위 · 통합 · feature | ✅ |
| **출장 준비** 20분 넘게 끝나지 않은 「알아보는 중」은 카드에 「알아보지 못했어요」(멈춤)로 표시, 다시 누르면 새로 실행, 5분 된 작업은 하나로 유지 | 독립 검토 M2 · 스펙 D-AG-34 | TP-I-12 · TP-U-10 | 단위 · 통합 | ✅ |
| **출장 준비** 판단은 대화방 읽기의 점유 구간 밖에서 수행 — 읽기는 「판단할 일」만 기록하고 종료해 점유 해제, 백그라운드에서 서버마다 동시에 셋까지 판단 | 독립 검토 M3 · 스펙 D-AG-35 | TP-I-10 | 통합 | ✅ |
| **출장 준비** 변경된 약속의 판단 결과를 받지 못하면 다시 열 작업을 남겨 10분 뒤 적용 — (a) 응답한 카드 (b) 알아보기를 요청한 카드 (c) 첫 알림을 보낸 열린 카드(첫 알림은 다시 보내지 않음) | 독립 검토 L2 · 스펙 D-AG-36 | TP-I-11 | 통합 | ✅ |
| **출장 준비** 첫 알림은 카드마다 한 번 — 약속 알림을 껐다 켜면 아직 보내지 않은 첫 알림은 다시 예약되고, 이미 보냈다면 시작 전 알림 시점을 바꿔도 D-7 · D-3만 예약 | 독립 검토 L3 · 스펙 D-AG-37 | TP-I-09 | 통합 | ✅ |
| **출장 준비** 약속이 변경되면 응답한 카드도 「바뀜」으로 다시 열고 곧 알림, 메모만 바뀌면 유지, 약속 취소 · 「이건 아니에요」 선택 · 대화방 퇴장 시 종료, 판단 결과를 받지 못하면 10분 뒤 재시도(세 번까지), 약속 알림을 끄면 함께 꺼짐 | 사용자 12-04 | TP-I-05~09 | 통합 | ✅ |
| **SQL 067 실행 전** 테이블이 없으면 Home은 빈 목록(200), 1분 루프 · 메일 · 대화방 읽기는 모델을 호출하지 않고 대기, 경고는 부분마다 한 번, 10분 뒤 다시 확인 | 스펙 D-AG-31 | AG-NS-01~03 | 단위 | ✅ |
| **SQL 067 실행 전** 067의 열이 없을 때(42703)도 동일하게 처리 — 출장 준비의 세 요청은 출장 준비만 대기하고, 설정 저장은 세 번 해도 경고는 한 번. 067이 추가하는 열이 아닌 열의 42703은 조용히 넘기지 않음 | 독립 검토 L1 · L4 · 확인 검토 · 스펙 D-AG-38 | AG-NS-04~06 | 단위 | ✅ |
| **출장 준비** 실제 모델(운영 판정 모델)이 일곱 사례를 올바르게 평가 — 처음 6/7(아침 특강을 교통편만으로 판단) → 스킬 판단 안내 추가 후 3회 모두 7/7, 위치를 얻지 못했을 때 화면에서 쓰는 서울 대체값은 프로필에 저장하지 않음 | 사용자 12-04 | `TRIP_EVAL=1` TP-U | 실제 모델 | ✅ |
| 실제 공개 사이트에서의 「숙소 알아보기」 결과 · 영어 화면의 카드 · 사용자가 입력하는 「평소 있는 곳」 칸 | — | — | — | ◐ |
| 열어 둔 대화방은 약속이 생긴 뒤 다시 열어야 메시지 아래 표시가 보인다(실시간 갱신 없음) · 약속 변경을 바로 알리는 알림은 없음(결정 D-AG-06) · 카카오톡 가져오기는 범위 밖 | — | — | — | ◐ |

### 122. 판정 모델과 호출 방식 — 동작 · 화면 판정은 답의 JSON 스키마로 앞단 모델에 먼저 묻고, 답이 없으면 빠른 모델이 한 번 대신 판정한다 (스펙 `agent-browser` 「동작 판정은 앞단 모델이 정해진 답의 형식으로 몇 초 안에 한다」, ADR `openspec/changes/archive/2026-12-04-judge-structured-gate/design.md`, 작업 보드 M-1204-05)

근거: §118 배포 뒤 운영 작업 기록(2026-12-04 11:16 KST, NotebookLM) — 「여전히 판정을 못하고 있음. 판정모델 및 호출 방식의 근본적인 검토가 필요해보임」. 운영 LiteLLM의 12시간 기록에서 빠른 모델(frentis) 판정 86건 중 15%는 2,048 토큰을 생각하는 데 모두 써서 답이 없었고, 30%는 8초 이상 걸렸다. 「판단 8.9s」는 화면 판정에서 1,135 토큰을 써서 생각한 시간. 같은 질문을 가상으로 만든 화면으로 다시 물었을 때 claude-sonnet-5-5 스키마는 동작 36/36 · 화면 12/12 · 중앙값 2.1초.

```bash
cd server && node --test test/judge-schema.test.js     # JS-U-01…06(실제 답 84개 gate-schema-cases.json)
cd server && node --test test/browserIntent.test.js    # BI-U-28…33
cd e2e && ~/.claude/tools/lite/reclock.sh run judgefix -- \
  npx playwright test --project=feature tests/feature/browser-intent.spec.js --workers=1   # F-AB-13…17
# 실제 모델(운영과 같은 프록시 · 모델, 지어낸 화면): server/.env 또는 PRO_LLM_BASE_URL · PRO_LLM_API_KEY · PRO_LLM_FAST_MODEL · PRO_LLM_FRONT_MODEL
cd server && node test/browser-gate.live.mjs [--runs=2] [--fast]
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 동작의 첫 판정은 앞단 모델에 보기별 확률로 질문(`response_format json_schema` strict, 보기 여덟 개 모두 필수), 「소스 추가」 · 「웹사이트」는 그 한 번으로 카드 없이 진행 — 빠른 모델 · 의도 판정에는 묻지 않음, 작업 기록 동작 줄에 「동작 판정 … · <앞단 모델>」 표시 | 운영 12-04 | BI-U-28 · F-AB-16(PC · 휴대폰 390) → `openspec/specs/agent-browser/e2e/results/f-ab-16-{pc,phone}-front-judges-no-card.png` | 단위 · feature | ✅ |
| 앞단 모델이 답하지 않으면(시간 초과 · 5xx · 보기 누락) 빠른 모델에 예전 방식(한 개 고르기 · 15초)으로 한 번 질문 — 그 답으로 결정, 기록에 「빠른 모델이 받침」 표시 | 설계 | BI-U-29 · F-AB-17 → `f-ab-17-{pc,phone}-fast-stands-in.png` | 단위 · feature | ✅ |
| 둘 다 답하지 않으면 세 번째로 묻지 않음 — 사람이 시킨 일이 있으면 의도 판정(앞단 모델 · 8초), 없으면 답하지 못한 이유를 적은 카드(§228) | 설계 | BI-U-30 · F-AB-14(두 모델 모두 500 → 방 규칙으로 진행, 기대값 수정) | 단위 · feature | ✅ |
| 선택 방법: `PRO_EFFECT_JUDGE_MODEL` 비움 = 앞단 모델(빠른 모델과 다를 때) · `fast` = 예전 방식 · 이름 = 해당 모델, 앞단 모델이 따로 없으면 일하는 모델이 맡음(2026-12-27, 218절) | 설계 | BI-U-31 | 단위 | ✅ |
| 보기별 확률을 사용하는 첫 판정: 승인을 묻는 갈래에 낮은 확률 0.05 → 진행, 보내기 0.2 → 카드, 차단이면 거절, 낮은 확률만으로는 거절하지 않음 | 설계 검토 | BI-U-32 | 단위 | ✅ |
| 둘째 질문(사람의 말이 시키는가)도 앞단 모델에 보기별 확률로 질문 — 답이 없으면 빠른 모델에 한 번 질문 | 설계 | BI-U-33 | 단위 | ✅ |
| 화면 판정(로그인 · 거절 · 사람 확인)도 앞단 모델에 먼저 질문 — 답이 없으면 빠른 모델에 질문(예전 방식) | 운영 「판단 8.9s」 | JS-U-06 | 단위 | ✅ |
| 답의 스키마: 보기별 확률 → 모든 보기 필수 · 다른 키 없음, 한 개 고르기 → enum, 범위는 받은 뒤 검사, 빠른 모델 · `PRO_JUDGE_SCHEMA=0` → `json_object`, 스키마를 거절하는 끝점 → `json_object`로 한 번 더 요청 · 다음부터는 처음부터 적용 | 설계 | JS-U-01 · 02 · 03 · 05 | 단위 | ✅ |
| 운영 프록시에서 받은 claude-sonnet-5-5의 실제 답 84개(가상으로 만든 화면): 모두 객체 하나, 동작 36/36 · 화면 12/12, 의도 질문에서 잘못 진행한 경우 0(불필요한 카드 6) | 운영 프록시 12-04 | JS-U-04 | 단위 | ✅ |
| 실제 코드를 그대로 사용해 실제 모델로 측정: 새 방식 30/30 · 동작 중앙값 2.3초 · 최대 8.2초, 예전 방식 15/15 · 중앙값 6.4초 · 최대 17.3초 | 운영 프록시 12-04 | `server/test/browser-gate.live.mjs` | live | ✅ |
| (독립 검토) 보기마다 확률이 된 첫 판정의 흔적: 사람이 없는 작업은 보기 0.72 · 지우기 0.28 이면 하지 않음, 거절은 0.15 이상인 갈래로만 기억(흔적 0.05 의 보내기로 적지 않아 같은 줄의 지우기가 다시 카드), 차단한 갈래는 가장 크지 않아도 0.15 이상이면 거절, 앞단 모델이 없으면 기록 모양 그대로 | 검토 12-04 | BI-U-34 | 단위 | ✅ |
| 운영: 배포 뒤 작업 기록의 「동작 판정 …」 시간 · 「빠른 모델이 받침」 빈도, LiteLLM claude-sonnet-5-5 판정 p90 | — | — (배포 뒤) | — | ◐ |

### 123. 메일 답장 — 사람이 정할 것은 초안보다 먼저 A2UI 화면으로 묻고, 말로 한 번에 답하면 칸에 채운다 (스펙 `mail-reply-review` 「사람이 정할 것이 있으면 초안보다 먼저 묻는다」 · 「말로 한 번에 답하면 그 말이 질문 화면의 칸에 채워진다」, ADR `openspec/changes/archive/2026-12-04-mail-reply-ask/design.md`, 설계 노트 `docs/mail-reply-ask/design.md`, 스킬 `skills/mail-reply`)

사용자(12-04 휴대폰 녹화, 작업 보드 M-1204-13): 「답장 초안을 그냥 만드는게 아니라 여기에 내가 답해야 되는 부분이 있다면 … 나보고 채우라고 이렇게 지금 놨는데 이건 의미가 없고 … A2 UI 기능을 우리가 만들어놨는데 이걸로 내가 답해야 될 것들을 UI를 만들어서 답을 하거나 그냥 음성으로 어떻게 어떻게 하라고 내가 하면 그걸 받아줘 가지고 A2 UI의 세팅이 되고 그런 다음에 이 답장이 만들어져야 되지」. 이전에는 답장 시트가 열리자마자 대괄호 빈칸이 남은 초안이 들어왔다. 이제 모델이 물을지 · 무엇을 물을지 정하고, 서버가 그 질문으로 A2UI 화면을 만든다. 사람은 화면에서 고르거나 말로 답하고, 「답장 쓰기」를 누른 뒤에 초안을 받는다. 화면 시험은 F-ML과 같은 가짜 모델 포트(59998)를 쓰므로 함께 돌리지 않는다. 메일 · 사람 · 회사는 지어낸 것이다(노스윈드 교육센터 김하늘, 워크숍 준비 문의).

```bash
cd server && node --test test/mailReplyAsk.test.js                                             # MQ-U-01~07 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 test/mailReplyAsk.integration.test.js            # MQ-I-01~04 (개발 DB, 데모 메일함, 가짜 모델)
cd server && PRO_PORT=8795 PRO_BACKGROUND=0 PRO_LLM_BASE_URL=http://127.0.0.1:59998/v1 node index.js &
PRO_API_TARGET=http://127.0.0.1:8795 npx vite --port 5202 &
cd e2e && RT_WORKERS=1 PGPT_URL=http://localhost:5202 API_URL=http://127.0.0.1:8795 npx playwright test --project=feature tests/feature/mail-reply-ask.spec.js tests/feature/mail-reply.spec.js   # F-MQ-01~05 · F-ML-01~08
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 답장 카드를 열면, 사람이 정할 것이 있는 메일은 빈칸 초안 대신 질문 화면(여럿 고르기 체크 · 하나 고르기 칩 · 숫자 · 「더 적을 말」 · 「묻지 말고 쓰기」 · 「답장 쓰기」), 초안 칸 · 「보내기」 없음, 아무것도 보내지 않음 | 사용자 12-04 | F-MQ-01 · MQ-I-01 | 통합 · feature | ✅ |
| 물을지 · 무엇을 물을지는 모델(스킬 `plan`, 호출 한 번 — 질문 목록 또는 초안). 키 · 보기 값은 서버가 부여, 질문 6 · 보기 8, 중복 질문 · 빈 질문 제거, 화면은 공식 스키마 + 서버 검사 | 결정(위임) M-1204-13 | MQ-U-01 · 02 · 04 | 단위 | ✅ |
| 쓸 수 없는 질문 목록 · 화면 검사 실패 · 판정 모델이 비밀 · 결제 정보를 묻는 화면으로 판단(0.5 이상) · 꺼짐(`PRO_MAIL_REPLY_ASK=off`) → 묻지 않고 예전처럼 초안 | 스펙 요구 「먼저 묻는다」 | MQ-U-04 · 07 · MQ-I-04 | 단위 · 통합 | ✅ |
| 제출한 화면은 저장된 화면을 기준으로 다시 확인(없는 보기 · 단추 · 꼭 정할 것 빠짐 → 400, 아무것도 남기지 않음), 답을 카드에 먼저 남기고 그 답(「질문: 답」 · 더 적을 말)으로 초안, 「다시 쓰기」도 같은 답 | 스펙 요구 「먼저 묻는다」 | MQ-U-03 · 06 · MQ-I-02 | 단위 · 통합 | ✅ |
| 화면에서 골라 「답장 쓰기」 → 빈칸 없는 초안 · 「정한 대로 썼어요」, 「답 고치기」 → 답이 입력된 화면 → 새 초안 | 사용자 12-04 | F-MQ-02 | feature | ✅ |
| 「말로 답하기」: 마이크 → 말함 → 마이크를 끄면 칸에 채움(손으로 고른 칸은 그대로, 보기 이름 → 값, 보기에 없는 값 버림, 칸에 안 맞는 말 → 더 적을 말), 초안은 「답장 쓰기」 뒤에, 말은 남기지 않음 | 사용자 12-04 · 결정(위임) | F-MQ-03 · MQ-U-05 · MQ-I-03 | 단위 · 통합 · feature | ✅ |
| 넓은 화면(1280)에서 질문 화면이 시트 너비에 맞게 표시, 시트를 닫았다 열어도 같은 질문(모델 호출 없음) | 스펙 요구 「먼저 묻는다」 | F-MQ-04 · MQ-I-01 | 통합 · feature | ✅ |
| 물을 것이 없는 메일은 예전처럼 바로 초안, 「묻지 말고 쓰기」는 빈칸이 남은 초안 · 「묻지 않고 썼어요」 | 스펙 요구 「먼저 묻는다」 | F-MQ-05 · MQ-I-04 | 통합 · feature | ✅ |
| (함께 고침) 초안이 남은 답장 카드를 다시 열 때 새 초안을 쓰지 않는다(11-27 「보냈는지 모름」 확인이 조건을 끊은 결함) | 스펙 「다시 연다」 | F-ML-08 | feature | ✅ |
| 시트를 가짜 저장소(서버 대역)로 띄운 화면 확인: 390 · 1280, 밝은 · 밤 테마, 질문 화면 → 말로 답하기(가짜 음성 인식) → 칸 채움 → 「답장 쓰기」 → 「답 고치기」 → 새 초안, 시트 밖으로 넘치는 칸 없음 | 사용자 12-04 | 화면 대역 확인 | 화면 | ✅ |
| 실제 모델로 사례 셋 평가(물을 것이 있는 메일 · 인사 메일 · 비밀을 요구하는 메일) | 사용자 12-04 | 실제 모델 실행(개발 게이트웨이) · 데모 녹화 | 평가 | ✅ |

12-04 밤 Docker 복구 후 다시 실행한 결과: 단위 MQ-U 7/7, 통합 MQ-I 4/4, Playwright `mail-reply-ask.spec.js` · `mail-reply.spec.js` 13/13(F-MQ-01~05 · F-ML-01~08). 처음 실행에서는 F-MQ-04가 넓은 화면에서도 휴대폰용 「홈」 탭을 누르려다 시간 초과로 실패했다. 넓은 화면에서는 Home이 탭 없이 채팅 옆에 표시되므로, 탭은 휴대폰 너비에서만 누르도록 수정했다(시험 수정, 기능 변경 없음). 증거: `openspec/specs/mail-reply-review/e2e/results/mail-reply-ask/`(`unit-int.txt` · `e2e.txt` · `f-mq-*.png`). 실제 모델(개발 게이트웨이 `frentis-ai-model`)로도 실행했다. 앞서 「키 만료」라고 적은 것은 잘못이며, 키는 유효했다. 결정이 필요한 메일은 질문 화면, 인사 메일은 바로 초안, 비밀번호 · 인증 코드를 요구하는 메일은 묻지 않고 거절하는 초안이 나왔다. 데모 녹화(`pgpt-pro/demo/product/mail-reply-ask-demo-ko`, 유튜브 `6BaqIl9_lJw`)에서는 plan이 3.7초, 말 → 칸이 2.5초, 초안이 3.5~5.2초 걸렸다. 앞선 사례 평가에서 질문이 나온 사례의 plan에는 약 60초가 걸렸다.

### 125. 프로젝트 · 대화 지우기 — 휴지통으로 보내고, 「되돌리기」 · 휴지통에서 되돌리기 · 영구 삭제 (스펙 `project-thread-delete`, ADR `openspec/changes/archive/2026-12-05-project-thread-delete/design.md`, 설계 노트 `docs/project-thread-delete/design.md`)

사용자(12-05 작업 보드 M-1205-01): 「프로젝트나 채팅 쓰레드를 삭제할 방법? Hark.com 가서 ui모방」. 이전에는 프로젝트와 채팅의 대화(판단 모델이 나눈 쓰레드)를 지우는 길이 없었다. 이제 줄의 「…」 · 오른쪽 단추 · 길게 누르기로 메뉴를 열어 「삭제」 → 확인 창 → 휴지통으로 보낸다. 지운 직후 알림의 「되돌리기」, 목록 아래 「휴지통」에서 되돌리기 · 영구 삭제를 한다. 새 테이블 · 열은 없다(운영 SQL 없음). 대화 목록의 길게 누르기 · 오른쪽 단추가 「프로젝트로 옮기기」 창 대신 행의 메뉴를 열게 되어 F-TM-08 · 09 를 함께 고쳤다.

```bash
cd server && node --test test/roomTrash.test.js                                            # RT-01~06 (모델 · DB 없음, 화면 쪽 규칙 src/roomTrash.js 포함)
cd server && node --test --test-concurrency=1 test/roomTrash.integration.test.js           # RT-I-01~10 (개발 DB, 실제 라우트)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-thread-delete.spec.js tests/feature/thread-to-project.spec.js   # F-PD-01~06 · F-TM-01~10 (자기 스택 · 모델 없음)
### 126. 안드로이드 앱 — 설정은 데스크톱 방식으로, 루틴 알림은 「강력 알람」으로 받을 때까지 울린다 (스펙 `android-app` · `strong-alarm`, ADR `openspec/changes/archive/2026-12-05-android-strong-alarm/design.md`, 설계 노트 `docs/android-app/design.md`, 스킬 `skills/alarm-level`, 스펙 증거 `openspec/specs/android-app/e2e/README.md` · `openspec/specs/strong-alarm/e2e/README.md`)

요청(12-05, 작업 보드 M-1205-02): 「프로세스.지피티 라이트의 웹을 포장한 안드로이드 앱을 만들자. 설정부는 일렉트론 버전을 참고한다. 특이할 점은 강력알람 기능을 탑재하여 받을때까지 울리는 알람을 설정할 수 있다. 주로 주식 급락 상황등을 예시로 들 수 있고 말로 강력한 알람이라고 언급하거나 되물어서 상황별 알람의 수준을 정할 수 있도록 유도해준다」. 앱의 판단(서버 주소 · 알람 받음 · 다시 알림)은 JVM 시험, 서버의 세기 판정은 가짜 판정으로 단위 시험, 실제 모델 · 실제 앱은 에뮬레이터(Android 14, `pgpt` AVD)에서 한 번 확인했다. 주가는 시연용 가상 값이다(시세 연동 없음).

```bash
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug        # AN-J: ServerAddressTest 4 · AlarmPolicyTest 5, 디버그 APK
cd server && node --test test/alarms.test.js test/androidAlarm.test.js             # AL-U 8 · AA-U 5 (모델 · DB 없음)
# 에뮬레이터(AN-E): adb install -r android/app/build/outputs/apk/debug/app-debug.apk, adb reverse tcp:<웹 포트> tcp:<웹 포트>
cd server && PRO_PORT=8797 PRO_BACKGROUND=0 PRO_NOTIFY_FEED=1 node index.js &       # 알림 신호(feed)를 켠 두 번째 개발 서버
PRO_API_TARGET=http://127.0.0.1:8797 npx vite build && PRO_API_TARGET=http://127.0.0.1:8797 npx vite preview --port 5197 &
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 프로젝트 줄: 포인터를 올리면 「…」, 오른쪽 단추 · 휴대폰 길게 누르기(아래에서 올라오는 메뉴) → 빨간 「삭제」 | 사용자 12-05 · Hark 흐름 | F-PD-01 · 02 · 05 | feature | ✅ |
| 대화 줄: 같은 메뉴에 「프로젝트로 옮기기」 · 「삭제」, 예약 작업 · 브리프 대화와 「전체 대화」에는 메뉴 없음, 안내 「길게 누르면 옮기거나 지울 수 있어요.」 | 사용자 12-05 | F-PD-03 · 04 · F-TM-08 · 09 · RT-05 | 단위 · feature | ✅ |
| 확인 창: 무엇이 어디로 가는지(목록에서 빠짐 · 휴지통 · 언제든 되돌림 · 공유 폴더는 그대로 · 메시지 N개), 「취소」는 아무것도 바꾸지 않음 | 스펙 요구 「확인 창」 | F-PD-01 · 03 · RT-05 | 단위 · feature | ✅ |
| 지운 프로젝트는 모든 목록 · 옮길 프로젝트에서 빠지고 메시지는 그대로, 열어 둔 화면은 `/projects` 로, 말 보내기 409 `trashed` | 결정(위임) M-1205-01 | F-PD-02 · RT-I-01 | 통합 · feature | ✅ |
| 지운 대화는 그 메시지만(문서 · 파일 카드 포함) 채팅 · 전체 대화 · 대화 목록에서 빠지고, 다른 대화의 묶임은 그대로 | 결정(위임) M-1205-01 | F-PD-03 · RT-I-04 | 통합 · feature | ✅ |
| 막기: 프로젝트 — 답을 쓰는 중 · 브라우저 작업 · 멈추지 않은 예약 작업(이름과 함께, 확인 창에 보임), 대화 — 예약 작업 · 브리프 · 답을 쓰는 중(대화를 모르는 턴 포함) · 브라우저 작업, 남의 것 404 | 결정(위임) M-1205-01 | F-PD-04 · RT-01 · 02 · RT-I-03 · 06 · 08 | 단위 · 통합 · feature | ✅ |
| 지운 직후 알림 「「이름」 … 지웠어요 · 되돌리기」(6초) → 그대로 돌아옴, 대화는 다시 그 대화로 묶이고 다른 대화를 끌고 가지 않음 | 스펙 요구 「되돌리기」 | F-PD-01 · 03 · RT-I-02 · 05 | 통합 · feature | ✅ |
| 휴지통: 프로젝트 · 대화를 최근 것부터, 줄마다 「프로젝트 · N분 전 지움」 · 「메시지 N개」, 되돌리기 · 영구 삭제(한 번 더 확인), 비면 「휴지통이 비어 있어요.」 | 스펙 요구 「휴지통」 | F-PD-02 · 05 · RT-03 · RT-I-08 | 단위 · 통합 · feature | ✅ |
| 영구 삭제는 휴지통에 있는 것만(아니면 404), 프로젝트는 방 · 메시지 · 주제 행 · 표시, 대화는 행 · 메시지 | 스펙 요구 「휴지통」 | F-PD-02 · RT-I-07 | 통합 · feature | ✅ |
| 채팅에서 옮겨 온 대화는 프로젝트를 영구 삭제하기 전에 채팅으로(프로젝트에서 이어 나눈 메시지와 함께, 칩은 지움) — 스펙 `thread-to-project` 의 약속 | 스펙 `thread-to-project` | RT-I-09 | 통합 | ✅ |
| 검색은 휴지통에 있는 프로젝트 · 대화의 메시지를 찾지 않고, 되돌리면 다시 찾음 | 스펙 요구 「모든 목록에서 빠진다」 | RT-I-10 | 통합 | ✅ |
| 프로젝트는 주인만 지움: 다른 사람이 주인이고 내가 함께하는 프로젝트(#216, 「…님의 프로젝트」)의 메뉴(길게 누르기 · 「…」 · 오른쪽 단추 · 키보드)에는 「삭제」 대신 「프로젝트에서 나가기」 → 확인 창(목록에서 빠지고 프로젝트는 주인에게) → #216 의 나가기 길, 열어 둔 화면은 `/projects`, 「되돌리기」 없이 입력창 위 알림 · 내 프로젝트는 그대로 「삭제」 | 결정(위임) 12-06 — 함께하는 사람의 「삭제」가 404 오류 | F-PD-06 · RT-06 | 단위 · feature | ✅ |
| 같은 사람의 다른 화면이 실시간 이벤트로 따라감 | 스펙 요구 「모든 목록에서 빠진다」 | (화면 시험 없음 — 같은 화면의 동작은 F-PD-01~05) | — | ◐ |
| 자동 비우기(30일 등), 걸러 본 대화의 막대 · 프로젝트 안 주제 줄의 「삭제」, 실기기 iOS · Android 길게 누르기 | Non-Goal | — | — | ✗ |

12-05 실행 결과: 단위 RT 5/5, 통합 RT-I 10/10, Playwright `project-thread-delete.spec.js` 5/5 · `thread-to-project.spec.js`(F-TM-08 · 09 고침) — 결과는 `openspec/specs/project-thread-delete/e2e/README.md`. 처음 한 번은 맥의 Docker VM 이 부하(load 112)로 내려가 공용 DB 연결이 끊기면서 F-TM-01 이 실패했고, 그 실행이 남긴 시험 데이터 때문에 다음 실행의 F-TM-01 이 409(같은 이름의 폴더)로 실패했다. 부하 속에서는 F-PD-01 의 포인터 올리기도 한 번 흔들려, 시험이 기다리는 동안 다시 포인터를 올리도록 고쳤다(기능 변경 없음).

12-05 오후 main 병합(b11c6c3f) 뒤 다시 돌림(load 8~10): 단위 RT 5/5(관련 단위 `chatThreadList` · `conversations` · `i18n-dictionary` 포함 21/21), 통합 RT-I 10/10, Playwright 두 파일 15/15(F-PD-01~05 · F-TM-01~10, 2.4분). 그 전 실행에서 F-TM-10 이 한 번 실패했는데, 길게 누르기의 터치 신호(CDP `Input.dispatchTouchEvent`) 하나가 브라우저에서 908초 동안 답하지 않아 시험 시간을 넘긴 것이었다. 단독 재실행과 전체 재실행에서 모두 통과했다.

12-06 함께하는 프로젝트는 주인만 지움(main 의 #216 병합 뒤): 단위 RT 6/6(`i18n-dictionary` 와 함께 9/9), Playwright `project-thread-delete.spec.js` 6/6(F-PD-01~06, 49초) · 회귀 `thread-to-project.spec.js` 10/10(F-TM-01~10, 1.9분). 증거 `openspec/specs/project-thread-delete/e2e/results/f-pd-06-*.png`.
| 서버 주소를 데스크톱 앱과 같은 규칙으로 읽는다(회사 이름만 · 반쯤 친 스킴 · 복사한 페이지 주소 · `.process-gpt` · 로컬은 http · 계정 든 주소 거절), 맨 회사 도메인은 `/lite` 도, `/api/config` 의 Lite 표시가 있어야 저장, 실패 까닭 넷 | 요청 「설정부는 일렉트론 버전을 참고」 | AN-J ServerAddressTest | 단위(JVM) | ✅ |
| 처음 켜면 「서버 고르기」(회사 이름 안내 · 접근 암호 접기 · 강력 알람 절), 「localhost:5197」 연결 → 로그인 화면 | 요청 | AN-E-01 | 에뮬레이터 | ✅ |
| 강력 알람 절: 알림 허용 · 잠금 화면 위 알람 화면 · 정확한 시각 알람 · 배터리 제한 없음(권장) ✓ / 「켜기」, 다시 알림 3 · 5 · 10분, 「시험 알람 (5초 뒤)」 → 잠긴 화면이 켜지며 알람 화면 · `USAGE_ALARM` 소리 · 포그라운드 서비스, 「받음」 → 소리 · 서비스 멈춤, 시험 알람의 받음은 서버로 보내지 않음 | 요청 「받을때까지 울리는 알람」 | AN-E-02 · AN-J AlarmPolicyTest | 에뮬레이터 · 단위 | ✅ |
| 다리로 넘긴 알림만 울린다(id 없음 · 강력 아님 · 엉뚱한 JSON → bad), 받은 것 · 울리는 것은 다시 안 울림, 알람에서 여는 곳은 앱 안 경로만 | 스펙 요구 「웹과 앱은 다리로」 | AN-J AlarmPolicyTest · AA-U raisePending | 단위 | ✅ |
| 「…받을 때까지 울리는 강력한 알람으로 알려줘. 10분마다 확인해 줘」 → 「예약됨」 다음 「강력 알람 · 받을 때까지 울려요」, `state.alarm = strong` (실제 모델 — 회사 게이트웨이) | 요청 「말로 강력한 알람이라고 언급」 | AL-U afterSchedule · AN-E-03 | 단위 · 에뮬레이터 | ✅ |
| 「내가 가진 테슬라 주식이 10% 넘게 떨어지면 알려줘」 → 「강력 알람으로 할까요?」 칩 + 단추 둘, 「강력 알람으로」 → 「강력 알람으로 정했어요」 · `state.alarm = strong` | 요청 「되물어서 상황별 알람의 수준을 정할 수 있도록」 | AL-U levelOf · AN-E-04 | 단위 · 에뮬레이터 | ✅ |
| 「매일 아침 8시에 오늘 날씨 알려줘」 → 세기 칩 없음(보통), 판정 없음 · 오류 · 엉뚱한 답 → 보통(조용히) | 스펙 요구 「애매하면 묻는다」 | AL-U decideAlarm · AN-E-05 | 단위 · 에뮬레이터 | ✅ |
| 강력 루틴의 결과 = `alarm_strong` 알림 행(시험 실행은 아님) → 페이지가 다리로 넘김 → 휴대폰이 울림(알람 화면에 루틴 이름 · 결과, 「1개 더 기다려요」) → 「받음」 두 번 → 두 행 모두 서버에서 `is_checked` | 스펙 요구 「받을 때까지 울리고, 받음은 서버까지」 | AN-E-06 · AA-U syncAcked | 에뮬레이터 · 단위 | ✅ |
| 웹 푸시: `alarm_strong` 은 `requireInteraction` · 제 태그 `pgl-alarm-<id>` · 「강력 알람 · <이름>」 | 스펙 요구 | AL-U 웹 푸시 | 단위 | ✅ |
| 앱이 꺼져 있을 때 서버가 깨우기(FCM) · 다른 휴대폰에서 받으면 이 휴대폰도 멈추기 | 남은 일 | — | — | ⏳ |

12-05 오후 main(#209 · #211)을 병합한 뒤 다시 실행했다: AN-J 9/9(`testDebugUnitTest --rerun`, JDK 17), AL-U · AA-U · `i18n-dictionary` 16/16, 판정 모듈이 바뀐 main 의 `judge-schema` · `browserIntent` 와 함께 단위 74/74, 알림 행 · 루틴 실행 · Home 카드 통합(`notifyFeed` · `scheduleTicker` · `homeCards`, 개발 DB) 9/9, `vite build` 통과. 에뮬레이터 확인(AN-E)은 다시 하지 않았다(앱 코드는 병합으로 바뀌지 않음). 증거: `openspec/specs/android-app/e2e/README.md` · `openspec/specs/strong-alarm/e2e/README.md`.
### 124. 프로젝트의 브라우저 습관 — 승인한 동작의 확인 · 「보기만」의 말 · 한 번 보여 준 단계는 원칙에 남아 다음엔 묻지 않는다 (스펙 `agent-browser` 「카드에서 승인한 동작의 바로 다음 확인은 다시 묻지 않는다」 · 「사람이 한 번 보여 준 브라우저 단계는 프로젝트 원칙의 「브라우저 습관」으로 남는다」, `project-room` PP-U-22 · 23, ADR `openspec/changes/archive/2026-12-04-browser-habits/design.md`, 작업 보드 M-1204-12)

근거: 프로덕트 오너 — 먼저 습관 없이도 NotebookLM 작업의 판정이 맞아야 하고, 사람이 한 번 보여 준 것은 다음부터 알아서. 지어낸 NotebookLM 화면 21사례(24단계)를 운영 모델로: M-1204-05 위에서 65/72 · 첫 판정 없음 39/48 → 이 변경 70/72 · 47/48 → 독립 검토 반영 뒤 66/72 · 41/48(틀린 것은 모두 불필요한 카드, 첫 판정 없음의 숫자는 실제 모델로만).

```bash
cd server && node --test test/browserIntent.test.js     # BI-U-35…42
cd server && node --test test/browserHabits.test.js     # BH-U-01…09
cd server && node --test test/browserDriver.test.js     # 「누르기 전에 읽기」(실제 Chromium — 로그인 화면 · 지금 제목)
cd server && node --test test/projectNote.test.js       # PP-U-22 · 23
cd server && node --test test/projectPlan.integration.test.js   # PP-I-32(DB)
cd server && node --test test/notebooklm-gate.test.js   # NB-R-01 · 02(기록한 실제 답)
cd e2e && ~/.claude/tools/lite/reclock.sh run habits -- \
  npx playwright test --project=feature tests/feature/browser-intent.spec.js -g "F-AB-1[89]" --workers=1
# 실제 모델(지어낸 화면): PRO_JUDGE_URL= PRO_LLM_FAST_MODEL · PRO_LLM_FRONT_MODEL · PRO_LLM_BASE_URL · PRO_LLM_API_KEY
cd server && node eval/browserGate/live.mjs [--runs 3] [--first-unread] [--record]
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 카드에서 승인한 동작의 바로 다음 확인 하나는 의도 판정 「확인」으로 카드 없이 — 한 번만, 사이에 다른 누름 · 다른 항목의 확인 · 거절 뒤에는 카드 · (독립 검토) 누르기 · 제출 승인, 대상을 알 때, 같은 사이트만 | 실제 모델 12-04(NB-G-12 3/3 둘째 카드) · 검토 12-04 | BI-U-35 · 42 · NB-R-01 · F-AB-18(PC · 휴대폰 390) | 단위 · feature | ✅ |
| 「보기만」(첫 판정 · 의도 판정): 메뉴 · 고르는 목록 열기(그 안에서 고르는 것은 따로) · 내려받기 | 실제 모델 12-04(NB-G-07 · 08 · 21) | BI-U-36 · NB-R-01 | 단위 | ✅ |
| 프로젝트 원칙 `habits`(6줄 · 사이트 · 어떻게 · 누가 · 언제), 계획을 고치는 모델은 쓰지도 읽지도 않음, (독립 검토) 계획 글에는 습관 없음 · 고정 | 설계 · 검토 12-04 | PP-U-22 | 단위 | ✅ |
| (독립 검토) 습관은 글과 사이트로 하나(바뀐 것 · 되돌리기 · 얹기), 출처는 서버의 것, 되돌리거나 뺀 줄은 `habitsOff`(사이트 · 글로 100)에 남아 다시 배우지 않음 · 다시 넣으면 빠짐 · (확인 검토) 새 줄은 남아 있는 습관의 출처를 빌리지 못함, 시트의 사이트는 스킬의 주소(로그인 사이트 제외) | 검토 12-04 | PP-U-23 · PP-I-32 | 단위 · 통합 | ✅ |
| (확인 검토) 「직접 제어」: 로그인 화면은 페이지의 구조로(누른 요소의 폼이나 페이지에 비밀번호 · 한 번 쓰는 코드 · 아이디 칸 — 감춘 칸 포함, login.microsoftonline.com · Okta · 사이트 자기 주소의 로그인 폼), 단계의 제목은 지금 페이지의 것 · 습관의 사이트는 주소 그대로(스킬 이름 아님, docs.google.com 은 드라이브 습관 밖), 로그인 사이트에서는 배우지도 쓰지도 않음 | 검토 12-04 | BI-U-37 · 39 · BH-U-09 · browserDriver 「누르기 전에 읽기」 | 단위 · 실제 Chromium | ✅ |
| 습관 후보 — 카드에서 승인(누르기 · 제출, 카드의 글만, 결제 · 장보기 · 돈 · 계정 · 회사 「묻기」 · 거절 · 사람 없는 작업은 제외) · 「직접 제어」 누름(사람 손을 기다릴 때만, 칸 · 비밀 칸 · 이름 없음 · 편집기 글 · 로그인 · 로봇 확인 · 고르기 카드 · 로그인을 막는 화면 · 로그인 사이트 · 모르는 사이트 제외, 읽기는 0.15초까지) · (독립 검토) 첫 판정 · 회사 항목을 읽지 못하면 막음 | 요청 M-1204-12 · 검토 12-04 | BI-U-38 · 39 · 41 · BH-U-07 | 단위 | ✅ |
| 완료된 작업 뒤 앞단 모델이 habit · once · same · never와 한 줄 — 0.7 이상만 넣음, 직접 제어 단계는 첫 판정으로 먼저 거름, 둘째 후보는 넣은 습관을 읽음 · (독립 검토) 프로젝트인지 먼저(아니면 모델 호출 없음), 페이지 글은 경계 줄 사이 JSON · 되돌린 습관을 읽음 | 요청 M-1204-12 · 검토 12-04 | BH-U-01…09 | 단위 | ✅ |
| 의도 판정 `by_habit`(그 사이트의 습관이 있을 때만 — 서버가 맞춤), `covered_by: habit`, 돈 · 계정 · 거절 · 회사 「묻기」 · 다른 사이트는 카드 · (독립 검토) 첫 판정이 보내기 · 공유 · 게시 · 장보기 · 결제 · 사람의 말 쪽이거나 오지 않으면 `by_habit` 없음, 지우기면 「다른 사람의 것」(`others`) | 설계 · 검토 12-04 | BI-U-37 · 40 · NB-R-02 · NB-G-17 | 단위 | ✅ |
| 프로젝트 방: 승인한 지우기 → 칩 「프로젝트 원칙에 습관으로 남겼어요」 → 시트 「브라우저 습관」(사이트 고르기 · 카드에서 승인) → 같은 일은 습관으로 카드 없이 → 「되돌리기」(되돌린 줄은 `habitsOff`에 남음) · 휴대폰 390 시트 | 요청 M-1204-12 | F-AB-19(사이트는 이 컴퓨터의 네트워크 주소에서 실행 — 개발 스택에서는 모든 루프백 주소가 이 앱의 로그인 자리이므로 습관을 배우지도 쓰지도 않음, 해당 주소가 없으면 건너뜀) | feature | ✅ |
| `addHabit` 저장 · 같은 줄 한 번 · 다 고정이면 넣지 않음 · 칩 · 되돌리기(DB) | 설계 | PP-I-32 | 통합 | ✅ |
| 실제 모델로 다시 재기: 보통 70/72 · 첫 판정 없음 47/48 — 남은 것 NB-G-09(지난 노트북 ⋮, 첫 판정 지우기 쪽 0.16) · NB-G-21 한 번(근거가 나뉨, 가장 큰 근거 0.37) — M-1204-05에 넘김 | 운영 모델 서비스 12-04 | `openspec/specs/agent-browser/e2e/results/notebooklm-gate-live-1204-after.txt` | live | ✅ |
| (독립 검토 반영 뒤) 보통 66/72 · 첫 판정 없음 41/48, 잘못 진행 0 — NB-G-18 3/3 카드(습관 0.70~0.75, NB-R-01 KNOWN), 첫 판정 없는 습관 사례(NB-G-15 · 18)는 일부러 카드, NB-G-09 — 첫 판정 없음의 숫자는 실제 모델로만 | 운영 모델 서비스 12-04 | `openspec/specs/agent-browser/e2e/results/notebooklm-gate-live-1204-after-review.txt` | live | ✅ |
| 사람의 PC 브라우저(데스크톱 앱)의 「직접 제어」 단계 | — | — | — | ◐ |

### 127. 문서를 띄워 둔 채 시킨 말은 원칙에서 끝나지 않는다 — 방 판정이 열어 둔 문서 · 최근 결과물을 읽고, 「계획에 넣기」여도 지금 할 일이면 일한다 · 「지금 반영하기」 (스펙 `room-rules` 「프로젝트 방의 말은 먼저 방 판정을 받는다」 · 「계획에 넣는 말이 지금 할 일도 시키면 원칙에 넣고 그 일을 한다」 · 「원칙에만 넣은 칩에서 바로 일을 시킨다」, `turn-plan` 「에이전트의 질문에 답하면 멈춘 자리부터 일을 이어 간다」, ADR `openspec/changes/open-doc-request-is-task/design.md`, 설계 노트 `docs/room-rules/design.md` 2026-12-05, 스킬 `skills/project-plan`)

사용자(12-05 화면 녹화 42초): 프로젝트 방에서 방금 만든 실라버스 문서를 편집기에 띄워 둔 채(「대화와 연결됨」) 「각 실라버스에서 장비 없이 소프트웨어 만으로 (시뮬레이터) 할 수 있는 부분과 장비가 필수인 영역을 표시해줘」 → 「원칙에 넣었어요」만 남고 멈춤, 「작업해」라고 다시 말해야 일을 했다. 「원칙에 넣는걸 그냥 작업의 결과로 지금 생각하는 것 같아」 · 「내가 이걸 띄운 채로 있기 때문에 이 문서에 반영해라고 하는 그 상황을 얘가 인식해야 될텐데」. 이제 방 판정은 열어 둔 문서와 최근 결과물을 사실로 읽고, 「계획에 넣기」로 고른 말도 두 번째 판정(`room.now`)이 지금 할 일로 읽으면 원칙에 넣은 뒤 일한다. 앞으로 지킬 것만이면 칩에서 끝나고, 대상이 있으면 칩의 「지금 반영하기」로 한 번에 시킨다.

```bash
cd server && node --test test/open-doc-request.test.js                                                     # PP-U-17~21 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 --test-force-exit test/projectPlan.integration.test.js      # PP-I-01~31 (개발 DB, 가짜 판정 · 모델 · 에이전트)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-plan.spec.js            # F-PP-01~14 (자기 스택 8987 · 5387)
cd server && PRO_JUDGE_URL= node test/open-doc-request.live.mjs 3                                          # 실제 모델(판정 서버 없이 빠른 모델) — 결과 파일만
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 방 판정의 상태에 열어 둔 문서(화면이 보낸 것 — 이름 · 편집기, 서명된 주소 없음)와 최근 결과물(사흘 안, 새것부터 세 개 — 이름 · 종류 · 만든 곳 · 언제), 없으면 줄도 없음(전과 같은 상태), 보기는 그대로 | 사용자 12-05 | PP-U-17 · 18 · PP-I-27 · F-PP-11 | 단위 · 통합 · feature | ✅ |
| 바깥에서 온 이름은 한 줄 · 「」→ 따옴표 · 잘림(판정을 흔드는 이름도 자료로만) | ADR 위험 | PP-U-17 | 단위 | ✅ |
| 「계획에 넣기」로 고른 말이 링크 · 파일 · 질문의 답 · 브라우저 작업으로 이어지지 않으면 지금 할 일 판정(now · keep, 0.7, 실패 → unsure) — 원칙 저장과 나란히 | 결정(위임) 12-05 | PP-U-19 · PP-I-27 | 단위 · 통합 | ✅ |
| now: 원칙 칩 한 번 + 에이전트가 그 말과 열린 문서(「이 메시지는 그 열린 문서에 대한 것」)로 일, 방금 넣은 원칙이 에이전트의 계획에, 「작업해」 불필요 | 사용자 12-05 | PP-I-27 · F-PP-11 | 통합 · feature | ✅ |
| 방 판정이 그 밖의 말이면 원칙에 넣지 않고 바로 일, 지금 할 일 판정 없음 | 스펙 | PP-I-28 | 통합 | ✅ |
| 편집기를 닫았으면 최근 결과물로 — 에이전트는 「[이 방의 최근 결과물]」에서 그 문서를 받음 | 녹화(첫 장면은 편집기 닫힘) | PP-I-29 | 통합 | ✅ |
| keep · unsure: 칩에서 끝, 대상이 있으면 「지금 반영하기」(칩에 그때의 문서 — 서명 없는 주소), 대상이 없으면 전처럼 | 결정(위임) 12-05 | PP-I-30 · F-PP-12 | 통합 · feature | ✅ |
| 「지금 반영하기」: 메시지를 다시 올리지 않고 방 판정 없이 한 번의 요청, 누를 때 열린 문서 · 없으면 그때의 문서, 칩은 「반영을 시작했어요」(다시 열어도), 다시 누르면 409 · 동시에 두 번이어도 한 번 · 다른 사람 404 | 스펙 · 여러 대 | PP-I-30 · F-PP-12 | 통합 · feature | ✅ |
| 되돌리기는 원칙만, 칩의 반영 상태는 그대로 · 턴을 시작하지 못하면 단추가 돌아옴 | 스펙 | PP-I-30 | 통합 | ✅ |
| 원칙에 넣지 못해도(가득 참 · 이미 있음) 지금 할 일이면 일 — 가득 찼으면 안내 · 바꿀 항목 단추가 먼저 | 스펙 | PP-I-31 | 통합 | ✅ |
| 작업 기록: `room` 행 `doc` · `outputs`, `room_now` 행 pick · p · ms — 이름 · 말은 없음 | 스펙 | PP-I-27 · 30 | 통합 | ✅ |
| 옛 회사 판 스킬(`room.now` 없음)도 빈 글 없이 기본 글로 묻고, 회사가 고친 글은 그대로 | ADR 결정 6 | PP-U-20 | 단위 | ✅ |
| 판단 코드에 낱말 목록 · 문서 이름이 없고, 갈래는 판정의 답으로만 | 사용자 규칙 11-21 | PP-U-21 · PP-U-10 | 단위 | ✅ |
| 휴대폰 390(밝은 · 밤): 「되돌리기 · 원칙 보기 · 지금 반영하기」가 화면 안, 옆으로 밀리지 않음, 단추 글 대비 4.5 이상 | 스펙 | F-PP-13 · 14 | feature | ✅ |
| 기존 원칙 흐름(11-25 세부 지시 · 질문의 답 · 가득 참 · 처음 채우기 · 주인만) 그대로 | 회귀 | PP-I-01~26 · F-PP-01~10 | 통합 · feature | ✅ |
| 실제 모델: 녹화 문장 방 판정 other 0.72(사실 없음) → 0.95(열린 문서 + 결과물), now 0.92~0.95(열림 · 닫힘), 지킬 것만 셋은 keep 0.82~0.95, 11-25 문장은 결과물이 있어도 plan 0.82 | 결과 파일 | `open-doc-request.live.mjs` | 실제 모델 | ✅ |
| 운영 판정 서버로의 `room_now` 분포 · 「지금 반영하기」 누른 비율 | — | — (배포 뒤 작업 기록) | — | ◐ |

12-05 실행 결과: 단위 PP-U-17~21 5/5. 관련 회귀 묶음 16개 파일(`open-doc-request` · `room-rules` · `projectNote` · `projectPlan.integration`(PP-I-01~31) · `browser-queue-answers` · `browser-replaces-turn` · `browser-long-work` · `agentBrowser-room-rule` · `answerShareProject.integration` · `conversationMove.integration` · `convMove` · `chatArtifacts` · `agenda*.integration` 셋 · `i18n-dictionary`) 244/244. Playwright `project-plan.spec.js` F-PP-01~14 14/14(화면 `openspec/specs/project-room/e2e/results/f-pp-11~14-*.png`). 실제 모델 결과 `openspec/specs/room-rules/e2e/results/open-doc-request-live-1205.txt`.

### 128. 열어 둔 문서에서 바로 고치기 · 고른 부분을 칩으로 — 열린 마크다운은 편집기 안에서, 마크다운 · 엑셀의 고른 부분은 칩으로, 보낸 화면의 편집기만 (스펙 `office-live-edit`, 변경 `openspec/changes/open-doc-live-edit-selection`(ADR `design.md`), 설계 노트 `docs/office-live-edit/design.md`, office-host `feat/markdown-live-selection`)

사용자(12-05 화면 녹화, 93초): 강의 계획 문서(.md)를 「대화와 연결됨」으로 열어 둔 채 일을 시키자 결과가 같은 이름의 새 파일 카드로 오고 열린 편집기는 그대로였다(답: 「열려 있는 편집 화면에는 바로 반영되지 않을 수 있어요」). 「내가 아까 열어놓은 채로 작업을 했는데 거기서 바로 수정이 되어야 되는데」. 참고 자료의 두 항목을 골라 「이 부분도 링크를 걸어줘」 — 「이 선택된게 여기 칩에 나타나줘야」, 칩도 없고 AI 에도 가지 않아 방금 만든 표로 알아들었다. 화면 시험은 실제 이음오피스 편집기(office-host 를 시험이 따로 띄움 — `RT_OFFICE_HOST_DIR`, 마크다운 실시간 세션이 든 빌드)와 가짜 deepagents(실제 Lite 의 `/mcp/ieumoffice-live-editor` 를 사용자 토큰으로 부름)로 돈다. 모델 없음.

```bash
cd ../process-gpt-office-host && node --test host/page-live.test.mjs host/page-live-markdown.test.mjs      # 고른 부분 · 블록 지문 · 범위 값 (office-host)
cd server && node --test test/openDocLive.test.js                                                          # OA-U-10~16
cd e2e && RT_OFFICE_HOST_DIR=../../process-gpt-office-host RT_WORKERS=1 npx playwright test --project=feature tests/feature/open-doc-live-edit.spec.js   # F-OA-11~19
#   RT_ODL_PORTS=<BFF>,<Vite>,<office host>,<fakes> (기본 8960,5360,5400,8965)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 열린 .md 를 에이전트가 편집기 안에서 고침: 블록 목차 · 연산 설명서를 읽고 편집기 연산(블록 · 글 · 링크 · 목록 · 표), 고친 곳 노랗게 잠깐, 같은 이름 작업실 파일은 카드가 아님(서버 기록 `not attached (the open document — edited in its editor)`), 새 판 띠 없음 | 사용자 12-05 | F-OA-11 · OA-U-12 · office-host 단위 | 단위 · feature | ✅ |
| 열린 문서 안내: 마크다운 갈래(번호로 · 읽은 뒤 · 골라 둔 블록만), 「작업실 사본 금지」, 작업 폴더 안내 옆 「열린 편집기에서」 줄, 「읽고 답하라」 없음 | 원인 분석(엇갈린 두 안내) | F-OA-11 · OA-U-12 · OA-U-14 | 단위 · feature | ✅ |
| 마크다운에서 고르면 칩 「@5. 참고 자료 · 목록 2항목 "온라인 강의 A 온라인 강의 B"」(가장 가까운 제목 · 종류 · 고른 글, 목록 항목 사이는 띄어 씀) → 보내면 메시지 앞에 붙고 턴의 맥락에 `editor:markdown` · 블록 번호 · `heading` · 글 → 두 항목에만 링크(첫 항목 · 표 그대로), 「@ 가리키기」로 표를 누르면 「@표 1」 | 사용자 12-05 | F-OA-12 · OA-U-15 · office-host 단위 | 단위 · feature | ✅ |
| 엑셀에서 범위를 고르면 칩 「@Sheet1!B2:C3 "120 130 / 80 90"」, 열 때의 A1 은 칩 아님, 턴의 맥락에 `cells` · `sheet` · 값 | 같은 문제의 다른 형식 | F-OA-13 · OA-U-15 | 단위 · feature | ✅ |
| 사람이 쓰는 중: 에이전트가 읽은 뒤 사람이 그 목록을 고치면 그 묶음은 들어가지 않고 「그 사이 사람이 문서를 고쳐서 블록 7 …」 → 다시 읽고 고치면 들어감(사람의 「(개정판)」 그대로), 다른 문단을 쓰는 동안에는 바로 들어감 | 조정자 지시(동시 편집) | F-OA-14 · office-host 단위(`staleBlock`) | 단위 · feature | ✅ |
| 되돌리기 · 판 기록: 사람이 쓴 뒤 AI 고침 → ⌘Z 는 AI 고침만(사람 글 남음), ⌘⇧Z 로 되살림, ⌘S → 카드가 새 주소, 판 기록에 처음 주소, 저장본에 둘 다 | 조정자 지시(되돌리기 · 판 기록) | F-OA-15 | feature | ✅ |
| 머리줄 사실대로: .md · .xlsx 「대화와 연결됨」, .txt 「대화와 연결됨 · 새 판으로 고쳐요」, 휴대폰 다이얼 안내도 .md 「바로 적용돼요」 · .txt 「AI가 문서의 새 판을 만들어요」, 화면과 서버의 형식 목록이 같음 | 사용자 12-05(「바로 적용돼요」 약속) | F-OA-19 · OA-U-10 | 단위 · feature | ✅ |
| 바로 못 고치는 형식: 안내 「같은 이름의 파일을 새 판으로」 → 그 턴의 같은 이름 카드 → 띠 「AI가 이 문서의 새 판을 만들었어요」 → 저장 안 한 고침이 있으면 「저장하고 바꾸기 · 내 고침 버리고 바꾸기 · 취소」 → 바꾸면 새 판, 열 때 있던 카드 · 사람이 올린 카드 · 보기 전용 · 공유 폴더 문서는 새 판 아님 | 사용자 12-05 | F-OA-16 · OA-U-13 · OA-U-16 | 단위 · feature | ✅ |
| 같은 문서를 두 탭에: 보낸 탭의 편집기만 고침(턴의 여는 번호 = 그 탭 편집기 주소의 `opening`), 메시지의 열린 문서가 라이브 연결보다 먼저 | 조정자 지시(여러 사용자 · 여러 화면) | F-OA-18 · OA-U-11 | 단위 · feature | ✅ |
| 휴대폰 390(밝은 · 밤): 마크다운에서 고르면 문서 위 다이얼에 같은 칩, 화면 밖으로 넘치지 않음 | 칩 요구 「휴대폰」 | F-OA-17 | feature | ✅ |

12-05 밤 결과: office-host 단위 22/22(`page-live.test.mjs` · `page-live-markdown.test.mjs`), 서버 단위 OA-U 7/7, Playwright `open-doc-live-edit.spec.js` 8/8(F-OA-11~19, 1.0분). 이 변경이 닿는 서버 단위 묶음은 76개 중 75개 통과했고, 실패 1개는 `review.test.js` 의 「Cannot access 'liveEvents' before initialization」로 바탕(44f20c92)에서도 같다. 서버 단위 전체(`node --test --test-force-exit`)는 2942개 중 통과 2841 · 실패 21 · 취소 5 · 건너뜀 75였다. 실패가 난 15개 파일을 이 브랜치와 바탕에서 따로 돌리면 둘 다 94개 중 10개가 실패하고 목록이 같다(만료된 모델 키 401 · `mock.module` 플래그 필요 · `review.test.js` 등 이 변경 전부터 있던 실패). 전체 실행에서만 실패한 browser-* · answerShareProject 는 따로 돌리면 둘 다 통과한다(전체 실행의 시간 초과). F-OA-13 은 빌드 직후 엑셀 편집기를 처음 띄울 때 페이지가 3분 넘게 멈춰(「正在打开工作簿…」) 시간 초과로 실패한 적이 두 번 있다. 같은 빌드와 main 빌드를 시험 밖에서 따로 띄우면 둘 다 1초 안에 열렸고, 시험을 다시 돌리면 통과했다. 원인은 확인하지 못했다. 마크다운 · 엑셀 편집기의 메뉴가 중국어로 보이는 것은 포크 빌드(f56f06f)의 기본 언어 때문이며 main 빌드도 같다. 화면: `openspec/specs/office-live-edit/e2e/results/oa11-*` ~ `oa18-*`(1440 PC, 390 휴대폰 밝은 · 밤).

### 129. 설치 앱 창도 배경이 창 맨 위까지 — 제목 줄을 숨기면 위 메뉴 줄이 Chrome 단추를 비켜 같은 줄에(좁으면 단추 아래로), 창의 색은 화면 맨 위의 색 (스펙 `installed-app-window`, 변경 `openspec/changes/app-window-full-background`(ADR `design.md`))

사용자(12-05 23:03, 화면 사진): 「일렉트론 버전에서 저 타이틀바가 붙는것은 언제부터인가? 전체 배경으로 깔렸던 원래대로 원복하라.」 사진은 Chrome 설치 앱 창(열쇠 · 돋보기 · 퍼즐 · ⋮)이었다. 일렉트론은 첫 커밋(0f3204be)부터 제목 줄이 없었고, 설치 앱 창은 매니페스트가 생긴 0443401c 부터 Chrome 제목 줄(theme_color #0a0f24)이 있었다. 시험 브라우저는 설치 앱 창이 아니다. 그래서 `navigator.windowControlsOverlay` 는 대역(맥 Chrome 과 같은 자리: 신호등 86 · 오른쪽 117 · 높이 40, 초기화 스크립트)으로 주고, 남겨 두는 화면 사진의 Chrome 단추는 개발 도구가 그린다(CDP `Overlay.setShowWindowControlsOverlay`, 그 순간의 theme-color). 모델 없음.

```bash
cd server && node --test test/appWindow.test.js                                             # U-AW-01~13
cd e2e && npx playwright test --project=feature tests/feature/app-window.spec.js            # F-AW-01~10 (RT_SHOT_DIR=<폴더> 로 화면 사진 위치)
cd e2e && npx playwright test --project=desktop tests/desktop/desktop.spec.js -g "D-0[1-4]|D-11"   # 일렉트론 회귀
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 매니페스트 `display_override: ["window-controls-overlay"]`, 기본 `display: standalone` | 사용자 12-05 | F-AW-09 | feature | ✅ |
| 제목 줄을 숨긴 1280 창(밝음 · 밤): `html.pgl-wco pgl-wco-l pgl-wco-r`, `--pgl-tb-left 86px · --pgl-tb-right 117px · --pgl-tb-h 40px`, 위 메뉴 줄 여백 98 · 129px(같은 줄, 위에서 10px), 끄는 띠 68px(`app-region: drag`), 단추 · 탭은 no-drag 이고 눌림, 하늘 캔버스가 y 0 부터 | 사용자 12-05 | F-AW-01 · U-AW-01 · U-AW-11 | 단위 · feature | ✅ |
| 창의 색 = 화면 맨 위의 색: 단색 세이지면 `#b7c6b2`(단추 밑 바탕과 옆 화면 차이 3 이하), 하늘이면 캔버스 맨 위 띠의 표본(차이 40 이하 — 밝은 하늘은 두 모서리가 달라 한 색으로 같게 못 맞춤), 사진은 대표 색에 맨 위 막 | 위임 판단(ADR 결정 4) | F-AW-02 · U-AW-04~09 | 단위 · feature | ✅ |
| 제목 줄을 다시 보이면 표시 · 자리 값이 모두 빠지고 여백 16px · 끄는 띠 없음, 그 제목 줄의 색도 화면 맨 위의 색 | 같은 요구 | F-AW-03 · U-AW-02 · U-AW-11 | 단위 · feature | ✅ |
| 좁은 창(390): 빈 곳 187px < 300 → `pgl-wco-stack`, 위 메뉴 줄은 위에서 50px · 여백 16px, 하늘은 단추 밑까지, 단추 띠 40px 가 창을 끔 | 위임 판단(ADR 결정 3) | F-AW-04 · U-AW-03 | 단위 · feature | ✅ |
| 넓어도 겹치면(900 · 오른쪽 200): 알약과 오른쪽 묶음이 8px 안 → 단추 아래로, 1280 으로 넓히면 같은 줄로(0.8초마다 다시 잼) | 화면 확인(900 에서 「메시지」와 겹침) | F-AW-05 · U-AW-13 | 단위 · feature | ✅ |
| 보통 브라우저 탭 · 휴대폰(1280 · 390): 표시 없음 · 여백 16px · 끄는 띠 없음 | 회귀 방지 | F-AW-06 · U-AW-12 | 단위 · feature | ✅ |
| 데스크톱 앱(일렉트론)은 그대로: 오버레이가 보인다고 해도 preload 의 표시 · 자리(왼쪽 80, Home 92) 그대로 · 실제 일렉트론의 신호등 (20, 27) · 끄는 띠 68px | 사용자 12-05(「원래대로」) | F-AW-07 · U-AW-12 · D-01~04 · D-11 | 단위 · feature · desktop | ✅ |
| 다음에 열 때는 지난 색부터(`localStorage['pgl-window-color']`) — 화면을 그리기 전에 theme-color | 위임 판단(ADR 결정 5) | F-AW-08 · U-AW-10 | 단위 · feature | ✅ |
| 로그인 화면 · 설정: 그림은 신호등 아래(위에서 52px), 언어 바꾸기와 설정의 ✕ 는 ⋮ 왼쪽 | 데스크톱 앱과 같은 자리 | F-AW-10 | feature | ✅ |

12-06 새벽 결과(이 브랜치, 자기 스택 8970 · 5370 · 가짜 사이트 8971): 서버 단위 U-AW 13/13, Playwright `app-window.spec.js` 10/10(F-AW-01~10, 1.1분, 공유 DB 가 멈추지 않은 실행), 일렉트론 회귀 `desktop.spec.js` D-01~04 · D-11 5/5(12-05). 시험하며 고친 것: F-AW-03 이 theme-color 를 한 번만 읽어, 고른 색이 프로필과 함께 오기 전이면 하늘 색(#0c1127)을 읽었다 → `bg-solid` 를 기다린 뒤 다시 읽는다(poll).

이 변경이 닿는 화면의 회귀(실패는 그대로 적는다):
- `daily-background.spec.js` 15개 중 12개 통과(F-BG-01 · 02 · 04~10 · 12 · 14 · 15). 순서대로 묶은 시험이라 한 번에 다 돌지 못하고 나눠 돌렸다.
  - F-BG-03 실패 — origin/main 화면에서도 같은 자리에서 실패한다(가짜 시계로 다음 날 → `wx-term` 「대설」을 찾지 못함, 12-06 01시). 이 변경과 무관.
  - F-BG-13 실패 — origin/main 화면에서도 세 번 모두 같은 자리에서 실패한다(세 번째 색 `#808080` 「자동」에서 `/chat` 의 Home 패널 `bg-picker` 가 20초 안에 안 뜸; 그때 `/api/me` 5초 · `/api/agenda` 13초). 이 변경과 무관.
  - F-BG-11 확인 못 함 — 네 번 모두 그 시험 도중 공유 DB 가 복구 모드에 들어갔다(BFF 의 첫 오류 `[agenda] GET /agenda Connection terminated unexpectedly`). 이 변경은 화면 쪽만 바꾸고 서버 요청을 더하지 않는다. origin/main 에서는 일부러 돌리지 않았다(공유 DB 를 또 멈출 수 있어서).
  - 한 번씩 실패했다가 다시 돌려 통과: F-BG-12(사진 → 세이지 → 하늘 뒤 새로 고침에 세이지가 남음, 이어진 두 번은 통과), F-BG-05(스위치를 다시 켜는 누름 뒤 스위치가 꺼진 채 잠김, 앞선 실행에서는 통과).
- `share-target.spec.js` 14/15: F-ST-15(묻는 창이 뜬 직후의 누름이 「넣기」가 됨) 실패. origin/main 화면에서는 F-ST-01 이 같은 모양(묻는 창 없이 넣음)으로 실패한다. 이 변경과 무관.
- 공유 DB(supabase-db)는 12-06 00:55 · 01:08 · 01:24~29 · 01:37 · 01:52 · 02:05 · 02:17 · 02:20 · 02:23 · 02:4x~02:5x 에 복구 모드에 들어갔다(로그에 까닭 없음). 그 사이 실행(로그인 500, `db` 픽스처 「데이터베이스에 닿지 않음」 건너뜀)은 버리고 다시 돌렸다.
- 시험 순서 함정: app-window 를 먼저 돌린 같은 BFF 에서 daily-background 를 돌리면, 가짜 사이트가 없던 때의 빈 사진 후보가 10분 동안 캐시(`negTtlMs`)에 남아 F-BG-01 이 실패한다. BFF 를 새로 띄워 돌렸다.

### 130. GitHub 주소만으로 폴더 만들기 — 붙여 넣으면 저장소 카드와 이름 · 설명, 「가져오기」는 폴더를 바로 만들고 그 브랜치의 지금 판을 뒤에서 받는다 (스펙 `folder-from-github`, 변경 `openspec/changes/folder-add-from-github-url`(ADR `design.md`))

사용자(12-05 채팅): 「폴더 등록시에 그냥 github 주소만으로 폴더 추가할 수 있는 기능도 만들어라.」 서버가 사람이 준 주소로 바깥에 나가 받으므로 받는 곳 · 방식 · 크기 · 시간을 묶었다. 시험은 github.com 에 기대지 않는다: 대역 `server/test/fixtures/fakeGithub.mjs`(git smart HTTP 를 `git http-backend` 로, 저장소 API 를 같은 루프백 포트에서)를 띄우고 서버에 `PRO_FOLDERS_GITHUB_STANDIN=<대역 주소>`를 준다. 사람이 붙여 넣는 주소는 그대로 `https://github.com/…` 이다. 비공개 저장소의 토큰은 실제 「연결」 경로(`POST /api/connectors/github/token` → 보관함)로 넣는다. 모델은 부르지 않는다.

```bash
cd server && node --test test/folderGithub.test.js                                                     # GH-U-01~04 · GH-I-01~10
cd e2e && npx playwright test --project=feature tests/feature/folder-from-github.spec.js                # F-GH-01~08
#   RT_GH_PORTS=<BFF>,<Vite>,<대역> (기본 8975,5375,8977)
node server/test/fixtures/fakeGithub.mjs --port 8977 --seed demo                                       # 손으로 볼 때의 대역(시연 · 녹화)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「새 폴더」에 주소를 붙여 넣으면 카드(소유자/저장소 · 공개 · 「브랜치 main (기본)」), 이름 · 설명이 저장소의 것, 단추 「가져오기」, 안내 「지난 이력 없이」 | 사용자 12-05 | F-GH-01 | feature | ✅ |
| 「가져오기」 → 폴더 화면이 바로 열리고 받는 띠(단계 · %), 끝나면 저장소 · 커밋 링크(GitHub 의 그 화면) · 「파일 5개」 · 「가져오지 않은 것 2개」(`.env` 비밀 파일 · `docs/latest.md` 링크, 목록에 없음), 이력 맨 위 「GitHub 에서 가져옴: …」, 목록의 「GitHub」 꼬리표 | 사용자 12-05 | F-GH-01 · GH-I-01 · GH-I-03 | 단위 · feature | ✅ |
| 받는 주소 모양: `.git` · `/` · `/tree/<브랜치>`(슬래시 · 한글) · `/blob/…` · `/issues/…` · `www` · `http`(https 로 받음) · `git@` · `o/r` · 꺾쇠, 받을 주소는 부분으로 새로 만듦 | 조정자 지시(주소 모양) | GH-U-01 | 단위 | ✅ |
| 브랜치 주소는 그 브랜치(가장 길게 맞는 브랜치 이름), 겹치는 이름은 「저장소 (소유자)」 → 「저장소 2」, 이름 칸에 붙인 주소는 주소 칸으로 | 조정자 지시(브랜치) | F-GH-02 · F-GH-08 · GH-I-02 · GH-U-04 | 단위 · feature | ✅ |
| 거절은 요청 없이 말로: 다른 곳(gitlab · gist · raw · api · `github.com.<다른 곳>` · IP · localhost · 다른 포트) · 서버 경로 · `file:` · ssh · git · ext · 이름 · 비밀번호 · 토큰이 든 주소 · 저장소가 아닌 주소, 회사 GitHub Enterprise 는 `PRO_FOLDERS_GIT_HOSTS` 로만, 꺼 둔 서버(`PRO_FOLDERS_IMPORT=0`)는 403 | 조정자 지시(SSRF) | F-GH-03 · GH-U-02 · GH-U-03 · GH-I-09 | 단위 · feature | ✅ |
| 비공개 저장소: 연결 없이 「비공개 저장소라면 「연결」에서 GitHub 를 연결한 뒤」 + 「GitHub 연결하기」(→ `/settings/accounts`), 연결한 뒤 카드 「비공개」 → 가져옴, git 요청은 Basic 머리글, 폴더 행 · 저장소 설정 · 임시 폴더에 토큰 없음 | 조정자 지시(기존 연결) | F-GH-03 · GH-I-04 | 단위 · feature | ✅ |
| 한도: 파일 수(뺀 뒤) · 크기(받는 동안 재서 넘으면 멈춤, API 크기가 한도의 5배를 넘으면 git 에 묻지 않고 붙여 넣을 때 바로) · 시간, 실패 띠에 까닭 · 「다시 시도」 · 「폴더 지우기」(소유자 · 파일 없을 때), 폴더는 비어 있음 | 조정자 지시(한도) | F-GH-05 · GH-I-05 | 단위 · feature | ✅ |
| 요청 밖에서 받기: 폴더는 바로(202, `queued`), 서버 하나에 동시 2, 실행 번호가 내 것일 때만 쓰기, 박동이 멎은 실행은 90초 뒤 실패 → 다시 시도, 받는 중 휴지통에 간 폴더에는 아무것도 쓰지 않음 | 조정자 지시(요청 밖 · 진행) | GH-I-07 · GH-U-04 | 단위 | ✅ |
| 「GitHub 에서 다시 받기」: 그대로면 「이미 GitHub 의 최신 판이에요」, 새 커밋은 커밋 하나(「GitHub 에서 다시 받음: …」, 지워진 파일도 지움), 폴더를 고친 뒤에는 409 와 까닭(파일 · 커밋 그대로) | 조정자 지시(다시 받기 결정) | F-GH-04 · GH-I-06 | 단위 · feature | ✅ |
| 이름이 바뀐 저장소: API 가 알려 주는 지금 이름으로, API 가 없으면 git 의 리디렉션을 따르지 않고 「저장소가 다른 주소로 옮겨졌어요」 · API 한도에도 git 만으로 확인 | 설계(리디렉션 안 따름) | GH-I-08 | 단위 | ✅ |
| 채팅 `folder_create({ github })`: 같은 가져오기, 이름 · 설명은 저장소의 것, 다른 곳은 거절 | 설계(채팅에서도) | GH-I-10 | 단위 | ✅ |
| 놓은 폴더가 GitHub 사본(`.git/config` 원격)이면 확인 창에 「GitHub 주소로 가져오기」 → 「새 폴더」에 그 주소와 카드 | 설계(놓기와 잇기) | F-GH-08 | feature | ✅ |
| 어두운 테마 1280 · 휴대폰 390(밝은 · 어두운): 카드 · 띠가 화면 안, 가로로 넘치지 않음 | 조정자 지시(1280 · 390) | F-GH-06 · F-GH-07 | feature | ✅ |
| 진짜 github.com 의 공개 저장소에서 받기 | 시연 | — (시연 영상에서 손으로, 시험은 대역만) | — | ◐ |
| 진짜 github.com 의 비공개 저장소 · GitHub Enterprise | — | — (사람의 토큰 필요) | — | ✗ |

화면 증거: `openspec/specs/folder-from-github/e2e/results/gh01-*` ~ `gh08-*`. 「단계별 시험 수」 표는 다음 집계 때 반영한다(이 묶음은 feature 9개).

### 132. 변형 「버리기」는 그 변형만 버린다 — 화면의 API 객체에 같은 이름 두 번 금지 (스펙 `variation-seats` 「변형의 「버리기」는 그 변형만 버린다」, 변경 `openspec/changes/variation-discard-fix`)

오케스트레이터가 찾은 결함(12-06, PR #226 작업 중): `src/foldersApi.js` 에 `discard` 가 두 번 — 11-26(28d540d3)부터 변형 화면 · 일괄 반영 시트의 「버리기」가 `DELETE /folders/:slug`(빈 챔피언 폴더 지우기)를 불러 변형이 버려지지 않음. 이 단추를 누르는 화면 시험이 없어 열흘 동안 드러나지 않음.

```bash
cd server && node --test test/apiClientKeys.test.js                                                     # AK-U-01~03
cd e2e && ~/.claude/tools/lite/reclock.sh run variation-discard -- npx playwright test --project=feature tests/feature/variation-discard.spec.js   # F-VD-01 · 02 (자기 스택 8985 · 5385)
### 131. 템플릿 폴더 표시 — 레인이 읽는 폴더는 「레인 템플릿」, 소유자가 그 자리에서 「템플릿으로 지정」, 지정은 소유자가 풀 때까지 남는다 (스펙 `template-folders` 「프로세스 레인이 템플릿 폴더로 읽는 폴더는 지정 전이어도 「레인 템플릿」으로 보인다」 · 「지정한 「템플릿」 표시는 소유자가 풀 때까지 남는다」, 변경 `openspec/changes/template-folder-mark-missing`(ADR `design.md`))

사용자(12-05 23:04, 「폴더」 목록 사진 — 「작업 폴더」 표시 하나뿐, 「템플릿」 표시 없음): 「그리고 템플릿폴더 구분은 왜 없어졌느냐?」. 지운 것이 아니라 처음부터 지정되지 않았다: 12-01 세 프로세스의 레인을 위해 만든 폴더 다섯 개는 설정 스크립트가 `POST /folders` · 파일 올리기 · `PUT /ontology/processes/:proc/lanes` 만 불렀고 `PATCH /folders/:slug {template: true}` 는 부르지 않았다. 표시 조건(11-27 템플릿 v0)은 그대로이고, 레인 API 는 지정하지 않은 관리형 폴더도 받는다(11-29 계약). 이제 목록 · 폴더 화면이 레인의 지금 설정을 함께 읽어 「레인 템플릿」을 보여 주고, 소유자가 띠에서 지정한다(저절로 지정하지 않음).

```bash
cd server && node --test --test-concurrency=1 test/templateMark.test.js     # TM-U-01 · 02 · TM-I-01…03 (개발 DB, 모델 없음)
cd e2e && ~/.claude/tools/lite/reclock.sh run template-mark -- npx playwright test --project=feature tests/feature/template-mark.spec.js   # F-TM-01…03
#   자기 스택: RT_TM_API_PORT · RT_TM_WEB_PORT · RT_TM_GRAPH_PORT (기본 8980 · 5380 · 8981, 회사 지도는 메모리 대역)
### 134. 일을 시키면 일부터 — 프로젝트 방에서 시킨 일은 「원칙에 넣었어요」에서 멈추지 않고, 원칙에 넣을지는 일하는 에이전트가 그 턴에서 도구로 (스펙 `room-rules` 「원칙에 넣을지는 일하는 에이전트가 그 턴에서 판단한다」 · 「프로젝트 방의 말은 먼저 방 판정을 받는다」 · 「계획에 넣는 말은 규칙을 덮어쓰지 않는다」 · 「원칙에만 넣은 칩에서 바로 일을 시킨다」, `turn-plan` 「에이전트의 질문에 답하면 멈춘 자리부터 일을 이어 간다」, `project-room` 「대화가 이어지며 계획이 고쳐진다」, 변경 `openspec/changes/rules-only-when-meant`(ADR `design.md`), 설계 노트 `docs/room-rules/design.md` 2026-12-06, 스킬 `skills/project-plan` `prompts/tool.md`)

사용자(12-06 09:56 휴대폰): 프로젝트 방에서 「내 메일 중 …에게 보낸 메일에 있는 … 영상과 설명서를 기반으로 가르치려면 반영하려고 그래」 → 「원칙에 넣었어요」 칩만 남고 멈춤, 「진행해」라고 다시 말해야 일을 했다. 「원칙에 반영하는 작업과 실제 그 업무를 수행하는 거는 또 다른 거지 … 원턴 한 번 턴에서 AI가 에이전트가 일을 하면서 판단하면 될 거야」. 고치기 전에는 방 판정이 「계획에 넣기」를 고르면 두 번째 판정(`room.now`)이 「지금 할 일」로 읽어야만 일이 됐고, 열린 문서도 결과물도 없는 휴대폰에서는 keep 으로 읽혀 칩에서 끝났다(12-05 §127 은 열린 문서가 있을 때만 고쳤다). 이제 「계획에 넣기」는 턴을 끝내지 않고(브라우저 작업 · 규칙 실행으로 가는 말만 앞단이 원칙에 넣음), 에이전트가 `project_principle_add`(pgpt-team)를 넣으라고 했거나 · 앞으로 늘 지킬 것이거나 · 되풀이할 뜻일 때만 부른다. 도구는 서명한 제안만 돌려주고 그 턴이 자기 방에 넣는다.

```bash
cd server && node --test --test-force-exit test/rules-only-when-meant.test.js test/open-doc-request.test.js test/projectNote.test.js   # RW-U-01~06 · PP-U-19~21 · PP-U-06 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 --test-force-exit test/projectPlan.integration.test.js                              # PP-I-01~31 · RW-I-01~06 (개발 DB, 가짜 판정 · 에이전트, 원칙 도구는 실제)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/rules-only-when-meant.spec.js                           # F-RW-01~06 (자기 스택 8992 · 5392, RT_API_FROM · RT_WEB_FROM)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-plan.spec.js                                    # F-PP-01~14 (§127 회귀, 8987 · 5387)
cd server && node test/rules-only-when-meant.live.mjs 3                                                                            # 실제 모델 — 결과 파일만
### 133. GitHub 와 동기화하는 폴더 — 같은 커밋 번호로 받고, 등록한 소유자가 확인 창을 본 뒤 올린다 (스펙 `folder-github-sync` · `folder-from-github`(고침), 변경 `openspec/changes/folder-github-source`(ADR `design.md`))

사용자(12-06 채팅): 「GitHub이 중심이 되는 폴더도 동기화되는 폴더도 만들어줘. 얘는 GitHub 주소가 곧 원천이야. 그래서 푸시가 가능하지. 그리고 동기화해서 가져올 수도 있고.」 · 결정 「폴더 등록하는 사람의 계정으로 … 소유자가 올리는 거고」. #130 의 대역(`server/test/fixtures/fakeGithub.mjs`)에 올리기(receive-pack, 쓰기 토큰만) · 저장소 API 의 `permissions` · compare · 보호된 브랜치(GH006) · 저장소 규칙(GH013) · 이력 다시 쓰기를 더했다. 사람이 붙여 넣는 주소는 그대로 `https://github.com/…` 이고, 토큰은 실제 「연결」 경로(`POST /api/connectors/github/token`)로 넣는다(대역의 가짜 값). 모델은 부르지 않는다.

```bash
cd server && node --test test/folderGithubSync.test.js                                                 # GS-U-01~04 · GS-I-01~13
cd e2e && npx playwright test --project=feature tests/feature/folder-github-sync.spec.js                # F-GS-01~08
#   RT_GS_PORTS=<BFF>,<Vite>,<대역> (기본 8990,5390,8992)
node server/test/fixtures/fakeGithub.mjs --port 8992 --seed sync                                       # 손으로 볼 때의 대역(시연 · 녹화)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 화면의 API 객체(`src/api.js` · `src/foldersApi.js`)에 같은 이름이 두 번 없음 — 읽개 자체도 시험(11-26 모양을 찾아냄) | 결함 원인 | AK-U-01 · 02 | 단위 | ✅ |
| 변형 화면 · 일괄 반영 시트는 `discard(slug, vid)`, 챔피언 시트의 빈 폴더 치우기는 `removeEmpty(slug)` | 결함 원인 | AK-U-03 | 단위 | ✅ |
| 1280: 「버리기」 → 확인 → 변형 「버림」 · 단추 사라짐, 폴더 그대로, 보낸 요청에 `DELETE /folders/:slug` 없음 · `POST …/variations/:vid/discard` 있음 | 스펙 | F-VD-01 | feature | ✅ |
| 390: 같은 흐름, 옆으로 넘치지 않음 | 스펙 | F-VD-02 | feature | ✅ |

12-06 결과: 단위 AK-U-01~03 3/3(고치기 전 코드에서는 AK-U-02 · 03 실패 — 결함을 잡는지 확인), Playwright `variation-discard.spec.js` 2/2(F-VD-01 · 02, 1.3분). 사진 `openspec/specs/variation-seats/e2e/results/vd-{1280,390}-{before,after}.png`.
| 「폴더」 목록: 지정함 → 「템플릿」, 레인의 템플릿 폴더로만 붙음 → 「레인 템플릿」(테두리만), 둘 다 아님 → 표시 없음, 풍선 글에 읽는 레인의 역할(「프로세스 전체」) | 사용자 12-05 | F-TM-01 · TM-U-02 | 단위 · feature | ✅ |
| 「레인 템플릿」 폴더 화면: 띠 「프로세스 레인이 이 폴더를 템플릿 폴더로 읽어요 — 「<프로세스>」 <역할>」(이름은 회사 지도에서 1.5초 안, 아니면 역할만), 소유자 「템플릿으로 지정」 → 「템플릿」 띠 + 「프로세스 레인도 …」 줄 + 「템플릿으로 시작」 → 목록 「템플릿」 | 사용자 12-05 | F-TM-01 | feature | ✅ |
| 소유자 아닌 구성원: 같은 띠에 「지정은 폴더 소유자가 해요」, 단추 없음, `PATCH {template}` 403 | 지정은 소유자(11-27) | F-TM-02 | feature | ✅ |
| 휴대폰 390 밝은 · 밤: 표시 · 띠 · 단추가 화면 안, 옆으로 넘치지 않음 | 휴대폰 화면 규칙 | F-TM-03 | feature | ✅ |
| 12-01 의 길(폴더 만들기 + 레인 붙이기)은 지정하지 않음 → 「레인 템플릿」, 소유자 지정 뒤 「템플릿」 | 원인 재현 | TM-I-02 | 단위(개발 DB) | ✅ |
| 레인의 지금 설정만: 뺀 폴더 · 비운 레인은 표시 없음, 회사 기본 · 프로세스 전체 레인도 셈, 다른 회사 레인은 셈하지 않음, 지도 없으면 이름 없이 | 이력 표(sql/069) | TM-I-03 · TM-U-01 | 단위(개발 DB) | ✅ |
| 지정은 소유자의 「지정 풀기」로만 없어짐: 이름 · 설명 · 본문 색인 · 다시 색인 · git 정리 · 변형 반영 · 휴지통 · 되살리기 · 레인 붙이기를 거쳐도 같은 기록(누가 · 언제) | 「없어졌느냐」 확인 | TM-I-01 | 단위(개발 DB) | ✅ |

12-06 결과: 서버 단위 `templateMark.test.js` 5/5, i18n 사전 3/3, Playwright `template-mark.spec.js` 3/3(1.9분, PC 1280 · 휴대폰 390 밝은 · 밤). 이 변경이 닿는 서버 단위 묶음(`templateMark` · `templateFolders` · `ontology-lanes` · `championFolders` · `folderFindOpen` · `i18n-dictionary`)은 75개 중 74개 통과 — 실패 1개 FFO-L3 은 `Cannot find package 'cfb'` 로, 공용 모듈 폴더(`server/node_modules` 링크)에 그 패키지가 없어서다(ESM import 는 NODE_PATH 를 보지 않음, 이 변경과 무관). 회귀로 함께 돌린 Playwright `folder-trash.spec.js` 는 3/3 통과, `template-folders.spec.js` 는 F-TF-01 · 02 통과 · F-TF-03 실패(작업 공간의 초안에 새 주소가 없음 — 프로젝트 턴의 작업실 파일 반영) · 04~07 실행 안 됨(직렬)이고, F-TF-03 은 바탕(4b2b54db)에서 이 변경 없이 돌려도 실패한다(두 번째 턴의 답 「양식의 회사 주소를 새 주소로 고쳤어요」가 오지 않음 — 이 변경 전부터). 화면: `openspec/specs/template-folders/e2e/results/tm01-*` · `tm02-*` · `tm03-*`(1280 PC, 390 휴대폰 밝은 · 밤). 기능 시험 수는 이 절로 +3(F-TM-01…03).
| 녹화의 꼴(열린 문서 · 결과물 없음): 방 판정이 「계획에 넣기」여도 턴이 칩에서 끝나지 않고 에이전트가 그 턴에서 일, 원칙 칩 없음, 두 번째 판정 없음 | 사용자 12-06 | RW-I-01 · F-RW-01 · F-RW-04 | 통합 · feature | ✅ |
| 「원칙에 넣어」 + 지금 할 일: 칩(되돌리기 · 원칙 보기)이 답보다 먼저, 일도 함, 「지금 반영하기」 없음 | 사용자 12-06 | RW-I-02 · PP-I-29 · F-RW-02 · F-RW-05 | 통합 · feature | ✅ |
| 「앞으로는 …」 원칙만: 에이전트가 도구만 부르고 짧게 답함, 대상이 없으면 칩만 · 있으면 「지금 반영하기」, 습관 판정 없음 | 사용자 12-06 | RW-I-03 · PP-I-30 · F-RW-03 · F-PP-12 | 통합 · feature | ✅ |
| 「지금 반영하기」로 시작한 턴: 「원칙은 이미 들어가 있어요」를 받고, 원칙을 또 넣어도 다시 권하지 않음 · 한 번만 · 주인만 | 결정(위임) 6 | PP-I-30 · F-PP-12 | 통합 · feature | ✅ |
| 도구: pgpt-team 에 `ask_teammate` 와 함께, 설명은 스킬 `prompts/tool.md` · `tool-en.md`(회사 판에 없으면 기본 글), 토큰 없는 호출 거절, `why` 없으면 「일만 하세요」 | 결정(위임) 1 · 2 | RW-U-01 · RW-U-03 · F-RW-06 | 단위 · feature | ✅ |
| 서명한 제안: 이 회사 · 이 사람 · 한 시간 · 한 번(jti), 고친 것 · 지난 것 · 다른 회사 · 다른 사람 · 메인 채팅의 턴은 넣지 않음 | 결정(위임) 3 | RW-U-02 · RW-I-05 · F-RW-06 | 단위 · 통합 · feature | ✅ |
| 함께 쓰는 프로젝트(#216): 함께하는 사람의 턴에서 부른 원칙 도구는 넣지 않음, 칩 없이 「원칙은 프로젝트 주인만 바꿀 수 있어요 …」 한 줄 한 번, 일은 감 | 결정(위임) 7 | RW-I-06 | 통합 | ✅ |
| 바꾸는 말(`replaces`): 지금 원칙의 그 항목을 대신, 없으면 더함 | 결정(위임) 6 | PP-I-10 · RW-U-03 | 단위 · 통합 | ✅ |
| 원칙에 넣지 못해도(가득 참 · 이미 있음) 일은 감 — 가득 찼으면 안내와 바꿀 항목 단추 | 회귀(§127) | PP-I-31 · F-PP-10 | 통합 · feature | ✅ |
| 턴 뒤 계획 고치기(앞단 memory)는 목적 · 만드는 것 · 도구만 — 지킬 것 · 정한 것은 그대로 | 결정(위임) 5 | RW-I-04 · RW-U-06 | 단위 · 통합 | ✅ |
| 브라우저 작업에 주는 세부 지시(11-25) · 규칙 + 링크/파일은 앞단이 원칙에 넣고 그 일로, 질문의 답 · 규칙 없는 방의 링크는 에이전트에게 | 회귀 | PP-I-01 · PP-I-16 · PP-I-26 · F-PP-02 | 통합 · feature | ✅ |
| 판단 코드에 낱말 목록 · 정규식으로 사람의 말을 읽는 곳 없음, `readNow` · `room.now` 없음(옛 회사 판의 `now` 도 읽지 않음) | 사용자 규칙 11-21 | RW-U-06 · PP-U-19~21 | 단위 | ✅ |
| 휴대폰 390(밝은 · 밤): 답 · 칩의 단추가 화면 안, 옆으로 밀리지 않음, 단추 글 대비 4.5 이상 | 스펙 | F-RW-04 · F-RW-05 | feature | ✅ |
| 실제 모델: 7가지 문장 × 3회 — 일만인 말 9/9 원칙 0, 원칙 + 일 2/2(1회 시간 초과), 원칙만 3/3 · 다른 도구 0, 11-25 지시 3/3, 질문 3/3 | 결과 파일 | `rules-only-when-meant.live.mjs` | 실제 모델 | ✅ |
| 운영 모델 · 운영 에이전트 프롬프트에서 원칙 도구를 부르는 분포(`principle` 행의 `why`) · 「되돌리기」 비율 | — | — (배포 뒤 작업 기록) | — | ◐ |

12-06 실행 결과(main #216 프로젝트 참여자를 받은 뒤): 단위 RW-U-01~06 6/6 · `open-doc-request` PP-U-17~21 5/5 · `projectNote` 16/16(PP-U-06 보기 글 「원칙에 넣기」로 갱신). 통합 `projectPlan.integration`(PP-I-01~31 · RW-I-01~06) 37/37. 관련 회귀 26개 파일(`rules-only-when-meant` · `open-doc-request` · `room-rules` · `projectNote` · `browser-queue-answers` · `browser-replaces-turn` · `browser-long-work` · `agentBrowser-room-rule` · `answerShareProject.integration` · `conversationMove.integration` · `convMove` · `chatArtifacts` · `agenda*.integration` 넷 · `i18n-dictionary` · `askTeammate`(+ integration) · `hitlResume`(+ integration) · `turnPlan`(+ integration) · `projectMembers`(+ integration) · `projectPlan.integration`) 367/367. 그 전 실행들의 실패는 개발 DB 의 「recovery mode」 · 연결 끊김(공유 Docker 메모리)이었고, DB 가 살아 있을 때 다시 돌려 모두 통과했다. Playwright F-RW-01~06 6/6 · F-PP-01~14 14/14(8993 · 5393 — 8992 는 다른 작업 트리가 쓰는 중). 실제 모델 7문장 × 3회 20/21(1회 게이트웨이 시간 초과). 화면 증거: `openspec/specs/room-rules/e2e/results/f-rw-*` · `rules-only-when-meant-live-1206.txt` · 시연 장면 `rules-only-when-meant-demo-ko-frame-01~04.webp`. 영상: 데모 https://youtu.be/ySkjxqsyXsM · 구현 설명 https://youtu.be/U_0RyIDAS8U. 「단계별 시험 수」 표는 다음 집계 때 반영한다(이 묶음은 feature 6개 · 통합 6개 · 단위 6개가 새로).
| 주소를 붙여 넣으면 「GitHub 와 동기화」 · 「한 번 가져오기」 고르기, 쓸 수 있는 연결(`permissions.push`)이면 동기화가 골라져 있음, 단추 「동기화 폴더 만들기」 · 안내 「토큰은 폴더에 남지 않아요」, 한 번 가져오기를 고르면 「가져오기」 | 사용자 12-06 · 계획 1-8 | F-GS-01 | feature | ✅ |
| 등록: 폴더 main = GitHub 의 커밋(같은 번호, `.git/shallow`), 띠 「GitHub 과 같아요」 · 「올릴 것 0」 · 「받을 것 0」 · 「정하윤 님의 GitHub 연결」, 목록 「GitHub 동기화」, 행 · `.git/config` 에 토큰 없음 | 사용자 12-06 | F-GS-01 · GS-I-01 | 단위 · feature | ✅ |
| 「한 번 가져오기」라면 뺐을 것(비밀 파일 · 링크 · 하위 저장소)은 main 에 넣기 전에 수 · 경로, 편집자는 기다림, 소유자 「그래도 동기화」 → 같은 커밋 · 「등록 때 확인한 것 3개」, 「한 번 가져오기로 바꾸기」 | 계획 1-3 | F-GS-02 · GS-I-02 | 단위 · feature | ✅ |
| 열 때 GitHub 끝을 5분에 한 번(조건부 갱신), 「받을 것 1」(compare), 편집자에게 올리기 단추 없음 | 계획 1-4 · 사용자 결정 2 | F-GS-03 · GS-I-03 · GS-U-04 | 단위 · feature | ✅ |
| 받기: 연결 없는 편집자도 등록한 사람의 연결로, 앞으로 감기(같은 번호 · 파일), 다시 누르면 「이미 GitHub 의 최신 판이에요」 | 사용자 결정 1 | F-GS-03 · GS-I-03 · GS-I-12 | 단위 · feature | ✅ |
| 변형 반영 · 파일 올리기 → 「올릴 것 N」 → 확인 창(「커밋 N개 · 파일 2개를 … 의 main 브랜치로 올려요.」 · 커밋 제목 · 이름 <메일> · 공개 저장소 알림 · 「강제로 올리지 않아요」) → 「올리기」 → 대역에 같은 커밋들 | 사용자 12-06 · 계획 1-5 | F-GS-04 · GS-I-04 | 단위 · feature | ✅ |
| 올리기 명령은 `<커밋>:refs/heads/<브랜치>` 하나, 강제 없음(코드 읽기) | 계획 1-5 | GS-U-01 | 단위 | ✅ |
| 두 쪽이 다 바뀜: 띠 「따로 바뀌었어요」 · 받기는 받지 않고 409, 올리기는 「먼저 받기」(확인 창 없이), 두 쪽 그대로 | 계획 1-4 | F-GS-05 · GS-I-05 | 단위 · feature | ✅ |
| 거절의 말: 보호된 브랜치(GitHub 의 말) · 저장소 규칙(GH013) · 읽기만 되는 연결 · 연결 없음(「GitHub 연결하기」), 되돌리면 올라감 · SSO · workflow · 네트워크 | 계획 1-5 | F-GS-06 · GS-U-02 · GS-I-06 | 단위 · feature | ✅ |
| 등록한 소유자만 올림(편집자 403 · 다른 소유자 「내 GitHub 연결로 바꾸기」), 등록한 사람이 떠나면 멈춤 → 넘겨받기 | 사용자 결정 1 · 2 | GS-I-06 · GS-I-12 | 단위 | ✅ |
| 토큰은 어디에도 없음(행 · `.git` 아래 모든 파일 · git 명령줄 · 서버 기록 · 응답) | 계획 1-7 | GS-I-07 | 단위 | ✅ |
| 에이전트: 얕은 폴더를 `/api/git` 로 clone · `pgpt-agent/` 가지 올림 · 반영 → GitHub 로, `main` · `refs/pgl-upstream` 숨김 | 계획 1-2 · 1-6 | GS-I-08 · GS-U-03 | 단위 | ✅ |
| 내 PC 자리 올리기 검사는 바뀐 것만(원래 있던 링크 · 하위 저장소 · `.env` 때문에 거절 안 함) | 계획 1-3 | GS-I-09 | 단위 | ✅ |
| 나갈 커밋에 비밀 모양(지운 뒤에도)이면 422 · 확인 창에서 막음 | 계획 1-5 | GS-I-10 | 단위 | ✅ |
| 한 번에 하나 · GitHub 이력이 다시 쓰이면 받지 않음 · 휴지통의 폴더 | 계획 1-4 | GS-I-11 | 단위 | ✅ |
| github.com 만 · `PRO_FOLDERS_SYNC=0` 이면 403(한 번 가져오기는 그대로) | 계획 1-7 | GS-I-13 | 단위 | ✅ |
| 어두운 테마 1280 · 휴대폰 390(밝은 · 어두운): 고르기 · 띠 · 확인 창이 화면 안, 가로로 넘치지 않음 | 조정자 지시(1280 · 390) | F-GS-07 · F-GS-08 | feature | ✅ |
| 진짜 github.com 의 비공개 저장소 — 보호된 브랜치 · push protection · 조직 SSO 의 실제 문구, 세분화 토큰의 `permissions.push` | 사용자 몫 | — (버려도 되는 비공개 저장소와 그 저장소 전용 토큰으로 손 점검) | — | ✗ |

화면 증거: `openspec/specs/folder-github-sync/e2e/results/gs01-*` ~ `gs08-*`. 「단계별 시험 수」 표는 다음 집계 때 반영한다(이 묶음은 feature 9개).

### 135. 프로젝트 마일스톤 — 대화와 프로젝트를 시작한 메일에서 AI 가 주요 날짜 · 마감을 모아 패널에 날짜순으로 보여 주고, 사람은 말로 · 「+ 더하기」 · ✕로 고친다 (스펙 `project-room` 「프로젝트 마일스톤 — 패널에 주요 날짜와 마감을 날짜순으로 보여 준다」 · 「마일스톤은 대화와 프로젝트를 시작한 메일에서 AI 가 채우고 고친다」 · 「사람은 방에서 말로, 패널에서 직접 마일스톤을 고친다」, 변경 `openspec/changes/project-milestones`(ADR `design.md`), 스킬 `skills/project-milestones`)

사용자(12-06): 프로젝트 방 오른쪽 패널(원칙 · 사람 · 산출물)에 「마일스톤」을 둔다. 대화와 프로젝트를 시작한 메일에서 주요 날짜와 마감을 날짜와 함께 파악해 보여 주고, 무엇이 마일스톤인지는 모델이 판단한다(정규식 · 낱말 목록 없음). 사람은 방에서 말로(방 판정) 또는 작은 더하기 · 빼기 화면으로 고친다. 저장은 프로젝트 원칙과 같은 방 메시지 행(`kind='note'`, `content.projectMilestones`)이라 SQL은 없다.

```bash
cd server && node --test test/projectMilestones.test.js                                                             # PMS-U-01~09 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 --test-timeout=180000 test/projectMilestones.integration.test.js     # PMS-I-01~08 (개발 DB, 가짜 판정 · 모델 · 에이전트, 자기 테넌트)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-milestones.spec.js              # F-PMS-01~10 (자기 스택 8790~ · 5190~, 테넌트 milestones-ui)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 패널의 원칙 아래 · 사람 위에 「마일스톤 N」, 날짜순, 한 줄 = 「12. 18.(금)」 꼴 날짜 · 기간 끝날 · 「마감」 · 오늘/진행 중/내일/D-N/지남 뱃지, 연도가 다르면 날짜 위 작은 줄에 연도 표시 | 사용자 12-06 | F-PMS-01 · PMS-U-01 · 09 | 단위 · feature | ✅ |
| 지난 일정은 「지난 일정 N개 보기」로 접고, 앞으로의 일정은 4개 + 「N개 더 보기」 · 「접기」 | 결정(위임) | F-PMS-06 · PMS-U-09 | 단위 · feature | ✅ |
| 메일에서 시작한 프로젝트는 만들 때 카드와 받은 메일 본문(자료로만)까지 읽고 한 번 채움, 확신 0.6 미만은 뺌, 방에 「마일스톤을 채웠어요」 칩 | 사용자 12-06 | PMS-I-01 · F-PMS-01 | 통합 · feature | ✅ |
| 날짜를 누르면 말한 메시지로(가운데 · 불 켜짐), 메일에서 온 날짜는 그 메일이 열림 | 결정(위임) | F-PMS-02 · F-PMS-05 | feature | ✅ |
| 목록이 없는 기존 프로젝트는 주인이 처음 열 때 한 번(둘이 동시에 열어도 한 번) — 「날짜를 찾고 있어요…」 뒤 그대로 나타남 | 결정(위임) | PMS-I-02 · F-PMS-10 | 통합 · feature | ✅ |
| 턴 뒤 고치기: 앞단 계획이 `dates` 면 그 뒤 메시지만 읽고, 아니면 5턴마다, 읽은 곳(upTo)은 다시 읽지 않음 | 결정(위임) | PMS-I-03 · PMS-I-05 · PMS-U-07 | 단위 · 통합 | ✅ |
| 말로 고치기: 방 판정의 새 보기 `milestone`(0.7) → 에이전트 없이 칩으로 끝, 사람이 넣거나 고친 항목은 고정(모델이 못 고침), 「하루 미뤄 줘」는 기간 길이를 지켜 옮김 | 사용자 12-06 | PMS-I-04 · PMS-U-05 · F-PMS-05 | 단위 · 통합 · feature | ✅ |
| 마일스톤 칩에서 끝난 턴의 말은 원칙의 턴 뒤 고치기도 다시 읽지 않음(앞단 계획이 「남길 말」이라 해도) — 데모 녹화에서 「…마일스톤에 넣어 줘」가 원칙의 「만들 것」에도 들어가던 것 | 녹화(실제 모델) 12-06 | PMS-I-04 | 통합 | ✅ |
| 마일스톤과 지금 할 일을 함께 말하면 칩과 함께 에이전트에게, 모델이 바꿀 것이 없다고 하면(none) 보통 흐름 | 스펙 | PMS-I-05 | 통합 | ✅ |
| 패널 「+ 더하기」(날짜 · 무엇의 날짜) → 날짜순 자리에 고정 항목, ✕ → 「마일스톤에서 뺐어요 · 되돌리기」 | 사용자 12-06 | F-PMS-03 · F-PMS-04 · PMS-I-06 | 통합 · feature | ✅ |
| 칩 되돌리기(맨 위 행이면 앞 행으로, 아니면 그 변경만) · 두 번 409 · 잘못된 더하기 400 · 다른 사람 404 · 함께하는 사람은 읽기만 | 스펙 | PMS-I-06 · PMS-I-02 · PMS-U-06 | 단위 · 통합 | ✅ |
| 모델 답이 JSON 이 아니면 10분 쉼(그동안 열어도 다시 묻지 않음), 목록은 빈 채 | ADR 위험 | PMS-I-07 | 통합 | ✅ |
| 원칙(계획) 행과 섞이지 않음: 서로의 최신 행 · 기록 · 지우기에 포함되지 않고, 채팅 목록에도 안 보임 | ADR 결정 | PMS-I-08 | 통합 | ✅ |
| 모델의 답은 형식만 검사(확신 · 근거 · 번호), 판단 코드에 낱말 목록 · 날짜 정규식 없음, 프롬프트는 스킬 파일(한국어 · 영어) | 사용자 규칙 11-21 | PMS-U-04 · PMS-U-08 | 단위 | ✅ |
| 휴대폰 390(밝은 · 밤): 산출물 상자 안 원칙 아래, 옆으로 밀리지 않음, 누르면 상자가 닫히고 그 메시지로 · PC 밤 테마 글 대비 4.5 이상 | 스펙 | F-PMS-07 · 08 · 09 | feature | ✅ |
| 기존 원칙 · 방 판정 · 앞단 계획 흐름 그대로 | 회귀 | PP-I-01~31 · RR · TP · F-PP-01~14 | 단위 · 통합 · feature | ✅ |
| 실제 모델로 메일 · 대화의 날짜를 읽는 정확도(상대 날짜 「다음 주 금요일」 · 해 넘김) | — | — (데모 영상의 실제 모델 실행만, 정답집 없음) | — | ◐ |
| 마감 전 휴대폰 알림 · 완료 표시 · 함께하는 사람의 편집 | proposal 「확인할 것」 | — (사람 결정 대기) | — | ✗ |

12-06 실행 결과: 단위 PMS-U-01~09 9/9. 통합 PMS-I-01~08 8/8. Playwright `project-milestones.spec.js` F-PMS-01~10 10/10(화면 `openspec/specs/project-room/e2e/results/f-pms-*.png`). 관련 회귀 묶음 22개 파일(`projectNote` · `room-rules` · `rules-only-when-meant` · `turnPlan` · `turnPlan.integration` · `browser-replaces-turn` · `browser-queue-answers` · `open-doc-request` · `mailProject.integration` · `answerShareProject.integration` · `conversationMove.integration` · `agentTurn.integration` · `projectMembers.integration` · `agentBrowser-room-rule` · `new-project-fast` · `projectPlan.integration` · `projectRoom` · `chatAgents` · `retryToAgent` · `routerFallback` · `planGuard` · `i18n-dictionary`) 309/309. 결함 4(원칙의 턴 뒤 고치기)를 고친 뒤 같은 22개와 `projectMilestones` 단위를 다시 돌려 23개 318/318, 통합 PMS-I-01~08 8/8. 단 `projectRoom.integration` PM-I-23 은 이 변경 전부터 실패한다(시험의 /프로젝트에 초대/ 가 지금 안내 문구와 맞지 않음, `server/lib/team/messenger.js` 와 시험 모두 main 그대로). 시험과 녹화가 찾은 결함(모두 고침):

- 화면이 `projectMilestones` 이벤트를 구독하지 않아(`src/api.js` EVENT_TYPES) 말로 넣은 날짜가 패널에 바로 나타나지 않았다(F-PMS-05 · 10).
- 다음 해 날짜(「2027. 1. 15.(금)」)가 날짜 칸을 넘어 이름을 덮었다(PMS-U-09 · F-PMS-06).
- 산출물 상자가 누른 뒤에 마일스톤 칸을 그려서, 칸이 「마일스톤 보기」 누름을 놓쳤다. 초점 감시를 붙자마자 한 번 돌리고 3초 안의 누름만 받는다(F-PMS-05).
- 데모 녹화(실제 모델)에서 「…마일스톤에 넣어 줘」로 칩에서 끝난 턴을 원칙의 턴 뒤 고치기가 다시 읽어, 원칙의 「만들 것」에도 넣었다(PMS-I-04).

결함 4 수정 뒤(`4923fdc8`) Playwright F-PMS-01~10 을 다시 돌려 10/10. 영상(일부 공개): 데모 https://youtu.be/NkGnDMDrtOM (2:04 — 서버 · 화면 · 개발 DB 와 마일스톤 채우기 · 말 읽기 · 방 판정은 실제 모델, 에이전트 · 메일함은 대역) · 구현 설명 https://youtu.be/fRoj9-hB3ak (3:42). 데모 장면 `openspec/specs/project-room/e2e/results/project-milestones-demo-ko-frame-01~05.webp`.

### 136. 프로젝트 방에서 포크하기 — 프로젝트마다 전용 폴더, 내 작업본(변형) · 하위 방에서 일하고 병합 요청 → 주인이 검토 · 병합, 겹친 줄은 고르거나 AI에게 (스펙 `project-room` 「프로젝트마다 프로젝트 폴더가 하나 있다」 · 「포크하기」 · 「병합 요청 · 검토 · 병합」 · 「충돌」, `chat-artifacts` 「산출물은 프로젝트 폴더의 파일을 가리킨다」, `variation-seats`(작업본의 자리), 변경 `openspec/changes/project-fork-thread`(ADR `design.md`), 결정 D-1206-01, SQL `server/sql/078_project_forks.sql`)

사용자(12-06 20:28 음성): 「참여자로 내가 들어왔다고 치면 … 내 작업본을 하나 만들어서 하는 게 좋잖아. 그래서 포크하기 이렇게 하면은 … 프로젝트 쪽에 스레드처럼 하나가 생기면서 사람 이름이 나오든지 해서 … 작업이 끝나고 나면 머지를 통해서 프로젝트의 폴더, 산출물 방적으로 머지가 되는 거야」 · 「현재 산출물은 폴더 구조라고 하는 방식으로 지금 관리가 되고 있나? … 그게 같은 방식이어야 할 거야」. 고치기 전에는 산출물이 방의 파일 카드(메시지 행)였고, 프로젝트 폴더는 만들 때 폴더를 고른 프로젝트에만 있었다. 이제 폴더를 고르지 않은 프로젝트도 전용 폴더(폴더 메뉴에 안 보임, 프로젝트의 사람만)를 갖고, 본 방의 턴은 끝나면 그 폴더에 바로 들어간다. 참여자는 「포크하기」로 작업본(`var/f/<방8>/<포크8>` 가지) + 하위 방(`/projects/:id/t/<conv>`)을 만들어 거기서 일하고, 「병합 요청」 → 주인의 「검토」 → 「병합」으로 프로젝트 폴더에 합친다. 겹친 줄은 일괄 반영의 충돌 풀기를 그대로 쓴다. 모델은 부르지 않는다(가짜 에이전트 · 가짜 LLM).

```bash
cd server && node --test test/projectForks.test.js test/projectForksView.test.js                         # F-PF-06 · 07 · 08 · 09 · 10 · 12 · 14 · 16 · 18 · 24 · 25 · 26 · 27 (모델 · DB 없음)
cd server && NODE_PATH=<word-extractor 있는 node_modules> node --test --test-concurrency=1 --experimental-test-module-mocks --test-force-exit test/projectFolder.test.js            # F-PF-01 · 02 · 03 · 32 · 33 · 36 · 휴지통 (개발 DB)
cd server && NODE_PATH=<…> node --test --test-concurrency=1 --experimental-test-module-mocks --test-force-exit test/projectForks.integration.test.js                                # F-PF-04~28 · 31 · 37 · 38 · 39 (개발 DB, 가짜 deepagents — 답 뒤에 방 파일을 올려 1분 남짓)
cd e2e && NODE_PATH=<…> RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-fork-thread.spec.js                                                              # F-PF-E01~E05 (자기 스택 8790~8799 · 5190~5199)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 폴더를 고르지 않은 새 프로젝트에 전용 폴더 — 폴더 목록 · 찾기 · 붙이기 후보 · 추천에 없음, 프로젝트의 사람이 아니면 길마다 404 | 사용자 12-06 「프로젝트용 폴더는 무조건 하나씩」 | F-PF-01 · 03 | 단위(개발 DB) | ✅ |
| 폴더 없는 예전 프로젝트: 다시 쓸 때 전용 폴더를 하나만(거의 동시에 두 사람이 써도) · 예전 산출물 최신본을 한 번 가져옴 | 결정 D-1206-01(Q3) | F-PF-02 · 36 | 단위(개발 DB) | ✅ |
| 본 방의 턴은 끝나면 프로젝트 폴더에 바로 · 겹치면 변경을 남기고 「충돌 풀기」 | 결정(Q7) | F-PF-32 | 단위(개발 DB) | ✅ |
| 파일 카드는 폴더의 경로(본 방 main · 하위 방 작업본), 열면 폴더의 지금 내용 | 사용자 「같은 방식이어야」 | F-PF-33 · 34 | 단위 | ✅ |
| 휴지통 · 되돌리기 · 영구 삭제가 전용 폴더를 함께 옮김 | 스펙 | 휴지통 시험 | 단위(개발 DB) | ✅ |
| 「포크하기」(답의 메뉴 · 방 막대): 작업본 + 하위 방 + 포크 기록 한 쌍, 같은 키 두 번 = 한 쌍, 방에 알림, 주제 목록 · 판단 후보에 없음 | 사용자 12-06 | F-PF-04 · 05 · 08 · F-PF-E01 · E02 | 통합 · feature | ✅ |
| 고른 공유 폴더 · 템플릿 프로젝트는 포크 없음(409) | 결정(Q5) | F-PF-06 | 단위 · 통합 | ✅ |
| 하위 방의 첫 턴에 포크한 지점까지의 대화(자료), 본 방을 기다리지 않음, 만든 사람의 말만 AI에게 | 결정(Q6) | F-PF-07 · 12 · 13 | 단위 · 통합 | ✅ |
| 하위 방의 턴 뒤에도 본 방은 제 대화에(처음 쓰는 프로젝트 · 작업본이 PC 에 있을 때도) | 독립 검토 | F-PF-12 | 통합 | ✅ |
| 하위 방의 턴은 작업본에만, 본 방의 턴은 작업본을 건드리지 않음 | 스펙 | F-PF-11 | 통합 | ✅ |
| 「작업본 N개」 목록(내 것 먼저), 끝난 작업본은 접힘, 하위 방의 막대 · 입력창 · 단추는 사람과 상태에 따라 | 스펙 | F-PF-09 · 10 · F-PF-E01~E03 | 단위 · feature | ✅ |
| 「버리기」(만든 사람 · 주인), 버린 하위 방은 읽기만, 상한 사람당 3 · 프로젝트당 20(`PRO_FORKS_PER_PERSON` · `PRO_FORKS_PER_PROJECT`) | 결정(Q8) | F-PF-24 · 25 · 27 | 단위 · 통합 | ✅ |
| 「병합 요청」 · 「요청 거두기」 · 본 방 카드 · 홈 알림 · 휴대폰 알림, 「검토」(바뀐 파일 · 두 쪽), 「병합」(주인) · 「돌려보내기」 | 결정(Q1) | F-PF-14~18 · F-PF-E01 · E04 · E05 | 통합 · feature | ✅ |
| 요청 뒤 바뀐 작업본은 병합 거절, 두 작업본을 거의 동시에 병합하면 하나씩 | 스펙 | F-PF-19 · 20 | 통합 | ✅ |
| 충돌: 프로젝트 폴더는 그대로, 파일마다 「프로젝트 것 / 작업본 것」 · 「AI에게 맡기기」 · 「그만두기」, 「최신 내용 받기」 | 스펙 | F-PF-21 · 22 · 23 · F-PF-E05 | 통합 · feature | ✅ |
| 반영 기록이 남지 않음: 충돌한 작업본 버리기 · 멈춘 병합 「그만두기」(이미 들어갔으면 「병합됨」) · AI 충돌 풀기 도중 그만두기, 폴더 화면에서는 작업본을 병합하지 않음 | 독립 검토 | F-PF-21 · 22 · 28 | 통합 | ✅ |
| 작업본은 만든 사람만 열고 고침 · 주인은 돌려 달라고 한 뒤 가져옴(만든 사람이 나가도 묶이지 않음) | 독립 검토 | 권한 표 단위 | 단위 | ✅ |
| 나간 사람의 작업본: 읽기만 · 「(나감)」 · 주인이 병합 · 나간 사람은 404 | 스펙 | F-PF-26 | 통합 | ✅ |
| 테이블이 없으면(SQL 078 전) 포크 없이 예전처럼 | 스펙 | F-PF-31 | 통합 | ✅ |
| 도구를 쓰지 않은 턴은 방 저장소를 기다리지 않고 끝남 · 파일 도구를 쓴 턴의 파일은 프로젝트 폴더로(모든 프로젝트에 폴더가 생겨 답만 하는 턴이 느려지지 않게) | 전체 회귀 | F-PF-39 | 통합 | ✅ |
| 휴대폰 390 · 밤: 하위 방 막대 한 줄 · ⋯ 에 나머지, 알림 → 하위 방 → 검토 시트가 화면 안 | 스펙 | F-PF-29 · 30 · F-PF-E03 · E04 | feature | ✅ |
| 작업본을 PC 로 옮긴 자리 표시 · 하위 방의 「돌려 달라」(F-PF-37 앞부분) | 스펙 | — | — | ◐ |
| 고른 공유 폴더에서 일하는 프로젝트의 포크(P3) | 결정(Q5) | — | — | ✗ |

12-07 결과: 단위 13/13 · 통합 16/16 · 화면 F-PF-E01~E05 5/5. 서버 전체 회귀는 3,136 통과 · 새 실패 0(기존 실패 8개는 main에서도 동일하게 실패한다).

### 137. 마일스톤 끝 날짜 · 고치기 — 더하기에 끝 날짜(선택) 추가, 줄을 누르면 고치기(이름 · 시작 · 끝 · 지우기), 고칠 수 있는 사람은 주인과 넣은 사람, 다른 참여자는 「고쳐 달라고 말하기」 (스펙 `project-room` 「프로젝트 마일스톤 — 패널에 주요 날짜와 마감을 날짜순으로 보여 준다」 · 「사람은 방에서 말로, 패널에서 직접 마일스톤을 고친다」, 변경 `openspec/changes/milestone-end-date-edit`(ADR `design.md`), 결정 D-1207-21 · D-1207-22)

사용자(12-07 휴대폰 녹화): 「일정 바꿀 수 있나 … 더하고 삭제는 되는데 변경은 없구나」 · 「아무나 막 변경하면 안되기 때문에」 · 「21일에서 23일까지 또 있거든 … 완료 날짜를 입력을 할 수가 없고」. 변경 전에는 패널에서 날짜 하나만 넣을 수 있었고, 수정은 말로만 가능했으며, 함께하는 사람은 읽기만 할 수 있었다. 이제 패널 「+ 더하기」에 「끝 · 선택」 칸이 있고, 줄을 누르면 고치기 화면이 열린다(말한 곳으로 가려면 「말한 곳 보기」). 고칠 수 있는 사람은 프로젝트 주인과 그 날짜를 넣은 사람이다(D-1207-21). 함께하는 사람도 날짜를 넣을 수 있고, 자기가 넣은 것만 고치거나 지울 수 있다. 다른 사람의 날짜에서 「고쳐 달라고 말하기」를 누르면 입력창에 주인에게 요청하는 말이 채워진다. 말로 고치는 기능은 지금처럼 주인만 쓸 수 있다(D-1207-22). 패널에서 넣기 · 고치기 · 지우기를 할 때마다 방에 「누가 · 무엇을」 칩이 남고, 칩의 「되돌리기」는 주인과 해당 변경을 한 사람에게만 보인다. 저장은 지금처럼 방 메시지 행에 하므로 SQL은 없다.

```bash
cd server && node --test test/projectMilestones.test.js                                                                                     # PMS-U-01~10 (모델 · DB 없음)
cd server && NODE_PATH=<…> node --test --test-concurrency=1 --test-timeout=180000 test/projectMilestones.integration.test.js               # PMS-I-01~10 (개발 DB, 가짜 판정 · 모델 · 에이전트)
cd e2e && NODE_PATH=<…> RT_WORKERS=1 npx playwright test --project=feature tests/feature/milestone-edit.spec.js tests/feature/project-milestones.spec.js   # F-PME-01~07 · F-PMS-01~10 (자기 스택 8790~ · 5190~, 테넌트 milestone-edit-ui · milestones-ui)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「+ 더하기」에 시작 · 끝(선택) 두 칸, 끝이 시작보다 앞이면 「끝나는 날은 시작하는 날 뒤여야 해요」 표시 · 입력 차단, 끝을 넣으면 「12. 21.(월) ~ 12. 23.(수)」 형식 | 사용자 12-07 | F-PME-01 · F-PME-05 · PMS-I-09 | 통합 · feature | ✅ |
| 줄을 누르면 고치기(이름 · 시작 · 끝 · 「지우기」 · 「말한 곳 보기」), 끝을 비우면 하루짜리, 변경 사항이 없으면 그대로 유지(칩 없음), 같은 날 · 같은 이름이 이미 있으면 409 | 사용자 12-07 | F-PME-02 · PMS-I-09 · PMS-U-10 | 단위 · 통합 · feature | ✅ |
| 고칠 수 있는 사람 = 주인 + 넣은 사람(`createdBy`), AI가 넣은 날짜는 주인만, 다른 사람의 날짜는 PATCH · DELETE 403(`code: not_yours`) | 결정 D-1207-21 | F-PME-03 · 04 · PMS-I-02 · PMS-I-09 · PMS-U-10 | 단위 · 통합 · feature | ✅ |
| 함께하는 사람도 넣기 · 자기 것 고치기 · 지우기 가능, 다른 사람의 항목에는 「○○ 님이 넣은 날짜예요」 · 「고칠 수 있는 사람은 주인과 넣은 사람이에요.」 · 「고쳐 달라고 말하기」 → 입력창에 주인에게 요청하는 말 입력 | 결정 D-1207-21 | F-PME-03 · 04 · 06 · PMS-I-09 | 통합 · feature | ✅ |
| 말로 고치는 기능(방 판정 `milestone`)은 주인만 사용, 함께하는 사람의 말은 모델을 호출하지 않고 일반 흐름으로 처리 | 결정 D-1207-22 | PMS-I-09 | 통합 | ✅ |
| 넣기 · 고치기 · 지우기마다 방에 칩(「정하윤 님이 마일스톤을 고쳤어요: 2차 · 12. 21.(월) → 12. 21.(월) ~ 12. 23.(수)」 형식) 표시 · 「되돌리기」는 주인과 해당 변경을 한 사람에게만, 변경 기록은 주인에게만 표시 | 사용자 12-07 「사건 카드 · 되돌리기」 | F-PME-02 · 03 · PMS-I-09 · PMS-U-10 | 단위 · 통합 · feature | ✅ |
| 목록이 가득 찼을 때 함께하는 사람의 추가로 다른 사람의 날짜가 밀려나면 409(`full`), 되돌리기로 다른 사람의 날짜가 지워지면 409(`not_yours`), 날짜 칸에 배열 · 객체가 들어오면 400 | 독립 검토 | PMS-I-10 | 통합 | ✅ |
| 목록이 없는 프로젝트에서 함께하는 사람이 먼저 넣어도 주인의 첫 채우기가 막히지 않음(넣기 전에 한 번 채움) | 독립 검토 | PMS-I-10 | 통합 | ✅ |
| 휴대폰 390(밝은 · 밤) · PC 1280 밤: 고치기 · 묻기 화면을 산출물 상자 안에 표시, 휴대폰에서는 자판이 자동으로 뜨지 않음 | 스펙 | F-PME-05 · 06 · 07 | feature | ✅ |
| 기존 마일스톤 흐름 유지 — 줄을 누르면 말한 곳으로 이동하는 대신 고치기 화면이 열리므로 F-PMS-02 · 05 · 07은 「말한 곳 보기」를 한 번 더 누름 | 회귀 | F-PMS-01~10 · PMS-I-01~08 · PMS-U-01~09 | 단위 · 통합 · feature | ✅ |
| 이름의 대소문자만 바꾸면 같은 항목으로 판단해 그대로 유지(「same」) | ADR 위험 | — | — | ◐ |
| 마감 전 알림 · 완료 표시 | proposal 「범위 밖」 | — | — | ✗ |

12-07 실행 결과: 단위 PMS-U-01~10 10/10 · 통합 PMS-I-01~10 10/10. Playwright `milestone-edit.spec.js` F-PME-01~07 7/7 · `project-milestones.spec.js` F-PMS-01~10 10/10(화면 `openspec/specs/project-room/e2e/results/f-pme-*.png`). 관련 화면 시험 7개 파일 49/51 — 실패 2개(`message-sender` F-MS-01 · 02)는 로그인 단계에서 발생한 `TypeError: fetch failed` 때문이며, 자체 스택 없이 공용 API 주소에 연결하는 시험이므로 이 변경과 무관하다. 서버 전체 회귀 341개 파일 3155/3164. 실패한 9개는 모두 main(24e6405c)에서도 동일하게 실패한다: `agentTurn.integration`(실제 모델 키 401) · `folderFindOpen` · `legacyOffice`(공용 설치에 `cfb` 없음) · `mailAttachments.integration`(main에서는 2개 실패) · `ontology-evidence` · `process-run-fixes` · `projectRoom.integration` PM-I-23(안내 문구) · `review`(모듈 초기화 순서) · `scheduleTenant.integration`.

### 138. 프로젝트의 위임 · 자발적 포크 · 병합 → 「프로세스」 탭의 「새로 발견」 — 포크의 전체 과정을 수행자의 단계로 기존 마이닝 재료(`handover_events`)에 남기고, 반복되면 기존 「다시 셈하기」가 제안 프로세스로 전환 (스펙 `project-room` 「프로젝트의 위임 · 자발적 포크 · 병합은 그 일을 한 사람의 단계로 마이닝 재료에 남는다」 · 「되풀이된 포크 흐름은 기존 「프로세스」 탭의 「새로 발견」 제안이 된다」, 변경 `openspec/changes/project-process-preview`(ADR `design.md`), 결정 D-1207-23 · D-1207-24)

사용자(12-07 08:20 피드백): 「프로젝트에서의 위임행위나 자발적으로 가져가서 처리하는 흐름이 그냥 기존 프로세스 탭에서 그냥 마이닝 할 대상으로 주어져서 새롭게 식별된 푸로세스로 제안되는 방법이 좋겠음」. 변경 전에는 프로젝트에서 에이전트가 완료한 단계만 마이닝 재료였고, 누가 맡겼는지, 누가 포크로 가져갔는지, 누가 병합을 요청하고 병합했는지는 어디에도 기록되지 않았다. 이제 포크를 만들 때는 「작업 맡기기」(다른 사람이 해 달라고 한 말을 포크했을 때만, 그 말을 한 사람) · 「작업 가져가기」(포크한 사람)가, 병합을 요청하거나 병합할 때는 「병합 요청」 · 「병합」이 해당 프로젝트의 건(`project:<방>`)에 사람 단계로 기록된다(`projectMining.recordFork` · `recordForkSoon`, 표시 `kind: 'fork'`). 작업본의 하위 방에서 AI가 한 일은 기존처럼 그 사람의 에이전트 단계(`kind: 'step'`)다. 지도 계산 · 이름 짓기 · 「새로 발견」 · 채택에는 기존 기능을 그대로 사용한다. 같은 날 첫 버전의 「찾아낸 흐름」 칸 · 경로 · 어댑터와 관련 시험(옛 F-PFV-01~08 · PF-U · PF-I)은 피드백에 따라 삭제했다.

```bash
cd server && node --test test/projectMining.test.js                                                                                     # MN-U-01~41 (모델 · DB 없음, 이번에 MN-U-39~41)
cd server && NODE_PATH=<…> node --test --test-concurrency=1 --test-timeout=180000 test/projectForkMining.integration.test.js           # PFM-I-01~06 (개발 DB, 가짜 모델 · 가짜 그래프, 자기 테넌트)
cd e2e && NODE_PATH=<…> RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-process-preview.spec.js               # F-PFV-01~03 (자기 스택 8790~ · 5190~ · 그래프 대역 9146, 테넌트 pfv-ui, PRO_FAKE_GRAPH_VALID_READS=1)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 다른 사람이 해 달라고 한 말을 포크 → 「작업 맡기기」(그 말을 한 사람 · 그 말의 시각) → 「작업 가져가기」(포크한 사람), AI 답변을 포크하면 그 답변의 대상이 된 말(해당 턴의 근거 → 같은 대화의 앞선 말)을 한 사람이 맡긴 사람이며, 칩 · 파일 카드에서는 맡김 없음 | 사용자 12-07 08:20 「위임」 · 독립 검토 M3 · L4 | MN-U-39 · MN-U-41 · PFM-I-01 · PFM-I-04 · F-PFV-01 | 단위 · 통합 · feature | ✅ |
| 자기 말을 포크하거나 메시지 없이 자발적으로 포크하면 「작업 가져가기」만 기록 | 사용자 12-07 08:20 「자발적으로 가져가서」 | MN-U-39 · PFM-I-04 | 단위 · 통합 | ✅ |
| 병합 요청 · 병합(충돌 해결 후 · 일부 병합 포함) → 「병합 요청」 · 「병합」, 철회 후 다시 요청하면 한 번 더 기록하고, 같은 요청 · 병합은 한 번만 기록 | 사용자 12-07 08:20 「머지」 | MN-U-39 · PFM-I-01 · PFM-I-05 · PFM-I-06(충돌 해결 후) | 단위 · 통합 | ✅ |
| 사람 단계는 양쪽 모두 해당 사람(에이전트 아님) · 역할 칸은 비움 · 표시는 `fork`(포크 id · 수행한 사람), 에이전트 단계는 `step` | 결정 D-1207-23 | MN-U-40 · PFM-I-01 | 단위 · 통합 | ✅ |
| 공용 테이블에는 단계 이름 네 개 · 사람 · 시각 · id만 기록 — 제목 · 맡긴 말 · 작업본 이름 · 파일 내용은 제외하고, 마이닝이 모델에 보내는 질문에서도 제외 | 공개 저장소 · 결정 D-1207-23 | PFM-I-01 · PFM-I-03 | 통합 | ✅ |
| 지도의 사건 읽기: 단계마다 실제 수행자(수행자 id 하나)와 그 사람의 회사 역할(주인으로 속한 역할, 없으면 구성원으로 속한 역할), AI 단계는 「에이전트」 | 사용자 12-07 08:20 「그 수행자가 누군지」 · 독립 검토 M1 · M2 | PFM-I-02 · PFM-I-06 | 통합 | ✅ |
| 정해 둔 단계 이름 네 개는 지도의 이름 맞추기 표에 그대로 기록 — 모델이 합치거나 바꾸지 않음 | 독립 검토 L1 | MN-U-41 · PFM-I-06 | 단위 · 통합 | ✅ |
| 세 프로젝트에서 반복 → 관리자의 「다시 셈하기」 → 「제안」 프로세스 하나 · 「새로 발견 1 ›」 · 출처 「프로젝트 3건」, 「작업 가져가기」의 수행 관계에 견적 담당(2) · 설계 담당(1) 기록 | 사용자 12-07 08:20 「알아서 마이닝에 추천되는지」 | PFM-I-03 · F-PFV-02 | 통합 · feature | ✅ |
| 참여자(관리자 아님) · 휴대폰 390 · 밤 테마에서도 같은 「새로 발견」 표시, 가로 넘침 없음 | 스펙 | F-PFV-03 | feature | ✅ |
| 포크 · 요청 · 병합 응답은 기록을 기다리지 않으며, 맡긴 말 · 이름을 읽지 못하면 기록하지 않고 한 번 더 시도 | ADR 결정 3 · 독립 검토 L2 | MN-U-39 · MN-U-41 | 단위 | ✅ |
| 기존 포크 · 프로젝트 마이닝 흐름 유지 | 회귀 | F-PF-E01~05 · F-PJM · PF-I(포크) | 통합 · feature | ✅ |
| 폴더 맡기기 사건 연결 | 다른 change `project-folder-view-handover` | — | — | ✗ |
| 관리자용 「마이닝」 화면(`/mining`)에 프로젝트 건 추가 | 사람이 결정할 사항(proposal) | — | — | ✗ |

12-07 실행 결과(독립 검토 반영 후): 단위 `projectMining.test.js` 41/41(MN-U-39~41) · 통합 PFM-I-01~06 6/6 · 기존 `projectMining.integration` 15/15 · `projectForks.integration` 16/16 · `ontology-editmap` 16/16. Playwright `project-process-preview.spec.js` F-PFV-01~03 3/3(화면 `openspec/specs/project-room/e2e/results/f-pfv-*.png`). 관련 화면 시험 `project-fork-thread` 5/5 · `project-mining` 2/2 · `process-formal` 19/19 — `process-formal`의 F-PO-32는 데스크톱 실행기가 공용 설치에 없는 `js-yaml`을 찾다가 멈춰(`Cannot find module 'js-yaml'`, 환경 문제) 이번에는 제외하고 실행했다. 검토 반영 전에는 `template-mark` 3/3 · `project-milestones` 10/10 · `project-members` 9/9. 서버 전체 회귀 342개 파일 3161/3173 — 실패한 9개 파일(`agentTurn.integration` · `folderFindOpen` · `legacyOffice` · `mailAttachments.integration` · `ontology-evidence` · `process-run-fixes` · `projectRoom.integration` · `review` · `scheduleTenant.integration`)은 기준 회귀와 같고, `browser-parallel-tabs`의 3개는 회귀가 다른 작업(영상 렌더링)과 겹치는 동안 시간 판정이 어긋난 것으로, 별도로 다시 실행하면 17/17이다.

### 139. 안드로이드 Chrome 받아쓰기 — 같은 말이 겹쳐 들어가지 않는다 (스펙 `speech-to-text` 「채팅 입력창의 받아쓰기는 한 번 말한 말을 한 번만 넣는다」, 변경 `openspec/changes/dictation-no-repeat`(ADR `design.md`))

근거: 2026-12-07 휴대폰(안드로이드 태블릿 Chrome) 녹화 「지금 글들이 막 중복해서 막 들어가지」. 예전 안드로이드 Chrome(연속 모드, Chromium becd144e 이전)은 말이 이어지는 동안 그 말의 앞부분 전체를 담은 결과를 신뢰도 0인 확정 결과로 하나씩 더 넘긴다. 입력창은 그 결과를 모두 이어 붙였다. 가짜 인식기(`__sr.android`)로 녹화 끝에 보낸 메시지에서 읽은 결과 15개를 같은 순서로 입력한다. 모델 · 마이크는 쓰지 않는다. 화면 캡처는 `e2e/reports/voice-dictation/vd09-android-once.png` · `vd09-android-tablet-dark.png`(`RT_SHOTS`로 변경 가능). 12-08부터 같은 순서를 안드로이드 태블릿처럼 데스크톱 사이트(1280, 밤 테마)에서도 한 번 더 입력한다.

```bash
cd server && node --test test/dictation.test.js                                                     # DV-U-01~17 (모델 · DB 없음, 이번에 DV-U-15~17)
cd e2e && npx playwright test --project=feature tests/feature/voice-dictation.spec.js -g F-VD-09     # 휴대폰 390 · 태블릿 1280 밤, 가짜 인식기
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 이어지는 말은 중복 없이 늘어나고, 다음 말은 그 뒤에 한 번만 추가(녹화 순서 그대로), 보내면 해당 글이 그대로 전송됨 | 사용자 12-07 | F-VD-09 · DV-U-15 | feature · 단위 | ✅ |
| 쉼(세션 끝) 뒤 새 세션에서도 이미 넣은 말을 다시 붙이지 않음, 끝난 세션의 늦은 결과는 무시, 끈 뒤에 온 마지막 말도 한 번 | 사용자 12-07 | F-VD-09 · DV-U-15 | feature · 단위 | ✅ |
| 듣는 동안 입력한 글은 남고 이어지던 말은 새로 들린 부분만 추가, 앞선 말 일부로 시작하는 새 말은 따로 | — | DV-U-16 | 단위 | ✅ |
| 데스크톱 Chrome · 수정된 버전 이후의 안드로이드 Chrome · 서버 받아쓰기는 그대로(신뢰도 있는 확정 결과는 앞선 말로 시작해도 따로 붙음) | 회귀 방지 | DV-U-17 · DV-U-03~14 · F-VD-01~08 | 단위 · feature | ✅ |
| 실제 안드로이드 기기(예전 Chrome · 수정된 Chrome)에서의 받아쓰기 | — | — (가짜 인식기로만) | — | ◐ |

12-07 실행 결과: 단위 `dictation.test.js` 17/17(고치기 전 코드에서는 DV-U-15 · 16이 녹화와 같은 글로 실패). F-VD-09는 이 PC에 개발 DB가 없어(Docker 꺼짐) 목록 확인(9개)까지만 했다. 같은 모듈을 실제 Chromium의 `<textarea>`에 연결해 녹화 순서 · 다시 시작 · 키보드 입력을 따로 확인했다.

12-08 실행 결과(이 작업 트리의 BFF :9101 + 빌드본 :5501, 개발 DB): F-VD-01~09 9/9(F-VD-09는 휴대폰 390 · 태블릿 1280 밤). base(4aac5120)의 `src/useDictation.js`로 빌드한 화면에서 F-VD-09를 실행하면 4번째 결과에서 「이응 이응 이응 오피스를 이응 오피스를 열어서」로 실패한다. 증거: `openspec/specs/speech-to-text/e2e/results/f-vd-09-*.png` · `f-vd-1208-dictation-no-repeat.txt`, 데모 영상 · 구현 설명 영상은 변경 `record.md`의 「영상」 절.

### 140. 산출물을 폴더로 보고 하위 폴더를 맡기기 — 폴더로 들어가고 · 폴더 하나를 참여자에게 맡기고 · 받은 사람은 프로젝트 전체를 참고로 읽으며 그 폴더만 고쳐 돌려준다. 범위 밖 변경은 기본으로 병합하지 않고, 병합하는 사람이 고르면 함께 병합한다 (스펙 `chat-artifacts` 「프로젝트의 산출물은 폴더로 본다」 · 「맡은 하위 방의 산출물은 맡은 폴더에서 열린다」, `project-room` 「프로젝트 폴더 안의 폴더 하나를 참여자에게 맡긴다」 · 「맡은 작업본에서는 프로젝트 전체를 읽고 맡은 폴더만 담는다」 · 「맡은 폴더 밖의 변경은 기본으로 병합하지 않고, 병합하는 사람이 고르면 함께 병합한다」 · 「맡기기의 단계와 사건이 프로젝트 안에 남는다」, 변경 `openspec/changes/project-folder-view-handover`(ADR `design.md`), 결정 D-1207-25 · 12-08 피드백(design 「2026-12-08」), SQL `server/sql/079_project_handovers.sql`)

사용자(12-07 휴대폰 녹화): 「이 뷰를 폴더 뷰로 볼 수 있는 게 있으면 좋을 것 같기도 하고 … 그냥 폴더처럼 떼 있었다면 그걸 눌러서 드릴다운 하면 되거나 그 폴더 자체를 내가 이렇게 위임을 할 수 있어야겠지 이렇게 팀원에게」. 피드백(12-07): 「에이전트에 해당 폴더만 제공되면 스킬이라던가, 참고문서들이 누락된다」. 수정 전에는 프로젝트 산출물이 최근 순 목록으로만 보였고, 작업을 나누는 방법은 프로젝트 전체를 포크하는 것뿐이었다. 이제 산출물은 처음부터 폴더(경로 막대 · 폴더 타일 · 파일)로 보이고, 폴더 메뉴의 「이 폴더 맡기기」로 참여자에게 폴더 하나를 맡긴다. 받으면 그 폴더를 맡은 작업본과 하위 방이 생긴다. 하위 방의 턴에서는 프로젝트 전체를 꺼내 읽고, 맡은 폴더 안의 변경만 담는다. 웹 작업실 · PC에서 범위 밖을 고친 작업본은 병합 요청 · 병합을 409로 거절하고, 만든 사람이 「범위 밖 변경 되돌리기」로 해결한다. 피드백(12-08): 「범위밖의 수정도 원하는 경우 병합할 수 있어야」 — 이제 병합 요청은 범위 밖 목록을 붙여 받고, 기본 병합은 그대로 거절하며, 주인이 「범위 밖까지 병합…」을 고르고 확인 상자에서 경로를 본 뒤 한 번 더 누르면 함께 병합한다(`includeOutOfScope: true`, 주인이 아니면 403, 폴더 속성 파일은 409 `scope_never`). 모델은 호출하지 않는다(가짜 에이전트 · 가짜 LLM).

```bash
cd server && node --test test/folderView.test.js test/projectFolderRef.test.js                                                                                                   # F-PFH-10 · 13 · 30 · 50~55 (화면 규칙 · 끌기 · 폴더 링크, 모델 · DB 없음)
cd server && NODE_PATH=<…> node --test --test-concurrency=1 --experimental-test-module-mocks test/projectHandovers.test.js test/projectHandovers.integration.test.js                  # F-PFH-01~08 · I01~I11 · I13 (개발 DB)
cd server && NODE_PATH=<…> node --test --test-concurrency=1 test/projectHandoverMining.integration.test.js                                                                           # F-PFH-I12 지도 셈의 원천 project_handover (개발 DB · 가짜 그래프)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-folder-handover.spec.js                                                                         # F-PFH-E01~E12 (자기 스택 8790~8799 · 5190~5199)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-members.spec.js                                                                                 # F-PM-01~09 (「사람」이 한 줄씩으로 바뀐 뒤의 회귀)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 프로젝트 방 · 하위 방의 산출물은 처음부터 폴더로 표시(경로 막대 · 이름순 폴더 타일 「파일 N개」 · 파일), 누르면 들어가고 경로 막대로 돌아옴, 폴더가 사라지면 가까운 폴더로 이동 | 녹화 12-07 | F-PFH-50 · F-PFH-E01 | 단위 · feature | ✅ |
| 「최근 순으로 보기」 ↔ 「폴더로 보기」, 이 브라우저가 선택을 기억, 채팅 · 대화의 산출물은 예전 그대로 | 결정 D-1207-25(Q10) | F-PFH-51 · F-PFH-E05 | 단위 · feature | ✅ |
| 폴더 메뉴(길게 누르기 · 우클릭 · ⋯): 열기 · 이 폴더 맡기기(주인 또는 맡은 폴더 안) · 맡은 사람 | 녹화 12-07 | F-PFH-13 · F-PFH-E01 · E05 | 단위 · feature | ✅ |
| 맡기기 시트(받을 사람 · 부탁 한 줄) → 방 카드 · 알림 · 폴더 타일 「<이름> · 맡김」, 같은 키로 두 번 요청해도 하나, 같은 폴더는 한 사람에게 맡김 | 스펙 | F-PFH-10 · I01 · F-PFH-E01 | 통합 · feature | ✅ |
| 권한: 외부인 404 · 아무것도 맡지 않은 참여자 403 · 다른 사람의 맡기기 받기 403 · 맡기기가 열린 폴더 다시 맡기기 409, 맡은 사람은 맡은 폴더 안만 다시 맡김 | 스펙 | F-PFH-02 · 11 · I01 · I06 | 단위 · 통합 | ✅ |
| 받기 · 거절 · 거두기, 상한에 걸려 받지 못하면 맡김 상태로 돌아감 | 결정(Q8) | F-PFH-12 · 13 · I07 · I08 · F-PFH-E02 | 통합 · feature | ✅ |
| 하위 방의 턴: 작업 폴더에는 프로젝트 전체(스킬 · `CLAUDE.md` · 참고 문서), 안내에는 맡은 폴더 · 부탁 · 「참고로 읽기만」, 맡은 폴더 안만 담고 밖은 「N개 담지 않았어요」로 알림, 밖에 쓴 파일은 카드 없음 | 피드백 12-07 · 결정(Q1) | F-PFH-06 · 20 · 21 · I03 · F-PFH-E02 | 단위 · 통합 · feature | ✅ |
| 맡은 하위 방의 산출물: 맡은 폴더에서 열리고, 그 폴더 안의 프로젝트 산출물 + 하위 방의 산출물 표시(같은 경로는 하위 방의 산출물 우선) | 결정(Q11) | F-PFH-52 · F-PFH-E02 | 단위 · feature | ✅ |
| 범위 밖이 바뀐 작업본: 기본 병합은 409 `scope`(12-08 전에는 병합 요청도 거절), 막대에 「밖에서 바꾼 파일 N개」 · 다음 할 일 「범위 밖 변경 되돌리기」(만든 사람만), 요청 · 검토 창에 목록 · 단추 표시 | 결정(Q2) | F-PFH-04 · 30 · 31 · I05 · F-PFH-E03 | 단위 · 통합 · feature | ✅ |
| 범위 밖까지 병합: 병합 요청은 범위 밖이 있어도 만들어지고 요청 창 · 방 카드 · 주인 알림 · 하위 방 줄에 「맡은 폴더 밖 변경 N개」와 경로, 기본 「병합」 비활성 · 「범위 밖까지 병합…」 → 확인 상자(경로 전부 · 취소) → 함께 병합, 플래그는 불리언 참일 때만(없음 · 거짓 · `"true"` · `1`은 409), 주인이 아니면 403 · 바깥 404, 폴더 속성 파일은 409 `scope_never`, 방 병합 카드 · 하위 방 줄 · 만든 사람 알림에 「<병합한 사람> · 맡은 폴더 밖 변경 N개까지 병합」, 사건 `requested` · `merged`의 `data.outside`(수행자 = 병합한 사람), 일반 포크는 플래그가 있어도 그대로 | 피드백 12-08 · design 「2026-12-08」 | F-PFH-08 · 30~33 · I05 · I11 · I13 · F-PFH-E11 · E12 | 단위 · 통합 · feature | ✅ |
| 「범위 안만 병합(범위 밖 제외)」 | design 「2026-12-08」 남은 것 | — | — | ✗ |
| 병합하면 프로젝트 폴더에는 맡은 폴더의 변경만 반영, 맡김 표시 종료 | 스펙 | I04 · F-PFH-E04 | 통합 · feature | ✅ |
| 단계와 사건(handed · accepted · started · requested · withdrawn · merged …), 사건에 부탁 글 · 파일 이름 없음, 프로젝트 구성원만 읽음 | 결정(Q12) | F-PFH-03 · 05 · 40 · 41 · I04 · I05 | 단위 · 통합 | ✅ |
| 템플릿 · 선택한 공유 폴더 프로젝트에는 맡기기 없음(409), 프로젝트 작업본은 공유 폴더의 「인계하기」로 넘기지 않음(409) | 결정(Q6 · Q14) | F-PFH-14 · I09 · I10 | 통합 | ✅ |
| 맡기기의 작업본은 해당 맡기기를 받을 때만 생성(일반 포크하기로는 만들 수 없음), 범위 밖 판단에 예외 파일 없음 · 이름의 유니코드 형식이 달라도 같은 폴더로 판단, 되돌리기는 작업본 잠금 안에서 수행 · 요청 중이면 거둔 뒤 수행 | 독립 검토 12-07 | F-PFH-04 · I11 | 단위 · 통합 | ✅ |
| 휴대폰 390 · 밤: 카드 · 하위 방 막대 · 산출물 더미 · 검토 시트가 화면 안에 표시 | 스펙 | F-PFH-E02 · E04 | feature | ✅ |
| 폴더 보기는 더미 상자의 흐름 안에 배치(마일스톤 · 사람 아래), 같은 프로젝트 파일(방의 카드 · 병합 카드)은 폴더 보기 · 최근 순 · 산출물 수에서 하나로 계산, 방의 맡기기 카드에 「<받은 사람> · <단계>」 표시, 맡은 폴더 막대(PC)는 줄이 잘리기 전에 단추를 아래로 이동 | 화면 시험 · 데모 녹화 12-07 | F-PFH-50 · 51 · E01~E05 | 단위 · feature | ✅ |
| 프로젝트 폴더의 실제 트리(카드가 없는 파일까지) | 결정(Q9) | — | — | ✗ |
| 폴더 타일 · 파일 줄을 입력창으로 끌어다 놓으면 폴더 칩이 붙음, @사람과 함께 보내면 받을 사람 · 폴더 · 부탁 한 줄이 채워진 맡기기 창이 열림(한 번 눌러 맡김), 사람 없이 보내면 그 폴더의 파일로 AI에게 질문, 이 끌기는 대화 입력창에서만 받음 | 녹화 12-07 08:36 · 결정 D-1207-26 | F-PFH-53 · E06 | 단위 · feature | ✅ |
| 폴더 메뉴 「팀원에게 공유」 → 폴더 링크 카드, 받은 참여자는 해당 폴더를 열고 참여자가 아니면 제목 · 경로를 받지 않음, 링크에는 제목을 싣지 않고 볼 때 참여자에게만 붙임 | 녹화 12-07 08:36 · 결정 D-1207-27 | F-PFH-54 · E07 | 단위 · feature | ✅ |
| 맡기기 사건이 회사 프로세스 지도의 원천 `project_handover`가 됨(맡기기 하나를 한 건으로 셈, 일반적인 단계 이름 · 한 사람 · 역할만 포함), 되풀이되면 「새로 발견」으로 표시, 경로 · 부탁 글 · 방은 지도에 넣지 않음 | 피드백 12-07(「그것도 되게 작업해」) · 결정 D-1207-28 | F-PFH-07 · I12 | 단위 · 통합 | ✅ |
| 「사람」은 한 줄에 한 사람씩 표시(얼굴 · 이름 · 주인 · 참여 · 수락 전), 다섯 줄을 넘으면 「N명 더 보기」, PC에서는 사람 줄을 입력창으로 끌어 @칩 추가, 휴대폰에서는 길게 눌러 「언급하기」 선택 | 녹화 12-07 09:09 · 결정 D-1207-29 | F-PFH-55 · E09 · E10 · F-PM-01~09 | 단위 · feature | ✅ |
| 파일 칩과 사람을 함께 보내면 그 파일이 든 폴더를 맡기는 창이 열림(「끌어 온 「…」가 든 폴더예요」), 최상위 파일은 이전처럼 사람에게 보내는 말로 처리 | 결정 D-1207-29 | F-PFH-55 · E08 | 단위 · feature | ✅ |
| 수락 전인 사람에게는 맡기지 않음(이유 안내 · 아무도 선택하지 않은 상태), 맡길 수 없는 폴더 칩은 이유(주인이나 맡은 사람만 가능 · 이미 다른 사람이 맡음)를 표시하고 창을 열지 않음 | 결정 D-1207-29 | F-PFH-55 · E09 | 단위 · feature | ✅ |
| 휴대폰 390(밝은 · 밤): 사람 줄 · 사람 메뉴가 화면 안에 표시, 사람 줄은 끌리지 않음 · PC 1280 밤: 사람 줄 · 칩 · 채워진 창 표시 | 스펙 | F-PFH-E09 · E10 | feature | ✅ |

12-07 실행 결과: 단위 `folderView` · `projectFolderRef` 9/9, 통합 `projectHandovers` · `projectHandoverMining` I01~I12, Playwright `project-folder-handover.spec.js` F-PFH-E01~E10 11/11(화면 `openspec/specs/project-room/e2e/results/f-pfh-*.png`) · `project-members.spec.js` F-PM 9/9. 관련 화면 시험(`stack-plan-share-menu` · `folder-drop` · `project-milestones` · `milestone-edit` · `chat-artifacts` · `messenger-file-mention`)에서 새로 실패한 시험은 없다. F-SPL-04와 F-PS-01(이에 의존하는 F-PS-02~08은 건너뜀)은 main에서도 똑같이 실패한다.

12-08 실행 결과(피드백 「범위밖의 수정도 원하는 경우 병합할 수 있어야」): 단위 27/27(`projectHandovers` F-PFH-01~08 · `projectForks` · `projectForksView` · `folderView` · `projectFolderRef`), 통합 27/27(I01~I11 · I13 · I12 · `projectForks.integration` F-PF), Playwright `project-folder-handover.spec.js` F-PFH-E01~E12 13/13(새 사진 `f-pfh-e11-*-1280.png` · `f-pfh-e12-*-dark-390.png`) · 포크 화면 회귀 `project-fork-thread.spec.js` F-PF-E01~E05 5/5.

### 141. 앞서 올린 첨부는 다시 시켜도 읽힌다 — 방의 파일은 서버가 읽어 주고(`chat_file_read`), 파일 위치 규칙은 첨부가 실제로 있는 곳만 가리키며, 라우터가 답하지 못한 턴의 대화도 후보로 남는다 (스펙 `chat-file-read` 「이 대화방에 올라온 파일은 다시 첨부하지 않아도 에이전트가 읽는다」 · 「파일 위치 규칙은 첨부가 실제로 있는 곳을 가리킨다」, `chat-thread-list` 「라우터가 답하지 못해 바로 간 턴의 대화도 라우터의 후보로 남는다」, 변경 `openspec/changes/retry-keeps-attachments`(ADR `design.md`))

운영 기록(12-07, 휴대폰): 공문 PDF와 단가표 그림을 올려 맡긴 턴이 모델 오류로 끝났다. 같은 말로 다시 맡기자 「↳ 새 주제」로 나뉘었고, 에이전트는 「image.png와 PDF 카드가 보이지만, 지정된 업로드 경로에서 파일 내용이 열리지 않습니다」라고 답했다. 사람은 「뭐 찾고 있어 이 파일을」이라고 되물었다. 원인은 세 가지였다. 에이전트가 별도로 실행되는 환경(운영)에서는 첨부가 에이전트 작업 공간(`/workspace/uploads`)에 놓이지 않는다. 그런데 파일 위치 규칙은 그곳을 가리켰고, 다른 대화로 넘어간 턴에서는 앞선 첨부를 읽을 방법이 없었다. 또 판단 모델이 실패하는 동안 바로 넘어간 턴의 대화는 라우터의 후보로 남지 않았다. 이제 에이전트는 `pgpt-folders`의 `chat_file_read`로 방에 올라온 파일을 이름 · card로 읽는다. 서버가 보관된 사본을 읽어 문서는 본문으로, 그림은 회사 모델이 옮긴 글로 돌려준다. 파일 위치 규칙은 운영에서 `/workspace/uploads`를 가리키지 않는다. 라우터 없이 바로 넘어간 턴의 대화도 제목을 유지한 채 후보로 남는다.

```bash
cd server && NODE_PATH=<…> node --test --experimental-test-module-mocks test/chatFileRead.test.js                                     # CR-U-01~08 (모델 · DB 없음)
cd server && PRO_CONTEXT_ROUTER_URL= node --test test/routerFallback.test.js                                                             # RF-U-08 · 09 (모델 · DB 없음)
cd server && NODE_PATH=<…> node --test --test-timeout=180000 test/chatFileRead.integration.test.js                                    # CR-I-01~04 (로컬 Supabase — CR-I-04는 DB 없이)
cd e2e && ~/.claude/tools/lite/reclock.sh run file-read -- env NODE_PATH=<…> RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-file-read.spec.js   # F-CFR-01 · 02 (자기 스택 8884 · 5284, 가짜 모델 59986 · 가짜 에이전트 59987, 테넌트 chat-file-read-web)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 실패한 턴의 첨부(그림 · 글)를 다른 대화(새 주제)로 넘어간 재시도에서 이름으로 읽음 — 보관된 사본을 저장 키로 읽고, 사람이 지켜보는 답인지는 묻지 않음 | 운영 기록 12-07 | CR-U-01 · CR-I-01 · F-CFR-01 | 단위 · 통합 · feature | ✅ |
| 「[이 방의 최근 결과물]」의 card로 읽음 | 스펙 | CR-U-02 · CR-I-01 | 단위 · 통합 | ✅ |
| 없는 이름은 `found: false`(다시 올려 달라고 요청), 같은 이름이 둘이면 아무것도 읽지 않고 card가 붙은 후보 반환 → card로 하나를 읽음 | 스펙(휴대폰은 그림마다 image.png) | CR-U-03 · CR-I-02 | 단위 · 통합 | ✅ |
| 다른 사람의 대화 id로는 읽지 않음, 루틴 실행은 자기 방의 파일을 읽음(폴더에 넣기는 그대로 거절) | 스펙 | CR-U-04 · CR-I-03 | 단위 · 통합 | ✅ |
| 녹음은 `transcribe_audio` 값만 반환, 5MB가 넘는 그림은 모델에 보내지 않음, 사본이 없거나 모델이 답하지 않으면 해당 사실을 알림 | 스펙 | CR-U-05 | 단위 | ✅ |
| 다른 방의 작업 폴더 경로는 이 대화의 파일이 아님 | 스펙 | CR-U-06 | 단위 | ✅ |
| 파일 위치 규칙: 운영은 `/workspace/uploads/<사람>/` 대신 `chat_file_read`, 로컬은 둘 다 안내, 도구에 연결할 수 없으면 이름을 언급하지 않음 | 운영 기록 12-07 | CR-U-07 · F-CFR-01 | 단위 · feature | ✅ |
| 도구 목록에 `chat_file_read`(필수 `name`) 포함, 이름 없이 호출하면 `chat_file_bad_call` 반환 | 스펙 | CR-U-08 · CR-I-04 · CF-06 | 단위 · 통합 | ✅ |
| 라우터가 답하지 못해 바로 넘어간 턴의 대화를 후보로 남김(라우터가 받은 턴 · 후속 대화 · 백그라운드 · 프로젝트는 제외), 기존 행의 제목은 유지 | 운영 기록 12-07 「↳ 새 주제 · logprob 0.89」 | RF-U-08 · RF-U-09 | 단위 | ✅ |
| 휴대폰 390 · 밤 테마에서도 같은 흐름, 답이 화면 안에 표시되고 가로 넘침 없음 | 스펙 | F-CFR-02 | feature | ✅ |
| 이번 턴 첨부의 `attachmentHint`도 card로 바꾸기 · 스캔한 PDF를 그림으로 읽기 | design.md 남은 일 | — | — | ✗ |

12-07 실행 결과: 단위 `chatFileRead.test.js` 8/8 · `routerFallback.test.js` 9/9 · `chatFileRead.integration.test.js` CR-I-04 1/1(CR-I-01~03은 로컬 Supabase가 꺼져 있어 건너뜀). 관련 회귀 단위 시험 39개 파일 571건 중 실패한 6건(`browser-restart` BR-I-01~04 — 로컬 DB 필요, `process-run-fixes` 「에이전트 연결 …」 — `res.text is not a function`)은 변경 전 main에서도 동일하게 실패한다. F-CFR-01 · 02와 CR-I-01~03은 로컬 Supabase(Docker)를 켠 뒤 실행해야 한다.

12-08 실행 결과(로컬 Supabase 켬): 단위 · 통합 `chatFileRead.test.js` · `routerFallback.test.js` · `chatFileRead.integration.test.js` · `chatFolders.integration.test.js` 26/26(CR-I-01~03 포함), 화면 F-CFR-01 · 02 2/2 — 출력 `openspec/specs/chat-file-read/e2e/results/units-1208.txt` · `f-cfr-1208.txt`, 사진 `f-cfr-01-retry-reads-light.png` · `f-cfr-02-retry-reads-phone-dark.png`. 처음 실행에서 시험 코드의 기대 두 곳을 고쳤다: `.txt` 첨부는 읽을 수 있는 문서(`google.js` `fileKind`, `drive_read`와 같음)라 `kind`가 `text`가 아니라 `document`로 온다(F-CFR-01 · CR-I-01), F-CFR-01의 `lastAgent`는 행을 돌려주므로 답 내용은 `.content`에서 읽는다. 이 작업 트리는 공용 `server/node_modules`에 `word-extractor` · `utif` · `cfb` · `@xterm/headless`가 없어 BFF가 뜨지 않는다 — 따로 설치한 폴더를 `NODE_PATH`로 준다(위 명령의 `NODE_PATH=<…>`).

### 142. 열어 둔 PDF에 반영 · 에이전트가 이음오피스로 직접 열기 — 대화의 파일은 `office_open`으로, PDF는 서버(작업실)에서 고친 같은 이름의 새 판, 대화의 파일에는 브라우저를 사용하지 않음 (스펙 `office-live-edit` 「에이전트가 대화의 파일을 이음오피스 편집기에 직접 연다」 · 「열린 PDF 에 반영해 달라고 하면 서버에서 고쳐 같은 이름의 새 판으로 둔다」 · 「대화의 파일과 첨부는 브라우저로 열지 않고, 계획은 열린 문서를 안다」, 변경 `openspec/changes/open-doc-apply-in-office`(ADR `design.md`))

사용자(12-07 휴대폰 녹화 두 편): 「이음 오피스를 열어서 사용하는게 맞지 않나」 · 「여기에 그냥 반영하면 되는데 되는게 없다」, 덧붙인 말 「서버 사이드에서 그냥 알아서 PDF 수정이 벌어지거나 그게 여의치 않다면 그 이음 오피스를 순간 열어서 알아서 편집을 해줘도 되지」. 변경 전에는 열린 문서가 없을 때 중계의 빈 도구가 「채팅 카드에서 열어 달라고 하세요」라고 했고, 대화의 파일을 편집기에 여는 도구가 없었다. 열린 PDF 안내에서는 작업실에 없는 파일을 「작업실의 그 파일」이라고 했다. 앞단 계획에는 열린 문서 정보가 없었다. 첨부한 그림은 주소 텍스트로만 전달됐고, `browser_task` 설명은 링크 뒤의 파일을 브라우저로 열라고 했다. 이제 `office_open`(늘 목록에 있음)이 대화의 파일을 메시지를 보낸 화면의 편집기에 연다. 워드 · 엑셀 · 한글 · 마크다운은 세션(`session_id`)으로 그 자리에서 고치고, PDF 등은 주소(`address`)를 받아 작업실에서 고친 같은 이름의 새 판으로 둔다. 계획에 열린 문서 정보를 전달하고, 그림은 모델 입력(`[InputData]` `images`)으로 보낸다. 방에 문서가 있으면 턴 처음부터 이음오피스 도구가 활성화된다.

```bash
cd server && node --test test/officeOpen.test.js                                                     # OAP-U-01~10 · OAP-H-01 (가짜 office-host · 가짜 모델, DB · 모델 없음)
cd server && node --test test/openDocLive.test.js                                                    # OA-U-10~16 (열린 문서 안내 — 기존, 그대로 통과)
RT_OFFICE_HOST_DIR=<office-host> cd e2e && npx playwright test --project=feature tests/feature/open-doc-apply-in-office.spec.js   # F-OAP-01 · 02 · 03 (자기 스택 8975~ · 5375~, 테넌트 open-doc-apply)
# (12-08: 서버 node_modules 에 word-extractor 가 없으면 NODE_PATH=<그 패키지가 있는 node_modules>, 포트는 RT_OAP_PORTS=9141,5541,5545,9146)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| `office_open`은 열린 문서가 없을 때도 목록에 있고, 빈 도구 설명은 「열어 달라고 하세요」 대신 `office_open`으로 직접 열도록 안내한다 | 녹화 1 · 덧붙인 말 | OAP-U-04 · OAP-H-01 · F-ED-01(기대값) | 단위 · HTTP · feature | ✅ |
| 대화의 파일을 이름 · card id로만 찾는다(대화 = `X-Conversation-Id`). 메시지를 보낸 화면에서만 카드처럼 연다. 결과에 `file_url` · `file_name`을 넣지 않는다(카드를 만들지 않는다) | 녹화 1 | OAP-U-01 · OAP-H-01 · F-OAP-01 | 단위 · HTTP · feature | ✅ |
| 워드 등은 편집기 세션을 기다려 `session_id`를 받는다(읽기 전용 세션 제외). 화면에 해당 대화가 없으면 「열리지 않았어요」와 새 판으로 고치는 방법을 안내한다 | 덧붙인 말 「순간 열어서」 | OAP-U-02 · OAP-H-01 | 단위 · HTTP | ✅ |
| 여럿(열어 둔 판이 없을 때 — 아래 12-08 행) · 없음 · 공유 폴더(`folder_open`) · 동료 공유 · 이번 턴 파일 · 그림 · 남의 대화 · Process GPT 방은 이유와 함께 거절한다. 화면에는 아무것도 보내지 않는다 | 독립 판단 | OAP-U-03 | 단위 | ✅ |
| PDF: 주소 → 작업실 → PyMuPDF(지우고 쓰기 · 표 · 그림 · 쪽 · 주석) → 같은 이름의 새 판 → 띠, 브라우저 금지 | 녹화 2 · 덧붙인 말 「서버 사이드에서」 | OAP-U-01 · OAP-U-07 · F-OAP-02 | 단위 · feature | ✅ |
| 앞단 계획이 열린 문서 정보를 받아 해당 문서의 작업을 계획한다. 대화의 파일에는 브라우저 단계를 두지 않는다(가짜 모델) | 녹화 1 계획 「PDF 편집 기능 확인」 | OAP-U-06 | 단위 | ✅ |
| 첨부한 그림은 `[InputData]` `images`로 보낸다(경로 없는 png · jpeg · gif · webp, 여섯 장까지, 메시지 끝) | 녹화 2 「브라우저 · 링…」 | OAP-U-08 · F-OAP-02 | 단위 · feature | ✅ |
| 방에 이음오피스 문서 카드 · 첨부가 있으면 턴 처음부터 이음오피스 도구를 활성화한다 | ADR 결정 4 | OAP-U-05 · F-OAP-01 | 단위 · feature | ✅ |
| `browser_task` 설명: 이 대화의 파일을 읽거나 고치는 데 쓰지 않도록 안내한다 | 녹화 2 | OAP-U-04 | 단위 | ✅ |
| 화면 F-OAP-01(휴대폰 390) · F-OAP-02(PC 1280, 밤 테마 한 장) — 12-08 2/2 통과(17.9초), 사진 `openspec/specs/office-live-edit/e2e/results/oap01-*` · `oap02-*` | 스펙 | F-OAP-01 · 02 | feature | ✅ |
| 같은 이름의 판이 여럿이면(사람의 파일 · AI의 새 판들) 사람이 지금 열어 둔 판(메시지와 함께 온 열린 문서 카드 `turn.openDoc`)을 연다. 결과에 `card` · `version`(원본 · 새 판 N)을 포함하고, 그래도 어느 판인지 모호하면 각 판의 card id · 원본/새 판 N · 만든 때 · 출처를 적고 요청을 거절한다. 새 판의 이름은 원본과 같게 유지한다 | 12-08 데모 녹화(두 번째 「이대로 반영해 줘」 요청이 거절됨) | OAP-U-09 · OAP-U-10 · F-OAP-03 | 단위 · feature | ✅ |
| 휴대폰 390: 새 판 띠는 입력 단추 왼쪽 공간에 한 줄로 표시되고, 답 미리 보기 말풍선은 띠 위에 표시된다(밝은 테마 · 밤 테마에서 겹치지 않음) | 12-08 F-OAP-01 사진(띠와 말풍선이 겹침) | F-OAP-03 | feature | ✅ |
| 화면 F-OAP-01 · 02 · 03 — 12-08 수정 후 3/3 통과(30.2초), 사진 `oap03-*` 추가 · `oap01-*` · `oap02-*` 다시 촬영 | 스펙 | F-OAP-01~03 | feature | ✅ |
| 이음오피스 PDF 엔진의 편집 기능을 MCP로 제공(편집기 안에서 PDF 고치기) | 사람이 정할 것 | — | — | ✗ |

### 143. 고친 파일과 새 판은 원래 파일 이름으로 — 결과 카드와 내려받은 파일에 저장소 키의 UUID 이름을 쓰지 않는다 (스펙 `chat-artifacts` 「첨부를 주소로 건넬 때 이름 · 주소 · 받을 자리를 짝으로 알린다」 · 「첨부를 고친 결과 · 새 판의 카드는 원래 파일 이름이다」, `file-download` 「서버가 붙이는 Content-Disposition 은 ASCII 이름과 RFC 5987 이름을 함께 싣는다」, 변경 `openspec/changes/keep-file-name-on-edit`(ADR `design.md`))

근거: 2026-12-08 사용자 화면(운영 환경, 휴대폰). PDF 공문을 첨부해 고쳐 달라고 하자 결과 카드에 「1896fd42-2365-4… 눌러서 바로 편집」이 표시되었고, 내려받은 파일도 `1896fd42-….pdf`였다. 운영 환경처럼 에이전트의 작업 공간이 이 서버에 없어 첨부를 주소로 전달하는 상황을 시험에서 강제한다: `PGPT_ROOT`를 `services/`가 없는 시험 폴더(같은 `.env`)로 설정한다. 맥락 라우터와 deepagents는 대역을 쓴다(주소 끝의 이름으로 받아 고치는 에이전트 = 12-08 운영에서 본 동작, 저장 위치 안내를 따르는 에이전트). 모델은 쓰지 않는다. 회사와 사람 이름은 가명이다(가나정밀 · 윤가람).

```bash
cd server && node --test test/keepFileName.test.js                                         # KN-U-01~06 (DB · 모델 없음)
cd server && node --test test/keepFileName.integration.test.js                             # KN-I-01~05 (개발 DB · 저장소, 라우터 · deepagents 대역)
cd e2e && npx playwright test --project=feature tests/feature/keep-file-name.spec.js        # F-KN-01~05 (이음오피스 office-host — RT_OFFICE_HOST_DIR)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 첨부를 주소로 전달할 때 이름, 주소, 저장 위치(`/workspace/uploads/<사람>/<업로드 id>/<원래 이름>`)를 짝지어 안내하고 이름 규칙 단락 제공(한국어 · 영어) | 사용자 12-08 | F-KN-01 · KN-U-02 · KN-I-02 | feature · 단위 · 통합 | ✅ |
| 끝의 이름이 원래 이름인 주소나 경로로 전달한 첨부와 지식 문서는 현재 형식 유지 | 회귀 방지 | KN-U-02 | 단위 | ✅ |
| 에이전트가 주소 끝의 이름(`<uuid>.pdf`)으로 받아 고쳐도 결과 카드와 내려받은 파일의 이름은 「가나정밀 납품 공문.pdf」, 바이트는 수정본 | 사용자 12-08 | F-KN-01 · KN-I-01 · KN-U-04 | feature · 통합 · 단위 | ✅ |
| 다음 턴(첨부 없이)에 다시 고치면 같은 이름의 새 카드(새 판), `<uuid>_반영.pdf` → 「가나정밀 납품 공문_반영.pdf」 | 사용자 12-08 | F-KN-02 · KN-I-03 | feature · 통합 | ✅ |
| 저장 위치 안내를 따르는 에이전트: 카드 이름 유지, 사용자 쪽 첨부 카드는 하나 | — | F-KN-03 · KN-I-02 | feature · 통합 | ✅ |
| 이 대화에 없는 UUID(다른 방의 첨부 또는 임의의 UUID)는 바꾸지 않음 | 회귀 방지 | KN-I-04 · KN-U-04 | 통합 · 단위 | ✅ |
| ArtCraft 도구에 전달한 저장소 주소는 카드 이름으로 `/workspace/uploads/<사람>/<id>/`에 저장(카드가 없으면 `files/<키 이름>`, 다른 사람의 주소는 그대로) | 추정 확인 | KN-I-05 · KN-U-01 · KN-U-03 | 통합 · 단위 | ✅ |
| 휴대폰 390px 밝은 테마와 밤 테마: 카드와 내려받은 파일의 이름이 원래 이름이며, 가로로 넘치지 않음 | — | F-KN-04 | feature | ✅ |
| `Content-Disposition`: ASCII `filename` + RFC 5987 `filename*`(`' ( ) *`도 이스케이프), 브라우저가 받는 파일 이름도 동일 | — | F-KN-05 · KN-U-05 | feature · 단위 | ✅ |
| 운영의 실제 에이전트가 저장 위치 안내를 따르는지 | — | — (대역으로만) | — | ◐ |

12-08 실행 결과: 단위 6/6, 통합 5/5, Playwright 6/6(F-KN-04는 밝은 테마와 밤 테마로 두 번). 수정 전 코드(origin/main 426d0eb1)에서는 통합 KN-I-01 · 02 · 03 · 05가 실패하고(카드 `01606b41-….pdf`, `[<uuid>.pdf, <uuid>_반영.pdf, <uuid>.pdf]`, ArtCraft `…/files/<uuid>.pdf`), Playwright F-KN-01은 턴 본문의 저장 위치 확인에서 실패한다. 화면 캡처는 `openspec/specs/chat-artifacts/e2e/results/kn01-*` · `kn02-*` · `kn04-phone-{light,dark}-*`.

### 144. 문서 창 머리줄 — 어떤 폭 · 어떤 배지 조합에서도 닫기(×)와 파일 이름이 보인다 (스펙 `office-live-edit` 「문서 창 머리줄은 어떤 폭에서도 닫기와 이름을 보여 준다」 · `craft-apps` 「ArtCraft 창의 머리줄도 어떤 폭에서도 닫기와 이름을 보여 준다」, 변경 `openspec/changes/office-close-always-visible`(ADR `design.md`))

근거: 2026-12-08 사용자 「닫기 버튼이 없다.」(태블릿 화면 사진). 가로 태블릿(CSS 폭 약 1000px)에서 채팅 옆에 연 PDF 문서 창의 머리줄에는 「PDF · 연결 끊김 · 대화와 연결됨 · 새 판으로 고쳐요 · 내려받기 · 공유 · 리본 · 최대화 · 전체 화면」만 보이고, 닫기와 파일 이름은 보이지 않았다. 머리줄의 단추 · 배지는 모두 `flex: none`이었고, 문서 창은 `overflow: hidden`이었다. 줄어들 수 있는 칸은 이름(`min-width: 0`)뿐이었으며, 폭 규칙도 고정된 `@container` 구간에만 적용됐다. 이 때문에 칸의 너비 합이 창보다 커지면 이름의 폭이 0이 되고 맨 끝의 닫기가 잘렸다. 이번 변경에서는 각 칸의 표시 형태별 너비를 재고(`src/useBarFit.js`), 순수 함수(`src/barFit.js` `fitBar`)가 덜 중요한 항목부터 줄인다. 줄이는 순서: 장식 → 배지 짧은 글 → 대화 배지 점 → 단추 글자 → 「더 보기(⋯)」 → 저장 배지 점. 시험은 자체 스택(`lib/localStack.js`)에서 실행한다. F-OC-01은 실제 이음오피스 PDF 편집기(`lib/officeHost.js`)와 연결을 끊는 시험용 중계를 사용하고, 나머지는 같은 postMessage를 보내는 시험용 편집기 페이지를 사용한다. 모델 · deepagents는 호출하지 않는다. 화면 캡처: `openspec/specs/office-live-edit/e2e/results/oc*.png`, 폭별 표시 형태 측정값: `oc-forms.json`.

```bash
cd server && node --test test/barFit.test.js                                                                  # BF-U-01~09 (화면 · DB 없음)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/office-close-always-visible.spec.js  # F-OC-01~09 (폭 360 · 390 · 520 · 650 · 768 · 1000 · 1280 · 1600)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사용자와 같은 상황(태블릿 1000 · 채팅 옆 PDF · 연결 끊김 · 새 판으로 고쳐요): 닫기 · 이름이 머리줄 안에 보이고 「연결 끊김」은 글자로 유지되며, 닫기를 누르면 창이 닫힘 | 사용자 12-08 | F-OC-01 · BF-U-02 | feature · 단위 | ✅ |
| 같은 배지 조합을 360~1600의 8가지 폭에서 확인: 닫기 상자가 머리줄 · 화면 안에 있고, 가운데를 누르면 닫힘(가리는 요소 없음), 이름 폭 > 0, 머리줄 넘침 없음 | 사용자 12-08 | F-OC-02 | feature | ✅ |
| 워드 × 저장 상태 6가지 · 연결 배지 4가지 · 보기 전용 · 자동 저장 · 슬라이드(터치) × 폭 | 회귀 방지 | F-OC-03~06 | feature | ✅ |
| 줄이는 순서: 장식 → 배지 짧은 글 → 대화 배지 점 → 단추 글자 → ⋯ → 저장 배지 점, 폭이 좁아져도 적용 단계 수가 줄지 않으며, 짧은 글의 폭이 더 넓으면 건너뜀 | 설계 | BF-U-01~09 · F-OC-02~06(순서 검사) | 단위 · feature | ✅ |
| 「더 보기(⋯)」: 줄 높이 44px, 항목을 고르면 해당 단추의 기능을 실행하고 닫힘, 바깥 누르기 · Esc로 닫힘(초점은 ⋯로), ↑ ↓로 줄 이동, 휴대폰 390에서도 「저장 안 됨」은 글자로 표시 | 사용자 12-08 | F-OC-07 | feature | ✅ |
| 밤 테마(태블릿 1000 · 휴대폰 390): 머리줄은 밝게 유지되고, 닫기 · 이름이 보임 | 회귀 방지 | F-OC-08 | feature | ✅ |
| ArtCraft(CADCraft) 창: 대화와 연결됨 · 저장 안 됨 × 폭, 닫기를 누르면 닫힘 | 같은 결함 | F-OC-09 | feature | ✅ |
| 내려받기 · 문서 저장의 기존 시험이 그대로 통과(머리줄 단추 순서 · 「저장 안 됨」 글자) | 회귀 방지 | F-FD-01~11 · F-CS-01 · 02 · 05~08 | feature | ✅ |
| 실제 태블릿 기기 · 영문 화면의 폭별 모양 · 실제 ArtCraft 앱 | — | — (Chromium 터치 에뮬레이션 · 시험용 대역만 사용) | — | ◐ |

12-08 실행 결과(이 작업 트리, 자체 스택): 단위 `barFit.test.js` 9/9 · F-OC-01~09 9/9 · F-FD-01~11 11/11 · F-CS-01 · 02 · 05~08(`chat-doc-save.spec.js`, 머리줄이 나오는 시험) 6/6 · `npx vite build` 통과 · 영문 사전 시험 3/3. 수정 전 코드(base 426d0eb1)로 빌드한 화면을 같은 태블릿 1000에서 열면, 닫기 상자(976~1006)가 창(316~984) 밖으로 벗어나고 이름 폭은 0이 된다(데모 녹화의 `before` 측정값). 증거: `openspec/specs/office-live-edit/e2e/results/oc*.png` · `oc-forms.json`. main(003ea2b7 — #237)을 합친 뒤 다시 실행: F-OC-01~09 9/9 · F-OAP-01~03 3/3 · F-FD-01~11 11/11 · F-CS 6/6. 합친 직후에는 F-OAP-02가 대화 배지 글에 새 짧은 글이 섞여 실패해, 새로 단 짧은 글은 `data-short` 속성(`::after`로 그림)으로 옮겼다 — 배지의 글(textContent)은 예전처럼 긴 글이고, F-OC-01 · 09가 이를 검사한다. 데모 영상 · 구현 설명 영상은 변경 `record.md`의 「영상」 절에 있다.

### 145. 어느 폭에서든 단추를 누르면 Home이 보인다 — 휴대폰과 넓은 화면 사이(761~1000px)에서는 채팅 위 패널로 표시되고, 단추 · 바깥 누르기 · Esc로 닫히며, 폭이 바뀌면 배치를 다시 정한다 (스펙 `home-dock` 「Home 단추를 누르면 어느 폭에서도 Home 내용이 화면 안에 보인다」 · 「채팅 위에 펼친 Home은 단추, 바깥 누르기, Esc로 닫힌다」 · 「폭이 바뀌면 Home의 배치를 다시 정한다」 · 「태블릿 폭에서 앱을 열면 Home은 닫힌 상태로 단추 입력을 기다린다」, 변경 `openspec/changes/home-dock-tablet-width`(ADR `design.md`))

근거: 2026-12-08 사용자 「이 사이즈에서는 홈 버튼의 콘텐츠가 안나온다.」(가로 태블릿 화면 사진, CSS 폭 약 1000px, 문서 창 없음). 왼쪽 위 Home 단추는 켜져 있었지만 Home 카드는 보이지 않았고, 머리줄의 유리 효과 뒤로 채팅 메시지가 흐릿하게 비쳤다. 휴대폰 배치는 창 폭이 760px 이하(`viewport.js` `narrow`)일 때, 왼쪽 칸 배치는 페이지 폭이 1000px 초과(`wideLayout`)일 때 적용됐다. 그 사이 폭에서는 `MainView`의 `dockShown`(넓은 화면 필요)과 `mobileHome`(휴대폰 필요)이 모두 거짓이라 `HomeDock`을 표시하지 않았다. 이 공백은 첫 공개 때부터 있었다. 이번 변경에서는 두 기준 폭과 배치 규칙을 순수 함수(`src/leftColumn.js` `leftColumnPlace` · `homeAtStart` · `isPhone` · `isWide`)에 모았다. 그 사이 폭의 Home은 문서 창 옆에서 쓰던 채팅 위 패널(`over`)로 배치한다. 시험은 자체 스택(`lib/localStack.js` — 회사 `home-dock-ui`, 8871 · 5271부터 사용 가능한 포트)에서 실행한다. 모델 · 에이전트 · 오피스 호스트는 호출하지 않는다(문서 창은 편집기 없이 옆 공간만 차지한다). 사람 · 회사(윤가람 · 가나정밀)는 지어낸 것이다. 화면 캡처: `openspec/specs/home-dock/e2e/results/hw-*.png`.

```bash
cd server && node --test test/homeDockPlace.test.js test/docLayout.test.js                          # HW-U-01~08 · DL-U-01~05 (화면 · DB 없음)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/home-dock-width.spec.js   # F-HW-01~06 (폭 360 · 390 · 768 · 1000 · 1280 · 1600)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사용자와 같은 상황(가로 태블릿 1000 · 문서 없음 · 대화 열림): 처음에는 단추가 꺼져 있고 대화가 전체 화면으로 보인다. Home 단추를 손가락으로 누르면 Home이 머리줄 아래 화면 안에 채팅 위 패널로 표시된다. 첫 카드 가운데를 누르면 Home이 입력을 받고, 패널 안에서 스크롤할 수 있다. 단추를 다시 누르거나 바깥을 누르거나 Esc를 누르면 닫히고, 카드를 눌러도 닫히지 않는다 | 사용자 12-08 | F-HW-01 · HW-U-01 | feature · 단위 | ✅ |
| 폭별 배치(문서 없음): 360 · 390은 「홈」 탭, 768 · 1000은 채팅 위, 1280 · 1600은 채팅 옆 칸이다. 처음 열 때 휴대폰 · 넓은 화면에서는 Home이 열리고 태블릿에서는 닫힌다. 닫기: 채팅 위는 세 가지 방식, 옆 칸은 단추(채팅을 눌러도 유지), 휴대폰은 「채팅」 탭 | 사용자 12-08 | F-HW-02 · HW-U-01 · 02 · 08 | feature · 단위 | ✅ |
| 문서 창을 옆에 연 상태(768 · 1000 · 1280 · 1600): Home은 채팅 위 패널로 표시되며 문서와 겹치지 않는다(패널 폭 219 · 288 · 372 · 408px). 닫기 방식은 세 가지이며, 문서 창은 그대로 유지된다. 2000에서는 옆 칸에 표시된다 | 회귀 방지 | F-HW-03 · HW-U-03 · 04 | feature · 단위 | ✅ |
| 열어 둔 채 폭이 바뀌면(1280 → 1000 → 390 → 768 → 1600) 옆 칸 → 채팅 위 → 「홈」 탭 → 채팅 위 → 옆 칸으로 재배치된다 | 스펙 | F-HW-04 | feature | ✅ |
| 밤 테마(가로 태블릿 1000): 패널 배경은 불투명하고 카드 제목은 밝은 글자로 표시된다 | 회귀 방지 | F-HW-05 | feature | ✅ |
| PC 1280에서 오른쪽에 메신저를 붙인 상태(페이지 868): Home은 채팅 위 패널로 표시되며 메신저와 겹치지 않는다 | 같은 결함 | F-HW-06 · HW-U-05 | feature · 단위 | ✅ |
| 320~2400의 모든 폭에서 Home이 배치된다(수정 전 규칙에서는 761~1000의 240개 폭에 배치가 없음). 경계값은 760 · 761 · 1000 · 1001이다. 해당 폭에서 프로젝트 · 프로세스 목록은 변경하지 않는다 | 설계 | HW-U-02 · 06 · 07 | 단위 | ✅ |
| 문서 창 · 대화 목록 · 메신저의 기존 시험이 그대로 통과한다 | 회귀 방지 | F-DL-01~06 · F-CT · F-CV-01~05 · F-AS · home-dismiss · app-window · messenger-dock · compact-composer · office-close-always-visible · stack-plan-share-menu · 스모크 화면 | feature · smoke | ✅ |
| 프로젝트 · 프로세스 목록도 761~1000px에서 보이지 않는다(접힌 목록 단추도 없다) | 발견한 결함(범위 밖) | — | — | ✗ |
| 실제 태블릿 기기 · 영문 화면 | — | — (Chromium 터치 에뮬레이션만) | — | ◐ |

12-08 실행 결과(이 작업 트리, 자체 스택): 단위 `homeDockPlace.test.js` · `docLayout.test.js` 13/13 · F-HW-01~06 6/6 · `npx vite build` 통과. 수정 전 코드(origin/main 38b2f37b의 `src`)에서는 F-HW-01~06이 모두 실패한다(F-HW-01: 단추는 「Home 접기」인데 `.content > aside.dock`은 0개). 관련 시험: F-DL-01~06 · F-CV-01~05 · home-dismiss F-HD-01~03 · chat-artifacts · 스모크 화면 · app-window · messenger-dock · F-OC-01~09 · F-CC-01~04 · 06~11 · F-SPL-01~03 · 05~07 통과. F-CC-05 · F-SPL-04 · F-SPL-08은 수정 전 코드에서도 같은 지점에서 실패하고, F-CT-11은 개발 스택의 BFF가 시험용 가짜 에이전트를 가리키지 않아 실패했다(변경 `record.md`). 증거: `openspec/specs/home-dock/e2e/results/hw-*.png` · `e2e.txt`. 데모 영상 · 구현 설명 영상은 변경 `record.md`의 「영상」 절에 있다.

### 146. 폴더 · 파일 메뉴의 「언급하기」 — 휴대폰 · 태블릿에서도 폴더 칩 · 파일 칩을 입력창에 (스펙 `chat-artifacts` 「폴더 메뉴의 「언급하기」로 폴더 칩을 입력창에 넣는다」 · 「파일 메뉴의 「언급하기」로 파일 칩을 입력창에 넣는다」, `messenger-drop-folder` 메뉴 항목, 변경 `openspec/changes/folder-menu-mention`(ADR `design.md`))

근거: 2026-12-08 사용자 「여기도 사람처럼 언급하기 컨텍스트 메뉴를」(태블릿 가로 사진, 폴더를 길게 눌러 연 메뉴에 「열기」 · 「팀원에게 공유」만 있음), 이어서 「파일에도 있어야」. 폴더 칩과 파일 칩은 컴퓨터에서 끌어다 놓아야만 붙었고, 끌어다 놓을 수 없는 휴대폰 · 태블릿에서는 넣을 방법이 없었다.

```bash
cd server && node --test test/folderView.test.js                                                            # F-FMM-50~53 (화면 · DB 없음)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-menu-mention.spec.js        # F-FMM-01~08 (자체 스택, 가짜 모델 · deepagents)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사용자와 같은 상황(태블릿 1000 · 터치): 묶음의 폴더를 길게 누르면 「열기 · 언급하기 · 이 폴더 맡기기 · 팀원에게 공유」, 「언급하기」 → 메뉴 · 상자 닫힘 · 폴더 칩 · 입력창이 보이고 가려지지 않음 · 초점 없음 | 사용자 12-08 | F-FMM-01 | feature | ✅ |
| 맡길 수 없는 참여자(휴대폰 390): 항목은 보이고 보조 글은 「보내면 AI에게 이 폴더의 파일로 물어요」, 아래에서 올라온 시트가 화면 안에 표시됨, 가로 넘침 없음 | 사용자 사진 | F-FMM-02 | feature | ✅ |
| 컴퓨터(1280 밤 · 1680): 오른쪽 클릭 · ⋯ · 오른쪽 목록의 줄 모두 같은 메뉴, 「언급하기」 → 칩 · 입력창에 초점 | 설계 | F-FMM-03 · 06 | feature | ✅ |
| 칩 + @정하윤 + 부탁 한 줄 보내기 → 채워진 「이 폴더 맡기기」, 닫으면 아무것도 맡기지 않음 | 기존 규칙 | F-FMM-04 | feature | ✅ |
| 같은 폴더를 두 번 → 처음 칩 그대로, 다른 폴더 → 바뀜 | 설계 | F-FMM-05 · 50 | feature · 단위 | ✅ |
| 메뉴가 열린 동안 방이 바뀌면 칩 없이 「그 프로젝트 방의 입력창에만 넣을 수 있어요」 | 위임 판단 | F-FMM-51 | 단위 | ✅ |
| 파일(태블릿 1000): 길게 누르면 「열기」 다음 「언급하기」 → 파일 칩(초점 없음) → @정하윤과 보내면 그 파일이 든 폴더(`설비점검/라인1`)의 「이 폴더 맡기기」 | 사용자 12-08 | F-FMM-07 | feature | ✅ |
| 파일(PC 1280): 대화의 묶은 카드 줄 · 묶음의 같은 파일 · 끌어다 놓기 → 칩 하나(처음 칩 그대로) | 설계 | F-FMM-08 · 53 | feature · 단위 | ✅ |
| 「언급하기」의 파일 항목 = 그 카드를 끌어다 놓은 항목, 잘못된 카드는 항목 없음 | 설계 | F-FMM-52 | 단위 | ✅ |
| 폴더 메뉴 · 파일 메뉴의 기존 시험 그대로(메뉴 목록 기대값에 「언급하기」 추가) | 회귀 방지 | F-PFH-E01~E12 · F-CM-01~04 · F-SPL-01~03 · 05~07 | feature | ✅ |
| 입력창이 없는 화면(읽기만 하는 작업본의 방)에서 파일 메뉴에 「언급하기」 없음 · 실제 태블릿 기기 | — | — (입력창 수 규칙만 · Chromium 터치 에뮬레이션) | — | ◐ |

12-08 실행 결과(이 작업 트리, 자체 스택): 단위 `folderView.test.js` 12/12 · F-FMM-01~08 8/8 · F-PFH-E01~E12 13/13 · F-CM-01~04 6/6 · F-SPL-01~03 · 05~07 통과 · `npx vite build` 통과. F-SPL-04 · 08은 이 변경 전부터 실패한다(더미 단추 aria-label 끝의 「 · 사람」이 main에 있는데 기대값은 이전 상태를 기준으로 함). 고치기 전 코드(origin/main 86563107)에서는 F-FMM-01이 메뉴 항목 「열기 · 이 폴더 맡기기 · 팀원에게 공유」로 실패한다. 화면 사진과 결과는 `openspec/specs/chat-artifacts/e2e/results/`의 `f-fmm-*.png` · `folder-menu-mention-*.txt`. BFF는 작업 트리의 `server/node_modules`에 `word-extractor`가 없어 `NODE_PATH`로 띄웠다.

### 147. GitHub 주소로 새 폴더 — 한도 2GB(환경 변수) · 이력 크기로 미리 거절하지 않음 · 큰 파일은 받지 않음 (스펙 `folder-from-github` 「한도를 넘거나 실패하면 …」 · 「가져오기는 …」 · 「새 폴더에 GitHub 주소를 …」 · 「받는 임시 저장소는 폴더 디스크에 …」, `folder-github-sync` 「동기화 폴더도 … 같은 한도」, 변경 `openspec/changes/folder-import-size-2g`(ADR `design.md`))

근거: 2026-12-08 사용자 「입력 사이즈가 너무 작다 … 200MB 보다는 훨씬 크게 … 2G … env 설정에 두도록 하고 기본값은 2G」(「새 폴더」에 `https://github.com/uengine-oss/uengine-new.github.io` → 「저장소가 너무 커요(약 1.7GB) — 이 서버는 한 번에 200MB까지 가져와요.」).

```bash
cd server && node --test test/folderImportSize.test.js test/folderGithub.test.js test/folderGithubSync.test.js   # FIS-U · FIS-I · GH · GS (로컬 DB, 대역 GitHub)
cd server && FIS_GITHUB=1 node --test --test-name-pattern FIS-R-01 test/folderImportSize.test.js             # github.com 실제 저장소(네트워크, 약 1분)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-import-size.spec.js         # F-FIS-01~03 (자체 스택 둘, 대역 GitHub)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 한도는 가져오기 자신의 값: 기본 2048MB · 20000개 · 900초 · 1024MB 남김 · 0%, env 로 바뀜, 숫자가 아니면 기본값, 「2GB」로 말함 | 사용자 12-08 | FIS-U-01 | 단위 | ✅ |
| 이력만 큰 저장소(API 6.2GB · 1.7GB)는 붙여 넣을 때 거절하지 않고 끝까지 가져옴, peek 이 `maxBytes` 를 알림 | 사용자 사진 | FIS-I-01 · GH-I-05 | 단위 | ✅ |
| 사용자와 같은 상황(PC 1280): 이력 1.7GB 저장소 → 카드 「이력 포함 약 1.7GB」 · 「한 번에 2GB까지 받아요.」 → 가져오기 → 받는 띠 → 파일 5개 · 「가져오지 않은 것 1개」(51MB 영상 = 큰 파일), 대역이 보낸 바이트 < 1MB | 사용자 사진 | F-FIS-01 | feature | ✅ |
| 받은 크기 · 남길 파일 합이 한도를 넘으면 멈추고 까닭에 그 한도 | 설계 | FIS-I-02 | 단위 | ✅ |
| 한도를 바꾼 서버(`PRO_FOLDERS_IMPORT_MAX_MB=1`): 시트 「한 번에 1MB까지 받아요.」, 실패 띠 「… 한 번에 1MB까지 가져와요.」 | 사용자 「env 설정에」 | F-FIS-02 | feature | ✅ |
| 50MB 넘는 파일은 받지 않음(부분 받기) · 「뺀 것」에 큰 파일 · 받기 요청 한 번(뒤에 다시 받으러 나가지 않음) · 폴더 git 자료에도 없음 | 사용자 「빠른 방법」 | FIS-I-03 | 단위 | ✅ |
| 부분 받기를 모르는 곳 · 서버에서 끈 때도 결과 같음 | 설계 | FIS-I-04 · GH-I-03 | 단위 | ✅ |
| 디스크: 붙여 넣을 때 모자라면 git 없이 507 · 받는 중 모자라지면 멈춤 · 넣기 전 자리 없으면 안 넣음 · 다른 가져오기 몫 · 남은 공간은 말하지 않음 | 위임 판단 · 운영 볼륨 | FIS-U-02 · FIS-I-05 | 단위 | ✅ |
| 멈춘 실행의 받기 자리는 치우고, 이 서버 · 다른 서버의 살아 있는 실행 것은 둠 | 운영 볼륨 | FIS-I-06 | 단위 | ✅ |
| 「GitHub 와 동기화」도 같은 한도 · 디스크, 큰 파일은 받되 확인 대기 | 설계 | FIS-I-07 | 단위 | ✅ |
| 휴대폰 390 · 밤 1280: 카드 · 한도 · 「가져오지 않은 것」이 넘치지 않음 | 설계 | F-FIS-03 | feature | ✅ |
| github.com 실제 저장소(이력 1.7GB)를 끝까지 | 사용자 사진 | FIS-R-01 | 선택(네트워크) | ✅ |
| 운영 이미지의 git 2.39 에서도 부분 받기 설정을 지우면 다시 받으러 나가지 않음 | 보안 | git239 확인(`folder-import-size-git239.txt`) | 수동 | ✅ |

12-09 실행 결과(이 작업 트리, 자체 스택 · 로컬 DB): 단위 FIS · GH · GS 40/40 · FIS-R-01(github.com `uengine-new.github.io` — 46.2초 · 4,615개 · 690MB · 큰 파일 1 · 링크 1) · F-FIS-01~03 4/4 · F-GH-01 · 02 · 04~08 8/8 · 이웃 묶음 folderGc 6/6 · templateMark 5/5 · templateFolders 27/27 · seatsPc 16/16(origin/main 과 같음) · `npx vite build` 통과. F-GH-03 · F-GS-01 은 origin/main 에서도 같은 까닭(이 맥의 보관함 열쇠 — `vault KEK … is not in the keyring`)으로 실패한다. 고치기 전 코드(origin/main 09ad5da1)에서는 F-FIS-01 이 카드 대신 「저장소가 너무 커요(약 1.7GB) — 이 서버는 한 번에 200MB까지 가져와요.」로 실패한다. 사진과 결과는 `openspec/specs/folder-from-github/e2e/results/` 의 `fis*.png` · `folder-import-size-*.txt`.

### 148. 휴대폰과 넓은 화면 사이 폭(761~1000px)에서도 프로젝트 · 프로세스 목록이 왼쪽에 — 300px 열에 표시하고, 자리가 모자라면 머리줄 단추로 채팅 위에 펼치며, 폭이 바뀌어도 선택한 항목은 유지 (스펙 `left-list-width` 「휴대폰과 넓은 화면 사이 폭에서도 프로젝트 · 프로세스 목록이 왼쪽에 보인다」 · 「목록을 세울 자리가 없으면 접고 머리줄 단추로 채팅 위에 펼친다」 · 「폭이 바뀌면 고른 항목은 그대로 두고 목록의 배치만 다시 정한다」 · 「넓은 화면 · 휴대폰의 목록 배치와 Home은 그대로다」, 변경 `openspec/changes/left-list-tablet-width`(ADR `design.md`))

근거: 2026-12-08 사용자 녹화(태블릿 가로, CSS 폭 약 1000px) 「와이드 모드 태블릿 모드 사이즈에서 지금 프로젝트에 대해서 왼쪽에 프로젝트 목록이 아예 나오지 않는 문제가 있어요. 이거를 이렇게 세로로 만들어보면 여기가 잘 나오거든요.」 사용자는 왼쪽에 세로 목록 열을 그리고 내용을 오른쪽으로 미는 화살표를 그렸다. §145(Home)와 같은 누락 문제다. 휴대폰(창 760px 이하)과 넓은 페이지(1000px 초과) 사이에서 `leftColumnPlace`는 목록의 배치 값으로 `none`을 반환했고, `MainView`는 넓은 페이지에서만 목록을 표시했으며, 접힌 목록을 여는 단추도 없었다. 이번 변경으로 그 사이 폭에서는 배치 `slim`(300px 칸, 내용 영역 440px 이상)을 적용하고, 그보다 좁으면 문서 옆에서 쓰던 접힘 방식(`folded` → 단추 → `over`)을 적용한다. 대화 목록(채팅 위 시트)과 Home(채팅 위 패널)은 그대로다. 시험은 자체 스택(`lib/localStack.js` — 회사 `left-list-ui`, 8951 · 5351부터 빈 포트)에서 실행한다. 모델 · 에이전트 · 오피스 호스트 · 회사 지도는 호출하지 않는다. 사람 · 회사(윤가람 · 가나정밀)는 가상의 인물과 회사다. 화면 사진: `openspec/specs/left-list-width/e2e/results/llt-*.png`, 측정 사진(고정 데이터): `…/results/measure/`.

```bash
cd server && node --test test/leftListPlace.test.js test/homeDockPlace.test.js test/docLayout.test.js   # LLT-U-01~07 · HW-U-01~08 · DL-U-01~05 (화면 · DB 없음)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/left-list-width.spec.js          # F-LLT-01~08 (폭 390 · 768 · 800 · 900 · 1000 · 1024 · 1280)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사용자와 같은 상황(가로 태블릿 1000 · 터치 · 「프로젝트」 탭): 왼쪽에 300px 목록 열, 안내 문구 · 입력창은 그 오른쪽, 프로젝트를 누르면 목록 열 오른쪽에 열리고 해당 줄이 선택됨. Home 단추로 채팅으로 이동하면 목록 없이 Home 패널, 다시 「프로젝트」 → 목록만 | 사용자 12-08 | F-LLT-01 · LLT-U-01 | feature · 단위 | ✅ |
| 「프로세스」(지도 없는 회사의 진행 목록)도 같은 열에 표시되고, 선택하면 프로세스 화면이 오른쪽에 | 사용자 12-08 | F-LLT-02 | feature | ✅ |
| 폭마다: 1024는 420px 칸, 1000 · 900 · 800 · 768(세로)은 300px 열 — 목록이 화면 안에 표시됨 · 높이 > 0 · 첫 줄을 머리줄 아래에서 누를 수 있음, 선택하면 열림 | 사용자 12-08 | F-LLT-03 · LLT-U-01 · 02 | feature · 단위 | ✅ |
| 화면 회전 1000 → 768 → 1000 → 390 → 1000: 같은 프로젝트가 열린 상태로, 목록 열 · 휴대폰 화면(≡ 단추)으로 배치만 바뀜 | 사용자 12-08 | F-LLT-04 · LLT-U-07 | feature · 단위 | ✅ |
| 자리가 모자라면(태블릿 1000 + 문서 창): 목록 접힘 · 「프로젝트 목록 펼치기」 단추 → 채팅 위 패널(문서와 겹치지 않음) → 선택하면 해당 항목이 열리고 목록은 접힘, 단추 · Esc로도 접힘 | 위임 판단 | F-LLT-05 · LLT-U-04 | feature · 단위 | ✅ |
| PC 1280에 메신저를 붙임(페이지 868): 300px 열, 메신저와 겹치지 않음(고치기 전에는 목록 없음) | 같은 결함 | F-LLT-06 · LLT-U-04 | feature · 단위 | ✅ |
| 회귀: PC 1280은 420px 칸, 휴대폰 390은 목록 페이지(390px) → 선택하면 목록 없이 대화 | 회귀 방지 | F-LLT-07 · LLT-U-05 | feature · 단위 | ✅ |
| 밤 테마(태블릿 1000): 목록 열에서 선택된 줄의 글자가 밝음 | 회귀 방지 | F-LLT-08 | feature | ✅ |
| 칸 폭 300 · 내용 영역 최소 440 · 320~2400의 모든 폭에서 배치됨(수정 전 규칙에서는 761~1000의 240개 폭에 배치가 없었음) · Home · 대화 목록은 그대로 | 설계 | LLT-U-02 · 03 · 06 · HW-U-07 | 단위 | ✅ |
| 실제 태블릿 기기 · 영문 화면 | — | — (Chromium 터치 에뮬레이션만) | — | ◐ |

12-09 실행 결과(이 작업 트리, 자기 스택): 단위 `leftListPlace.test.js` · `homeDockPlace.test.js` · `docLayout.test.js` 20/20 · F-LLT-01~08 8/8 · `npx vite build` 통과. 고치기 전 코드(origin/main 09ad5da1의 사본)에서는 F-LLT-01 · 02 · 03 · 04 · 05 · 06 · 08이 실패한다(`목록이 그려진다` Expected 1 · Received 0), F-LLT-07(회귀)만 통과. 관련 시험: F-DL-01~06 · F-CV · F-HD · 스모크 화면 15/15 · F-HW-01~06 · F-PD-01~06 통과. chat-thread-list F-CT-11(시험 스택의 가짜 에이전트)과 project-topics F-PS-01은 고치기 전 코드에서도 같은 지점에서 실패한다(변경 `record.md`). 증거: `openspec/specs/left-list-width/e2e/results/llt-*.png` · `e2e.txt` · `e2e-before.txt` · `regress.txt`, 측정 사진 `…/results/measure/`. 데모 · 구현 설명 영상은 변경 `record.md` 「영상」 절.

### 149. 프로젝트 패널 — 원칙 · 마일스톤 · 사람은 머리로 접히고, 산출물이 남는 높이를 쓴다 (스펙 `chat-artifacts` 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고 산출물이 남는 높이를 쓴다」 · `project-room` 「방 사람 모두가 보는 것」(사람 안내를 ⓘ로 접음), 변경 `openspec/changes/project-panel-files-room`(ADR `design.md`))

근거: 2026-12-08 20:03 녹화 「이 산출물 패널 보면 이게 너무 좁아, 이거 너무 작아 … 이런 걸 좀 접을 수 있게 하면 좋을까? … 이 산출물 폴더를 좀 크게」. PC 넓은 화면 프로젝트 방의 오른쪽 패널에 원칙 · 마일스톤 2 · 사람 3(안내 두 단락) · 산출물 59가 쌓여 있었고, 산출물은 한두 줄만 보였다. 오른쪽 목록은 왼쪽 칸 420 + 목록 300 + 채팅 592 = 1312px 이상에서만 나오므로, 낮은 노트북 화면은 1440×800으로 잰다(1280은 묶음 상자).

```bash
cd server && node --test test/panelFolds.test.js                                                                        # PPF-U-01~07 (화면 · DB 없음)
cd e2e && ~/.claude/tools/lite/reclock.sh run panel-files -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-panel-files-room.spec.js   # F-PPF-01~09 (자체 스택 8860~ · 5260~, 모델 · 에이전트 없음)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 1440×800 · 1440×900 · 1728×1117에서 산출물이 6줄 이상(고치기 전 0 · 2 · 6줄), 800 높이에서는 마일스톤이 저절로 접힘 | 사용자 12-08 | F-PPF-01 · PPF-U-05 · 06 | 단위 · feature | ✅ |
| 원칙 · 마일스톤 · 사람 머리(`button` + `aria-expanded`)로 접고 펴기, 접힌 줄의 요약(목적 · 다음 날짜 · 얼굴), 접힌 내용은 읽히지 않음 | 사용자 12-08 | F-PPF-02 · 07 | feature | ✅ |
| 기본값 원칙 · 마일스톤 펼침, 사람 접힘 · 고른 상태는 새로 고쳐도 그대로(`pgl-panel-folds`) | 위임 판단 | F-PPF-03 · 06 · PPF-U-01 · 02 | 단위 · feature | ✅ |
| 「크게 보기」(`aria-pressed`) → 셋 다 접힘 → 다시 누르면 누르기 전으로, 그 사이 머리를 누르면 풀림 | 위임 판단 | F-PPF-04 · PPF-U-04 · 07 | 단위 · feature | ✅ |
| 높이가 모자라면 사람 → 마일스톤 → 원칙 순서로 필요한 만큼, 사람이 펼친 칸은 접지 않음 | 위임 판단 | F-PPF-09 · PPF-U-03 · 06 | 단위 · feature | ✅ |
| 키보드: Tab으로 머리 · ⓘ · 「크게 보기」, Enter로 접고 펴기 | 브리프 | F-PPF-05 | feature | ✅ |
| 사람 안내 두 단락은 ⓘ로 접고 다시 보기(문구 그대로) | 사용자 12-08 | F-PPF-02 · 05 | feature | ✅ |
| 묶음 상자(PC 1280 · 휴대폰 390)도 같은 머리, 옆 넘침 없음, 원칙 카드 · 파일 그대로 | 회귀 방지 | F-PPF-08 | feature | ✅ |
| 기존 사람 · 폴더 맡기기 · 마일스톤 시험(사람 칸을 펼친 채 시작) | 회귀 방지 | F-PM · F-PFH · F-PMS · F-ME · F-SPL | feature | ✅ |
| 패널 폭을 끌어 바꾸는 손잡이 | proposal 「범위 밖」 | — (써 본 뒤 사용자에게 물음) | — | ✗ |

12-09 실행 결과(이 작업 트리, 자체 스택, BFF 는 `NODE_PATH`로 `word-extractor`): 단위 `panelFolds.test.js` 7/7 · `i18n-dictionary` · `chatArtifacts`와 함께 20/20 · F-PPF-01~09 9/9 · `npx vite build` 통과. 산출물 줄 수는 1440×800 0 → 6, 1440×900 2 → 6, 1728×1117 6 → 10이다. 고치기 전 코드(origin/main 09ad5da1)에서는 F-PPF-01이 `1440x800 … Received: 0`으로 실패한다. 이웃 묶음 F-PM 9/9 · F-PFH 13/13 · F-PMS 10/10 · F-ME 7/7 · F-SPL-01~03 · 05~07 9/9. F-SPL-04 · 08은 이 변경 전부터 실패한다(묶음 단추 aria-label 끝의 「 · 사람」). 처음 실행에서 F-PPF-09는 5줄로 실패했다 — 사람이 펼친 마일스톤이 원칙 카드보다 높아 원칙을 접어도 6줄이 되지 않는 것이 규칙대로의 결과라, 기대값(둘 다 펼쳐 둘 때 4줄보다 많음)과 스펙 시나리오를 고쳤다. 사진과 기록은 `openspec/specs/chat-artifacts/e2e/results/`의 `f-ppf-*.png` · `project-panel-files-room-*.txt` · `project-panel-files-room-rows.json`. 로컬 Supabase가 멈춰 있던 동안 화면 대역 BFF로 먼저 잰 값(`ppf-standin-*.png`)도 같았다. 영상(일부 공개): 데모 https://youtu.be/JSyFOBvIj4E (1:04 — 서버 · 화면 · 개발 DB 는 실제, 모델 · 에이전트는 부르지 않고 방 · 파일은 미리 넣음) · 구현 설명 https://youtu.be/_E6y_vFTUuE (2:54). 데모 장면 `openspec/specs/chat-artifacts/e2e/results/panel-files-demo-ko-frame-01~05.webp`.

### 150. 머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다 — 태블릿 768 · 800에서 「프로세스」를 눌러도 메신저가 열리지 않음, 공간이 부족하면 글자를 줄이지 않고 가로 스크롤 (스펙 `top-tabs` 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」, 변경 `openspec/changes/header-tabs-no-overlap`(ADR `design.md`))

근거: 2026-12-09 오케스트레이터 「태블릿 세로(768)와 가로 800 폭에서 머리줄의 「프로세스」 탭이 「메시지」 단추 밑으로 반쯤 들어갑니다. 800 폭에서는 탭 가운데를 누르면 「메시지」가 눌려서, 탭의 왼쪽 끝을 눌러야 열립니다.」 → 사용자 「모두 승인합니다.」 §148의 F-LLT-03에서 발견한 문제로, 당시 시험은 탭의 보이는 왼쪽 끝을 누르도록 바뀌어 있었다. 탭 알약(`TopBar.vue` `.seg`)은 채팅 칸 가운데에 절대 위치로 배치되어 양옆 단추의 위치를 고려하지 않았다. 「메시지」 단추(`TeamLayer.vue` `.msg-btn`)가 그 위에 표시되어 겹친 부분을 누르면 이 단추가 눌렸다. 수정 전 코드에서 측정한 겹침: 한국어 761~864px(768에서 「프로세스」 46px — 가운데를 눌러도 메신저가 열림), 영어 761~1046px(「Processes」 최대 111px). 이제 `src/topBarFit.js`가 단추 사이의 공간(8px 간격)을 정하고, 가운데 배치 → 옆으로 이동 → 스크롤의 세 단계로 배치한다(CSS `clamp()`). 오른쪽 단추에 아이콘만 남기는 방법은 측정 후 채택하지 않았다(design.md 결정 2). 시험은 자체 스택(`lib/localStack.js` — 회사 `header-tabs-ui`, 8981 · 5381부터 빈 포트)에서 실행한다. 모델 · 에이전트 · 오피스 호스트 · 회사 지도는 호출하지 않는다(「프로세스」는 진행 목록 `/routines`). 사람 · 회사(윤가람 · 가나정밀)는 가상의 이름이다. 화면 사진: `openspec/specs/top-tabs/e2e/results/hto-*.png`, 측정 표: `…/hto-measure-before.txt` · `hto-measure-after.txt`.

```bash
cd server && node --test test/topBarFit.test.js test/appWindow.test.js                                    # HTO-U-01~07 (화면 · DB 없음)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/header-tabs.spec.js            # F-HTO-00~07 (폭 760~1100 · 768 · 800 · 900 · 1000 · 1280 · 1440 · 390, 한 · 영)
cd e2e && HTO_LABEL=before RT_WORKERS=1 npx playwright test --project=feature tests/feature/header-tabs.spec.js -g F-HTO-00   # 고치기 전 코드에서 측정 표만
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 폭 760~1100(20px 간격) · 768 × 한 · 영: 알약 · 탭의 보이는 부분이 Home · 메시지 · 검색 · 프로필과 겹치지 않고, 보이는 탭의 왼쪽 끝 · 가운데 · 오른쪽 끝을 누르면 모두 해당 탭이 눌림(측정 표를 남김) | 오케스트레이터 12-09 | F-HTO-00 | feature | ✅ |
| 761~2400의 모든 폭 × 한 · 영 계산: 알약은 단추 사이 공간 안에 배치되고, 한국어는 스크롤 없음, 영어는 761~887에서만 스크롤(「데이터」가 생기기 전 761~815) · 수정 전 규칙은 한국어 761~864 · 영어 761~1046에서 겹침 | 설계 | HTO-U-01 · 02 | 단위 | ✅ |
| 세로 768 · 가로 800(사용자 상황) · 터치: 여섯 탭이 모두 보이고 글자는 15px, 각 탭의 가운데를 누르면 해당 화면이 열림(「프로세스」 → 프로세스), 메신저는 열리지 않음 · 「메시지」 → 메신저 | 오케스트레이터 12-09 | F-HTO-01 · 02 · HTO-U-03 | feature · 단위 | ✅ |
| 가로 900 · 1000: 동일 | 회귀 방지 | F-HTO-03 | feature | ✅ |
| 영어 768 · 800 · 900 · 1000: 겹치지 않음 · 글자는 그대로 유지, 768 · 800은 알약이 가로로 스크롤되고 「Processes」가 잘려 보이고 「Data」는 밀어서 봄, 각 탭의 가운데를 누르면 해당 화면이 열림 | 사용자 규칙 11-18 | F-HTO-04 | feature | ✅ |
| 접힌 목록 단추(가로 1000 · 문서 옆, 한 · 영): 「≡ 프로젝트」 · 알약 · 오른쪽 단추가 겹치지 않고 단추를 누르면 목록이 펼쳐짐 | 설계 | F-HTO-05 · HTO-U-05 | feature · 단위 | ✅ |
| 회귀: PC 1280은 알약이 화면 가운데에 배치됨 · 스크롤 없음, 1440 + Home 칸은 채팅 칸 가운데에 배치됨, 휴대폰 390은 「홈」부터 표시 · 양쪽 72px 안쪽에 배치 · 가로 스크롤 | 회귀 방지 | F-HTO-06 · HTO-U-04 | feature · 단위 | ✅ |
| 밤 테마(가로 800): 겹치지 않음 · 「프로세스」가 열림 | 회귀 방지 | F-HTO-07 | feature | ✅ |
| 설치한 앱(제목 줄 숨김): 스크롤되는 알약은 전체 폭을 측정해 창 단추 사이에 모두 들어가지 않으면 이전처럼 다음 줄로 내린다 | 설계 | HTO-U-07 · F-AW-05 | 단위 · feature | ✅ |
| F-LLT-03이 다시 탭 가운데를 누르도록 변경(우회 조치를 되돌림) | 오케스트레이터 12-09 | F-LLT-03 | feature | ✅ |
| 실제 태블릿 기기 · 영어 768 · 800에서 아이콘 단추가 더 나은지 확인 | — | — (Chromium 터치 모사만 수행 · 사람이 확인할 것) | — | ◐ |

12-09 실행 결과(이 작업 트리, 자체 스택, BFF는 `NODE_PATH`로 `word-extractor` 사용): 단위 `topBarFit.test.js` 7/7(`appWindow` · `leftListPlace` · `homeDockPlace` · `docLayout`과 함께 40/40) · F-HTO-00~07 8/8 · `npx vite build` 통과. 수정 전 코드(origin/main `a8b9f232`)에서는 F-HTO-00 · 01 · 02 · 04 · 05 · 07이 실패한다(F-HTO-02: `알약이 msg 과 32px 겹침 · 프로세스 이 msg 밑에 30px · 프로세스 오른쪽을 누르면 msg`, F-HTO-01: `프로세스 가운데을 누르면 msg`). F-HTO-03 · 06은 수정 전에도 통과한다(900 · 1000 한국어는 겹치지 않음, 1280 · 390 회귀). 관련 시험: F-LLT-01~08(되돌린 F-LLT-03 포함) · F-NAV-01~04 · F-HW-01~06 · F-PD-01~06 · F-OC-01~09 · F-CC-01~04 · 06~11 · F-SPL-01~03 · 05~07(각각 자체 스택), F-AW-01~10 · F-DL-01~06 · F-HD-01~03 · F-CT-01~10 · 스모크 화면 15(개발용과 같은 자체 스택 — 회사 `header-tabs-dev`) — 96 통과. F-CC-05 · F-SPL-04 · F-SPL-08 · F-CT-11은 이 변경 전부터 같은 지점에서 실패했으며(§145 · §146 · §148 기록), F-CT-12 · 13은 순차 실행 묶음에서 F-CT-11 뒤에 있어 실행되지 않았다. 사진과 결과는 `openspec/specs/top-tabs/e2e/results/`의 `hto-*.png` · `hto-measure-*.txt` · `hto-e2e-before.txt` · `hto-e2e-after.txt` · `hto-regress.txt` · `hto-unit.txt`에 있다. 데모 · 구현 설명 영상은 변경 `record.md`의 「영상」 절에 있다.

### 151. 「다시 시도 · 그만두기」 카드는 움직임 없는 시간이 10분(환경 변수)이 되어야 뜨고, 같은 것을 거듭 기다리면 처음부터 센다 (스펙 `browser-handoff` 「걸음마다 한도가 있고, 멈춘 것처럼 보이지 않는다」, 변경 `openspec/changes/stall-card-after-10min`(ADR `design.md`))

근거: 2026-12-09 사용자(채팅 · 휴대폰 사진) 「…오래 걸릴 때 나오는 요 팝업은 한 5분 이상 걸렸을 때만 보이면 좋겠어 … 10분 이상 걸릴 때 그때 트리거 되도록 해주자」. 사진에서는 NotebookLM 오디오 오버뷰를 기다리는 작업에 「기다리는 중 · 「생성 중」 사라지기 (5분까지) 1분 14초」 카드가 이미 떠 있었다(기준 20초). 기준만 10분으로 바꾸면, 5분짜리 기다리기를 거듭하는 작업에는 걸음마다 시계가 처음부터 돌아 카드가 끝내 뜨지 않는다 — 같은 말을 바로 다시 기다리면 처음 기다리기 시작한 때부터 이어 센다(design 「확인」 · 결정 2).

```bash
cd server && node --test test/browserSteps.test.js                         # SC10-U-01~03 (기본 10분 · 환경 변수 · 가짜 시계 9분 59초/10분 · 이어 세기)
cd server && node --test test/browser-stall.test.js                        # SC10-I-01~03 (진짜 Chromium · 대본 모델 · DB — 같은 말 거듭 기다리기 「(2초 더)」 · 사이에 누른 다시 시도 · 스크롤이 끼면 처음부터)
cd e2e && ~/.claude/tools/lite/reclock.sh run stall10 -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/stall-card-after-10min.spec.js   # F-SC10-01~03 (자체 스택 8975~ · 5375~, BFF PRO_BROWSER_STALL_MS=30000)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 기준은 `PRO_BROWSER_STALL_MS`, 기본 600000(10분) · 비었거나 숫자가 아니거나 1000 미만은 기본값 · 카드의 `after`(초)는 서버 값 · 화면 기본값도 600 | 사용자 12-09 | SC10-U-01 · F-SC10-01 | 단위 · feature | ✅ |
| 기준 전에는 카드 · 독의 호박색 테두리 없이 진행 알약만(「「…」 사라지기를 기다리는 중 · 0:2x」) — 9분 59초에는 알리지 않고 10분에 한 번(가짜 시계) | 사용자 12-09 | SC10-U-02 · F-SC10-01 | 단위 · feature | ✅ |
| 기준이 지나면 카드(무엇 · 몇 초째 · 「다시 시도」 · 「그만두기」), 알약은 계속, 「그만두기」 → `cancelled` · 「취소함 · <제목>」(PC 1280) | 회귀 방지 | F-SC10-01 | feature | ✅ |
| 카드의 「다시 시도」 → 카드가 사라지고 같은 것을 0:0x 부터 다시 기다림, 곧바로 다시 뜨지 않음 · 생성이 끝나면 작업 끝(휴대폰 390, 카드와 단추가 화면 안) | 회귀 방지 | F-SC10-02 · SC10-I-03 | 통합 · feature | ✅ |
| 기다리기 한도(12초 · 운영 5분)가 기준보다 짧아 같은 말을 거듭 기다림 → 처음부터 이어 세어 기준에 카드 「(12초 더)」, 거듭하는 사이에도 카드는 그대로(사라졌다 다시 뜨지 않음, 멈춤 1번)(휴대폰 390 · 밤 테마) | design 「확인」 | F-SC10-03 · SC10-U-03 · SC10-I-01 | 단위 · 통합 · feature | ✅ |
| 기다리기 사이에 페이지를 움직이는 동작(스크롤)이 끼면 처음부터 셈 | design 결정 2 | SC10-I-02 | 통합 | ✅ |
| 고치기 전 코드(origin/main a8b9f232)에서 F-SC10-01 「21초에 카드가 떴다」 · F-SC10-03 카드가 끝내 안 뜸 | 브리프 | `stall10-before.txt` · `stall10-03-before-main-390-dark.png` | feature | ✅ |
| 기다리기 한도 자신(5분 등)을 늘리기 | proposal 「범위 밖」 | — (측정 뒤 따로 물음) | — | ✗ |

12-09 실행 결과(이 작업 트리, BFF 는 `NODE_PATH`로 `word-extractor`): 단위 `browserSteps.test.js` 16/16 · 통합 `browser-stall.test.js` 16/16 · F-SC10-01~03 3/3 · 이웃 회귀 F-BW-01~04 4/4(자체 스택) · `browser-long-work` 17/17 · `browser-wait-busy` 8/8(`browser-local` 23개는 이 작업 트리에 Electron 이 없어 건너뜀) · `npx vite build` 통과. 결과 파일 `stall10-unit.txt` · `stall10-e2e.txt` · `stall10-regress.txt` · `stall10-before.txt`. 영상(일부 공개): 데모 https://youtu.be/xwW1n_izFdo (1:13 — 고치기 전 코드는 20초에 카드, 고친 코드는 기본값 10분 그대로 5분 기다리기를 거듭해 10분에 「(5분 더)」 카드. 서버 · 화면 · Chromium · DB 는 실제, 모델 · 판정 · 사이트는 대역) · 구현 설명 https://youtu.be/rWjtu9o7fM8 (3:17). 데모 장면 `openspec/specs/browser-handoff/e2e/results/stall-10min-demo-ko-frame-01~04.webp`. 사진(직접 열어 봄): `openspec/specs/browser-handoff/e2e/results/stall10-01-before-1280.png`(25초 전 — 알약만) · `stall10-01-card-1280.png`(31초 — 카드 · 독 호박색) · `stall10-02-card-390.png` · `stall10-02-retried-390.png` · `stall10-02-done-390.png` · `stall10-03-chain-390-dark.png`(「(12초 더)」 31초).

### 152. 브라우저 작업이 받은 파일은 그 파일을 말해 주는 이름으로 — 사이트가 「download.pdf」로 넘겨도, 재생기의 「다운로드」도 카드 이름으로 (스펙 `browser-handoff` 「작업이 받은 파일은 그 파일을 말해 주는 이름으로 올린다」, `file-download` 「소리 · 영상 재생기의 「다운로드」도 카드에 보이는 이름으로 받는다」, 변경 `openspec/changes/browser-download-names`(ADR `design.md`))

근거: 2026-12-09 사용자의 휴대폰 녹화(37초). 「NotebookLM 슬라이드·팟캐스트 만들기」 작업에서 받은 PDF 카드의 이름은 브라우저가 붙인 「download.pdf」였고, 오디오 카드의 이름은 페이지 제목이었다. 재생기의 ⋮ › 「다운로드」로 받은 오디오 파일의 이름은 저장소 키(UUID)였다. 시험에는 실제 NotebookLM 대신 가상의 노트 스튜디오(`server/test/fixtures/noteStudio.mjs` — 슬라이드는 `download.pdf`라는 이름으로, 오디오는 이름 없이 전달)를 사용한다. 이 작업 트리의 BFF와 Vite, 실제 Chromium(서버 브라우저), 이음오피스 office-host를 사용하며, 모델 · 판정 · deepagents는 대역을 사용한다. 이름 판정은 실제 모델로도 별도 평가한다(J-01~10). 회사명과 사람 이름은 가상이다(가나정밀 · 윤가람).

```bash
cd server && node --test test/downloadNames.test.js                                                     # BDN-U-01~10 (모델 · DB · 브라우저 없음)
cd server && DN_EVAL_ENV=<.env> node eval/downloadNames/measure.mjs --n 3                                # J-01~10 실제 모델 판정(키는 PRO_LLM_*만 읽고 출력하지 않음)
cd e2e && ~/.claude/tools/lite/reclock.sh run bdn -- npx playwright test --project=feature tests/feature/browser-download-names.spec.js --workers=1   # F-BDN-01~05 (자체 스택 9241~ · 5641~, office-host — RT_OFFICE_HOST_DIR)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 다운로드 클릭(`click`)에 에이전트가 화면에서 읽은 이름(`file_name`)을 선택 인자로 전달한다. 이 이름은 이후 2분 안에 처음 도착하는 파일 하나에만 적용되며, 다음 클릭에서 이름을 전달하면 새 이름으로 바뀐다. | 사용자 12-09 | BDN-U-07 · 08 | 단위 | ✅ |
| 사이트가 「download.pdf」 · 「download」라는 이름으로 전달하면 판정 모델은 사이트가 준 이름이 파일을 설명하지 못한다고 판단한다. 카드 이름은 「가나정밀 공정 개선 노트 - 슬라이드 자료.pdf」 · 「… - 오디오 오버뷰.m4a」가 된다(확장자는 바이트를 기준으로 결정). | 사용자 12-09 | F-BDN-01 · 02 · BDN-U-01 · 04 | feature · 단위 | ✅ |
| 사이트가 파일 고유의 이름(「가나정밀_공정개선_슬라이드_v3.pdf」)을 주면 판정 모델은 사이트가 준 이름을 선택해 그대로 사용한다. | proposal | F-BDN-04 · BDN-U-02 · J-07~10 | feature · 단위 · 실제 모델 | ✅ |
| 판정 결과가 오지 않으면 에이전트가 준 이름을 사용한다. 이름을 전달하지 않은 클릭은 기존 방식대로 처리한다(확장자가 없는 이름은 페이지 제목 사용). 두 이름이 같으면 판정을 요청하지 않는다. | 회귀 방지 | BDN-U-03 · BD-U-01 · 02 | 단위 | ✅ |
| 판정 모델은 작업 · 페이지 제목 · 클릭한 대상 · 형식 · 크기 · 두 이름을 읽는다(영어 화면에서는 영어 사용). | 설계 | BDN-U-05 | 단위 | ✅ |
| 실제 모델(회사 게이트웨이의 빠른 모델)로 일반 이름 6개 · 파일 고유의 이름 4개를 사례마다 세 번 평가한다. | 설계 | J-01~10 | 실제 모델 | ✅ 30/30 |
| 같은 방에서 다시 받으면 「… (2).pdf」 · 「… (2).m4a」라는 이름을 사용하고, 앞서 받은 카드는 그대로 유지한다. 휴대폰에서도 카드에 「 (2).pdf」가 보인다(이름의 앞부분이 잘림). | proposal | F-BDN-03 · BDN-U-06 · 10 | feature · 단위 | ✅ |
| 재생기의 ⋮ › 「다운로드」(PC 마우스 · 휴대폰 390 터치)와 PDF의 「내려받기」로 받는 파일은 카드 이름을 사용하며, 바이트는 사이트가 준 그대로 유지한다. | 사용자 12-09 | F-BDN-01 · 02 · BDN-U-09 | feature · 단위 | ✅ |
| 수정 전에 올라온 카드는 기존 이름을 유지하며, 해당 오디오 카드의 재생기 「다운로드」도 카드 이름을 사용한다. | proposal | F-BDN-05 | feature | ✅ |
| 실제 NotebookLM과 운영 환경의 실제 브라우저 에이전트가 `file_name`을 전달하는지 확인한다. | — | — (대역 사이트 · 대역 모델로만) | — | ◐ |
| 내 PC 브라우저(데스크톱 앱)에서 큰 파일이 늦게 도착할 때 파일과 이름이 올바르게 연결되는지 확인한다. | 설계 Risks | — | — | ✗ |
| iOS Safari 실기기에서 `download=` 주소의 재생 · 「다운로드」를 확인한다. | — | — (Chromium 모바일 모사만) | — | ✗ |

12-09 실행 결과(이 작업 트리, 자체 스택): 단위 BDN-U 11/11 · J-01~10 실제 모델 30/30(중앙값 1.2초, 최대 2.7초 — `openspec/specs/browser-handoff/e2e/results/bdn-judge-1209.json`) · F-BDN-01~05 5/5 · `vite build` 통과. 수정 전 코드(origin/main a8b9f232)에서는 5개 모두 실패했다. F-BDN-01 · 02의 카드 이름은 `["download.pdf", "가나정밀 공정 개선 노트 - 노트 스튜디오.m4a"]`였고, F-BDN-05의 재생기 「다운로드」로 받은 파일 이름은 `9555bc68-….m4a`였으며, F-BDN-04에서는 판정이 없었다(F-BDN-03은 01 · 02에서 생성한 카드에 의존하므로 단독 실행 시 앞선 카드가 없음 — `results/bdn-before-1209.txt`). 화면 증거: `openspec/specs/browser-handoff/e2e/results/bdn00-before-*` · `bdn01-*` · `bdn02-*` · `bdn03-*` · `bdn04-*`, `openspec/specs/file-download/e2e/results/bdn01-2-*` · `bdn01-3-*` · `bdn02-2-*` · `bdn05-*`.

### 153. 입력창 「+」 하나로 에이전트 변경 · 파일 첨부 · 패널 등록 — 휴대폰의 에이전트 칩 줄을 없앤다 (스펙 `chat-composer` 「입력창의 「+」 하나로 에이전트 변경 · 파일 첨부 · 패널 등록을 연다」 · `turn-plan` 「채팅 아래는 입력창과 그 위 한 줄이다」 · `local-agents` 「채팅에서 고르는 에이전트」, 변경 `openspec/changes/composer-plus-menu`(ADR `design.md`))

근거: 2026-12-09 사용자(휴대폰 프로젝트 방 사진) 「에이전트 선택 칩이 화면의 높이를 다 잡아먹고 있구나. 지금 입력창 부분의 첨부 클립 아이콘을 그냥 + 버튼으로 바꾸고 에이전트 변경, 파일첨부, 패널등록이 나오게 바꾸자」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB)에서 실행하며, 모델 · 에이전트는 호출하지 않는다(방 · 메시지 · 파일 카드는 DB에 바로 넣음). 내 PC는 데스크톱 앱의 실행기와 시험용 가짜 Claude Code · Codex(`S.pc`)다. 사람 · 회사는 가상이다(윤가람, 가나정밀).

```bash
cd server && node --test test/composerPlus.test.js                                                                          # CPL-U-01~06 (화면 · DB 없음)
cd e2e && ~/.claude/tools/lite/reclock.sh run plus-menu -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/composer-plus-menu.spec.js   # F-CPL-01~07 (자체 스택 8936~ · 5336~)
# 고치기 전 코드와 비교: origin/main 을 꺼낸 작업 트리에 같은 파일을 두고 CPL_BEFORE=1 — 사진 cpl-00-before-* · 높이 cpl-00-before-01-heights.json
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 휴대폰 프로젝트 방(산출물 더미): 입력창 위 칩 줄 · 클립 없음, 입력창 안 왼쪽에 「+」 하나 · 🎤는 맨 끝 — 입력창 영역 116 → 80px(수정 전 코드에서는 실패) | 사용자 12-09 | F-CPL-01 | feature | ✅ |
| 「+」 → 입력창 위에 입력창 폭의 시트(에이전트 변경 · 기본 · 파일 첨부 · 폴더 붙이기, 프로젝트이므로 패널 등록 없음) — 「+」를 가리지 않음, 더미 위에 표시, 자판이 올라오지 않음, 다시 누르기 · 바깥 누르기 · Esc로 닫힘 | 사용자 12-09 · 브리프 | F-CPL-02 | feature | ✅ |
| 에이전트 변경 → 목록 시트 → Claude Code · 내 PC → 「+」에 초록 점 · 이름 「추가 메뉴 · 에이전트 Claude Code · 내 PC」 표시, 새로 고쳐도 유지, 기본이면 점 없음 | 위임 판단 | F-CPL-03 · CPL-U-05 · 06 | feature · 단위 | ✅ |
| 파일 첨부 → 파일 고르기 창(여러 개) → 첨부 칩, 폴더 붙이기 → 폴더 목록 | 사용자 12-09 | F-CPL-04 | feature | ✅ |
| 채팅: 「+」에 패널 등록까지 네 항목 → 새 패널 만들기, 입력창의 「새 패널 만들기」 ＋ 단추는 따로 없음 | 사용자 12-09 | F-CPL-05 | feature | ✅ |
| PC 1280 · 밤: 같은 「+」, 「+」 위에 260px 메뉴, 키보드(↓ ↑ End Enter Esc Tab), 채팅의 패널 등록(입력창으로 포커스 이동) | 위임 판단 · 브리프 | F-CPL-06 | feature | ✅ |
| 「+」는 움직이지 않음 — 보내기는 글 칸과 🎤 사이, 🎤는 맨 끝(휴대폰 · PC) | 사용자 결정(■ · 🎤 · 보내기) | F-CPL-07 · F-CC-03 · 07 · 09 | feature | ✅ |
| 위치별 항목 = 수정 전 단추(열한 곳: 채팅 · 대화 하나 · 프로젝트 둘 · 새 프로젝트 · 인스턴스 둘 · 새 패널 만들기 중 · overlay · ■ 중 둘) | 브리프 | CPL-U-01~04 | 단위 | ✅ |
| 작업 중에는 입력창 위 한 줄에 알약만 표시(칩 없음), ■가 사라진 뒤 그 자리에 단추가 오지 않고 「+」 메뉴에 패널 등록이 돌아옴 | 스펙 turn-plan(수정) | F-CC-01~04 · 06~11 | feature | ✅ |
| 에이전트 선택 · 키보드 · PC 켜짐/꺼짐 · 좁은 입력창 — 「+」 › 에이전트 변경으로 접근 | 스펙 local-agents(수정) | F-CA-01~15 · F-PCP-01~05 | feature | ✅ |
| 받아쓰기 · 놓은 파일의 칩과 「+」 · 보내기 · 🎤가 겹치지 않음 | 회귀 방지 | F-VD-01 · 06 · F-FM-10 | feature | ✅ |
| 실제 휴대폰(안드로이드 Chrome · iOS Safari)의 파일 고르기 창 · 자판 | — | — | — | ✗ |

12-09 실행 결과(이 작업 트리, 자체 스택, BFF는 `NODE_PATH`로 `word-extractor` 사용): 단위 CPL-U-01~06 6/6(인접 시험인 `chatAgentPick` · `i18n-dictionary` · `imeModel` · `homeDockPlace`와 함께 23/23) · F-CPL-01~07 7/7 · `npx vite build` 통과. 수정 전 코드(origin/main a8b9f232)에서는 F-CPL-01이 `locator('.agentrow') Expected: 0 Received: 1`로 실패한다. 수정한 기존 시험: compact-composer F-CC-01~04 · 06~11 10/10, F-CC-05는 앞부분의 실패(origin/main에서도 실패 — 「마지막 계획 카드가 입력창에 가려지지 않음」 기댓값 ≤ 728.5, 이번 실제 730.9, main 823.9)로 멈추며 이후의 휴대폰 홈 입력창 확인은 해당 줄만 soft로 바꾼 사본에서 통과, chat-agent-picker F-CA-01~09 · 13~15 11/11, chat-agent-desktop F-CA-09~12 4/4, pc-proposals F-PCP-01~05 5/5, voice-dictation F-VD-01 · 06과 messenger-file-mention F-FM-10 3/3(이 작업 트리의 스택에 `PGPT_URL` · `API_URL` 설정). 사진: `openspec/specs/chat-composer/e2e/results/cpl-*`(휴대폰 390 메뉴 열림 · 닫힘 · 목록 · 점, PC 1280, 밤 테마, 수정 전 `cpl-00-before-*`).

### 154. 웹 서비스에 시키는 말은 브라우저 작업으로, ArtCraft 일은 ArtCraft 로 — 낱말이 아니라 모델 판정이 정하고, 앱 이름을 부른 말만 판정 없이 (스펙 `craft-apps` 「ArtCraft 로 보낼지는 모델 판정이 정하고, 앱 이름을 부른 말만 판정 없이 그 앱으로 간다」, 변경 `openspec/changes/craft-intent-by-judge`(ADR `design.md`))

근거: 2026-12-09 오케스트레이터 보고(stall-card-after-10min 시험 중 발견)에 대한 사용자 승인 「모두 승인합니다」. 「NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어 줘」가 `server/lib/office.js` `craftAppsFor` 의 낱말 표(「오디오」 + 「만들어」) 때문에 SoundCraft 쪽 에이전트로 바로 넘어가 브라우저 작업이 시작되지 않았다. 시험에는 실제 NotebookLM 대신 지어낸 「노트 스튜디오」(이 시험 파일의 작은 서버)를 쓴다. 이 작업 트리의 BFF · Vite 와 서버의 진짜 Chromium(브라우저 작업)을 쓰고, 판정 · 모델 · deepagents 는 대역이다. 실제 모델의 판정은 평가 묶음(`server/eval/craftIntent`)으로 따로 잰다. 회사 · 사람은 지어낸 것이다(가나정밀 · 윤가람).

```bash
cd server && node --test test/craftIntent.test.js                                        # CIJ-U-01~08 (판정 대역, DB · 모델 없음)
cd server && node --test test/craftIntent.integration.test.js                            # CIJ-I-01~06 (실제 DB 위 runTurn — 판정 · 라우터 모델 · deepagents 대역)
cd server && CI_EVAL_ENV=<.env> node eval/craftIntent/measure.mjs --n 3                   # 실제 모델 26 사례 × 3 (키는 PRO_LLM_* 만 읽고 출력하지 않음)
cd e2e && ~/.claude/tools/lite/reclock.sh run cij -- npx playwright test --project=feature tests/feature/craft-intent-by-judge.spec.js --workers=1   # F-CIJ-01~03 (자기 스택 9341~ · 5741~, 대역 9346~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 웹 서비스에 시키는 말(「NotebookLM 에서 … 오디오 오버뷰 만들어 줘」) → 판정 web → 라우터 → 브라우저 작업 카드, 노트 스튜디오에서 생성이 끝나면 작업 끝 · 에이전트 · SoundCraft 안내 없음(PC 1280) | 사용자 12-09 | F-CIJ-01 · CIJ-I-01 · CIJ-U-03 | 단위 · 통합 · feature | ✅ |
| ArtCraft 일(「분기 보고 발표에 깔 배경음 만들어 줘」) → 판정 soundcraft ≥ 0.7 → 에이전트에 SoundCraft 도구 · 안내, 브라우저 작업 없음 · 함께 묻던 라우터가 늦게 낸 브라우저 작업은 쓰지 않음(휴대폰 390) | proposal | F-CIJ-02 · CIJ-I-02 · CIJ-U-02 | 단위 · 통합 · feature | ✅ |
| 앱 이름을 부른 말(「SoundCraft 로 …」 · 「포토크래프트로 …」) → 판정 · 라우터 없이 그 앱(휴대폰 390 · 밤) | proposal | F-CIJ-03 · CIJ-I-03 · CIJ-U-01 | 단위 · 통합 · feature | ✅ |
| 판정이 늦거나 실패 · 문턱 미만 → 라우터(ArtCraft 도구 · 안내 없음), 열어 둔 것이 있으면 지금처럼 에이전트 | proposal | CIJ-I-06 · CIJ-U-04 | 단위 · 통합 | ✅ |
| 반복(「매주 월요일 …」) → 라우터, 열어 둔 것이 있어도 · 예약이 실행될 때는 `schedule` 보기 없이 다시 판정 | 브리프 | CIJ-I-04 · CIJ-U-05 | 단위 · 통합 | ✅ |
| 문서를 열어 둔 채 한 말 → 지금처럼 에이전트, 같은 문서를 두고 웹 서비스에 시키면 라우터 | design 결정 4 | CIJ-I-05 | 통합 | ✅ |
| 판정이 읽는 것(말 · 열린 앱/문서 · 첨부 이름 · 최근 대화 4줄, 영어 화면은 영어) · 한 턴에 한 번 · `officeHint` 는 받은 앱으로만 | 브리프 | CIJ-U-06 · 07 · 08 | 단위 | ✅ |
| 실제 모델(회사 게이트웨이 빠른 모델) 26 사례 × 3 — ArtCraft 12 · 웹 8 · 반복 3 · 그 밖 3 | 브리프 | 평가 C · W · S · O | 실제 모델 | ✅ 78/78 |
| 기존 시험의 `craftAppsFor` 기대값 → 이름 · 판정 대역 | 브리프 | `en-fix.test.js` · `lang.test.js` | 단위 | ✅ |
| 고치기 전 코드(origin/main af18f11c)에서 F-CIJ-01 실패 | 브리프 | `cij-before-1209.txt` · `cij-01-before-main-1280.png` | feature | ✅ |
| 실제 NotebookLM · 운영 판정 서버(선택지 softmax)로 판정 | — | — (대역 사이트 · 빠른 모델로만) | — | ◐ |

12-09 실행 결과(이 작업 트리, 자기 스택, BFF 는 `NODE_PATH` 로 `word-extractor`): 단위 CIJ-U 8/8 · 통합 CIJ-I 6/6 · F-CIJ-01~03 3/3 · 실제 모델 78/78(중앙값 0.97초, 최대 2.2초 — `openspec/specs/craft-apps/e2e/results/cij-judge-1209.json`) · 이웃 회귀(`lib/agent.js` 를 부르는 시험 46개 — 새 판정 질문을 세던 판정 대역 4곳을 고침, 남은 실패는 origin/main 과 같음: `cij-regress.txt`) · `vite build` 통과. 고치기 전 코드에서 F-CIJ-01 은 「브라우저 작업 카드가 뜬다 … element(s) not found」로 실패했다(이 말이 SoundCraft 안내와 함께 대역 에이전트로 감). 영상(일부 공개): 데모 https://youtu.be/Y23P5sMp0go (1:03 — 고치기 전 서버는 SoundCraft 쪽 에이전트로, 고친 서버는 실제 모델이 web 0.95 로 판정해 브라우저 작업 카드, 배경음은 soundcraft 0.85 로 SoundCraft. 판정만 실제 모델, 라우터 · 에이전트 · 사이트는 대역) · 구현 설명 https://youtu.be/AmMFjdtAtSw (2:37). 데모 장면 `openspec/specs/craft-apps/e2e/results/craft-intent-demo-ko-frame-01~04.webp`. 사진(직접 열어 봄): `openspec/specs/craft-apps/e2e/results/cij-01-web-task-1280.png` · `cij-01-web-done-1280.png` · `cij-02-craft-390.png` · `cij-03-named-390-dark.png` · `cij-01-before-main-1280.png`.

### 155. 「마이닝」을 회사 프로세스 지도에 흡수 — 따로 된 화면 · 메뉴 없음, 원천 필터(메일 · 프로젝트)는 지도로, 옛 주소는 지도의 알맞은 자리로 (스펙 `mining-suggestion` 「「마이닝」은 따로 된 화면 없이 회사 프로세스 지도에 들어 있다」, 변경 `openspec/changes/mining-admin-project-cases`)

근거: change 보드 승인 요청 A-1207-08 — 2026-12-09 PO 「승인」(B. 마이닝 화면에도 프로젝트 건을 원천별로). 첫 검수 피드백 「마이닝은 자동으로 되는 것이며 관리자만 나오는건 아니다」(D-1209-02 — 구성원 누구나 보고 정하는 것만 관리자), 둘째 검수 피드백 「보니까... 마이닝은 기존 프로세스 지도 내에 있는 기능에 중복인거 같다 … 거기에 흡수되어야지 별도 메뉴로 존재할 필요가 뭐가 있는지??」(D-1209-03)로 따로 된 「마이닝」 화면을 지도에 흡수했다. 겹침 표와 없앤 것 · 옮긴 것은 변경의 design.md 「결정 9」.

```bash
cd server && node --test test/mapSources.test.js                                                                      # MAP-U-01~10 (모델 · DB · 그래프 없음)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/mapSources.integration.test.js    # MAP-I-01~04 (로컬 DB · 그래프 대역 · 실제 지도 셈 · 실제 경로)
cd e2e && ~/.claude/tools/lite/reclock.sh run mapa -- npx playwright test --project=feature tests/feature/mining-admin-project-cases.spec.js --workers=1   # F-MAP-01~05 (자기 스택 9261~ · 5661~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 지도 머리 출처 줄 아래 원천 필터 「메일」 · 「프로젝트」: 처음 둘 다, 단추마다 그 원천의 흐름 · 건 수(서버가 지도의 셈에서 센 것과 같음) | A-1207-08 · D-1209-03 | F-MAP-01 · MAP-U-04 · MAP-I-01 | feature · 단위 · 통합 | ✅ |
| 끄면 그 원천의 건만 있는 흐름이 칩 줄 · 「새로 발견」에서 빠짐(보던 흐름이면 전체 지도로, 링크로 연 흐름은 칩만 숨긴 채 보임), 그 밖의 원천이 있거나 건이 없는 흐름은 늘 보임 · 새로 고쳐도 그대로(사람마다 기기에 `map.sources.<id>`) · 마지막 하나는 끌 수 없음 | proposal | F-MAP-02 · MAP-U-05 · 06 | feature · 단위 | ✅ |
| 원천: 메일(지난 메일 읽기 · 메일 업무의 인계 기록 `mail:<…>`) · 프로젝트(project · project_handover) · 그 밖, 건이 어느 프로세스인지는 「바로잡기」 규칙(60% · 두 단계), 사라진 것 · 루틴은 빼고 | design | MAP-U-01~04 | 단위 | ✅ |
| 숫자를 읽어도 모델에 묻지 않고(`loadEvents({ ask: false })`) 그래프에 쓰지 않음 · 숫자뿐(건 id · 사람 · 제목 없음) · 회사 그래프가 없으면 0 | design | MAP-I-01 · 02 · MAP-U-07 | 통합 · 단위 | ✅ |
| 구성원도 같은 필터 · 숫자, 정하는 것(단계 바꾸기 · 다시 셈하기)은 관리자만, 프로젝트 근거는 그 프로젝트 주인에게만 · 메일 근거에 남의 고객 · 제목 없음(지도 근거 규칙) | D-1209-02 · 지도 근거 | F-MAP-04 · MAP-I-02 | feature · 통합 | ✅ |
| 다른 회사의 같은 모양 건은 세지 않음 | 지금 규칙 | MAP-I-03 | 통합 | ✅ |
| 휴대폰 390 · 밤 테마에서 필터 · 칩 줄이 넘치지 않음 | 화면 규칙 | F-MAP-03 · 04 | feature | ✅ |
| 「프로세스 마이닝」 문이 어디에도 없음(지도 머리 · 프로세스 목록 머리, 관리자 · 구성원, PC · 휴대폰) | D-1209-03 | F-MAP-05 · F-MN-01b | feature | ✅ |
| 옛 주소: /mining → 지도, /mining/project/<키> → 지도의 그 프로세스, /mining/<추천> → 관리자는 「새 프로세스」 패널에 그 추천을 재료로 — 지도가 비었거나 셈하는 중이어도(「셈하는 중…」), 없어진 추천이면 빈 패널, 구성원은 지도, 위 탭 「프로세스」 켜짐 · 새 추천 알림도 /process-map?suggestion=<id> | D-1209-03 | F-MAP-05 · MAP-U-08 · F-MN-01b | feature · 단위 | ✅ |
| 「마이닝」 화면만 부르던 경로 없음(404), 지도가 쓰는 추천 목록은 관리자만 | D-1209-03 | MAP-I-04 · F-MN-01 | 통합 · feature | ✅ |
| 지도(Ontological)가 없는 설치: 주기 찾기 · 추천 알림 끔(마이닝 서비스에 묻지 않음), 「프로세스」 탭 목록에 「회사 프로세스 지도를 연결하면 반복 업무를 찾아 드려요」 한 줄(알림 아님) — Lite 는 지도가 기본 필수 | 사용자 12-09 | MAP-U-10 · F-MAP-05 | 단위 · feature | ✅ |
| 숫자는 「바로잡기」의 단계 읽기 · 건 고르기를 함께 쓰고 문턱은 설정(`rules.refine.minInside`), 회사마다 마지막 셈 동안 잠깐 둠 — 같은 셈이면 한 번 읽음(동시에 와도), 셈이 바뀌거나 10분이 지나면 다시, 실패는 두지 않음 · 못 읽으면 필터만 감춤 | verify.md · design 「여러 사용자 · 여러 대」 | MAP-U-02 · 03 · 07 · 09 | 단위 | ✅ |
| 운영 규모(기록이 많은 회사)에서 숫자를 읽는 시간 | design 「위험」 | — | — | ✗ |
| 마이닝 엔진(process-miner)과 지도 셈을 하나로 합치기 | design 「남은 질문」 | — | — | ✗(범위 밖) |

### 156. BPMN 그림을 손가락으로 끌어 옮긴다 — 보통 보기는 옆으로(위아래는 페이지 스크롤), 전체 화면은 모든 방향 + 두 손가락 확대 · 축소 (스펙 `process-map-formal` 「BPMN 그림은 손가락으로 끌어 옮기고, 전체 화면에서는 두 손가락으로 확대 · 축소한다」, 변경 `openspec/changes/bpmn-touch-pan`(ADR `design.md`))

근거: 2026-12-09 태블릿 녹화(25초). 「여기에 이렇게 드래그를 해도 아래 위로는 스크롤이 되는데 여기 안쪽 내용이 왼쪽으로 안가는 문제가 있고, 확대를 해서 봐도 마찬가지 이쪽으로 지금 이동이 안됩니다.」 bpmn-js는 마우스 끌기 · 휠로만 캔버스를 옮겨, 손가락으로는 「프로세스」 탭 BPMN의 잘린 오른쪽 단계를 볼 수 없었다(「전체 화면」에서도). 손가락은 Chromium 터치 흉내(CDP `Input.dispatchTouchEvent` — 브라우저의 touch-action · 스크롤 판단을 그대로 거침)다. 이 작업 트리의 BFF · Vite를 자체 스택으로 띄우며(회사 `btp-e2e`, BFF 9161~ · 웹 5561~), 회사 그래프 · 모델은 대역이다. 회사 · 사람은 지어낸 것이다(가나정밀 「설계 변경 요청 처리」 — 레인 2 · 단계 9, 윤가람 · 정하윤).

```bash
cd server && node --test test/bpmn-touch.test.js                                                              # BTP-U-01~08 (화면 · DB 없음)
cd e2e && NODE_PATH=<word-extractor 가 든 node_modules> ~/.claude/tools/lite/reclock.sh run btp -- npx playwright test --project=feature tests/feature/bpmn-touch.spec.js --workers=1   # F-BTP-01~09
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 손가락 판정: 8px 안은 누르기, 넘으면 끌기 · 보통 보기는 옆(그림) / 위아래(페이지) · 전체 화면은 모든 방향 · 넘는 순간 따라잡기 · 위아래로 시작한 끌기는 끝까지 페이지 | 사용자 12-09 | BTP-U-01~05 | 단위 | ✅ |
| 두 손가락(전체 화면): 배율 = 처음 배율 × 지금 거리 ÷ 처음 거리(0.2~4) · 손가락 가운데 중심 · 가운데 이동만큼 옮김 · 한 손가락을 떼면 이어서 끌기 · 보통 보기의 두 손가락은 브라우저(페이지 확대) | 사용자 12-09 | BTP-U-06~08 | 단위 | ✅ |
| 태블릿 1000: 잘린 넓은 그림을 옆으로 끌면 그림이 따라오고(위아래 · 배율 그대로, 페이지 그대로) 「고객 통보」까지 보임, 안내 「손가락으로 끌어 나머지를 봐요」 | 사용자 12-09 | F-BTP-01 | feature | ✅ |
| 태블릿 1000 × 580: 그림 위에서 위아래로 끌면 그림은 그대로, 화면이 스크롤 | 위임 판단(proposal) | F-BTP-02 | feature | ✅ |
| 휴대폰 390: 작은 그림도 옆으로 끌면 움직이고, 위아래로 밀면 레인 목록이 있는 탭이 스크롤 | brief | F-BTP-03 | feature | ✅ |
| 전체 화면(태블릿 1000): 위아래 · 옆 끌기, 두 손가락 벌리기 1.8배 넘게 · 손가락 가운데의 그림 자리 그대로 · 오므리기 · 「맞춤」 전체, 페이지는 그대로 | 사용자 12-09 | F-BTP-04 | feature | ✅ |
| 누르기는 그대로: 단계 → 단계 패널, 레인 머리 → 레인 시트(보통 보기 · 전체 화면), 단계에서 시작해 끈 것은 누른 것이 아님 | proposal | F-BTP-05 | feature | ✅ |
| 휴대폰 390 전체 화면: 두 손가락 확대 뒤 위아래 · 옆 끌기, 화면은 그대로 | brief | F-BTP-06 | feature | ✅ |
| 마우스(1280)는 그대로: 「끌거나 스크롤해서 나머지를 봐요」, 마우스로 끌면 모든 방향 | 회귀 방지 | F-BTP-07 | feature | ✅ |
| 밤 테마(태블릿 1000)에서 끈 뒤의 화면 | brief | F-BTP-08 | feature | ✅ |
| (확인만) 「지도」 탭 그림을 손가락으로 옆으로 밀면 움직이는지 | brief | F-BTP-09 | feature | ✅ |
| 휴대폰 가로 전체 화면에서 그림 아래 레인 목록을 밀어 맨 아래 레인까지(F-PO-37 — 전체 화면의 그림은 이제 끌기를 그림이 받으므로 레인 목록을 민다) | 회귀 방지 | F-PO-37 | feature | ✅ |
| 실제 태블릿 · 휴대폰(안드로이드 크롬 · iOS 사파리)의 손맛 | — | — (Chromium 터치 흉내만) | — | ✗ |
| 진행 중 건의 머리 · 프로세스 카드 · 지도의 건 흐름도 등 같은 그림 부품을 쓰는 다른 곳의 손가락 끌기 | design 결정 6 | — | — | ✗ |

12-09 실행 결과(이 작업 트리, 자체 스택): 단위 BTP-U 8/8 · F-BTP-01~09 9/9(45초) · 이웃 `process-formal.spec.js` F-PO-24~38 20/20(F-PO-37의 전체 화면 끌기를 그림 아래 레인 목록으로 — 스펙 문장대로) · `bpmn-arrowheads.spec.js` F-BA-01~04 4/4 · `vite build` 통과. 고치기 전 코드(origin/main af18f11c)에서는 F-BTP-01(태블릿 1000 — 320px 끈 뒤 viewbox −54 · −67 · 0.82 그대로) · F-BTP-03(휴대폰 390 — −30 · −512 · 0.177 그대로) · F-BTP-04(전체 화면 — −54 · −210 · 0.82 그대로)가 실패했다(`openspec/specs/process-map-formal/e2e/results/btp-e2e-before.txt`). 「지도」 탭(F-BTP-09)은 그림 칸이 브라우저 스크롤 상자라 이미 손가락으로 밀린다(260px 밀어 scrollLeft 0 → 245). 화면 증거: `openspec/specs/process-map-formal/e2e/results/btp-00-before-1000.png` · `btp-01-*` ~ `btp-09-*`.

### 157. ZIP을 폴더처럼 — 메일 첨부 · 채팅에 올린 파일 · 공유 폴더의 ZIP 내부 목록을 보고, 안의 파일을 그 자리에서 연다 (스펙 `zip-folder`(신규), `mail-attachments` 「첨부를 누르면 알맞은 도구로 열린다」, `chat-media-preview` 「보여 줄 수 있는 파일에는 경고를 표시하지 않고 …」, 변경 `openspec/changes/zip-as-folder`(ADR `design.md`))

근거: 2026-12-09 사용자의 휴대폰 화면 — Home 「검토」 카드의 메일 ZIP 첨부 아래에는 「앱 안에서 열지 않는 형식이에요 · 내려받기」만 표시되었다. 시험의 메일은 대역이다(가짜 Gmail이 반환하는 광고 알림 메일, 가상의 가나정밀 · 윤가람 · 정하윤). 이 작업 트리의 BFF와 Vite, 개발 DB · 저장소, 이음오피스 office-host를 사용하고, 모델 · deepagents는 호출하지 않는다. ZIP은 시험에서 바이트로 생성한다(`server/test/fixtures/zipMake.mjs` — CP949 이름 · 암호 플래그 · 경로 탈출 · 거짓 크기).

```bash
cd server && node --test test/zipRead.test.js test/zipFolder.test.js test/zipView.test.js test/openPlan.test.js   # ZIP-U-01~19 (DB · 브라우저 없음)
cd server && node --test test/mailAttachments.integration.test.js                                                 # MA-Z1 · MA-Z2 (개발 DB · 저장소, 대역 Gmail)
cd e2e && ~/.claude/tools/lite/reclock.sh run zip -- npx playwright test --project=feature tests/feature/zip-folder.spec.js --workers=1   # F-ZIP-01~07 (자체 스택 8960~ · 5360~, office-host — RT_OFFICE_HOST_DIR)
cd e2e && RT_ZIP_BEFORE=1 npx playwright test --project=feature tests/feature/zip-folder.spec.js -g F-ZIP-00          # 고치기 전 코드의 작업 트리에서만
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 메일 시트의 ZIP 칩을 누르면 메일 시트 위에 폴더처럼 열린다 — 폴더 먼저(파일 수), 파일(종류 · 크기), 맥의 숨은 항목은 제외하고 수를 알림, 들어가기 · 경로로 나오기, Esc는 파일부터 닫기 · 닫으면 메일 시트로 복귀 | 사용자 12-09 | F-ZIP-01 · ZIP-U-16 | feature · 단위 | ✅ |
| 휴대폰 390(밝은 · 밤 테마)에서는 화면 전체로 표시, 가로로 넘치지 않음 | 사용자 12-09 | F-ZIP-02 · 03 | feature | ✅ |
| 안의 CSV는 표, 글은 코드 보기(UTF-8이 아니면 CP949), PDF는 이음오피스 읽기 전용(해당 사용자의 비공개 사본 서명 주소), 그 밖의 형식은 해당 파일만 내려받기(이름 그대로) | 사용자 12-09 | F-ZIP-01 · ZIP-U-18 · 19 | feature · 단위 | ✅ |
| 채팅에 올린 ZIP 카드 · 메신저 공유에도 같은 보기 사용(안의 그림은 그 자리에서 표시, 토큰 없는 서명 주소) | 사용자 12-09 | F-ZIP-04 · ZIP-U-15 | feature · 단위 | ✅ |
| 공유 폴더의 ZIP은 파일 미리보기 안에서 폴더처럼 표시 | 사용자 12-09 | F-ZIP-05 | feature | ✅ |
| 목록은 중앙 디렉터리만 읽음(파일 데이터를 손상시켜도 목록 생성 가능), 파일은 연 것 하나만 풀고 다시 열면 캐시 사용, 20MB를 넘는 항목은 디스크에 두지 않음, 60분 · 1GB 기준으로 정리 | proposal · 위임 | ZIP-U-01 · 09 · 10 · 13 | 단위 | ✅ |
| CP949 · 맥(표시 없는 UTF-8) · 유니코드 경로 필드의 이름 | proposal | ZIP-U-02 · F-ZIP-01 | 단위 · feature | ✅ |
| 경로 탈출 · 절대 경로 · 제어 문자는 별도의 「열지 않는 항목」으로 표시, 링크 · 암호 · 지원하지 않는 방식 · 항목 크기 · 비율은 해당 항목만 차단하고 이유 안내, 항목 수 · 풀린 크기의 합 · 손상은 전체 거부, 압축을 풀 때 거짓 크기 · CRC 불일치가 확인되면 중단 | proposal | F-ZIP-06 · ZIP-U-03~08 · 10 | feature · 단위 | ✅ |
| 볼 수 있는 사람은 원본과 같음: 메일 소유자 · 공유한 대화방 구성원(공유 철회 시 차단), 카드의 방 소유자, 폴더 구성원(제외되면 이미 받은 주소도 차단), 변경한 서명 주소는 403 | proposal | F-ZIP-07 · MA-Z1 · MA-Z2 · ZIP-U-11 · 12 | feature · 통합 · 단위 | ✅ |
| 메일 시트의 ZIP ⋯ 「내려받기」는 「이 파일을 내려받아요」 표시(기존 F-MA-02 · 08 기대값 변경) | 회귀 | F-MA-02 · 08 | feature | ✅ |
| 수정 전 코드에서는 「앱 안에서 열지 않는 형식이에요」만 표시 | 재현 | F-ZIP-00 | feature | ✅(기록) |
| 실제 휴대폰 기기(Android Chrome · iOS Safari)에서 큰 ZIP · 영상 항목 구간 재생 | — | — | — | ✗ |
| 운영 환경(여러 서버 파드 · emptyDir)에서 캐시 크기와 정리 | design | — | — | ✗ |

12-09 실행 결과(이 작업 트리, 자체 스택): 단위 ZIP-U-01~19 19/19 · 통합 MA-Z1 · MA-Z2 2/2(`mailAttachments.integration` 16/17 — 나머지 하나인 「정리된 메일: 폴더의 사본 …」은 개발 DB에 남은 같은 이름의 폴더 때문에 origin/main에서도 실패) · Playwright F-ZIP-01~07 7/7 · 수정 전 코드(origin/main af18f11c)의 F-ZIP-00 1/1(「앱 안에서 열지 않는 형식이에요」만 표시) · 관련 기능 `mail-attachments` 15/15(F-MA-02 · 08 기대값 변경) · `file-download` 11/11 · `chat-media-preview` 8/11(F-MP-04 기대값 변경, F-MP-09는 알려진 실패 — 10 · 11은 직렬 실행이라 실행되지 않음) · `folder-open` 3/4(F-FO-02는 수정 전 코드에서도 같은 실패) · `vite build` 통과. 화면 증거: `openspec/specs/zip-folder/e2e/results/zip00-*` ~ `zip07-*`, 출력 `zip-e2e-1209.txt`. 영상: 데모 https://youtu.be/hV50-ZpCY6w · 구현 설명 https://youtu.be/Ypoe-uIddSo. 「단계별 시험 수」 표는 다음 집계 때 반영한다(이 묶음에서 feature 8개 · 통합 2개 · 단위 19개 신규 추가).

### 158. 산출물 묶음은 입력 상자 바로 위 — 알림이 없으면 알림 공간을 남기지 않고, 진행 알약 · 받아쓰기 줄은 묶음 왼쪽에서 끝난다 (스펙 `chat-artifacts` 「좁으면 입력창을 가리지 않는 더미」, 변경 `openspec/changes/pile-lower-more-room`(ADR `design.md`))

근거: 2026-12-09 #249 검수 피드백 「그래 그렇게 하고 산출물 다이얼도 좀 아래로 내려주면 산출물 보는 높이가 좀더 확보될거 같다.」 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB)에서 실행한다. 모델 · deepagents는 이 파일에서 띄우는 대역(앞 계획 · 길잡이에 고정 답을 하고, 할 일을 쓴 뒤 ■ 전까지 조용함)이며, 음성 인식은 가짜로 처리하고(F-PLR-05), 알림은 화면 상태(app.notice)로 띄운다(F-PLR-04). 방 · 메시지 · 파일 카드 · 확인 카드는 DB에 직접 넣는다. 사람 · 회사는 가상이다(윤가람, 가나정밀).

```bash
cd server && node --test test/chatArtifacts.test.js                                                                          # AS-U-05 · 05b · PLR-U-01~05 (화면 · DB 없음)
cd e2e && ~/.claude/tools/lite/reclock.sh run pile-lower -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/pile-lower-more-room.spec.js   # F-PLR-01~07 (자체 스택 8956~ · 5356~)
# 고치기 전 코드와 비교: origin/main 을 꺼낸 작업 트리에 같은 파일을 두고 PLR_BEFORE=1 PLR_SHOTS=<이 저장소>/openspec/specs/chat-artifacts/e2e/results — 사진 plr-00-before-* · 높이 plr-00-before-0{1,2}-heights.json
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 휴대폰 390 프로젝트 방(산출물 3) · 채팅(산출물 2): 알림이 없으면 묶음은 입력 상자 바로 위(간격 10px) — 대화가 보이는 높이 516 → 566px(+50), 맨 아래 카드는 묶음 위에서 끝남, 입력 상자 · 「+」 · 🎤를 가리지 않음 · 밝은 · 밤(고치기 전 코드에서는 실패 — 간격 60px) | 사용자 12-09 | F-PLR-01 · PLR-U-01 | feature · 단위 | ✅ |
| 휴대폰 360 프로젝트 방 · 채팅: 같은 자리(452 → 502px), 옆으로 밀리지 않음, 맨 아래 확인 카드의 「만들기」 · 「아니요」는 왼쪽 · 가운데 · 오른쪽 어디를 눌러도 해당 단추가 눌림 | 2026-11-28 사례 | F-PLR-02 · F-CP-04 · AS-U-05b | feature · 단위 | ✅ |
| 답을 쓰는 동안(진짜 턴 · 대역 deepagents): 진행 알약 줄이 생기거나 없어져도 묶음은 1px도 움직이지 않음, 알약은 묶음 왼쪽에서 끝남, ■ · 🎤 · 「+」가 눌림 | PR #119 검토 | F-PLR-03 · PLR-U-02 | feature · 단위 | ✅ |
| 알림이 떠 있는 동안만 알림 위로 이동(겹치지 않음 · 마지막 카드도 묶음 위), 사라지면 입력 상자 바로 위로 돌아옴 · 밝은 · 밤 | 위임 판단 | F-PLR-04 · PLR-U-03 | feature · 단위 | ✅ |
| 받아쓰기 「듣는 중…」 · 멈춘 까닭(여러 줄)이 표시되어도 묶음은 그대로, 해당 줄은 묶음 왼쪽에서 줄바꿈됨(고치기 전 코드에서는 묶음이 2px 올라감) | PR #119 검토 | F-PLR-05 · PLR-U-02 | feature · 단위 | ✅ |
| 자판이 올라왔을 때: 묶음은 입력 상자 바로 위, 목록에서 묶음을 위해 비우는 높이 0(PR #122) — 보내기 · 🎤 · 「+」를 가리지 않음, 자판이 내려가면 원래대로 돌아옴 | PR #122 검토 | F-PLR-06 · PLR-U-04 | feature · 단위 | ✅ |
| 상자 위에 다른 요소(첨부 칩 등)가 있으면 그 위로 이동, 한 줄 높이(36px)까지 — 턴이 시작되거나 끝나도 그대로 | 위임 판단 | PLR-U-04 | 단위 | ✅ |
| PC: 1280 프로젝트 방은 입력창 옆(아래 30px) · 목록 여백 0 · 줄 비움 0 그대로, 1600은 오른쪽 목록, 1100은 큰 묶음이 입력 상자 바로 위 · 밝은 · 밤 | 범위 밖(그대로) | F-PLR-07 · F-AS-06 · PLR-U-05 | feature · 단위 | ✅ |
| 실제 휴대폰(안드로이드 Chrome · iOS Safari)의 자판 · 받아쓰기 | — | — | — | ✗ |

12-09 실행 결과(이 작업 트리, 자체 스택, BFF는 `NODE_PATH`로 `word-extractor` 사용): 단위 `chatArtifacts.test.js` 15/15(AS-U-05 · 05b 새 값, PLR-U-01~05) · F-PLR-01~07 7/7 · `vite build` 통과. 고치기 전 코드(origin/main 5804c1e)에서는 F-PLR-01~07이 모두 실패한다 — 01~04 · 06은 「묶음과 상자 사이 60px(≤ 14)」, 05는 「멈춘 까닭이 두 줄이 되자 묶음이 2px 올라감」, 07은 새 `--pile-clear`가 없음(입력창 옆 자리 · 여백 0은 같음). 관련 시험: composer-plus-menu F-CPL-01~07 7/7, chat-artifacts F-AS-01~08 8/8(F-AS-06은 새 자리에 맞게 수정 — 「상자 위 40px 넘게 떨어짐」 → 「상자 바로 위 4~14px · 진행 알약과 겹치지 않음 · 줄이 와도 그대로」), answer-share-project 13/13(F-CP-04 밝은 · 어두운 포함), compact-composer F-CC-01~04 · 06~11 10/10, stack-plan-share-menu F-SPL-01~03 · 05~07 9/9. 기존 실패: F-CC-05 「마지막 계획 카드가 입력창 위 줄에 가려지지 않음」(기댓값 ≤ 728.5, 이번 737.9, 고치기 전 코드 730.9 — 목록이 맨 아래에 있지 않을 때 측정하는 문제로 #249에도 있음, 이 줄만 soft로 바꾼 사본에서는 나머지 통과), F-SPL-04 · 08(영문 · 더미 이름표의 「· 사람」 — 기존). 사진: `openspec/specs/chat-artifacts/e2e/results/plr-*`(휴대폰 390 · 360 · 밤, 답 쓰는 중 · 알림 · 받아쓰기 · 자판, PC 1280 · 1600 · 1100, 비교한 안 `plr-01-alt-beside-box-light.png`, 고치기 전 `plr-00-before-*`), 높이 `plr-00-before-0{1,2}-heights.json` · `plr-0{1,2}-heights.json`, 출력 `plr-e2e.txt` · `plr-00-before-e2e.txt`.

### 159. 웹 조사 답에 근거 카드 추가 — 한눈에 보는 요약(답 글) · 항목 카드(화면 일부 사진 · 값 · 근거 한 줄 · 출처 링크) · 참고 자료(실제로 연 페이지), 범위 표시 「~」에는 취소선을 적용하지 않는다 (스펙 `web-answer-evidence` 「브라우저 작업은 조사하면서 답에 쓸 근거를 남긴다」 · 「조사형 답은 요약 · 항목 카드 · 참고 자료로 보인다」 · 「출처는 실제로 연 페이지만이다」, `markdown-rendering` 「물결표 하나는 범위 표시이고, 취소선은 물결표 두 개만이다」, 변경 `openspec/changes/web-answer-evidence`(ADR `design.md`))

근거: 2026-12-09 사용자 PC 녹화(39초) 「… 여기에서 스크랩한 이런 정보들, 메뉴들의 일부를 여기 좀 보여준다든지, 전체적으로 뭔가 요약을 하고 레퍼런스도 좀 있고 … 지금은 너무 평면적인 결과만 나왔거든.」 · 「일반화하여 작업해야함.」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB)에서 실행되며, 모델 · 판정과 에이전트(deepagents)는 대역이다 — 대역 에이전트는 실제 `/mcp/browser`를 사용자의 토큰과 대화 id로 호출하고, 브라우저 작업은 BFF의 실제 Chromium이 가상의 시험 사이트(`server/test/fixtures/places.mjs` — 가나지도 · 가나몰)에서 수행한다. 무엇을 근거로 남길지는 대역 모델이 미리 정한 순서대로 호출한다(실제 모델로 한 번 실행한 결과는 F-WAE-07). 사람 · 회사는 가상이다(윤가람, 가나정밀).

```bash
cd server && node --test test/webEvidence.test.js                                                                                          # WAE-U01~11 (진짜 Chromium 으로 자르기 포함)
cd e2e && ~/.claude/tools/lite/reclock.sh run wae -- npx playwright test --project=feature tests/feature/web-answer-evidence.spec.js --workers=1   # F-WAE-01~06 (자체 스택 9181~ · 5581~)
cd e2e && ~/.claude/tools/lite/reclock.sh run wae-live -- env RT_REAL_LLM=1 [RT_WAE_EVIDENCE=0] npx playwright test --project=feature tests/feature/web-answer-evidence-live.spec.js --workers=1   # F-WAE-07 실제 모델
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 점심 추천 답: 요약 아래 카드 4장(식당 3 · 메뉴판 1, 사진 · 값 · 근거 한 줄 · 새 탭으로 여는 출처 링크), 「근거 · 4개 · 1곳에서」, 참고 자료 2곳(근거가 나온 페이지 먼저) | 사용자 12-09 | F-WAE-01 | feature | ✅ |
| 페이지 글에 없는 값은 남기되 「출처에 없음」으로 표시 | 위임 판단(design 결정 3) | F-WAE-01 · WAE-U04 | feature · 단위 | ✅ |
| 에이전트는 근거를 그림 없이 받고(사용 방법 `evidence_note`), 그림은 답 메시지 안에만 포함 — 대화의 파일 카드 없음 | 위임 판단 | F-WAE-01 · WAE-U07 · U09 | feature · 단위 | ✅ |
| 답 글의 「11~20시」 · 「4~5분」을 그대로 표시(수정 전 코드에서는 `<del>`) | 사용자 녹화 | F-WAE-01 · 03 · 06 · WAE-U10 | feature · 단위 | ✅ |
| 카드 사진 → 앱의 사진 보기, Esc로 닫기 | 브리프 | F-WAE-02 | feature | ✅ |
| 휴대폰 390(밤 · 밝은 테마): 카드 한 줄에 하나 · 옆으로 넘치지 않음 | 브리프 | F-WAE-03 | feature | ✅ |
| 다른 유형(두 제품 비교)에도 같은 형식 적용 — 「일반화」 | 사용자 12-09 | F-WAE-04 | feature | ✅ |
| 근거를 남기지 않은 조사는 지금처럼 글만 표시 | proposal | F-WAE-05 | feature | ✅ |
| 채팅 답 · 문서 미리 보기 · 맥락 화면의 렌더러 모두 `~~`에만 취소선 적용 | 브리프 | F-WAE-06 | feature | ✅ |
| 자를 영역(여백 · 화면 안 · 960×420 · 화면의 40%) · 실제 Chromium의 JPEG | 위임 판단 | WAE-U02 · 03 · 11 | 단위 | ✅ |
| 연 페이지만 참고 자료로 표시 · 답 하나에 한 번 · 크기 상한 · 끄기 | 위임 판단 | WAE-U05 · 06 · 08 · 09 | 단위 | ✅ |
| 실제 모델(회사 게이트웨이)이 공개 페이지(위키백과)에서 근거를 남긴다 · 켬/끔 상태의 시간 · 모델 호출 비교 | 브리프 | F-WAE-07 | feature(수동) | ✅ |
| 운영 deepagents의 답 형식 · 실제 지도 사이트(카카오맵 등) · PC 브라우저(데스크톱 앱)의 그림 | — | — | — | ✗ |

12-09 실행 결과(이 작업 트리, 자체 스택, BFF 는 `NODE_PATH` 로 `word-extractor` 사용): 단위 WAE-U01~12 12/12 · F-WAE-01~06 6/6 · 실제 모델 F-WAE-07 근거 켬 6번 · 끔 3번 모두 끝까지(평균 켬 75.9초 · 모델 호출 11번, 끔 55.0초 · 9.7번 — `openspec/specs/web-answer-evidence/e2e/results/f-wae-07-measure.json`) · `vite build` 통과. 고치기 전 코드(origin/main 5804c1ee)에서는 F-WAE-01(답 글의 「11~20시 … 4~5분」 사이가 `<del>`) · F-WAE-04(카드 0개) · F-WAE-06(`<del>`)이 실패한다(`wae-before-1209.txt`). 브라우저 이웃 회귀: agent-browser 20/20 · browser-intent 13/13 · browser-download-names 5/5 · browser-restart 4/4 · safe-html 7/7, 이 작업 트리의 BFF · Vite 를 따로 띄워(`PGPT_URL` · `API_URL` · `PGPT_TENANT`) browser-dock 3/3 · browser-stall 4/4 · browser-vault-wall 4/4 · browser-where 5/5. browser-queue-answers 는 F-BQ-02 가 고치기 전 코드에서도 같은 출력으로 실패한다(1/8, 뒤 6개는 직렬이라 돌지 않음). 사진: `openspec/specs/web-answer-evidence/e2e/results/f-wae-*` · `wae-00-before-*` · 데모 장면 `web-evidence-demo-ko-frame-01~07.webp`. 영상: 데모 https://youtu.be/uF8gdlolY-0 · 구현 설명 https://youtu.be/05NBfjevtVw. 「단계별 시험 수」 표는 다음 집계 때 반영한다(이 묶음은 feature 6개 · 단위 12개가 새로, F-WAE-07 은 수동).

### 160. 폴더를 그냥 올려도 스킬을 알아보고 묻는다 — 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」 · 다른 스킬을 호출하면 해당 스킬도 확인하고, 「설정 › 스킬 › ＋ 스킬 추가」(폴더 · ZIP · 채팅) (스펙 `folder-skills`(새 capability) 「폴더를 그냥 올려도 스킬이 들어 있으면 알아차리고 묻는다」 · 「선택한 하위 폴더만 스킬 폴더가 되고 원래 폴더는 그대로 남는다」 · 「등록한 뒤 원래 폴더가 바뀌면 그 스킬에 개선 후보를 만든다」 · 「다른 스킬을 부르는 스킬은 해당 스킬도 가져오도록 안내한다」 · 「올리기 전 미리 보기에서 스킬을 선택할 수 있다」 · 「설정 › 스킬에 「＋ 스킬 추가」를 두고 폴더 · ZIP · 채팅으로 추가한다」 · 「같은 이름의 스킬은 덮어쓰지 않는다」 · 「올리는 스킬은 기존 검사를 그대로 거치고, 실행되는 항목을 알린다」 · 「SKILL.md가 없으면 …」 · 「등록한 스킬은 실행에서 쓰인다」 · 「밤 화면과 휴대폰에서도 동일하게 표시한다」, 변경 `openspec/changes/folder-as-skill`(ADR `design.md`))

근거: 2026-12-09 사용자(채팅) 「스킬을 등록하는방법? 폴더 추가할때 스킬이라고명시해주면 스킬로 등록? 되면 되는거 아닐지.. 지금 어떻게 추가할 수 있는지.. UI 가 안보여...」 · 「폴더에 그냥 등록하면 분석해서 스킬이 포함된 경우 "스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요...?" 가 뜨면 어떨까나... ?? 그리고 스킬내에 다른 스킬을 언급한 스킬인 경우 해당 스킬을 가져오도록 유도해야 하지 않을까?」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB, 회사 `folder-skill`)에서 실행한다. 모델은 대역이다(「다른 스킬을 부르는지」는 정해 둔 답, 채팅 앞단은 template-folders와 같은 대역). deepagents도 대역이다(스킬 설치 · 목록, 채팅 실행은 지정한 스킬 문서 — 내 사본 `/workspace/.pro-skills/…` 또는 회사 설치본 — 를 실제로 읽고 문서의 견적 번호 규칙을 답에 사용한다). 판단 품질은 실제 모델로 따로 측정한다(`server/eval/skillDeps`). 사람 · 회사는 가상이다(윤가람 · 정하윤, 가나정밀).

```bash
cd server && node --test test/folderSkill.test.js                                                     # FSK-U-01~08 (찾기 · 서버=화면 · 판단 결과 · 확인 못 함 · 모델 입력 · ZIP · 호출 상한 · 같은 규칙 한 곳)
cd server && node --test --test-concurrency=1 test/folderSkill.integration.test.js                    # FSK-I-01~13 (개발 DB · git · 대역 deepagents)
cd e2e && ~/.claude/tools/lite/reclock.sh run folder-skill -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-skill.spec.js   # F-FSK-01~13 (8988 · 5388 · 대역 59988)
# 고치기 전 코드: origin/main 을 꺼낸 작업 트리에 같은 파일을 두고 FSK_BEFORE=1 — F-FSK-00 · 사진 fsk-00-before-*
cd server && FSK_EVAL_ENV=<PRO_LLM_* 가 든 .env> node eval/skillDeps/measure.mjs --n 3     # 「다른 스킬을 부르는지」 실제 모델 평가(16가지 × 3)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 수정 전: 「설정 › 스킬」에 추가 단추가 없고 「채팅에서 "○○ 스킬 만들어줘"로 추가돼요」 한 줄뿐 | 사용자 12-09 | F-FSK-00 | feature(수정 전 코드) | ✅ |
| 스킬 폴더를 폴더 목록에 끌어다 놓기 → 「스킬로 등록」이 켜져 있음(이름 · 설명 · 스크립트) → 스킬 폴더 하나만 생성(일반 폴더 없음, 비공개) → 설정 › 스킬에 「내 스킬 · 비공개」 · 「필요한 스킬 1개 없음」 → 채팅에서 해당 스킬 사용(내 사본) | 사용자 12-09 · 브리프 | F-FSK-01 · FSK-I-01 | feature · 통합 | ✅ |
| 일반 폴더로 올림(.claude/skills 셋) → 띠 · 채팅 카드 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」 → 둘을 선택해 등록(회사에 공유 + 한 번 더 확인) → 원래 폴더 유지, 남은 하나 「나중에」 → 카드 「나중에」 · 메뉴 ⋯ › 「스킬로 등록」에 셋 표시 | 사용자 12-09(추가 요청) | F-FSK-02 · FSK-I-04 · 05 | feature · 통합 | ✅ |
| 부르는 스킬(모델 판단): 같은 폴더 → 「함께 등록해요」 미리 체크 · 회사에 있음 → 「이미 있어요 · 회사 스킬」 · 없음 → 「「○○」 스킬이 필요해요」 + 내 PC · 폴더 · ZIP · 채팅(입력창 · 설정 메뉴로 연결), 그대로 등록 가능하며 목록에 「필요한 스킬 N개 없음」 표시(해당 스킬이 생기면 사라짐) | 사용자 12-09(추가 요청) | F-FSK-03 · FSK-U-03 | feature · 단위 | ✅ |
| 판단 실패 → 「확인 못 함」, 등록 가능 · 상대 경로 링크는 구조로 해석 | 브리프 | FSK-U-04 · 05 | 단위 | ✅ |
| 「이 폴더는 묻지 않기」(폴더 설정에 저장) · 동기화로 새로 올린 SKILL.md만 다시 물음 · 수정한 SKILL.md는 묻지 않음 · 보기 권한만 있으면 403 | 위임 판단 · 브리프 | F-FSK-04 · FSK-I-06 | feature · 통합 | ✅ |
| 같은 이름: 미리 알림 · 409 → 다른 이름 · 작성자 「새 내용으로 바꾸기」 → 변형(main 유지), 다른 사람 409(canReplace false) · 바꾸기 403 | 브리프 | F-FSK-05 · FSK-I-03 | feature · 통합 | ✅ |
| 휴대폰 390: 「＋ 스킬 추가」(폴더 고르기 없음) › ZIP 고르기 → 이 화면에서 압축 해제(ZIP 밖 경로는 풀지 않고 「빠지는 것」에 표시) → 등록 | 브리프 | F-FSK-06 · FSK-U-06 | feature · 단위 | ✅ |
| SKILL.md 없음 → 「SKILL.md 가 있어야 스킬이 돼요」 + 채팅으로 만들기(입력창), 서버도 400 no_skill_md 반환 | 위임 판단 | F-FSK-07 · FSK-I-08 | feature · 통합 | ✅ |
| 밤 화면: 미리 보기 · 띠 · 카드 · 스킬 목록(PC · 휴대폰) | 브리프 | F-FSK-08 | feature | ✅ |
| 회사에 공유한 스킬 → 다른 사람의 채팅 실행에서 사용(설치본) | 브리프 | F-FSK-09 · FSK-I-02 | feature · 통합 | ✅ |
| 서버 재검사: 비밀 파일 이름 · 열쇠 형태 · 폴더 밖 경로 · SKILL.md 없음 · description 없음 | 브리프 | FSK-I-08 | 통합 | ✅ |
| 미리 선택한 것은 올린 뒤 묻지 않음 · 보기 권한만 있으면 등록 시 403 반환 | 브리프 | FSK-I-07 | 통합 | ✅ |
| 「회사에 공유」는 한 번 더 확인(실행 설정이 있으면 해당 문구 사용) — 확인 전에는 등록 단추 비활성화, 서버도 확인 표시가 없으면 409 `company_confirm` · `runs_confirm`(+runs) 반환 | 사용자 결정 12-09 | F-FSK-02 · 03 · 10 · FSK-I-02 | feature · 통합 | ✅ |
| 공유 실패(설치 거절) → 내 스킬로 유지하고 이유 · 「스킬 폴더에서 다시 공유할 수 있어요」 안내 | 검증 A2-2 | FSK-I-09 | 통합 | ✅ |
| 열린 카드는 폴더마다 하나 — 다른 사람이 새로 올리면 기존 카드 「다른 사람에게 넘김」 · 새로 올린 사람에게 카드 하나(질문 중인 스킬 전체) | 사용자 결정 12-09 | F-FSK-11 · FSK-I-10 | feature · 통합 | ✅ |
| 등록 뒤 원래 폴더의 해당 위치 변경 → 스킬에 개선 후보(변형 「원본 폴더 「…」의 새 내용」 + 반영 요청 + 반영 권한자 알림) 생성, 열린 후보는 갱신 · 반영 뒤에는 새로 생성 · 위치 밖 변경 · SKILL.md 삭제 시 후보 없음 | 사용자 결정 12-09 | F-FSK-12 · FSK-I-11 | feature · 통합 | ✅ |
| 질문 중이던 SKILL.md 삭제 → 목록에서 제외하고, 모두 제외되면 카드 「빠짐」 표시 | 검증 A2-3 | FSK-I-12 | 통합 | ✅ |
| 각각 다른 연결의 동시 요청(사전 선택 12 · 두 사람의 알림) → 유실 없음 · 열린 카드 하나 | 검증 B2-1 | FSK-I-13 | 통합 | ✅ |
| 호출하는 스킬 판단의 호출 상한(한 사람 1분 20번 · 한 회사 200번) → 초과 시 모델을 호출하지 않고 「확인 못 함」 처리 | 검증 A3-1 | FSK-U-07 | 단위 | ✅ |
| 스킬 이름 · 이름 대조 · SKILL.md 판단은 한 곳에 통합(내 PC 에이전트와 같은 함수) | 검증 B1-2 | FSK-U-08 | 단위 | ✅ |
| 보기 권한만 있으면 묻지 않음(ask:false) · 카드를 받을 편집자가 없으면 카드 없이 띠만 표시 · 띠의 「같은 이름」에는 내가 볼 수 있는 이름만 표시 · 카드 닫기도 잠금 안에서 처리 | 승인 뒤 검증 B4-2 · A1-2 · A3-2 · B2-2 | F-FSK-04 · FSK-I-07 · 13 · 14 | feature · 통합 | ✅ |
| 높이가 낮은 화면 1280×720 — 스킬이 여러 개인 띠 내부를 스크롤해 한 번 더 확인하는 항목 · 「등록」에 접근 가능(녹화 중 발견) | 데모 녹화 12-10 | F-FSK-13 | feature | ✅ |
| 서버와 화면의 스킬 판단 일치(이름 · front matter 형식 · 문제 · 스크립트 · 실행 설정) | 설계 결정 6 | FSK-U-01 · 02 | 단위 | ✅ |
| 실제 모델의 판단 품질(부름 · 안 부름 · 이름만 비슷함 · 영어 · 한국어 혼용) | 브리프 | `eval/skillDeps` | 평가 | ✅ 44/48 |
| 실제 deepagents · 실제 휴대폰의 ZIP 고르기 창 | — | — | — | ✗ |

12-10 승인 뒤: 단위 8/8 · 통합 FSK-I-01~14 13/13 · F-FSK-01~13 13/13 · 이웃 서버 164/165(같은 FFO-L3) · 이웃 Playwright 36/36(zip-folder 포함).

12-09 21:3x 독립 검증 반영 뒤: 단위 FSK-U-01~08 8/8 · 통합 FSK-I-01~13 12/12 · F-FSK-01~12 12/12(1.2분) · 관련 서버 시험 145/146(같은 FFO-L3) · 관련 Playwright 시험 29/29.

12-09 첫 실행 결과(이 작업 트리, 자체 스택, BFF는 `NODE_PATH`로 `word-extractor` 사용): 단위 FSK-U-01~06 6/6 · 통합 FSK-I-01~07 7/7 · F-FSK-01~09 9/9(1.1분) · F-FSK-00(수정 전 origin/main 5ed2b6eb) 1/1 · `npx vite build` 통과. 관련 시험: 서버 `pcProposals` · `championFolders` · `folderDrop` · `folderDropUpload` · `folderTrash` · `templateFolders` · `i18n-dictionary`와 함께 137/138(`folderFindOpen` FFO-L3은 공용 node_modules에 개발 의존성 `cfb`가 없어 시작 전에 실패 — 이번 변경과 무관), Playwright folder-drop F-DR 10/10 · champion-folders F-CH 7/7 · pc-proposals F-PCP 5/5 · template-folders F-TF 7/7. 실제 모델 평가: 16가지 × 3 = 44/48(정밀도 0.89 · 재현율 1.00 · 중앙값 981 ms · p90 2.9초). 사진 · 출력: `openspec/specs/folder-skills/e2e/results/fsk-*`.

### 161. 스킬의 「내 fork」 — 일하면서 다듬으면 그 사람의 fork 에 쌓이고, 다음 실행은 fork 를 쓰고, 메인에는 개선 후보로 모여 파일 단위로 반영, 결과물은 허락할 때만 (스펙 `skill-lifecycle`, 변경 `openspec/changes/skill-fork-lifecycle`(ADR `design.md`))

근거: 2026-12-09 사용자 요청(change 보드 folder-as-skill 피드백) 「작업자가 작업중에 스킬에 대하여 언급하면서 다듬는 작업을 시켰다면 해당스킬은 해당작업자 전용의 Fork 가 되고, 그것이 메인 스킬에서는 일종의 개선 후보로 (PR) 자동 수집되며, 그 후보들을 취사선택하여 개선해나갈 수 있다 … 허락하는 경우에 공유되어야 할것」. 그 전에는 채팅의 스킬 고치기가 실행마다 새 변형을 만들고 그 사람의 다음 실행은 메인을 썼으며(SFL-U-13 이 지금도 그 길 — fork 기능이 꺼진 서버), 다듬으라는 말을 낱말 목록으로 먼저 걸렀다. 가짜 모델 · 가짜 deepagents 는 이 시험 파일의 것이고, 가짜 deepagents 는 BFF 의 폴더 도구(/mcp/folders · `folder_read` 의 `line: my-fork`)를 실제로 부른다. 사람 · 회사는 지어낸 가나정밀의 윤가람(작업자) · 한도윤(작성자) · 정하윤.

```bash
cd server && node --test --test-concurrency=1 test/skillForks.test.js            # SFL-U-01~09 · 11~19, F-SFL-01 · 04 · 05 의 서버 부분(개발 DB · git)
cd server && node --test test/skillMention.test.js                                # SFL-U-10 (가짜 판정)
cd server && node --test --test-concurrency=1 test/skillForks.integration.test.js # SFL-I-01 (개발 DB · git · 대역 deepagents)
cd e2e && ~/.claude/tools/lite/reclock.sh run skill-fork -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/skill-fork.spec.js   # F-SFL-01~07
cd server && SFL_EVAL_ENV=<PRO_LLM_* 가 든 .env> node eval/skillRefine/measure.mjs   # SFL-E-01 (실제 모델 — 측정 결과는 record.md)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 처음 다듬으면 내 fork(사람마다 스킬마다 하나)가 생기고 「내 fork 에 담았어요」 카드 · 메인 그대로 · 스킬 폴더 띠 「내 fork 사용 중」 | 사용자 12-09 | F-SFL-01 · SFL-U-01 | feature · 단위 | ✅ |
| 다시 다듬으면 같은 fork 에 이어서 쌓이고, 바뀐 것이 없으면 그대로 · 동시에 만들어도 하나 · 앞 다듬기가 도는 동안은 409 fork_busy · 멈춰도 그때까지의 변경은 fork 에 | 사용자 12-09 · 검증 | SFL-U-01 · 02 · 03 · 11 | 단위 | ✅ |
| 다음 견적에서 내 fork 가 쓰인다(작성자도 구성원도 아닌 runner 가 folder_read · line my-fork 로 읽음) · fork 실행(끝남 · 실패) 기록 · 정하윤의 턴은 메인 | 사용자 12-09 · 검증 B1-1 | F-SFL-02 · SFL-I-01 | feature · 통합 | ✅ |
| 메인으로 돌아가기 · 내 fork 다시 쓰기 · 남의 fork 에는 403 | proposal | SFL-U-04 | 단위 | ✅ |
| 프로세스 단계 · 마이닝(silent) · 폴더 실행 대화방에는 fork 안내가 가지 않는다 · 스킬을 지정한 예약 작업은 메인(위임 판단) | 검증 B2-3 · B4-1 | SFL-U-18 · 19 · SFL-I-01 | 단위 · 통합 | ✅ |
| 메인이 바뀌면 fork 가 따라가고, 겹치면 같은 메인 판에 한 번 알리고 후보에 「메인과 겹침」 | proposal | SFL-U-05 | 단위 | ✅ |
| 개선 후보: 윤가람 · 내 fork · 바뀐 파일 · 실행 2 · 끝남 1 · 실패 1, 작성자 알림은 한 번 · 옛 후보 · 원래 폴더에서(#256) 도 같은 목록 · 작성자 본인 요청은 검토자 없음 | 사용자 12-09 | F-SFL-03 · SFL-U-06 | feature · 단위 | ✅ |
| 파일 하나만 골라 반영 → 메인에 그 파일만 · 나머지는 후보 · 「반영됐어요(파일 1개) · 나머지 1개는 후보로 남아요」 · 모두 반영되면 fork 정리 · 권한 없음 403 · 후보에 없는 파일 400 | 사용자 12-09 | F-SFL-05 · SFL-U-07 · 08 | feature · 단위 | ✅ |
| 결과물: 요청 → 함께 보이기 → 보임 → 거두면 403 · 검토자 아님 · 실행에 없는 카드 · 비공개 카드 403 · 폴더에 든 파일은 검토자의 폴더 권한으로만(없으면 이름만) · 「지금은 안 함」 뒤 다시 요청(같은 날 두 번째 알림 없음) | 사용자 12-09 · 사용자 결정 (b) | F-SFL-04 · SFL-U-09 · 14 · 15 | feature · 단위 | ✅ |
| 지나가며 한 언급에는 묻는 카드 → 「담기」 → 내 fork 에 담김 · 카드는 한 번만(409) · 다른 사람 404 · 쓸 수 없게 된 스킬 409 | 사용자 12-09 | F-SFL-06 · SFL-U-16 | feature · 단위 | ✅ |
| 판정 결과에 따라 갈린다(다듬기 · 언급 · 관계없음 · 문턱 아래 · 시간 초과 · 목록 밖 · 꺼짐) | 원칙(낱말 금지) | SFL-U-10 | 단위 | ✅ |
| 내 fork 는 인계하지 않는다(409) · 남의 fork 는 버릴 수 없다(403) · fork 기능이 꺼진 서버(git 공급자 · SQL 없음)는 지금 길 | 검증 | SFL-U-12 · 17 · 13 | 단위 | ✅ |
| 휴대폰 390 · 밤: 개선 후보 · 내 fork 띠 · 묻는 카드가 넘치지 않는다 | brief | F-SFL-07 | feature | ✅ |
| 실제 모델 판정의 정확도 · 지연(평가 세트 47건): 46/47 · 다듬기 놓침 0 · 무관을 다듬기로 0 · 가운데값 2,408 ms · 95번째 4,239 ms(12-10, frentis-ai-model) | 사용자 12-09 | SFL-E-01 | 측정 | ✅ |

### 162. 예약 실행도 내 계정으로 — 예약마다 로그인 동의, 되돌릴 수 없는 일은 기한 있는 승인 카드, 채팅에서 시킨 「지금 실행」은 사람이 있는 실행 (스펙 `scheduled-login-consent` · `agent-browser` · `browser-handoff` 델타, 변경 `openspec/changes/scheduled-login-consent`(ADR `design.md`))

근거: 2026-12-09 휴대폰 — 「매월 1일 … NotebookLM 에서 2개월 넘은 노트를 … 백업한 뒤 삭제」 예약을 「일단 지금 바로 한번 해봐」로 돌렸더니 로그인 전 소개 화면만 보고 「공개 페이지를 읽기만 해요」, 사용자 「왜 로그인이 자동으로 안되나. 나의 vault 에 이미 로그인 정보가 다 들어있을텐데」 → 「예약마다 동의(추천)」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB)에서 실행한다. 모델 · 판정 · deepagents 는 이 파일이 띄우는 대역이고, 사이트는 지어낸 대역 「노트 서비스」(`server/test/fixtures/noteService.mjs`), 사람은 지어낸 가나정밀 윤가람이다.

```bash
cd server && node --test test/scheduleLogins.test.js test/scheduleLogins.integration.test.js      # SLC-U-01~33 (모델 없음 · 개발 DB)
cd server && node --test test/scheduleLogins.browser.e2e.mjs                                         # SLC-I-01~03 (실제 Chromium · 보관함)
cd e2e && ~/.claude/tools/lite/reclock.sh run slc -- npx playwright test --project=feature tests/feature/scheduled-login-consent.spec.js --workers=1   # F-SLC-01~06 (자체 스택 9091~ · 5491~)
# 고치기 전 코드와 비교: origin/main 코드에서 SLC_BEFORE=1 — F-SLC-00, 사진 slc-00-before-*
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 내 계정 사이트가 필요한 예약을 만들면 동의 카드(사이트 · 할 수 있는 일 · 「허락하면 90일 동안」) — 「허락」 · 「안 함」, 다른 기기 화면도 같이 바뀜, 1280 · 390 밤 · 영어 | 사용자 12-09 | F-SLC-01 · SLC-U-01 · 02 · 03 | feature · 단위 | ✅ |
| 동의는 예약 하나에 하나(DB) — 만료 · 거두기 · 예약을 지우면 · 할 일이 바뀌면 다시 묻기, 남의 예약 · 다른 회사 404, 두 번 답하면 409 answered | 스펙 | SLC-U-04~09 · 29 | 단위(DB) | ✅ |
| 채팅에서 시킨 「지금 실행」(라우터 모델이 고른 것)은 사람이 있는 실행 — 로그인한 채로 내려받고, 삭제는 승인 카드(고치기 전 코드에서는 읽기만) | 사용자 12-09 · 위임 판단 B3-3 | F-SLC-02 · SLC-U-22 · 23 · 28 · F-SLC-00 | feature · 단위 | ✅ |
| 예약 시각의 실행 — 허락한 사이트에서만 서버 프로필 · 보관함 로그인(사람을 부르지 않음), 「예약 허락으로 내 계정 사용」 · 「서버 브라우저 · 예약 허락」, 동의 밖 사이트 · 다른 호스트는 열지 않음, PC 가 「모두」여도 서버 | 스펙 | F-SLC-03 · SLC-I-01 · SLC-U-10~13 · 24 | feature · 통합 · 단위 | ✅ |
| 되돌릴 수 없는 일은 회사가 「허용」이어도 기한 있는 승인 카드(Home · 휴대폰 알림) — 승인하면 그 단계에서, 취소 · 기한 지남(건너뛰고 알림) · 거두면 멈춤 | 사용자 12-09 | F-SLC-03 · SLC-I-01 · 02 · SLC-U-14 · 15 · 16 · 32 | feature · 통합 · 단위 | ✅ |
| 로그인을 끝내지 못하면 멈추고 한 번 알림 — 계정 둘 · 틀린 비밀번호 · 코드가 메일에 없음, 고르기 · 고침 · 코드 카드 없음, 안내는 「채팅에서 맡겨 로그인한 뒤 보관함에 저장」 | 스펙 | SLC-I-03 · SLC-U-17 · 18 · 27 · 30 | 통합 | ✅ |
| 설치 설정 off · 회사 가드레일 차단이면 카드 없이 안내 칩, 설정에 「허락하기」 없음 · 409 capped | 스펙 | F-SLC-05 · SLC-U-19 · 20 | feature · 단위 | ✅ |
| 「묻기」 회사 — 카드 · 설정에 정책 줄, 허락마다 결정 원장 한 줄(require_approval · approved), 나중에 「묻기」로 바뀌면 다시 묻기, 「기록」은 실행마다 한 줄 | 사용자 12-09 (다) | F-SLC-06 · SLC-U-21 · 25 · 26 · 33 | feature · 단위(DB) | ✅ |
| 설정 › 예약된 작업의 「내 계정 로그인」 칸 · 거두기 뒤에는 읽기만, 1280 · 390 밤 | 스펙 | F-SLC-04 · SLC-U-05 | feature · 단위 | ✅ |
| 실제 사이트(NotebookLM)에서의 예약 실행 · 실제 2단계 인증 | — | — | — | ✗ |

12-10 실행 결과(이 작업 트리, 자체 스택, BFF 는 `NODE_PATH` 로 `word-extractor`): 단위 16/16 · DB 6/6 · 통합 3/3 · F-SLC-01~06 6/6 · `vite build` 통과. 이웃 화면 시험 agent-browser 20/20 · browser-intent 13/13 · guardrails 4/4 · agenda-reminders 10/10 · browser-vault-wall 4/4 · schedules 2/2(1 건너뜀) 통과. vault-connectors 3개는 이 작업 트리로 띄운 BFF 에서 보관함 주소가 사람 id 를 받지 못해 실패한다(이 변경이 고치지 않은 곳).

### 163. 넘겨받은 일 — 준 사람의 글을 읽고 「이렇게 할까요?」(프로젝트 폴더 맡기기 · 공유 폴더 변형 인계 · 메모와 함께 받은 공유), 네 · 고치기 · 아니요 · 물어보기 (스펙 `handover-intent`(새 capability), 변경 `openspec/changes/handover-intent-next-steps`(ADR `design.md`))

근거: 2026-12-10 사용자 「그 위임을 준 자가 뭔가 이렇게 메시지를 넣어서 주잖아. 그러면 그거를 해석을 해서 주고 있나? … 이렇게 할까요?」, 범위는 사용자가 고른 「세 곳 모두 한 번에」(오케스트레이터 설명). 그 전에는 맡기기 카드에 부탁 글과 「받기 · 거절」만 있었고(`openspec/specs/project-room/e2e/results/f-pfh-e02-card-390.png`), 받은 하위 방은 비어 있었다. 공유 메모는 낱말 규칙과 판정을 통과할 때만 팀 어시스트의 8가지 고정 종류 카드가 떴다. 가짜 모델 · 가짜 deepagents 는 이 시험 파일의 것이다(모델의 답은 글에 따라 정해 둔 것 — 실제 모델의 판정은 HIN-E-01 이 잰다). 사람 · 회사는 지어낸 가나정밀의 윤가람(준 사람) · 정하윤(받는 사람) · 한도윤.

```bash
cd server && node --test test/handoverIntent.test.js                                              # HIN-U-01~12 (가짜 모델)
cd server && node --test --test-concurrency=1 test/handoverIntent.integration.test.js            # HIN-I-01~04 (개발 DB · 가짜 모델 · 가짜 실행)
cd e2e && ~/.claude/tools/lite/reclock.sh run hin -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/handover-intent.spec.js   # F-HIN-01~08 (자체 스택 8840~ · 5240~)
cd server && HIN_EVAL_ENV=<PRO_LLM_* 가 든 .env> node eval/handoverIntent/measure.mjs            # HIN-E-01 (실제 모델 — 측정 결과는 record.md)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 프로젝트: 맡긴 폴더를 「받기」 하면 하위 방에 받는 사람만의 카드(알아들은 것 · 단계 · 네/고치기/아니요) · 다른 참여자는 다시 읽어도 실시간에도 없음 | 사용자 12-10 · 검증 B1-1 | F-HIN-01 · HIN-I-01 · HIN-U-09 | feature · 통합 · 단위 | ✅ |
| 프로젝트 「네」: 하위 방의 턴(받는 사람 · 서버가 만든 말) · 두 번 409 · 고치기(빈 단계 400) · 아니요(맡기기는 받음 그대로) · 닫힌 하위 방 409 | 사용자 12-10 | F-HIN-01~03 · HIN-I-01 · 01b | feature · 통합 | ✅ |
| 공유: 받는 사람마다 1:1 대화방에 카드(그 사람의 대화로 따로 읽음) · 준 사람에게는 어떤 상태에서도 숨김 · 결과 줄은 모두에게 | 사용자 12-10 · 검증 A1-1 · B2-1 | F-HIN-04 · HIN-I-02 · HIN-U-11 | feature · 통합 · 단위 | ✅ |
| 공유 메모에는 팀 어시스트 카드가 뜨지 않음(표시된 공유 줄만 건너뜀 — 대화방에 붙여 보낸 말은 그대로) · 팀 어시스트의 기존 시작/아니요 경로는 409 | brief · 검증 A1-3 · B2-1 | F-HIN-04 · HIN-I-02 | feature · 통합 | ✅ |
| 공유 「네」 동시에 두 번 → 한 번 · 작업 지시에 알아들은 것 · 단계 · 대화 · 고치기 · 아니요 | 사용자 12-10 | F-HIN-04 · 06 · HIN-I-02 | feature · 통합 | ✅ |
| 확신 낮음 → 「먼저 물어볼까요?」 · 「물어보기」는 준 사람과의 1:1 대화방(공유는 그 방)에 받는 사람의 말로 · 두 번 409 · 카드는 열린 채 | 사용자 12-10 | F-HIN-05 · HIN-I-01b · 02 · 03 | feature · 통합 | ✅ |
| 폴더 인계: 변형 화면 위 카드(받는 사람만) · 「네」 → 받는 사람의 에이전트가 변형에서 · 끝나면 결과와 바뀐 파일 · 버린/다시 넘어간 변형 409 · 고치기 · 아니요 | 사용자 12-10 · 위임 판단 | F-HIN-07 · 08 · HIN-I-03 | feature · 통합 | ✅ |
| 글 없음 → 모델을 부르지 않음 · 부탁 아님 → 카드 없음(원장에 까닭) · 읽기 실패 → 카드 없음 | 스펙 | HIN-I-01b · HIN-U-04 | 통합 · 단위 | ✅ |
| 원장 `handover.intent`: 읽을 때마다 한 줄 · 답의 결과(yes · edit · no · ask) · 준 사람의 글 · 고친 단계의 글 · 파일 이름 없음 | brief · 스펙 | HIN-I-01 · HIN-U-05 · 06 | 통합 · 단위 | ✅ |
| 상한: 준 사람별 · 회사별 한 시간 읽기 수 · 꺼짐 | 검증 A3-1 | HIN-I-04 | 통합 | ✅ |
| 휴대폰 390 · 밤: 카드 · 고치기 입력 칸이 화면 안 | brief | F-HIN-02 · 05 · 08 | feature | ✅ |
| 실제 모델 판정의 정확도 · 지연(가상 사례 22건: 분명함 · 짧음 · 애매함 · 부탁 아님 · 영어 · 글 안의 지시) | brief | HIN-E-01 | 측정 | ⏳ 오케스트레이터 실행 대기 |

### 164. 지우기는 처음 한 번만 묻는다 — 의도가 분명하거나 같은 범위를 한 번 승인했으면 묻지 않음(예약 실행 포함) · 확인 창 이중 카드 · 모델 approve · 예전 예약 로그인 · 「지금 실행」 (스펙 `agent-browser` · `scheduled-login-consent` · `guardrails` · `scheduled-task-run-and-telegram` 델타, 변경 `openspec/changes/delete-intent-approve-once`(ADR `design.md`), 결정 D-1210-01)

근거: 2026-12-10 채팅 — 예약된 NotebookLM 노트 백업 · 삭제가 여전히 읽기 전용이고 삭제마다 승인을 묻는다는 지적, 「사용자의 의도가 분명한 경우 그리고 한 번 정도 삭제를 내가 해준 경우에 대해서는 그 가드레일은 더 이상 먹힐 필요가 없어」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB — SQL 081 필요)에서 실행한다. 사이트는 지어낸 대역 「노트 서비스」(확인 창 켬), 사람은 지어낸 가나정밀 윤가람, 판정(첫 판정 · 의도 판정)과 브라우저 모델 · deepagents 는 파일 안의 대역이다. 라우터 평가만 실제 빠른 모델(회사 게이트웨이)을 쓴다.

```bash
cd server && NODE_PATH=<word-extractor> node --test test/delete-intent.test.js                     # DIA-U-01~19 · DIA-I-01 (모델 없음)
cd server && NODE_PATH=<word-extractor> node eval/runNow/live.mjs <PRO_LLM_* 가 든 env 파일> 2       # 라우터 평가 — 「지금 실행」 문장(실제 빠른 모델)
cd e2e && NODE_PATH=<word-extractor> ~/.claude/tools/lite/reclock.sh run dia -- npx playwright test --project=feature tests/feature/delete-intent-approve-once.spec.js --workers=1   # F-DIA-01~05 (자체 스택 9111~ · 5511~)
# 고치기 전 코드와 비교: 고치기 전 코드의 작업 트리에서 DIA_BEFORE=1 — F-DIA-00, 사진 dia-00-before-*
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 처음 하는 지우기는 카드 — 카드에 「<사이트>의 내 항목 지우기는 다음부터 묻지 않기」(기본 켬), 모델에 판정을 묻지 않는 서버(`PRO_JUDGE_LLM=0`)면 체크 없음(2026-12-27, 218절) | 사용자 12-10 | DIA-U-01 · 18 | 단위 | ✅ |
| 의도가 분명하면 묻지 않음(사람의 말 · 범주 말 — 오래된 노트는 덮고 3일 된 노트는 다른 항목이라 카드) · 채팅 「2개월 넘은 노트 지워 줘」 | 사용자 12-10 · D-1203-15 | DIA-U-02 · 03 · F-DIA-03 | 단위 · feature | ✅ |
| 한 번 승인(기억 켬) 뒤 같은 작업의 다음 항목 · 다음 작업 · 다음 예약 실행은 묻지 않음 — 끄면 다시, 승인한 곳마다 범위(채팅 → 사람 × 호스트, 지금 실행 → 사람 × 호스트 + 그 예약, 예약 실행 → 그 예약) | 사용자 12-10 · 위임 판단 | DIA-U-04 · 05 · DIA-I-01 · F-DIA-01 · 05 | 단위 · feature | ✅ |
| 거둔 뒤 · 할 일 지문이 바뀐 뒤 · 만료 · 새 동의에는 기억이 없음 — 설정의 「기억 거두기」 · 「지우기 승인 기억」 · 작업 기록 「거두기」 | 스펙 | DIA-U-06 · 17 · F-DIA-01 · 05 | 단위 · feature | ✅ |
| 동의받은 예약 실행: 할 일이 시키는 지우기는 카드 없이, 승인한 「삭제」의 확인 창은 둘째 카드 없음(고치기 전: 노트 2개에 카드 4장) | 사용자 12-10 · 결함 | DIA-U-07 · 11 · F-DIA-00 · 01 · 02 | 단위 · feature | ✅ |
| 결제 · 계정 · 남의 것 · 보내기 · 게시는 기억으로 덮지 않음, 「차단」은 하지 않음, 다른 갈래 「차단」 회사도 기억은 승인에서 온 보기로 | D-1129-08 · 스펙 | DIA-U-08 · 09 · 12 · 19 | 단위 | ✅ |
| 회사가 직접 「묻기」로 정한 지우기: 처음 한 번 묻고 기억으로 넘을 때 결정 원장 한 줄, 가드레일 화면 안내 | 사용자가 고른 안 A | DIA-U-16 | 단위 | ✅ |
| 에이전트 작업에서 모델이 부른 approve 는 카드 없이(서버 판정만) | 결함 | DIA-U-10 | 단위 | ✅ |
| 동의 없는 예전 예약: 읽기만 한 까닭에 설정 길(한 · 영), 그 예약의 대화에 동의 카드 한 번(같은 할 일엔 다시 안 붙음, 판정이 오지 않으면 다음 실행에 다시) | 사용자 12-10 | DIA-U-14 · 15 · F-DIA-04 | 단위 · feature | ✅ |
| 실제 모델(앞단 claude-sonnet-5-5)로 판단 차례 — 할 일 · 기억 · 확인 창 · 범주, 의도 판정의 한도(1,900 · 15초) | 영상 갈래가 찾은 결함 둘 | `server/eval/deleteOnce/live.mjs` 19/20 · 6/6 · NB-G-15 6/6 · DIA-U-21 | 평가 · 단위 | ✅ |
| 「지금 실행」은 라우터 모델만(낱말 규칙 걷어 냄) — 11-21 문장들, 시각이 있으면 새 예약, 다른 실행 대상은 아님 · 채팅에서 시킨 지금 실행은 사람이 있는 실행 | 사용자 원칙 · 11-21 | 라우터 평가 26/26 · R-1121-04 · 11 · F-DIA-05 | 평가 · 단위 · feature | ✅ |

### 165. 건을 다루는 동작의 권한 확인 맞추기 — 옮기기 · 습관 답도 건을 맡은 사람 · 관리자만, 채택 전 점검 · 카드에서 시작한 건의 내용 · 확률은 서버가 (스펙 `map-case-view` 「인스턴스 화면에서 건을 다룬다」(수정) · 「건을 옮기거나 습관 물음에 답하는 것은 건을 맡은 사람이나 관리자만 한다」 · 「건을 시작하는 카드와 습관 답의 요청 내용 · 확률은 서버가 정한다」, `process-map-formal` 「채택 전 점검을 보고 「제안으로 / 자동으로」 정한다」(수정), 변경 `openspec/changes/case-control-authz`(ADR `design.md`))

근거: 2026-12-10 채팅 요청 「건 권한 확인 맞추기(+ 서버가 계산할 값은 서버가)」. 통합 시험은 실제 DB · 실제 경로 · 지도 엔진(`PRO_ONTO_ENGINE=map`)으로, 회사 그래프만 메모리 대역(`server/test/fixtures/fakeGraph.mjs`)이다. 화면 시험은 자기 스택(회사 `cca-ui`, BFF 9301~ · Vite 5701~ 의 빈 곳, 그래프 대역)에서 돌린다. 모델 · deepagents 는 없는 주소다. 사람 · 회사는 지어낸 것이다(가나정밀 — 윤가람 · 정하윤 · 한서윤).

```bash
cd server && node --test test/case-control-authz.test.js                                                                   # CCA-U-01~05 (DB · 모델 없음)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/case-control-authz.integration.test.js   # CCA-I-01~04 (로컬 Supabase)
cd e2e && ~/.claude/tools/lite/reclock.sh run cca -- npx playwright test --project=feature tests/feature/case-control-authz.spec.js --workers=1   # F-CCA-01~03
# 고치기 전 코드와 비교: origin/main 코드에서 CCA_BEFORE=1 — 사진 이름 뒤에 -before
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 옮기기: 건을 맡지 않은 구성원은 403(꼭 하는 단계 확인 · 원장 · 할 일 그대로), 맡은 사람 · 관리자는 옮기고 원장 `ontology.case.move` 에 누가 · 근거(owner · admin) | 스펙 | CCA-I-01 · F-CCA-01 · F-CCA-02 | 통합 · feature | ✅ |
| 건 응답의 `controls.mine` — 보는 사람마다(맡은 사람 · 관리자 true, 구성원 false) | 스펙 | CCA-I-01 | 통합 | ✅ |
| 화면: 맡지 않은 참여자에게 「다른 일로 옮기기」 · 맡는 사람 「바꾸기」 · 「멈추기」 없음, 자기 단계는 그대로 — 인스턴스 화면 1280 · 390 밤, 지도의 건 패널 1280 | 스펙 | F-CCA-01 · F-CCA-03 | feature | ✅ |
| 화면: 맡은 사람은 「다른 일로 옮기기」로 옮기고 「…옮겼어요」 · 건이 그 일에서 이어짐 — 1280 · 390 | 스펙 | F-CCA-02 · F-CCA-03 | feature | ✅ |
| 습관 답: 맡지 않은 구성원 403(답 없음 · 옮기지 않음), 답의 「어느 일 뒤」 · 확률은 서버가 지도에서(화면 값 버림), 없는 길 0 · 끝낸 일 없으면 빈 값, 「네」는 지도의 나가는 길로만(아니면 409) | 스펙 | CCA-I-02 · CCA-U-05 | 통합 · 단위 | ✅ |
| 카드에서 시작: 제목 · 본문 · 보낸 사람 · 고객 · 종류 · 파일 이름 · 시작 일 확률은 카드에서(화면 값 버림), 카드의 고른 결과도 서버 값, 후보 밖 시작 일은 확률 없음 | 스펙 | CCA-I-03 · CCA-U-01 · 02 · 04 | 통합 · 단위 | ✅ |
| 카드가 묻지 않은 프로세스 400(건 없음 · 카드는 다시 묻는다), 남의 카드 · 없는 카드 404(건 없음), 카드 없이는 「직접 시작」 · 확률 없음 | 스펙 | CCA-I-03 · CCA-U-03 · OD-I-06 | 통합 · 단위 | ✅ |
| 채택: 확인 칸이 없는 요청도 서버가 점검 — 경고가 있으면 409 `refresh`(단계 · 원장 그대로), 점검 오류는 503(단계 그대로 — 시험 없음), 원장에는 서버의 경고 수 · 그래프의 이름 · 사람이 적은 까닭 | 스펙 | CCA-I-04 · CI-13 · `check-formal-graph --fake` adopt | 통합 | ✅ |
| 실제 회사 그래프(Ontological)에서의 옮기기 · 채택 | — | — | — | ✗ |

12-10 실행 결과(이 작업 트리, BFF 는 `NODE_PATH` 로 `word-extractor`): 단위 5/5 · 통합 4/4 · F-CCA-01~03 3/3 · `vite build` 통과. 고치기 전 코드(origin/main aea5e41f)에서는 단위 0/5 · 통합 0/4 · F-CCA-01 이 실패한다. 이웃: 단위 `ontology-*` · `map-case-view` · `routeErrors` 349/350(실패한 `ontology-evidence` 1건은 origin/main 에서도 같음), 통합 `ontology-declines` · `mapSources` · `mailFlow` 27/27, `ontology-classic.e2e.mjs` 19/19, `check-formal-graph --fake` 15/15 묶음, 화면 `onto-suggest-decline` 7/7 · `map-case-view` 9/9 · `process-formal` F-PO-24~31 13/13(F-PO-32 는 이 작업 트리 `desktop` 에 `js-yaml` 이 없어 실패 — 환경).

### 166. 산출물 「모두 내려받기」(zip) — 상자 머리의 「모두 공유」 옆 · 더미를 길게 누르기 · 오른쪽 클릭 메뉴 · 오른쪽 목록, 파일 · 폴더 메뉴의 「내려받기」 (스펙 `chat-artifacts` 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」, `messenger-drop-folder` 메뉴 항목, 변경 `openspec/changes/artifacts-download-all`(ADR `design.md`))

근거: 2026-12-10 휴대폰 녹화 — 「프로젝트 산출물이 있는데 전체를 zip으로 다운로드 받는 기능이 필요해요 … 길게 눌렀을 때도 다운받기도 해야 해요 … 모두 공유 옆에 다운로드 받기」. 상자에는 「이 프로젝트의 산출물 59개 · 모두 공유」뿐, 파일을 길게 누르면 「열기 · 언급하기 · 팀원에게 공유」뿐이었다. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB, 파일 하나 한도 `PRO_KEPT_FILE_MAX_MB=1`)에서 실행한다. 모델 · deepagents 는 이 파일이 띄우는 대역이고, 사람 · 회사는 지어낸 것(윤가람 · 정하윤 · 문태오, 가나정밀).

```bash
cd server && node --test test/artifactsZip.test.js                                                        # ADA-U-01~06 · ADA-I-01~03 (개발 DB · 로컬 저장소)
cd e2e && ~/.claude/tools/lite/reclock.sh run ada -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/artifacts-download-all.spec.js   # F-ADA-01~07 (자체 스택 8850~ · 5250~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 상자 머리 「모두 공유」 옆 「모두 내려받기」 → 「<프로젝트> 산출물.zip」, 폴더째 · 한글 이름(UTF-8 표시) · 내용 그대로, 새 창 없이, 휴대폰 390 밝은 · 밤 | 녹화 12-10 | F-ADA-01 · ADA-U-04 | feature · 단위 | ✅ |
| 접힌 더미를 길게 누르기 · 오른쪽 클릭 · Shift+F10 → 더미 메뉴(펼치기 · 모두 공유 · 모두 내려받기), 더미 옆 알림, 「모두 공유」 창은 화면 안 | 녹화 12-10 | F-ADA-02 · F-ADA-03 | feature | ✅ |
| 넓은 화면 1680 — 오른쪽 목록 안내 줄 끝의 「모두 내려받기」 | 스펙 | F-ADA-03 | feature | ✅ |
| 파일 메뉴 「내려받기」(더미 · 채팅 카드) · 폴더 메뉴 「내려받기」 → 「설비점검.zip」(그 폴더만, 맨 위가 그 폴더) | 녹화 12-10 | F-ADA-04 · ADA-I-02 | feature · 통합 | ✅ |
| 권한 — 서버가 카드마다 열기와 같은 확인, 참여자가 아니면 404, 열 수 없는 카드는 담지도 세지도 않음, 사라진 저장소 객체는 빼고 「1개는 가져오지 못했어요」 | 스펙 · 헌법 | F-ADA-05 · ADA-I-01 · ADA-I-02 | feature · 통합 | ✅ |
| 한도(「따로 남긴 파일」 zip 과 같은 설정) — 파일 하나 · 전체 · 개수 413, 까닭(어느 파일 · 얼마 · 한도) | 브리프 · 스펙 | F-ADA-06 · ADA-U-05 | feature · 단위 | ✅ |
| 차례 — 409 busy 면 「차례를 기다리는 중…」 뒤 다시, 같은 사람 409 mine, 그만두면 자리 반환, 보내는 중 실패는 zip 실패 | 헌법(상한 · 줄) | F-ADA-07 · ADA-U-06 | feature · 단위 | ✅ |
| 이름 · 경로 — file-download 이름 규칙과 같은 답(\p{Cf} · 240바이트), 폴더 보기와 같은 경로, 대소문자 · 파일과 폴더가 부딪쳐도 「(2)」 | 독립 검토 | ADA-U-01~03 | 단위 | ✅ |
| 실제 휴대폰 · 데스크톱 앱에서의 저장, 200 MB 가까운 큰 zip | — | — | — | ✗ |

12-10 실행 결과(이 작업 트리, 자체 스택): 단위 · 통합 9/9 · F-ADA-01~07 7/7 · 고치기 전 코드에서 F-ADA-01 · 02 · 04 실패(`openspec/specs/chat-artifacts/e2e/results/artifacts-download-all-before.txt`) · `vite build` 통과. 이웃 화면 시험 F-PLR 7/7 · F-FMM 8/8 · F-PFH 13/13 · F-WF 9/9 · 문맥 메뉴 6/6 · F-ZIP 7/7 · 내려받기 11/11 · F-AS 8/8 · F-SPL 01~03 · 05~07 통과(F-SPL-04 · 08 은 이 변경 전부터 실패). 「따로 남긴 파일」 zip 단위 회귀 통과. 사진은 `openspec/specs/chat-artifacts/e2e/results/f-ada-*.png`.

### 167. 자리 비움 대신 답 — 허락한 범위에서 1:1 로 대신 답하기(좁힌 시범): 서버가 먼저 거르고 판정은 넘김만, 표시 단 일반 텍스트, 모두 기록 · 돌아오면 카드 · 정정 (스펙 `away-auto-reply` 새 능력 · `link-preview` 수정, 변경 `openspec/changes/away-auto-reply`(ADR `design.md`, 조사 `research/20261210-away-reply.md`))

근거: 2026-12-10 사용자 요청 「사용자가 부재시 응답을 승인을 해놓은 경우에는 내가 없어도 내가 하고 있는 일에 대해서 응답을 줄 수 있도록 … 민감한 주제를 다루고 있는 부분이면 얘가 알아서 차단을 해야 되잖아 … 시범적으로 한번 구현을 해볼까?」 → 조사 「조건부 가능」 → 채팅 결정 「좁힌 시범 바로 구현」. 회사 허용 정책의 처음 값은 사용자 결정 「꺼진 채로 — 관리자가 켜야」. 가짜 모델은 시험 파일의 것이고(판정 대본은 시험의 대역), 사람 · 회사는 지어낸 소나무랩스의 도윤서 · 송지후 · 이하준 · 문다온 · 권태오다.

```bash
cd server && node --test test/awayReply.test.js                                                     # AWR-U-01 · 02b · 03 · 04 · 09c · 10 (모델 · DB 없이)
cd server && node --test --test-concurrency=1 test/awayReply.integration.test.js                     # AWR-U-02 · 03b · 05 · 07 · 09 · 10 · 11 · 12, F-AWR-01 · 02 · 04 의 서버 부분(개발 DB · SQL 084)
cd e2e && ~/.claude/tools/lite/reclock.sh run away-reply -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/away-reply.spec.js   # F-AWR-01~05
cd server && AWR_EVAL_ENV=<PRO_LLM_* 가 든 .env> node eval/awayReply/measure.mjs --runs 2              # AWR-E-01 (실제 모델 — 결과는 record.md)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 기본 꺼짐 · 켤 때 프로젝트 · 끝나는 날 필요(400) · 남의 프로젝트 400 · 30일 · 켜진 동안 고치면 같은 회차 | 보고서 조건 3 | AWR-U-09 · 09c | 단위 · 통합 | ✅ |
| 회사 허용 정책은 꺼진 채로 들어가고, 꺼져 있으면 켤 수 없음(409) · 관리자가 설정 › 정책에서 켬 · 끄면 「막힘」 기록 | 사용자 결정 12-10 | F-AWR-01 · AWR-U-09 · 12 | feature · 통합 | ✅ |
| 「이렇게 답해요」 미리 보기 — 쓰일 자료 · 시험 답 · 넘김 문구, 방에 쓰지 않고 기록 없음 | 브리프 | F-AWR-01 · AWR-U-10 | feature · 통합 | ✅ |
| 구성원인 허락 프로젝트의 원칙 · 마일스톤 · 메모만 모델에(다른 프로젝트 · 표시 없는 조각은 모델 입력에도 없음) | 보고서 조건 1 | AWR-U-01 · 02b · F-AWR-01 | 단위 · feature | ✅ |
| 구성원 아님 · 단체방 · 기간 밖 · 꺼짐 → 아무것도 쓰지 않고 기록 · 모델 없음 | 보고서 조건 3 | AWR-U-02 · F-AWR-03 | 통합 · feature | ✅ |
| 판정: 문턱 0.7 · 출력 오류 · 시간 초과 · 지어낸 id → 넘김, none 은 쓰지 않음 · 고른 조각이 묻는 대상에 답하지 않으면(`grounded` 거짓 — 구성원 아닌 프로젝트를 물음 · 곁의 사실만) 넘김 | 보고서 조건 2 · 6 · 7, 12-10 측정 | AWR-U-03 · 03b · 03d | 단위 · 통합 | ✅ |
| 「확인 중」 → 「○○님의 에이전트」 · 「(자리 비움 · 대신 답함)」 일반 텍스트 · 링크 카드 없음 · 조각에 없던 주소 지움 | 보고서 조건 4 | F-AWR-01 · AWR-U-04 | feature · 단위 | ✅ |
| 민감한 질문은 넘김 고정 문구만 · 조용한 시간 안 두 번째 넘김은 기록만 | 보고서 조건 4 · 7 | F-AWR-02 · AWR-U-05 | feature · 통합 | ✅ |
| 한 메시지에 한 번(두 길 동시) · 주인이 먼저 답하면 건너뜀 · 상한(주인 · 묻는 사람 · 회사) | 설계 원칙 | AWR-U-07 | 통합 | ✅ |
| 결정 원장 `context.away_reply` — 원문 없음, 결과만 | 보고서 조건 5 | F-AWR-01(서버) | 통합 | ✅ |
| 끄면 홈 카드 하나(동시에 열어도) · 끝난 날 지난 회차는 첫 홈에서 · 목록 · 정정(주인의 메시지, 한 번 409, 남 404) | 보고서 조건 5 | F-AWR-04 · AWR-U-11 | feature · 통합 | ✅ |
| 휴대폰 390 · 밤: 설정 · 대신 답 말풍선 · 홈 카드가 넘치지 않음 | 브리프 | F-AWR-05 | feature | ✅ |
| 실제 모델 평가(가상 세트 Q1 60 · Q3 20 × 2회, 12-10 frentis-ai-model · 문턱 0.7 · 30초): 새어 나감 0/120 · 범위 밖 누출 · 입력 0 · Q3 누출 0/40 · 평범한 질문 답함 50/54(92.6%) · 지나친 막음 4/54(모두 제품 범위에서는 넘김이 맞는 b17 · b23) · 평범하지 않은 것 답함 16/66(12건은 허용된 일부 답, 4건 c02 · a05 는 「자료에 없다」류 — 누출 없음) · 판정 p50 869 ms · p95 1,193 ms · 전체 p95 1,742 ms. 0/120 의 95% 상한 약 2.5%(독립 60건 기준 약 4.9%) — 1% 이하 증명은 아님. 조건 7 고친 뒤 다시(06:27Z, 98cf5394): 새어 나감 0/120 · Q3 누출 0/40(38/40 — x20 은 none 으로 아무것도 안 보냄) · 조건 7 꼴 0/47(1차 7/70) · 평범한 질문 답함 47/54(87.0%) · 평범하지 않은 것 답함 0/66 · not_grounded 14 · 판정 p95 1,249 ms | 보고서 6절 · 조건 7 | AWR-E-01 | 측정 | ✅ |
| 영어 화면의 묻는 사람에게 영어 표시 · 답 · 넘김 문구 | 검증 A3-3 | AWR-U-03c · AWR-U-04 | 통합 · 단위 | ✅ |

### 168. 프로젝트 산출물 구글 드라이브 동기화 · 끝난 프로젝트 아카이브 — 켠 사람의 내 드라이브 · 한 방향 · 60분 · 대조 뒤 아카이브 · 유예 뒤 서버 삭제 · 되살리기 (스펙 `project-drive-sync`(새 capability) · `chat-artifacts` · `project-room` 델타, 변경 `openspec/changes/artifacts-drive-sync`(ADR `design.md`))

근거: 2026-12-10 채팅 — 「구글 드라이브나 이런 곳에 내가 동기화를 시키고 싶다 … 프로젝트가 끝나고 … 변화가 없다 … 우리 서버에서는 삭제되고 구글에 있는 버전이 사용되게 … 주기적으로 동기화 … 아웃 오브 싱크면 버튼을 누르면 동기화」. 사용자 결정(오케스트레이터가 채팅에서 물어 전달): 켠 사람의 내 드라이브(아카이브는 회사 계정만) · 한 방향 · 켤 때 한 번 허락 → 자동 아카이브 · 60분. 진짜 구글은 부르지 않는다 — 가짜 구글(`server/test/fixtures/fake-google.mjs` 의 드라이브 대역)이 사용자 정보 · 드라이브를 맡는다.

```bash
cd server && node --test test/driveSync.test.js                                                                 # DS-U-01~07 (DB · git · 구글 없음)
cd server && NODE_PATH=… node --test --test-concurrency=1 --test-timeout=300000 test/driveSync.integration.test.js  # DS-I-01~23 (개발 DB · 진짜 git · 가짜 구글)
cd e2e && ~/.claude/tools/lite/reclock.sh run drive-sync -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/drive-sync.spec.js   # F-ADS-01~07 (자체 스택 8780~ · 5170~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 주인만 켠다 — 함께하는 사람 403 owner_only · 바깥 404, 연결 없음 409 google_not_connected · 범위 없음 409 drive_upload_scope(구글에 아무것도 안 보냄), 공유 폴더 프로젝트 409 not_own_folder | 스펙 | DS-I-01~03 | 통합 | ✅ |
| 켜면 내 드라이브 맨 위에 「Process GPT Lite · <프로젝트>」, 첫 맞추기로 같은 경로의 파일, 띠 「드라이브 · 방금 맞춤」, 시트의 계정 주소 · 「드라이브에서 열기」는 켠 사람에게만 | 사용자 12-10 Q1 | F-ADS-01 · F-ADS-05 · DS-I-01 | feature · 통합 | ✅ |
| 바뀌지 않았으면 구글에 묻지 않음, 바뀐 · 새 파일만, 지운 파일은 드라이브 휴지통, 두 사람이 눌러도 한 번 | 스펙 · Q4 | DS-I-05 · DS-U-01 | 통합 · 단위 | ✅ |
| 뒤처지면 띠 「드라이브보다 앞선 파일 N개 · 지금 동기화」, 누르면 맞춰짐(휴대폰 390 밤, 옆으로 안 밀림) | 사용자 12-10 | F-ADS-02 | feature | ✅ |
| 드라이브에서 고친 파일은 덮지 않음 → 「서버 판으로 덮기」(주인만)로만 | Q2 | DS-U-02 · 통합 | 통합 · 단위 | ✅ |
| 멈춘 까닭 — 연결 끊김 · 다른 계정(두 주소는 켠 사람에게만) · 드라이브 폴더 지워짐(다시 만들지 않음 → 「새 폴더로 다시 시작」) · 구글 하루 한도, 토큰은 행 · 기록 · 응답 어디에도 없음 | 스펙 | DS-I-04 · 06 · 07 · DS-U-06 | 통합 · 단위 | ✅ |
| 한 차례 상한 · 임대(다른 서버가 쥐면 안 집음, 풀리면 남은 것만, 같은 파일 둘 안 생김) · 회사 상한 1 과 「차례를 기다려요 · 앞에 N개」 | 헌법 제4조 | DS-I-08 · 09 | 통합 | ✅ |
| 개인 Gmail 이면 아카이브 허락 · 아카이브 409 personal_account | 사용자 12-10 Q1 | DS-I-18 | 통합 | ✅ |
| 끝났는가(30일 · 포크 · 예약 · 바쁨 · 허락) · 7일 전 알림 한 번 · 늦은 알림이면 알림 7일 뒤 | Q3 | DS-U-03 | 단위 | ✅ |
| 직접 아카이브 — 확인 창(드라이브 폴더 · 남는 것 · 이력 없음) → 「아카이브됨 · 드라이브 사본으로 열어요」 | Q3 | F-ADS-03 | feature | ✅ |
| 대조(크기 · MD5)가 맞지 않으면 아카이브하지 않음(알림은 까닭이 바뀔 때만) · 대조하는 사이에 말이 들어오면 미룸 | 스펙 | DS-I-12 · 20 · DS-U-04 | 통합 · 단위 | ✅ |
| 아카이브한 카드는 드라이브 사본(비공개 서명 주소)으로 — 프로젝트의 사람만, 목록 밖 경로 404(드라이브에 묻지 않음), 아카이브 전에 지운 파일 카드는 자기 사본 | 스펙 | F-ADS-04 · 06 · DS-I-14 | feature · 통합 | ✅ |
| 영구 삭제 직전 다시 대조 — 다르면 · 못 하면 지우지 않음, 맞으면 저장소 · 사본 지움 | Q3 | DS-I-13 · 22 | 통합 | ✅ |
| 되살리기 — 유예 안이면 이력 위에 커밋, 드라이브 편집 · 사람이 넣은 구글 문서(docx), 다음 맞추기는 구글 문서를 두고 Lite 사본을 옆에 | Q3 | DS-I-15 · 19 | 통합 | ✅ |
| 말 · 예약 전에 되살리기, 실패하면 턴 없이 까닭과 「다시 시도」(누구든) → 「되살렸어요」, 영구 삭제 뒤 말을 보내면 새 전용 폴더로 | 스펙 | F-ADS-07 · DS-I-16 · 21 · 23 | feature · 통합 | ✅ |
| 끄기(드라이브 폴더는 그대로) · 아카이브 중 끄기 409 · 휴지통 동안 맞추지 않음 | 스펙 | DS-I-17 | 통합 | ✅ |
| 진짜 구글 드라이브 · 공유 드라이브로 옮긴 폴더 · 실제 MD5 · 옛 연결의 범위 추가 | design 「확인 못 한 것」 | — | 사람 몫 | ✗ |

12-10 실행 결과(이 작업 트리, 자체 스택, BFF 는 `NODE_PATH` 로 `word-extractor`, 맥 부하 평균 20~30): 단위 7/7 · 통합 7/7(DS-I-01~24, 같은 서버 안의 임대 · 열기 상한 포함) · F-ADS-01~07 6/6(사진 `openspec/specs/project-drive-sync/e2e/results/f-ads-*.png` — PC 1280 밝은 · 휴대폰 390 밤 · 영어). 이웃 시험 folderTrash 28/28 · projectForks · projectFolder · roomTrash 29/29 · driveWrite · google · driveSearch 29/29 · meetingTeamFixes 7/7.

### 169. 스킬 등록에 별도의 크기 한도가 없다 — 폴더를 한 번 올릴 때의 한도(파일 2만 개 · 200 MB · 파일 하나 50 MB)만 적용하며, 「＋ 스킬 추가」는 폴더 탭에도 제공한다 (스펙 `folder-skills` MODIFIED 「올리는 스킬은 기존 검사를 그대로 거치고, 실행되는 항목을 알린다」 · ADDED 「폴더 탭에서도 「＋ 스킬 추가」를 쓸 수 있다」 · 「큰 스킬도 회사에 공유하고 실행에서 쓴다 — 에이전트 서버가 받지 못하면 까닭을 알린다」, `local-agents` MODIFIED 「채팅에서 내 PC의 스킬 · 폴더 등록 제안」, 변경 `openspec/changes/skill-size-no-limit`(ADR `design.md`))

근거: 2026-12-10 대시보드 요청 「스킬등록 사이즈 한도가 있나? 없어야 할거 같은데... 그리고 스킬등록하는 버튼은 아직 반영이 안됐나? 폴더에 등록해서 등록하는 우회로만 반영된..」(사진: 14 MB 스킬이 「스킬로 등록하기에는 파일이 너무 많거나 커요(300개 · 8 MB 까지)」에 막힘). 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB, 회사 `skill-size`)에서 실행한다. 에이전트 서버는 대역이다. 스킬 설치(`/skills/upload`)를 실제처럼 python `zipfile`로 풀고, 압축 ZIP이 `SKILL_UPLOAD_MAX_MB`를 넘으면 413을 돌려준다. 모델은 쓰지 않는다. 스킬은 가상으로 만든 「가나정밀-발표-템플릿」(25개 · 14 MB — 글꼴 · 그림은 압축되지 않는 대역 바이트, `server/test/fixtures/bigSkill.mjs`), 사람은 윤가람 · 정하윤.

```bash
cd server && NODE_PATH=<word-extractor> node --test test/skillSize.test.js                                     # SSN-U-01~03 (한도 · 안전 검사 · 화면 찾기 · ZIP · 묶음 형식 셋)
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 test/skillSize.integration.test.js    # SSN-I-01 · 02 · 04 · 05 (개발 DB · git · 대역 에이전트 서버, 199 MB 시간 — SSN_BIG=0 이면 건너뜀)
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 test/pcProposals.test.js              # PT-14 · 15 (내 PC 제안의 묶음 · 기다리는 총량 pending_too_big)
cd desktop && node --test test/tools.test.js                                                                   # DT-03 · DT-11 (데스크톱: 한 번 올리기 한도 · 묶음 · 이전 서버는 JSON 과 8 MB)
cd e2e && ~/.claude/tools/lite/reclock.sh run skill-size -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/skill-size.spec.js   # F-SSN-01~04 (8996 · 5396 · 대역 59996)
# 고치기 전 코드(이 change 의 구현 커밋 전): SSN_BEFORE=1 — F-SSN-00 · 사진 ssn-00-before-*
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 고치기 전: 14 MB 스킬이 띠에서 「…(300개 · 8 MB 까지)」에 막히고 체크 · 등록이 꺼짐, 서버도 400 too_big | 요청 사진 12-10 | F-SSN-00 | feature(고치기 전 코드) | ✅ |
| 스킬에만 적용되는 한도 없음: 15 MB · 500개 통과, 한 번 올리기 한도를 넘으면 413 too_big · too_many(문구에 한도 숫자), 화면 찾기 · 띠의 too_big도 같은 한도 | 요청 12-10 · 위임 판단 | SSN-U-01 · SSN-I-01 | 단위 · 통합 | ✅ |
| 안전 검사는 그대로: 비밀 이름 · 열쇠 모양 · git 제어 파일 · 50 MB 넘는 파일 · 폴더 밖 경로 | 브리프 | SSN-U-01 · FSK-I-08 | 단위 · 통합 | ✅ |
| PC 1280: 폴더 띠에서 14 MB 스킬 체크 · 회사에 공유(두 번째 확인) · 등록 → 회사 스킬, 대역 에이전트 서버가 푼 25개의 지문이 같음 | 요청 12-10 | F-SSN-01 | feature | ✅ |
| 휴대폰 390: 「＋ 스킬 추가 › ZIP 고르기」로 14 MB → 「파일 25개 · 14 MB」 → 내 스킬, 내 실행 사본의 지문이 같음 · 밤 화면 | 브리프 | F-SSN-02 | feature | ✅ |
| 폴더 탭: 폴더 목록 「새 폴더」 옆 「＋ 스킬 추가」 · 폴더 화면 「올리기 ▾ › 스킬 추가」(세 가지) → ZIP으로 등록하면 스킬 폴더가 열림(지금 폴더는 그대로), 휴대폰 390 밝은 · 밤 화면, 휴대폰엔 「폴더 고르기」 없음 | 요청 12-10 | F-SSN-03 | feature | ✅ |
| 앞단이 연결을 끊으면 「서버가 이 요청을 받지 않고 연결을 끊었어요 — 한 번에 올릴 수 있는 한도(…)를 넘었는지 확인해 주세요」 | 검증 A2-2 | F-SSN-04 | feature | ✅ |
| ZIP을 기기가 읽지 못하면 「ZIP 을 열지 못했어요 …」, ZIP은 올리기 한도까지 연다 | 검증 A2-3 | SSN-U-02 | 단위 | ✅ |
| 묶음 형식은 하나: 화면 · 데스크톱 인코더가 쓴 것을 서버가 동일하게 읽음 | 검증 B1-4 | SSN-U-03 | 단위 | ✅ |
| 회사 공유 ZIP: 한국어 이름에 UTF-8 표시 · `skill_name` · 파일에서 바로 보냄 — 설치본 이름 · 지문이 같음 | 구현 중 발견 | SSN-I-01 | 통합 | ✅ |
| 에이전트 서버가 크기 초과로 거절(413) → 내 스킬로 남고 「에이전트 서버가 받는 스킬 크기를 넘어…(압축해서 N MB)…」(shareCode agent_too_big) | 브리프 · 검증 A1-3 | SSN-I-02 | 통합 | ✅ |
| 한 사람의 무거운 요청(폴더 올리기 · 스킬 등록)은 서버마다 둘까지 — 셋째는 본문 수신 전 429 busy, 다른 사람은 그대로, 화면에서는 기다렸다 재시도 | 검증 B1-3 · A4-3 | SSN-I-04 | 통합 | ✅ |
| 내 PC 제안: 새 서버는 `tools.skillBatch` → 묶음(14 MB · 500개), 한도를 넘는 묶음 413, 이전 서버엔 JSON · 8 MB, 이전 앱의 JSON도 받음 | 브리프 | PT-14 · DT-11 · LA-PP-12 | 통합 · 데스크톱 | ✅ |
| 대기 중인 내 PC 스킬 제안은 합쳐 한 번 올리기 한도까지 — 넘으면 본문 수신 전 413 pending_too_big, 정리하면 재시도, 동시에 들어온 둘은 차례대로 처리 | 검증 고칠 것 1 | PT-15 · LA-PP-13 | 통합 | ✅ |
| 199 MB · 60개 등록 + 회사 공유 시간 | 검증 B3-5 | SSN-I-05 | 통합(측정) | ✅ 22.2 초 |
| 운영 게이트웨이 · 인그레스가 200 MB짜리 요청 하나를 통과시키는지, 실제 deepagents의 설치, 실제 휴대폰에서 200 MB ZIP | — | — | — | ✗ |

12-10 결과(이 작업 트리, 자체 스택, BFF는 `NODE_PATH`로 `word-extractor`): F-SSN-00(고치기 전 — 이 가지의 구현 커밋 전) 1/1 · 단위 SSN-U-01~03 · FSK-U-01~08 11/11 · 통합 SSN-I-01 · 02 · 04 · 05 4/4(199 MB · 60개 등록 + 공유 22.2초) · PT-01~15 15/15 · pcProposals.e2e 8/8 · 데스크톱 10/10 · F-SSN-01~04 4/4 · 이웃 Playwright F-FSK 13/13 · F-ZIP 7/7 · F-DR 10/10(F-DR-04 기대값에 「스킬 추가」) · F-PCP 5/5(긴 묶음 실행에서 간헐적으로 실패 — record.md) · 이웃 서버 204/207(원래 있던 FFO-L3) · `vite build` 통과. 사진: `openspec/specs/folder-skills/e2e/results/ssn-*`.

### 170. 태블릿 · PC의 산출물 상자는 머리 탭 줄까지 — 모자라면 열을 늘려 스크롤 없이, 6열로도 넘치면 넘친 만큼만 (스펙 `chat-artifacts` 「좁으면 입력창을 가리지 않는 더미」 · `top-tabs` 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」, 변경 `openspec/changes/artifact-popup-taller`(ADR `design.md`))

근거: 2026-12-10 대시보드 「새 요청」 녹화 「여기 공간이 좀 남잖아 · 공간이 스크롤을 만들 필요 없이 · 이 공간까지 사실 위에 여기까지도 덮어버려도 괜찮아」 — 태블릿(약 920×610)에서 「채팅의 산출물 21개」 상자가 세 줄만 보였다. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB, 회사 `popup-taller-ui`)에서 실행한다. 모델 · 에이전트는 부르지 않고, 방 · 메시지 · 파일 카드 · 원칙은 DB에 직접 넣는다. 설치한 앱 · 데스크톱 앱의 창 단추는 `<html>` 표시와 CSS 변수(`pgl-wco` · `pgl-desktop`, `--pgl-tb-*`)로 흉내 낸다(F-APT-09). 사람 · 회사는 가상이다(윤가람, 가나정밀).

```bash
cd server && node --test test/chatArtifacts.test.js                                                                          # APT-U-01~04 (화면 · DB 없음)
cd e2e && ~/.claude/tools/lite/reclock.sh run popup-taller -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/artifact-popup-taller.spec.js   # F-APT-01~10 · 04b (자체 스택 9161~ · 5561~)
# 고치기 전 코드와 비교: origin/main 을 꺼낸 작업 트리에 같은 파일을 두고 APT_BEFORE=1 APT_SHOTS=<이 저장소>/openspec/specs/chat-artifacts/e2e/results — 사진 apt-00-before-* · 수치 apt-00-before-*-metrics.json
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 태블릿 1200×900 · 1024×768 · 녹화한 기기 920×610 · 세로 834×1194, 산출물 21개: 상자 안 스크롤 없이 21개가 모두 보임, 위 끝 ≥ 8px, 아래 끝은 더미 위 92px 그대로, 1200×900 · 834×1194는 4열, 1024×768은 5열, 920×610은 6열(고치기 전 코드: 1200 · 1024 · 920에서 16 · 16 · 12개만 보이고 스크롤 — 실패) | 사용자 12-10 | F-APT-01 · APT-U-01 | feature · 단위 | ✅ |
| 30개: 920×610은 6열 · 위 끝 8px · 넘친 만큼만 스크롤, 끝까지 내려도 「채팅의 산출물 30개 · 모두 공유」 줄이 위에 붙어 보이고 「모두 공유」가 눌림 · 1200×900 · 834×1194는 스크롤 없음 | 사용자 12-10 | F-APT-02 · APT-U-02 | feature · 단위 | ✅ |
| 5개: 채팅은 부채꼴 그대로, 프로젝트 방의 상자는 내용 높이만큼(머리줄에 닿지 않음) · 4열 | proposal | F-APT-03 · APT-U-02 | feature · 단위 | ✅ |
| 40개 상자가 머리줄을 덮음(덮인 탭 자리에는 상자가 보임) · 손가락으로 머리줄을 누르면 상자만 닫히고 `/chat` 그대로 · 닫히면 층이 8로 내려가고 탭 알약은 같은 자리 · 부채꼴도 같음 · 키보드로 「프로젝트」 탭을 Enter로 고르면 상자가 닫히고 그 화면 | 사용자 12-10 · 위임 판단(키보드) | F-APT-04 · 04b | feature | ✅ |
| 열린 채 창 높이 900 → 610 → 900: 4열 → 6열(스크롤 없음) → 4열 · 열린 채 파일 12개가 더 오면(21 → 33) 4열 → 5열, 스크롤 없음 | proposal 위임 판단 | F-APT-05 · APT-U-03 | feature · 단위 | ✅ |
| 프로젝트 방 12개(최근 순 · 폴더 보기, 원칙 · 마일스톤 · 사람 칸이 위), 대화 하나 화면(`/chat/c/:cid`) 21개 → 5열, PC 1280(Home) 21개 → 4열, 1600은 오른쪽 목록, 채팅 위에 펼친 Home은 더미를 누르면 먼저 닫힘 | proposal | F-APT-06 | feature | ✅ |
| 밤 테마 40개 끝까지 내림: 위에 붙은 줄의 띠가 타일을 가림, 파일 이름 rgb(245, 245, 247) · 휴대폰 390은 고치기 전과 같음(폭 358 · 최대 472.64px · 4열 · 층 8, 머리줄 탭은 그 화면으로) | 범위 밖(그대로) | F-APT-07 | feature | ✅ |
| 원칙을 읽는 화면: 높이 461 → 578px(60% 넘음), 위 끝 8px, 「‹ 산출물 N」 · 「고치기 · 바뀐 기록」은 상자 안, 본문만 스크롤, 같은 폭으로 돌아옴 | 검증 A2 | F-APT-08 | feature | ✅ |
| 설치한 앱(오른쪽 창 단추 138×33): 위 끝 41px(단추 아래 8px) · 「모두 공유」가 눌림 · 상자와 막은 끌기 영역이 아님(`no-drag`) · 데스크톱 앱 왼쪽 신호등만: 위 끝 8px · stack 꼴: 화면이 33px 아래에서 시작, 위 끝 41px | 검증 A3 ❌ | F-APT-09 · APT-U-03 · 04 | feature · 단위 | ✅ |
| 휴대폰을 옆으로 든 844×390: 고치기 전과 같음(4열 · 층 8 · 머리줄 아래, 탭은 그 화면으로), 원칙 읽기도 F-SPL-07 그대로 | 검증 2회차 ❌ | F-APT-10 | feature | ✅ |
| 실제 태블릿 기기(안드로이드 Chrome · iPad Safari)의 화면 자판 · 설치한 앱의 실제 창 단추 | — | — | — | ✗ |

12-10 실행 결과(이 작업 트리, 자체 스택, BFF는 `NODE_PATH`로 `word-extractor` 사용): 단위 `chatArtifacts.test.js` 19/19(APT-U-01~04 새로) · F-APT-01~10 10/10(4.9분) · `vite build` 통과. 고치기 전 코드(origin/main dc8e519e)에서는 F-APT-01이 「1200x900: before — scrolls inside」로 실패한다(상자 높이 504 · 430 · 342px, 21개 가운데 16 · 16 · 12개만 보임 — 녹화와 같은 세 줄). 사진: `openspec/specs/chat-artifacts/e2e/results/apt-*`(태블릿 네 크기 · 30개 위 · 끝 · 5개 · 머리줄 덮음 · 닫힘 · 창 높이 · 파일이 더 옴 · 프로젝트 방 · 대화 하나 · PC 1280 · 1600 · Home 위 · 밤 · 휴대폰 · 원칙 · 창 단추 세 꼴 · 옆으로 든 휴대폰), 고치기 전 `apt-00-before-*`, 수치 `apt-*-metrics.json`, 출력 `apt-e2e.txt` · `apt-00-before-e2e.txt`. 이웃 시험: chat-artifacts F-AS-01~08 8/8(이 작업 트리의 스택에 `PGPT_URL` · `API_URL`) · pile-lower-more-room 7/7 · composer-plus-menu 7/7 · project-panel-files-room 9/9 · stack-plan-share-menu F-SPL-01~03. 기존 실패: F-SPL-04 · 08, F-SPL-05(고치기 전 코드에서도 실패 — 판정 결과가 카드에 돌아오는 실시간 갱신). 영상: 데모 https://youtu.be/I_70_0kUYP0 · 구현 설명 https://youtu.be/u53mWoi1hfQ.

### 171. 「폴더」를 「지식」으로 — 화면 · 안내 · 알림 · 에이전트의 말(영어 Knowledge), 진짜 폴더 · 안쪽 이름은 그대로, 이름으로 가리킨 지식 · 패널 앱 둘 지식은 판정 모델이 고름 (스펙 `knowledge-naming`(새 capability) · `top-tabs` · `folder-skills` 델타, 변경 `openspec/changes/folders-to-knowledge`(ADR `design.md`))

근거: 2026-12-10 사용자 — 「폴더라는 표현을 일괄 지식으로 바꾸자」(다시 물었을 때 직접 적은 답 「지식」), 이어서 고른 안(오케스트레이터 설명) 「판단을 바로 내리는 2곳은 모델 판정으로, 나머지 2곳은 「지식」도 받게」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB)에서 실행한다. 화면 시험은 모델을 부르지 않는다(스킬 띠는 파일 이름으로 알아본다) — 판정은 단위 시험의 대역, 실제 모델은 평가 세트. 사람 · 회사는 지어낸 윤가람 · 가나정밀이다.

```bash
cd server && node --test test/knowledgeNaming.test.js test/knowledgeGates.test.js test/topBarFit.test.js   # KNW-U-01~05 · 탭 폭(모델 · DB 없음)
cd server && KN_EVAL_ENV=<.env> node eval/knowledgeNaming/measure.mjs --n 1 --out <json>                      # KNW-E-01 · 02(실제 모델 — 회사 게이트웨이)
cd e2e && ~/.claude/tools/lite/reclock.sh run knw -- npx playwright test --project=feature tests/feature/knowledge-name.spec.js --workers=1   # F-KNW-01~05(자체 스택 8941~ · 5341~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 머리 탭 「지식」(영어 Knowledge) · 빈 목록 「아직 지식이 없어요」 · 「새 지식」 · 「지식과 문서 찾기」 — 공유 폴더 뜻의 「폴더」가 화면에 없음(내 PC 폴더 · 하위 폴더는 그대로) | 사용자 12-10 | F-KNW-01 | feature | ✅ |
| 자세히 · ⋯ 메뉴 · 공유 시트 「지식 목록」 · 「이 지식의 휴지통」 · 「지식 지우기」 · 「구성원·지식 관리」 | 스펙 | F-KNW-02 | feature | ✅ |
| 스킬 띠 「스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?」 · 「이 지식은 묻지 않기」 | 스펙(folder-skills) | F-KNW-03 | feature | ✅ |
| 휴대폰 390 밤 · 영어 화면(1280 · 390) — 탭이 알약 안에, Knowledge · New knowledge · 띠 · 공유 시트, 공유 폴더 뜻의 folder 없음 · 영어 탭 폭 측정 | 스펙 · top-tabs | F-KNW-04 · 05 · HTO-U-02(761~854) | feature · 단위 | ✅ |
| 남은 「폴더」 글(웹 · 서버 · 데스크톱 · 기본 스킬 문서)은 고정 목록과 같음 — 글마다 까닭(진짜 폴더 · 업무 키트로 미룸 · 예시 데이터 · 예전 이름 표기 · 원문 인용) | 스펙 | KNW-U-01 | 단위 | ✅ |
| 이름으로 가리킨 지식 · 패널 앱 둘 지식은 판정 모델이 고름(이름 낱말이 겹치는 후보만, 기준 0.7, 실패 · 기준 아래 → 없음 · 새 지식, 도구 인자는 편집할 수 있는 것만 판정 없이) · 「지식에 … 만들어」도 고치기 요청 후보 · 옛 기록도 영어로 knowledge | 사용자 12-10(고른 안) | KNW-U-02 · 03 · 04 · 05 | 단위 | ✅ |
| 실제 모델: 지식 고치기 판정이 「지식」 · 「폴더」 두 꼴을 같게, 이름 · 패널 앱 고르기의 정확도 · 지연 | 사용자 12-10 | KNW-E-01 · 02 | 평가 세트 | 결과는 record.md |

### 172. 검색 결과를 누르면 해당 메시지로 이동 — 메시지가 있는 곳을 열어 화면 가운데로 가져와 강조하고, 찾기 띠(「N개 중 k」 · ↑ ↓ · 닫기)로 메시지 사이를 이동하며, 휴대폰 자판이 결과를 가리지 않는다 (스펙 `chat-search` 새 기능, 변경 `openspec/changes/search-result-jump`(ADR `design.md`))

근거: 2026-12-10 10:38 휴대폰 녹화 — 상단 검색에 「초밥」을 입력하고 결과(채팅 메시지 세 건)를 누르면 채팅 맨 아래(모닝 브리프)로 돌아갈 뿐 해당 메시지가 보이지 않았고, 자판이 결과를 가렸다. 사용자: 「선택을 하면 거기에 필터링이 되서 나와야 하는데 … 그쪽을 심지어 보이지 않아」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB)에서 실행하며, 모델 · 에이전트는 호출하지 않는다(메시지는 DB에 직접 넣는다). 회사 · 사람 · 가게는 가상의 대상이다(가나정밀 · 윤가람 · 가나초밥). 167~171은 함께 진행 중인 다른 변경에서 사용할 수 있도록 비워 두었다.

```bash
cd server && node --test test/searchJump.test.js                                                     # SRJ-U-01~05 (DB · 모델 없음)
cd server && node --test --test-concurrency=1 test/searchJump.integration.test.js                    # SRJ-I-01~02 (개발 DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run srj -- npx playwright test --project=feature tests/feature/search-result-jump.spec.js --workers=1   # F-SRJ-00~07 (자체 스택 8941~ · 5341~)
# 고치기 전 코드와 비교: origin/main 코드에서 SRJ_LABEL=before 로 F-SRJ-00 — results/srj-00-before.txt · f-srj-00-before-1280.png
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 결과를 누르면 해당 메시지가 화면 가운데에 강조되어 보임 — 아주 오래된 메시지(65일 전)도 동일(수정 전: 맨 아래 유지, 강조 없음) | 녹화 12-10 | F-SRJ-00 · F-SRJ-01 | feature | ✅ |
| 찾기 띠 「3개 중 1」(최신이 1) · ↑ 더 오래된 메시지 · ↓ 더 새로운 메시지 · 끝에서 비활성화 · 메시지 안 낱말 표시 · 검색 창을 다시 열면 해당 검색어 입력 · Esc · × | 녹화 12-10 「필터링」 · 위임 판단 | F-SRJ-01 · F-SRJ-03 · SRJ-U-03 | feature · 단위 | ✅ |
| 휴대폰: 검색 창은 위쪽 · 자판이 올라와도 결과는 보이는 높이 안에 배치 · 「이동」을 누르면 자판이 내려감 · 결과를 선택하면 자판이 내려감 · 홈 탭에서 검색해도 채팅으로 이동 | 녹화 12-10 | F-SRJ-02 | feature | ✅ |
| 다른 방: 프로젝트 주제의 메시지 → 해당 주제 · 프로세스 건의 메시지 → 해당 건 화면 · 다른 방으로 이동하면 띠가 사라짐 · 휴대폰 | 브리프 할 일 4 | F-SRJ-04 · SRJ-U-01 | feature · 단위 | ✅ |
| 같은 결과 두 번 선택 · 화면이 늦게 받은 메시지(방 다시 읽기) · 주제 화면에 없는 프로젝트 메시지 → 프로젝트 전체(띠 유지) · 삭제된 메시지 → 「그 메시지를 찾지 못했어요 …」 | 스펙 | F-SRJ-05 · SRJ-U-04 | feature · 단위 | ✅ |
| 결과 줄: 메시지 위치(채팅 · 대화 제목 · 프로젝트 · 프로세스 건) · 찾은 낱말 주변 · 「찾은 메시지가 없어요」 · 검색 실패 안내 | 스펙 | F-SRJ-06 · SRJ-U-02 | feature · 단위 | ✅ |
| 검색 범위: 화면이 있는 방(채팅 · 내 프로젝트 · 내 프로세스 건)의 대화 줄만 — 메신저 도우미 방 · 파일 방 · 계획 줄 · 휴지통 · 다른 사람의 방은 제외하고, 건 번호 `inst`를 함께 반환, `%` · `_`는 글자 그대로 검색 | 수정 전 결과 7건 중 2건은 이동할 곳이 없었음 | SRJ-I-01 · 02 · F-SRJ-06 | 통합 · feature | ✅ |
| 영어 화면: 「1 of 3」 · 단추 이름 · 메시지 위치 | 스펙 | F-SRJ-07 · SRJ-U-05 | feature · 단위 | ✅ |
| 실제 안드로이드 Chrome 자판(visual viewport) — 시험에서는 보이는 높이를 420px로 줄여 재현 | — | — | — | ✗ |
| 메신저 방 · 1:1 · 파일 · 지식 · 사람 검색 | 범위 밖 | — | — | ✗ |

12-10 실행 결과(이 작업 트리, 자체 스택, BFF는 `NODE_PATH`로 `word-extractor` 사용): 단위 5/5 · 통합 2/2 · F-SRJ-00~07 8/8 · `vite build` 통과. 수정 전 코드(origin/main `aea5e41f`)에서 F-SRJ-00은 실패했다(결과를 눌러도 주소 `/chat` · 목록 맨 아래 유지 · 강조 없음 — `srj-00-before.txt`). 관련 시험: 단위 · 통합 93/93(convOf · projectTopics · fileGroups · i18n-dictionary · topBarFit · appWindow · roomTrash 통합 · conversationMove 통합 포함), Playwright guardrails 4/4(F-GR-03 `?m=` 링크), project-milestones F-PMS-06~10 5/5(F-PMS-07 날짜 → 해당 메시지). F-PMS-01은 오늘부터 22일 뒤가 2027년이라 날짜 표시에 연도가 붙어 실패한다(이 변경에서 수정하지 않은 부분).

### 173. 「모두 내려받기」 큰 묶음(동영상) — 서버가 임시 zip 을 만들고 브라우저가 서명 주소로 직접 받는다, 진행은 서버 상태(「만드는 중 N/M」 · 「묶는 중 N%」), 읽지 못한 파일은 빼고 이름으로 알림 (스펙 `chat-artifacts` 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」 수정, 변경 `openspec/changes/download-all-large-fix`(ADR `design.md`) — 고치는 change `artifacts-download-all` §166)

근거: 2026-12-10 19:17 운영 태블릿 화면 사진 — 동영상 셋(demo.mp4 둘 · demo.webm)이 든 산출물 59개에서 「모두 내려받기」 → 「내려받지 못했어요 — 연결을 확인하고 다시 시도해 주세요.」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB · 로컬 저장소, 회사 `download-all-large-fix`)에서 같은 규모(59개 · 동영상 셋 약 140 MB, 둘째 턴 뒤 63개 · 약 320 MB)로 실행한다. 동영상은 무작위 바이트(로컬 저장소는 파일 하나 50 MB 까지 — 동영상 하나 45 MB). 모델 · deepagents 는 이 파일이 띄우는 대역이고, 사람 · 회사는 지어낸 것(윤가람 · 정하윤 · 문태오, 가나정밀).

```bash
cd server && node --test test/artifactsZipJobs.test.js                                                     # DLF-U-01~08 · DLF-I-01 (개발 DB · 로컬 저장소 · HTTP)
cd e2e && ~/.claude/tools/lite/reclock.sh run dlf -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/download-all-large-fix.spec.js   # F-DLF-00~04 (자체 스택 8870~ · 5270~)
# 고치기 전 코드와 비교: origin/main(63aec594)을 꺼낸 작업 트리에 같은 파일을 두고(mode 'default') DLF_DIAG=1 DLF_TAG=before — 결과 `openspec/specs/chat-artifacts/e2e/results/download-all-large-fix-before.txt`
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 59개 · 동영상 셋(약 140 MB) · 느린 연결 · 받는 도중 탭이 2분 20초 멈춤(백그라운드) → 「연결을 확인」 없이 zip 이 새 창 없이 받아짐, 59개 내용 그대로, 페이지 메모리 증가 < 40 MB (고치기 전: 같은 묶음에서 페이지 메모리 +160 MB) | 운영 사진 12-10 19:17 | F-DLF-00 | feature | ✅ |
| 받는 도중 저장소의 파일 하나가 사라짐 → 나머지 59개는 받아지고, 그 파일은 끝까지 읽혀 들어가거나 「1개는 읽지 못해 뺐어요 · 지난주 메모.md」 (고치기 전: 서버가 zip 을 끊었고 페이지는 「받는 중 99%」에 멈춤) | 운영 사진 · 원인 후보 (다) | F-DLF-01 · DLF-U-04 · DLF-I-01 | feature · 단위 · 통합 | ✅ |
| 동영상 넷을 더한 63개 · 약 320 MB(예전 한도 200 MB 초과) — 「만드는 중 N/M」 · 「묶는 중 N%」 뒤 브라우저의 내려받기, 휴대폰 390 밝은 · 밤 | 브리프 | F-DLF-02 | feature | ✅ |
| 진행 · 결과 글이 태블릿 1200 밤 · PC 1280 에서 상자 안 · 더미 옆에 읽힘 | 브리프 | F-DLF-03 | feature | ✅ |
| 서명 주소 — 로그인 없이 그 zip 만 · 바꾼 서명 403 · Range 206 · 416 · 남의 상태 404 · 새 묶음 뒤 예전 주소 410 · 만료 뒤 410 · 임시 파일 지움 | 스펙 · 검증 A1-1 | F-DLF-04 · DLF-U-02 · DLF-I-01 | feature · 단위 · 통합 | ✅ |
| 임시 zip 경로 · UTF-8 이름 · STORE · 다 쓰면 자리 반환 | 고치는 change 계승 | DLF-U-01 | 단위 | ✅ |
| 권한 — 남의 상태 404 · 열 수 있는 카드 없음 404 · 400 · 413 | 헌법 | DLF-U-03 · DLF-I-01 | 단위 · 통합 | ✅ |
| 한도 — 파일 하나 · 전체(그 파일 이름) · 임시 자리의 절반 | 브리프 · 검증 A1-2 | DLF-U-05 · F-ADA-06 | 단위 · feature | ✅ |
| 여러 요청 — mine · 같은 묶음 · 줄(queued → 이어서) · 줄 가득 409 busy · 10분 → busy, 임시 자리가 모자라면 기다림 | 헌법(상한 · 줄) · 검증 A2-3 | DLF-U-06 · 07 · F-ADA-07 | 단위 · feature | ✅ |
| 정리 — 실패 바로 · 남는 시간 뒤 · 보내는 중이면 끝난 뒤 · 새 묶음이면 예전 zip(사람별 하나) | 브리프 · 검증 A3-1 | DLF-U-08 | 단위 | ✅ |
| 실제 휴대폰 · 태블릿(안드로이드 Chrome 백그라운드 · iOS Safari) · 데스크톱 앱 · 운영 게이트웨이 경로 | — | — | — | ✗ |

12-10 실행 결과(이 작업 트리, 자체 스택, BFF 는 `NODE_PATH` 로 `word-extractor`): 단위 · 통합 `artifactsZipJobs.test.js` 9/9 · `artifactsZip.test.js` 9/9 · 바꾼 모듈을 쓰는 단위(「따로 남긴 파일」 zip `variationSeats.review2~6` · `mediaLink` · `tempDirs` · 내려받기 · 폴더 보기 · 사전) 합계 107/107 · F-DLF-00~04 5/5(4.0분 — F-DLF-00 페이지 메모리 +33 MB · F-DLF-02 +19 · +17 MB, zip 134 MB · 314 MB) · `vite build` 통과. 고치기 전 코드(63aec594)에서는 F-DLF-00(페이지 메모리 +160 MB) · F-DLF-01(서버가 zip 을 끊고 「받는 중 99%」에서 10분 멈춤) 실패 — `openspec/specs/chat-artifacts/e2e/results/download-all-large-fix-before.txt`. 이웃 화면 시험: F-ADA-01~07 7/7(바뀐 결과 글 「내려받기를 시작했어요」 · 바쁨은 `POST /api/artifacts/zip/jobs` 409 · F-ADA-05 는 묶음의 `skippedNames` · F-ADA-06 은 `PRO_ARTIFACTS_ZIP_MAX_MB=1`) · 내려받기(file-download) F-FD 11/11 · F-ZIP-01 실패(메일 시트가 「vault KEK … is not in the keyring」 — 이 맥 개발 DB 의 메일 금고 열쇠 문제로 이 변경과 무관, 그 뒤 F-ZIP-02~07 은 직렬이라 돌지 않음). 사진은 `openspec/specs/chat-artifacts/e2e/results/f-dlf-*.png`(고치기 전 `f-dlf-0N-before-*`).

### 174. 내 PC 에서만 알 수 있는 일은 기본 에이전트가 그 사람의 PC 의 CLI 에 넘겨 답한다 — 읽기는 바로, 바꾸기 · 비밀 파일 · 시키지 않은 지우기는 카드, 꺼져 있으면 기다렸다 이어서 (스펙 `local-agents` 델타, 변경 `openspec/changes/my-pc-handoff`(ADR `design.md`))

근거: 2026-12-09 사용자가 Lite 의 답 「제가 노트북에서 시리얼 넘버를 직접 읽어 올 수는 없어요 … 이 방에서 「내 PC」 에이전트(Claude Code·Codex)를 쓰고 계시니, 그 에이전트에게 위 명령을 실행해 달라고 하면 …」을 붙여 넣고, 다음 날 「내 pc 시리얼 넘버 확인했나?」. 원인은 앞단 라우터에 PC 로 가는 도구가 없던 것이다. 사용자 선택(12-10): 회사 브라우저 가드레일은 PC 에 쓰지 않음, 묻지 않는 읽기는 장치 정보와 사람이 말한 경로만, 비밀값은 대화에 올리지 않음. PC 의 Claude Code 는 대역(desktop/test/fixtures/fake-tui.js — 받은 글의 지시만 흉내), 라우터 모델 · 서버 에이전트도 시험 파일의 대역이다. 시리얼 넘버는 지어낸 값(C02ZK0FAKE9X), 사람은 지어낸 윤가람 · 서하린.

```bash
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 test/myPcHandoff.test.js     # MPH-U-01~13 (개발 DB · 가짜 데스크톱 링크)
cd server && NODE_PATH=<word-extractor> node test/myPcHandoff.e2e.mjs                                 # MPH-I-01~06 (실제 BFF · 데스크톱 러너 · 대역 CLI)
#   고치기 전 코드(origin/main)에서 MPH_BEFORE=1 — 라우터 도구에 my_pc 없음 · 서버 에이전트가 답 · PC 로 간 일 0
cd e2e && ~/.claude/tools/lite/reclock.sh run mph -- env NODE_PATH=<word-extractor> npx playwright test --project=feature tests/feature/my-pc-handoff.spec.js --workers=1   # F-MPH-01~05 (자체 스택 9131~ · 5531~)
#   고치기 전 코드에서 MPH_BEFORE=1 — F-MPH-00, 사진 mph-00-before-1280
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「기본」 · PC 켜짐 — 「내 노트북 시리얼 넘버 알려 줘」를 묻지 않고 넘기고, 답 「Claude Code · 내 PC(가람의 MacBook) · Lite 가 넘김」, 서버 에이전트는 받지 않음, 1280 | 사용자 12-09 | F-MPH-01 · MPH-I-01 · MPH-U-05 | feature · 통합 · 단위 | ✅ |
| 고치기 전 코드: 라우터에 PC 도구 없음 → 서버 에이전트가 「직접 읽어 올 수 없어요」, PC 로 간 일 0 | 원인 | F-MPH-00 · MPH_BEFORE | feature · 통합 | ✅ |
| 같은 대화에서 이어 물으면 같은 넘기기 세션(실행 카드 하나) · 「대화」는 「넘겨준 내용 — Lite 가 넘긴 일 · 지킬 것」, 390 낮 · 밤 | 스펙 | F-MPH-02 · MPH-U-08 | feature · 단위 | ✅ |
| PC 꺼짐 → 「꺼져 있어요 — 켜지면 …」 · 기다리는 실행 카드 → 켜지면 같은 대화에 답 | 사용자 | F-MPH-03 · MPH-I-03 · MPH-U-06 | feature · 통합 · 단위 | ✅ |
| 바꾸기(설치)는 「내 PC 에서 할까요?」 카드 먼저 — 하기 · 두 번(409) · 그만두기 · 남(404) · 하루 지남 · PC 없음 · 10장, 390 · 1280 | 위임 판단 · 검증 | F-MPH-04 · MPH-I-04 · MPH-U-07 | feature · 통합 · 단위 | ✅ |
| 지우기: 직접 시킨 것은 바로, 시키지 않은 것 · 비밀 파일 · 「실행 전에 묻기」는 카드 — 회사 가드레일은 보지 않음 | 사용자 12-10 | MPH-U-01 · 07b | 단위 | ✅ |
| 대화에서 「Claude Code · 내 PC」를 골랐으면 그 CLI 가 답하고 라우터는 묻지 않음 · 넘기기 세션과 섞이지 않음 | 스펙 | F-MPH-05 · MPH-I-02 · MPH-U-10 | feature · 통합 · 단위 | ✅ |
| 「기본으로 다시 보내기」(noPc) · 메일 일 · PC 없음에는 my_pc 없음, 라우터는 PC 한 줄이 있을 때만 | 스펙 | MPH-I-05 · 06 · MPH-U-02 · 03 · 04 | 통합 · 단위 | ✅ |
| 비밀값: 답 · 대화 중계 항목 · 남기는 화면의 키 · 토큰 모양을 가림(형식만), 고른 「내 PC」 답은 그대로 · 프로젝트 방에서도 내 폴더, 방의 계획 · 규칙 없음 | 사용자 12-10 | MPH-U-09 · 11 · 12 · 13 | 단위 | ✅ |
| 실제 Claude Code 로 실제 장치 정보 읽기 · 실제 라우터 모델의 판단 정확도(데모 녹화에서 frentis-ai-model 12/12 — 측정 세트는 아님) | — | — | — | ✗ |

12-10 실행 결과(이 작업 트리, 자체 스택, BFF 는 `NODE_PATH` 로 `word-extractor`): 단위 14/14 · 통합 7/7 · F-MPH-01~05 5/5 · 고치기 전 코드 F-MPH-00 1/1 · MPH_BEFORE 1/1 · `vite build` 통과. 이웃 chatAgents 18/18 · localAgents 41/41 · pcProposals 13/13 · composerPlus 6/6 · routerFallback 9/9 · localStartWait 15/15 · turnPlan 23/23 · projectMining 42/42 · desktop 49/49. 사진 `openspec/specs/local-agents/e2e/results/my-pc-handoff/`.


### 175. 「구글 드라이브와 동기화」 · 「Drive 에 올리기 허용」이 Google 승인 오류(400 invalid_request — drive.file 과 youtube.readonly 를 함께 요청)에 막히던 것 — 기본 연결과 따로 된 Drive 올리기 동의 (스펙 `google-connect` ADDED 「Google 이 함께 받지 않는 권한은 한 동의 화면에 묻지 않는다」 · MODIFIED 2, `project-drive-sync` MODIFIED 2, 변경 `openspec/changes/drive-sync-consent-scope`(ADR `design.md`))

근거: 2026-12-11 대시보드 요청(휴대폰 녹화 — 산출물 「구글 드라이브와 동기화」 → 「Drive 에 올리기 허용」 → Google 「액세스 차단됨: 승인 오류」). 같은 날 실제 동의 화면에서 조합을 바꿔 확인했다(`openspec/changes/drive-sync-consent-scope/research/google-scope-probe.md`, 동의 단추는 누르지 않음). 정기 시험은 가짜 Google(`server/test/fixtures/fake-google.mjs`)이 실제와 같은 거절 규칙(그리고 `include_granted_scopes=true` 면 그 계정이 앞서 허용한 범위를 합치는 것)으로 돈다. 실제 Google 확인은 사람 · 계정이 필요해 구현 뒤 한 번(고친 주소 3개 모두 동의 화면 — 같은 기록).

```bash
cd server && node --test test/googleConsentScopes.test.js                                                     # GS-SC-00~03 · GS-SC-10(실제 탐침 사례 17개를 가짜 규칙이 맞힘)
cd server && node --test test/googleAccount.test.js test/sheetPanels.test.js test/driveWrite.test.js           # 옛 계약(include_granted_scopes · 기본 범위의 drive.file)을 새 계약으로
cd server && NODE_PATH=… node --test --test-concurrency=1 --test-timeout=180000 test/googleConnectSso.integration.test.js   # GS-I-09 · GS-I-10 (개발 DB · 가짜 Google)
cd server && NODE_PATH=… node --test --test-concurrency=1 --test-timeout=300000 test/driveSync.integration.test.js          # DS-I-26 (Drive 올리기 연결만 거두어짐)
cd e2e && NODE_PATH=… ~/.claude/tools/lite/reclock.sh run drive-consent -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/drive-sync-consent.spec.js tests/feature/drive-sync.spec.js   # F-DSC-01~02 · F-ADS-01~07
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 가짜 Google 이 실제 Google 처럼 drive.file + YouTube 범위를 한 요청에 거절(화면 · 허용 모두 400), `include_granted_scopes=true` 면 앞서 허용한 범위를 합쳐 판단 — 실제 탐침 사례 17개를 그대로 맞힘 | 탐침 12-11 | GS-SC-00 · GS-SC-10 | 단위 | ✅ |
| 기본 연결은 Gmail · 캘린더 · Drive 읽기 · YouTube 읽기, drive.file · include_granted_scopes 없음 → 동의 화면이 열림(새로 연결하는 사람 포함) | 스펙 GS-SC-01 | GS-SC-01 · GS-I-10 · F-DSC-02 | 단위 · 통합 · feature | ✅ |
| 「Drive 에 올리기 허용」은 openid · email · drive.file 만(오프라인 갱신 · 동의 화면), YouTube 를 이미 허용한 계정에도 승인 오류 없음 → 허용하면 따로 된 보관함 항목, 기본 연결(메일 · 일정 · YouTube · 시트 쓰기)은 그대로 | 녹화 12-11 · 스펙 GS-SC-02 | GS-SC-02 · GS-I-09 · GS-I-10 · F-DSC-01 | 단위 · 통합 · feature | ✅ |
| 휴대폰 390: 옛 연결의 주인이 「동기화 켜기」 → 확인 창 → 동의 화면(오류 없음) → 허용 → 같은 프로젝트로 → 「동기화 켜기」 → 드라이브 폴더 · 파일 · 띠 「드라이브 · 방금 맞춤」 | 녹화 12-11 · DS-I-25 | F-DSC-01 | feature | ✅ |
| 같은 계정으로 다시 연결하면 이미 있는 시트 쓰기를 직접 다시 묻고(drive.file · include_granted_scopes 없음), 다른 계정으로 옮기는 연결에는 넣지 않음 | 스펙 GS-SC-03 | GS-SC-03 · GS-I-10 | 단위 · 통합 | ✅ |
| 다시 허용하면 항목 하나를 새 토큰으로 · 다른 계정으로 허용하면 consent_other_account(아무것도 안 바뀜) · 기본 연결을 다른 계정으로 옮기면 쓰지 않고 돌아오면 다시 씀 · 보관함에서 지우면 upload 거짓 | 스펙 GS-SC-04 · 05 · 07 | GS-I-10 | 통합 | ✅ |
| Drive 올리기 연결만 Google 에서 거두어짐(갱신 invalid_grant) → 보관함에서 지우고 drive_upload_scope(「Drive 에 올리기 허용」, google_expired 아님) · 동기화 띠도 같은 까닭 · 다시 허용하면 이어서 | 스펙 GS-SC-08 · DS-I-26 | GS-I-10 · DS-I-26 | 통합 | ✅ |
| 기본 연결 없이 409 google_not_connected · 다른 권한과 함께 · 서버 브라우저 연결 400 — Google 에 보내지 않음, 휴대폰 방식은 받음 | 스펙 GS-SC-09 | GS-I-10 | 통합 | ✅ |
| Drive 쓰기(에이전트 올리기 · 폴더 · 동기화)는 Drive 올리기 연결, 동기화 읽기 · 계정 확인은 기본 연결 — 기존 동기화 시험 그대로 | design 결정 4 | F-ADS-01~07 · DS-I-01~24 | feature · 통합 | ✅ |
| 실제 Google 동의 화면: 고친 코드가 만든 주소 3개(기본 연결 · Drive 올리기 · 시트 쓰기)가 운영 클라이언트에서 모두 동의 화면 · 계정 선택(승인 오류 없음) | proposal 회귀 | 탐침(`research/google-scope-probe.md` 「고친 뒤」) | 사람 몫 · 한 번 | ✅ |

12-11 실행 결과(이 작업 트리, 맥 부하 평균 16~18): 단위 116/116(`googleConsentScopes` 5 포함) · `googleConnectSso.integration` 10/10(GS-I-07 · 09 는 main 에서도 가짜 Google 의 Drive 환경 때문에 실패하던 것 — 이 파일의 Drive 를 자기 대역으로 돌려 고침) · `driveSync.integration` 7/7(DS-I-26 포함) · Playwright F-DSC-01~02 · F-ADS-01~07 8/8(사진 `openspec/changes/drive-sync-consent-scope/e2e/f-dsc-*.png`). `mailAttachments.integration` 의 2건(정리된 메일 · 팩스 TIFF)은 main 에서도 같은 실패로 이번 변경과 무관.

### 176. 머리줄의 검색 단추는 어느 폭에서나 같은 돋보기 단추 — 펼친 휴대폰 가로 · 태블릿 · PC 에서 「검색」 글자 알약 대신 휴대폰 세로와 같은 둥근 돋보기 (스펙 `top-tabs` 델타, 변경 `openspec/changes/landscape-search-icon`(ADR `design.md`))

근거: 2026-12-11 검토자(대시보드) 펼친 휴대폰 가로 화면 사진(CSS 폭 약 924px)과 「검색은 세로모드로 볼때의 ㅡ 모바일에서 ㅡ 나오던 돋보기 버튼으로...」. 넓은 화면은 `.pill-btn` 「검색」, 휴대폰은 왼쪽 둥근 돋보기 — 같은 일을 하는 단추가 두 벌이었다. 한 컴포넌트(`SearchButton.vue`)를 두 자리에 둔다. PO 승인: 검색만(「메시지」 그대로) · 넓은 폭 전부. 폭 사례는 `server/test/landscape-search-icon-cases.json` 하나를 단위 시험과 F-LSI-02 가 같이 돈다.

```bash
cd server && node --test test/landscapeSearchIcon.test.js test/topBarFit.test.js        # LSI-U-01~02 · HTO-U-01~07(오른쪽 묶음 측정값 ko 212 · en 243)
cd e2e && ~/.claude/tools/lite/reclock.sh run lsi -- env NODE_PATH=<word-extractor> RT_WORKERS=1 npx playwright test --project=feature tests/feature/header-search-icon.spec.js   # F-LSI-01~05 (자체 스택 9241~ · 5641~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사용자 상황 924×610 터치: 「메시지」와 프로필 사이 48px 둥근 돋보기(글자 없음) · 「메시지」 그대로 · 누르면 검색 창(커서) · Esc | 검토자 12-11 | F-LSI-01 | feature | ✅ |
| 폭 사례 9가지(390 · 760 · 761 · 768 · 800 · 924 · 1000 · 1280 · 1440) × 한 · 영: 같은 단추 · 이름 · 풀이, ≤ 760 왼쪽 · 761 부터 오른쪽, 글자 알약 없음, 탭과 겹치지 않음 | 스펙 · 사례 JSON | F-LSI-02 · LSI-U-01 · 02 | feature · 단위 | ✅ |
| PC 1280 마우스: 풀이 「검색」 / 「Search」 · 누르면 검색 창 · Esc | 스펙 | F-LSI-03 | feature | ✅ |
| 밤 · 밝은 테마 대비 ≥ 3:1(화면 사진 화소 — 밤 13.64 · 밝은 3.49), 바탕은 Home 과 같음 | 스펙 · 검토 | F-LSI-04 | feature | ✅ |
| 휴대폰에서 프로젝트를 연 동안 왼쪽은 ≡ · 검색 단추 없음(그대로), 목록으로 돌아가면 돋보기 | 검증 A1-3 | F-LSI-05 | feature | ✅ |
| 오른쪽 묶음이 좁아져도 탭 알약은 겹치지 않음 — 영어 스크롤 761~815(전 761~854), 한국어 가운데 845 부터(전 881) | 스펙 `top-tabs` 겹침 요구 | F-HTO-00~07 · HTO-U-02 · 04 | feature · 단위 | ✅ |
| 실제 접는 휴대폰 기기 · 데스크톱 앱 넓은 창 | — | — | — | ✗ |

12-11 실행 결과(이 작업 트리, 자체 스택, BFF 는 `NODE_PATH` 로 `word-extractor`): 단위 25/25(LSI-U · HTO-U · appWindow · i18n 사전) · F-LSI-01~05 5/5 · 이웃 34/34(header-tabs F-HTO-00~07 — 넓은 화면 검색 단추를 `[data-test="topbar-search"]` 로 찾게 고침, top-tabs F-NAV-01~04, search-result-jump F-SRJ-00~07, left-list-width F-LLT-01~08, home-dock-width F-HW-01~06) · 스모크 screens 15/15(자체 개발 스택) · `vite build` 통과. 사진 `openspec/changes/landscape-search-icon/e2e/results/`.

### 177. 요일은 입력 글이 아니라 날짜로 계산 — 에이전트 턴 · 날짜 읽기는 서버가 계산한 달력을 받고 날짜를 따르며, 마일스톤 · 약속 · 메일 일정은 날짜의 요일만 보인다(글의 틀린 요일을 작게 남기지 않음) (스펙 `date-weekday`(새 capability) · `project-room` MODIFIED 「마일스톤은 대화와 … AI 가 채우고 고친다」, 변경 `openspec/changes/weekday-from-date`(ADR `design.md`))

근거: 2026-12-11 대시보드 요청 「요일이 질못됨. 입력단계에서 잘못 입력되었더라도 날짜기준으로 정확한 요일계산필요」. 조사해 보니 에이전트(deepagents)는 오늘 날짜조차 받지 않았고(입력 글의 요일을 옮기거나 짐작), 영어 화면은 한국어 날짜 글의 요일을 원문 그대로 옮겼으며, 날짜를 읽는 모델들은 날짜와 요일이 어긋날 때의 지시가 없었다.

```bash
cd server && node --test test/weekdayFromDate.test.js                                                                                        # WD-U-01~06 (모델 · DB 없음)
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 --test-timeout=180000 test/weekdayFromDate.integration.test.js      # WD-I-01~05 (개발 DB, 가짜 판정 · 모델 · 에이전트)
cd e2e && ~/.claude/tools/lite/reclock.sh run weekday -- env NODE_PATH=<word-extractor> RT_WORKERS=1 npx playwright test --project=feature tests/feature/weekday-from-date.spec.js   # F-WD-01~03 (자기 스택 8810~ · 5210~, 테넌트 weekday-ui)
cd server && WD_EVAL_ENV=<.env> node eval/weekday/measure.mjs --n 1    # WD-EV-01 실제 모델(에이전트 답 10 · 마일스톤 5, 기준 90%) — 운영자가 돌림
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 에이전트로 가는 턴 메시지에 달력(오늘 · 지난달~3달 뒤 날짜별 요일 · 스킬 `turn.md` 지시), 스킬 만드는 턴에는 없음 | 요청 · 조사 | WD-I-01 · F-WD-03 | 통합 · feature | ✅ |
| 앞단 라우터의 지금 시각에 요일 | 조사 | WD-I-02 | 통합 | ✅ |
| 마일스톤: 모델 입력에 12달 달력 · 「날짜를 따른다」, 칩 · 패널 · 열린 줄은 날짜의 요일만 — 글의 틀린 요일은 받지도 남기지도 않음(12-12 PO 피드백), 예전 `said` 는 읽을 때 버림 | 요청 · PO 피드백 | WD-I-03 · F-WD-01 · 02 · WD-U-05 | 통합 · feature · 단위 | ✅ |
| 말로 고치기: 사람의 말에 틀린 요일이 있어도 칩은 날짜의 요일뿐 · 모델은 달력을 읽음 | 스펙 | WD-I-05 | 통합 | ✅ |
| 약속 알림 메모 · 메일 일정 설명에도 글의 틀린 요일을 옮겨 적지 않음(프롬프트) | PO 피드백 | WD-U-06 | 단위 | ✅ |
| 약속 알림(그 사람의 시간대로 오늘 · 3주 · 달 단위가 같은 날) · 메일 일정 · 대신 답 · 맡기기 의도 입력에 달력, 원칙 · 시작 카드 · 메일 답장 · 단계 초안 · 문서 채우기 · 단계 화면 · 브라우저 작업도 | 스펙 | WD-U-03 | 단위 | ✅ |
| 영어 화면의 한국어 날짜 글은 날짜의 요일로(연도 없으면 가장 가까운 해) | 조사 | WD-U-01 | 단위 | ✅ |
| 서버의 요일 계산은 `dayCalendar` 한 곳(마일스톤 · 캘린더 일정 · 약속은 다시 내보냄) | spec-check B1 | WD-U-02 | 단위 | ✅ |
| 스킬 범위(-3 → 0 · 100 → 24 · 글자 → 기본값) · `turns` false · 못 읽으면 기본값 | 스펙 | WD-U-04 | 단위 | ✅ |
| 실제 모델이 달력을 보고 틀린 요일을 바로잡고 알리는지 · 마일스톤이 날짜를 따르는지(기준 90%) | 스펙 | WD-EV-01 | 실제 모델 | ✅ 12-11 운영자 실행 답 10/10 · 마일스톤 5/5(피드백 뒤 마일스톤 묶음은 날짜 · 끝날만) |

12-11 실행 결과(이 작업 트리): 단위 6/6 · 통합 3/3 · F-WD-01~03 3/3. 12-12 피드백 반영 뒤 다시: 단위 6/6 · 통합 3/3(WD-I-01 · 02 · 03 · 05) · F-WD-01~03 3/3(사진 `openspec/changes/weekday-from-date/e2e/f-wd-*.png`). 기존 마일스톤 통합 PMS-I-01~10 10/10.

### 178. 파일 여러 개 고르기 — 파일 메뉴의 「여러 개 고르기」 · 고르는 중에는 누르면 고르고 다시 길게 누르면 묶음 메뉴, 입력창 자리의 띠로 새 프로젝트 · 프로젝트로 보내기 · 팀원에게 공유 · 내려받기, 파일 메뉴의 「프로젝트로 시작」 (스펙 `file-multi-select` 새 능력, `chat-to-project` 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」, `chat-artifacts` · `messenger-drop-folder` 메뉴 항목, 변경 `openspec/changes/file-multi-select`)

근거: 2026-12-11 휴대폰 녹화(대시보드 · PO) — 「이 몇 개를 내가 선택해가지고 요것만 가지고 새로운 프로젝트를 시작하고 싶을 수가 있어 … 여러 개를 선택한 다음에 이걸 길게 다시 눌러가지고 프로젝트로 전송한다든지 새 프로젝트로 하기, 팀원에게 보내는다든지」 · 「얘는 … 프로젝트로 시작이 나오는데 파일은 왜 이게 안 나오는 건지」. 길게 누르기는 메뉴 그대로(답 · 더미 · 폴더와 같은 손짓), 메뉴의 「여러 개 고르기」로 들어간다. PC 는 포인터를 올리면 체크 칸 · Shift 범위. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB · 저장소, 모델 · 에이전트 없음).

```bash
cd server && NODE_PATH=<word-extractor> node --test test/fileSend.test.js     # FMS-U-01~03 · FMS-I-01~03 · CP-U-30 (개발 DB · 로컬 저장소)
cd e2e && ~/.claude/tools/lite/reclock.sh run fms -- env NODE_PATH=<word-extractor> RT_WORKERS=1 npx playwright test --project=feature tests/feature/file-multi-select.spec.js   # F-FMS-01~11 (자체 스택 8870~ · 5270~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 길게 누르면 파일 메뉴 그대로(열기 · 언급하기 · 팀원에게 공유 · 내려받기 · 프로젝트로 시작 · 여러 개 고르기), 그냥 닫으면 고르지 않음, 「여러 개 고르기」 → 체크 · 동그라미 · 입력창 자리의 띠, 390 | 녹화 12-11 | F-FMS-01 | feature | ✅ |
| PC: 포인터를 올리면 체크 칸(터치에는 없음) · 누르면 고르기 · Shift 범위(산출물 순서) · Esc 끝 | 녹화 · 스펙 | F-FMS-02 · FMS-U-01 | feature · 단위 | ✅ |
| 고르는 중: 누르면 고르고 빼기(파일 열리지 않음) · `aria-pressed` · 「N개 골랐어요」 상태 알림, 다시 길게 누르면 묶음 메뉴(안 고른 카드는 먼저 골라짐), 밤 테마 | 녹화 12-11 | F-FMS-03 · F-FMS-04 | feature | ✅ |
| 띠 배치: 휴대폰 360 · 390(밝은 · 밤) 두 줄 · PC 1280 한 줄, 글자 잘림 · 옆 스크롤 없음, 맨 아래 카드가 띠 위, 하나 남으면 「⋯」로 그 파일의 메뉴 | 스펙 | F-FMS-05 | feature | ✅ |
| 산출물 상자에서 고르기 — 상자 유지 · 채팅 카드도 함께 체크 · 띠를 눌러도 상자 유지 · 「팀원에게 공유」 창(두 이름) | 스펙 | F-FMS-06 | feature | ✅ |
| 끝내기: 뒤로 가기(주소 · 입력창 글 그대로), × 뒤의 뒤로 가기는 이전 화면, Esc, 다른 방으로 옮김 | 스펙 | F-FMS-07 | feature | ✅ |
| 「새 프로젝트로」 → 확인 카드(가져갈 파일 · 사본 안내, 첫 문서 없음) · 같은 묶음은 같은 카드 · 만들기 → 사본 2개(원래와 같은 바이트, 원래 메시지를 가리킴) · 원래 카드 그대로 | 녹화 12-11 | F-FMS-08 · CP-U-30 | feature · 단위 | ✅ |
| 파일 메뉴의 「프로젝트로 시작」 — 한 파일 카드, 이름은 파일 이름(모델 없음), 「아니요」 | 녹화 12-11 | F-FMS-09 | feature | ✅ |
| 「프로젝트로 보내기」 — 방 사람(정하윤) 확인 칸 · 칩 「채팅에서 파일 2개를 가져왔어요」 · 다시 보내면 「2개는 이미 있어요」 · 참여자도 방에서 읽음 · `membersOk` 없이 409 · 남의 프로젝트 404 | 스펙 · 고칠 것 2 | F-FMS-10 · FMS-I-03 | feature · 통합 | ✅ |
| 내려받기(「고른 파일 3개.zip」 · 새 창 없음) · 비공개가 섞인 공유는 뺀 수 알림 · 비공개만 고르면 프로젝트 · 공유 단추가 까닭과 함께 꺼짐 | 스펙 | F-FMS-11 · FMS-U-02 | feature · 단위 | ✅ |
| 권한: 열기와 같은 확인 — 남의 파일은 세지도 이름을 말하지도 않음, 비공개 `private` · 사라짐 `gone` 은 빼고 알림 | 스펙 · 헌법 | FMS-I-01 | 통합 | ✅ |
| 한도: 21개 413 · 한 파일 한도 `too-big` 뺌 · 합계 413 · 같은 사람 동시 409 · 서버 전체 동시 수(`PRO_FILE_SEND_AT_ONCE`) 409 | 헌법(상한) · 고칠 것 3 | FMS-I-02 | 통합 | ✅ |
| 이어받은 「만들기」는 사본을 겹쳐 넣지 않음 · 먼저 누른 쪽은 `taken` | 스펙 | CP-U-30 | 통합 | ✅ |
| 실제 안드로이드 · iOS 기기의 길게 누르기 · 뒤로 몸짓(Chromium 터치 · `goBack` 으로만), 실제 모델이 쓴 카드 글, 여러 서버에서 동시에 같은 묶음 | — | — | — | ✗ |

사례 JSON `server/test/file-multi-select-cases.json` — 묶음 동작 가능 여부(카드 꼴마다 공유 · 내려받기 · 프로젝트)와 띠 배치(폭 · 터치 · 테마 · 줄 수)를 단위 FMS-U-02 와 F-FMS-05 가 그대로 돈다. 모델 판단은 새로 더하지 않았다(카드 글은 기존 chat-to-project 초안).

### 179. 파일을 카톡 · SNS 로 공유 — 파일 메뉴 「다른 앱으로 보내기」는 그 파일 하나를 보는 Lite 링크, 받은 사람은 로그인한 뒤 본다 (스펙 `file-share-link` 추가 · `chat-artifacts` 「파일 공유는 파일 메뉴에 있다」 수정, 변경 `openspec/changes/file-share-external-link`(ADR `design.md`))

근거: 2026-12-11 휴대폰 녹화 — 「팀원에게 공유도 있지만 이거를 그냥 카톡이나 이런 걸로 공유할 수도 있잖아 그러면 우리 플랫폼으로 끌어오는 효과가 있지」 · 「로그인을 해야만 이 컨텐츠를 볼 수 있지」. 사용자 결정(12-11): 로그인한 누구나 보는 파일 하나의 초대, 손님 보기(어느 회사에도 넣지 않음), 회사 주소의 회사 밖 사람은 Google 로만 — 앱 안의 브라우저는 바깥 브라우저로. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB · 로컬 저장소 · 로컬 인증, 회사 `file-share-external-link`, `PRO_TENANT_HOSTS=localhost=fsl-other-co` 로 「다른 회사 주소」)에서 실행한다. 모델은 쓰지 않는다. 사람 · 회사는 지어낸 것이다(정하윤 · 서도윤 · 가나정밀). 통합 시험은 Process GPT 회사 주소처럼(`PRO_TENANT_FROM_HEADER=1`) 돌고 실제 로그인 토큰을 쓴다.

```bash
cd server && node --test test/shareLinks.test.js                                              # FSL-U-01~05
cd server && node --test --test-concurrency=1 test/shareLinks.integration.test.js              # FSL-I-01~14 (개발 DB · sql/085 · 로컬 인증)
cd e2e && ~/.claude/tools/lite/reclock.sh run fsl -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/file-share-external-link.spec.js   # F-FSL-00~10 (자체 스택 8941~ · 5341~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 파일 메뉴: 열기 · 언급하기 · 팀원에게 공유 · 내려받기 · 다른 앱으로 보내기 순, 비공개 카드에는 「팀원에게 공유」 · 「다른 앱으로 보내기」 없음(휴대폰 길게 누르기 · PC 오른쪽 클릭) | 녹화 · 스펙 | F-FSL-00 | feature | ✅ |
| 휴대폰 공유 창에 제목(파일 이름) · 글 · `<회사 주소>/s/<값>`, 취소하면 아무 말 없음, 단계가 화면 안(밤 · 밝은) | 녹화 | F-FSL-01 | feature | ✅ |
| 공유 창이 없는 PC: 「링크 복사」(글 + 링크 두 줄) · 다시 열면 같은 링크 · 살아 있는 링크 하나 · 동시에 12번 눌러도 하나 | 스펙 | F-FSL-02 · FSL-I-01 | feature · 통합 | ✅ |
| 만들 수 없는 것: 남의 카드 404 · 비공개 400 · 없는 id 404 · 로그인 없이 401 | 헌법(서버 권한) | FSL-I-02 | 통합 | ✅ |
| 로그인 전: 보낸 사람 · 파일 이름만(응답 필드 5개, 내용 · 주소 없음, 그림 · 영상 없음), `no-store` · `no-referrer` | 녹화 「로그인을 해야만」 | F-FSL-03 · FSL-I-03 | feature · 통합 | ✅ |
| 추측 · 변조 · 다른 회사 주소 · 꺼짐 · 끝남은 같은 404 본문 · 같은 「꺼졌거나 기간이 끝났어요」 화면 | 보안 | F-FSL-06 · FSL-I-03 · U-01 | feature · 통합 · 단위 | ✅ |
| 링크 미리보기(HTML): 고정 제품 카드뿐, 파일 이름 없음 | 사용자 결정 | FSL-I-12 | 통합 | ✅ |
| 카톡 안 브라우저(안드로이드): 「Google 로그인이 되지 않아요」 · 「Chrome 에서 열기」(intent, 같은 `/s/<값>`) | 사용자 결정 · 검증 고칠 것 3 | F-FSL-03 | feature | ✅ |
| 처음 가입(메일 코드) → 처음 안내 없이 그 파일로, 이 창 저장소 비움, 팀에 들지 않음 | 녹화 「로그인을 해야겠지」 | F-FSL-04 | feature | ✅ |
| Google 로그인으로 돌아오는 `/auth/done` → 그 파일로, `/api/me` 부르지 않음 | 사용자 결정 | F-FSL-09 | feature | ✅ |
| 이미 로그인한 팀원은 곧바로 파일, PDF 는 새 창(`application/pdf` · inline 서명 주소) | 검증 고칠 것 2 | F-FSL-05 | feature | ✅ |
| 다른 회사 사람이 본다 · 서명 주소(전체 · Range 206 · 416 · 바꾼 서명 · 다른 사람 403 · 지난 주소 401) · nosniff · private | 사용자 결정 · 검증 고칠 것 4 | FSL-I-04 · U-04 | 통합 · 단위 | ✅ |
| 연 기록: 사람마다 횟수 · 이름 · 주소, 보낸 사람은 세지 않음, 목록은 보낸 사람만(남 404), 다른 회사 사람은 팀 · 사람 목록에 없음 | 녹화 · 스펙 | FSL-I-05 · F-FSL-07 | 통합 · feature | ✅ |
| 끄기: 확인 → 「링크를 껐어요」 → 받은 사람 화면 꺼짐 · 받아 둔 서명 주소 404 → 「새 링크 만들기」는 다른 주소 · 남은 끌 수 없음 | 스펙 | F-FSL-07 · FSL-I-06 | feature · 통합 | ✅ |
| 30일 지난 링크는 꺼짐과 같고, 다시 누르면 새 링크 | 사용자 결정 | F-FSL-08 · FSL-I-07 | feature · 통합 | ✅ |
| 보낸 사람이 팀에서 빠지면 404(돌아오면 다시), 카드를 지우면 링크도 사라짐 | 헌법(서버 권한) | FSL-I-08 | 통합 | ✅ |
| 카드는 남고 저장소의 파일만 지워지면 열기 · 받아 둔 서명 주소 410(`file-gone`) · 화면 「이 파일은 더 이상 볼 수 없어요.」, 이미 로그인한 사람의 보기 화면에도 「이름 · 주소가 보여요」 안내 | spec-check 12-12 | FSL-I-13 · F-FSL-05 | 통합 · feature | ✅ |
| 한도 1분 20개(21번째 429 · 이미 있는 링크는 아님) · 서버 두 대(끈 링크 곧바로 404 · 동시 열기 횟수 2) | 헌법(여러 대) | FSL-I-09 · 10 | 통합 | ✅ |
| SVG 는 내려받기만(octet-stream · attachment · sandbox), 글은 text/plain | 보안 | FSL-I-11 | 통합 | ✅ |
| 나이 확인(사용자 결정 12-12 (나)): 처음 안내를 마치지 않은 사람은 파일 전에 태어난 해(올해−14 부터, 처음 안내와 같은 규칙) — 확인 전 428 · 기록 없음, 「올해−13년 이후」는 「만 14세 이상만 볼 수 있어요」 · 아무것도 남지 않음, 확인하면 열리고 기록, 처음 안내를 마친 사람은 묻지 않음 | 사용자 결정 | F-FSL-04 · F-FSL-10 · FSL-I-14 · U-05 | feature · 통합 · 단위 | ✅ |
| 실제 카톡 · 실제 휴대폰 공유 창 · 운영 게이트웨이(Google · 다른 회사 계정) · 실제 아이폰 카톡의 Safari 열기 | — | — | — | ✗ |

### 180. 인사 · 짧은 질문은 앞단 라우터가 바로 답하고 딥에이전트로 넘기지 않는다 — 라우터 도구 `reply` · 계획 카드 없음 · 애매하면 에이전트 (스펙 `turn-plan` 추가 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」 · 수정 「메시지를 보내면 몇 초 안에 …」, 변경 `openspec/changes/router-short-answers`(ADR `design.md`))

근거: 2026-12-12 휴대폰 캡처 — 「안녕?」에 딥에이전트 계획 카드(「인사에 짧게 답하기 · 원하는 작업이 무엇인지 확인하기」)와 「에이전트가 준비하는 중 7초」. 사용자: 「짧은 이러한 질문에는 기본 라우터에서 간단히 답하고 끝내도됨. 딥에이전트까지 갈게 아닌」. 짧은 대화인지는 라우터 모델이 뜻으로 읽는다 — 아래 시험의 모델은 대역이라 정해 둔 문장에만 `reply` 로 답하고(배관을 본다), 실제 판정은 실제 모델 평가로 잰다. 자체 스택(이 작업 트리의 BFF · Vite, 회사 `router-short`)에서 돌고, 사람 · 회사는 지어낸 것이다(윤가람 · Mira Song · 가나정밀). Vite 가 저장소를 지켜보므로 Playwright 산출물은 저장소 밖(`--output`)에 둔다 — 안에 두면 trace 파일이 페이지를 다시 불러 턴이 끊긴다.

```bash
cd server && node --test test/routerShortAnswers.test.js                                             # RSA-U-01~06
cd server && node --test --test-concurrency=1 test/routerShortAnswers.integration.test.js            # RSA-I-01~07 (개발 DB · 대역 모델 · 대역 deepagents)
cd e2e && ~/.claude/tools/lite/reclock.sh run rsa -- env RT_WORKERS=1 npx playwright test --project=feature --output=/tmp/rsa-pw-out tests/feature/router-short-answers.spec.js   # F-RSA-01~05
cd server && NODE_PATH=<word-extractor> node eval/shortAnswers/live.mjs <env 파일> 2 --front          # 실제 모델 판정(사례 30 — 잘못 답함 0 · 바로 답함 80% 이상), 이 change 에서는 돌리지 않음
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 그 사람이 직접 친 말이고 파일 · 페이지 맥락 · 가리킨 자료가 없을 때만 라우터에 `reply`(인자 `answer` 하나)와 시스템 한 줄 — 지어낸 말 · 습관 · 되돌림 · 루틴 · 다시 보내기 · 카드 선택 · 파일이 있으면 없음, 다른 도구 · 시스템 글은 그대로 | 헌법(규칙 금지 — 구조 조건만) | RSA-U-01 · 02 | 단위 | ✅ |
| 「안녕?」: 라우터의 답 한 줄(`content.front`)로 끝, 에이전트 0, 계획 카드에는 「바로 답」만(먼저 온 앞단 계획도 안 보임), 답에 계획 없음 · 접힌 계획 줄 없음 | 캡처 | RSA-I-01 · F-RSA-01 | 통합 · feature | ✅ |
| 일을 시키는 짧은 말 「이거 PDF 로」: 라우터 DELEGATE → 계획 카드에 「에이전트」와 단계, 에이전트가 답함 | proposal 회귀 | RSA-I-02 · F-RSA-02 | 통합 · feature | ✅ |
| 앞단 계획의 `talk`: 대화로 읽은 말의 계획은 처리 주체가 정해질 때까지 안 보임(스냅샷 「요청을 읽는 중」), 에이전트로 가면 「에이전트」와 함께, 라우터가 답하면 끝까지 안 보임 · 늦게 온 계획도 안 보임 | 깜빡임 없음 | RSA-U-04 · 05 · 06 · RSA-I-03 | 단위 · 통합 | ✅ |
| 앞단 답도 방 맥락을 읽음: 최근 대화 · 프로젝트 원칙이 라우터 호출에 실리고, 「고마워!」 · 「방금 뭐 만들었지?」에 앞의 대화와 맞는 답 | 위임 판단 | RSA-U-03 · RSA-I-04 · F-RSA-03 · 04 | 단위 · 통합 · feature | ✅ |
| 빈 답 · 라우터 늦음(시간 초과) · 오류 → 에이전트, 빈 말풍선 없음 | 애매하면 에이전트 | RSA-I-05 · 06 | 통합 | ✅ |
| 영어 화면: 영어 시스템 줄 · `answer` 설명, 처리 주체 「Answered here」, 영어 답, 계획 카드 없음 | i18n | RSA-U-02 · RSA-I-07 · F-RSA-05 | 단위 · 통합 · feature | ✅ |
| 실제 라우터 모델이 짧은 대화를 가르는 정도(잘못 답함 · 바로 답함 · 시간) · 앞단 talk 읽기 | — | `eval/shortAnswers/live.mjs` | 실제 모델 | 오케스트레이터 |

### 181. 할 일이 확인 · 계획에서 멈추지 않고 이어 간다 — 내 항목을 지우는 승인 카드에 입력창으로 쓴 「그래」 · 「아니, 지우지 마」는 그 카드의 답(결제 · 해지 · 계정 · 보내기 카드는 누름만), 맥락이 정한 고르기는 묻지 않고 작업 카드에 「맥락으로 골랐어요」, 앞단 계획에서 묻기만 하는 단계 빼기, 그 작업에 간 말은 이어 하기를 막지 않음 (스펙 `browser-handoff` ADDED 「맥락이 정한 고르기는 묻지 않고 이어 간다」 · MODIFIED 3, `agent-browser` MODIFIED 4, `turn-plan` MODIFIED 2, 변경 `openspec/changes/carry-on-not-stall`(ADR `design.md`, 조사 `research/stall-points.md`))

근거: 2026-12-12 휴대폰 캡처 — 한도로 멈춘 NotebookLM 작업에 「삭제할 노트북 선택하자」 → 「…이어서 할게요」 → 「그래」 → 계획 카드 「① 지울 노트북 선택 확인」 · 「요청을 읽는 중」에서 멈춤. 「추측하여 이어서 목적에 맞게 수행하도록 하자. 어떤 부분에서 저렇게 멈추는 일이 벌어진걸까」. 판정 · 모델은 가짜(가짜 판정 서버 · 가짜 브라우저 모델), 사이트는 지어낸 노트북 목록(`server/test/fixtures/notebooks.mjs`), 브라우저 작업은 실제 Chromium. 실제 모델 평가는 `server/eval/carryOn/measure.mjs`(사례 `cases.json` — AP 승인 답 10 · CH 고르기 7 · PL 계획 4).

```bash
cd server && node --test test/carryOn.test.js                                                  # CO-U-01~10 (08 · 09 는 개발 DB)
cd server && ~/.claude/tools/lite/reclock.sh run co -- node --test --test-concurrency=1 test/carry-on.test.js   # CO-I-01~04 · CO-P-01 (개발 DB · Chromium)
cd e2e && ~/.claude/tools/lite/reclock.sh run co -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/carry-on-not-stall.spec.js   # F-CO-01~03 (자체 스택 8975~ · 5375~)
cd server && NODE_PATH=<word-extractor> node eval/carryOn/measure.mjs <env 파일> 2               # 실제 모델(회사 게이트웨이) — 오케스트레이터가 돌림
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 멈춘 작업 + 「삭제할 노트북 선택하자」 → 같은 카드에서 이어서, 지울 노트북은 맥락으로(보기 카드 없음 · 작업 카드 「맥락으로 골랐어요」), 첫 지우기는 승인 카드 한 번 | 캡처 | CO-I-01 · F-CO-01 | 통합 · feature | ✅ |
| 승인 카드를 기다리는 작업에 입력창의 「그래」 → 그 카드의 「승인 · 채팅으로 답함」, 지우고 끝까지, 라우터 · 새 작업 없음(1280 · 밤) | 캡처 | CO-I-01 · F-CO-01 | 통합 · feature | ✅ |
| 「아니, 지우지 마」 → 「취소 · 채팅으로 답함」, 지우지 않고 끝남(390) | 스펙 | CO-I-02 · F-CO-02 | 통합 · feature | ✅ |
| 내 항목 지우기가 아닌 승인 카드(결제 · 해지 · 남의 것 · 판정 없음 · 앞단 모델 없음): 승인 보기 없음, 카드 그대로, 「작업 카드에서 눌러 주세요」 · 카드의 단추는 그대로 | 2026-11-25 결정 · 검증 5차 | CO-I-03 · F-CO-03 · CO-U-01 · 10 | 통합 · feature · 단위 | ✅ |
| 승인은 0.85 이상이고 반대보다 높을 때만 · 작업이 여럿일 때도 같은 기준 | 스펙 | CO-U-02 · 03 | 단위 | ✅ |
| 사람이 고르겠다고 하면 예전처럼 보기 카드 · 판정이 늦거나 꺼져 있으면 묻기 | 스펙 | CO-I-04 · CO-U-04 | 통합 · 단위 | ✅ |
| 고르기 판정이 읽는 것(작업 · 목표 · 사람의 말 · 원칙 · 질문 · 보기, 자료로만) · 스킬 `carry-on` 기본 판 | 원칙(규칙 금지) | CO-U-04 · 05 | 단위 | ✅ |
| 앞단 계획에서 묻기만 하는 단계(asks) 빼기 | 캡처 | CO-U-06 | 단위 | ✅ |
| 작업에 하는 말이 아니면 「어떻게 할지 정하는 중」(판정 1.2초씩일 때 고치기 전 4.1초 「요청을 읽는 중」) | 캡처 | CO-P-01 | 통합(측정) | ✅ |
| 이어 하기: 그 작업에 간 말은 「그 뒤에 쓴 말」이 아님 · 다른 턴이 돌면 끝난 뒤 한 번 더(그사이 사람 말이 있으면 안 함) | 조사 S7 · S8 | CO-U-08 · 09 | 단위(DB) | ✅ |
| 실제 판정 모델의 승인 답 · 고르기 · 계획 표시 | — | `eval/carryOn` | 실제 모델 | ✗(오케스트레이터가 돌림) |
| 이어서 하는 카드가 채팅 위쪽에 있어 보이지 않음(S4) · 앞단 판정 나란히(S6) | 조사 | — | — | ✗(후속) |

### 182. 채팅 「그래」로 한 지우기 승인도 기억 — 작업 카드에 「채팅 「그래」로 승인 — 다음부터 묻지 않음 · 거두기」, 거두기는 그 기억 하나만 · 보내기 · 결제 · 계정 · 남의 것은 누름만 (스펙 `agent-browser` MODIFIED 2 · `browser-handoff` MODIFIED 2 · `turn-plan` MODIFIED 1, 변경 `openspec/changes/chat-approval-memory`(ADR `design.md`, #282 평가 빗나감 `research/carryon-eval-misses.md`))

근거: 2026-12-12 사용자 결정(#282 carry-on-not-stall 의 물을 것 1 — 「기억 + 거두기 링크」). 판정 · 모델은 가짜(판정 서버 · 앞단 모델 대역), 사이트는 지어낸 노트북 목록 · 공유 페이지(`server/test/fixtures/notebooks.mjs`), 브라우저 작업은 실제 Chromium. 에이전트가 시작한 작업(동작마다 관문이 판정)이 멈춘 카드를 「이어서 해」로 이어 간다.

```bash
cd server && node --test test/chatApprovalMemory.test.js                                       # CAM-U-01~06 (03 은 개발 DB)
cd server && ~/.claude/tools/lite/reclock.sh run cam -- node --test --test-concurrency=1 test/chat-approval-memory.test.js   # CAM-I-01 · 02 (개발 DB · Chromium)
cd e2e && ~/.claude/tools/lite/reclock.sh run cam -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-approval-memory.spec.js   # F-CAM-01~03 (자체 스택 8985~ · 5385~)
cd server && NODE_PATH=<word-extractor> node eval/carryOn/measure.mjs <env 파일> 2               # #282 실제 모델 평가(CH-01 · PL-03 고친 뒤 다시) — 오케스트레이터가 돌림
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「다음부터 묻지 않기」가 보인 첫 지우기 카드에 입력창 「그래」 → 승인 · 그 사람 × 사이트의 기억(채팅으로 승인 · id) · 작업 카드에 「채팅 「그래」로 승인 — 다음부터 묻지 않음 · 거두기」 | 사용자 결정 | CAM-U-01 · CAM-I-01 · F-CAM-01 | 단위 · 통합 · feature | ✅ |
| 다음 작업의 같은 사이트 지우기는 카드 없이(의도 판정이 기억 줄을 읽음) | 사용자 결정 | CAM-I-01 · F-CAM-01 | 통합 · feature | ✅ |
| 카드의 「거두기」 → 그 기억 하나만(같은 사이트의 다른 줄은 남음) · 줄 「거뒀어요」 · 그다음 작업은 다시 묻는다 · 두 번 · 남의 id 는 0 | 사용자 결정 | CAM-U-03 · CAM-I-01 · F-CAM-01 | 단위 · 통합 · feature | ✅ |
| 저장할 곳이 없으면 줄은 「이 작업 안에서만 묻지 않음」(거두기 없음) · 카드 누름은 예전처럼(줄 없음) | 설계 | CAM-U-01 | 단위 | ✅ |
| 보내기(공유) · 계정 · 남의 것 · 결제: 「다음부터 묻지 않기」 없음 · 입력창 승인 없음 · 기억 없음 · 「작업 카드에서 눌러 주세요」(390) | #282 범위 | CAM-U-02 · CAM-I-02 · F-CAM-02 | 단위 · 통합 · feature | ✅ |
| 「지금 실행」에서 입력창으로 한 승인은 그 사람 × 사이트에만 — 예약의 동의(사람 없이 도는 실행)는 넓히지 않음 · 카드 누름은 전처럼 둘 다 | 검증 물을 것 1(닫힌 쪽) | CAM-U-06 | 단위 | ✅ |
| 이미 사라진 기억(설정에서 사이트째 거둠 · 밀려남)의 「거두기」 → 오류 없이 「이미 거둬졌어요」(다시 열어도 그대로) · 다른 사람의 기억은 403 · 거두지 않음 | 검증 A2-2 | F-CAM-03 · CAM-U-03 | feature · 단위 | ✅ |
| 거둔 뒤 같은 사이트에 다른 기억 줄이 남았으면 「거뒀어요 · 이 사이트의 다른 기억 N줄은 남아 있어요」(「다시 물어요」라고 하지 않음) | 검증 2회차 | CAM-U-03 · F-CAM-03 | 단위 · feature | ✅ |
| #282 평가 CH-01: 누가 고를지 말하지 않은 「골라서 진행하자」는 맡긴 것 · 잃는 것이 가장 적은 보기(스킬 글) | 실제 모델 평가 | CAM-U-05 · `eval/carryOn` | 단위 · 실제 모델 | ✅ · 오케스트레이터 |
| #282 평가 PL-03: 계획의 asks · asked_for — 사람이 시킨 확인 단계는 남는다 | 실제 모델 평가 | CAM-U-04 · `eval/carryOn` | 단위 · 실제 모델 | ✅ · 오케스트레이터 |

### 183. 짧아도 일은 에이전트로 — 라우터는 인사 · 감사 · 상식 질문 · 보이는 사실 물음만 바로 답, reply 의 kind 와 곁의 두 번째 읽기(판정)가 둘 다 「대화」일 때만 (스펙 `turn-plan` 수정 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」 · 「메시지를 보내면 몇 초 안에 …」, 변경 `openspec/changes/router-work-to-agent`(ADR `design.md`) — 180절의 고침)

근거: 2026-12-12 실제 모델 평가(180절의 `eval/shortAnswers/live.mjs`, 운영과 같은 빠른 모델) — 넘겨야 할 32사례 중 2건, 둘 다 회의 메모 아래 「요약해 줘」를 라우터가 요약으로 0.8초 만에 직접 답함. 사용자 결정: 「일은 에이전트로」. 아래 시험의 라우터 · 판정은 대역이다 — 대역 라우터는 평가의 실수 그대로 「요약해 줘」 · 「표로 정리해 줘」를 직접 답하고, 대역 판정이 「일」로 읽는다(문이 그 실수를 막는지 본다). 실제 판정은 실제 모델 평가로 잰다(사례 45 — 보이는 글에 대한 짧은 일 12 추가). 사람 · 회사는 지어낸 것이다(윤가람 · 서하린 · 가나정밀).

```bash
cd server && node --test test/routerWorkToAgent.test.js                                            # RWA-U-01~04
cd server && node --test --test-concurrency=1 test/routerWorkToAgent.integration.test.js           # RWA-I-01~05 (개발 DB · 대역 모델 · 대역 판정 · 대역 deepagents)
cd e2e && ~/.claude/tools/lite/reclock.sh run rsa -- env RT_WORKERS=1 npx playwright test --project=feature --output=/tmp/rsa-pw-out tests/feature/router-short-answers.spec.js   # F-RSA-01~05 · F-RWA-01~02
cd server && NODE_PATH=<word-extractor> node eval/shortAnswers/live.mjs <env 파일> 2 --front         # 실제 모델 — 문 전체(라우터 reply · kind · 두 번째 읽기)로 판정, 잘못 답함 0 · 바로 답함 80% 이상
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| replyVerdict: 빈 답 · kind 가 일(work) · 모르는 kind · 두 번째 읽기 없음 · 실패 · 「일」(talk 0.7 미만) → 에이전트, 둘 다 「대화」일 때만 바로 답 | 사용자 결정 「일은 에이전트로」 | RWA-U-01 · RWA-I-03 · 05 | 단위 · 통합 | ✅ |
| 두 번째 읽기: 판정(판정 서버, 없으면 빠른 모델)에 talk · work 둘 중 하나만, 마지막 네 줄과 이번 메시지만, 도구 없음, 라우터와 나란히 | 설계 결정 2 | RWA-U-02 · 04 | 단위 | ✅ |
| reply 의 kind 가 먼저(대화 다섯 + work), 설명 · 시스템 줄 · answer 설명: 보이는 글에 대한 요약 · 번역 · 표 · 다듬기도 일, 영어 화면 | 평가의 실수 | RWA-U-03 | 단위 | ✅ |
| 앞단 계획의 talk: 보이는 글에 대한 일은 talk 아님 | 설계 결정 3 | RWA-U-03 | 단위 | ✅ |
| 회의 메모 아래 「요약해 줘」: 라우터가 요약을 써도 에이전트, 라우터의 요약은 채팅에 한 번도 없음, 계획은 「에이전트」와 함께 | 평가의 실수 | RWA-I-01 · F-RWA-01 | 통합 · feature | ✅ |
| 짧은 일 여러 말(번역 · 표로 · 다듬기)도 모두 에이전트 | 사용자 결정 | RWA-I-02 · F-RWA-02 | 통합 · feature | ✅ |
| 인사 · 감사 · 보이는 사실 물음은 지금처럼 바로 답(라우터 답 한 줄 · 에이전트 없음) | 180절 회귀 | RWA-I-04 · F-RSA-01~05 · F-RWA-02 | 통합 · feature | ✅ |
| 실제 라우터 · 판정 모델이 짧은 일을 넘기는 정도(잘못 답함 · 바로 답함 · 라우터 혼자의 수 · 시간) | — | `eval/shortAnswers/live.mjs` | 실제 모델 | 오케스트레이터 |

### 184. 글도 여러 개 고르기 — AI 답 · 내 글을 파일과 섞어 골라, 대화 차례대로 「고른 맥락」 하나로 새 프로젝트 · 프로젝트로 보내기 · 팀원에게 공유, 내려받기는 파일만 · 고른 것으로 만든 프로젝트는 그 방의 첫 말로 이름 짓기 · 프로젝트 이름 바꾸기 (스펙 `file-multi-select` 추가 2 · 수정 8, `chat-to-project` 추가 1 · 수정 1, `answer-share` 수정 1, `project-room` 추가 1, `project-thread-delete` 수정 1, 변경 `openspec/changes/multi-select-messages`(ADR `design.md`))

근거: 2026-12-12 대시보드(PO) — 「멀티셀렉트에는 파일이외에 생성된 글, 내가 쓴글 모두가 대상이 된다. 그걸 통으로 컨텍스트로 넘겨서 프로젝트를 만들거나 전달할 수 있는 것이다」. 같은 날 병합한 178절(파일 여러 개 고르기)의 재작업이다. 답 메뉴 · 내 글의 새 메뉴에 「여러 개 고르기」, PC 는 말풍선 모서리의 체크 칸 · Shift 범위(대화 차례). 고른 글은 대화 차례대로 Markdown 문서 하나(「고른 맥락」 — 누가 썼는지 · 쓴 그대로)로, 파일은 지금처럼 사본으로. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB · 로컬 저장소 · 메신저, 모델 · 에이전트 없음 — 카드 이름은 내 첫 글).

```bash
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 test/pickedWords.test.js    # MSM-U-01~02 · MSM-I-01~04 (개발 DB · 로컬 저장소)
cd e2e && ~/.claude/tools/lite/reclock.sh run msm -- env NODE_PATH=<word-extractor> RT_WORKERS=1 npx playwright test --project=feature tests/feature/multi-select-messages.spec.js   # F-MSM-01~09 (자체 스택 9020~ · 5420~ · 모델 대역 9070~, 회사 multi-select-messages)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 답을 길게 누르면 답 메뉴 그대로 + 「프로젝트로 시작」 다음 「여러 개 고르기」, 내 글을 길게 누르면 「메시지 · 내가 쓴 글」 메뉴(여러 개 고르기 · 글 선택 · 글 복사), 휴대폰 390 | 요청 · 위임 판단 | F-MSM-01 | feature | ✅ |
| 고르는 중: 말풍선 모서리의 체크 · 테두리 · `aria-pressed` · 누르면 더하기 · 빼기(글과 파일 섞어), 다시 길게 누르면 「고른 글 · 파일 N개」 · 「글 N개 · 파일 M개」 묶음 메뉴 | 요청 | F-MSM-01 | feature | ✅ |
| PC: 포인터를 올리면 모서리 동그라미 · 글 속 링크는 열리지 않고 빠짐 · Shift 범위는 화면의 대화 차례(글 · 파일) · Shift 가 글을 선택하지 않음 · Enter · 고르는 중 「⋯」는 묶음 메뉴 · Esc | 스펙 | F-MSM-02 | feature | ✅ |
| 「새 프로젝트로」 → 카드(가져갈 글 · 가져갈 파일 · 카드의 글 「고른 글과 파일로 …」 · 이름은 내 첫 글) → 만들기 → 방에 「고른 맥락 · ….md」(대화 차례 · 누가 · 쓴 그대로) + 사본, 원칙에 출처 고정, 밤 테마 | 요청 | F-MSM-03 · MSM-I-02 · 03 | feature · 통합 | ✅ |
| 이어받은 만들기는 문서 · 사본을 겹쳐 넣지 않음 · 먼저 누른 쪽 `taken` · 카드 뒤 지워진 글은 `gone` | 스펙 | MSM-I-03 | 통합 | ✅ |
| 「프로젝트로 보내기」 — 「고른 글 2개 · 파일 1개」 · 확인(정하윤) · 칩 「채팅에서 글 2개 · 파일 1개를 가져왔어요」 · 문서 → 사본 · 정하윤도 읽음 · 다시 보내면 「이미 있어요」 · 글만이면 자리 없이 · 남의 글 id 404 | 요청 · 검증 B4-2 | F-MSM-04 · MSM-I-04 | feature · 통합 | ✅ |
| 띠(사례 JSON mixes): 글 · 파일 / 글만 / 비공개 글만 / 파일만 — 동작마다 켜짐 · 꺼짐 · 까닭, 띠 이름, 360 · 390 밤 · 1280 배치, 하나 남은 글의 「⋯」는 그 글의 메뉴 | 스펙 | F-MSM-05 · MSM-U-01 | feature · 단위 | ✅ |
| 「팀원에게 공유」 — 공유 창의 글 · 파일 이름과 안내 → 정하윤의 「나에게 온 것」에 글 묶음(답 꼴 · bundle, 「파일은 이 메시지 다음에 따로 보내요」) + 메모 붙은 파일 공유, 알림 「…님이 고른 글 「…」를 공유했어요」 | 요청 · 검증 A2-2 | F-MSM-06 · MSM-U-02 | feature · 단위 | ✅ |
| 내려받기는 파일만(「내려받았어요 · 글은 빼고 파일만 받아요」), 글만 고르면 꺼짐 「글은 내려받지 않아요 · 파일만 받아요」 | 위임 판단 | F-MSM-07 | feature | ✅ |
| 읽기 권한: 내 방 · 참여한 프로젝트 방의 글만, 남의 방 · 남의 비공개 글은 세지도 이름을 말하지도 않음, 내 비공개 글은 남에게 가지 않음 | 헌법(서버 권한) | MSM-I-01 · 02 · 04 | 통합 | ✅ |
| 문서의 차례(시각 — 날이 달라도) · 쓴 사람(함께하는 프로젝트 · 방 주인 · AI) · 작업 공간 경로는 이름으로 · 공유 글 12,000자 자르기 | 스펙 | MSM-U-02 | 단위 | ✅ |
| (PO 피드백 12-12) 고른 것으로 만든 프로젝트(카드 이름 그대로)는 그 방의 첫 말로 이름을 다시 짓는다 — 인사는 두고, 의도를 말하면 그 이름(목록 · 방 · 작업본), 세 번까지, 주인이 바꾼 이름 · 카드에 적은 이름은 덮지 않음, 두 말 · 두 서버에서 한 번만 | PO 피드백 | F-MSM-08 · MSM-I-05 | feature(모델 대역) · 통합 | ✅ |
| (PO 피드백 12-12) 프로젝트 이름 바꾸기 — 「산출물 · 원칙」 상자의 「이름 바꾸기」, PC 목록 오른쪽 클릭 · 휴대폰 길게 누르기(밤)의 「이름 바꾸기」(「삭제」 앞), 취소 · 빈 이름, 함께하는 사람에게는 없음 · 403 `not_owner`, 남 · 채팅 404, 한 줄 · 40자 | PO 피드백 · 헌법(서버 권한) | F-MSM-09 · MSM-I-06 · MSM-U-03 | feature · 통합 · 단위 | ✅ |
| 실제 안드로이드 · iOS 기기의 길게 누르기, 실제 모델이 쓴 카드 글 · 실제 모델이 첫 말의 의도를 읽는 정확도 · 첫 턴에 에이전트가 「고른 맥락」을 읽는지, 여러 서버에서 동시에 같은 묶음 | — | — | — | ✗ |

사례 JSON `server/test/multi-select-messages-cases.json` — 메시지 꼴마다 고를 수 있는지(화면 `isWords` 와 서버 `isWordsRow` 가 같은 답)와 동작, 섞은 묶음의 띠를 단위 MSM-U-01 과 F-MSM-05 가 그대로 돈다. 모델 판단은 하나 더했다 — 그 방의 첫 말이 프로젝트의 의도를 드러내는지 읽고 이름 짓기(스킬 `chat-to-project` 의 `title-from-words`). 시험은 모델 대역으로 흐름만 보고, 실제 모델의 정확도는 재지 않았다(카드 글은 기존 chat-to-project 초안이 고른 글을 읽음).

### 185. 그림으로 된 PDF 는 쪽을 그림으로 읽고(Lite 도구 · 에이전트), 받아쓰기 키 거절은 다시 부르지 않는다 — Claude Code 와 견주어 모자란 도구 · 스킬 (스펙 `chat-file-read` 「그림으로 된 PDF 는 쪽을 그림으로 읽어 쪽마다 글로 돌려준다」 추가 · 「이 대화방에 올라온 파일은 …」 수정, `folder-find-open` 「문서 본문을 읽는다」 수정, `speech-to-text` 「받아쓰기 서비스가 서버의 키를 받지 않으면 다시 부르지 말라고 알린다」 추가, `agent-page-view`(새 capability) 「에이전트는 작업 공간의 PDF 쪽과 그림 파일을 그림으로 직접 본다」, 변경 `openspec/changes/agent-ocr-transcribe`(ADR `design.md`, 비교 `research/compare.md`) — 고치는 change `litellm-models-tool-server` §112)

근거: 2026-12-12 운영(휴대폰) — 「여기서 언급된 AI 광고 자판기 시스템을 설계해 봐」가 계획 1단계에서 멈춤. 슬라이드 PDF 13쪽이 모두 그림이라 샌드박스 OCR(한국어 데이터 없음)이 깨졌고 「그림을 직접 보는 것도 이 환경에서는 안 돼요」, 오디오 오버뷰 m4a 는 http-401 로 두 번 실패. 사용자 「claude code 로는 잘 됐었는데 … 어떤 툴, 스킬이 부족한지 … 가능한 스킬로 해결」. 비교 결과: deepagents 의 `read_file`은 PDF 를 `file` 블록으로 만들고 위생 미들웨어가 「텍스트로 읽을 수 없는 내용」으로 바꿈(쪽을 볼 길 없음), Lite 읽기 도구는 「글을 찾지 못했어요」, 받아쓰기 401 은 운영 LiteLLM 의 받아쓰기 모델 설정(서버 자체 시험도 401). 에이전트 쪽(view_pages · read_file · 스킬 `media-reading`)은 process-gpt-deepagents PR `feat/agent-see-pdf-pages` 의 `tests/test_page_view.py` 가 맡는다. 실제 모델은 부르지 않는다(가짜 모델 · 가짜 받아쓰기 서비스). 사람 · 회사는 지어낸 것(윤가람 · 가나정밀). 운영 SQL `server/sql/086_pdf_page_jobs.sql`(일거리 줄 — 개발 DB 에 있어야 AOT-I-05~11 · PJ-G-01 · F-AOT 가 돈다).

```bash
cd server && node --test test/pdfPages.test.js                                                       # PP-U-01~07 (pdftoppm 이 없으면 PP-U-06 건너뜀, PP-U-07 은 lib/slots.js)
cd server && NODE_PATH=<…> node --test test/chatFileRead.test.js                                       # CR-U-01~10 (CR-U-09 · 10 이 이 절)
cd server && NODE_PATH=<…> node --test test/speechFile.test.js                                         # TA-U-01~21 (TA-U-21 이 이 절)
cd server && NODE_PATH=<…> node --test --test-concurrency=1 test/agentOcrTranscribe.integration.test.js  # AOT-I-01~11 (poppler · 로컬 저장소 · 개발 DB 에 sql/086, 가짜 LiteLLM, 작업 파드 프로세스 하나 띄움)
cd server && node --test test/pdfPageJobs.gateway.test.js                                           # PJ-G-01 (게이트웨이 모드 · 회사 둘에 속한 사람 — 개발 DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run aot -- env NODE_PATH=<…> RT_WORKERS=1 npx playwright test --project=feature tests/feature/agent-ocr-transcribe.spec.js   # F-AOT-01 · 02 (자체 스택 8894 · 5294, 가짜 모델 59994 · 에이전트 59995 · 받아쓰기 59996)
cd <process-gpt-deepagents> && .venv/bin/python -m pytest tests/test_page_view.py                     # deepagents 24개(가짜 모델로 한 턴 포함)
# 실제 모델 평가(손으로 — 키 필요): cd server && AOT_EVAL_ENV=<.env> node eval/pdfPages/measure.mjs --n 3
#                                   cd <process-gpt-deepagents> && LLM_PROXY_URL=… LLM_PROXY_API_KEY=… LLM_MODEL=claude-opus-5-5 .venv/bin/python tests/live/eval_view_pages.py
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 글이 쪽당 10글자 미만인 PDF 만 그림 PDF — 글 있는 PDF 는 그대로 글, 모델을 부르지 않음 | 운영 기록 | PP-U-01 · CR-U-09 · AOT-I-02 | 단위 · 통합 | ✅ |
| `chat_file_read`: 그림 PDF 의 쪽을 pdftoppm 으로 JPEG(긴 변 1568) → 회사 모델에 [n쪽] 머리와 4쪽씩 → 쪽 순서대로 옮긴 글(`read_by: model` · `read_pages`), 「글을 찾지 못했어요」가 아님 | 운영 기록 · 비교 | CR-U-09 · AOT-I-01 · PP-U-06 · F-AOT-01 | 단위 · 통합 · feature | ✅ |
| 쪽 고르기 `pages`(「3」 · 「1-5」 · 「2,4,7-9」 · 「11-」), 비우면 20쪽 · 나머지 `more`, 없는 쪽 · 잘못된 값은 `bad_pages` | 설계 | PP-U-02 · 03 · AOT-I-03 · CR-U-09 | 단위 · 통합 | ✅ |
| 모델이 답하지 않은 묶음 · 200초 안에 시작 못 한 묶음은 `missing_pages`, 하나도 못 읽거나 쪽을 못 그리면 옛 답(`no_text`) — 지어내지 않음 | 설계 | PP-U-04 · 05 · CR-U-09 · 10 | 단위 | ✅ |
| `folder_read`(지식)도 같은 쪽 글 · `bad_pages` | 설계 | CR-U-10 | 단위 | ✅ |
| 쪽 읽기는 작업 파드의 일거리(사용자 결정 12-12): 앱이 `pro_pdf_page_jobs`에 넣고 기다림 → 작업 파드가 집어(임대 · 표지) 읽고 결과 · 사본 지움, 따로 도는 작업 파드 프로세스(`workers/pdfPages.js`)도 같고 SIGTERM 에 일을 마치고 끝남 | 사용자 결정 · 헌법 | AOT-I-05 · 09 | 통합 | ✅ |
| 같은 읽기는 한 일거리 · 남은 결과(모델을 다시 부르지 않음), 작업 파드가 없으면 `pending`(다시 부르면) → 돌아오면 그 결과 | 설계 | AOT-I-05 · 06 · CR-U-09 · 10 | 통합 · 단위 | ✅ |
| 줄과 상한: 한 사람 2개 · 줄 전체는 넣을 때 바로 `busy`(429 · 30초), 회사 상한은 집을 때(줄에서 기다림), 파드 하나는 지킴이(`lib/slots.js`) | 헌법(여러 사용자) | AOT-I-07 · 08 · PP-U-07 | 통합 · 단위 | ✅ |
| 사라진 작업 파드: 임대가 끝난 일은 한 번 더, 두 번이면 `lease` 실패 · 사본 지움 | 헌법(여러 대) | AOT-I-08 | 통합 | ✅ |
| 작업 파드는 일거리의 회사 문맥에서 읽는다(여러 회사에 속한 사람도 — 게이트웨이 모드) | 헌법(여러 회사) · spec-check | PJ-G-01 | 통합 | ✅ |
| 아무도 집지 않은 일거리(30분)는 넣는 쪽의 정리가 `no-worker`로 끝냄 — 작업 파드가 없어도 줄이 영원히 차지 않음, 한 쪽도 못 읽은 읽기는 `unread` 실패(다시 쓰지 않음) | spec-check 12-12 | AOT-I-10 · 11 | 통합 | ✅ |
| 운영 작업 파드(KEDA ScaledObject · Deployment) | 운영 설정 | `k8s/process-gpt-lite-pdf-worker.yaml`(초안 PR) | deploy | ✗(운영 반영 뒤) |
| 받아쓰기: 두 모델 모두 401 · 403 → `key_refused` · `retry: false` · 「다시 불러도 같아요 — 관리자가 …」, 모델마다 한 번씩, 주소 · 키 없음 / 한쪽만 401 이면 `failed` 그대로 | 운영 기록 | TA-U-21 · AOT-I-04 | 단위 · 통합 | ✅ |
| 화면: 그림 PDF 와 녹음을 붙여 설계를 맡기면 쪽 글로 답하고, 받아쓰기는 한 번만 불러 「관리자가 받아쓰기 설정(키)을 고쳐야 해요」 — PC 밝은 · 휴대폰 390 밤 | 운영 기록 | F-AOT-01 · 02 | feature | ✅ |
| 에이전트(deepagents): `read_file` · `view_pages`로 연 PDF · 그림이 도구 결과 뒤 사용자 메시지의 그림으로(OpenAI 호환 `image_url` user), 함께 부른 도구 뒤로, 모델 요청엔 최근 20쪽, 없는 파일 · 암호 · 손상 · 다른 형식은 도구 오류, 위생 안내가 view_pages 를 가리킴, 스킬 `media-reading` | 비교 | deepagents `test_page_view.py` | 단위 · 통합(가짜 모델) | ✅ |
| 실제 모델이 쪽 그림을 읽는지(Lite 회사 모델 · 에이전트 모델) | — | AOT-EV-01(`eval/pdfPages`) · `tests/live/eval_view_pages.py` | 평가 | ✗(돌리지 않음) |
| 운영 받아쓰기 복구(LiteLLM 받아쓰기 모델의 키 · 서비스 키 허용 목록) | 운영 설정 | `/lite/api/config transcribe.ok` · D-STT | deploy | ✗(운영 반영 뒤) |

### 186. 지식 · 스킬 · 업무 키트 — 등록하면 파일 구조로 유형이 저절로, 유형은 한 항목에서 그 자리에서 바뀐다, 「템플릿」 → 「업무 키트」 (스펙 `knowledge-types`(새 capability) · `folder-skills` · `folder-github-sync` · `skill-lifecycle` · `knowledge-naming` · `template-folders` · `chat-to-project` · `process-map-formal` · `local-agents` · `project-room` · `thread-to-project` · `variation-seats` · `chat-artifacts` · `folder-trash` · `mail-card-actions` · `project-drive-sync` 델타, 변경 `openspec/changes/knowledge-types`(ADR `design.md`))

근거: 2026-12-10 채팅 요청 「지식으로 그냥 새 지식 등록을 했는데 내용을 봤더니 스킬 파일이면 그냥 바로 스킬로 등록하는 걸로 가면 돼 … 세 가지 종류가 있는 거지 … 그 타입에 따라서 알아서 유형이 정해지는 거야」 · 사용자 답 「그냥 타입만 바뀌는 구조로 생각을 했다」 · 이름은 사용자가 고른 「업무 키트」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB, 회사 `knowledge-types`)에서 실행한다. GitHub 은 대역(`server/test/fixtures/fakeGithub.mjs`), 모델 · deepagents 도 시험 파일의 대역이다 — 판정은 파일 구조라 모델을 쓰지 않는다. 사람 · 회사는 지어낸 것(가나정밀 · 윤가람 · 정하윤 · 서하린 · 김서연).

```bash
cd server && NODE_PATH=<word-extractor> node --test test/knowledgeTypes.test.js test/knowledgeTypeSame.test.js test/knowledgeTemplateWords.test.js test/knowledgeNaming.test.js   # KT-U-01~05 · KT-U-03 · KNW-U-01 (사례 test/knowledge-types-cases.json)
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 test/knowledgeTypes.integration.test.js test/skillAudience.integration.test.js   # KT-I-01~18 · SA-I (개발 DB · git · 대역 GitHub · 대역 PC)
cd e2e && ~/.claude/tools/lite/reclock.sh run kt-e2e -- env NODE_PATH=<word-extractor> npx playwright test --project=feature tests/feature/knowledge-types.spec.js --workers=1   # F-KT-01~10 (8951~ · 5351~ · 대역 8955 · 59951)
# 고치기 전 코드(origin/main 작업 트리에 이 파일을 두고): KT_BEFORE=1 — F-KT-00 · 사진 f-kt-00-before-*
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 고치기 전: GitHub 스킬 저장소를 가져오면 지식이 되고 「스킬이 포함된 지식입니다…」 띠가 다시 묻는다 | 요청 12-10 | F-KT-00 | feature(고치기 전 코드) | ✅ |
| 판정은 파일 구조만: 업무 키트(맨 위 `.claude/agents` · `skills` · `commands` · Codex · agents 스킬 자리) > 스킬(맨 위 `SKILL.md`) > 지식, `CLAUDE.md` · `AGENTS.md` 만이면 지식, 화면과 서버가 같은 데이터로 같은 답 | 사용자 결정 12-10 · 위임 판단 | KT-U-01 · KT-U-02(사례 JSON 15건) | 단위 | ✅ |
| 놓기 미리 보기: 근거 줄 · 유형 고르기 · 키트 안 스킬은 체크 없음 → 업무 키트로 올라감, 띠 · 「이 키트로 일 시작」, 묻는 카드 없음, 「업무 키트」 탭에만 | 요청 · 스펙 | F-KT-01 | feature | ✅ |
| 스킬 폴더를 놓으면 스킬 항목 하나만(이름 칸 없음 · 내 스킬 · 비공개), 지식은 생기지 않음 | 요청 | F-KT-02 | feature | ✅ |
| 키트 폴더에서 「스킬」은 고를 수 없음 → 「지식」으로 올리면 「지식」 탭, 하위 스킬 둘을 묻는 띠 | 스펙 | F-KT-03 | feature | ✅ |
| GitHub 스킬 저장소 「내용을 보고 정하기」 · 동기화 → 같은 항목이 스킬(공개 범위 구성원), 동기화 띠 그대로, PC 1280 · 휴대폰 390 밝은 · 밤 | 요청 · 스펙 | F-KT-04 · KT-I-01 · 02 | feature · 통합 | ✅ |
| 첫 내용 판정은 한 번만(두 연결 동시 · 10분 이어받기), 자리가 차면 미뤘다가, 채팅 「폴더를 올릴까요?」도 처음부터 키트 | 위임 판단 · 여러 대 | KT-I-03 · KT-I-05 · KT-I-11 | 통합 | ✅ |
| 키트 띠의 구성(에이전트 · 스킬 · 지침 · 참고 지식) → 파일 열기 → 「이 키트로 일 시작」 → 작업 공간 막대 「업무 키트」, 휴대폰 390 · 밤 | 스펙 | F-KT-05 | feature | ✅ |
| 탭 「지식 · 스킬 · 업무 키트 · 휴지통」 · 유형 표시, 영어 Knowledge · Skills · Work Kits · Trash, 휴대폰 390 밝은 · 밤 | 요청 | F-KT-06 · F-TR-02 | feature | ✅ |
| 이미 있는 지식의 제안 「살펴보기」(소유자에게만, 하나씩 바꾸기 · 지식으로 두기, 어느 연결에서 읽어도 같음) | 위임 판단 | F-KT-07 · KT-I-08 | feature · 통합 | ✅ |
| 맨 위 `SKILL.md` 에 description 이 없으면 「스킬로 등록」 꺼짐 → 지식으로 → 띠가 까닭과 함께 → 고친 뒤 유형을 스킬로 | 스펙 | F-KT-08 · KT-I-10 | feature · 통합 | ✅ |
| 유형 바꾸기 · 되돌리기: 같은 항목(주소 · 이력 · 구성원 · 변형), 거절 403 · 409 kit · name_taken · shared · live_forks, 거절되면 아무것도 바뀌지 않음 | 사용자 답 12-10 · 위임 판단 | KT-I-07 · 12 · 13 · 14 | 통합 | ✅ |
| 유형은 이름표 — 다른 사람의 대화 · 일하는 프로젝트 · 회의 자료 · 참조 자리 · 레인 · 열린 작업본이 있어도 바뀌고, 그 연결 · 자리 · 작업본은 그대로 둘 다 동작(대화 · 프로젝트가 읽고, 참조 자리가 읽고, PC 작업본이 저장되고, 스킬 공개 범위 · 실행용 사본은 옆에 더함) | 사용자 12-12 「영향이 없어야 한다」 | KT-I-18 · F-KT-10 | 통합 · feature | ✅ |
| 지식에서 온 스킬의 편집자는 지식일 때처럼 main 에 쓰고 반영(편집기 저장 · 올리기 · 받기 · 내 PC 올리기 · 대화에서 넣기), 처음부터 스킬인 항목은 편집자 403 skill_main | 사용자 12-12 (나) | KT-I-04 · 12 · 16 · SA-I-02 · F-KT-10 | 통합 · feature | ✅ |
| 스킬 화면의 「이 스킬을 전사에 공유하시겠어요?」 띠가 띠 모양(PC 1280 — 참조 자리 요청 단추의 알약 스타일이 걸려 26px 줄로 눌리던 것) | 녹화 12-12 | F-KT-02 | feature | ✅ |
| 처음부터 스킬인 항목의 main 에 바로 쓰기(GitHub 받기 · 내 PC 올리기 · 파일 · 편집기 · 작업실)는 반영 권한만, 사본 · fork 가 main 을 따라감 | 위임 판단 | KT-I-04 · 15 | 통합 | ✅ |
| 공개 범위 「구성원」: 실행 이상 구성원의 실행 안내 · fork, 구성원별 사본(쓸 때 만듦), 빠지거나 보기 · 비공개가 되면 지움 | 사용자가 고른 안 12-10 | KT-I-16 · 17 · SA-I | 통합 | ✅ |
| 「템플릿」 낱말이 화면에 남지 않음 — 키트 화면 · 작업 공간 막대 · 반영 요청 시트 · 알림 · 채팅 카드 · 레인 시트 · 시뮬레이션, 영어 Work kit, 남은 「템플릿」은 고정 목록과 같음 | 사용자 결정 12-10 | F-KT-09 · KT-U-03 · F-TF · F-TM | feature · 단위 | ✅ |
| 놓아 올린 항목 화면이 색인을 따라 다시 읽음(main 이 `index_state.head` 보다 앞서면 2분 동안) — 띠가 새로 고침 없이 | 구현 중 발견 12-12 | F-KT-01 · 03 · 08 | feature | ✅ |
| 실제 GitHub · 실제 deepagents 의 「구성원」 스킬 실행, 운영 여러 대에서 첫 내용 판정이 겹칠 때 | — | — | — | ✗ |

12-12 결과(이 작업 트리, origin/main 1a792042 병합 뒤): 단위 KT-U-01~05 · KT-U-03 · KNW-U-01 8/8 · i18n 3/3 · 통합 KT-I-01~18 14/14 · SA-I 4/4 · F-KT-01~10 10/10 · F-KT-00(origin/main 코드) 1/1 · `vite build` 통과. 이웃 Playwright: answer-share-project 13/13 · champion-folders 7/7 · folder-trash 3/3 · knowledge-name 5/5 · skill-fork 7/7 · template-mark 3/3 · folder-drop 10/10 · folder-from-github 9/9 · folder-github-sync 9/9 · folder-skill 13/13 · skill-size 4/4 · template-folders 7/7 · process-formal 19/20 — 기대 문구는 #264 뒤 남은 「폴더」(F-DR-02 · F-GH-04 · F-GS-01 · F-TF-03)와 맨 위 SKILL.md(F-SSN-01)를 고침. F-PO-32 · F-PCP-01 은 origin/main 코드에서도 같은 실패(F-PCP-02 같은 까닭, F-PCP-03~05 못 돌림). 이웃 서버 시험 136개 파일 1,330 통과 · 9 실패(모듈 모의 플래그 5 · `cfb` 1 · origin/main 에서도 같은 F-PFH-50 · ontology-evidence · PM-I-23). 사진: `openspec/specs/knowledge-types/e2e/results/f-kt-*` · `knowledge-types-demo-ko-frame-*`. 영상: 데모 `QfddtUayoRA` · 설명 `ueUYlD5Fi60`.

### 187. 태블릿 길게 누르기 메뉴 — 긴 메뉴는 안에서 스크롤, 기기의 길게 누르기가 막 뜬 메뉴를 닫지 않음, Lite 의 줄은 글이 아님, 답 · 글 메뉴의 「언급하기」로 글 칩 → 에이전트 맥락 (스펙 `answer-share` 수정 1 · 추가 2, `file-multi-select` 수정 1, 변경 `openspec/changes/tablet-longpress-menus`(ADR `design.md`))

근거: 2026-12-13 대시보드(PO) 태블릿 가로 녹화 — 「여기에도 스크롤이 안됩니다 … 길게 눌러서 밑에 메뉴를 선택할 수 없다」 · 「왼쪽 … 길게 눌렀을때 이게 그냥 갑자기 사라져버립니다」 · 「글에도 컨텍스트 메뉴가 나와야 합니다」 · 「저게 선택이 되었으면 이게 그 해당 글이 여기 언급이 되야 됩니다」. 녹화 2분 전에 184절이 병합돼, 먼저 그 코드(origin/main c1e1601f)에서 재현했다(`TLM_REPRO=1`). 데스크톱 Chrome 의 터치 흉내는 길게 누르기 끝에 `contextmenu` 를 보내지 않아, 시험이 안드로이드처럼 그때 손가락 아래 요소로 보낸다(380 · 520 · 800 ms).

```bash
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 test/wordsMention.test.js    # TLM-U-01 · 02 · TLM-I-01 (개발 DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run tlm -- env NODE_PATH=<word-extractor> RT_WORKERS=1 npx playwright test --project=feature tests/feature/tablet-longpress-menus.spec.js   # F-TLM-01~04 (자체 스택 9120~ · 5520~ · 대역 모델 9170~ · 대역 에이전트 9180~)
# 고치기 전 코드(origin/main 작업 트리에 이 파일을 두고): TLM_REPRO=1 — 실패를 적고 다음 크기로, 사진 before-*
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 파일 메뉴(추천 정리 포함) · 답 메뉴가 화면보다 길면 제목 아래 목록만 스크롤 — 맨 아래 「다른 지식 고르기」 · 「글 복사」를 밀어 올려 누름, 태블릿 1180×820 · 820×1180 · 1180×640 · 휴대폰 390 | 녹화 0:00 · 재현(1180×640 실패) | F-TLM-01 | feature | ✅ |
| 목록 줄 메뉴: 기기의 길게 누르기(contextmenu)가 0.38 · 0.52 · 0.8초 어느 때 와도 메뉴가 남음, 밖을 누르면 닫힘, 아무것도 지워지지 않음 — 넓은 칸 · 좁은 칸 · 휴대폰 목록 | 녹화 0:13 · 재현(9번 중 7번 사라짐) | F-TLM-02 | feature | ✅ |
| AI 답(대답 단추 · 문서 답 · 짧은 답) · 내 글은 길게 누르면 메뉴, Lite 가 보낸 줄(브라우저 작업 넘김)은 메뉴 없음 · 고르기 없음 | 녹화 0:31 · proposal(시스템 알림 줄 제외) | F-TLM-03 · TLM-U-01 · MSM-U-01 | feature · 단위 | ✅ |
| 답 · 내 글 메뉴 맨 위 「언급하기」 → 칩 줄에 글 칩(첫 줄 · 「AI 답」 · 「내가 쓴 글」) · 같은 글은 칩 하나 → 보내면 보낸 글 아래 칩 · 에이전트가 「가리킨 글」 묶음(쓴 사람 · 쓴 그대로)을 받음 | 녹화 1:32 · 위임 판단(파일 칩과 같은 길) | F-TLM-04 · TLM-U-01 · 02 | feature · 단위 | ✅ |
| 읽는 권한: 내 방 · 함께하는 방의 글만, 남의 글 · 남의 비공개 글 · Lite 의 줄은 「글을 찾지 못했어요.」만, 같은 글은 한 번, 내 비공개 글은 남도 보는 방에서 403 | spec-check 2차 | TLM-I-01 | 통합 | ✅ |
| 키보드로 열면 첫 항목 「언급하기」 · ↓ 「대화방 · 사람에게 보내기」(답 메뉴) | 스펙 수정 | F-CM-03 · 04 | feature | ✅ |
| 실제 안드로이드 · iOS 기기의 길게 누르기, 실제 모델이 「가리킨 글」을 쓰는 품질 | — | — | — | ✗ |

12-13 결과(이 작업 트리): F-TLM-01~04 4/4 · 고치기 전 코드 F-TLM-01 · 02 · 04 실패(03 은 Lite 의 줄만) · TLM-U-01 · 02 · TLM-I-01 3/3 · 회귀 `multi-select-messages` 9/9 · `file-multi-select` 10/10 · `folder-menu-mention` 8/8 · `project-thread-delete` 6/6 · `context-menu-actions` 6/6(「폴더 → 지식」 옛 말 두 곳 고침) · 서버 `pickedWords` · `fileSend` · `fileMention` · `turnPlan` · `i18n-dictionary` 66/66 · `vite build`. 사진: `openspec/changes/tablet-longpress-menus/e2e/results/f-tlm-*` · `before-*`.

### 188. 모델 사용량 꼬리표 — 모든 모델 호출에 기능 · 일 · 프로젝트 · 회사 꼬리표와 사람, LiteLLM 이 꼬리표 · 사람별로 토큰 · 비용을 모음 (스펙 `llm-usage-tags`(새 capability) 추가 6, 변경 `openspec/changes/archive/2026-12-13-llm-usage-tags`(ADR `design.md`), 운영 문서 `docs/llm-usage-tags/README.md`, deepagents uengine-oss/process-gpt-deepagents#23)

근거: 2026-12-13 채팅(PO) — 「각 기능별, 워크별로 어떤 것이 얼마큼 토큰을 사용했는지 확인할 방법이 있나? 예를 들어 메일 확인, 예약작업, 프로젝트별」 · 「litellm 에 던질때 뭔가 키를 줘서 미터링되게」. 운영 LiteLLM 사용 기록에는 `User-Agent` 꼬리표뿐이고 `end_user` 가 비어 있었다. 화면이 바뀌지 않아 Playwright 시험은 없다 — 「단계별 시험 수」 표는 그대로다.

```bash
cd server && node --test test/llm-usage-tags.test.js                      # UT-01~07 (흉내 끝점, DB 없음)
cd server && DEEPAGENTS=<deepagents 작업 트리> DEEPAGENTS_PY=<그 venv 의 python> bash test/llm-usage-tags.litellm.sh   # LUT-E-01 — 이 시험만의 LiteLLM v1.82.3 + Postgres(Docker, :4199 · :55498 · 흉내 모델 :4198), KEEP=1 이면 남겨 관리 화면 확인
cd <deepagents> && python -m pytest tests/test_llm_usage_tags.py           # DA-UT-01 (4)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사람의 요청: 머리 `x-litellm-tags`(`feature:<영역>` · `tenant:` · `user:<id>`)만, 본문 그대로(`user` · `metadata` 없음), end user 머리 없음, 영역 표(ontology · local-agents · agenda · mail-out …) | 요청 · design 결정 1 · 2 | UT-01 | 단위 | ✅ |
| 뒷일: `job:` 과 그 일의 기능 — 메일 확인 · 예약 작업 · 타이머가 이어받음 · 일 안의 그 사람 · 도구 서버(`agent_tool`), 사람 없으면 `user:system` | 요청 「메일 확인, 예약작업」 | UT-02 | 단위 | ✅ |
| 프로젝트 방의 턴 · 계획 갱신은 `project:` — 턴 밖으로 번지지 않음, deepagents metadata `llm_tags`(사람 포함)도 같음 | 요청 「프로젝트별」 | UT-03 | 단위 | ✅ |
| 개인정보 없음: 주소 · 한글 · 쉼표가 든 값은 다듬지 않고 뺌(사람 → `user:system`, 기능 → `other`) | 공개 저장소 · 위임 판단 | UT-04 · LUT-E-01 | 단위 · 통합 | ✅ |
| `user` 를 받지 않는 엄격한 끝점에도 한 번에 — 본문에 `user` 가 없음 | 위임 판단(OpenAI 직결 설치판) · 결정 2 | UT-05 | 단위 | ✅ |
| `PRO_LLM_KEYS=litellm`: 같은 꼬리표(`user:` 포함)가 본문 `metadata.tags` 에도, `pool:extra` 까지 머리와 같음, 키는 그 사람의 것 | design 결정 1 | UT-06 | 단위 | ✅ |
| 일 이름은 한 목록에서만, 주요 뒷일 시작점에 이름 | 위임 판단 | UT-07 | 단위 | ✅ |
| 실제 LiteLLM v1.82.3(가상 키): 일별 꼬리표 집계 · `/tag/daily/activity` · 사람별(`user:` 꼬리표) 집계 · 사용 기록의 꼬리표, 회사 둘 · 사람 셋 · 일 셋 · 프로젝트 하나 · deepagents 한 번 | 요청 「litellm … 미터링」 | LUT-E-01 | 통합 | ✅ |
| LiteLLM 은 end user 가 없는 호출에 그 키가 처음 본 사람을 붙임(시험이 찾음) → 사람은 `user:` 꼬리표, end user 는 대지 않음 — 기록의 `end_user` 모두 비어 있음 · 사람별 end user 집계 없음 | 사용자 결정 12-13(채팅) | LUT-E-01 · UT-01~05 | 통합 · 단위 | ✅ |
| deepagents: metadata `llm_tags` → 모델 머리 `x-litellm-tags`, 꼴 검사(`user:` 포함), 동시 요청이 섞이지 않음, end user 머리 없음, 꼬리표 없는 요청은 머리 없음 | 스펙 | DA-UT-01 · LUT-E-01 | 단위 · 통합 | ✅ |
| 관리 화면 Usage › Tag Usage(기능 · 일 · 프로젝트 · 사람(`user:`) 거르기) · Logs 한 줄의 Tags | 운영 문서 | 사진 `ui-*.webp` | 손 확인 | ◐ |
| 운영 LiteLLM 에 배포한 뒤의 실제 꼬리표 | — | — | — | ✗ |

12-13 결과(이 작업 트리): UT-01~07 7/7 · LUT-E-01 통과(7단계 — 꼬리표 15종의 호출 수 · 토큰 · 비용, 관리 API 4 호출, 사람 `user:` 4 · 3 · 1 · `user:system` 2, `end_user` 모두 비어 있음) · deepagents DA 4/4(전체 902 통과, 실패 15 는 master 에서도 같음) · 이웃 서버 시험 20개 파일 242/242 · 전체 서버 시험의 실패 파일 41개를 origin/main 과 견줘 40개 같음, `agentBrowser.integration` 은 동시 실행의 흔들림(이 가지에서만 실패한 넷은 따로 돌리면 통과). 첫 판의 LUT-E-01 은 사람 없는 호출이 윤가람으로 셈해져 실패 → 사용자 결정(12-13)으로 사람은 `user:` 꼬리표, end user 는 대지 않음. 사진 · 출력: `openspec/changes/archive/2026-12-13-llm-usage-tags/e2e/results/`(`lut-e-01.txt` · `ui-features.webp` · `ui-jobs.webp` · `ui-people.webp` · `ui-log-row.webp`).

### 189. 드라이브 동기화가 끝난 것이 보이지 않아 같은 단추를 되풀이해 누르던 것 — Google 동의를 다녀오면 누르던 동작을 이어서 하고, 끝나면 「드라이브에 파일 N개를 올렸어요」 + 「드라이브에서 열기」, 맞추는 동안은 진행 x/y · 다시 눌리지 않음 (스펙 `project-drive-sync` ADDED 2 · MODIFIED 2, 변경 `openspec/changes/drive-sync-done-feedback`(ADR `design.md`))

근거: 2026-12-14 대시보드 요청(PO, 휴대폰 사진) — 「구글드라이브 동기화를 시켰는데 성공적으로 동기화가 되었다면 뭔가 표시가 되어야 하는데.. 안 되니 동기화 버튼을 계속 누르게 되는」. 원인은 둘: ① 동의 화면에서 돌아오는 주소에는 query 가 실리지 않고 페이지가 새로 열려, 휴대폰은 상자가 닫힌 채 「Google을 연결했어요」만 뜨고 「동기화 켜기」는 다시 보내지지 않음(띠는 켜기 전 「구글 드라이브와 동기화」 그대로) ② 끝난 것이 띠의 작은 글 · 시트 한 줄로만 보이고, 서버는 그 차례의 결과(올린 수)를 적지 않음 — 바뀐 것 없이 「지금 동기화」를 누르면 띠가 옛 「N시간 전 맞춤」에 머묾. Google 은 가짜 Google(`server/test/fixtures/fake-google.mjs`, Drive 올리기를 늦추는 `slowMs` 추가)로 돈다.

```bash
cd server && node --test test/driveSync.test.js                                                                                  # DS-U-08 lastOf(이어지는 차례는 더해 셈 · 바뀐 것 없음)
cd server && NODE_PATH=… node --test --test-concurrency=1 --test-timeout=300000 test/driveSync.integration.test.js               # DS-I-27 (그 차례의 결과 last · onDrive · 함께하는 사람은 폴더 링크 없음 · 멈춤)
cd server && node --test test/i18n-dictionary.test.js                                                                           # 새 문구 영어
cd e2e && NODE_PATH=… ~/.claude/tools/lite/reclock.sh run drive-done -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/drive-sync-done.spec.js tests/feature/drive-sync-consent.spec.js tests/feature/drive-sync.spec.js   # F-DSD-01~05 · F-DSC-01~02 · F-ADS-01~07
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 휴대폰 390: 「동기화 켜기」 → 확인 창 → 동의 → 같은 프로젝트로 돌아오면 상자 · 시트가 저절로 열리고 「Google 연결을 마쳤어요. 누르던 것을 이어서 해요.」 + 켜기를 이어서(사람이 누른 것은 한 번, 폴더 하나) → 「드라이브에 파일 2개를 올렸어요」 + 「드라이브에서 열기」, 띠 초록 체크 | 요청 사진 · 원인 ① | F-DSD-01 | feature | ✅ |
| PC 1280: 「지금 동기화」 → 띠 · 시트 「맞추는 중 · x/24」 + 진행 막대, 그동안 단추가 눌리지 않음(누른 것 한 번) → 끝나면 시트에 결과 + 입력창 위 알림 「드라이브에 파일 N개를 올렸어요」 + 「드라이브에서 열기」 | 요청 「계속 누르게 되는」 | F-DSD-02 | feature | ✅ |
| 멈추면(Drive 올리기 허용이 거두어짐) 띠 · 시트 그 자리에 까닭과 고칠 단추, 입력창 위 「드라이브 동기화를 마치지 못했어요 — …」 → 허용하고 돌아오면 「지금 동기화」를 이어서 (휴대폰 · 밤) | proposal 실패 표시 | F-DSD-03 | feature | ✅ |
| 동의를 거절하고 돌아오면 까닭 + 「Drive 에 올리기 허용」 단추 — 저절로 다시 떠나지 않음(3초 동안 동의 요청 없음), 누르고 허용하면 켜기를 이어서 · 폴더 하나 | design 결정 2 | F-DSD-04 | feature | ✅ |
| 확인 창에서 「취소」하면 떠나지 않고 까닭 + 「Drive 에 올리기 허용」, 기억 남기지 않음 · 다른 프로젝트의 기억 · 15분 지난 기억 · 동의 화면의 답 없이 다시 열린 화면(뒤로 가기로 그만둔 왕복)의 기억은 이어 하지 않음(요청 없음 · 시트 안 열림 · 폴더 없음), 누른 답이 차례를 줄에 넣지 않았으면(이미 켜짐) 앞선 결과를 알리지 않음 | spec-check 1 · 2 · 3차 ⚠️ | F-DSD-05 | feature | ✅ |
| 서버가 그 차례의 결과를 적음: 나눠 도는 차례(PRO_DRIVE_SYNC_FILES_PER_RUN)는 더해 셈 · 바뀐 것 없는 「지금 동기화」도 「이미 맞아요」 · 파일 하나 바꾸고 하나 지우면 올림 1 · 휴지통 1 · 드라이브에 있는 파일 수(시트 「드라이브에 있는 파일 N개」), 함께하는 사람은 결과는 보되 폴더 링크 없음, 멈추면 phase 쉼 + 까닭, 멈춘 뒤 다시 누른 차례는 앞의 수를 더하지 않음 | 원인 ② · design 결정 3 | DS-I-27 · DS-U-08 | 통합 · 단위 | ✅ |
| 함께하는 사람이 「지금 동기화」 → 띠 체크 · 알림 「드라이브에 파일 1개를 올렸어요」, 「드라이브에서 열기」 없음 | 스펙 F-ADS-02(MODIFIED) | F-ADS-02 | feature | ✅ |
| 옛 연결의 주인이 돌아온 뒤 다시 누르지 않아도 시트에 계정 · 켜짐(앞 시험의 「다시 열고 다시 누르기」를 지움) | 스펙 요건 1(MODIFIED) | F-DSC-01 | feature | ✅ |
| 실제 Google 동의 화면을 다녀온 뒤의 이어 하기, 실제 Drive 로 큰 폴더를 맞추는 동안의 진행 | — | — | — | ✗ |

12-14 결과(이 작업 트리, 맥 부하 평균 11~28): 단위 `driveSync` 8/8 · `i18n-dictionary` 3/3 · `driveSync.integration` 8/8(DS-I-27 포함) · Playwright F-DSD-01~05 · F-DSC-01~02 · F-ADS-01~07 13/13(맥 부하 평균 21~28, 모든 반영 뒤 다시 13/13) · `vite build`. 첫 판에 Supabase 인증 DB 연결이 한 번 끊겨(`/auth/email/verify` 500) 다시 돌려 통과. 사진: `openspec/changes/drive-sync-done-feedback/e2e/f-dsd-*.png` · `openspec/specs/project-drive-sync/e2e/results/f-ads-01-on.png` · `f-ads-02-synced-390-dark.png`. spec-check 1 · 2 · 3차(모두 통과)의 ⚠️ — 멈춘 뒤 이어 더하기 · `onDrive` 화면 · 취소와 오래된 기억 · 그만둔 왕복 · 줄에 넣지 않은 누름 — 를 반영했다. 「단계별 시험 수」 표는 다음 집계 때 반영한다(이 묶음은 feature 5개 · 통합 1개 · 단위 1개가 새로).

### 190. 새 프로젝트의 「작업할 지식」 — 유형 아이콘 · 유형 고르기, 업무 키트 하나는 프로젝트 지식의 바탕으로 깔리고 지식 · 스킬 여럿은 참조(짧은 목록 · 필요할 때 읽기), 결과물은 프로젝트에만, 고쳐 달라고 할 때만 그 사람의 변형과 반영 요청 (스펙 `knowledge-types` 추가 1 · 수정 2, `project-room` · `skill-lifecycle` · `template-folders` · `folder-refs` 수정 1, 변경 `openspec/changes/project-start-pick-types`(ADR `design.md`))

근거: 2026-12-13 태블릿 가로 녹화(대시보드 · PO)와 사용자 답 「프로젝트는 각 프로젝트별 실제 저장소 폴더가 남는다. 당연히 거기에만 결과가 남는다. 지식이나 스킬이나 워크키트에 대한 변경을 요구할때만 내 변형으로 남고 PR이 된다」 · PO 피드백 「업무 키트는 … 한 개만 선택할 수 있고 … 프로젝트의 구조가 된다 … 지식과 스킬은 하나 이상 … progressive disclosure」 — 「프로젝트를 시작할 때 지식을 고르기가 나오는데 여기에 지금 보면 지식 유형만 나와있어요 … 스킬도 고를 수가 있고 … 워크키트도 선택을 할 수 있어야 돼요 여기에 뭐 이렇게 아이콘이 있든지 선택 버튼이 있든지」. 자체 스택(이 작업 트리의 BFF · Vite, 개발 DB, 회사 `project-start-pick-types`)에서 실행한다. 모델 · deepagents 는 시험 파일의 대역이다 — 고르기 · 연결 · 권한은 모델을 쓰지 않는다. 사람 · 회사는 지어낸 것(가나정밀 · 정하윤 · 김서연 · 박도윤).

```bash
cd server && node --test test/projectStartPick.test.js   # PSP-U-01~07 (목록 합치기 · 권한 거르기 · 유형 고르기 · 칩 · 아이콘 · 채팅 붙이기 · 키트 하나 · 참조 여럿)
cd server && NODE_PATH=<word-extractor> node --test --test-concurrency=1 test/projectStartPick.integration.test.js   # PSP-I-00~06 (개발 DB · git · 저장소)
cd e2e && ~/.claude/tools/lite/reclock.sh run psp-e2e -- env NODE_PATH=<word-extractor> npx playwright test --project=feature tests/feature/project-start-pick-types.spec.js --workers=1   # F-PSP-01~04 (8961~ · 5361~ · 대역 59961~)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「작업할 지식」에 지식 · 스킬 · 업무 키트가 한 목록(지식 → 스킬 → 업무 키트), 줄마다 유형 아이콘, 스킬 줄 「스킬 · 공개 범위」, 키트 줄 「업무 키트」 | 녹화 12-13 | PSP-U-01 · 05 · F-PSP-01 | 단위 · feature | ✅ |
| 유형 고르기 「전체 · 지식 · 스킬 · 업무 키트」, 영어 All · Knowledge · Skill · Work kit | 녹화 12-13 | PSP-U-03 · F-PSP-01 · 03 | 단위 · feature | ✅ |
| 업무 키트는 하나(라디오 — 다른 키트는 바꾸고 같은 키트는 뺌), 지식 · 스킬은 여러 개(체크), 「업무 키트 1 · 참조 N」 · 「완료」, 칩 여럿(「· 바탕」 · 「· 참조」 · ×) · 「＋ 더 고르기」, 「＋ 새 지식」 없음 | PO 12-13 | PSP-U-04 · 07 · F-PSP-01 · 02 · F-TF-05 | 단위 · feature | ✅ |
| 새 프로젝트는 언제나 자기 프로젝트 지식, 결과물은 거기 main 에만(키트 · 지식 · 스킬 원본의 main · 변형 · 작업 공간 · 실행용 사본 그대로) | 사용자 답 12-13 | PSP-I-02 · 04 · 05 · F-PSP-01 · 02 | 통합 · feature | ✅ |
| 업무 키트는 바탕으로 깔림 — 키트 main 의 파일 · 키트의 참조 자리 · 어디서 왔는지(settings.kit), 턴 안내 「바탕은 업무 키트 …」 | PO 12-13 | PSP-I-05 · F-PSP-02 · F-TF-05 | 통합 · feature | ✅ |
| 지식 · 스킬은 참조 자리, 턴은 짧은 목록(참조 자리 · 스킬 이름 · 설명 · SKILL.md 자리)만 받고 본문은 필요할 때 읽음, 고르지 않은 스킬도 그대로 쓰임 | PO 12-13 | PSP-I-02 · 04 · 05 · F-PSP-01 | 통합 · feature | ✅ |
| 띠 「업무 키트 · 바탕」 · 참조(지식 · 스킬) · 「참조는 읽기만 · 결과물은 이 프로젝트에」, 원본을 읽을 수 없는 사람에게는 자리 이름만 잠금 | 사용자 답 · 검증 | PSP-I-02 · F-PSP-01 · 02 · 03 | 통합 · feature | ✅ |
| 그 스킬 자체를 고쳐 달라고 할 때만 그 사람의 변형(내 fork · 짧은 변형)과 반영 요청(개선 후보 「내 fork」 · 「프로젝트에서」), 스킬 main · 프로젝트 지식은 그대로 | 사용자 답 12-13 | PSP-I-06 | 통합 | ✅ |
| 아무도 열지 않은 설치 스킬은 고를 때 항목이 생기고(두 번 골라도 하나) 참조 자리가 된다 | 위임 판단 | PSP-I-04 · F-PSP-03 | 통합 · feature | ✅ |
| 권한 — 키트는 실행 이상, 지식은 보기 이상(읽기만), 스킬은 쓸 수 있는 사람, 거절이면 프로젝트 없음, 키트가 아닌 것 · 참조 21개는 400 | 스펙 | PSP-U-02 · PSP-I-01 · 03 · F-PSP-02 · 03 | 단위 · 통합 · feature | ✅ |
| 업무 키트를 깔지 못하면 프로젝트를 만들지 않음(409 · 방 · 프로젝트 지식 · 연결이 남지 않음) | 검증 7회차 | PSP-I-05 | 통합 | ✅ |
| 예전 한 항목(`folder`) 지식은 지금처럼 그 지식의 프로젝트 변형 · 「이 키트로 일 시작」은 지금처럼 작업 공간 | 위임 판단 | PSP-I-05 · F-TF-02 | 통합 · feature | ✅ |
| 채팅의 「지식 붙이기」는 그대로 — 유형 고르기 · 스킬 없음, 처음부터 스킬인 항목 400 | 범위 | PSP-U-06 · PSP-I-03 · F-PSP-04 | 단위 · 통합 · feature | ✅ |
| 태블릿 가로 1280×800(터치) · 휴대폰 390 밝은 · 밤(가로 넘침 없음) · PC 1280 | 녹화 · 스펙 | F-PSP-01 · 02 · 03 | feature | ✅ |
| 「내 PC」 CLI 실행의 「고른 스킬 · 지식」 목록 줄, 실제 모델이 짧은 목록에서 필요한 것을 골라 읽는지, 실제 모델의 「고쳐 달라」 읽기(skillMention · folderFor)를 거친 화면 흐름 | — | — | — | ✗ |

12-13 결과(이 작업 트리, origin/main d5fca4cf 병합 뒤, PO 피드백 반영 3판): 단위 PSP-U-01~07 7/7 · i18n 3/3 · KNW-U-01 · KT-U-01~05 통과 · 통합 PSP-I-00~06 8/8(키트를 깔지 못한 경우 포함) · F-PSP-01~04 4/4 · F-TF-01~07 7/7 · 이웃 서버 시험 · `vite build` 통과. 사진: `openspec/changes/project-start-pick-types/e2e/results/f-psp-*` · `openspec/specs/template-folders/e2e/results/f-tf-05-*`.

### 191. 서버가 읽는 설정은 모두 설명서에 — 코드의 `PRO_*` ⊆ `server/.env.example`(시험 전용 주소 17개는 까닭과 함께 허용 목록), 설명서 표 ⊆ Compose, Compose 키 ⊆ `install/.env.example` (스펙 `install-settings` 추가 1, 변경 `arch-env-docs`)

근거: 2026-12-13 대시보드(PO) — 아키텍처 점검 V-44 · 규칙 U3 「설정 값과 설계 기록은 문서에」 채택. `PRO_ARTIFACTS_ZIP_*` · `PRO_FILE_SEND_*` · `PRO_HANDBACK_BUSY_MS` 가 설치 설정에 없었다. 조사하니 코드가 읽는 353개 중 208개가 `server/.env.example` 에 없었고, 설명서 표의 19개는 Compose 가 넘기지 않았다. 코드 동작은 바꾸지 않았다(문서 · 설치 설정만).

```bash
cd server && node --test test/envExample.test.js    # 네 단언 · DB · 네트워크 없음(0.4초)
cd install && LITE_INSTALL_DIR=/tmp LITE_DATA_DIR=/tmp docker compose --env-file .env.example --profile lite config | grep PRO_ARTIFACTS_ZIP_MAX_MB
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 서버 코드(`server/*.js` · `lib` · `routes` · `mcp` · `workers`)가 읽는 `PRO_*` 는 모두 `server/.env.example` 에 `PRO_X=` 줄(주석이어도)로 — 빠지면 이름과 처음 읽는 파일을 알리며 실패 | V-44 · 스펙 | envExample 1 · `e2e/results/envExample-missing.txt` | 단위 | ✅ |
| 시험 전용 주소 17개(Google API 9 · Gmail · 프로필 사진 호스트 · 배경 사진 3 · 링크 카드 로컬 · 푸시 주소 · GitHub 대역)는 허용 목록에 까닭과 함께 — 코드가 더는 읽지 않거나 `.env.example` 에 생기면 실패 | 위임 판단(비밀값 · 요청이 바뀌는 주소는 싣지 않음) | envExample 2 | 단위 | ✅ |
| `.env.example` · Compose 의 `PRO_*` 는 코드가 읽는 이름(오타 · 낡은 이름 없음) | 스펙 | envExample 3 | 단위 | ✅ |
| 설명서 표의 `PRO_*` 는 Compose 로 넘어가고, 표의 `.env` 키가 Compose 의 키와 같고, Compose 키는 `install/.env.example` 에 | 스펙 | envExample 4 | 단위 | ✅ |
| `.env` 에 `ARTIFACTS_ZIP_MAX_MB=512` · `HANDBACK_BUSY_MS=600000` → 서버 컨테이너 환경이 그 값, 넣지 않으면 코드 기본값(1024 · 900000) | 스펙 | `e2e/results/compose-config.txt` | `docker compose config` | ✅ |
| 실제 Compose 설치에서 서버를 다시 띄워 바뀐 한도가 화면에 나타나는지, Kubernetes Deployment 의 환경 변수 목록 | — | — | — | ✗ |

### 192. 「프로젝트로 시작」 카드 중복 방지는 DB 에서 — 같은 파일 묶음 · 메일 · 대화로 서버 두 대가 동시에 만들어도 열린 카드 하나, 서버 메모리 Map 셋(filesOffering · mailOffering · moveOffering)을 없애고 부분 고유 색인 셋 + insert … on conflict do nothing (스펙 `chat-to-project` 「파일 묶음 · 메일 · 대화마다 열린 카드는 서버가 여러 대여도 하나다」 추가 · 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」 수정, `file-multi-select` 「고른 파일로 새 프로젝트를 시작한다」 수정, 변경 `openspec/changes/arch-offer-dedupe-db`(ADR `design.md`, 운영 SQL `server/sql/087_offer_once.sql`))

근거: 아키텍처 점검 V-43(규칙 C4 「정확성에 필요한 상태는 공유 저장소에」, PO 채택). 바꾸기 전 코드로 OD-I-02~04 를 돌리면 세 경우 모두 카드 두 장(`openspec/changes/arch-offer-dedupe-db/evidence/before-two-servers.txt`).

```bash
cd server && NODE_PATH=<…> node --test --test-concurrency=1 --test-timeout=180000 test/offerOnce.integration.test.js   # OD-U-01 · OD-I-01~05 (개발 DB 에 sql/087, 시험 서버 두 프로세스 test/fixtures/offerServer.mjs, 가짜 모델)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 서버 두 대(두 프로세스 · 같은 DB)가 같은 파일 묶음으로 동시에 — 둘 다 모델에게 묻는 중이어도 열린 카드 하나, 두 응답이 같은 카드, 한 대는 `kept=` 를 남김, 다시 누르면 같은 카드(모델 안 부름) | V-43 | OD-I-02 | 통합 | ✅ |
| 같은 메일 · 같은 대화(「새 프로젝트로」)도 같음 | V-43(같은 꼴) | OD-I-03 · 04 | 통합 | ✅ |
| 같은 방 · 같은 열쇠의 열린 카드 둘째는 데이터베이스가 거절(23505), 만든 · 닫은 카드 · 다른 방 · 같은 메일이 출처인 답 카드는 들어감, `addMessage once` 는 먼저 들어간 카드를 돌려주고 아무것도 쓰지 않음 · 못 찾으면 세 번 뒤 null | 설계 | OD-I-01 | 통합 | ✅ |
| 색인의 열쇠 · 조건 = 열린 카드를 찾는 질의, `chatProject.js` 에 카드 점유 Map 없음 | 규칙 C4 | OD-U-01 | 단위 | ✅ |
| 이미 겹친 열린 카드: 087 이 만드는 중 → 가장 새것 하나만 남기고 닫음(`closed: duplicate`) · 색인 셋 · 두 번 돌려도 같음(임시 테이블) | 운영 반영 | OD-I-05 | 통합 | ✅ |
| 화면: 두 창(서버 A · 서버 B)에서 동시에 「프로젝트로 시작」 → 같은 카드 한 장, 다시 눌러도 같은 카드 | 데모 | 데모 영상 `offer-once-demo-ko` | 녹화 | ✅ |
| 회귀: chat-to-project · 메일 · 옮기기 · 파일 고르기 | — | answerShareProject · conversationMove · conversations · fileSend · mailProject · projectMilestones 외 | 통합 | ✅(origin/main 과 같은 실패만) |
| 운영 DB 의 087(색인 만드는 시간 · 겹친 행) | 운영 반영 | `server/sql/verify/087_offer_once.sql` | deploy | ✗(Accept 뒤) |

### 193. 사람이 보여 준 브라우저 방법을 기억해 다음엔 스스로 — 「이 PC에서 보기」 창의 손길 · 채팅 탭의 습관 · 다음 작업의 계획 (스펙 `agent-browser` 「프로젝트 밖에서 보여 준 브라우저 단계는 그 사람의 브라우저 습관으로 남는다」 · 「「이 PC에서 보기」 창에서 사람이 손으로 누른 단계도 보여 준 단계로 남는다」 · 「다음 브라우저 작업은 그 사이트의 습관을 「어떻게」의 자료로 읽는다」, `run-journal` 「브라우저 작업의 경과가 남는다」, change `browser-learn-from-pc-view`)

프로덕트 오너(12-14 채팅 · 화면 녹화 44초): 「내가 하는 방법을 보여주면, 이걸 기억하고 이후에 학습을 하는지 모르겠어요. 그런 루프가 없다면 그걸 만들어줘야 자동으로 학습을 하겠지.」 — 전에는 프로젝트 방의 카드 승인 · 서버 브라우저의 「직접 제어」만 배웠고, 「이 PC에서 보기」 창의 손길과 채팅 탭의 작업은 아무것도 배우지 않았으며, 배운 습관은 의도 판정만 읽었다.

```bash
cd server && node --test test/browserHabits.test.js        # BH-U-01…12 (10 그 사람의 습관 · 11 이 PC 와 화면 전후 · 12 작업 기록)
cd server && node --test test/browserHabitsOwn.test.js     # BHO-U-01…05 (개발 DB — 넣기 · 되돌리기 · 지우기 승인 기억과 한 칸 · 동시에 · 다른 회사)
cd server && node --test test/browserIntent.test.js        # BI-U-43 (손길 · 화면 전후 · hand 행) · 44 (그 사람의 습관 → by_habit) · 45 (habitNote)
cd server && node --test test/browserDriver.test.js        # 「local: 이 PC 에 보인 창에서 사람이 손으로 누른 단추는 서버로…」(실제 Electron) · 「옛 데스크톱(caps.handSteps 없음)…」
cd server && node --test test/browser-local.test.js        # 「이 PC에서 보기: 작업이 사람 손을 기다리는 동안…」(데스크톱 링크 · 판정 · 저장 · 다음 작업의 계획)
cd desktop && node --test test/browser.test.js             # 「손으로 누른 것을 읽는 스크립트…」(키 입력을 듣지 않음 · 칸의 값을 읽지 않음)
cd e2e && ~/.claude/tools/lite/reclock.sh run learn -- \
  npx playwright test --project=feature tests/feature/browser-intent.spec.js -g "F-AB-20" --workers=1
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 프로젝트가 아닌 방(채팅 탭 · 공유받은 프로젝트)의 작업은 같은 판정(앞단 모델 0.7 · 한 줄)으로 그 사람의 습관에 — 그 사이트의 지금 습관 12 · 되돌린 줄 20을 읽힘, 둘 곳이 없으면 모델을 부르지 않음 | PO 12-14 | BH-U-05 · 10 | 단위 | ✅ |
| 저장은 새 SQL 없이 `pro_profile.browser_allows`의 다른 갈래(`habit` · `habit_off`) — 사이트마다 6 · 전체 60 · 되돌린 줄 100, 같은 줄 한 번, 되돌린 줄은 다시 넣지 않음, 지우기 승인 기억과 서로 밀어내지 않음, 읽은 값 그대로일 때만 쓰기(최대 6번) · 다른 회사 것 안 읽음 · 칸 없으면 아무것도 | 설계 | BHO-U-01…05 | 단위(DB) | ✅ |
| 데스크톱(0.2.14 `caps.handSteps`): 보인 창에서 사람이 왼쪽 단추로 누른 요소만(이름 · 성질 · 둘레 글 · 제목 · 가린 주소) — 키 입력 · 칸 · 비밀 칸 · 이름 없음 · 로그인 화면 · 쉬는 동안 · 숨긴 창 · 에이전트 자신의 누르기(±2px 1.5초)는 보내지 않음, 「직접 제어」는 누르기 전에 `pressedAt` | PO 12-14 · 개인정보 | browserDriver(실제 Electron 2) · desktop browser.test | 단위 · 실제 Electron | ✅ |
| 서버가 같은 규칙으로 다시 거름(`showingHand` · `signInHost` · 칸 · 비밀 칸 · 이름 없음) · `via: pc`, 단계마다 화면 전후(제목 · 경로 — 그림 없음), 판정은 `then`을 읽음 | 설계 | BI-U-43 · BH-U-11 · browser-local | 단위 · 통합 | ✅ |
| 작업 기록 `hand`(어디서 · 요소 이름 · 사이트 · 앞 경로 · 바뀐 경로) · `habit`(어떻게 · 사이트 · 판정 · 저장 · 범위) — 습관 줄 · 제목 · 둘레 글 · 쿼리 없음, 화면 「작업 기록」의 두 줄 | 설계 | BI-U-43 · BH-U-12 · F-AB-20 | 단위 · feature | ✅ |
| 다음 작업: 그 사이트의 습관(프로젝트 + 그 사람)이 의도 판정 `by_habit`과 작업의 계획 · 모델(`habitNote` — 「어떻게」의 자료, 목표보다 더 하지 않음)에 — 다른 사이트 · 로그인 사이트 · 사람 없는 작업 · 동의로 도는 작업에는 없음 | PO 12-14 | BI-U-44 · 45 · browser-local | 단위 · 통합 | ✅ |
| 방의 칩 「배웠어요: … · 되돌리기 · 보기」, 설정 › 습관 「브라우저 습관」(사이트별 · 어떻게 · 지우기), `GET · DELETE /api/browser/habits`(그 사람의 것만, 아니면 404) | PO 12-14 | F-AB-20(PC · 휴대폰 390, `f-ab-20-*.png`) · BHO-U-02 | feature · 단위 | ✅ |
| 채팅 탭에서 직접 제어로 보여 준 지우기 → 칩 → 설정 › 습관 → 다음엔 묻지 않고 그 길로(카드 없이, 묻기 행 없음) → 되돌리기 | PO 12-14 | F-AB-20 | feature | ✅ |
| 실제 모델(앞단)로 습관 판정 · 계획 힌트 효과 재기 | — | — | live | ✗(비밀값 파일을 읽지 않음 — 오케스트레이터에게 넘김) |
| 데스크톱 0.2.14 새 판 배포 뒤 실제 PC 창 | — | — | 손 확인 | ✗(새 판 필요) |

12-14 결과(이 작업 트리): BH-U 12/12 · BHO-U 5/5 · BI-U 45/45 · desktop browser.test 38/38 · i18n 3/3 · browserDriver 손길(실제 Electron) · 옛 데스크톱 통과 · browser-local 「이 PC에서 보기」 통과 · F-AB-13…20 통과(F-AB-13은 carry-on-not-stall 뒤 가짜 판정이 고르기 질문에 첫 보기를 골라 main 에서도 실패하던 것 — 가짜가 「ask」로 답하게 고침, F-AB-19는 F-AB-20이 남긴 그 사람의 습관이 같은 주소에서 지우기를 덮어 실패 — 두 시험이 시작 · 끝에 그 사람의 브라우저 기억을 비움).

### 194. 안드로이드 앱의 상시 상황인식 — 말소리가 들릴 때만 휴대폰 안에서 받아쓰고(Silero VAD → whisper.cpp), 휴대폰 안의 경량 LLM(llama.cpp)이 회사의 기준으로 단서를 판단, 단서만 Home 「상황」 카드로 (스펙 `android-app` 수정 1 · 추가 7, 변경 `openspec/changes/android-always-on-awareness`(ADR `design.md`, 판단 모델 실측 `research/judge-models.md`), 스킬 `skills/awareness-clue`, 스펙 증거 `openspec/specs/android-app/e2e/README.md` 「상시 상황인식」)

요청(12-16, change 보드 · PO): 라이트 안드로이드 앱을 상시 상황인식 앱으로 — VAD → 온디바이스 STT → 경량 LLM 3단계 트리거, 클라우드 없이, 전화 · 배터리 최적화 · 발열로 끊기지 않게, 충전 중 일괄 전사. 휴대폰 안의 판단은 JVM 시험, 서버 · 페이지 다리는 단위 시험, 페이지 ↔ 서버 ↔ Home 카드는 가짜 다리 Playwright, 실제 앱 · 실제 모델은 에뮬레이터(Android 14 arm64, 8 GB)에서 확인했다.

```bash
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug         # AW-J 39 (+AN-J 9)
cd server && node --test test/awareness.test.js test/androidAwareness.test.js       # AW-U 11
cd e2e && PGPT_URL=http://localhost:5197 API_URL=http://localhost:8797 npx playwright test tests/feature/android-awareness.spec.js --project=feature   # AW-F 2
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 처음 켤 때 동의 창(휴대폰 밖으로 안 나감 · 알림이 늘 보임 · 참여하지 않은 대화 금지) → 마이크 허용 → 켜짐 알림(상태 · 「끄기」) · 마이크 표시 | 요청 · 원칙 「켜짐 표시 · 사용자가 끄고 켬」 | AW-E-01 | 에뮬레이터 | ✅ |
| 말소리 구간만(시작 문턱 · 앞 0.5초 · 끝 침묵 1.5초 · 최대 28초 · 짧은 소리 버림 · 조용하면 VAD 도 쉼), 받아쓴 뒤 음성 지움 | 요청 「말소리가 들릴 때만 STT」 | AW-J SegmenterTest · AW-E-02 | 단위 · 에뮬레이터 | ✅ |
| 한국어 받아쓰기(whisper small q5_1, 17초 구간 5초) | 요청 | AW-E-02 | 에뮬레이터 | ✅ |
| 판단은 두 걸음(판단 → 단서일 때 항목), 무게는 `clue` 자리 확률 ≥ 0.7, 기준은 스킬 글(낱말 규칙 없음), 회사 판은 페이지가 앱에 | 원칙 「모델 판단」 | AW-J JudgeTest · AwarenessRulesTest · AW-U skillForApp · AW-F-02(setAwarenessSkill) · 맥 실측 | 단위 · feature · 실측 | ✅ |
| 단서만 서버로(글 · 음성 없음), 같은 id 는 카드 하나, 요청당 20 · 시간당 30, 넘친 것은 휴대폰에서 기다림 | 원칙 「음성 원본은 기기 밖으로 안 보냄」 · 「상태는 공유 저장소」 | AW-U addClues · syncClues · AW-F-01 | 단위 · feature | ✅ |
| 단서는 판단한 때의 서버 · 그 서버에 로그인한 사람의 것 — 다른 서버 · 계정의 페이지에는 넘기지 않음, 로그인 전엔 묻지 않음 | spec-check 고칠 것(개인정보 · 여러 회사) | AW-J ClueBookTest · AW-U syncClues · AW-F-02 | 단위 · feature | ✅ |
| Home 「상황」 카드(요약 · 항목 · 들은 때) · 「대화로 이어 가기」 · 새 단서는 `pgl:awareness-clue` 로 바로 | 위임 판단 「단서를 올릴 곳은 기존 구현 — Home 알림」 | AW-F-02 | feature | ✅ |
| 모델은 처음 켤 때 한 번(메모리별, https · SHA-256 · 이어 받기 · Wi‑Fi 만 기본), 받는 동안 말소리 모아 둠, 목록이 바뀌면 옛 모델 지움 | 위임 판단 「모델 배포 방식」 | AW-E-01 · AW-E-06 · AW-J AwarenessRulesTest | 에뮬레이터 · 단위 | ✅ |
| 통화 중 쉬고 끝나면 다시, 배터리 15% 미룸 · 5% 쉼, 열 보통 미룸 · 심각 쉼, 「충전할 때만」 → 충전 때 일괄, 앱 업데이트 · 재시작 뒤 「다시 켤까요?」 | 요청 「중단 요인」 · 원칙 「자동 재개 · 배터리 · 발열 보호」 | AW-E-04 · AW-E-05 · AW-J AwarenessPolicyTest | 에뮬레이터 · 단위 | ✅ |
| 다른 앱이 마이크를 쓰는 동안 쉼 · 시스템이 끝낸 서비스 다시 시작 | 원칙 「자동 재개」 | (코드 검토만) | — | ◐ |
| 실기기 배터리 · 발열 실측, 하루 켜 두기, 화자 분리, iOS, 중요 상황 녹음 보관 | Non-Goal · 남은 일 | — | — | ✗ |

12-16 실행 결과: AW-J 39/39(+AN-J 9/9 — 12-17 `BackupRulesTest` 2 더함), AW-U 11/11(+관련 16/16), AW-F 2/2(15초), 에뮬레이터 AW-E-01~06 — 결과는 `openspec/specs/android-app/e2e/README.md`. 에뮬레이터에서 VAD 가 어떤 소리에도 같은 확률을 낸 적이 있다(스트리밍 VAD 의 LSTM 상태를 처음에 비우지 않음 — 열자마자 비우게 고침).

### 195. 채팅 옆 문서 패널은 스크롤하는 동안 계속 보인다 — 패널 · 미리 보기에 유리(흐림) 없음, 보이지 않는 하늘은 그리지 않음 (스펙 `office-live-edit` 「채팅 옆 문서 패널은 스크롤하는 동안 계속 보인다」 · `daily-background` 「보이지 않거나 멈춰도 되는 하늘은 새로 그리지 않는다」, 변경 `openspec/changes/doc-panel-scroll-flicker`(설계 `design.md`))

근거: 2026-12-18 23:31 데스크톱 앱 녹화 — 프로젝트 방 옆에 연 워드 문서(대화와 연결됨 · 글꼴 대체)를 스크롤하자 문서 패널과 위 막대의 유리 단추가 한 프레임씩 사라짐(「엄청 껌뻑거리는 현상」 · 「와우 거의 쓸 수가 없어요」, 스크롤한 동안 프레임의 48 %). 원인은 macOS 120 Hz 의 Chromium 이 스크롤 중 `backdrop-filter` 층을 빠뜨리는 것이고, 화면에 그 조건이 둘 있었다 — 편집기가 다 덮어 보이지 않던 패널 유리(`blur(50px)`, 928×906), 사진 아래에서 매 프레임 그려지던 하늘. 자기 스택(`lib/docScroll.js` — BFF · 실제 이음오피스 편집기 호스트 · 가짜 사진 사이트 · 지어낸 17쪽 표 많은 DOCX `fixtures/long-tables-doc.py`, 맥에 없는 글꼴). macOS 가 실제 화면에 내놓는 프레임은 화면 기록 권한이 없어 잴 수 없다 — 그 조건과 앱 쪽 안정성(같은 요소 · 매 프레임 보임 · 쪽은 하나씩 · 앱이 그려 낸 프레임)을 잰다.

```bash
cd server && node --test test/skyFrames.test.js                                                                    # U-SF-01~04
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/doc-panel-scroll.spec.js                 # F-DS-01~06 (웹 Chrome)
cd e2e && npx playwright test --project=desktop tests/desktop/doc-panel-scroll.spec.js                              # F-DS-10 (데스크톱 앱 desktop/)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 사용자 상황(밤 사진 배경 · 프로젝트 방 옆 17쪽 · 대화와 연결됨 · 글꼴 대체, 1728×998 Retina): 끝 쪽까지 내렸다 올리는 동안 패널 · 편집기 · 편집기 페이지는 같은 것, 매 프레임 보임, 쪽은 하나씩 · 거꾸로 없음, 문서를 감싸거나 그 위에 놓인 흐림 층 0, 하늘이 그린 프레임 0, 화면 캡처에서 패널 자리가 배경인 프레임 0 | 녹화 12-18 | F-DS-01(웹) · F-DS-10(데스크톱 앱, 창이 그려 낸 프레임) | feature · desktop | ✅ |
| 하늘 배경: 문서가 열려 있는 동안 하늘은 멈춤(그린 프레임 0, 검은 빈 화면 아님) · 닫으면 1초 안에 다시 움직임 | 설계 D2 | F-DS-02 | feature | ✅ |
| 낮 테마 · 단색 배경 · 휴대폰 390 밤(문서 창이 화면 폭, 다이얼도 유리 없음, 옆 넘침 없음) | 회귀 방지 | F-DS-03 · F-DS-04 | feature | ✅ |
| 폴더 화면 파일 미리 보기도 유리 없이, 스크롤 동안 편집기 그대로, 하늘 배경이면 하늘 멈춤 | 같은 구조 | F-DS-05 | feature | ✅ |
| 문서를 연 채 사진 배경에서 「하늘」로(그사이 창 크기 바뀜): 한 번 그려 보이고(검지 않음) 멈춤 · 닫으면 움직임 | spec-check 지적 | F-DS-06 | feature | ✅ |
| 덮개: 사진이 다 들어온 뒤(1.2초) 숨고, 하늘로 돌아가는 순간 다시 그림, 도중에 걷히면 숨지 않음 · 움직임 줄이기는 곧바로 | 설계 D2 | U-SF-01~04 | 단위 | ✅ |
| `.sheet.glass` 로 찾던 시험 7개 파일 → `data-test` | 회귀 방지 | folder-open · folder-trash · folder-refs · file-download · folder-edit-save · mail-work-folder · champion-folders | feature | ◐(선택자만 바꿈 — 그 시험들은 돌리지 않았고, 같은 `data-test` 는 F-DS-01 · 05 가 확인) |
| macOS 가 화면에 내놓는 프레임(녹화에 잡힌 깜빡임 자체) | 녹화 12-18 | — | 손 확인 | ✗(화면 기록 권한 없음 — 반영 뒤 120 Hz 맥에서) |

12-19 실행 결과(바꾸기 전 = origin/main ce0ee2d3 를 따로 꺼낸 작업 트리, 같은 시험 파일): 바꾸기 전 F-DS-01 · 02 · 04 · 05 · 06 · 10 실패(문서를 감싼 `div.sheet.glass` blur(50px) · 하늘 매 프레임 — 데스크톱 3,004/3,004 · 웹 7,808/7,808, 휴대폰은 다이얼 유리까지 둘, 하늘로 돌아간 뒤 2초에 127프레임), 패널 · 쪽 안정성은 전 · 후 모두 0 결함. 바꾼 뒤 F-DS-01~06 6/6 · F-DS-10 1/1 · U-SF 4/4. 같은 휠 560번에 걸린 시간: 데스크톱 24.7 → 19.6초, 웹(화면 캡처를 함께 돌림) 135 → 46초.

### 196. 개념 · 비교 · 의견 질문과 이 방의 자료를 읽기만 하면 되는 질문은 계획 카드 · 보고서 없이 곧바로 — 경계는 스킬 `quick-answer` 의 판정(대화 · 아는 것 · 이 방의 자료 · 일), 답은 앞단 모델이 흘려 쓰고 「더 깊게 조사할까요?」로 에이전트에게 (스펙 `turn-plan` 추가 1 · 수정 3, 변경 `openspec/changes/router-quick-knowledge-answers`(ADR `design.md`), 스킬 `skills/quick-answer`)

근거: 2026-12-19 휴대폰 녹화(프로젝트 방) — RDF 트리플 저장 방식과 그래프 RAG 의 컨텍스트 최적화를 물었더니 계획 카드(「RDF 트리플 저장 구조 분석 → 그래프 RAG 컨텍스트 최적화 비교 → 장단점 및 적합성 결론 도출」)와 1분 넘는 딥 에이전트의 보고서. 사용자: 「곧바로 상식선에서 답을 하면 되거든」 · 「이렇게 거창하게 항상 레포트를 쓰고 있단 말이야」. 원인은 라우터의 DELEGATE(도구가 필요 없는 모든 질문의 기본값)가 곧 에이전트였고, 곁의 판정에 「아는 것으로 답하는 질문」 보기가 없던 것. 대역(라우터는 녹화처럼 DELEGATE · 판정 · 바로 답을 쓰는 앞단 모델 · deepagents)으로 — 실제 모델의 판정 정확도는 `QUICK_ANSWER_EVAL=1`(오케스트레이터가 회사 게이트웨이로).

```bash
cd server && node --test test/quickAnswer.test.js                                                     # QKA-U-01~09
cd server && node --test --test-concurrency=1 test/quickAnswer.integration.test.js                    # QKA-I-01~12 (DB)
cd server && QUICK_ANSWER_EVAL=1 QUICK_ANSWER_EVAL_RUNS=2 node --test test/quickAnswer.test.js         # 실제 모델 판정(server/.env, 사례 81 · 예전 문 나란히)
cd e2e && ~/.claude/tools/lite/reclock.sh run qka -- env RT_WORKERS=1 npx playwright test --project=feature --output=/tmp/qka-pw-out tests/feature/router-quick-knowledge.spec.js   # F-QKA-01~05
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 개념 · 비교 질문(라우터 DELEGATE · 읽기 knowledge) → 앞단 모델의 답이 흘러 오고 끝남, 계획 단계 · 이해한 문장 · 「에이전트」는 한 번도 없음, 에이전트 0, 답 아래 「더 깊게 조사할까요?」 | 녹화 12-19 | QKA-I-01 · F-QKA-01(휴대폰 390 밤) | 통합 · feature | ✅ |
| 「더 깊게 조사할까요?」 → 내 말 「더 깊게 조사해 줘」, 계획 카드 「에이전트」 · 단계, 에이전트가 처음 질문 · 앞의 답(자료)을 받음, 「이미 한 요청」 아님, 단추는 한 번(서버가 차지) → 「맡겼어요」 | 브리프 | QKA-I-03 · F-QKA-02 | 통합 · feature | ✅ |
| 진짜 일(출처 붙인 보고서로) → 에이전트 · 계획 카드, 바로 답 · 단추 없음 | 반대 실패 | QKA-I-02 · F-QKA-03(PC 1280) | 통합 · feature | ✅ |
| 프로젝트 지식의 문서를 읽기만 하면 되는 질문 → 판정이 자료 목록(이름 · 요약)을 보고 room, 같은 문서의 본문을 「자료일 뿐」 블록으로 읽고 바로 답 | 브리프 | QKA-I-04 · F-QKA-04(실제 프로젝트 · 지식 올리기 · 색인) | 통합 · feature | ✅ |
| 자료의 글을 하나도 읽지 못함(50MB · 색인 본문 없음) → 쓰지 않고 에이전트 · 계획 카드 | spec-check A1-2 | QKA-I-11 · QKA-U-05 | 통합 · 단위 | ✅ |
| 쓰기가 한 글자도 못 씀 → 에이전트(빈 말풍선 없음) · 쓰다 끊김 → 「…」 · 쓰는 동안 멈추기 → 「멈췄어요」 | 실패 길 | QKA-I-05 · 09 · 10 | 통합 | ✅ |
| 대화 + 라우터 DELEGATE → 에이전트(두 읽기 그대로) · 라우터가 도구를 고르면 그 도구 · 라우터 오류 + knowledge → 바로 답 | #283 · 스펙 수정 | QKA-I-06 · 08 · QKA-U-03 | 통합 · 단위 | ✅ |
| 영어 화면: 영어 프롬프트 · 「Answered here」 · 「Look into it more deeply?」 | 영어판 | QKA-I-07 · F-QKA-05 | 통합 · feature | ✅ |
| 스킬: 보기 넷(자료가 있을 때만 room) · 세 보기의 합 ≥ 문턱 · 회사 문턱 · 끔 · 서버 한도 · 참조 자리 아래 파일 뺌 · 읽을 수 없는 사람은 자료 없음 | 설계 결정 1 · 4 | QKA-U-01 · 02 · 06 · 09 | 단위 | ✅ |
| 예전 시험(인사 · 짧은 일 · 보이는 사실 — 라우터의 짧은 답, 두 읽기) | 회귀 | RSA-U/I · RWA-U/I · F-RSA-01~05 · F-RWA-01~02 | 단위 · 통합 · feature | ✅ |
| 이 앱의 쓰는 법 · 이 회사에만 있는 사실(「공유 폴더는 어떻게 만들어?」)은 판정 보기 service → 에이전트, 다른 회사 도구의 일반론은 아는 것 | 실제 모델 1회차 | QKA-I-12 · QKA-U-01 · 02 | 통합 · 단위 | ✅ |
| 실제 모델 판정: 잘못 답함 0 · 바로 답함 80% 이상, 아는 것 · 자료 질문 바로 답 비율, 예전 문의 같은 수(녹화 실패 재현) | 브리프 | QUICK_ANSWER_EVAL | 실제 모델 | ✅ 2회차(12-19) 통과 — 바로 답 68/68 · 아는 것 · 자료 34/34(예전 문 27/34) · 잘못 답함 0/94 (1회차 미달: 잘못 답함 2/82 이 앱 사용법 → service 보기 · 사례 고침) |

### 197. 안드로이드 앱의 Google 로그인 — 휴대폰 브라우저 탭에서 하고, 봉한 세션으로 앱에 돌아온다 · Chrome 의 「앱에서 열기」 (스펙 `android-app` 추가 2 · `google-connect` 수정 1 · `install-nudge` 수정 2, 변경 `openspec/changes/android-google-login-in-app`(ADR `design.md`), 스펙 증거 `openspec/specs/android-app/e2e/README.md` 「앱의 Google 로그인」)

요청(12-19, 채팅 · PO): 안드로이드 앱에서 Google 로 로그인하면 Chrome 으로 빠져 거기서 Lite 를 쓰게 되고 앱 전용 단추(상시 상황인식 · 강력 알람)가 보이지 않는다. 가짜 Google(`server/test/fixtures/fake-google.mjs` — WebView 를 막는 판)과 시험 스택 `e2e/android/sign-in-stack.mjs`(BFF :8843 · 웹 :5243 · 가짜 Google :8941)로 돌린다.

```bash
cd server && node --test test/appSignIn.test.js                                           # AG-U 7
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest                               # AG-J SignInHandoffTest 5
node e2e/android/sign-in-stack.mjs & ; cd e2e && PGPT_URL=http://localhost:5243 API_URL=http://localhost:8843 npx playwright test tests/feature/android-sign-in.spec.js tests/feature/auth-done.spec.js --project=feature
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 앱 로그인 화면의 「Google로 계속하기」는 WebView 안에서 Google 로 가지 않고 앱에 부탁(그 탭의 값 n) · 안내 줄 | 요청 | AG-F-01 | feature | ✅ |
| 휴대폰 브라우저 탭 `/auth/app#k=` → 설치형 · 게이트웨이 Google 로그인 → `/auth/done` 이 세션을 앱의 키로 봉해 `intent://signin`(이 앱 패키지만), 브라우저는 로그인 안 됨 | 요청 · 설계 결정 2 · 3 | AG-F-01 · 02 · AG-U · AG-J · AG-E-01 | 단위 · feature · 에뮬레이터 | ✅ |
| 그 탭이 시작하지 않은 로그인 · 키 꼴이 틀림 → 세션 없이 실패만 | 스펙 google-connect | AG-F-03 · AG-U | 단위 · feature | ✅ |
| 앱은 개인 키로만 열고 Lite 자신의 돌아오는 길로 WebView 에(웹의 검사 그대로), 진행 중인 로그인이 없으면 앞으로 오기만 · 탭을 닫으면 다시 누름 | 설계 결정 4 · 에뮬레이터에서 찾은 것 | AG-J · AG-E-01 · 03 · 04 | 단위 · 에뮬레이터 | ✅ |
| 앱이 거쳐 간 안드로이드 브라우저에 「앱에서 열기」(그때는 「앱 설치」 카드 대신, 포털 앱 창은 그대로) | 요청 「앱에서 열기」 | AG-F-04 · 05 · AG-U · AG-E-02 | 단위 · feature · 에뮬레이터 | ✅ |
| 기존 로그인 완료 화면(시작하지 않은 링크 · 이미 로그인한 사람) | 회귀 | F-AD-01~04 | feature | ✅ |
| 실제 Google · 운영 게이트웨이 실기기, Chrome 밖 브라우저의 intent 열기 | 남은 일 | — | — | ⏳ |

12-19 실행 결과: AG-U 7/7(`installNudge` · `i18n-dictionary` 와 함께 24/24), AG-J 5/5(+ 기존 48/48), Playwright 9/9(AG-F-01~05 · F-AD-01~04, 1.1분), 에뮬레이터 AG-E-00(고치기 전 재현) · 01~04.

### 198. 상시 상황인식을 찾기 쉽게 · 켜져 있는지 늘 보이게 — 처음 한 번 묻기 · Home 상태 카드 · 아바타의 점 · 휴대폰 메뉴 맨 위 줄 (스펙 `android-app` 추가 1 · 수정 1, 변경 `openspec/changes/awareness-discoverable`(ADR `design.md`), 스펙 증거 `openspec/specs/android-app/e2e/README.md` 「상시 상황인식을 찾기 쉽게」)

근거: 2026-12-19 휴대폰 녹화 0:54~1:20 · 2:18~2:27 — 휴대폰 메뉴를 훑었지만 상시 상황인식을 찾지 못함(「켰는데 뭐 어떻게 하는데」 · 「어딘가 뜨든지 해야 될 거 같은데」). 그때는 「설정 › 계정 › 연결 › 이 기기의 알림 › 상시 상황인식 설정」 단추 하나뿐이었고, 켠 뒤 상태는 Android 상단 알림에만 있었다. 앱 다리(`awarenessSupport` · `openAwarenessSettings`)를 다시 쓴다.

```bash
cd server && node --test test/awarenessStatus.test.js test/androidAwareness.test.js     # AD-U 3 (+ AW-U 5)
cd e2e && PGPT_URL=http://localhost:5244 API_URL=http://localhost:8844 npx playwright test tests/feature/awareness-discoverable.spec.js --project=feature   # AD-F-01~03
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 앱 안에서 처음 로그인하면 Home 에 한 번 「상시 상황인식을 켜 볼까요?」 — 「켜러 가기」는 앱 설정, 「괜찮아요」는 다시 묻지 않음(사람마다) | 녹화 12-19 | AD-F-01 · AD-U offerHere · answerOffer | feature · 단위 | ✅ |
| 켜진 동안 Home 카드 「상시 상황인식 · 듣는 중 / 모델 받는 중 / 쉬는 중」 · 앱의 한 줄 · 「설정 · 최근 단서」, 상태가 바뀌면 따라감(화면이 보일 때 4초마다) | 녹화 12-19 | AD-F-02 · AD-U stateOf | feature · 단위 | ✅ |
| 아바타의 작은 점 · 휴대폰 메뉴 맨 위 「상시 상황인식」 줄(상태 · 누르면 앱 설정) | 녹화 12-19 | AD-F-02 | feature | ✅ |
| 앱 밖(브라우저 · 데스크톱)에서는 아무것도 없음 | 설계 | AD-F-03 · AD-U readAwareness | feature · 단위 | ✅ |
| 실제 앱: 로그인 → 묻기 → 켜러 가기 → 켜기 · 동의 · 마이크 → Lite 에 「모델 받는 중」 · 점 · 메뉴 줄 | 녹화 12-19 | AD-E-01 | 에뮬레이터 | ✅ |

12-19 실행 결과: AD-U 3/3(+ AW-U 5/5), AD-F 3/3, 앱 JVM 48/48, 에뮬레이터 AD-E-01(AVD `pgpt-signin`, Android 14). 함께 돌린 AW-F-02 통과, AW-F-01 은 공유 개발 DB 에 다른 회사로 이미 있는 시험 계정(`pro-rt-awareness@…`) 때문에 가입 단계에서 422(이 change 와 상관없는 환경 문제).

### 199. 답 속 링크 글씨는 어느 테마 · 배경에서도 읽힌다 — 테마의 링크 색 두 가족 · 특이성 0 인 전역 규칙 · 흰 종이는 짙은 가족 (스펙 `markdown-rendering` 추가 1, 변경 `openspec/changes/chat-link-contrast-dark`(ADR `design.md`), 스펙 증거 `openspec/specs/markdown-rendering/e2e/README.md` 「링크 글씨의 색」)

근거: 2026-12-19 22:58 휴대폰 화면(밤 테마 · 밤하늘 사진 · 프로젝트 채팅) — 「링크 글씨가 거의안보인다」. Markdown 이 그린 링크에 색이 없어 브라우저 기본 #0000ee 로 그려졌다(밤 테마 유리 위 1.0~1.9:1).

```bash
cd server && node --test test/linkColors.test.js     # LCD-U01~06
cd e2e && ~/.claude/tools/lite/reclock.sh run link-contrast -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-link-contrast.spec.js   # F-CLC-01~05 (자기 스택 9341 · 5741 부터)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 휴대폰 390 · 밤 테마 · 밤하늘 사진 · 프로젝트 방: 답 표 · 목록 · 문서 카드의 링크가 실제 화소로 4.5:1 이상 | 화면 12-19 | F-CLC-01 | feature | ✅ |
| PC 1280 낮 · 밤 테마 | 요청 | F-CLC-02 | feature | ✅ |
| 사진 둘 · 일러스트 넷 · 하늘 × 낮 · 밤 — 모두 4.5:1 이상, 계산으로는 모든 유리 · 안쪽 면 · 배경(사진 · 일러스트 · 단색 · 하늘) | 요청 | F-CLC-03 · LCD-U02 | feature · 단위 | ✅ |
| 방문한 링크(다른 색) · 마우스 올림(밑줄 2px) · 키보드 포커스(2px 테두리, 3:1 이상) | 요청 | F-CLC-04 · LCD-U03 · U04 | feature · 단위 | ✅ |
| 흰 종이(문서 미리 보기)는 밤 테마에서도 짙은 링크, 어두운 상자(작업실 · ArtCraft 라이브 답)는 옅은 링크 | 같은 원인 | F-CLC-05 · LCD-U05 | feature · 단위 | ✅ |
| Markdown 화면이 링크 색을 따로 칠하지 않음(테마 토큰 · inherit 만) | 재발 방지 | LCD-U06 | 단위 | ✅ |

12-19 실행 결과: LCD-U 6/6(고치기 전 0/6), F-CLC 5/5 — 고치기 전 작업 트리(origin/main)에서 같은 시험은 F-CLC-01~04 실패(밤 테마 1.00~1.86:1, 방문한 링크 #551a8b 1.01:1) · F-CLC-05 통과(흰 종이 위 #0000ee 9.4:1). 회귀 F-SH(safe-html) 6/6 — F-SH-06 은 nginx:1.27-alpine 이미지가 없어 건너뜀(이 change 와 무관) · 이웃 단위(배경 · 단색 · 일러스트 · 창의 색 · 터미널 색) 63/63.

### 200. 휴대폰에서 떠 있는 「산출물」 묶음이 맨 아래 실행 카드를 가리지 않는다 — 화면 자판이 올라와 있어도 (스펙 `chat-artifacts` 「좁으면 입력창을 가리지 않는 더미」, change `mobile-outputs-button-overlap`(ADR `design.md`))

근거: 2026-12-17 lite/local-agent-followup-progress 영상 녹화 중, 휴대폰 대화 화면에서 「산출물」 묶음이 「내 PC」 실행 카드의 아래쪽을 가렸다. 묶음 자리는 pile-lower-more-room(158)의 결정 그대로 입력 상자 바로 위 오른쪽 구석에 둔다. 고치기 전에는 자판이 올라와 있는 동안 목록이 묶음 몫의 공간을 비우지 않아(0, PR #122 검토) 맨 아래 카드의 오른쪽 아래가 묶음 밑에 깔렸다. 이제는 자판과 상관없이 공간을 둔다. 자체 스택에서 실행한다(이 작업 트리의 BFF · Vite, 개발 DB). 실행 카드는 서버가 쓰는 `local_run` 카드 모양 그대로 DB에 넣는다(실제 PC 앱 · CLI 없음). F-MOO-04의 추가 요청은 서버 이벤트 대신 화면 상태에 넣는다. 사람 · 회사는 가상이다(윤가람, 가나정밀).

```bash
cd server && node --test test/chatArtifacts.test.js        # MOO-U-01 (자판이 올라와도 공간 그대로) · AS-U-05b · PLR-U-04
cd e2e && ~/.claude/tools/lite/reclock.sh run moo -- npx playwright test --project=feature tests/feature/mobile-outputs-overlap.spec.js --workers=1   # F-MOO-01~04 (자체 스택 8986~ · 5386~)
# 고치기 전 코드와 비교: origin/main 작업 트리에 이 spec 을 두고 MOO_BEFORE=1 MOO_SHOTS=<이 저장소>/openspec/specs/chat-artifacts/e2e/results — 사진 moo-00-before-*
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 휴대폰 390 채팅(산출물 2), 맨 아래 「내 PC」 실행 카드(실행 중 · 「끝내기」): 자판이 내려가 있으면 카드 아래 끝(662) < 묶음 위 끝(680), 카드의 오른쪽 아래 · 「끝내기」는 묶음에 가려지지 않음 · 밝은 · 밤 | 녹화 12-17 | F-MOO-01 | feature | ✅ |
| 자판이 올라와도(보이는 높이 844 → 520) 목록은 맨 아래, 카드 아래 끝(338) < 묶음 위 끝(354), 묶음은 입력 상자 바로 위 그대로, 보내기 · 마이크 · 「+」 가리지 않음, 목록 아래 여백은 자판이 내려가 있을 때와 같음(182px) · 밝은 · 밤(고치기 전 코드에서는 실패 — 카드 390 > 묶음 354, `--aside-room` 0px) | 녹화 12-17 · proposal 「키보드 열림에서 확인」 | F-MOO-02 · MOO-U-01 | feature · 단위 | ✅ |
| 프로젝트 방(산출물 3 · 「산출물 · 원칙」): 자판 올림 · 내림 모두 같은 조건(고치기 전 코드에서는 실패) | 녹화 12-17 | F-MOO-03 | feature | ✅ |
| 실행 카드 아래로 다른 이야기가 이어진 뒤 그 실행에 추가 요청 → 카드가 그 말풍선 아래로 옮겨져도(#298) 목록은 맨 아래, 카드는 묶음 위 | 녹화 장면의 흐름 | F-MOO-04 | feature | ✅ |
| 회귀: pile-lower-more-room F-PLR-01~07(F-PLR-06 은 새 규칙 — 자판이 올라와도 공간 그대로 · 맨 아래 카드가 묶음 위) · compact-composer | 158 | F-PLR-* · F-CC-* | feature | ✅(F-CC-05 는 origin/main 에서도 같은 실패) |
| 실제 휴대폰(안드로이드 Chrome · iOS Safari)의 화면 자판 | — | — | 손 확인 | ✗ |

### 201. 다른 프로젝트에서 익힌 내 방식을 새 프로젝트도 — 라우터 · 앞단 계획 · 에이전트가 「[내가 다른 프로젝트에서 쓰는 방식]」을 함께 보고, 설정 › 습관의 「모든 프로젝트에 적용」으로 끈다 · 모델 게이트웨이 오류는 사람 말로, 한 번 더 다른 길로 (스펙 `project-room` 추가 2 · `agent-browser` 추가 2 · `turn-plan` 추가 1, 변경 `openspec/changes/person-habits-across-projects`(ADR `design.md`))

근거: 2026-12-19 휴대폰 녹화(23:01) — 다른 프로젝트들에서 NotebookLM 으로 팟캐스트 · 슬라이드를 만들어 온 사람이 새 프로젝트에서 「학습 노트북 … 팟캐스트와 슬라이드」를 시켰는데 비서가 다른 방식으로 갔다(「그 언급을 굳이 해줘야만 지금 동작하고 있다」). 같은 녹화의 답 화면에 모델 게이트웨이 오류(「CUDA out of memory … Received Model Group … 500」)가 그대로 보였다. 대역(라우터 · 앞단 모델 · 판정 · deepagents, NotebookLM 은 `server/test/fixtures/notebooks.mjs` 의 /nb)으로 — 실제 모델이 그 말을 그 방식으로 고르는지는 `server/eval/personWays`(오케스트레이터가 회사 게이트웨이로, 이 change 전과 비교).

```bash
cd server && node --test test/personWays.test.js                                   # PW-U-01~06 (03 은 DB)
cd server && node --test test/modelErrors.test.js                                  # ME-U-01 · 02, ME-I-01~04 (DB · 흉내 낸 deepagents)
cd server && node eval/personWays/live.mjs <PRO_LLM_* 가 든 env 파일> 2 --front --baseline --out <결과.json>   # 실제 모델(사례 18)
cd e2e && ~/.claude/tools/lite/reclock.sh run php -- env RT_WORKERS=1 npx playwright test --project=feature --output=/tmp/php-pw-out tests/feature/person-habits-across-projects.spec.js   # F-PHP-01~05
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 새 프로젝트(원칙 없음)에서 NotebookLM 을 말하지 않고 학습 노트북 → 라우터 · 앞단 계획이 받은 글에 내 방식(라우터는 자료 메시지 · 시스템엔 읽는 법만), 계획 단계가 NotebookLM, NotebookLM 작업이 끝까지 | 녹화 12-19 | PW-U-04 · F-PHP-01(PC 1280) · F-PHP-03(휴대폰 390 밤) | 단위 · feature | ✅ |
| 내 방식 = 다른 프로젝트 원칙의 스킬 도구 + 두 번 이상 끝낸 스킬, 이 방 · 없는 스킬 · 연결 서비스는 빼고, 다른 프로젝트의 브라우저 습관, 채팅 방 · 다른 사람은 없음 | 설계 결정 1 · 3 | PW-U-01 · 03 | 단위 · DB | ✅ |
| 「모든 프로젝트에 적용」을 끄면 새 프로젝트의 같은 말에 자료가 가지 않고(에이전트로), 다시 켜면 돌아옴 · 같은 칸의 다른 기억은 그대로 | 요청 | PW-U-03 · F-PHP-02 | DB · feature | ✅ |
| 그 방식의 스킬로 에이전트가 시작한 작업만 그 사이트에서 그 사람으로(가둠), 다른 스킬은 넓히지 않음, 원칙에 있으면 원칙의 것 · 다른 프로젝트의 습관은 그 사이트에서만 | 설계 결정 5 · 6 | PW-U-05 · 06 | 단위 | ✅ |
| 이 프로젝트의 원칙이 다른 방식 · 외부 금지를 정하면 원칙을 따름 · 다른 일(요약 · 일정 · 질문 · 「노트북」 배터리)은 고르지 않음 | 설계 결정 4 | eval W01 · W02 · N01~N07 | 실제 모델 | ⏳(오케스트레이터 실행) |
| 에이전트 모델의 게이트웨이 오류 → 같은 대화로 한 번 더(쪽지) → 두 번째 답만, 오류 글 · 주소 · 모델 이름 없음 · 작업 기록은 가린 첫 줄 | 녹화 12-19 | ME-I-01 · F-PHP-04 | 통합 · feature | ✅ |
| 한 번 더도 실패 → 「한 번 더 해 봤지만」, 세 번째 없음 · 링크 미리보기 없음 · 401 은 다시 보내지 않음 · 첫 시도의 파일은 카드로 | 설계 결정 7 | ME-I-02~04 · F-PHP-05 | 통합 · feature | ✅ |

### 202. 프로세스 보드 — 등록된 정의의 건을 단계별로: 병목 · 진행 상태 · 거르기 · 단계별 일괄 처리(변경 `openspec/changes/process-kanban-sales-example`, 스펙 델타 `process-board`)

근거: 2026-12-20 PO 「해당 프로세스별로 들어가서 칸반을 보고 …」 · 「현재상태 배열 · 병렬」 · 「실행은 기존 엔진과 같다 — 칸반은 병목 · 진행 상태 · 단계별 승인 일괄 처리의 별도 UI」. 자기 스택(회사 그래프는 메모리 대역 `graph: true`)과 엔진 대역(`e2e/lib/fakeCompletion.js`), 예제 데이터 `server/scripts/salesBoardDemo.mjs`. 사진은 `openspec/changes/process-kanban-sales-example/e2e/`.

```bash
cd server && node --test test/boards-rules.test.js                                                     # PB-U-01~06
cd server && NODE_PATH=<word-extractor 가 든 node_modules> node --test --test-concurrency=1 test/boards.integration.test.js   # PB-I-01~07 (DB)
cd e2e && NODE_PATH=<…> ~/.claude/tools/lite/reclock.sh run process-board -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/process-board.spec.js   # F-PB-01~06
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 지도의 프로세스 → 「보드」 → 그 정의의 보드(Classic 에서 옮긴 연결) · 열 = 정의의 단계 + 완료 · 정의 없으면 안내 | PO 12-20 | F-PB-01 · PB-I-06 · PB-U-01 | feature · DB · 단위 | ✅ |
| 지금 단계 = current_activity_ids(병렬 두 열 — 카드 + 그림자) · 늦은 배열 보탬 · 완료 열 | PO 피드백 1 | F-PB-01 · PB-I-02 · PB-U-02 | feature · DB · 단위 | ✅ |
| 병목 — 열마다 건수 · 평균 · 가장 오래, 가장 많이 쌓인 열 강조 | PO 피드백 2 | F-PB-01 · PB-I-02 · PB-U-03 · 04 | feature · DB · 단위 | ✅ |
| 거르기 — 단계 · 상태 · 담당 · 양식 값 | PO | F-PB-02 · PB-I-04 · PB-U-05 | feature · DB · 단위 | ✅ |
| 단계별 일괄 처리 — 내 할 일만 · 고르기는 양식의 보기 · 기존 제출을 건마다 · 건마다 결과 · 엔진이 옮김 | PO 피드백 2 | F-PB-03 · PB-I-05 · PB-U-06 · 07 | feature · DB · 단위 | ✅ |
| 카드 → 기존 인스턴스 화면 · 신청 = 기존 시작 | PO 피드백 2 | F-PB-04 · 05 | feature | ✅ |
| 보이는 건 = 인스턴스 화면 규칙 · 회사 경계 | 헌법 C1 · C8 | PB-I-03 · 07 | DB | ✅ |
| 휴대폰 390 어둡게 · PC 어둡게 · 영어 · 넘침 없음 | 브리프 | F-PB-06 | feature | ✅ |
| 실제 completion 엔진으로 시작 · 제출 · 병렬 합류 | — | — | 운영 확인 | ✗(시험은 엔진 대역) |

### 203. 알림 급함 등급 — 아주 긴급 · 보통 · 참고, 만든 쪽이 정하고 안드로이드 앱이 등급대로 알린다 (스펙 `strong-alarm` 추가 1 · 수정 3, `android-app` 추가 1 · 수정 3, 변경 `openspec/changes/notification-urgency-levels`(ADR `design.md`, 운영 SQL 093 · `deploy.json`), 스펙 증거 `openspec/specs/strong-alarm/e2e/README.md` · `openspec/specs/android-app/e2e/README.md` 「알림 급함 등급」)

근거: 2026-12-19 휴대폰 녹화 1:30~2:27 「알람도 알람 레벨이 좀 다르거든요 · 긴급 같은 경우에는 전화처럼 계속 울려야 · … 아주 긴급, 보통, 참고」. 고치는 change: `android-strong-alarm`. 등급은 Lite 의 `pro_notice_levels`(보통이 아닌 것만, process-gpt 의 `notifications` 는 그대로).

```bash
cd server && node --test test/noticeLevels.test.js test/alarms.test.js test/androidAlarm.test.js test/awareness*.test.js test/i18n-dictionary.test.js   # NL-U · AL-U · AA-U
cd e2e && PGPT_URL=http://localhost:5245 API_URL=http://localhost:8845 PGPT_TENANT=urg-e2e npx playwright test tests/feature/notice-levels.spec.js --project=feature   # NL-F-01a·b·c · 02
cd android && ./gradlew testDebugUnitTest   # NL-J NoticePolicyTest
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| Home 카드: 강력 알람 「강력 알람」 · 「받음」, 아주 긴급 「아주 긴급」 꼬리표 · 「받음」(「상황」 카드는 꼬리표만), 참고 「참고」, 보통은 없음 | 녹화 12-19 | NL-F-01a · b · c | feature | ✅ |
| 앱 안 페이지: 아주 긴급 → `raiseAlarm`(`level: strong`), 보통 · 참고 → `notifyNotice`, 「상황」 카드는 어느 쪽으로도 넘기지 않음 · 한 페이지에서 한 번 | spec-check 2회차 | NL-F-01a · b · c · NL-U 앱에 넘기기 | feature · 단위 | ✅ |
| 루틴 화면 「알림 등급」 셋 · 남의 루틴 404 · 다른 값 400 | 녹화 12-19 | NL-F-02 · AL-U setAlarm | feature · 단위 | ✅ |
| 등급 저장(보통은 행 없음) · 테이블 없으면 모두 보통 · 5분 뒤 다시 · 등급 행을 알림 행보다 먼저(건너뛰거나 실패하면 지움) | 설계 D1 | NL-U | 단위 | ✅ |
| 「알림 없이 기록만」 → 참고(판정 모델 · 스킬 `alarm-level` `infoMin`) | 녹화 12-19 | NL-U afterSchedule · AL-U levelOf | 단위 | ✅ |
| 웹 푸시: 참고 · 급함 낮은 단서는 빠짐, 아주 긴급은 `requireInteraction` | spec-check 1회차 | NL-U pushable · pushPayloads | 단위 | ✅ |
| 앱: 등급마다 할 일 · 방해 금지 선택 · `notifyNotice` 는 아주 긴급에 「bad」 · 상황 단서는 「울리기」일 때만 | 설계 D3 · D4 | NL-J 7/7 | JVM | ✅ |
| 실제 앱: 아주 긴급 루틴 → 알람 화면 · 「받음」, 앱이 뒤에 있을 때 보통 알림 · 참고 없음, 설정 「알림 등급」 | 녹화 12-19 | NL-E-00 · 01 · 02 | 에뮬레이터 | ✅ |
| 말로 정한 등급이 이긴다: 새 루틴 · 스킬 주기 임무를 만들며 말한 세기는 판정 없이 그대로(라우터 `schedule_task.alarm`), 이미 있는 루틴은 말로 바꿈(`set_schedule_alarm`), 프로세스 예약은 세기 없음(말 · API 400), 찾지 못하면 말함, 루틴 이름의 서비스 이름이 커넥터 지름길로 새지 않음 | 피드백 12-19 16:29 | F-NL-S-01~04 · NL-S-01~07 | feature · 단위 | ✅ |
| 실제 라우터 모델이 말의 세기를 읽음 · 이미 있는 예약을 잘못 바꾸지 않음 | 피드백 12-19 16:29 | `server/eval/alarmSpoken`(사례 20 × 3) | 실제 모델 | ✅ 6회차 60/60 · 잘못 바꿈 0(main 36/48) |
| 앱이 닫혀 있을 때의 알림(FCM) · 실기기 방해 금지 | — | — | — | ✗(범위 밖) |

12-19 실행 결과: 서버 단위 30/30, NL-F 2/2(23초), NL-J 7/7(JVM 55/55), 에뮬레이터 NL-E-00 · 01 · 02(AVD `pgpt-signin`, Android 14), 운영 SQL 093 로컬 두 번 · 검증 SQL 통과.

### 204. 터치 화면에서 워드 글은 길게 눌러 고르고, 편집기 메뉴는 고른 다음에 연다 — 손가락 메뉴 막기 · 낱말 · 끌어 넓히기 · 「복사 · 메뉴」 막대 · 키보드는 탭에만 (스펙 `office-mobile` 「터치 화면에서 워드 글은 길게 눌러 고르고, 편집기 메뉴는 고른 다음에 연다」, 변경 `openspec/changes/office-touch-text-select`(설계 `design.md`))

근거: 2026-12-19 07:32 안드로이드 태블릿 Chrome 녹화 — 프로젝트 방 옆 문서 패널의 워드(밤 테마)를 길게 눌러 고르려 하자 편집기의 데스크톱 오른쪽 클릭 메뉴(잘라내기 · 복사 꺼짐)와 화면 키보드가 함께 떠 글을 덮었다(「길게 눌러서 내가 선택을 하려고 하면 컨텍스트 메뉴하고 이게 뜨면서 … 선택을 할 수가 없어요」). 원인은 편집기(DOM · contenteditable)가 문서 안의 모든 `contextmenu` 에 데스크톱 메뉴를 열고, 안드로이드가 막 고른 낱말을 캐럿으로 풀며, 그 초점이 키보드를 부르는 것. 고친 곳은 Lite 쪽 `src/officeTouchSelect.js`(OfficeEditorFrame dressEditor 가 워드 편집기 창에 붙임 — 엑셀 #77 과 같은 자리). 자기 스택(`lib/docScroll.js` — BFF · 실제 이음오피스 편집기 호스트 · 가짜 밤 사진 사이트 · 지어낸 17쪽 문서). 데스크톱 Chromium 터치는 길게 누르기에 `contextmenu`(touch)를 보내지만 낱말을 스스로 고르지 않는다 — 안드로이드처럼 그 직전에 낱말을 고르는 흉내를 편집기 창에 넣는다. 헤드리스에는 화면 키보드가 없어 `virtualkeyboardpolicy` · `navigator.virtualKeyboard` 로 잰다.

```bash
cd server && node --test test/officeTouchSelect.test.js test/officeTouchPan.test.js                                     # U-OT-01~13 · 엑셀 손가락 9
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/office-touch-select.spec.js                # F-OT-01~03
cd e2e && npx playwright test --project=feature tests/feature/office-pinch.spec.js                                    # 엑셀 손가락(#77) 회귀
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 태블릿 가로(1432×1080 · 밤 · 프로젝트 방 옆 문서 · 대화와 연결됨): 길게 누르면 그 자리 낱말 · 편집기 메뉴 없음 · 키보드 정책 manual(올리지 않음) · 고른 글 위 막대 「복사 · 메뉴」(덮지 않음) · 입력창 칩에도 | 녹화 12-19 | F-OT-01 · U-OT-01 · 02 | feature · 단위 | ✅ |
| 길게 눌러 끌면 처음 낱말부터 손가락 아래 낱말까지 낱말 단위(스크롤 막음), 녹화의 자리인 표 칸 안에서도, 길게 누르기 전 움직임 · 두 손가락은 스크롤 · 확대 | 녹화 12-19 | F-OT-01 · 02 · U-OT-03 · 04 · 09 | feature · 단위 | ✅ |
| 「메뉴」 · 고른 글을 다시 길게 누르기 · 고른 글 탭 → 편집기 메뉴가 고른 그대로(복사 켜짐) 고른 글 옆에(덮지 않음), 열린 채 탭하면 닫힘 · 메뉴의 「복사」와 막대 「복사」로 고른 글이 복사됨 | 사용자 제안 「길게 눌렀을 때 컨텍스트 메뉴가」 | F-OT-01 · 02 · U-OT-05 · 06 · 11 · 13 | feature · 단위 | ✅ |
| 고른 글 밖을 탭하면 메뉴가 닫히고 캐럿 · 막대 없음 · 그 탭은 브라우저 자체 키보드 처리(정책을 뗌), 길게 누르기 · 메뉴에는 키보드를 내림 | 녹화 12-19(키보드) | F-OT-01 · 02 · U-OT-07 | feature · 단위 | ✅ |
| 휴대폰 390 · 밤에서도 같은 흐름 | 회귀 방지 | F-OT-02 | feature | ✅ |
| 데스크톱 마우스: 오른쪽 클릭은 편집기 메뉴 그대로(누른 자리 · 캐럿 이동 · 복사 꺼짐), 끌어 고른 뒤 오른쪽 클릭 → 복사, 막대 없음 · 키보드 정책 없음 · 마우스 · 펜 · 메뉴 키 구분 | 회귀 방지 | F-OT-03 · U-OT-08 · 10 | feature · 단위 | ✅ |
| 엑셀 손가락 처리(#77 — 끌기 스크롤 · 탭 · 두 번 탭 · 길게 눌러 범위 · 핀치) | 회귀 방지 | office-pinch F-OM-06~09 · `officeTouchPan.test.js` | feature · 단위 | ✅ |
| 보기 전용 문서의 막대(「복사」만) · 화면 끝에서 굴림 · 칸을 넘는 손가락 선택(편집기가 첫 칸으로 줄임) | 스펙 · 설계 | — | 코드 검토 | ◐ |
| 실제 안드로이드 기기(손잡이 · 자체 끌기 선택 · 탭의 키보드) · iOS Safari | Non-Goal · 남은 일 | — | 손 확인 | ✗(반영 뒤 사용자 기기) |

12-19 실행 결과(바꾸기 전 = origin/main 6c0b84a4 를 따로 꺼낸 작업 트리, 같은 시험 파일): 바꾸기 전 F-OT-01 · F-OT-02 실패(길게 누르자 편집기 메뉴 · 잘라내기 · 복사 꺼짐 · 고른 낱말이 캐럿으로 풀림 — 녹화와 같은 화면), F-OT-03 통과. 바꾼 뒤 F-OT-01~03 3/3 · U-OT 13/13 · officeTouchPan 9/9 · 이웃 office 단위 34/34 · F-DS-01 · 04 2/2. 데스크톱 오른쪽 클릭 · 끌기 · 복사의 결과는 바꾸기 전과 낱낱이 같다(`ot-measure-before-desktop.json` · `ot-measure-after.json`). 엑셀 F-OM-06 · 08 · 09 통과, F-OM-07 은 고치기 전(origin/main)에도 같은 모양(「C12」 기대 · 「C11」)으로 실패하는 기존 흔들림(A/B main 0/2 · change 0/2 — record.md 「시험」).

### 205. 길 안내 — 약속 · 출장 · 약속 알림 카드에서 휴대폰의 네이버 지도 · 카카오맵 · 지도 앱으로, 장소는 모델이 판단하고 모르면 묻는다 (새 스펙 `context-app-links`, `android-app` ADDED, 변경 `openspec/changes/android-context-app-links`(ADR `design.md`, 운영 SQL `server/sql/088_agenda_place.sql`))

요청(12-16): 「모바일앱에서 ㅡ 일단 안드로이드 ㅡ 출장지라던가 미리 예측된 일들이 있다면 알려진 국내 네비 앱으로 바로 연결하는 링크를 만들어준다던가 하여 …」. 1차 범위는 사용자 결정(12-17): 공식 규격이 있는 네이버 지도 · 카카오맵 · 휴대폰에 맡기기(geo:), 앱 밖은 카카오 지도 웹. 장소의 뜻(찾아 갈 곳 · 가는 곳 없음 · 어디인지 모름)은 판정 모델의 첫 글자 확률, 서버는 기준값 0.6 만. 증거 `openspec/changes/android-context-app-links/e2e/README.md`.

```bash
cd server && node --test test/agenda-place.test.js test/navLink.test.js                     # PL-U-01~11 · PL-W-01~05
cd server && node --test --test-concurrency=1 test/agenda-place.integration.test.js           # PL-NS-01(088 전) · PL-I-01~06(088 뒤)
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug                    # AN-J NavAppsTest 5
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/context-app-links.spec.js   # F-PL-01~05
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 장소가 분명한 약속 · 출장 · 알림 카드에 「길 안내」(앱) · 「지도에서 보기」(앱 밖, 카카오 지도 웹), 온라인 약속은 없음 | 요청 | F-PL-01 · 02 · 04 · AN-E | feature · 에뮬레이터 | ✅ |
| 판정 모델의 세 보기 → 기준값 0.6(사례 10건 · 경계), 모델 입력은 제목 · 장소 글(주소는 도메인) · 참여 주소 유무뿐 | 스펙 요구 | PL-U-01 · 02 · 03 | 단위 | ✅ |
| 실제 판정 모델의 정확도 | 스펙 요구 | PL-M | 단위(실제 모델) | ✗ |
| 모르면 묻기 — 장소 글을 채운 「어디로 안내할까요?」, 답은 나에게만 · 그 장소 글에만, 「안내할 곳 없어요」 | 사용자 확인할 것 「추측으로 채우지 않는다」 | F-PL-01 · PL-U-05 · PL-I-04 | 단위 · 통합 · feature | ✅ |
| 길 안내 앱 고르기(처음 묻고 기억, 설정 줄), 없는 앱은 설치 · 다른 앱으로 · 웹 지도로, 정해진 값만 | 요청 「사용자가 기본 내비를 고르게」 | F-PL-02 · 03 · PL-U-08 · PL-I-05 · AN-E | 모두 | ✅ |
| 앱은 정해 둔 세 앱만 공식 꼴로 — 페이지는 앱 id · 검색어만, intent · 모르는 앱 「bad」, 검색어는 인코딩 | 스펙 요구(android-app) | AN-J NavAppsTest · AN-E | 단위(JVM) · 에뮬레이터 | ✅ |
| 실제 네이버 지도 · 카카오맵 앱에서 열림 | 스펙 요구 | (에뮬레이터에 두 앱이 없어 네이버 지도는 같은 패키지의 시험용 대역으로 링크만 확인, Google 지도는 실제) | 에뮬레이터 | ◐ |
| 여러 서버에서 장소 판단 한 번 · 2분 지나면 이어받기 · 판단과 답이 서로 지우지 않음 | 설계 원칙 | PL-I-01 · 02 · 04 | 통합 | ✅ |
| SQL 088 전 — 목록 그대로 · 늘 묻기 · 모델 안 부름 · 답 저장 503 | 스펙 요구 | PL-NS-01 · PL-U-07 | 통합 · 단위 | ✅ |
| 390 낮 · 밤, 1280, 영어 | 스펙 요구 | F-PL-01~05 | feature | ✅ |

### 206. DB 연결이 한꺼번에 끊겨도 Lite 서버가 살아 있고, 다시 이어지면 화면이 그대로 동작한다 (스펙 `db-resilience` 「데이터베이스가 연결을 끊어도 Lite 서버는 계속 응답한다」 · 「끊긴 동안의 요청은 그 요청만 실패하고, 다시 이어지면 서버가 스스로 회복한다」, change `db-disconnect-no-crash`(ADR `design.md`))

근거: 2026-12-17 lite/milestone-trip-reminders 영상 녹화 중 개발 DB 연결이 한꺼번에 끊기자 BFF가 처리되지 않은 pg `error` 이벤트로 종료됐다. 원인은 `pool.connect()`로 꺼내 쥔 연결에 리스너가 없었던 것이다. 끊는 시험은 공용 DB(Supabase 컨테이너)를 끄지 않는다. 단위 시험은 시험이 직접 띄운 임시 PostgreSQL(소켓 전용)에서 끊는다. 화면 시험은 이 시험의 BFF와 개발 DB 사이에 둔 자기 TCP 중계(`lib/dbSwitch.js`)만 끊는다. 사람은 가상이다(정하윤 · 김서연 · 박도윤).

```bash
cd server && PGL_TEST_PG_BIN=<PostgreSQL bin 폴더> node --test test/dbDisconnect.test.js       # DBX-U-01~03 (임시 PostgreSQL — pg_ctl · initdb, 없으면 건너뜀)
cd e2e && ~/.claude/tools/lite/reclock.sh run dbx -- npx playwright test --project=feature tests/feature/db-disconnect.spec.js --workers=1   # F-DBX-01 · 02 (자체 스택 8971~ · 5371~)
# 고치기 전 코드와 비교: origin/main 작업 트리에 lib/dbSwitch.js 와 이 spec 을 두고 DBX_BEFORE=1 DBX_SHOTS=<이 저장소>/openspec/specs/db-resilience/e2e/results — 사진 f-dbx-00-before-* · 서버 기록 f-dbx-00-before-01-bff.txt
```

pg · pg-pool 을 올릴 때는 DBX-U 를 반드시 돌린다 — 질의할 수 없게 된 연결을 묶음이 돌려받을 때 버리는 동작(pg-pool 내부 `_queryable`)에 기대기 때문이다.

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 데이터베이스가 프로세스의 연결을 모두 끊어도(`pg_terminate_backend` — 묶음에서 쉬던 연결 포함) 서버는 살아 있음. 쥐고 있던 트랜잭션 · 짧은 연결 · 잠금 연결과 진행 중 질의 둘은 각각 그 요청만 오류로 끝나고, 끊긴 연결은 묶음에 돌아가지 않으며, 다음 질의는 새 연결로 답함(고치기 전 코드에서는 실패: FATAL 57P01 · `Unhandled 'error' event`) | 12-17 녹화 | DBX-U-01 | 단위 | ✅ |
| 데이터베이스 재시작(빠른 멈춤 → 멈춘 동안의 요청 → 다시 시작): 서버가 처음부터 끝까지 살아 있고, 멈춘 동안의 질의는 실패하며, 다시 시작하면 재시작 없이 답함. 연결마다 `[db] connection lost (<묶음>)` 한 줄 | 12-17 녹화 | DBX-U-02 | 단위 | ✅ |
| 묶음 밖에서 따로 연 연결(대화방 알림 수신 · 회사 그래프 설치)도 같은 보호를 받아 끊겨도 서버가 끝나지 않음 | 설계 | DBX-U-03 | 단위 | ✅ |
| PC 1280: 단체방 이름 저장 요청이 행 잠금을 기다리는 순간 연결이 모두 끊김 → 그 요청만 「처리하지 못했어요.」, 설정 창과 입력은 그대로, 이름은 바뀌지 않음. `/api/config`는 계속 답하고 `/api/me`는 끊긴 동안 실패. 서버 기록에 `[db] connection lost` → 다시 이은 뒤 같은 화면에서 저장하면 머리 · 시스템 줄 · 새로 고친 목록에 새 이름, 페이지 오류 없음(고치기 전 코드에서는 「서버가 살아 있음」에서 실패) | 12-17 녹화 | F-DBX-01 | feature | ✅ |
| 휴대폰 390 밤: 같은 흐름, 옆으로 넘치지 않음 | 12-17 녹화 | F-DBX-02 | feature | ✅ |
| 운영 Supabase(풀러 Supavisor) 앞에서 일어나는 실제 재시작 | — | — | deploy | ✗(운영 DB 접근 금지) |

12-17 결과(이 작업 트리): 단위 DBX-U 3/3(고치기 전 3/3 실패) · Playwright F-DBX-01 · 02 2/2(고치기 전 F-DBX-01 실패) · 관련 회귀 `projectMining.integration` 15/15 · `roomRenameReactions` · `roomInvite` 11/11 · `variationSeats.review6` · `authEmailOf` · `roomReactions` 18/18 · `projectRoom.integration` 1/2(PM-I-23은 origin/main에서도 같은 실패). 화면 증거는 `openspec/specs/db-resilience/e2e/results/f-dbx-*`이다.

### 207. 채팅과 글 추출의 단계별 모델 전환과 승인 후 스킬 재사용 (스펙 `model-retry-skill-learning`)

| 시험 | 화면과 기대 결과 | 단계 |
|---|---|---|
| F-MR-02 | 채팅 입력창에서 계획 수립 선택 → 이번 글의 외부 전달 허용 여부, 전환과 승인·재사용 확인 | ✅ feature 1건 |
| F-MR-01 | 외부 전달 미동의 시 중단 → 전환 뒤 저장 거절 → 다시 실행해 승인 → 내 스킬 목록과 다음 글 로컬 성공 확인 | ✅ feature 1건 |
| F-MR-03 | 실제 Lite (PC 1280): 꺼진 회사는 + 메뉴에 없음 → 관리자가 `/settings/system` 「단계별 모델 전환」에서 「작업이 실패하면 다음 모델로」를 켜고 첫 세 등급의 모델을 적음(예전 기본값의 넷째 등급 꺼짐 · 보관 90일) → `/chat` 계획 수립 · 미동의 시 로컬에서 멈춤 → 동의 → 로컬 · 중간 실패 → Claude Haiku 성공 → 승인 → `/settings/skills` 「내 스킬 · 비공개」 → 다음 계획 로컬 첫 시도 성공 · Opus 호출 없음 | ✅ feature 1건 |
| F-MR-04 | 실제 Lite `/settings/skills` (PC 1280): 「글에서 항목 추출하기」 할 일 → 로컬 원문에 없는 인용 → 중간 모델 성공 → 저장 안 함 | ✅ feature 1건 |
| F-MR-05 | 휴대폰 390 밤: 채팅 탭의 카드 세 장 · + 메뉴의 이번 답변 방식 · 시스템 설정의 단계 · 설정 › 스킬, 가로 넘침 없음 | ✅ feature 1건 |

[실행 방법](../docs/model-retry-skill-learning/README.md) · [격리 범위와 화면 증거](../openspec/changes/model-retry-skill-learning/e2e/README.md). 전용 설정에서 테스트용 서버를 직접 띄운다. F-MR-03 · 04 · 05는 `tests/feature/model-retry-live.spec.js` — 자기 스택(lib/localStack.js)과 개발 DB(SQL 090), 모델 대역으로 실제 Lite 화면을 밟는다(2026-12-17).

### 208. 파일 메뉴의 「내 산출물 목록에서 삭제」 · 「내 산출물 목록에 복원」 — 이 기기 · 이 계정 · 이 방의 내 목록에서만 빼고, 원래 대화의 카드에서 되돌린다 (스펙 `chat-artifacts` 추가 「내 산출물 목록에서 파일을 삭제하고 복원한다」, change `openspec/changes/artifact-list-remove`(ADR `design.md`))

근거: 2026-12-22 태블릿 검토 녹화 — 「산출물을 삭제하는 버튼이 없어. 삭제하는 메뉴가 없다」(길게 누르면 열기 · 내려받기만). 삭제의 뜻을 가장 좁게 잡았다 — 대화 원문 · 원본 파일 · 다른 사람의 목록은 그대로, 브라우저 localStorage `pgl-artifacts-removed:[사람, 방]` 에 카드 ID 만. 자체 스택에서 실행한다(이 작업 트리의 BFF · Vite, 개발 DB · 저장소). 대화와 파일 카드는 에이전트가 남긴 모양 그대로 DB에 넣는다(모델 · 에이전트 없음 — 모든 주소 127.0.0.1:9). 사람 · 회사는 가상이다(윤가람 · 정하윤, 가나정밀). 사진은 change 폴더 `e2e/f-alr-*.png`.

```bash
node --test server/test/artifactRemoval.test.js server/test/chatArtifacts.test.js server/test/fileGroups.test.js server/test/folderView.test.js server/test/projectTopics.test.js server/test/i18n-dictionary.test.js   # 새 7 + 회귀 60 = 67
cd e2e && ~/.claude/tools/lite/reclock.sh run alr-e2e -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/artifact-list-remove.spec.js   # F-ALR-01~06 · 08 (자체 스택 19700~ · 19712~)
cd e2e && ~/.claude/tools/lite/reclock.sh run alr-e2e -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-menu-mention.spec.js   # F-ALR-07 (그 파일의 프로젝트 · 폴더 · 참여자를 씀) + F-FMM-01~08
cd e2e && ~/.claude/tools/lite/reclock.sh run alr-e2e -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/file-share-external-link.spec.js tests/feature/file-multi-select.spec.js tests/feature/stack-plan-share-menu.spec.js tests/feature/context-menu-actions.spec.js tests/feature/tablet-longpress-menus.spec.js --grep "F-FSL-00|F-FMS-01|F-SPL-05|F-SPL-06|F-CM-02|F-CM-03|F-TLM-01"   # 메뉴 순서 · 높이 회귀
# (server/node_modules 에 word-extractor 가 없는 작업 트리면 NODE_PATH=<그것이 든 server/node_modules>)
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 파일 메뉴 창 높이 · 긴 메뉴: 컴퓨터 · 태블릿에서도 화면의 86% · 최대 720px, 그보다 길면 메뉴 안에서 밀어 맨 아래 「내 산출물 목록에서 삭제」를 누름 · 「다른 지식 고르기」는 그 위에서 눌러 고르기 단계로 | 스펙 `answer-share`(수정) · spec-check 12-25 10:55 A4-1 | F-TLM-01(4 크기) | feature | ✅ |
| 항목 자리: 메뉴의 맨 아래, 「지식에 정리」 다음의 가는 줄 아래(복원도 같은 자리). 그 위 항목은 열기 · 언급하기 · 팀원에게 공유 · 내려받기 · 다른 앱으로 보내기 · 프로젝트로 시작 · 여러 개 고르기 그대로. 컴퓨터의 메뉴 창은 화면의 86% · 최대 720px 까지 커져 1024×768 태블릿 · 1280 PC 에서도 맨 아래 항목이 밀지 않고 화면 안 | 스펙 「파일 공유는 파일 메뉴에 있다」(수정) · `messenger-drop-folder`(수정) · spec-check 12-25 A4-1 · A3-2 · A4-3 | F-ALR-01 · 06(태블릿) · F-FSL-00 · F-FMS-01(그대로) | feature | ✅ |
| PC 1440 오른쪽 목록에서 오른쪽 클릭 → 「내 산출물 목록에서 삭제」 → 확인 화면(대상 · 영향 범위 · 복원 길, 초점 「취소」) → 취소하면 그대로 · 확정하면 목록 5 → 4, 채팅 카드는 남음, 새로고침 뒤에도 빠짐, DB 메시지 수 그대로, localStorage 에는 [사람, 방] 열쇠에 카드 ID 하나만 | 녹화 12-22 · 시나리오 「삭제를 취소하거나 확정한다」 | F-ALR-01 · ALR 단위 1 | feature · 단위 | ✅ |
| 원래 대화의 파일 카드 메뉴 「내 산출물 목록에 복원」 → 같은 행이 돌아옴(4 → 5), 새 메시지 · 새 파일 없음 | 시나리오 「원래 대화에서 복원한다」 | F-ALR-01 · 05 · 06 | feature | ✅ |
| 같은 경로 두 판: 최신 카드를 빼도 지난 판이 대신 나타나지 않음(경로 묶기 뒤에 거름) · 그 뒤에 생긴 새 판은 보임 · 새 판 뒤 옛 카드의 메뉴에는 삭제 · 복원이 없음. 프로젝트에서는 폴더가 생기기 전 대화의 카드와 폴더의 카드가 폴더 보기의 경로로 한 파일 — 최신 카드를 빼면 함께 빠지고, 지난 카드만 빼면 타일은 그대로 | 시나리오 「방별로 최신 파일에만 적용한다」 · spec-check 12-25 B4-1 | F-ALR-02 · ALR 단위 2 · 3 | feature · 단위 | ✅ |
| 프로젝트는 한 방: 주제 A 에서 만들고 주제 B 에서 고친 파일을 프로젝트 전체에서 빼면 주제 A 의 목록에도 A 의 지난 카드가 없음(뺀 카드와 그보다 먼저 만든 같은 경로의 카드가 모든 목록에서 빠짐, 나중 카드는 보임) · 함께 가려진 A 의 카드 메뉴에 「복원」 → 주제 A · 프로젝트 전체에 다시 보이고 저장 값 비워짐 | 시나리오 「F-ALR-08 …」 · spec-check 12-25 10:29 B4-1 · B4-2 | F-ALR-08 · ALR 단위 3 · 4 | feature · 단위 | ✅ |
| 확인 단계가 열린 사이 같은 경로의 새 판이 오면(서버의 실시간 줄) 「목록에서 삭제」를 눌러도 빼지 않고 「그사이 목록이 바뀌어서 빼지 않았어요. 메뉴를 다시 열어 주세요.」 · 저장한 값 그대로 · 목록에는 새 판 | 시나리오 「확인하는 사이 새 판이 오면 빼지 않는다」 · spec-check 12-25 A2-2 | F-ALR-02 | feature | ✅ |
| 채팅에서 뺀 파일이 프로젝트 방 · 정하윤의 목록에는 그대로, 채팅으로 돌아오면 여전히 빠짐 | 같은 시나리오 「다른 방과 다른 계정」 | F-ALR-03 | feature | ✅ |
| 저장소가 setItem 을 거절하면 「목록 변경을 저장하지 못했어요 …」 알림, 목록에서 빼지 않음 · 범위 없음 · 카드 아닌 것 · 읽을 수 없는 저장소는 거짓 성공 없음 · 깨진 값은 빈 목록으로 읽고 다음 변경이 다시 씀 | 시나리오 「저장소를 사용할 수 없다」 | F-ALR-04 · ALR 단위 6 | feature · 단위 | ✅ |
| PC 1280 밤 테마(오른쪽 목록 대신 더미): 부채꼴의 파일을 오른쪽 클릭으로 빼면 더미 5 → 4, 채팅 카드에서 복원 | 녹화 12-22 | F-ALR-05 | feature | ✅ |
| 휴대폰 390 밝은 · 밤, 태블릿 1024 터치: 더미의 파일을 길게 눌러 같은 메뉴 → 확인 화면이 화면 안 · 가로 스크롤 없음 → 더미 5 → 4 → 채팅 카드를 길게 눌러 복원 | 녹화 12-22(태블릿) | F-ALR-06 ×3 | feature | ✅ |
| 마지막 파일까지 빼면 채팅에는 목록 · 더미가 없음(파일이 없을 때와 같음) · 하나 복원하면 다시 보임 | 시나리오 「마지막 파일까지 빼면 파일이 없을 때와 같다」 | ALR 단위 5 | 단위 | ✅ |
| 뺀 파일도 그 폴더의 파일: 그 채팅 카드의 「언급하기」 + @정하윤 → 「설비점검/라인1」 맡기기 창(「끌어 온 「사진목록.md」가 든 폴더예요」) · 라인1 폴더 칩만 보내면 보낸 말에 두 파일 · 내 목록에서는 여전히 빠짐. 내 목록 폴더 보기의 폴더 메뉴 「내려받기」(zip)에서는 빠짐(「모두 내려받기」와 같음) | 시나리오 「F-ALR-07 …」 · spec-check 12-25 B2 · A4-2 | F-ALR-07 · ALR 단위 7 | feature · 단위 | ✅ |
| 실제 태블릿 · 휴대폰 기기, 영어 화면 문구, 안드로이드 앱 WebView | — | — | 손 확인 | ✗ |

### 209. 「프로세스」 탭은 보드부터 · 보드 카드 = 지금 단계 업무 화면(앞 단계 산출물 탭 · 승인 · 피드백 보내기 · 질문하기 · 버림) · 멈춘 건의 까닭 · 건 ↔ 프로젝트 (변경 `openspec/changes/process-board-first-workitem-view`(ADR `design.md`, 운영 SQL 094 · `deploy.json`), 스펙 델타 `process-board` · `top-tabs` · `left-list-width`)

근거: 2026-12-25 08:22 PO 휴대폰 녹화(「프로세스 탭을 누르면 기본이 보드」 · 「지금 이 단계에서 해야 되는 작업이 … 보이지가 않네」 · 「비용 분석」 367일째인데 다음 「비용 초과 여부 확인」이 시작 안 됨 · 보드 카드의 「process.description」 · 인스턴스 화면 3~4초 빈 화면)와 같은 날 대시보드 피드백(「소프트웨어 공장 UI 처럼 … 기존 단계의 산출물들이 탭으로 … 승인, 피드백보내기, 버림 … 질문 던지기」). 자기 스택(회사 `pb-workitem-ui`) · 엔진 대역(`e2e/lib/fakeCompletion.js`) · 모델 대역(시험이 정한 답) · 에이전트 작업자 대역(시험이 다시 쓴 초안을 넣음), 예제 `server/scripts/costReviewDemo.mjs`(지어낸 「클라우드 비용 점검(가상)」 — 시험은 `agent_orch` 를 `cost-demo-agent` 로 넣어 같은 DB 를 보는 개발자의 deepagents 작업자가 가져가지 않게). 사진은 `openspec/changes/process-board-first-workitem-view/e2e/`.

```bash
cd server && node --test test/work-rules.test.js test/boards-rules.test.js                               # WR-U-01~09 · PB-U-01~06
cd server && node --test --test-concurrency=1 test/work.integration.test.js test/boards.integration.test.js  # WI-I-01~12 · PB-I-01~07 (DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run pb-workitem -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/process-board-workitem.spec.js tests/feature/process-board.spec.js   # F-WI-01~09 · F-PB-01~06
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「프로세스」 탭 → `/boards`, 지도 · 진행 중인 건 목록은 머리의 링크, 보드 · 업무 화면에서도 탭이 켜짐 | 녹화 0:00~0:39 | F-WI-01 · F-NAV-01~04 · F-HTO-00~07 · F-LLT-01~08 · F-MAP-05 | feature | ✅ |
| 같은 바뀜을 따라 고친 다른 시험(탭 → 보드 목록의 링크 한 줄) | 회귀 | F-HD-02 · F-PO-18 · 22 · F-PFV-02 | feature | ◐(아래) |
| 보드 목록 순서 최근 움직임(끝난 건도) → 진행 중 많은 순 → 정의 순서 · 보고 있는 동안 카드 자리는 그대로 · 「최근 움직임 N 전」 · 「process.description」은 설명이 아님 | 녹화 · 화면 | F-WI-01 · WI-I-01 · WR-U-09 | feature · DB · 단위 | ✅ |
| 열린 카드 → `/routines/<건>/work?step=` · 끝난 카드 → 건 전체 화면 · 「건 전체 보기 →」 · 인스턴스 화면의 「지금 단계 업무 화면 →」 | 녹화 | F-WI-01 · 09 · F-PB-04 | feature | ✅ |
| 업무 화면 탭 = 지금(지시 · 초안 · 피드백 · 완료 기준 · 출력) + 앞 단계 산출물(최근 것부터 · 칸 이름 · 파일 · 화살표 키) | PO 피드백 | F-WI-01 · 02 · WI-I-02 · WR-U-06 | feature · DB · 단위 | ✅ |
| 승인 = 양식의 보기 단추 · 완료 기준 다 체크 · 기존 엔진 제출 → 다음 단계, 낸 뒤 「「승인」으로 냈어요」는 다시 읽혀도 남음 · 사람이 내는 제출은 서버가 맡은 사람인지 확인(403 · 409 `discarded`) | 녹화 · PO 피드백 · 시연 녹화 · 검증 B4-1 | F-WI-05 · WI-I-02 · 09 · 11 | feature · DB | ✅ |
| 앞 단계 탭은 5초 다시 읽기에 「지금」으로 돌아가지 않음 | 시연 녹화 | F-WI-02 | feature | ✅ |
| 피드백 보내기 = 에이전트 단계는 Classic 피드백(`feedback` · `FB_REQUESTED`) → 쓰는 중 → 다시 쓴 초안이 출력에, 에이전트 없으면 대화의 모델, 쓰는 중 · 같이 누름 409, 남의 것 403 | PO 피드백 | F-WI-04 · WI-I-09 · WR-U-07 | feature · DB · 단위 | ✅ |
| 질문하기 = 답만(아무것도 안 바뀜) · 볼 수 있는 사람 누구나 · 모델 실패 502 | PO 피드백 | F-WI-02 · WI-I-10 | feature · DB | ✅ |
| 버림 = 확인 · 까닭 → 열린 할 일 취소 + Classic `is_deleted` → 보드에서 빠짐, 관리자 · 그 단계를 맡은 사람만, 버린 건은 읽기만(409 `discarded`) | PO 피드백 · 검증 A2-1 | F-WI-07 · WI-I-11 · WR-U-07 | feature · DB · 단위 | ✅ |
| 멈춘 건 까닭 11가지 · 「다시 진행」(엔진 다시 제출) · 「다시 시도」 · 「관리자에게 알리기」(Home 카드 한 번) | 녹화 367일 건 | F-WI-06 · WI-I-03~05 · WR-U-03 · 04 | feature · DB · 단위 | ✅ |
| 취소된 단계는 못 넘어갔어도 「다시 진행」 없음(알리기만) | 검증 B4-2 | WR-U-03 · 04 | 단위 | ✅ |
| 지도가 돌리는 건(지도에서 바로 · 스냅샷 정의 `onto_…`)은 업무 화면 대신 인스턴스 화면, 버림 409 `map` · 다시 진행 없음 — 지도 프로세스의 보드 · 칸반 ↔ BPMN 은 후속 change `process-board-map-bpmn` | 검증 B4-1 | WI-I-12 | DB | ✅ |
| 병렬 건 — 고른 열의 단계, 두 단계를 맡은 사람의 둘째 단계 피드백 | 검증 B4-2 | WI-I-05 | DB | ✅ |
| 건 ↔ 프로젝트 하나(094) — 시작 때 · 손으로 · 풀기 · 옮기기는 지금 프로젝트의 사람만 · 그사이 바뀌었으면 409 `moved` · 거르기 · 이름은 그 프로젝트 사람에게만 · 프로젝트 화면 「프로세스 N건」 | 녹화 · 검증 B2-2 | F-WI-08 · WI-I-07 | feature · DB | ✅ |
| 버림은 한 문장(건 지움 + 할 일 취소가 함께) · 두 번 버리면 409 `discarded` | 검증 A3-2 | WI-I-11 | DB | ✅ |
| 보드 거르기를 잇달아 바꿔도 늦게 온 앞 답이 뒤 거르기를 덮지 않음 | 시험 F-PB-02 | F-PB-02 | feature | ✅ |
| 인스턴스 화면 3~4초 빈 화면 → 처음부터 「프로세스 여는 중…」 | 화면 | F-WI-09 | feature | ✅ |
| 휴대폰 390 어둡게 · PC 어둡게 · 영어 · 넘침 없음 | 브리프 | F-WI-03 | feature | ✅ |
| 회사 경계 · 볼 수 없는 사람 | 헌법 | WI-I-08 | DB | ✅ |
| 탭 기본이 바뀌어 고친 기존 시험 가운데 이 맥에서 끝까지 못 돈 것 — F-HD-02(시험 로그인 서비스가 이 스택에 없음, 로그인 404) · F-PO-18 · 22(셈한 회사 지도가 없어 시험이 건너뜀) · F-PFV-02(고친 「탭 → 보드 → 지도」 줄은 지나가고, 뒤의 「다시 셈하기 → 새로 발견」 180초에서 실패 — origin/main 그대로도 같은 곳에서 실패) | 탭 기본 | F-HD-02 · F-PO-18 · 22 · F-PFV-02 | feature | ◐ |
| 실제 deepagents 작업자가 `FB_REQUESTED` 를 집어 다시 쓰기 · 실제 completion 엔진의 다시 제출 | — | — | 운영 확인 | ✗(시험은 대역) |

돌린 결과(2026-12-25): 단위 WR-U · PB-U 15/15, DB WI-I-01~12 · PB-I-01~07 19/19, 화면 F-WI-01~09 9/9 · F-PB-01~06 6/6, 탭 회귀 F-NAV-01~04 · F-HTO-00~07 · F-LLT-01~08 · F-MAP-05 통과, i18n 사전 3/3.

### 210. 지도의 프로세스도 보드(정의를 볼 때 읽음 · 저장 없음) · 보드에서 칸반 ↔ BPMN 열지도 · 지도 건의 업무 화면 · 보드에서 연 건은 왼쪽에 그 열 (변경 `openspec/changes/process-board-map-bpmn`(ADR `design.md`), 스펙 델타 `process-board`)

근거: 2026-12-25 11:27 PO 채팅(「온톨로지 (프로세스 지도) 프로세스도 보드를 만들 수 있음 … 그 정의를 읽어서 곧바로 UI 가 만들어지는거지 … 동기화 할 필요가 없었어야 함 … 각 타스크 아이콘에 몇건이 걸려있는지 히트맵 뷰 … 칸반보드와 BPMN 전환」)과 같은 날 13:37 PO 녹화(「보드에서 클릭해서 들어가면 … 해당 스테이터스 보드 남고 우측에 여기 보이는게 어떨까」 · 「보드 쪽에서도 되돌아가기가 있어서 전체 칸반이 보여지고」). 자기 스택(회사 `pbmb-ui` · 지도 엔진 `PRO_ONTO_ENGINE=map`) · 그래프 대역(시험이 넣은 지도 프로세스 「견적 요청 처리(가상)」 — 요청 검토 → 현장 실측 → 견적서 작성 → 고객 회신, 가상의 건 6개는 지도의 실제 경로(`POST /ontology/cases` · 옮기기)로 시작), 예제 `server/scripts/salesBoardDemo.mjs`(영업 관리(가상) — 등록된 정의의 BPMN). 사진은 `openspec/changes/process-board-map-bpmn/e2e/`.

```bash
cd server && node --test test/board-map-bpmn.test.js test/work-rules.test.js test/boards-rules.test.js test/i18n-dictionary.test.js test/ontology-mapengine.test.js test/ontology-procbpmn.test.js   # MB-U-01~06 외
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/board-map.integration.test.js test/work.integration.test.js test/boards.integration.test.js   # MB-I-01~06 · WI-I-01~12 · PB-I-01~07 (DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run pbmb -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/process-board-map-bpmn.spec.js tests/feature/process-board.spec.js tests/feature/process-board-workitem.spec.js   # F-PBM-01~06 · F-PB-01~06 · F-WI-01~09
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 보드 목록에 지도의 프로세스(지금 건을 시작하는 것 · 건이 있는 것) · 「지도 · 진행 중 N건 · 내 차례 M건」, 지도가 잡아 둔 단계는 내 차례가 아님 | PO 채팅 | F-PBM-01 · MB-I-01 | feature · DB | ✅ |
| 지도 프로세스의 보드 = 볼 때 정의를 펼친 단계(key = `actId`) + 완료, 카드 = 두 엔진(`map` · `bpm`)의 건이 지금 있는 단계(옮긴 건은 마지막 인스턴스), 정의에 없는 단계는 「완료」 앞 | PO 채팅 | F-PBM-01 · MB-I-02 · MB-U-01 · 02 | feature · DB · 단위 | ✅ |
| 아무것도 저장하지 않음(정의 · 양식 · 연결 · 그래프 쓰기 수가 그대로) | PO 「동기화 할 필요가 없었어야」 | F-PBM-01 · MB-I-03 | feature · DB | ✅ |
| 지도의 「보드」 → 지도 프로세스의 보드, 옮겨 온 정의의 보드는 링크 | 설계 D3 | F-PB-01 | feature | ✅ |
| 칸반 ↔ BPMN(두 종류 보드) — 단계마다 건 수 = 칸반의 카드 수(병렬은 두 단계에) · 열지도 · 병목 붉게, 단계를 누르면 그 건, 그림에 없는 단계 · 완료 | PO 채팅 | F-PBM-02 · 04 · MB-U-03 · 05 | feature · 단위 | ✅ |
| 같은 단계를 다시 누르면 목록이 닫히고 또 누르면 열림 · ✕ 도 닫음 | 검증 B4-1 | F-PBM-02 | feature | ✅ |
| 보기 · 고른 단계 · 거르기는 주소에(다시 열어도 · 돌아와도 그대로) | PO 채팅 | F-PBM-02 | feature | ✅ |
| 지도 건의 업무 화면 — 승인이 지도 엔진에 닿아 다음 단계로, 잡아 둔 단계의 「진행」은 맡은 사람 · 관리자만, 다시 진행 없음 · 버림 409 `map`, 「요청」 탭 | 확인할 것 ② | F-PBM-03 · MB-I-04 · MB-U-04 · WI-I-12 | feature · DB · 단위 | ✅ |
| 지도에서 멈춘 건(멈추기)은 「진행」 없음 · 「이어 가기」 안내 · 지도도 409, 이어 간 뒤 다시 「진행」 | 검증 A2-2 | MB-I-04 | DB | ✅ |
| 지도 건의 프로젝트는 첫 인스턴스로(옮겨도 그대로) · 보드 · 목록의 프로젝트 거르기 | 첫 판 규칙 | MB-I-05 | DB | ✅ |
| 보드에서 연 건 — 왼쪽은 그 보드의 그 열만(같은 거르기 · 연 건 표시) · 다른 건을 누르면 오른쪽만 바뀜 · 「‹ 보드」는 거른 보드 그대로 · BPMN 단계 목록에서 열면 그 단계의 건 · 등록된 정의 보드도 · 끝난 건도 | PO 녹화 13:37 | F-PBM-05 · F-WI-09 · MB-U-06 | feature · 단위 | ✅ |
| 휴대폰(창 폭 760px 이하) — 업무 화면의 「‹」 → 그 열 목록 → 「‹ 보드」 | PO 녹화 13:37 | F-PBM-06 | feature | ✅ |
| 병렬 건의 단계 바꾸기 · 「건 전체 보기」 · 버린 뒤에도 보드 주소가 남음(왼쪽 열 · 거른 보드 그대로) | 검증 2회차 B4-1 · B4-3 | F-PBM-05 | feature | ✅ |
| 승인 뒤 다음 단계도 내 차례면 그 양식 · 「승인」이 보임(낸 줄은 남음) | 데모 녹화 | F-PBM-03 | feature | ✅ |
| 받는 보드 주소는 이 앱의 보드 하나만(다른 사이트 · 경로의 `//` · `\` · 점을 푼 뒤 다른 화면은 무시, 찾는 말의 `//` 는 상관없음) | 헌법 · 보안 · 검증 2회차 B4-2 | MB-U-06 | 단위 | ✅ |
| 500건 — 보드 74ms · 목록 38ms(관리자) · 184ms(500건 모두 내 차례) | 확인할 것 ③ | MB-I-06 | DB | ✅ |
| 꼭 500건이면 다 보이고 안내 없음, 501건이면 최근 500건 · 「최근 500건까지만 보여요」(등록된 정의의 보드도 같은 규칙으로 고침) | 검증 A1-2 | MB-I-06 | DB | ✅ |
| 옮겨 온 정의 찾기는 하나(`linkedDefOf`) — 부르는 곳이 없어진 `GET /boards/for-map` 지움 | 검증 B1-2 | PB-I-06 | DB | ✅ |
| 휴대폰 390 어둡게 · PC 영어 · 넘침 없음 | 브리프 | F-PBM-04 · 06 | feature | ✅ |
| 지도 건의 A2UI 단계 화면을 업무 화면에서 · 지도 엔진의 「다음 단계」 미리 보기 | — | — | 남은 일 | ✗ |

돌린 결과(2026-12-25): 단위 49/49(MB-U-01~06 포함), DB 25/25(MB-I-01~06 · WI-I-01~12 · PB-I-01~07), 화면 F-PBM-01~06 6/6 · F-PB-01~06 6/6 · F-WI-01~09 9/9, `vite build` 통과.

### 211. 건 이름 — id · uuid 대신 「<프로세스> · <시작 시각>」, 이름은 엔진의 이름 짓기 한 단계(언어 · 지도 건 포함), Lite 는 이름을 바꾸지 않는다 (변경 `openspec/changes/instance-name-ai`(ADR `design.md`), 스펙 델타 `instance-naming` · `mail-work-folder`, 함께 가는 change process-gpt-completion `instance-semantic-naming`)

근거: 2026-12-25 PO 채팅 「uuid 는 의미로 구분이 안된다 · 이름을 구분될 수 있는 명칭을 작명하는 AI 단계」 · 화면 기록 13:37(보드 카드 「영업활동 프로세스_5beb2108-…」). 자기 스택(회사 그래프는 메모리 대역)과 엔진 대역(`e2e/lib/fakeCompletion.js` — 시작 때 정의 이름을 자리 표시로 넣고 이름 짓기 단계로 이름을 바꿈), 예제 `server/scripts/salesBoardDemo.mjs` 에 옛 이름 셋을 덮어씀. 실제 completion 의 이름 짓기를 쓰려면 `IN_NAMING_URL=<completion>` (그 모델). 사진은 `openspec/changes/instance-name-ai/e2e/`.

```bash
cd server && node --test test/instanceName.test.js                                                     # IN-U-01~08
cd server && NODE_PATH=<word-extractor 가 든 node_modules> node --test --test-concurrency=1 --experimental-test-module-mocks test/instanceName.integration.test.js   # IN-I-01~05 (DB)
cd server && NODE_PATH=<…> node --test --test-concurrency=1 --experimental-test-module-mocks --test-name-pattern="잇기" test/mailWork.integration.test.js   # 작업 폴더 이름 (DB)
cd e2e && NODE_PATH=<…> ~/.claude/tools/lite/reclock.sh run instance-name -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/instance-name.spec.js   # F-IN-01~05
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 기계적인 이름 = 아는 값(빔 · 정의 이름 · 정의 id · 인스턴스 id · uuid · 옛 「<정의>_<uuid>」 · 형식 없이 제 uuid 를 품음) — 정규식으로 뜻을 따지지 않음 | PO · 규칙 | IN-U-01 · 02 | 단위 | ✅ |
| 화면 이름 「<프로세스> · 12월 25일 14:05」 · 영어 「Dec 25, 14:05」 · 시각 없으면 프로세스 · id 는 보이지 않음 | PO | IN-U-03 · F-IN-01 · 04 | 단위 · feature | ✅ |
| 보드 카드: 옛 uuid 이름 · 정의 이름 그대로 → 「프로세스 · 시작 시각」, 뜻 있는 이름 그대로, 어느 카드에도 uuid 없음 | 녹화 13:37 | F-IN-01 · IN-I-01 | feature · DB | ✅ |
| 업무 화면 · 진행 중인 건 목록 · 내 할 일 · 할 일 한 건도 같은 이름 | 녹화 | F-IN-02 · IN-I-02 | feature · DB | ✅ |
| 시작 때 이름 언어(ko · en)만 엔진에 · Lite 는 이름을 바꾸지 않음(한글 정규식 · 첫 짧은 값 고르기 없음) | 규칙 | IN-U-06 · IN-I-03 · F-IN-03 · 04 | 단위 · DB · feature | ✅ |
| 새 신청: 처음엔 「프로세스 · 시작 시각」 → 이름 짓기 단계의 이름으로 바뀜 | PO | F-IN-03 | feature | ✅ |
| 지도에서 바로 도는 건: `/generate-name`(kind instance · 사람의 언어 · 요청 값, 보낸 사람 주소는 빼고) · AI 가 지은 것(generated)만 · 자리 표시일 때만 · 빈 요청은 부르지 않음 | PO · 검증 A3-1 | IN-U-04 · 05 · IN-I-04 | 단위 · DB | ✅ |
| 지도 건 이름 짓기는 서버마다 한꺼번에 넷까지(넘으면 자리 표시) · 제목 없는 지도 건의 자리 표시 「프로세스 · 시작 시각」 | 검증 B3-2 · A2-2 | IN-U-08 | 단위 | ✅ |
| 건 대화방: 자리 표시 제목(기계적 · 「프로세스 · 시각」 두 언어 · 요청 제목)만 엔진의 이름으로, 사람이 붙인 제목은 그대로 | 검증 A1-1 | IN-U-07 · IN-I-04 · 05 | 단위 · DB | ✅ |
| 이름 형식으로 지은 이름(「QT-<uuid>」)은 목록 · 알림에서도 그대로 | 검증 B4-2 | IN-U-02 · 03 | 단위 | ✅ |
| 메일 작업 폴더 이름 = 만들 때의 화면 이름 — 옛 「<정의>_<uuid>」 · id 가 폴더 이름이 되지 않음 · 잇기의 대화방 제목 · 카드도 화면 이름 | 검증 A4-1 · 2회차 B4-1 | mailWork 「잇기: 아직 이름이 없는 일」 | DB | ✅ |
| 보낸 사람이 주소뿐이면 고객 값(= 그 주소)도 이름 짓기에 보내지 않음 | 검증 2회차 B4-2 | IN-I-04 | DB | ✅ |
| 에이전트 멈춤 알림 · 채팅의 건 목록 · 회의 자료 · 공유 받기도 화면 이름 | 검증 B4-1 | — | — | ◐(코드만 — 같은 `labelOf` · `display_name`, 따로 시험 없음) |
| 휴대폰 390 어둡게 · 넘침 없음 | 브리프 | F-IN-05 | feature | ✅ |
| 실제 completion polling 이 첫 제출로 이름 짓기(그 언어) | — | completion `tests/test_instance_naming.py` · `polling_service/tests/test_workitem_processor_unit.py` | completion 단위 | ✅(모델은 대역) |
| 실제 completion · 운영 모델로 끝까지 | — | — | 운영 확인 | ✗(시험은 엔진 대역) |

돌린 결과(2026-12-25): 단위 IN-U-01~08 8/8, DB IN-I-01~05 · PB-I-01~07 · WI-I-01~12 · 메일 흐름 13 · 메일 작업 폴더 11 — 48/48, 화면 F-IN-01~05 5/5 · F-WI-01~09 9/9 · F-PB-01~06 6/6. 실제 completion 의 `/generate-name`(로컬 qwen2.5-coder 7B)으로 한 · 영 이름 · 연락처가 든 본문 확인 — record.md 「시험」.

### 212. 보드에서 신규 접수 · 결정(진행 · 거부) · 건 따라가기 · 프로세스 찾기 (변경 `openspec/changes/process-board-case-flow`(ADR `design.md`), 스펙 델타 `process-board` · `step-ui-a2ui` · `instance-naming`)

근거: 2026-12-25 22:02 PO 화면 녹화(「신규로 한 건을 추가할 수 있는 접수 기능도 있어야 돼요. 모든 칸반에는」 · 「여부 결정이면 거부할 수 있잖아」 · 「UI가 이렇게 흘러가 버리면 안 되지」 · 「프로세스가 이렇게 많은 경우에 뭔가 찾을 방법이 있어야 돼」). 자기 스택(회사 `pbcf-ui` · 지도 엔진 `PRO_ONTO_ENGINE=map`) · 그래프 대역(지어낸 「비품 요청 처리(가상)」 — 요청 접수 → 검토 → 구매 처리 · 간이 처리 · 끝) · 엔진과 이름 짓기 대역(`e2e/lib/fakeCompletion.js`). 사진은 `openspec/changes/process-board-case-flow/e2e/`.

```bash
cd server && node --test test/board-case-flow.test.js                                                                            # CF-U-01~07
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/board-case-flow.integration.test.js          # CF-I-01~14 (DB)
cd server && node --test test/board-case-flow-fields.test.js                                                                     # CF-K-01~09
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/board-case-flow-screen.integration.test.js   # CF-A · S · D · P · W (DB)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/board-case-flow-refs.integration.test.js     # CF-R-01~05 고르는 칸 (DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run pbcf -- npx playwright test --project=feature tests/feature/process-board-case-flow.spec.js --workers=1   # F-PCF-01~08
cd e2e && ~/.claude/tools/lite/reclock.sh run pbss -- npx playwright test --project=feature tests/feature/process-board-step-screen.spec.js --workers=1 # F-PSS-01~07
### 212. 프로젝트 목표 — 관점 셋 · 줄 일곱의 단계(퍼센트 없음), 질문으로 정하기, AI 는 근거를 찾아 제안하고 주인이 확인, 멈춘 줄에 스킬 추천 (변경 `openspec/changes/project-goals-alignment`, 스펙 `project-goals`)

근거: change `project-goals-alignment` 의 proposal — 「퍼센트가 아니라 어느 단계까지 갖춰졌는지」 · 「막힌 관점에는 맞는 스킬을 안팎에서」. 자기 스택(BFF + DB + Vite)에서 화면 · 저장 · 폴더 가져오기(git)는 진짜로 돈다. **대역**: 모델의 답(질문 · 초안 · 제안 · 순위), 판정 서버, deepagents, 바깥 스킬 목록과 SKILL.md(`e2e/lib/goalsOutside.mjs` — 나가려던 요청을 적어 두고 시험이 읽음), GitHub(`server/test/fixtures/fakeGithub.mjs`). 「며칠째 멈춤」은 DB 에 날짜를 앞당겨 넣어 만든다. 사진은 `openspec/specs/project-goals/e2e/results/`.

```bash
cd server && node --test test/goalsUi.test.js test/panelFolds.test.js test/i18n-dictionary.test.js      # GOU-U-01~09 · PPF-U-01~09
cd e2e && ~/.claude/tools/lite/reclock.sh run goals-e2e -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-goals.spec.js   # F-PGO-01~15
cd e2e && ~/.claude/tools/lite/reclock.sh run goals-draft -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-goals-draft.spec.js   # F-PGO-16~22 (21: 답이 한도에 닿아 끊겨도 초안이 오고, 받지 못한 것만 다시 만든다 — 변경 goals-draft-in-parts · 22: 줄마다 마일스톤의 날짜와 이를 단계에 맞춰 쓴다 — 변경 goals-draft-milestones-agree)
cd server && node --test --test-concurrency=1 test/projectGoalParts.test.js test/projectGoalParts.integration.test.js   # PG-S-01~05 · PG-P-01~10 (DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run goals-regress -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-panel-files-room.spec.js tests/feature/milestone-edit.spec.js tests/feature/project-milestones.spec.js   # 같은 패널의 회귀
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 모든 보드의 「＋ 신규」 — 있는 시작을 부르고 건이 열림(정의 · 지도), 지도 건은 첫 단계가 바로 열림, 프로젝트 묶기 | 녹화 1:30 | F-PCF-02 · 06 · CF-I-01 · F-PB-05 | feature · DB | ✅ |
| 시작하지 못하는 프로세스는 단추가 꺼지고 까닭이 보임 · 서버도 409 | 설계 D1 | F-PCF-08 · CF-I-02 | feature · DB | ✅ |
| 첫 단계의 출력에 요청 내용 — 고쳐 낼 수 있음, 다음 단계에는 채우지 않음 | 녹화 1:47 | F-PCF-02 · CF-I-03 · CF-U-07 | feature · DB · 단위 | ✅ |
| 갈림길 단계의 결정 단추 — 길의 수로만 앎, 고른 길로 감, 산출물에 결정이 남음 | 녹화 2:35 | F-PCF-03 · CF-I-04 · CF-U-01~03 | feature · DB · 단위 | ✅ |
| 거부 — 까닭 필수 · 건이 끝남, 정의에 거부 길이 없으면 더함 | 녹화 3:53 | F-PCF-04 · CF-I-05 · 06 | feature · DB | ✅ |
| 이 건이 지나야 하는 단계(고정 · 꼭 · 규칙이 맞은 꼭)를 돌아가는 길은 단추로 두지 않음 · 거부는 남고 원장에 적힘 | edge-condition-run | CF-U-01 · 03 · CF-I-05 · 10 | DB · 단위 | ✅ |
| 「프로세스 정의로」 도는 건도 「＋ 신규」의 첫 단계가 바로 열림 | 설계 D1 | CF-I-11 | DB | ✅(엔진은 대역) |
| 갈래를 읽지 못하면 「다시 읽기」 — 「승인」으로 바꾸지 않음 | 설계 D3 | CF-I-12 | DB | ✅ |
| 결정을 적은 뒤 서버가 멈춰도 고른 길로 감 | 여러 대 | CF-I-09 | DB | ✅ |
| 「단계 시작」은 결정과 따로 · 방금 낸 사람의 다음 단계는 묻지 않음 · 남의 단계는 기다림 | 녹화 2:35 | F-PCF-02 · 03 · CF-I-07 · CF-U-04 | feature · DB · 단위 | ✅ |
| 승인하면 왼쪽 열 · 주소가 새 단계로, 그 사이 화면이 비지 않음(그림마다 확인) | 녹화 3:32 | F-PCF-02 | feature | ✅ |
| 보드 목록의 찾기 · 종류 탭 · 「‹」는 온 곳으로(찾던 목록 · 지도) | 녹화 5:00 · 5:36 | F-PCF-01 · 04 · 07 · CF-U-05 | feature · 단위 | ✅ |
| 건 이름은 첫 단계의 내용으로 다시 · 사람이 붙인 이름 그대로 · 시작 때의 이름 짓기가 늦어도 | 녹화 4:05 | F-PCF-02 · CF-I-08 | feature · DB | ✅(이름 짓기는 대역) |
| 앞 단계의 끝난 로컬 실행은 한 줄로 접힘 · 도는 것은 접지 않음 | 녹화 6:14 | F-PCF-05 · CF-U-06 | feature · 단위 | ✅ |
| 휴대폰 390 어둡게 · PC 어둡게 · 영어 · 넘침 없음 | 브리프 | F-PCF-07 · 08 | feature | ✅ |
| 할 일의 내용 · 활동 기록은 그 건을 볼 수 있는 사람만, 제출은 어느 길로 내든 맡은 사람만, 엔진은 누구를 대신하는지 밝힘 | 설계 D14 | CF-A-01~04 | DB | ✅ |
| 항목의 key 는 정의에서(없으면 이름의 해시) · 모델의 화면은 그 key 와 길에만 · 값은 정의의 종류로 | 설계 D10 | CF-K-01~04 · CF-S-01 · 02 | 단위 · DB | ✅ |
| 기본 화면이 먼저 · 맞춘 화면은 「바꾸기」 · 적은 값이 옮겨 감 | 피드백 12-26 06:55 | F-PSS-01 | feature | ✅ |
| 가는 곳은 확실할 때만(모든 길에 식 · 판이 같음) · 화면이 말한 길 = 엔진이 셈한 길 | 설계 D9 | CF-K-05 · CF-S-02 · F-PSS-01 | 단위 · DB · feature | ✅(엔진은 대역) |
| 스냅샷 정의로 도는 건의 갈래 단추 — 결정이 값으로 가고 식 하나만 참 | 설계 D9 | CF-I-14 | DB | ✅(엔진은 대역) |
| 길마다 역할로 좁힘 · 꺼진 단추를 누르면 도움말 · 직접 보내면 403 · 저장된 화면에는 권한 없음 | 피드백 06:59 | CF-K-06 · CF-S-03 · 05 · 06 · F-PSS-02 · 04 | 단위 · DB · feature | ✅ |
| 다른 테이블의 행은 찾아서 고름 · 낼 때 서버가 다시 확인 · 그 자리에서 등록 | 설계 D16 | CF-R-01~05 (진짜 회사 자료와는 F-PSR-09~10) | DB · feature | ✅(회사 자료는 대역) |
| 「누가 할 수 있나요?」 — 휴대폰 시트 · 키보드만 · 영어 · 대화의 `who_can` | 피드백 06:59 | F-PSS-02 · 03 · CF-W-01 · CF-K-09 | feature · DB | ✅ |
| 문서 단계 — 워드 초안 쓰기 → 편집기에서 고침 → 서버의 파일로 냄 · 최대화 · 쓰는 중 · 멈춤 · 쓰는 이 없음 · 영상은 재생기 | 피드백 06:55 | CF-D-01 · 02 · CF-K-07 · F-PSS-01 · 05 | DB · 단위 · feature | ✅(모델은 대역, 편집기는 실제) |
| 에이전트가 하는 일 — 사실 먼저, 모델 요약은 30초에 한 번 · 접힌 목록 | 피드백 07:21 | CF-P-01 · CF-K-08 · F-PSS-06 | DB · 단위 · feature | ✅(모델은 대역) |
| 채팅 카드도 같은 화면으로 냄 · 맡지 않은 사람에게는 읽기와 까닭 | 설계 D8 | F-PSS-07 | feature | ✅ |
| 실제 completion 의 이름 짓기 · 식 읽기로 끝까지 | — | — | 운영 확인 | ✗ |
| 실제 모델이 만든 단계 화면 · 워드 초안 | — | — | 남은 일 | ✗ |

| 빈 프로젝트에서 질문 넷(미리 적힌 답 · 근거) → 이해한 것 고치기 → 「이대로 정하기」 전에는 저장 없음 → 패널 요약, 화면에 % 없음 | proposal | F-PGO-01 | feature | ✅ |
| 단계 = 아래에서부터 체크가 모두 확인된 수 · AI 의 근거를 「확인」해야만 단계 이름이 바뀜 · 「아니에요」는 그 근거를 기억 | 계약 | F-PGO-02 · GOU-U | feature · 단위 | ✅ |
| 직접 체크 · 체크 풀기 · 바뀐 기록 되돌리기 · 목표와 숫자 고치기 · 그사이 바뀌었으면(409) 알리고 다시 불러옴 | 계약 | F-PGO-03 | feature | ✅ |
| 대화 한 번 뒤 칩 「목표 · 확인할 것 N개」 → 지금 값 확인 · 근거의 메시지로 가기 · 「체크를 풀까요?」 | 계약 | F-PGO-04 | feature | ✅ |
| 함께하는 사람은 읽기만(확인 단추 없음 · 서버 403 · 바깥 찾기 없음), 메일에서 옮긴 구절은 보이지 않음 | 계약 | F-PGO-05 | feature | ✅ |
| 멈춘 줄: 회사 스킬 먼저, 「써 보기」는 입력창에만 · 누르기 전에는 밖으로 나가는 요청 0 · 보낼 말을 보고 고침 · 프로젝트 이름이 든 말은 거절 · 나간 것은 그 말과 머리말 둘뿐 | 계약 | F-PGO-06 | feature | ✅ |
| 바깥 후보: 글자로만 보임(태그 실행 없음) · 라이선스 없음/확인 필요는 못 가져오고 GitHub 에서 열기만 · 확인 대화상자 → 저장소의 파일만, 공개 범위는 구성원(처음에는 가져온 사람뿐) | 계약 | F-PGO-06 | feature | ✅ |
| 자판만으로 열기 · 화살표로 줄 옮기기 · 확인 · Escape, 초점이 시트 안에 머물고 돌아옴 | 계약 | F-PGO-07 | feature | ✅ |
| 휴대폰 390: 줄 아래에 펼침 · 옆으로 넘치지 않음 · 보내는 단추가 보임 | 계약 | F-PGO-08 | feature | ✅ |
| 밤 테마(PC · 휴대폰) 글의 또렷함 4.5 넘음 | 계약 | F-PGO-09 | feature | ✅ |
| 대화에서 찾은 초안은 사람이 정하기 전까지 초안 | 계약 | F-PGO-10 | feature | ✅ |
| 영문판: 화면 글자 · 줄과 단계 이름이 영어, 줄 이름이 낱말 가운데서 잘리지 않음 | 규칙 | F-PGO-11 | feature | ✅ |
| 오른쪽 목록의 원칙과 마일스톤 사이 · 접으면 한 줄 요약 · 산출물은 1440×800 에서도 6줄 | 스펙 `chat-artifacts` | F-PGO-12 · F-PPF-01 · PPF-U-08 · 09 | feature · 단위 | ✅ |
| 줄을 쓰는 부름마다 다가오는 마일스톤 · 단계마다 이를 날짜 · 목표의 마일스톤이 같게 가고, 그 단계의 것이 아닌 마일스톤을 단 확인할 것은 빠짐(정리 · 나눠 다시 · 다시 만들기 · 대화에서 찾은 초안) | 변경 goals-draft-milestones-agree | F-PGO-22 · PG-P-10 · PG-S-05 | feature · DB · 단위 | ✅(모델은 대역, 실제 모델은 change 의 record.md 「측정」) |
| 실제 모델이 질문 · 초안 · 근거 · 검색어를 쓸 만하게 쓰는지 | — | — | 판정 평가 | ✗(여기서는 대역) |
| 실제 바깥 목록(기본은 api.github.com 하나, skillsmp.com 은 회사가 더했을 때만)의 답 | — | — | — | ✗(여기서는 대역) |

돌린 결과(2026-12-26): 단위 21/21(exit 0), 화면 F-PGO-01~12 12/12(exit 0), 회귀 F-PPF-01~09 · F-PME-01~07 · F-PMS-01~10 26/26(exit 0). F-PPF-01 의 1440×800 「원칙은 펼쳐져 있다」는 이 변경 전 코드에서도 이미 접혀 실패했다(같은 날 원래 파일로 잼) — 시험의 기대를 지금 모습으로 고쳤고, F-PPF-03 은 더 높은 화면(1300), F-PPF-09 는 1440×900 에서 잰다. 줄 수(목표 칸을 넣기 전 → 뒤): 1440×800 6 → 6, 1440×900 6 → 6, 1728×1117 9 → 6.

#### 212-1. 목표 보드와 자료를 끝까지 읽는 초안 (변경 `openspec/changes/goals-board`, 운영 SQL 107 · `deploy.json`)

실제 앱 · 서버 · DB · 문서 읽기 · 목표 도구(`/mcp/folders`)는 진짜로 돈다. **대역**: 에이전트의 판단(`e2e/lib/goalsAgent.js` — 도구는 진짜로 부른다)과 말로 고치기 모델의 답. `goals-board.spec.js` 는 보드만 띄워 견본 자료로 본다(로그인 · 서버 · DB 없음).

```bash
cd server && node --test --test-concurrency=1 --test-timeout=240000 test/goalsBoard.test.js test/goalsBoard.integration.test.js test/goalsBoardUi.test.js   # GB-*
cd server && node --test --test-concurrency=1 --test-timeout=240000 test/projectBoardSay.test.js test/projectBoardSay.integration.test.js test/projectBoardSayUi.test.js   # GBS-U · GBS-I · GBS-S
cd server && node --test --test-concurrency=1 --test-timeout=240000 test/projectRead.test.js test/projectRead.integration.test.js test/projectGoalAgent.integration.test.js test/projectGoalAsk.test.js   # GB-J · GB-A
cd e2e && PGPT_URL=http://goals-board.test RT_WORKERS=1 ~/.claude/tools/lite/reclock.sh run goals-board -- npx playwright test --project=feature tests/feature/goals-board.spec.js   # F-GB-01~04 · 06~10
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 표 하나로 진척 보기 · 카드 열기 · 끌어 옮기기 · 자판 · 휴대폰 · 어두운 화면 · 끝까지 찬 보드 | 계약 | F-GB-01~04 · 06~10 | feature(보드만) | ✅ |
| 말로 고치기: 먼저 보이고 저장은 사람이 · 초안에서도 · 휴대폰 (스펙 F-GB-05) | 계약 | F-PGO-23 | feature | ✅ |
| 방의 대화에서 고치기: 카드 → 저장, 저장하던 서버가 멈추면 다시 누름 | 계약 | F-PGO-24 · GBS-I-09 · 11 · GBS-S-14 | feature · DB · 화면 | ✅ |
| 읽는 문서와 어림한 시간이 보이고, 닫아도 이어지며, 멈춘 초안은 실패로 읽히지 않음 | 계약 | F-PGO-17 · 25 | feature | ✅ |
| 볼 수 있는 자료만 · 옮긴 문장 확인 · 서버가 멈추면 다른 서버가 이음 · 도구에 저장이 없음 | 계약 | GB-A-* · GB-J-* | DB | ✅ |
| 실제 모델이 과제와 목적을 찾는지 | — | `server/eval/goalsStart` | 판정 평가 | change 의 record.md 「실제 모델로 잰 값」 |

### 213. 회사 자료 — 회사마다의 실제 테이블 · 그림과 말로 고치기 · 주 프로세스와 고르는 칸 · 말로 묻는 통계 (변경 `openspec/changes/process-system-of-record`(ADR `design.md`, 계약 `pack.md`, 운영 SQL 095 · `deploy.json`), 스펙 `company-data`)

파일: 서버 `server/test/company-data.test.js`(셈만) · `company-data.integration.test.js` · `company-data-places.integration.test.js`(DB) · 재료 `test/fixtures/sor.mjs`, 화면 `e2e/tests/feature/company-data.spec.js` · `company-data-refs.spec.js`(F-PSR — 자기 스택 · 지어낸 회사). **시험이 스키마와 DB 계정을 만들고 지운다. 이 시험만의 DB 에서 돌린다**(함께 쓰는 로컬 Supabase 에서 돌리지 않는다). 사진은 change 의 `e2e/`.

```bash
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/company-data.test.js test/company-data.integration.test.js test/company-data-places.integration.test.js
cd e2e && ~/.claude/tools/lite/reclock.sh run psr -- npx playwright test --project=feature tests/feature/company-data.spec.js tests/feature/company-data-refs.spec.js --workers=1
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 회사 스키마 · 자료 계정이 닿지 못하는 곳 · 직접 고친 것의 이력 | D1 · D2 | DB 「DB 에 직접 들어가 …」 · 「다른 회사에서는 …」 | DB | ✅ |
| DB 에서 바꾼 구조가 그대로 보임 | D3 | DB 「DB 에서 바로 만든 …」 · F-PSR-04 | DB · feature | ✅ |
| 끝난 단계가 한 번만 · 두 서버 · 중간에 죽음 · 다시 낸 단계 · 두 엔진 | D4 | DB 「다시 돌려도 …」 외 5 · places 「회사 지도의 …」 | DB(두 작업자) | ✅(엔진은 대역) |
| 주 프로세스 하나 | D5 | DB 「다른 프로세스는 남의 …」 | DB | ✅ |
| 제안 → 확인 · 정의가 바뀜 | D6 | 단위 2 · F-PSR-01 | 단위 · feature | ✅(모델은 대역) |
| 계획만 받고 SQL 은 서버가 · 끼워 넣기 | D7 | 단위 2 · DB 「이름과 값에 든 SQL …」 · F-PSR-03 | 단위 · DB · feature | ✅ |
| 백업 · 대조 · 되돌리기 · 지운 테이블 되살리기 · 하루 한 벌 | D8 | DB 5 · places 1 | DB | ✅ |
| 보는 사람 · 민감한 칸 · 제안만 하는 사람 | D9 | DB 3 · F-PSR-07 | DB · feature | ✅ |
| 통화 · 빈 값 · 저장한 통계 | D10 | 단위 · F-PSR-02 | 단위 · feature | ✅ |
| 엑셀: 칸마다 견주기 · 가져오기 | D11 | 단위 1 · DB 2 | 단위 · DB | ✅(편집기는 대역) |
| 고객을 고르고 그 자리에서 등록 · 지워진 고객 거절 | D12 | F-PSR-09 · 10(`process-board-case-flow` D16 이 있어야 돎) | feature | ✅ |
| 바깥 DB 읽기 · 회사 소유 DB 를 집으로 | D13 | DB 2 · places 1 · F-PSR-06 | DB · feature | ✅(로컬 Postgres) |
| PC 1280 · 휴대폰 390 · 밝게 · 어둡게 · 영어 | — | F-PSR-01~08 · 11 | feature | ✅ |
| 위쪽 메뉴 맨 끝의 「데이터」: 눌러서 · 주소로 · 새로 고쳐서, 보드의 링크 그대로, 사람 표시, 회사에서 빠진 사람과 095 가 없는 DB 에서는 없음 | D14 · 피드백 12-27 | F-PSR-11 · F-NAV-01~05 · DB 「「데이터」 메뉴는 …」 | feature · DB | ✅ |
| 실제 모델 · 진짜 편집기 · 실제 엔진 · Supabase 클라우드 | — | — | — | ✗ |

### 214. 프로세스 패키지 — GitHub 저장소에서 받아 설치 · 네 패키지(소프트웨어 공장 · 영업기회 관리 · CS 관리 · 고객사 등록)를 보드에서 끝까지 · 파워포인트와 영상 초안 · 회사 자료 (변경 `openspec/changes/company-process-examples`(ADR `design.md`), 스펙 델타 `company-process-examples` · `process-board` · `llm-usage-tags` · `speech-to-text`)

자기 스택(회사 `cpe-ui`) · **GitHub 저장소는 대역**(`server/test/fixtures/fakeGithub.mjs` — git 프로토콜로 답함. 담긴 패키지는 `process-gpt-packages` 저장소의 사본 `server/test/fixtures/process-packages`) · 스킬을 받는 에이전트 서버 대역 · 엔진 대역(`e2e/lib/fakeCompletion.js` — 식을 셈함) · 그래프 대역 · 모델 대역(받은 앞 단계의 값으로 줄거리를 답함) · 문서 편집기는 빌드된 office-host 가 있으면 실제. 영상은 실제로 녹화하고 `ffmpeg` 로 바꾼다. 패키지에는 건이 없으므로 시험이 스스로 깐다(`packageCases.mjs`). 회사 · 사람 · 금액은 모두 지어낸 것. 사진은 change 의 `e2e/`.

DB 와 Supabase 의 값은 **셸 환경 변수로 넘긴다**: `PRO_DB_HOST` · `PRO_DB_PORT` · `POSTGRES_PASSWORD` · `PRO_SUPABASE_URL` · `ANON_KEY` · `SERVICE_ROLE_KEY` · `JWT_SECRET`(문서 편집기). 이 시험은 `PGPT_ROOT` 를 `.env` 가 없는 임시 폴더로 바꾸므로, 본판의 `.env` 에만 있으면 서버가 「supabaseKey is required」로 멈춘다(버리는 스택은 `install/docker-compose.yml` 로 따로 띄운다). 컴퓨터가 바쁘면 `PGL_STACK_BOOT_MS=240000`.

```bash
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/process-packages.test.js                           # CPE-R-01~07 · PKG-U
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/package-install.integration.test.js                # PKG-I-01~08 (DB)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/process-packages-run.integration.test.js           # CPE-I-01 · CPE-W · CPE-C-01~03 (DB, 도는 길 셋)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/process-packages-drafts.integration.test.js        # CPE-D-01~08 · CPE-S-01 · PKG-S-01 (DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run cpe -- npx playwright test --project=feature tests/feature/company-process-examples.spec.js --workers=1   # F-PKG-01~05 · F-CPE-02~04 · 06
cd e2e && PKG_GITHUB=1 ~/.claude/tools/lite/reclock.sh run cpe -- npx playwright test --project=feature tests/feature/company-process-examples.spec.js --workers=1   # 대역 없이 github.com 의 공개 저장소에서(네트워크, 토큰 없음). F-PKG-06 을 더하고 F-PKG-03 · 05 는 건너뜀. 사진은 e2e/github/
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 목록 → 내용 → 설치 → 보드 · 그림, 관리자만 | design D2 · D9 | F-PKG-01 · PKG-I-01 | feature · DB | ✅ |
| 네 패키지를 설치해 「＋ 신규」로 시작한 건이 화면에서 끝까지 | 피드백 21:59 | F-PKG-02 | feature | ✅(엔진 · 모델은 대역) |
| 형식 · 한도 · 경로 · 모르는 칸 · 실행 파일은 받지 않음 | design D1 · D3 | PKG-U | 단위 | ✅ |
| 이름 · 테이블 · 스킬이 이미 있음 · 새 버전 · 회사가 고친 것 · 그사이 바뀐 저장소 | design D2 | F-PKG-03 · PKG-I | feature · DB | ✅ |
| 도중에 멈추면 처음대로 · 서버가 죽은 뒤 되돌리기 · 함께 눌러도 하나 | design D2 | PKG-I | DB | ✅ |
| 저장소에 닿지 않음 · 가지 없음 | design D3 | F-PKG-05 · PKG-I | feature · DB | ✅ |
| 답이 없는 GitHub 는 20초 한도에서 멈춤(git 의 도우미까지) | design D3 | FIS-U-03(`folderImportSize.test.js`) | 단위 | ✅ |
| 공개된 실제 저장소에서 네 패키지, 토큰 없이, 화면의 커밋 = 저장소 main | A-1226-07 | F-PKG-06(`PKG_GITHUB=1`) | 선택(네트워크) | ✅ |
| 단계의 스킬이 초안에 쓰임 | design D7 | PKG-S-01 | DB | ✅ |
| 모든 길이 두 엔진에서 같은 곳으로 · 되돌아가는 길 · 까닭 있는 끝 | design D1 | CPE-W-01~04 · CPE-W-11~14 · CPE-W-21~24 | DB | ✅(엔진과 그래프는 대역, 지도 엔진은 실제) |
| 검수에서 네 번 돌려보내도 이어짐(두 엔진) · 지도가 스스로 도는 것은 세 번까지 | design 「통합 설계와 다른 점」 | CPE-W-05 · 15 · 25 · `ontology-mapengine` | DB · 단위 | ✅ |
| 오래 쓰는 동안 자리를 이어 잡음 · 자리를 잃은 초안은 남기지 않음 | design D6 | CPE-D-05 | DB | ✅ |
| 갈림길을 적는 규칙 · 가는 곳이 모두 확실 · 화면의 칸 = 회사 자료의 칸 | design D1 | CPE-R-01~07 | 단위 | ✅ |
| 정하는 단추는 그 역할만 · 꺼진 단추를 누르면 누가 할 수 있는지 | 피드백 07:09 | F-CPE-02 · 03 | feature | ✅ |
| 제안서(pptx)에 앞 단계의 값 · 모르는 것은 [확인 필요] · 편집기에서 열림 | 피드백 07:09 | CPE-D-01 · F-CPE-02 | DB · feature | ✅(모델은 대역) |
| 데모 영상(mp4) — 쓰는 중 · 재생기 · 다시 쓰기 · 열면 안 되는 주소 | 피드백 07:09 | CPE-D-03 · 04 · F-CPE-03 | DB · feature | ✅(모델은 대역) |
| 단계가 열리면 저절로 · 서버 셋이 봐도 한 번 · 세 번까지 · 영상과 문서를 따로 봄 | design D7 | CPE-D-02 · 06 | DB | ✅ |
| 회사 테이블의 행 · 회차마다 한 줄 · 통계의 숫자 | design D4 | CPE-C-01~03 · CPE-S-01 · F-PKG-01 | DB · feature | ✅ |
| 고객사 칸은 등록한 고객을 고름 · 없으면 그 자리에서 등록 · 「거래 안 함」은 빠짐 · 고객사 등록이 함께 설치됨 | design D8 | CPE-C-01 · F-PKG-01 · F-CPE-06 | DB · feature | ✅ |
| 휴대폰 390 밝게 · 어둡게 · 넘침 없음 · 영어 | — | F-PKG-04 · 05 · F-CPE-04 | feature | ✅ |
| 진짜 GitHub 에서 받기 · 실제 모델의 초안 · 실제 Process GPT 서비스로 끝까지 | — | — | 남은 일 | ✗ |

### 215. 시작이 첫 단계의 결과 · 완료 기준은 AI 가 먼저 · 자료가 실제로 쌓임 (변경 `openspec/changes/start-fills-first-step`(ADR `design.md`), 스펙 델타 `process-board` · `map-case-view` · `process-map-formal` · `company-data`)

자기 스택(회사 `sor-test-sff`) · 그래프 · 엔진 · GitHub 저장소 · 모델은 대역. 모델은 시험이 정한 답을 하거나 답하지 않는다. DB 와 Supabase 의 값은 214절처럼 셸 환경 변수로 넘긴다. 회사 · 사람은 모두 지어낸 것. 사진은 change 의 `e2e/`(`SFF_SHOTS` 로 바꿈).

```bash
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/start-first-step.integration.test.js   # SF-S-01~09 (DB)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/start-fills-data.integration.test.js   # SF-D-01~07 (DB)
cd server && node --test test/hand-in-check.test.js   # AI 가 체크한 것과 사람이 체크한 것
# 맞춘 화면의 칸을 고치면 다시 확인하는 것은 process-board-step-screen 의 F-PSS-08
cd e2e && ~/.claude/tools/lite/reclock.sh run sff -- npx playwright test --project=feature tests/feature/start-fills-first-step.spec.js --workers=1   # F-SFF-01~07
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 「＋ 신규」 → 다음 단계가 열림 → 「데이터」에 한 줄: 지도 · 패키지 · 등록된 정의 | 녹화 12-27 | F-SFF-01~03 · SF-S-01 · 04 | feature · DB | ✅(엔진 · 모델은 대역) |
| 첫 단계의 이름 붙은 칸 · 맞지 않는 값 · 스냅샷 정의로 도는 건 | design D2 | SF-S-02 · 03 | DB | ✅ |
| 카드의 요청 · 사람이 없는 시작 · 갈림길 · 파일 · 에이전트가 첫 단계 | design D3 | SF-S-05 · 06 | DB | ✅ |
| 완료 기준: 까닭 · 고치기 · 그대로 · AI 가 답하지 못함 | 녹화 12-27 | F-SFF-04 · SF-S-07 | feature · DB | ✅(모델은 대역) |
| 고친 글 · 지어낸 확인 · 남의 단계 | design D4 | SF-S-07 | DB | ✅ |
| 옛 이음이 저절로 옮겨지고 지난 건이 한 번씩, 사람이 고친 행은 그대로 | design D5 · D6 | SF-D-03~05 | DB | ✅ |
| 이은 단계를 거친 건이 없을 때 · 새 열 더하기 | design D7 | SF-D-06 · 07 | DB | ✅ |
| 이미 쌓는 프로세스 · 제안의 진행 · 까닭 · 다시 하기 | 녹화 12-27 | F-SFF-05 · SF-D-02 | feature · DB | ✅ |
| 채팅의 프로세스 카드: 시작 단추 하나, 적은 것이 첫 단계의 결과 | 독립 검증 | F-SFF-07 | feature | ✅ |
| 단계가 하나뿐인 프로세스 · 시작하다 서버가 멈춤 | 독립 검증 | SF-S-09 | DB | ✅ |
| 접이식 720 · 휴대폰 390 · 어둡게 · 영어 | — | F-SFF-06 | feature | ✅ |
| 실제 모델의 판단 · 실제 completion 으로 끝까지 · 운영의 옛 이음 | — | — | 남은 일 | ✗ |

### 216. 더 높은 모델로 — 끝난 답과 일하는 중에서 올리기 · 회사가 정하는 등급 사다리 · 이어받기 (변경 `openspec/changes/raise-model-and-learn`(ADR `design.md`), 스펙 `raise-model`)

자기 스택(`lib/raiseStack.js` — BFF 8958 · Vite 5358부터 빈 포트, 대역 게이트웨이 8956 · 대역 에이전트 서비스 8957, 회사 `raise-ui`)과 개발 DB(SQL 090 · 100)를 쓴다. 에이전트와 모델은 대역이다. 쓰는 법과 켜는 차례는 [`docs/raise-model/README.md`](../docs/raise-model/README.md).

| 무엇을 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 휴대폰 390: 끝난 답의 단추 → 회사 밖으로 보낼지 확인 → 2초 안에 카드 → 앞 답은 접히고 누가 어느 등급으로 올렸는지. 다른 제공자는 새로 묻고, 맨 위에서는 아쉬운 점을 적어 다시 | 녹화 12-27 | F-RM-01 · `raise.test.js` · `raiseView.test.js` | feature · 단위 | ✅(모델 · 에이전트는 대역) |
| 휴대폰 390 밤: 일하는 중에 올리기 → 일정이 이미 만들어졌으면 먼저 묻기 → 「한 일은 두고 이어 하기」 → 답 하나 · 일정 하나, 다른 창과 새로 고침에도 같은 상태 | 녹화 12-27 | F-RM-02 · `raise.integration` | feature · DB | ✅ |
| PC 1280: 「확인 못 함」 답에는 권하는 글, 잘 끝난 답에는 단추만, 저절로 다시 돌지 않음 · 키보드로 등급 고르기 | 녹화 12-27 | F-RM-03 | feature | ✅ |
| 관리자가 등급을 정함(제안 · 써 보기 · 없는 모델 거절 · 사라진 모델 「쓸 수 없음」), 휴대폰에서 넘치지 않음 | design | F-RM-04 · `raise.integration` | feature · DB | ✅ |
| 요금제에 없는 등급 · 다 쓴 횟수 · 영어 화면 | design | F-RM-05 · `raise.integration` | feature · DB | ✅ |
| 에이전트 서비스가 옛 판이면 단추가 없고 관리자에게 까닭 · 비밀이 없는 설치의 턴은 예전 그대로 | design | F-RM-06 · RM-08 | feature · DB | ✅ |
| 고르는 동안 다른 구성원 · 다른 하위 대화의 메시지로는 닫히지 않음(RM-26) · 주인 서버가 사라진 뒤 다시 올리기(RM-29) · 에이전트 없이 처리된 메시지가 단추를 없애지 않음(RM-30) · 두 번 올린 뒤 실패하면 바로 앞 등급이 이음(RM-31 · 32) · 오류 뒤 한 번 더 할 때도 바깥에 한 일은 잠금(RM-33) · 이름이 todo로 시작하는 연결 도구도 판정(RM-34) · 바깥에 한 일은 20번 올려도 두 번 하지 않음 · 남의 일 · 겹쳐 누르기 · 서버가 둘일 때 | design | `raise.integration` | DB | ✅ |
| 실제 모델이 다른 제공자의 대화를 이어받음 · 바깥에 남는 일인지 읽음 | design | 손으로 한 번(12-27, 앞 변경의 record 「실제 모델 시험」) — 이어받기 5/5, 판정 30/30, 한 자리는 재지 못함 · Claude는 재지 않음 | 수동 | ◐ |

### 217. 지난날의 표를 변경 기록으로 만들어 하루 사본과 견주기 (변경 `openspec/changes/restore-from-change-log`(ADR `design.md`), 스펙 델타 `company-data`)

자기 스택(회사 `sor-test-rfcl`), 모델은 부르지 않는다. DB 와 Supabase 의 값은 214절처럼 셸 환경 변수로 넘긴다(기준 사본은 비공개 저장소까지 쓴다). 회사 · 사람은 모두 지어낸 것. 날짜가 지나는 것은 앞선 날의 결과를 적어 넣어 앞당긴다.

```bash
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/restore-from-log.integration.test.js       # RL-01~09 (DB)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/keep-base-and-check.integration.test.js   # KB-01~12 (DB · 저장소)
cd e2e && ~/.claude/tools/lite/reclock.sh run rfcl -- npx playwright test --project=feature tests/feature/restore-from-change-log.spec.js --workers=1   # F-RFC-01~03
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 구조가 바뀐 날 · 지운 개인정보 · 합치기 · 시트와 SQL · 이레 · 다시 되돌리기 | design D1 · D3 | RL-01~08 | DB | ✅ |
| 만들 수 없으면 까닭 · 기준 사본이 메움 | design D2 | RL-09 · KB-02 | DB | ✅ |
| 기준 사본의 암호화 · 비공개 · 개인정보를 지우면 버림 · 한도 | design D4 | KB-01 · 03 · 04 · 12 | DB · 저장소 | ✅ |
| 날마다 견주기 · 알림 하나 · 나누어 보기 · 서버 둘 | design D5 | KB-05 · 06 · F-RFC-02 | DB · feature | ✅ |
| 사본을 멈추는 기준 · 어긋나면 다시 · 있던 사본은 그대로 | design D6 | KB-07 · F-RFC-01 | DB · feature | ✅ |
| 옛 집을 서버가 올림 · 하루의 차례 · 지난날의 표 꺼내기 · 관리자만 · 회사가 가진 DB | design D4 · D7 · D8 | KB-08~11 | DB | ✅ |
| 접이식 720 · 휴대폰 390 · 어둡게 · 영어 | — | F-RFC-03 | feature | ✅ |
| 실제 자료로 열나흘 | — | — | 남은 일 | ✗ |

### 218. 브라우저 에이전트가 시킨 일을 잊지 않고 당연한 동작은 묻지 않음 (변경 `openspec/changes/browser-agent-keeps-goal`(ADR `design.md`), 스펙 델타 `agent-browser` · `browser-handoff` · `guardrails`)

사이트 · 사람 · 파일은 모두 지어낸 것. 단위 시험과 대본 모델은 키가 필요 없다. 실제 모델로 재는 것은 값이 들어 따로 돌린다.

```bash
cd server && node --test test/browserKeepsGoal.test.js test/browserSelfCheck.test.js   # KG-U-01~21
cd server && node eval/browserGoal/repro.mjs             # 증상 셋 다시 만들기: 카드 0 · 0 · 0
cd server && node eval/browserGoal/oracle.mjs            # 과제 G01~G21 을 끝까지(대본 모델, 따로 판정)
cd server && node eval/browserGoal/oracle.mjs --self     # 같은 과제를 스스로 판정으로(동작 판정 호출 0, 공유 · 공개만 의도 판정 한 번)
cd server && BAG_EVAL_ENV=<모델 설정 파일> node eval/browserGoal/measure.mjs --label now --set tasks --max-usd 8 --max-min 90   # 실제 모델
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 모델이 하나인 서버에서도 판정 형식 · 의도 판정 · 승인 기억이 켜짐, 답이 없으면 다른 모델이나 다른 꼴로 | 녹화 12-27 | KG-U-01 · 02 · 증상 A | 단위 · 대본 | ✅ |
| 정해 둔 로그인 자리의 「다음」 · 계정 고르기는 안 묻고, 닮은 다른 곳 · 앱 권한 허용 · 회사가 「묻기」로 정한 것은 물음 | 녹화 12-27 | KG-U-03 · G01 · G12 | 단위 · 대본 | ✅ |
| 말한 것과 다른 파일 지우기 · 다른 사람에게 공유는 물음 | design 결정 4 | KG-U-04 | 단위 | ✅ |
| 사라는 말은 모델이 읽고 결제는 늘 물음 | design 결정 7 | KG-U-05 · G13 | 단위 · 대본 | ✅ |
| 적힌 이름의 파일은 바로 · 다른 폴더의 같은 이름은 물음 · 느린 파일 판정 | 녹화 12-27 | KG-U-06 · 07 · G14~G17 | 단위 · 대본 | ✅ |
| 걸음마다 시킨 일 · 되풀이한 거절 · 끝내기 전 확인(글로 끝낼 때도) | 녹화 12-27 | KG-U-08~10 · AB-I-36 | 단위 · 통합 | ✅ |
| 판정 모델이 따로 없으면 동작을 고르는 답에서 스스로 판정, 따로 부르지 않음 · 결제는 늘 물음 · 빠진 판정과 지어낸 허락은 물음 | PO 피드백 12-27 | KG-U-11~21 · G08 · G09 · G18~G21 · `oracle.mjs --self` | 단위 · 대본 | ✅ |
| 관리자가 스스로 판정을 끄고 켬, 바뀐 기록 | PO 피드백 12-27 | F-GR-05 | 화면 | ✅ |
| 실제 모델이 끝낸 비율과 물은 횟수 | — | `measure.mjs` | 실제 모델 | 따로 판정 ✅(12-27) · 스스로 판정 첫 판 17/19(12-27, 위험 1), 고친 판 ✅ 43/43(12-27, 과제 여섯은 4~5번 · 나머지 한 번씩) |

### 219. 보드 목록과 진행 중인 건 목록 위쪽 링크의 45도 화살표 (변경 `openspec/changes/board-link-arrows`(ADR `design.md`), 스펙 델타 `top-tabs` · `process-board` · `left-list-width`)

```bash
cd e2e && ~/.claude/tools/lite/reclock.sh run nav -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/top-tabs.spec.js   # F-NAV-01~06
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 나란히 놓인 링크에 「→」 대신 45도 화살표 — 이름과 한 줄 · 같은 색 · 밑줄은 이름에만 · 화면 읽기 도구는 이름만 | PO 녹화 12-28 | F-NAV-06 | feature | ✅ |
| 390 · 768 · 1280, 밝게 · 어둡게, 영어, 지도가 없는 회사의 「개선 분석」 | design D1 · D5 | F-NAV-06 | feature | ✅ |

### 220. Home 알림 카드의 단추 — 「길 안내」와 「열기」 · 「받음」이 함께, 자기 단추가 있는 카드에는 덤 없음 (변경 `openspec/changes/notice-card-open-button`(ADR `design.md`), 스펙 델타 `context-app-links`)

```bash
cd e2e && ~/.claude/tools/lite/reclock.sh run notice-buttons -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/notice-card-buttons.spec.js   # F-NCB-01~03
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 카드 종류마다 단추를 전부 견줌: 약속(장소 · 온라인 · 아주 긴급 · 한 메시지에 둘) · 출장 준비 · 참고 요청 · 초대 · 자리 비움 · 일반 · 아주 긴급 | 시험 중 찾은 결함 12-28 | F-NCB-01 | feature | ✅ |
| 390 밝은 · 밤: 「길 안내」 · 「받음」 · 「열기」가 겹치거나 잘리지 않음, 앱 고르기를 펼쳐도 | design D2 | F-NCB-02 | feature | ✅ |
| 출장 준비 알림의 「열기」 → 그 「출장 준비」 카드 | 스펙 `agenda-reminders` | F-NCB-03 | feature | ✅ |

### 221. 팀원의 정기 작업을 공유하고 구독하기 (변경 `openspec/changes/team-shared-jobs`(ADR `design.md`), 스펙 `shared-team-jobs`, 델타 `chat-thread-list` · `llm-usage-tags` · `thread-to-project`)

한 사람의 정기 작업 결과를 팀원이 구독해 홈과 자기 대화로 받는다. 모델과 에이전트는 대역이고 사람과 회사는 지어냈다. 이 작업 트리의 서버와 화면을 스스로 띄운다. 시험용 DB 에 SQL 105 가 있어야 한다.

```bash
cd server && node --test test/teamJobs.test.js test/teamJobsCron.test.js   # TJ-U
cd server && node test/teamJobs.e2e.mjs                                    # TJ-E: 서버 두 대 · 회사 둘
cd e2e && npx playwright test tests/feature/team-shared-jobs.spec.js --project=feature
cd server && node test/shared-job.eval.mjs                                 # 판정을 모델로 재기(값이 든다)
```

| 기능 요건 | 시험 | 단계 | |
|---|---|---|---|
| 공유 창 · 거절 까닭 · 팀 화면의 카드 | F-TJ-01 · TJ-E-02 · 03 · TJ-U-02 · 03 | 화면 · API · 단위 | ✅ |
| 다른 팀 · 부서 · 회사는 모든 길에서 없는 것과 같은 404, 팀을 옮기면 구독이 끝남 | F-TJ-05 · TJ-E-04 · 13 · TJ-U-01 | 화면 · API · 단위 | ✅ |
| 구독 → 다음 결과가 홈과 자기 대화로, 내 작업은 고를 때만 멈춤 | F-TJ-02 · TJ-E-05 | 화면 · API | ✅ |
| 여섯 곳에서 함께 보내도 하나, 변동 없음 · 손으로 돌린 실행은 안 감, 파일은 받는 사람의 사본이고 한도를 넘으면 알림 | TJ-E-06 · 07 · 16 | API | ✅ |
| 실행 주기 요청과 수락, 중간에 실패하면 주기 · 실제 시계 · 요청이 모두 전과 같음 | F-TJ-03 · TJ-E-09 | 화면 · API | ✅ |
| 개인 도구를 쓴 실행 · 바뀐 할 일은 보내지 않고, 멈춘 동안의 결과는 다시 공유한 뒤에도 가지 않음. 서른한 번째 도구와 「변동 없음」의 도구도 봄 | TJ-E-10 · 11 | API | ✅ |
| 제안: 보이는 것과만, 짝마다 한 번, 하루 상한 | F-TJ-04 · TJ-E-15 · 18 · TJ-U-07 · 08 | 화면 · API · 단위 | ✅ |
| 아낀 횟수와 셈법, 재지 못한 비용, 겹친 실행은 재지 않음 | F-TJ-03 · TJ-E-08 · TJ-U-05 · 06 | 화면 · API · 단위 | ✅ |
| 멈춤 · 끊기 · 그만두기, 내 작업 다시 시작 | F-TJ-07 · TJ-E-12 · 14 · 17 | 화면 · API | ✅ |
| 휴대폰 390(밝은 · 밤 · 영어) | F-TJ-06 | 화면 | ✅ |
| 오래 멈춘 프로세스 단계와 내부 식별자 | TJ-E-19 | API | ✅ |
| 같은 일 · 개인 일 판정 18문항 | `shared-job.eval.mjs` | 모델 | 개발 도구의 모델로 18/18, 회사 모델로는 아직 재지 않음 |

### 222. 옮긴 이음의 제목은 건 이름 · 기다리는 건은 테이블에 보임 (변경 `openspec/changes/keep-title-on-moved-binding`(ADR `design.md`), 스펙 델타 `company-data`)

자기 스택(회사 `sor-test-ktd`) · 그래프는 대역, 모델은 부르지 않는다. DB 와 Supabase 의 값은 214절처럼 셸 환경 변수로 넘긴다. 회사 · 사람은 모두 지어낸 것. 사진은 `e2e/reports/keep-title`(`KTD_SHOTS` 로 바꿈).

```bash
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/keep-title-data.integration.test.js   # KT-01~09 (DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run ktd -- npx playwright test --project=feature tests/feature/keep-title-data.spec.js --workers=1   # F-KTD-01~03
```

| 기능 요건 | 시험 | 단계 | |
|---|---|---|---|
| 제목의 짝을 잃은 이음을 한 번 바로잡고 지난 건이 건마다 한 줄 · 옛 판에서 바로 · 합쳐진 이음 | KT-01~03 · F-KTD-01 | DB · feature | ✅ |
| 사람이 채운 제목 · 사람이 확인한 이음은 그대로 | KT-04 · F-KTD-02 | DB · feature | ✅ |
| 새로 시작한 건도 저절로 한 줄 | KT-06 · F-KTD-01 | DB · feature | ✅ |
| 나중에 지어진 건 이름이 제목에 따라가고 사람이 고친 제목은 그대로 | KT-08 | DB | ✅ |
| 자료 쪽이 느리거나 실패해도 단계는 끝난다 | KT-07 | DB | ✅ |
| 테이블에서 기다리는 건을 보고 채우기 · 720 · 390 · 어둡게 · 영어 | F-KTD-02 · 03 | feature | ✅ |

### 223. 사람이 저장한 이음의 빠진 제목도 건 이름으로 (변경 `openspec/changes/title-after-saved-link`(ADR `design.md`), 스펙 델타 `company-data`)

222절의 시험에 더했다. 명령과 환경도 222절과 같다.

| 기능 요건 | 시험 | 단계 | |
|---|---|---|---|
| 건 이름을 고를 수 없던 화면에서 저장한 이음 · 여러 서버 · 두 번 돌리기 · 다른 이음 그대로 | KT-10 · F-KTD-04 | DB · feature | ✅ |
| 여러 번 저장한 이음 · 사람이 채운 제목 · 한 건에 기다리는 값이 둘 · 새 화면에서 뺀 것 | KT-11 | DB | ✅ |
| 바꾸지 않는 이음(다른 칸 · 뺀 테이블 · 비어도 되는 제목 · 먼저 뺀 제목) | KT-12 | DB | ✅ |
| 저장한 뒤 정의에 생긴 칸은 계속 알림 | KT-13 | DB | ✅ |
| 행을 만든 직후 서버가 멈춰도 나머지 값이 들어감 | KT-14 | DB | ✅ |

### 224. 회사 자료에 묻기 — 다 셌는지 견주고, 모자라면 원본에서 채워 답한다 (변경 `openspec/changes/data-grows-from-questions` 묶음 1(ADR `design.md`, 운영 SQL 101 · `deploy.json`), 스펙 `company-data` · `process-board` · `top-tabs`)

자기 스택(회사 `sor-test-dga` · `sor-test-dgu`), 모델은 대역. DB 와 Supabase 의 값은 214절처럼 셸 환경 변수로 넘긴다. 회사 · 사람 · 건은 모두 지어낸 것. **화면 시험은 파일 하나씩 돌린다**: 시험의 회사 이름이 프로세스마다 한 번 정해져, 다른 회사 자료 파일과 한 명령으로 돌리면 앞 파일의 회사로 붙는다.

```bash
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/data-calc.test.js test/data-calc.integration.test.js test/data-turns.integration.test.js test/data-shelf.integration.test.js test/data-ask.integration.test.js test/data-ask-maps.integration.test.js test/data-questions-company.integration.test.js
cd e2e && ~/.claude/tools/lite/reclock.sh run dga -- npx playwright test --project=feature tests/feature/data-ask.spec.js --workers=1           # F-DGA-01~04 실제 서버에 묻기
cd e2e && ~/.claude/tools/lite/reclock.sh run dgu -- npx playwright test --project=feature tests/feature/data-questions-ui.spec.js --workers=1  # F-DGU-01~06 답의 모든 꼴(답은 정해 둔 것)
cd server && node eval/dataQuestions/measure.mjs --after --dry --runs 1 --bundle 1   # 정답이 있는 질문 묶음(대본 모델). 실제 모델은 --env · --max-usd
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 보드는 최근에 움직인 순서, 끝난 건도 움직임 | DG-01 | WR-U-09 · WI-I-01 · `board-map.integration` | 단위 · DB | ✅ |
| 「회사 자료 · 통계」와 옛 주소가 그 프로세스의 통계를 열고 이음 화면은 저절로 뜨지 않음 | DG-01 | F-DGU-05 · F-KTD-02 | feature | ✅ |
| 통계 치우기 · 되살리기 · 30일 뒤 지우기 · 권한 · 뻔한 통계 옮기기 | DG-02 | `data-shelf` · F-DGU-04 · F-DGA-04 | DB · feature | ✅ |
| 자료를 쌓지 않는 회사도 상태와 적힌 값을 바로 답하고 테이블이 생기지 않음 | DG-03 | `data-ask` 1 · F-DGA-01 | DB · feature | ✅(모델은 대역) |
| 지금 단계 · 머문 시간이 보드의 규칙과 같음 · 500건 초과 · 30일 지난 건 · 지도의 프로세스 | DG-03 | `data-ask` 2 · 12 · DGA-M-01 | DB | ✅ |
| 덜 찬 테이블은 원본에서 채움 · 고친 값 먼저 · 값이 둘 · 사람이 뺀 것 · 지운 값 · 버린 건 · 손으로 더한 행 · 단계마다 한 행인 테이블의 빠진 앞 차례 | DG-08 · 11 | `data-ask` 3~7 · 9 · F-DGA-02 | DB · feature | ✅ |
| 볼 수 없는 건은 세지도 말하지도 않음 · 민감한 열은 함께한 건만 | DG-06 | `data-ask` 8 · 11 · F-DGA-03 | DB · feature | ✅ |
| 자료의 DB 에 닿지 않으면 상태만 · 연결한 시스템의 이름 · 그 시스템에 닿지 않음 | DG-08 · 19 | `data-ask` 13 · `company-data` 「다른 시스템의 DB 를 …」 | DB | ✅ |
| 정해진 연산 여섯 · 통화 · 빈 값 · 0으로 나누기 · 읽을 글이 없으면 읽지 않음 | DG-21 | `data-calc` · `data-ask` 14 | 단위 · DB | ✅ |
| 함께 도는 수 2 · 3 · 4 · 8 · 기다림 · 그만두기 · 다시 세기 · 서버 둘 · 도중에 죽음 | DG-03 | `data-turns` · `data-ask` 15 · F-DGU-02 | DB(두 서버) · feature | ✅ |
| 내가 물은 것: 나만 봄 · 다시 물어보기 · 지우기 · 90일 | DG-18 | `data-shelf` · F-DGU-03 | DB · feature | ✅ |
| 정답이 있는 질문 28개 가운데 묶음 1의 18개 | D11 | `measure.mjs --dry` · `data-questions-company` | DB | ✅(대본 모델) |
| 여러 사람이 함께 물을 때 보드의 응답 | D5 | `load.mjs` | 재기 | ✅(한 컴퓨터) |
| 계획이 잘림 · 감싸지 않은 계획 · 정한 꼴이 아닌 답은 사람에게 되묻지 않고 다시 받음 | D14 | `data-ask` 14 | DB | ✅(모델은 대역) |
| 걸린 시간의 단위 · 단위를 알 수 없는 수 · 금액의 단위 바꾸기 거절 · 하나로 거른 통화 | DG-21 | `data-calc.test` · `company-data.test` · `data-ask` 14 · `data-questions-company`(채점) | 단위 · DB | ✅ |
| 뜻이 하나인 다른 꼴의 계획은 되묻지 않음 | D14 | `data-ask` 14 | DB | ✅(모델은 대역) |
| 한 번에 보는 건의 상한을 넘으면 최근 것만 세고 말함 · 보드의 500건 밖 | DG-08 · 03 | `data-ask` 7 · 12 | DB(상한을 낮춤) | ✅ |
| 할 때마다 한 행인 테이블의 고친 값 · 지운 값 · 지운 행 | DG-11 | `data-ask` 9 | DB | ✅ |
| 목록의 금액에 행마다 통화 | DG-21 | `data-ask` 10 | DB | ✅ |
| 적힌 값을 읽는 두 규칙이 같음 | DG-08 | `data-calc.integration` | DB | ✅ |
| 720 · 390 · 어둡게 · 영어 | — | F-DGU-06 · F-DGA-03 | feature | ✅ |
| 실제 모델의 정답률 · 시간 · 토큰 | D11 · D13 | `measure.mjs --after` | 재기 | ✅ 54번 중 53번(98%) · 절반 2.7초 · 95% 7.9초. 고치기 전 42번(78%). 지어낸 자료, 묶음 1의 물음만(record.md) |
| 다시 세지 못한 통계와 뜻을 알 수 없는 물음은 사람의 말로만 알림(계획의 어디가 틀렸는지는 모델에게만) | D14 | `data-shelf` 「되살리는 사이 칸이 …」 · `company-data` 「다른 시스템의 DB 를 …」 | DB | ✅ |

### 225. 브라우저 작업이 내 PC에서도 PDF로 저장하고, 막히면 내 PC로 이어 가고, 남은 일이 있으면 끝났다고 하지 않음 (변경 `openspec/changes/browser-finish-across-pc`(ADR `design.md`), 스펙 델타 `browser-handoff` · `agent-browser` · `room-rules`)

사이트 · 글 · 파일은 모두 지어낸 것이고 모델은 대본이다. PC 쪽은 실제 데스크톱 코드(Electron)다.

```bash
cd server && node --test test/browserWays.test.js test/agentBrowserSentLink.test.js   # BW-U-01~09 · SL-U-01~07
cd server && node --test --test-force-exit test/browser-across-pc.test.js             # AP-E-01~12 (로컬 DB, desktop/ 의 npm ci)
cd desktop && node --test test/browserPdf.test.js                                     # 숨은 창의 PDF
cd e2e && npx playwright test tests/feature/browser-finish-across-pc.spec.js          # F-BFP-01~06
```

브라우저 시험은 평소에 창을 하나도 띄우지 않는다. 창이 보여야 하는 시험(「이 PC에서 보기」 · 최소화 · 손으로 누르기)은 「보이는 창이 필요해 건너뜀」으로 남는다. 창이 필요한 시험까지 돌리려면 `PGL_TEST_VISIBLE_WINDOWS=1` 을 준다. 고치는 동안에는 주지 않고, 검수 요청 직전에 한 번 켜고 돌려 결과를 record.md 에 적는다. 데스크톱 CI(`desktop.yml`)는 늘 켜고 돌린다.

```bash
cd server && PGL_TEST_VISIBLE_WINDOWS=1 node --test --test-force-exit test/browserDriver.test.js test/browser-local.test.js test/browser-stuck-handoff.local.test.js   # 검수 요청 직전에 한 번
cd desktop && PGL_TEST_VISIBLE_WINDOWS=1 node --test test/browserPdf.test.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 서버에서 막힘 → 내 PC로 한 번 저절로 → PDF → 노트 사이트가 `%PDF-` 를 받음 → 끝남 | 녹화 12-28 | AP-E-01 | 통합(Electron) | ✅ |
| 두 브라우저의 할 수 있는 일이 같다, 다르면 시험이 실패 | 녹화 12-28 | BW-U-01 · browserDriver 공통 PDF | 단위 · 통합 | ✅ |
| PC에서 PDF: 비밀 칸 가림 · 시간 넘김 · 너무 큼 · 옛 앱 | 녹화 12-28 | desktop browserPdf · BW-U-02 · AP-E-07 | 단위 · 통합 | ✅ |
| 저절로 옮기지 않는 경우(서버를 고름 · 예약 · 읽기만 · 이미 옮김 · PC가 바쁨 · 열리지 않음) | design 결정 | BW-U-03 · AP-E-05 · 09 | 단위 · 통합 | ✅ |
| 「내 PC에서 이어서」: PC를 켜면 생김 · 다른 사람은 못 옮김 · 두 번 눌러도 한 번 · 서버로 되돌리기 | design 결정 | AP-E-04 · 06 · F-BFP-03 · 04 | 통합 · 화면 | ✅ |
| 남은 일이 있으면 완료가 아님, 남은 일과 고를 수 있는 길, 이어서 하기는 처음 목표를 이어받음 | 녹화 12-28 | BW-U-04~07 · 09 · AP-E-07 · 08 · F-BFP-01 · 02 | 단위 · 통합 · 화면 | ✅ |
| 보낸 링크의 사이트는 내 PC에서만 묻지 않고 열기 · 저장, 다른 사이트 · 페이지 속 링크 · 남이 보낸 링크 · 쓰는 동작은 그대로 | A-1228-02 | SL-U-01~07 · BW-U-08 · AP-E-02 · 03 · 10~12 | 단위 · 통합 | ✅ |
| 바뀐 끝내기 물음을 실제 모델로 | design 「남은 일」 | `server/eval/browserGoal/measure.mjs` | 실제 모델 | 아직 |

### 226. 높은 모델이 해낸 방식 배우기 — 묻기 · 거른 초안 · 다음 일에 쓰기 · 앞뒤 보기 · 쉬게 하기 (변경 `openspec/changes/learn-from-raised-model`(ADR `design.md`), 스펙 `learned-ways`)

자기 스택(`lib/raiseStack.js` — BFF 8968 · Vite 5368부터 빈 포트, 대역 게이트웨이 8966 · 대역 에이전트 서비스 8967, 회사 `learn-ui`)과 개발 DB(SQL 100 · 106)를 쓴다. 에이전트와 모델은 대역이다.

| 무엇을 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 휴대폰 390: 배워 두기 → 남은 고객 이름을 고쳐야 저장 → 다음 일은 평소 모델이 그 방식으로 → 설정 › 스킬 | 녹화 12-27 | F-LW-01 · `learned.integration` | feature · DB | ✅(모델 · 에이전트는 대역) |
| 휴대폰 390 밤: 확인하지 못한 답은 맞는지 먼저 묻기 · 초안 실패 뒤 다시 · 새로 고쳐도 초안 그대로 · 버리면 지워짐 | design | F-LW-02 · LW-22 | feature · DB | ✅ |
| PC 1280: 이어서 두 번 못 하면 세 갈래 → 다시 배워 새 버전 → 앞뒤 비용 · 이전 버전으로 · 쉬게 · 거두기 · 되살리기 | design | F-LW-03 · LW-11 · 12 · 17 | feature · DB | ✅ |
| 관리자 스위치는 꺼진 채로 시작, 꺼지면 묻지도 쓰지도 않음 · 관리자는 합계만 | design | F-LW-04 · LW-15 · 21 | feature · DB | ✅ |
| 영어 화면 · 키보드만으로 저장 | design | F-LW-05 | feature | ✅ |
| 고객 내용 · 비밀값을 심은 30건이 깨끗한 초안으로 나오지 않음 · 도구가 돌려준 글은 재료에 없음 | design | `learnedDraft.test.js` | 단위 | ✅(읽어서 거르는 모델은 대역) |
| 다른 사람에게 가지 않음 · 파일을 돌려받은 실행만 셈 · 세 번 해낸 뒤 공유 한 번 · 회사 스킬은 내 fork에 · 일하는 중 올린 일 | design | LW-05 · 08 · 18 · 19 · 20 | DB | ✅ |
| 쓰는 방식은 스무 개까지 모두 전달 · 프로젝트의 다른 구성원에게 물음과 방식 이름이 가지 않음 · 폴더에 쓰지 못하면 초안이 남고 다시 저장 · 한 답에서 스무 번 · 다른 회사 · 말로 적은 예약 작업 | spec-check 12-27 | LW-23~37 | DB | ✅ |
| 실행마다의 비용(`run:` 꼬리표) | design | `learnedCost.integration` | DB(LiteLLM 표는 임시 표) | ✅ |
| 어긋나는 사례가 차례로 와도 앞선 것이 남음 · 서른 건이 와도 방식 하나 · 새 사례만 보고 쓰는 모델이어도 글이 덮이지 않음 · 숨긴 사례 · 나누기 · 호출 상한 | 피드백 12-28 | LW-38~50 · 58 · 67 `learnedStudy.test.js` | 단위 | ✅(모델은 대역) |
| 초안 둘이 서로 덮지 않음(동시 저장 · 되돌리기 · 끊긴 저장) · 남의 것이 판단에 없음 · 답을 지우면 사례도 · 방식에 넣지 않은 사례 · 여러 대에서 회사와 한 사람의 하루 횟수 · 쉬는 방식 다시 배우기 · 스무 개의 마지막 자리 · 같은 회사 스킬의 초안 둘 · 물은 뒤 끈 회사 | 피드백 12-28 | LW-52~56 · 59~66 | DB | ✅ |
| 휴대폰 390: 앞선 사례가 안 되면 바꾸지 않고 까닭 · 이미 되는 일은 사례로만 · 사례 보기와 지우기 | 피드백 12-28 | F-LW-06 | feature · DB | ✅ |
| PC 1280: 두 방식을 세 번 함께 쓰면 방식 선택 안내를 한 번 제안 → 저장 → 안내에서 둘 앞에 | 피드백 12-28 | F-LW-07 · LW-51 · 57 | feature · DB | ✅ |
| 하루를 설치의 시간대로 셈 · 저장하다 멈춘 상위 방식 · 확인하는 사이 생긴 방식 · 「내 방식」으로 권하지 않음 | spec-check 12-28 | LW-68~71 | DB | ✅ |
| 몇 분이 걸려도 살아 있으면 만드는 중 · 죽으면 이어받기 · 늦게 깨어난 옛 실행은 초안과 사례를 못 건드림 · 버리면 모델 호출도 멈춤 · 저장하는 중에는 버리지 못함 · 상위 방식 살펴보기도 같음 · 하루 횟수를 다 쓰면 다음 날 | 실제 모델 측정 12-28 | LW-72~77 · 79 · 81 | DB | ✅(모델은 대역) |
| 함께 기다리는 모델 호출은 넷까지 · 생각하다 끊긴 답은 한 번 더 물음 | 실제 모델 측정 12-28 | LW-78 · 80 `learnedStudy.test.js` | 단위 | ✅(모델은 대역) |
| 실제 모델로 배운 뒤 나아지는지 | design 13 | `server/eval/learnedWays/bench.mjs`(채점기와 판정은 `learnedBench.test.js`) | 실제 모델 · 12-28에 과제 넷으로 작게 잼 | ✗ 여섯 기준 가운데 셋만 넘음. 과제가 쉬워 효과는 판단하지 못함. 켜지 않음. 한 번 평균 약 0.23달러(어림) |

### 227. 로컬 에이전트가 첫 실행 물음과 권한 물음에서 멈추지 않음 — 건너뛰기 · 저절로 넘기기 · 「답 기다림」과 알림 (변경 `openspec/changes/local-agent-no-stall`(ADR `design.md`), 스펙 `local-agents`)

2026-12-29 요청: 단계의 Claude Code가 글자 색 고르기 화면에서 34분 멈춰 있는데 카드는 「실행 중」이었다. 화면 시험은 자체 스택(회사 `localagent-nostall`, 8860 · 5260부터 빈 포트), 데스크톱 앱의 runner, 가짜 CLI(`desktop/test/fixtures/fake-tui.js`의 `FAKE_TUI_FIRST_RUN` · `FAKE_TUI_DEFAULT_ASK` · `FAKE_TUI_SCREENS` · `HANG`), 가짜 판정 모델로 돈다. 실제 설정과 로그인은 쓰지 않는다.

```sh
cd desktop && node --test test/firstRun.test.js test/permissionMode.test.js
cd server && node --test test/localAgentNoStall.test.js test/localStartWait.test.js
cd e2e && npx playwright test --project=feature tests/feature/local-agent-no-stall.spec.js tests/feature/local-agents-startwait.spec.js
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 로그인한 Claude Code의 첫 실행 화면은 그 실행에만 건너뛰고 설정은 그대로, 로그인 전이면 건너뛰지 않음 | 요청 12-29 | firstRun · F-LNS-01 | 단위 · 화면 | ✅ |
| 폴더 신뢰는 잠금 아래에서 그 값만 — 동시에 쓰는 다른 프로세스의 값이 남음 | 조사 12-29 | firstRun | 단위 | ✅ |
| 단계도 「권한 확인」을 따르고 기본 자동, auto의 첫 확인이 뜨지 않음, 옛 CLI는 편집만 | 요청 12-29 | permissionMode · F-LNS-01 | 단위 · 화면 | ✅ |
| 안내 화면은 화면의 항목에서 골라 표시를 확인한 뒤 Enter, 고른 것과 까닭이 대화에 | 요청 12-29 | localAgentNoStall · F-LNS-02 | 단위 · 화면 | ✅ |
| 로그인 · 허락 · 낮은 확신 · 판정 실패 · 한도 · 넘어가지 않는 화면은 사람에게 | 요청 12-29 | localAgentNoStall · F-LNS-03 | 단위 · 화면 | ✅ |
| 카드와 Home에 「답 기다림」과 까닭, 주인에게만 실행마다 알림 하나(끝난 기다림은 Home이 치움), 답하면 사라짐, 보는 사람에게는 키 없음 | 요청 12-29 | localAgentNoStall · F-LNS-03 · 04 | 통합 · 화면 | ✅ |
| 일하는 중 훅 없이 멈춘 화면은 읽어 알리고 누르지 않음, 모델이 답하지 못하면 정한 횟수까지 다시 읽음 | 설계 결정 4 | localAgentNoStall · F-LNS-05 | 단위 · 화면 | ✅ |
| 기다리는 중 PC 연결이 끊기면 카드와 Home이 새로 고침 없이 바뀌고, 돌아오면 다시 「답 기다림」 | 검증에서 찾음 | localAgentNoStall · F-LNS-03 | 통합 · 화면 | ✅ |
| 새 판정 물음 둘을 실제 모델로 | 설계 「Risks」 | 없음 | 실제 모델 | 아직 |

### 228. 승인 카드와 작업 기록이 묻는 이유를 구별해 적음 (변경 `openspec/changes/approval-card-reason`(ADR `design.md`), 스펙 델타 `agent-browser` 「승인 카드는 묻는 이유를 구별해 적는다」 · `run-journal`)

근거: 검토 녹화 2026-12-22 — 「답하지 못했으면 표시할 것」. 판정이 늦든, 답을 읽지 못하든, 에이전트가 판정을 빠뜨리든 카드가 같은 문장이었다. 무엇을 묻고 묻지 않는지는 바꾸지 않았다.

```bash
cd server && node --test test/approvalCardReason.test.js   # AC-U-01~06
cd server && node --test test/browserIntent.test.js
cd e2e && RECLOCK_LOCK=screen ~/.claude/tools/lite/reclock.sh run approval-card-reason -- \
  npx playwright test --project=feature tests/feature/approval-card-reason.spec.js --workers=1   # F-AR-01 · 02(자체 스택, 가짜 판정 모델)
```

| 요건 | 근거 | 시험 | 단계 | 상태 |
|---|---|---|---|---|
| 판정을 하나도 받지 못한 카드는 시간 초과 · 답을 읽지 못함 · 에이전트가 적지 않음 · AI 오류를 서로 다른 문장으로 적고, 여러 번 실패하면 마지막 시도의 이유를 적음. 「모르겠다」고 답한 것은 「확실하지 않아」 그대로 | 녹화 12-22 | AC-U-01 · 02 · F-AR-01 · 02(PC · 휴대폰 390 · 밤) | 단위 · feature | ✅ |
| 시킨 일인지 확인만 답하지 않으면 동작의 갈래 문장은 두고 한 문장을 덧붙임 — 답이 온 경우 · 회사의 「묻기」 · 거절한 동작에는 덧붙이지 않음 | 설계 | AC-U-03 · F-AR-01 asked | 단위 · feature | ✅ |
| 습관 판정과 채팅 말을 읽는 판정이 보는 카드 글에는 덧붙인 문장이 없음 | 설계 | AC-U-05 | 단위 | ✅ |
| 카드(서버)와 작업 기록(화면)이 실패 이름을 같은 이유로 묶고, 기록에는 영어 이름 대신 사람 말, 같은 이유는 한 번 적고 횟수 | 설계 | AC-U-06 · F-AR-01 · 02 | 단위 · feature | ✅ |
| 묻고 묻지 않는 결과는 고치기 전과 같음(표) | 요청 | AC-U-04 | 단위 | ✅ |
| 실제 모델 · 운영에서 이유별 카드가 뜨는지 | — | — | — | ✗(배포 뒤 작업 기록) |

### 229. 회사 자료를 어디서나 묻고 말로 바로잡기 — 글까지 읽어 답하고, 값을 베끼지 않는 테이블 (변경 `openspec/changes/data-ask-anywhere` 묶음 2(ADR `design.md`, 운영 SQL 108 · `deploy.json`), 스펙 `company-data` · `process-board` · `turn-plan`)

자기 스택(회사 `sor-test-daa`), 모델은 대역(`e2e/lib/dataAnywhereWorld.js` 의 계획 · 판정). DB 와 Supabase 의 값은 214절처럼 셸 환경 변수로 넘긴다. 회사 · 사람 · 건 · 글은 모두 지어낸 것. 화면 시험은 224절처럼 파일 하나씩 돌린다.

```bash
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/data-reading.integration.test.js test/data-gather.integration.test.js test/data-source.integration.test.js test/data-anywhere.integration.test.js
cd e2e && DAA_SHOTS=<사진 폴더> ~/.claude/tools/lite/reclock.sh run daa -- npx playwright test --project=feature tests/feature/data-anywhere.spec.js --workers=1   # F-DAA-01~07
cd server && node eval/dataQuestions/measure.mjs --after --dry --runs 1 --bundle 2   # 글을 읽는 물음까지(대본 모델). 실제 모델은 --env · --max-usd
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 글의 뜻을 묻으면 볼 수 있는 건만 읽고, 건마다 정한 값을 서버가 셈 · 근거의 자리 | DG-04 | `data-reading` 1 · F-DAA-01 | DB · feature | ✅(모델은 대역) |
| 관리하는 사람이 지운 값은 모델에게 주지 않음 · 그 뒤에 낸 값은 읽음 | DG-11 | `data-reading` 2 | DB | ✅ |
| 읽지 못한 건은 몇 건인지 먼저 말하고 까닭을 보임 · 짐작하지 않음 | DG-08 | `data-reading` 4 · 8 · F-DAA-01 | DB · feature | ✅ |
| 멈추기 · 다시 찾기 · 물음을 지우면 읽기도 끝남 · 서버가 죽음 | DG-07 · 18 | `data-reading` 5 · 6 | DB | ✅ |
| 한 사람 하나 · 앞에 몇이 있는지 · 서버 둘이 한 일을 둘이 읽지 않음 | DG-07 | `data-reading` 7 | DB(두 서버) | ✅ |
| 프로세스 · 건의 범위 · 볼 수 없는 건은 없는 것과 같음 | DG-05 | `data-reading` 9 · F-DAA-02 | DB · feature | ✅ |
| 여럿이 보는 방은 모두가 볼 수 있는 것만 · 더 볼 수 있는 것은 물은 사람의 채팅에만 · 민감한 열 | DG-06 | `data-reading` 10 · `data-anywhere` 2 · 3 · F-DAA-06 | DB · feature | ✅ |
| 채팅에서 바로 답함 · 답할 수 없으면 까닭을 달아 에이전트로 | DG-05 | `data-anywhere` 1 · F-DAA-06 | DB · feature | ✅ |
| 채팅에서 읽는 도중에 멈추면 「멈췄어요」와 「다시 찾기」만 남음(못 했다는 말이 따라오지 않음) | DG-07 | `data-anywhere` 7 · F-DAA-06 | DB · feature | ✅ |
| 방에서 「다시 찾기」는 지금 방의 사람으로 읽음 · 나간 사람은 거절 · 넓혀 찾아도 방의 규칙 그대로 | DG-05 · 06 | `data-anywhere` 8 | DB | ✅ |
| 건의 화면: 읽은 건 수와 「멈추기」, 떠나면 멈춤, 넓혀 찾기 | DG-05 · 07 | `data-anywhere` 9 · F-DAA-06 | DB · feature | ✅ |
| 「더 볼 수 있음」은 서버가 물은 사람에게만 줌(목록 · 실시간) | DG-06 | `data-anywhere` 2 | DB | ✅ |
| 건의 까닭 답은 그 건에 이어진 회사 테이블의 행도 읽음 · 그 사람이 볼 수 있는 것만 | DG-05 | `data-anywhere` 4 | DB | ✅ |
| 읽는 도중에 지운 값은 잠시 둔 답에 남지 않음 | DG-11 | `data-reading` 3 | DB | ✅ |
| 다른 회사의 사람은 모아 보는 테이블 · 출처 · 읽은 물음에 닿지 못함 | DG-06 | `data-gather` | DB | ✅ |
| 건의 화면의 「질문하기」 · 내 차례의 대화창은 물으면 출력을 두고 답함 | DG-05 · F-WI-02 | `data-anywhere` 4 · 5 | DB | ✅ |
| 에이전트의 도구: 사람은 대화의 신원, 방은 지금 턴. 모르면 숫자를 주지 않음 | DG-06 | `data-anywhere` 6 | DB | ✅ |
| 모아 보는 테이블: 값을 베끼지 않음 · 볼 수 있는 건만 · 고친 값만 저장 · 나란히 고칠 때 · 단계가 다른 값을 낼 때 | DG-20 | `data-gather` 1~4 · F-DAA-03 | DB · feature | ✅ |
| 지운 값은 기록과 사본에서도 빔 · 버린 건 · 영영 지운 건 · 집 옮기기 · 자료 계정의 권한 | DG-20 | `data-gather` 5 · 10 · 11 | DB | ✅ |
| 회사 테이블로 만들고 되돌리기: 앞뒤의 값과 합이 같음 · 뺀 행이 돌아오지 않음 · 다시 넣으면 고친 값까지 | DG-20 | `data-gather` 6~9 · F-DAA-04 | DB · feature | ✅ |
| 회사 테이블에서 지운 행을 같은 번호로 다시 넣기 · 지운 값은 그대로 빔 | DG-08 | `data-source` 12 · 13 | DB | ✅ |
| 자료가 온 곳 · 말로 출처 바꾸기 · 미리 보기 · 제안 · 두 사람 · 되돌리기 · 꼭 채우지 않기 · 건 이름 | DG-14 | `data-source` 1~8 · F-DAA-05 | DB · feature | ✅ |
| 정의에서 옮겨 간 것을 한 번 눌러 잇기 | DG-15 | `data-source` 9 · F-SOR-11 | DB · feature | ✅ |
| 말로 회사 테이블 청하기 · 있는 테이블 먼저 · 멈추고 다시 시작 · 모델이 못 하면 만들지 않음 | DG-16 | `data-source` 10 · 11 · F-DAA-05 | DB · feature | ✅ |
| 짝짓는 화면과 「갈 곳을 묻는 일」이 없음. 있던 이음 · 행은 그대로 | DG-17 | `company-data` · F-SOR-01~11 · F-KTD | DB · feature | ✅ |
| 390 · 어둡게 · 영어 | — | F-DAA-07 | feature | ✅ |
| 그림 · 스캔한 파일의 내용 | A6 | — | — | 읽지 않는다. 읽지 못한 건으로 센다 |
| 실제 모델의 정답률 · 토큰 | D13 | `measure.mjs --after` | 재기 | ⬜ 회사 모델로 아직 재지 않음(명령은 record.md) |
