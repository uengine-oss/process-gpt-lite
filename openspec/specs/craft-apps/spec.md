# ArtCraft 앱 — 앱을 포함한 설치는 다섯 앱을 모두 제공한다 · 에이전트와 디스크를 공유하지 않아도 도구가 실행된다

## Purpose
2026-11-25 사용자 요청: 「서버에도 크래프트 시리즈 배포해줘」.

운영 환경(<회사>.process-gpt.io/lite)에서 파일 카드를 PhotoCraft로 열면 「이 설치에는 PhotoCraft 앱이 없어 앱 안에서 열 수 없어요」라는 메시지가 떴다. 운영 서버에는 ArtCraft 웹 앱과 CLI가 모두 없어 `craftStatus()`가 어떤 앱도 찾지 못했다. 앱을 설치한 뒤에도 에이전트의 도구는 실행되지 않았다. 도구는 deepagents의 작업 폴더(`/workspace`)를 이 서버의 디스크에서 찾지만, 운영 환경에서는 deepagents가 다른 파드에 있어 이 서버가 해당 디스크에 접근할 수 없다. VectorCraft · PhotoCraft · SoundCraft는 도구 목록을 조회하는 단계부터 `workspace folder not found: /workspace` 오류로 실패했다.

이 스펙은 설치와 운영에 관한 요구사항을 다룬다. 앱 연동 자체에 관한 내용(같은 출처의 iframe, 사용자별 CLI 세션, 라이브 공동 편집, 의도에 따른 도구 활성화)은 process-gpt 저장소의 `openspec/specs/pgpt-pro_craft-apps/spec.md`에 있다.

- 이미지: `install/docker/craft.Dockerfile` · `install/docker/craft-build.sh` → `ghcr.io/uengine-oss/process-gpt-lite-craft:<커밋>` (`.github/workflows/craft-image.yml`). 마지막 단계에는 `/craft/web/<앱>` · `/craft/bin/<앱>-cli`가 있다.
- Docker 설치: `install/docker-compose.yml`의 `craft` 프로필(`./install.sh --with-craft`)이 파일을 `/data/craft` · `/data/craft-bin`에 복사한다.
- 운영: process-gpt-k8s의 `deployments/process-gpt-lite.yaml`에 정의된 서버 Deployment에서 craft initContainer가 같은 위치(PVC `/data`)에 파일을 복사한다. 이미지 내용이 바뀔 때만 다시 복사하고, wasm·js의 `.gz` 파일을 만든다.
- 서버: `server/mcp/craft.js`는 `craftStatus`와 `/mcp/<앱>`을, `server/lib/craftWork.js`는 작업 폴더를 대신할 폴더를, `server/lib/office.js`는 카드를, `server/index.js`는 `/craft` 정적 파일과 `.gz` 제공을 담당한다.
## Requirements
### Requirement: ArtCraft를 포함한 설치는 다섯 앱을 모두 제공한다
시스템은 ArtCraft를 포함한 설치(Docker `--with-craft`, 운영 환경의 craft initContainer)에 다섯 앱(CADCraft · VectorCraft · PhotoCraft · SoundCraft · FilmCraft)의 웹 편집기와 CLI를 모두 갖추어야 한다(SHALL). 설치할 때 `PRO_CRAFT_WEB_ROOT/<앱>/index.html`과 `PRO_<앱>_CLI` 실행 파일을 배치한다. `/api/config`의 `craft`에는 각 앱이 `{web: true, cli: true}`로 표시된다. `/craft/<앱>/`은 해당 앱의 페이지를 제공한다. 페이지가 불러오는 wasm은 `application/wasm`으로 제공하며, 요청에서 gzip을 허용하면 gzip으로 제공한다(VectorCraft의 wasm은 74MB, gzip으로 압축하면 25MB). 앱 하나가 빠지면 해당 앱만 없는 것으로 표시한다.

