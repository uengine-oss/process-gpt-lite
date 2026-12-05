# ADR: GitHub 주소로 만든 폴더는 그 브랜치의 지금 판 한 장을 받아 보통 관리형 폴더로 둔다

- 상태: 제안 · 2026-12-06
- 결정 기록: 위임 판단 8건(아래 결정 1~8 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `openspec/specs/folder-from-github` 「「새 폴더」에 GitHub 주소를 붙여 넣으면 저장소를 알아보고 이름 · 설명을 채운다」 · 「가져올 수 있는 주소만 받고, 다른 곳으로는 아무 요청도 보내지 않는다」 · 「「가져오기」는 폴더를 바로 만들고, 파일은 요청 밖에서 받아 한 커밋으로 넣는다」 · 「비공개 저장소는 그 사람의 GitHub 연결로 받는다」 · 「한도를 넘거나 실패하면 까닭을 말하고, 다시 시도하거나 빈 폴더를 지울 수 있다」 · 「「GitHub 에서 다시 받기」는 가져온 뒤 폴더가 그대로일 때만 새 판을 받는다」 · 「채팅에서도 GitHub 주소로 폴더를 만든다」 · 「컴퓨터에서 끌어다 놓은 폴더가 GitHub 저장소의 사본이면 그 주소로 가져오기를 권한다」 · 「밝은 · 어두운 테마와 휴대폰에서 읽을 수 있다」
- PR: uengine-oss/process-gpt-lite (feat/folder-add-from-github-url)
- 요청: 2026-12-05 23:04 채팅 「폴더 등록시에 그냥 github 주소만으로 폴더 추가할 수 있는 기능도 만들어라.」

## Context

폴더 목록의 「새 폴더」는 빈 폴더를 만들거나, 내 컴퓨터의 폴더를 끌어다 놓아 그 파일을 올렸다(`folder-drop`, `champion-folders`). GitHub 에 있는 자료로 폴더를 시작하려면 사람이 저장소를 자기 컴퓨터에 받은 뒤 다시 끌어다 놓아야 했다. 「저장소 연결」(`folder-link`)은 이 서버 디스크에 이미 있는 저장소를 등록하는 것이고, 회사 하나만 쓰는 설치에서만 열린다. 주소에서 시작하는 길은 없었다.

이번에 바뀌는 점은 **Lite 서버가 사람이 준 주소로 바깥에 나가 받는다**는 것이다. 운영 서버는 여러 회사가 같이 쓴다. 주소는 사람이 붙여 넣은 글자이므로 그대로 믿으면 안 된다.
- 내부 주소, 서버의 파일 경로, `ext::` 같은 git 전송 방식이 들어올 수 있다(SSRF · 명령 실행).
- 큰 저장소 하나가 디스크와 시간을 다 쓸 수 있다.
- 비공개 저장소의 자격 증명이 어딘가에 남을 수 있다.

코드에서 확인한 바탕:
- 공유 폴더는 Lite 서버 디스크(`PRO_FOLDERS_ROOT/<회사>/<폴더>`)의 git 저장소다. 쓰기는 `S.serial(folder.id)` 로 한 줄로 선다. 운영 볼륨은 한 노드에만 붙는다.
- 내 PC 에서 올린 폴더(`settings.champion`)는 빈 첫 커밋과 중립 속성(`.git/info/attributes`)으로 시작한다. 올라오는 파일 중 링크 · 하위 저장소 · 비밀 파일 · 큰 파일 · 열쇠 모양은 `lib/folders/secrets.js` 의 규칙으로 뺀다.
- 사람의 GitHub 연결은 「설정 › 연결 › GitHub」에서 넣은 토큰이 보관함(`pro_vault_items`, `apikey`/`github`)에 있다. MCP 커넥터(`mcp/connectors/saas.js`)가 쓰는 것과 같다.

## Goals / Non-Goals

**Goals:**
- 「새 폴더」에 주소 하나를 붙여 넣으면 이름 · 설명 · 브랜치가 채워지고, 「가져오기」 한 번으로 그 저장소의 파일이 든 공유 폴더가 생긴다.
- 그 뒤로는 보통 관리형 폴더다. 변형 · 색인 · 찾기 · 에이전트 · 휴지통이 지금과 같이 돈다.
- 어디서 왔는지(저장소 · 브랜치 · 커밋)가 폴더 화면에 남고, GitHub 의 그 화면으로 이어진다.
- 서버가 바깥으로 나가는 요청은 github.com(과 회사가 설정한 GitHub Enterprise)의 그 저장소 하나로만 간다. 크기 · 파일 수 · 시간에 한도가 있고, 넘으면 말로 알린다.
- 비공개 저장소는 그 사람의 기존 GitHub 연결로 받는다.

**Non-Goals:**
- 저장소의 지난 이력 · 다른 브랜치 · 태그 · 이슈를 가져오지 않는다.
- GitHub 로 올리지 않는다. 폴더에서 고친 것은 폴더에 남는다.
- 자동으로 따라 받지 않는다(웹훅 · 주기 확인 없음).
- GitHub App · OAuth 앱을 새로 만들지 않는다.
- GitLab · Bitbucket 등 다른 곳은 받지 않는다.

## Decisions

### 1. 받는 것은 그 브랜치의 지금 판 한 장이고, 폴더에는 커밋 하나로 들어간다

임시 저장소(`PRO_FOLDERS_ROOT/.imports/<폴더>-<실행>`)에 그 브랜치 하나만 얕게 받는다(`fetch --depth=1 --no-tags <주소> +refs/heads/<브랜치>:refs/heads/src`). 폴더 저장소에는 바로 받지 않는다. 임시 저장소에서 파일을 살펴 뺄 것을 뺀 트리를 만들고(임시 색인으로 `read-tree` → `update-index --force-remove` → `write-tree`), 부모 없는 커밋으로 묶는다. 폴더 저장소는 그 커밋을 임시 이름(`refs/pgl-import/snap`)으로 가져와 자기 `main` 위에 같은 트리의 커밋을 하나 만들고(`commit-tree -p <main>`), `merge --ff-only` 로 올린 뒤 임시 이름을 지운다. 그래서 폴더 이력은 「빈 첫 커밋 → GitHub 에서 가져옴: 소유자/저장소 · 브랜치 @ 7자리」이다. 커밋 본문에 그 판의 주소와 커밋 전체 번호가 있다.

검토 대상: `server/lib/folders/gitImport.js` `fetchSnapshot` · `look` · `snapshot` · `land`.

**선택하지 않은 안:** 저장소를 이력째 받아 폴더 저장소로 쓴다 — 이력 속의 비밀 파일 · 큰 파일까지 들어오고, 뺄 것을 빼려면 이력을 다시 써야 해서 커밋 번호가 GitHub 과 달라진다. 크기도 몇 배가 된다. / 폴더 저장소에 바로 받는다 — 검사 전의 객체가 폴더에 남고, 실패하면 폴더를 정리해야 한다.

### 2. 주소는 부분으로 읽고, 받을 주소는 그 부분으로 새로 만든다

`parseRepoUrl` 이 붙여 넣은 글을 호스트 · 소유자 · 저장소 · 브랜치 후보로 읽는다. 받을 주소는 늘 `https://<호스트>/<소유자>/<저장소>.git`, API 는 `https://api.github.com/repos/<소유자>/<저장소>` 로 새로 만든다. 사람이 준 글자는 git 명령에 들어가지 않는다. 호스트는 `github.com` 하나이고, 회사가 `PRO_FOLDERS_GIT_HOSTS` 에 적은 호스트(포트까지 같아야 함)만 더한다. 경로 · `file:` · 다른 방식(`ssh`, `git`, `ext::`) · 이름이나 토큰이 든 주소 · 저장소가 아닌 주소는 요청 없이 `400` 으로 거절한다. 소유자 · 저장소 이름은 GitHub 의 규칙(영숫자 · `-` · `.` · `_`)만 받는다.

git 은 이 서버의 설정을 읽지 않게 돌린다(`GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, `credential.helper=`, `core.askPass=`). 전송은 https 만 허락한다(`protocol.allow=never`, `protocol.https.allow=always`). 리디렉션은 따르지 않는다(`http.followRedirects=false`). 하위 저장소를 따라가지 않고, LFS 필터 · 훅이 돌 일이 없다(작업 트리를 만들지 않음). 들어오는 객체는 검사한다(`transfer.fsckObjects`, `fetch.fsckObjects`). 느린 연결은 끊는다(`http.lowSpeedLimit/Time`). API 는 `redirect: 'manual'` 로 부르고, 같은 곳 안의 리디렉션(이름이 바뀐 저장소)만 한 번 따른다.

시험은 github.com 에 기대지 않는다. `PRO_FOLDERS_GITHUB_STANDIN` 에 루프백 http 주소(대역 — `server/test/fixtures/fakeGithub.mjs`)를 주면 github.com 의 git · API 요청만 그리로 간다. 루프백이 아닌 값은 무시한다.

**선택하지 않은 안:** 붙여 넣은 주소를 정리해서 그대로 `git clone` 에 준다 — 정리 규칙 하나가 빠지면 내부 주소 · 로컬 경로로 나간다. / 이름 해석 결과(IP)로 내부 주소를 막는다 — github.com 하나만 받으면 필요 없다. 회사가 더한 호스트는 운영자가 정한 곳이다.

### 3. 비공개 저장소는 그 사람의 「연결」 토큰을 머리글로만 보낸다

받기 · 확인 · 다시 받기마다 누른 사람의 보관함에서 GitHub 토큰을 꺼낸다(`oauth` 먼저, 없으면 `apikey`). git 에는 `GIT_CONFIG_COUNT/KEY_0/VALUE_0` 환경으로 `http.extraHeader=Authorization: Basic base64(x-access-token:<토큰>)` 를 준다. 명령줄 · 주소 · 폴더 설정 · 로그에는 들어가지 않는다. API 에는 `Authorization: Bearer` 로 보낸다. 토큰은 github.com 의 저장소 요청에만 붙는다. 회사가 더한 GitHub Enterprise 호스트에는 보내지 않는다(그곳은 공개 저장소만 — 그 호스트의 연결은 다음 단계). 대역(`PRO_FOLDERS_GITHUB_STANDIN`)을 둔 개발 · 시험 서버에서는 github.com 몫의 요청이 루프백 대역으로 가므로, 그런 서버에서는 진짜 토큰을 연결하지 않는다. 연결이 없는데 저장소가 보이지 않으면 「GitHub 연결하기」로 안내한다(`needsToken`).

**선택하지 않은 안:** Lite 전용 GitHub App · OAuth 앱 — 요청에 없는 새 등록 · 비밀 관리가 생긴다. 다음 단계로 남긴다. / 폴더에 토큰을 저장해 다시 받기에 쓴다 — 폴더 구성원 누구나 그 사람의 권한으로 받게 된다.

### 4. 받는 일은 요청 밖에서 하고, 상태는 폴더 행에 둔다

「가져오기」(`POST /api/folders/github`)는 주소를 다시 확인한 뒤(화면이 보낸 것은 믿지 않는다) 폴더를 바로 만들고 `202` 로 답한다. 폴더의 `settings.origin` 에 저장소 · 브랜치 · 실행 번호(`run`) · 상태(`queued → fetching → checking → saving → done | failed`) · 진행(단계 · % · 바이트) · 심장 박동(`beat`)을 둔다. 실행은 같은 서버 프로세스의 git 자식 프로세스로 돈다. 상태를 쓸 때마다 「지금 실행 번호가 내 것이고 폴더가 휴지통에 없을 때만」 쓴다. 그래서 더 새 실행이 시작됐거나 폴더가 휴지통에 갔으면 앞 실행은 조용히 끝나고 폴더에 아무것도 쓰지 않는다. 박동이 90초 넘게 없으면(서버가 다시 시작됨) 화면은 실패로 보여 주고 「다시 시도」를 연다. 서버 하나에서 동시에 받는 수는 `PRO_FOLDERS_IMPORT_PARALLEL`(기본 2)이고, 나머지는 「차례를 기다리는 중」이다. 화면은 받는 동안 1.5초마다(목록은 2초마다) 상태를 다시 읽는다.

**선택하지 않은 안:** 요청 안에서 받고 끝나면 답한다 — 큰 저장소에서 요청이 끊기고 진행을 보여 줄 수 없다. / KEDA 작업 파드로 보낸다 — 폴더 저장소가 Lite 서버 파드의 볼륨(한 노드)에 있어서 결과를 다시 그 디스크로 옮겨야 한다. 한도와 동시 실행 수로 한 서버의 부담을 묶는 쪽이 지금 구조에 맞다. 받기가 많아지면 볼륨 구조와 함께 다시 본다.

### 5. 뺄 것은 내 PC 에서 올리기와 같은 규칙으로 빼고, 무엇을 뺐는지 말한다

`look` 이 임시 저장소의 트리(`ls-tree -r -l -z`)를 한 번 훑는다. 링크(120000) · 하위 저장소(160000) · `.gitmodules` · `.lfsconfig`(`SECRETS.structureOf`), git 제어 경로(`gitPart`), 비밀 파일 묶음(`groupOf === 'secret'`), 50MB 넘는 파일, 열쇠 · 토큰 모양이 든 파일(`blockIn`, `cat-file --batch` 로 읽음)을 뺀다. 저장소의 `.gitattributes` 는 보통 파일로 남긴다. 폴더는 내 PC 폴더처럼 중립 속성으로 돌아가므로(`S.ownAttributes`) 저장소의 속성이 폴더 저장소의 동작을 바꾸지 않는다. LFS 가리키는 글은 남기고 수만 센다. 뺀 것은 까닭별 수와 경로(30개까지)를 `origin.left` 에 두고, 띠의 「가져오지 않은 것 N개」에서 펼쳐 본다. 파일 수 한도는 뺀 뒤의 수로, 크기 한도는 받는 동안 객체 폴더 크기로 잰다.

**선택하지 않은 안:** 뺄 것이 있으면 통째로 거절한다 — 흔한 저장소(링크 · `.env.example` 등)를 대부분 못 받는다. / 말없이 뺀다 — 사람은 파일이 왜 없는지 모른다.

### 6. 「GitHub 에서 다시 받기」는 앞으로 감기만 한다

다시 받기는 폴더의 `main` 이 지난 가져오기가 남긴 커밋(`origin.local`)과 같을 때만 한다. 같으면 같은 방식으로 새 판을 받아 「GitHub 에서 다시 받음: …」 커밋 하나로 넣는다(저장소에서 지워진 파일은 폴더에서도 지워진다). 그 사이 폴더가 바뀌었으면(파일 올리기 · 변형 반영 · 에이전트) `409` 로 거절하고 까닭을 말한다. 받을 판이 지난번과 같으면 받지 않고 「이미 GitHub 의 최신 판이에요」. 사람이 누를 때만 받는다. 실패한 가져오기의 「다시 시도」도 같은 길이다. 편집자 이상이 누를 수 있다.

**선택하지 않은 안:** 한 번만 가져오고 끝 — 자료가 GitHub 에서 계속 바뀌는 흔한 경우에 폴더를 새로 만들어야 한다. / 세 갈래 병합(폴더의 고침과 GitHub 의 새 판) — 충돌을 사람에게 보여 줄 길(변형 · 병합 화면)과 함께 설계해야 한다. 다음 단계로 남긴다. / 자동 따라 받기 — 웹훅 받을 공개 주소와 저장소별 등록이 필요하다.

### 7. 이름은 저장소에서, 겹치면 「저장소 (소유자)」 → 「저장소 2」

이름 칸이 비어 있으면 저장소 이름을 쓰고, 이 회사에 같은 이름의 폴더(휴지통 밖)가 있으면 「저장소 (소유자)」, 그것도 있으면 「저장소 2」…를 쓴다. 설명은 저장소 설명이다. 사람이 칸에 적은 것은 덮어쓰지 않는다. `github` 는 폴더 주소(slug)의 예약어에 더했다(`/folders/github/peek` 와 겹치지 않게).

### 8. 컴퓨터에서 놓은 폴더가 GitHub 사본이면 주소로 가져오기를 권한다

`src/folderDrop.js` 는 이미 놓은 폴더의 `.git/config` 에서 원격 주소(이름 · 비밀번호를 뺀 `github.com/소유자/저장소`)를 읽어 올리기 확인 창에 보여 줬다. 그 원격이 github.com 의 저장소 모양이면 「GitHub 주소로 가져오기」를 더해, 누르면 「새 폴더」를 그 주소로 연다. 사람은 올리기를 그대로 고를 수도 있다.

## 그림

### 구조

```mermaid
classDiagram
  class FolderList["src/components/folders/FolderList.vue"] {
    <<component>>
    +form.github
    +peekGithub() 0.35초 뒤
    +ghFacts 공개 · 브랜치 · 크기
    +dropToGithub(url)
    목록 꼬리표 GitHub · 가져오는 중 · 가져오지 못함
  }
  class FolderDropSheet["src/components/folders/FolderDropSheet.vue"] {
    <<component>>
    +githubOf
    emit github
  }
  class FolderDetail["src/components/folders/FolderDetail.vue"] {
    <<component>>
    +origin 띠
    +stageText
    +pullGithub()
    +discardImport()
  }
  class FoldersApi["src/foldersApi.js"] {
    +githubPeek(url)
    +githubImport(body)
    +githubPull(slug)
  }
  class Routes["server/routes/folders.js"] {
    GET /folders/github/peek
    POST /folders/github (202)
    POST /folders/:slug/github/pull
    GET /folders/caps github
  }
  class GitImport["server/lib/folders/gitImport.js"] {
    +LIMITS
    +parseRepoUrl(input, hosts)
    +probe(input, user)
    +peek(url, user)
    +startImport(user, body)
    +pull(folder, user)
    +originView(o)
    -job(folderId, user, run)
    -fetchSnapshot · look · snapshot · land
  }
  class Service["server/lib/folders/service.js"] {
    +createFolder(user, origin)
    +ownAttributes(f)
    +serial(id, fn)
  }
  class Secrets["server/lib/folders/secrets.js"] {
    structureOf · groupOf · blockIn · LIMITS
  }
  class Vault["server/lib/vault.js"] {
    getSecret(user, oauth|apikey, github)
  }
  class ChatFolders["server/lib/chatFolders.js"] {
    createFolder(user, github)
  }
  class McpFolders["server/mcp/folders.js"] {
    folder_create github
  }
  class FolderRow["pro_folders.settings.origin"] {
    <<jsonb>>
    host · owner · repo · branch
    run · state · beat · progress
    commit · local · left · files · bytes
  }
  class GitHub["github.com (시험: fakeGithub.mjs)"] {
    git smart HTTP
    /repos/:owner/:repo
  }
  FolderList --> FoldersApi
  FolderDropSheet --> FolderList : github(url)
  FolderDetail --> FoldersApi
  FoldersApi --> Routes
  Routes --> GitImport
  McpFolders --> ChatFolders
  ChatFolders --> GitImport
  GitImport --> Service : 폴더 만들기 · 한 줄 쓰기
  GitImport --> Secrets : 뺄 것
  GitImport --> Vault : 그 사람의 토큰
  GitImport --> FolderRow : 실행 번호가 내 것일 때만 쓰기
  GitImport --> GitHub : ls-remote · fetch --depth=1 · API
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as Lite 화면
  participant S as Lite 서버(routes · gitImport)
  participant V as 보관함
  participant G as GitHub
  participant D as 폴더 저장소 · pro_folders
  P->>W: 「새 폴더」 주소 칸에 붙여 넣기
  W->>S: GET /folders/github/peek?url=
  S->>S: parseRepoUrl — 호스트 · 소유자 · 저장소 · 브랜치 후보 (아니면 400, 요청 없음)
  S->>V: 그 사람의 GitHub 토큰(있으면)
  S->>G: GET /repos/o/r (Bearer, 리디렉션 같은 곳 한 번)
  S->>S: API 크기가 한도의 5배를 넘으면 413 (git 에 묻지 않음)
  S->>G: git ls-remote --symref HEAD refs/heads/* (Basic 머리글)
  S-->>W: {full, branch, private, description, name}
  W-->>P: 카드 · 이름 · 설명 · 「가져오기」
  P->>W: 가져오기
  W->>S: POST /folders/github {url, name, description}
  S->>S: probe 다시
  S->>D: 폴더 만들기(빈 첫 커밋 · 중립 속성 · origin queued, run)
  S-->>W: 202 폴더
  W-->>P: 폴더 화면, 띠 「차례를 기다리는 중」
  par 요청 밖
    S->>D: state fetching (run 이 내 것일 때만)
    S->>G: fetch --depth=1 --no-tags (https 만, 리디렉션 · 하위 저장소 없음, fsck)
    S->>D: progress (1초마다) · 크기 · 시간 한도 넘으면 멈춤
    S->>S: look — 링크 · 하위 저장소 · 비밀 · 큰 파일 · 열쇠 빼기
    S->>S: snapshot — 임시 색인으로 트리 · 부모 없는 커밋
    S->>D: serial(folder) — main 이 origin.local 인지 → commit-tree -p main → merge --ff-only
    S->>D: state done {commit, local, files, left}
    S->>D: 색인 · 구성원에게 folders 알림
  and 화면
    loop 1.5초마다(받는 동안)
      W->>S: GET /folders/:slug
      S-->>W: origin {state, progress}
    end
  end
  W-->>P: 저장소 · 브랜치 · 커밋 링크 · 파일 N개 · 가져오지 않은 것 N개
```

```mermaid
sequenceDiagram
  participant P as 사람(편집자)
  participant W as 폴더 화면
  participant S as Lite 서버
  participant G as GitHub
  participant D as 폴더
  P->>W: 「GitHub 에서 다시 받기」
  W->>S: POST /folders/:slug/github/pull
  alt 받는 중
    S-->>W: 409 gh_busy
  else main ≠ origin.local (가져온 뒤 폴더가 바뀜)
    S-->>W: 409 gh_diverged 「이 폴더에서 바뀐 것이 있어 …」
  else
    S->>G: ls-remote (브랜치의 지금 커밋)
    alt 지난번과 같음
      S-->>W: {upToDate} 「이미 GitHub 의 최신 판이에요」
    else 새 커밋
      S->>D: origin run 바꾸기(앞 run 일 때만) → queued
      S-->>W: {started} 「GitHub 에서 새 판을 받고 있어요」
      S->>G: fetch --depth=1
      S->>D: 「GitHub 에서 다시 받음: …」 커밋 하나 (ff-only)
    end
  end
```

### 배포

새 서비스 · 파드는 없다. Lite 서버와 웹만 바뀐다. 운영 서버 파드에 `git` 이 있어야 한다(폴더 기능이 이미 쓰고 있음). 바깥으로 나가는 https(github.com · api.github.com)가 막혀 있으면 「GitHub 에 닿지 못했어요」로 실패한다. 새 환경 변수(모두 선택, `server/.env.example`):

| 변수 | 기본 | 뜻 |
|---|---|---|
| `PRO_FOLDERS_IMPORT` | 켬 | `0` 이면 끄고 주소 칸을 숨긴다 |
| `PRO_FOLDERS_GIT_HOSTS` | 없음 | 더 받을 회사 GitHub Enterprise 호스트(쉼표) |
| `PRO_FOLDERS_IMPORT_MAX_MB` | 200 | 한 번에 받는 크기 |
| `PRO_FOLDERS_IMPORT_MAX_FILES` | 20000 | 뺀 뒤의 파일 수 |
| `PRO_FOLDERS_IMPORT_TIMEOUT_S` | 300 | 한 번 받는 시간 |
| `PRO_FOLDERS_IMPORT_PARALLEL` | 2 | 서버 하나에서 동시에 받는 수 |
| `PRO_FOLDERS_GITHUB_STANDIN` | 없음 | 시험 · 시연용 대역(루프백 http 만). 운영에는 두지 않는다 |

## 여러 사용자 · 여러 대일 때

- **상태:** 폴더 행(`settings.origin`)에 있다. 어느 서버 파드가 화면 요청을 받아도 같은 상태를 보여 준다. 실행 번호(`run`)를 조건으로 쓰므로, 두 사람이 동시에 「다시 받기」를 눌러도 한 실행만 이긴다(다른 쪽은 `409`).
- **받는 곳:** 받기를 시작한 서버 프로세스가 끝까지 한다. 폴더 저장소가 그 서버 파드의 볼륨에 있으므로 다른 파드로 넘기지 않는다. 프로세스가 죽으면 박동이 멎고 90초 뒤 실패로 보인다. 남은 임시 폴더는 다음 받기 때 6시간 지난 것을 지운다.
- **상한:** 서버 하나에서 동시에 받는 수는 `PRO_FOLDERS_IMPORT_PARALLEL`, 한 번에 받는 크기는 `PRO_FOLDERS_IMPORT_MAX_MB` 다. 그래서 임시 디스크는 많아야 둘의 곱(기본 400MB)이다. 사람별 · 회사별 한도는 아직 없다.
- **GitHub API 한도:** 토큰 없이는 서버 IP 하나에 시간당 60번이다. 한도에 걸리면 API 없이 git 만으로 확인한다(공개 여부 · 설명만 빠짐). 연결한 사람은 그 사람의 한도를 쓴다.

## Risks / Trade-offs

- [서버 파드가 받는 동안 디스크 · 네트워크를 쓴다] → 크기 · 시간 · 동시 수 한도. 큰 저장소는 「너무 커요」로 끝나고 폴더는 비어 있다(소유자가 지울 수 있다).
- [얕게 받아도 한 판의 객체 전체는 받는다] → 한도 안에서 멈춘다. 받는 중 크기를 1초마다 재므로 한도를 조금 넘을 수 있다.
- [git 이 새 취약점으로 서버를 위험하게 할 수 있다] → 받는 호스트를 GitHub 로 묶고, 작업 트리 · 훅 · 하위 저장소 없이, 객체 검사를 켠 채 받는다. 서버 이미지의 git 을 최신으로 둔다.
- [다시 받기가 폴더의 고침을 만나면 받지 못한다] → 까닭을 말한다. 세 갈래 병합은 다음 단계다. 지금은 새 폴더로 다시 가져오면 된다.
- [「다시 받기」는 누른 사람의 연결로 받는다] → 비공개 저장소에서 연결이 없는 편집자가 누르면 「GitHub 연결하기」로 안내한다.
- [받는 중인 가져오기를 멈추는 단추가 없다] → 폴더를 휴지통으로 보내면 그 실행은 아무것도 쓰지 않고 끝난다. 시간 한도도 있다.
- [저장소 이름이 바뀌고 API 가 답하지 않으면 받지 못한다] → 「저장소가 다른 주소로 옮겨졌어요」로 지금 주소를 붙여 넣게 한다.

## 결과

- 시험: `server/test/folderGithub.test.js`(GH-U-01~04 주소 · 대역 · 브랜치 · 멈춘 실행, GH-I-01~10 대역 GitHub 과 DB), Playwright `e2e/tests/feature/folder-from-github.spec.js`(F-GH-01~08, 카탈로그 §130).
- 지켜볼 것: 서버 기록의 `[folders/github] import`(예상하지 못한 실패), 폴더 행의 `settings->'origin'->>'code'`(실패 까닭별 수: `gh_too_big` · `gh_too_many` · `gh_timeout` · `gh_no_access` · `gh_network`).