#### Scenario: 운영 환경에서 PhotoCraft 카드 열기
- **WHEN** craft initContainer가 포함된 서버가 시작된 뒤 운영 주소의 `/lite/api/config`를 조회한다
- **THEN** `craft.photocraft`는 `{web: true, cli: true}`다
- **AND** `/lite/craft/photocraft/`는 200 상태 코드와 HTML을 반환하고, PNG·PSD 파일 카드는 「이 설치에는 PhotoCraft 앱이 없어」라는 메시지 대신 옆 칸의 PhotoCraft로 열린다

#### Scenario: 빠진 구성 요소만 없는 것으로 표시한다
- **WHEN** 웹 루트에 `photocraft/index.html`이 없고, FilmCraft CLI에 실행 권한이 없으며, SoundCraft CLI 경로에 파일이 없다
- **THEN** `craftStatus()`는 photocraft를 `{web: false, cli: true}`, filmcraft를 `{web: true, cli: false}`, soundcraft를 `{web: true, cli: false}`로 표시하고, CADCraft · VectorCraft는 그대로 표시한다

#### Scenario: 설치 확인 시험은 구성 요소가 빠지면 실패한다
- **WHEN** `PRO_CRAFT_WEB_ROOT`와 `PRO_<앱>_CLI`를 지정한 상태로 서버 이미지 안에서 `test/craftInstall.test.js`를 실행한다
- **THEN** 각 앱에 `index.html`이 있고, CLI가 `--version`에 응답하며, MCP `initialize` · `tools/list` 요청에 도구를 제공해야 통과한다
- **AND** 하나라도 없으면 건너뛰지 않고 실패한다(스모크 S-30은 앱이 없는 설치에서 건너뛴다)

---

### Requirement: 웹 앱은 하위 경로에서도 실행된다
시스템은 설치의 하위 경로(게이트웨이 뒤의 `/lite`)에 있는 `/lite/craft/<앱>/`에서 ArtCraft 웹 앱을 실행해야 한다(SHALL). 앱 페이지는 자신의 파일을 상대 경로로 불러온다. 채팅의 편집기 틀(`BASE/craft/<앱>/`)과 라이브 연결(`BASE/api/craft/live`)을 요청할 때도 접두어를 붙인다. PhotoCraft가 요청하는 `fonts/manifest.txt`(문서 글꼴 목록)는 없어도 된다(업스트림 HOSTING.md). 이미지에 해당 파일과 NanumGothic을 함께 포함하면 웹에서도 한글 글자 레이어에 같은 글꼴이 적용된다.

#### Scenario: 브라우저에서 다섯 앱이 실행된다
- **WHEN** 브라우저에서 `/lite/craft/<앱>/`을 연다
- **THEN** 3분 안에 `window.<앱>`(편집기 틀이 사용하는 페이지 API)과 캔버스가 준비된다
- **AND** 앱이 요청한 파일 중 4xx · 5xx 응답을 받은 파일이 없다(`fonts/manifest.txt`는 제외한다)

#### Scenario: 라이브 연결은 접두어가 있는 경로에서도 서버에 도달한다
- **WHEN** 표 없이 페이지의 Origin을 붙여 `wss://<회사>.process-gpt.io/lite/api/craft/live`에 연결한다
- **THEN** 서버가 소켓 연결을 받아 `{type: 'denied', code: 4401}`을 보낸 뒤 4401로 닫는다(다른 Origin이면 4403)

---

### Requirement: 에이전트와 디스크를 공유하지 않는 설치에서도 앱 도구가 실행된다
시스템은 deepagents의 작업 폴더가 이 서버에 없을 때(운영 환경에서는 deepagents가 다른 파드에 있음) 사용자별 대체 폴더(`PRO_CRAFT_WORK_ROOT/<테넌트>/<사람>`, 기본값은 임시 폴더)를 `/workspace`로 삼아 ArtCraft CLI를 실행해야 한다(SHALL). 작업 폴더가 이 서버에 있으면(로컬, Docker) 지금처럼 해당 폴더를 사용한다.
- 도구 목록(`tools/list`)은 작업 폴더가 없어도 조회할 수 있다.
- 도구가 대화 폴더(`/workspace/.bpmn/<대화>/`)에 쓴 파일은 해당 호출이 끝나면 대화 폴더의 storage 사본(`files` 버킷의 `skills/<테넌트>/<대화>/…`, deepagents와 같은 키 인코딩)에 업로드한다. 경로를 지정하지 않고 저장한 문서도 해당 세션에서 다룬 대화 폴더에서 찾아 업로드한다.
- 도구가 대화 폴더의 파일을 열 때 해당 파일이 대체 폴더에 없으면 storage 사본에서 내려받는다.
- 파일을 내려받거나 업로드할 수 있는 대상은 해당 사용자가 사용할 수 있는 대화 폴더로 제한한다. 작업실(`lib/workroom.js`)에서 폴더 접근을 허용하는 규칙과 같다. 대상은 자신의 대화(`context_threads` · `pro_threads`), 실행 권한(runner) 이상을 가진 공유 폴더의 실행 방, 참여한 프로세스 인스턴스의 폴더다. 에이전트가 한 사용자를 위해 호출하는 도구이므로, 테넌트 관리자라도 다른 사람의 폴더는 사용할 수 없다. 그 밖의 폴더에서는 파일을 내려받지 않고, 저장할 위치도 만들지 않으며, 파일을 업로드하지 않는다. 도구는 해당 위치에서 파일을 찾지 못했다는 자체 오류를 반환한다. 서버 기록은 호출마다 파일 이름을 제외하고 한 줄로 남긴다.
- 사용자 자신의 첨부·카드에 해당하는 storage 주소(`…/object/public/files/pgpt-pro/<그 사용자>/…`)를 인자로 전달하면 서버가 해당 파일을 `/workspace/uploads/<사용자>/files/`에 내려받고, 그 경로로 도구를 호출한다. 다른 사람의 주소에 있는 파일은 내려받지 않는다.
- 채팅 카드는 대체 폴더에 있는 파일도 찾는다. 답변에 적힌 경로와 대화 폴더를 확인하고, 해당 파일의 바이트를 업로드해 카드를 만든다.
- 인자로 지정할 수 있는 경로는 `/workspace` 안으로 제한한다. 그 밖의 절대 경로나 상위 폴더 조각(`..`)이 포함된 경로는 도구를 호출하지 않고 거절한다. CLI는 작업 폴더를 현재 폴더로 삼아 실행된다.
- 대체 폴더의 파일은 하루 동안 보관한 뒤 삭제한다. 사본은 storage에 남는다.

#### Scenario: 도구 목록
- **WHEN** 작업 폴더가 이 서버에 없는 설치에서 `/mcp/vectorcraft` · `/mcp/photocraft` · `/mcp/soundcraft`에 `tools/list`를 보낸다
- **THEN** 각 앱의 도구 목록을 반환한다(이전에는 `workspace folder not found: /workspace` 오류가 발생했다)

#### Scenario: 만든 파일을 카드로 표시한다
- **WHEN** 에이전트가 `photocraft_doc_save`로 `/workspace/.bpmn/<대화>/썸네일.psd`에 저장하고 답변에 그 경로를 적는다
- **THEN** 해당 파일이 `skills/<테넌트>/<대화>/` 아래에 업로드되고, 채팅에 「썸네일.psd」 카드가 붙는다

#### Scenario: 첨부한 사진을 앱으로 연다
- **WHEN** 에이전트가 사용자가 첨부한 사진의 storage 주소를 `photocraft_doc_open`에 전달한다
- **THEN** 서버가 해당 파일을 `/workspace/uploads/<사용자>/files/`에 내려받아 연다
- **AND** 같은 회사의 다른 사람이 첨부한 파일의 주소는 파일을 내려받지 않고 그대로 전달한다(앱이 열지 못한다)

#### Scenario: 경로는 /workspace 안으로 제한한다
- **WHEN** 도구 인자에 `/etc/hosts` 같은 다른 절대 경로나 `../x.dxf`처럼 상위 폴더 조각이 포함된 경로가 있다
- **THEN** 도구를 호출하지 않고 「only paths under /workspace」 · 「may not go up a folder」 오류를 반환한다

#### Scenario: 다른 사람의 대화 폴더에서는 파일을 열거나 쓰지 않는다
- **WHEN** 같은 회사 김 대리의 에이전트가 이 대리의 대화 폴더에 있는 `/workspace/.bpmn/<이 대리의 대화>/계약서.psd`를 `photocraft_doc_open`으로 열거나, 해당 폴더에 `photocraft_doc_save`로 저장하려 한다
- **THEN** 서버는 해당 파일을 storage 사본에서 내려받지 않고, 저장할 폴더도 만들지 않으며, 해당 폴더의 storage 사본에 아무것도 업로드하지 않는다
- **AND** 도구는 파일이나 폴더가 없다는 자체 오류(`No such file or directory`)를 반환하고, 이 대리의 채팅·대화 폴더는 그대로 유지된다
- **AND** 김 대리가 실행 권한 이상의 구성원인 공유 폴더의 실행 방에서는 기존처럼 파일을 열고 저장할 수 있다

#### Scenario: 이전 턴의 파일
- **WHEN** 도구가 대체 폴더에 없는 `/workspace/.bpmn/<대화>/사진.psd`를 연다
- **THEN** 대화 폴더의 storage 사본에서 내려받아 연다. 이미 있으면 다시 내려받지 않는다

---

### Requirement: 기본 도구는 공통 MCP를 통해 모든 회사의 에이전트에 연결된다
시스템은 ArtCraft 도구를 회사(테넌트)마다 따로 등록하지 않아도 모든 회사의 에이전트에 연결해야 한다(SHALL). 공유 폴더 · 패널 앱 · 프로세스 개선 · 이음오피스 편집 도구도 같은 방식으로 연결해야 한다. 사용자 결정(2026-11-25): 「기본 툴들은 공통 mcp 이므로, 테넌트에 따로 등록 관계없이 등록될 수 있도록」.
- 기본 도구는 deepagents의 공통 MCP 목록(`COMMON_MCP_SERVERS`, process-gpt-k8s의 `process-gpt-deepagents-config`)을 통해 모든 회사의 에이전트에 연결된다. 이름은 앱마다 `pgpt-<앱>`이다. 주소는 클러스터 내부 서버(`http://process-gpt-lite-server.default.svc.cluster.local:8787/mcp/<앱>`)이고, 헤더는 `Authorization: Bearer {{user_jwt}}`다. 공개 주소의 `/lite`는 `/mcp` 요청을 전달하지 않는다.
- 회사는 개별 도구를 끌 수 있다. 회사의 `tenants.mcp.mcpServers`에 `"pgpt-<앱>": {"enabled": false}`를 설정한다.
- 회사 목록에 같은 이름으로 주소나 명령이 지정된 항목이 있으면 그 항목이 공통 항목을 통째로 대체한다. 다른 설치에서 옮겨 온 낡은 항목(예: `http://localhost:8787/mcp/<앱>`)이면 에이전트는 그 낡은 주소를 받아 도구에 연결하지 못한다. 운영 점검 D-AT-<앱>이 이를 알린다(agent-tools 스펙).
- 도구가 연결된 회사에서도 사용자의 메시지가 해당 앱을 찾기 전에는 앱마다 활성화 도구(`<앱>_start`) 하나만 보인다.

#### Scenario: 회사마다 등록하지 않아도 연결된다
- **WHEN** 회사의 `tenants.mcp`에 `pgpt-photocraft`가 없다
- **THEN** 공통 목록을 통해 에이전트에 PhotoCraft 도구가 연결되고, 사용자가 「포토크래프트로 썸네일 만들어 줘」라고 하면 해당 턴에 photocraft_ 도구가 보이며 만든 파일이 카드로 붙는다
- **AND** `/lite/api/config`의 `agentTools.craft.photocraft`는 `true`(이름표 `["common"]`)이고 D-AT-photocraft가 통과한다

#### Scenario: 회사가 끈 도구
- **WHEN** 회사의 `tenants.mcp.mcpServers`에 `"pgpt-photocraft": {"enabled": false}`가 있다
- **THEN** PhotoCraft 카드는 열리지만 그 회사의 에이전트에는 photocraft_ 도구가 없고, `agentTools.craft.photocraft`는 `false`다

#### Scenario: 같은 이름의 낡은 항목이 공통 항목을 대체한다
- **WHEN** 운영 환경(게이트웨이 뒤)에 있는 회사의 `tenants.mcp.mcpServers`에 `pgpt-photocraft`가 `http://localhost:8787/mcp/photocraft`로 남아 있다
- **THEN** 에이전트는 그 주소를 받아 PhotoCraft 도구에 연결하지 못한다
- **AND** `agentToolsVia.craft.photocraft`는 `["tenant-overrides-common-with-other-url"]`이고, D-AT-photocraft가 「stale tenant MCP registration」으로 실패한다

### Requirement: ArtCraft 창의 머리줄도 어떤 폭에서도 닫기와 이름을 보여 준다
시스템은 ArtCraft 앱 창(CADCraft · VectorCraft · PhotoCraft · SoundCraft · FilmCraft) 머리줄의 닫기(×) 단추와 파일 이름을 문서 창과 같은 규칙으로 폭 360~1600px의 어느 화면에서나 머리줄 안에 표시해야 한다(SHALL). 칸의 실제 너비를 재서 덜 중요한 것부터 줄인다. 줄이는 순서는 앱 이름 배지 숨기기 → 배지를 짧은 글로(대화 연결 → 「저장 안 됨」) → 대화 연결 배지를 점만 → 단추 글자를 떼고 아이콘만(전체 화면 → 최대화 → 공유 → 내려받기) → 「더 보기(⋯)」로 접기(전체 화면 → 최대화) → 마지막으로 「저장 안 됨」을 점만으로 표시하기다. 「문서에 넣기」 같은 돌아가기 단추는 줄이지 않는다. 「더 보기」 메뉴는 머리줄처럼 어두운 색이고, 문서 창의 메뉴와 같이 동작한다.

#### Scenario: F-OC-09 CADCraft 창 — 대화와 연결됨 · 저장 안 됨
- **WHEN** 채팅의 「가나정밀 브래킷 도면.dxf」를 CADCraft로 열어 「대화와 연결됨」 배지가 뜨고, 앱에서 수정해 「저장 안 됨 · ⌘S 로 저장」 배지가 뜬 뒤 폭 360 · 390 · 520 · 650 · 768 · 1000 · 1280 · 1600에서 차례로 본다
- **THEN** 모든 폭에서 닫기가 머리줄 안에 보이고 누를 수 있으며, 이름이 몇 글자 이상 보이고, 머리줄은 넘치지 않는다
- **AND** 닫기를 누르면 창이 닫힌다

### Requirement: ArtCraft 로 보낼지는 모델 판정이 정하고, 앱 이름을 부른 말만 판정 없이 그 앱으로 간다
시스템은 채팅 메시지를 ArtCraft 앱(CADCraft · VectorCraft · PhotoCraft · SoundCraft · FilmCraft)으로 바로 보낼지와 어느 앱의 도구 · 안내를 에이전트에게 줄지를 모델 판정(`server/lib/craftIntent.js`, `lib/judge.js`)으로 정해야 한다(SHALL). 사람 말에서 정규식이나 낱말 목록으로 앱을 고르지 않는다(MUST NOT). 근거는 2026-12-09 결함이다. 「NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어 줘」라고 하면 `lib/office.js` `craftAppsFor`가 「오디오」 + 「만들어」를 보고 이 말을 SoundCraft 쪽 에이전트로 바로 넘겼다. 그래서 브라우저 작업이 시작되지 않았다.

- 앱 이름: 메시지가 앱 이름(「CADCraft」 · 「포토크래프트」 · 「open it in PhotoCraft」)을 부르면 판정 없이 그 앱으로 보낸다. 이름은 말의 뜻을 읽는 것이 아니라 제품을 가리키는 것이므로, 남기는 표는 이름 표 하나뿐이다.
- 판정: 그 밖의 메시지는 한 턴에 한 번 판정한다. 판정이 읽는 것은 사람의 말, 화면에 열어 둔 앱이나 문서, 이 메시지에 첨부한 파일 이름, 최근 대화 몇 줄(사람 · 비서의 말과 올라온 파일 이름)이다. 영어 화면에서는 영어로 묻는다. 보기는 다섯 앱 · 다른 웹 서비스나 사이트(web) · 정해진 때마다 되풀이(schedule) · 그 밖(other)이다. 판정 결과는 `{target: craft | web | other, app, recurring, score}`이며, 고른 것의 점수가 문턱(0.7) 이상일 때만 따른다. 판정은 턴의 다른 읽기와 함께 시작하며, 6초까지 기다린다.
- 바로 에이전트로 보내는 경우: 앱 이름을 불렀거나, 판정이 ArtCraft 앱을 문턱 이상으로 골랐고 반복이 아닐 때다. 화면에 앱이나 문서를 열어 둔 채 한 말은 지금처럼 에이전트로 보낸다. 다만 판정이 web 이나 schedule 을 문턱 이상으로 고르면 라우터로 보낸다.
- 라우터로 보내는 경우: 웹 서비스에 시키는 말, 반복(예약), 그 밖의 말, 그리고 판정이 늦거나 실패했거나 문턱에 미치지 못한 말이다. 잘못 가로채는 것보다 라우터가 고르는 편이 안전하므로, 판정을 받지 못한 말은 ArtCraft 로 바로 보내지 않는다. 열어 둔 것이 없고 앱 이름도 없는 말의 판정은 라우터와 함께 읽고, ArtCraft 앱이 문턱을 넘으면 라우터의 답을 쓰지 않고 에이전트로 보낸다.
- 도구와 안내: 같은 판정 결과로 에이전트에게 그 앱의 도구를 켜 주고(`mcp/craft.js` `activateCraft`) 그 앱의 안내(`lib/office.js` `officeHint`)를 붙인다. 턴의 판정이 없는 실행(예약 실행 · 메일 · 팀원의 일, 판정 전에 에이전트로 간 턴)은 실행할 때 한 번 판정하며, 이때는 schedule 보기를 내지 않는다.

#### Scenario: F-CIJ-01 웹 서비스에 시키는 말은 브라우저 작업으로 간다
- **WHEN** PC(1280)의 채팅에서 「NotebookLM 에서 가나정밀 분기 보고 노트북으로 오디오 오버뷰 만들어 줘」라고 보내고, 판정(대역)이 web 0.94 를 준다
- **THEN** 판정은 한 번만 하고, 라우터가 브라우저 작업을 시작해 작업 카드가 뜬다. 노트 스튜디오(대역 사이트)에서 생성이 끝나면 작업이 끝나고 「… 오디오 오버뷰를 만들었어요」가 보인다
- **AND** 이 말은 에이전트에 가지 않고, SoundCraft 도구 안내도 붙지 않는다(CIJ-I-01 · CIJ-U-03)
- **AND** 고치기 전 코드에서는 이 말이 SoundCraft 안내와 함께 에이전트로 가서 작업 카드가 뜨지 않았다(`results/cij-before-1209.txt`)

#### Scenario: F-CIJ-02 ArtCraft 일은 그 앱의 도구 · 안내와 함께 에이전트로 간다
- **WHEN** 휴대폰(390)의 채팅에서 「분기 보고 발표에 깔 배경음 만들어 줘」라고 보내고, 판정(대역)이 soundcraft 0.91 을 준다
- **THEN** 에이전트가 받은 메시지에는 SoundCraft 도구 안내(`soundcraft_bounce_mix` 등)가 붙어 있고, 에이전트의 답이 대화에 보인다
- **AND** 브라우저 작업 카드는 생기지 않고, 함께 묻던 라우터가 늦게 답한 브라우저 작업도 쓰지 않는다(CIJ-I-02 · CIJ-U-02)

#### Scenario: F-CIJ-03 앱 이름을 부른 말은 판정 없이 그 앱으로 간다
- **WHEN** 휴대폰(390) · 밤 테마의 채팅에서 「SoundCraft 로 알림음 하나 만들어 줘」라고 보낸다
- **THEN** 판정도 라우터도 거치지 않고, SoundCraft 도구 안내와 함께 에이전트로 간다(CIJ-I-03 · CIJ-U-01)
- **AND** 「CADCraft로 평면도 그려 줘」 · 「포토크래프트로 열어 줘」 · 「Make a logo in VectorCraft」도 이름만으로 그 앱이 정해진다. 「평면도 그려줘」는 이름이 아니므로 판정에 맡긴다

#### Scenario: CIJ-I-06 판정이 늦거나 실패하면 라우터에 맡긴다
- **WHEN** 판정 서버가 오류를 내거나 제한 시간 안에 답하지 않거나, 답의 점수가 문턱에 미치지 못한다
- **THEN** 열어 둔 것이 없는 말은 라우터로 가고, 에이전트에 ArtCraft 도구 · 안내를 붙이지 않는다(CIJ-U-04)
- **AND** 앱이나 문서를 열어 둔 채 한 말은 지금처럼 에이전트로 간다

#### Scenario: CIJ-I-04 반복(예약)하라는 말은 라우터로 간다
- **WHEN** 「매주 월요일 아침마다 배경음 만들어 줘」라고 보내고, 판정이 schedule 0.88 을 준다
- **THEN** 이 말은 라우터로 가고(예약은 라우터의 일), 열어 둔 것이 있어도 마찬가지다(CIJ-U-05)
- **AND** 그 예약이 실행될 때는 schedule 보기 없이 다시 판정해, 필요한 앱의 도구를 켠다

#### Scenario: CIJ-I-05 문서를 열어 둔 채 한 말은 지금처럼 에이전트로, 웹 서비스에 시키면 라우터로 간다
- **WHEN** 이음오피스에 「분기 보고.docx」를 열어 둔 채 「제목을 굵게 해 줘」라고 보내고, 판정이 other 를 준다
- **THEN** 라우터 없이 에이전트로 간다(고치기 전과 같음)
- **AND** 같은 문서를 열어 둔 채 「이 문서로 NotebookLM 에서 오디오 오버뷰 만들어 줘」라고 보내 판정이 web 0.9 를 주면 라우터로 간다

#### Scenario: CIJ-U-07 판정은 한 턴에 한 번이고, 도구 · 안내도 같은 결과를 쓴다
- **WHEN** 한 턴이 앞의 지름길 · 라우터 · 에이전트 실행에서 ArtCraft 판정을 여러 번 필요로 한다
- **THEN** 같은 말에 대한 판정은 한 번만 하고, 에이전트로 보낼지 · 켤 앱 도구 · 붙일 안내가 모두 그 결과를 따른다(CIJ-U-08 — 「평면도 그려줘」라는 말만으로는 안내가 붙지 않고, 판정이 준 앱만 안내한다)

#### Scenario: J 실제 모델로 판정을 잰다
- **WHEN** `server/eval/craftIntent/cases.json`의 사례 26개(ArtCraft 12 · 웹 서비스 8 · 반복 3 · 그 밖 3, 한국어 · 영어, 첨부 · 열린 앱 · 최근 대화 포함)를 회사 게이트웨이의 빠른 모델로 세 번씩 판정한다
- **THEN** 사례마다 기대한 보기를 문턱 이상으로 고르고, 턴이 갈 곳(에이전트 · 라우터)도 기대와 같다. 2026-12-09 결과는 78/78, 중앙값 0.97초, 최대 2.2초다(`e2e/results/cij-judge-1209.json`)

