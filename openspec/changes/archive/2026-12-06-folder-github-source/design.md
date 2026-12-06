# ADR: GitHub 저장소가 원천인 폴더 — 같은 커밋 번호로 받고, 등록한 소유자가 확인 창을 본 뒤 올린다

- 상태: 제안 · 2026-12-06
- 결정 기록: 사용자 결정 4건(아래 「사용자 결정」) · 위임 판단 12건(결정 1~12 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `folder-github-sync`(새로) 「「새 폴더」에서 GitHub 주소를 넣으면 「GitHub 와 동기화」와 「한 번 가져오기」 중에서 고른다」 · 「동기화 폴더의 main 은 GitHub 의 커밋 그대로이고, 지난 이력 없이 얕게 시작한다」 · 「「한 번 가져오기」라면 뺐을 것이 있으면 폴더에 넣기 전에 보이고 소유자의 확인을 받는다」 · 「띠는 올릴 것 · 받을 것 · 마지막 동기화를 보이고, 열 때 GitHub 의 끝을 5분에 한 번만 본다」 · 「「GitHub 에서 받기」는 앞으로 감기만 하고, 두 쪽이 다 바뀌었으면 받지 않고 말한다」 · 「「GitHub 로 올리기」는 등록한 소유자만, 확인 창을 본 뒤에, 강제 없이 등록한 브랜치로 올린다」 · 「비밀로 보이는 파일이 든 커밋은 GitHub 로 올리지 않는다」 · 「올리기가 거절되면 까닭을 쉬운 말로 말한다」 · 「동기화는 등록한 사람의 GitHub 연결로 하고, 토큰은 어디에도 남기지 않는다」 · 「에이전트 · 변형 · 내 PC 자리는 지금처럼 작업 사본에서 일한다」 · 「밝은 · 어두운 테마와 휴대폰에서 읽을 수 있다」, `folder-from-github`(고침) 「「새 폴더」에 GitHub 주소를 붙여 넣으면 …」 · 「「GitHub 에서 다시 받기」는 …」
- PR: uengine-oss/process-gpt-lite (feat/folder-github-source — #226 `feat/folder-add-from-github-url` 위에 얹음)
- 요청: 2026-12-06 08:26 채팅 「GitHub이 중심이 되는 폴더도 동기화되는 폴더도 만들어줘. 얘는 GitHub 주소가 곧 원천이야. 그래서 푸시가 가능하지. …」(전문은 `proposal.md`)

## Context

먼저 확인한 것: 사용자가 예전에 말한 「GitHub 주소만으로 하는 폴더 구조」(11-26 폴더 참조의 「GitHub 에 동기화된 폴더」, 11-27 「그 git 주소로 공유」) 가운데 **GitHub 과 주고받는 코드는 main 에 하나도 없었다**. 반영된 것은 PR #226 의 한 방향 · 한 장 가져오기(병합 전)뿐이다. #226 은 받은 파일에서 비밀 파일 · 링크 · 하위 저장소를 빼고 폴더 자기 커밋으로 넣는다. 그래서 커밋 번호가 GitHub 과 달라 **올릴 수 없는 구조**다. 에이전트가 원본 대신 작업 트리(변형)에서 일하는 부분은 이미 운영 중이다(#23 `/api/git`, #86 변형 자리, #103 템플릿 작업 공간).

코드에서 확인한 바탕:
- 공유 폴더는 Lite 서버 디스크(`PRO_FOLDERS_ROOT/<회사>/<폴더>`)의 git 저장소다. `main` 이 펼쳐진 보통 저장소이고, 쓰기는 `S.serial(folder.id)` 로 한 줄로 선다. 운영 볼륨은 한 노드에 붙는다.
- 사람 · 에이전트의 일은 변형(`var/u/…` 작업 트리, 서버 작업실, 내 PC 자리)에서 하고 「반영」(`merge.js M.start`)으로 `main` 에 들어온다. 에이전트는 `/api/git` 토큰으로 받고 `pgpt-agent/*` 가지만 올린다. `main` 은 거절된다.
- 사람의 GitHub 연결은 「설정 › 연결 › GitHub」에 붙여 넣은 Personal Access Token 이다(보관함 `pro_vault_items`, kind `apikey`, site `github` — `src/components/ConnectorCards.vue` 의 `github: { kind: 'token' … }`, `server/mcp/connectors/saas.js`). GitHub OAuth · GitHub App 흐름은 없다.
- #226 의 `gitImport.js` 가 바깥 git 을 안전하게 돌리는 부품(주소 다시 만들기 · https 만 · 리디렉션 없음 · 서버 git 설정 안 읽음 · 객체 검사 · 토큰은 환경 머리글로만 · 한도 · 실행 번호 · 박동)과 대역 GitHub(`server/test/fixtures/fakeGithub.mjs`)을 가지고 있다.

## Goals / Non-Goals

**Goals:**
- 「새 폴더」에서 주소를 넣고 「GitHub 와 동기화」를 고르면, 폴더의 `main` 이 GitHub 브랜치와 같은 커밋 번호로 시작한다.
- 사람이 「GitHub 에서 받기」를 누르면 GitHub 의 새 커밋을 같은 번호로 받고(앞으로 감기), 「GitHub 로 올리기」를 누르면 폴더의 커밋을 그대로 GitHub 로 올린다.
- 에이전트 · 사람은 지금처럼 변형에서 일한다. GitHub 로 나가는 것은 `main` 하나이고, 사람이 확인 창을 본 뒤에만 나간다.
- 띠가 지금 어떤지(같음 · 올릴 것 · 받을 것 · 따로 바뀜)와 실패 까닭을 쉬운 말로 보여 준다.
- 토큰은 어디에도 남지 않는다. 새 SQL 은 없다.

**Non-Goals(이번 P0 에서 하지 않음):**
- 두 쪽이 다 바뀐 폴더 합치기(P1 — GitHub 의 새 커밋을 변형 하나로 만들어 일괄 반영).
- 보호된 브랜치로 「브랜치로 올리고 PR 열기」(P1).
- 자동 받기 · 주기 받기 · 웹훅(P2 · P3 — 아래 「다음 단계: GitHub App」).
- 비밀 모양 파일을 색인 · 미리 보기에서 가리기, LFS 경로 쓰기 막기(P1).
- 「한 번 가져오기」 폴더를 동기화 폴더로 바꾸기(P1).
- 채팅 `folder_create` 의 동기화(P1 — 아래 결정 12).
- GitHub Enterprise 호스트의 동기화(지금처럼 공개 읽기만).

## 사용자 결정

2026-12-06, 계획의 **[사용자]** 세 가지와 앱 연동에 대해 사용자가 답했다:

> 「1번 당연히 폴더 등록하는 사람의 계정으로 해서 GitHub과 연동하려면 앱 연동까지 필요하다면 해야겠지. 소유자가 올리는 거고, 그래 나머지도 그렇게 하면 돼.」

1. **동기화는 폴더를 등록한 사람의 계정으로 한다.** 폴더에는 등록한 사람의 id(`origin.by`)만 두고 토큰은 두지 않는다. 받기 · 5분 확인 · 올리기 모두, 쓸 때마다 서버가 **그 사람의** 보관함 GitHub 연결을 꺼낸다. 그래서 연결이 없는 편집자도 비공개 저장소를 받을 수 있다. 등록한 사람의 연결이 없거나 권한이 없으면 그렇게 말하고(「폴더를 등록한 정하윤의 GitHub 연결이 없어요 …」) 다시 연결하는 길을 보인다. 등록한 사람이 소유자에서 빠지면 멈추고, 다른 소유자가 「내 GitHub 연결로 바꾸기」로 넘겨받는다(그 사람의 연결로 브랜치를 볼 수 있을 때만). → 결정 4 · 11
2. **올리기는 소유자(= 등록한 사람)만 한다.** 계획의 「소유자가 편집자에게 열어 주기」 설정은 뺐다. → 결정 5
3. **올릴 곳과 나머지는 계획의 기본값 그대로.** 등록한 브랜치로 바로 올리고, 보호된 브랜치면 까닭을 말한다. 「브랜치로 올리고 PR 열기」는 P1.
4. **앱 연동:** 지금 Lite 의 GitHub 연결은 붙여 넣은 PAT 이고 GitHub OAuth 흐름이 없다(확인함). P0 는 PAT 로 한다. GitHub App · OAuth 는 다음 단계로 두고, 무엇이 되고 사람이 무엇을 해야 하는지를 아래 「다음 단계: GitHub App」에 적었다. 이번 일에서 앱을 등록하거나 실제 GitHub 를 건드리지 않았다.

## Decisions

### 1. 동기화 폴더는 관리형 폴더에 `origin.mode = 'sync'` 를 단 것이다 — 새 SQL 없음

폴더는 `kind='managed'` 그대로다. 그래서 변형 · 자리 · 일괄 반영 · `/api/git` · 색인 · 찾기 · 휴지통이 바뀌지 않는다. `pro_folders.settings.origin` 에 #226 의 칸(호스트 · 소유자 · 저장소 · 브랜치 · `run` · `state` · `beat` · `commit` · `local` …)을 그대로 쓰고 `mode: 'sync'` 와 동기화 칸을 더한다.

| 칸 | 뜻 |
|---|---|
| `by` · `by_name` | 등록한 사람(누구의 연결로 동기화하나). 토큰 없음 |
| `upstream` | 폴더가 마지막으로 받은(또는 올린) GitHub 커밋 = 숨은 끝 |
| `remote_tip` · `checked_at` · `behind_hint` · `check_code` | 5분 확인이 본 GitHub 끝, 그때, GitHub compare 의 수, 실패 까닭 |
| `sync {run, state: idle\|pulling\|pushing, beat, by, by_name, code, error, at}` | 받기 · 올리기 한 번(폴더마다 하나) |
| `pulled_at/by/by_name` · `pushed_at/by/by_name` · `pushes` | 마지막 받기 · 올리기 |
| `notes` · `fetched` · `consent {by, by_name, at, sha}` | 등록 때 본 것(결정 3)과 확인 |
| `relinked_at` · `relinked_from` | 「내 GitHub 연결로 바꾸기」 기록 |

검토 대상: `server/lib/folders/gitSync.js` 전부, `gitImport.js` 의 `startImport` · `job` · `pull` · `originView` 갈래.

**선택하지 않은 안:** 새 폴더 종류(`kind='github'`) — 변형 · 자리 · 에이전트 경로마다 갈래가 생긴다. / 새 테이블 — 상태가 폴더 하나에 하나뿐이고, 운영 SQL 승인이 필요해진다.

### 2. 등록은 그 커밋을 폴더 저장소로 한 단계만 받고, `main` 을 그 커밋 자체로 둔다

`fetchInto` 가 `git fetch --depth=1 --no-tags --no-write-fetch-head <주소> +refs/heads/<브랜치>:refs/pgl-upstream/tip/<브랜치>` 를 폴더 저장소에 바로 한다(#226 의 안전 설정 · 한도 · 진행 그대로). 받는 동안 `tmp_pack_*` 크기를 재어 한도를 넘으면 멈추고 남은 것을 지운다. 그 뒤 `S.serial` 안에서, `main` 이 아직 만들 때의 빈 첫 커밋(`origin.local`)이고 변형이 없을 때만 `reset --hard <커밋>` 으로 `main` 을 옮긴다(`landRegistered`). 폴더 쪽 커밋을 위에 더하지 않으므로 폴더와 GitHub 의 번호가 같고, 「올리기」가 앞으로 감기가 된다. GitHub 쪽 끝은 숨은 이름 둘에 둔다 — 받은 끝 `refs/pgl-upstream/tip/<브랜치>`, 받는 중의 임시 `refs/pgl-upstream/in/<브랜치>`. `gitHttp.js` 는 이 이름들(과 #226 의 `refs/pgl-import`)을 어떤 토큰에게도 숨긴다(`SERVER_REFS`).

계획과 다른 점: 계획은 `refs/pgl-upstream/<브랜치>` 하나였다. 받는 동안의 객체를 받은 끝과 나누려고 `tip/` · `in/` 둘로 했다.

**얕은 저장소 시험(계획의 P0 첫 시험) — 된다.** `file://` 실험과 GS-I-08(`/api/git`)에서: 얕은 폴더(`.git/shallow` = 등록 커밋)를 에이전트 토큰으로 clone 하면 얕은 사본이 오고, `pgpt-agent/run1` 을 올리고, 그 변형을 반영하고, 소유자가 GitHub 로 올리면 GitHub 에 같은 커밋이 생긴다. `main` · 숨은 이름은 목록에 없고 올릴 수 없다. GS-I-09: 내 PC 자리의 올리기 검사(`sources.js inspect`)는 바뀐 파일만 보므로 GitHub 에서 원래 있던 링크 · 하위 저장소 · `.env` 때문에 거절되지 않는다. 그 뒤 받기는 깊이 제한 없이 받고 앞으로 감기가 된다. **그래서 「이력 전체로 바꾸기」는 하지 않았다.** `inspect` 의 전체 트리 한도(2만 개 · 1GB)는 등록 한도(2만 개 · 200MB)보다 작지 않아 값을 바꾸지 않았다.

**선택하지 않은 안:** 이력 전체 — 크기가 몇 배이고 옛 비밀까지 온다. / 블롭 없는 부분 복제 — 읽을 때마다 GitHub 에 나가야 하고 자격 증명을 저장해야 한다. / #226 처럼 임시 저장소에 받고 옮기기 — 같은 커밋을 쓰므로 옮길 까닭이 없다.

### 3. 「한 번 가져오기」라면 뺐을 것은 폴더 행이 생긴 뒤 · `main` 에 넣기 전에 보이고 확인을 받는다

같은 커밋을 쓰므로 파일을 뺄 수 없다. `survey` 가 받은 커밋의 트리를 #226 과 같은 규칙(`secrets.js structureOf` · `groupOf` · `blockIn`, git 제어 경로, 50MB, LFS 가리키는 글 — `cat-file --batch` 로 내용까지)으로 훑어 까닭별 수 · 경로(50개까지)를 센다. 하나라도 있으면 `main` 을 건드리지 않고 `state: 'review'` 로 멈춘다(커밋은 숨은 끝에서 기다림). 띠가 수와 경로를 보이고, 소유자가 「그래도 동기화」(`POST …/github/consent {sha}` — 본 커밋이 그대로일 때만 `main` 으로) · 「한 번 가져오기로 바꾸기」(`…/github/snapshot` — 숨은 끝과 `.git/shallow` 를 지우고 #226 의 가져오기로) · 「그만두기」(빈 폴더 지우기) 중에서 고른다. 소유자가 아니면 기다린다는 말만 보인다. 확인 전에는 받기 · 올리기가 `409 gh_review` 다.

계획과 다른 점: 계획은 「등록하기 전에」(폴더를 만들기 전) 보이고 동의를 받는 것이었다. 열쇠 모양 · LFS 가리키는 글은 파일 내용을 읽어야 알 수 있어서 받아야 하고, 받은 것을 폴더 밖 임시 폴더에 두면 6시간 청소와 다시 받기가 얽힌다. 그래서 폴더 행을 만들고 커밋은 숨은 이름에 둔 채, `main` 에 넣기 전에 묻는다. 확인 전의 폴더에는 파일이 없고 에이전트 · 색인 · 찾기에 아무것도 가지 않는다.

**선택하지 않은 안:** 「붙여 넣을 때」 API 의 트리로 미리 보기 — 내용 검사(열쇠 · LFS)가 안 되고, 큰 저장소의 트리 API 는 잘린다. / 말없이 넣기 — 사람이 `.env` 가 폴더에 있는 줄 모른다.

### 4. 동기화는 등록한 사람의 연결로 한다 (사용자 결정 1)

`registrant(folder)` 가 `origin.by` 가 아직 그 폴더의 소유자인지 보고, `IMP.tokenOf({ id: by }, spec)` 로 그 사람의 보관함 토큰을 쓸 때마다 꺼낸다(`oauth` 먼저, 없으면 `apikey`). 등록 · 5분 확인 · 받기 · 올리기가 모두 이 길이다. 토큰은 #226 과 같이 `GIT_CONFIG_COUNT/KEY_0/VALUE_0` 환경의 `http.extraHeader` 로만 git 에 가고, API 에는 `Bearer` 로 간다. 연결이 없거나 볼 수 없으면 `connectionFailure` 가 누른 사람에 맞춰 말한다 — 등록한 사람 자신이면 「GitHub 연결하기」, 다른 사람이면 「폴더를 등록한 {이름}의 GitHub 연결이 없어요. 그분이 다시 연결하거나, 소유자가 「내 GitHub 연결로 바꾸기」를 해 주세요.」. 공개 저장소는 등록한 사람의 연결이 없어도 받을 수 있다(올리기는 연결이 있어야 한다).

계획과 다른 점: 계획의 기본값은 「누른 사람의 토큰」이었다.

**선택하지 않은 안:** 누른 사람의 토큰 — 사용자가 등록한 사람의 계정으로 정했다. / 폴더에 토큰 저장 — 폴더 구성원 누구나 그 권한을 쓰게 되고, 토큰이 디스크 · 백업에 남는다.

### 5. 올리기는 등록한 소유자만, 확인 창이 보인 그 커밋만 (사용자 결정 2)

`pusher` 가 소유자 · 등록한 사람 · 그 사람의 토큰을 확인한다(편집자 `403 gh_owner_only`, 등록하지 않은 소유자 `403 gh_not_registrant` + 「내 GitHub 연결로 바꾸기」, 토큰 없음 `409 gh_no_connection`). 올리기는 두 번에 나눈다.
1. **확인(`POST …/github/push/preview`) — 아무것도 올리지 않는다.** 저장 안 된 편집을 커밋하고(`S.commitMain`), GitHub 끝을 본다(`ls-remote`). 받은 끝과 다르면 `409 gh_must_pull`. 같으면 나갈 커밋(`tip..main`)의 목록 · 파일 수 · **작성자 · 커미터의 이름 <메일>** · 막을 것(결정 8)을 돌려준다. 확인 창은 공개 저장소면 「누구나 볼 수 있어요」를 덧붙인다.
2. **올리기(`POST …/github/push {head}`)** — 확인을 다시 하고, 창이 보인 `head` 와 지금이 다르면 `409 gh_moved_on`. 서버가 부르는 것은 늘 `git push --porcelain --no-verify --no-follow-tags <주소> <head>:refs/heads/<등록한 브랜치>` 하나다(`refspec` 이 40/64자리 커밋과 브랜치 모양만 받는다). `+` · `--force` · `--force-with-lease` · `--mirror` 는 코드에 없다(GS-U-01 이 코드를 읽어 확인). GitHub 은 앞으로 감기가 아니면 받지 않는다. 성공하면 숨은 끝을 옛 값 조건으로 옮긴다(`update-ref <tip> <head> <old>`).

계획과 다른 점: 받기는 요청 밖(결정 6), 올리기는 요청 안에서 끝낸다. 올리는 것은 등록 뒤의 커밋뿐이라 작고, 결과(성공 · 거절의 말)를 확인 창에 바로 보여 주는 것이 쉽다. 시간 한도는 #226 의 300초 그대로다. `push_by` 설정은 뺐다(사용자 결정 2).

**선택하지 않은 안:** 「반영하면 바로 올리기」 — 사람이 보지 않은 이름 · 메일이 밖으로 나간다(P2 선택 사항으로 남김). / 확인 없이 단추 한 번 — 공개 저장소에 메일이 남는 일을 사람이 모른다.

### 6. 받기는 요청 밖에서, 앞으로 감기만

편집자 이상이 누른다. `pull` 이 등록한 사람의 연결로 GitHub 끝을 보고(`ls-remote`), 받은 끝과 같으면 「이미 최신」, `main` 이 받은 끝과 다르거나 저장 안 된 편집이 있으면 `409 gh_diverged`(아무것도 받지 않음), 아니면 실행 번호를 잡고(`claim` — `sync.state` 를 조건부 갱신, 이미 돌고 있으면 `409 gh_busy`) `202` 로 답한 뒤 `pullJob` 이 뒤에서 한다: `refs/pgl-upstream/in/<브랜치>` 로 깊이 제한 없이 받기 → 받은 끝이 새 끝의 조상이 아니면(GitHub 이력이 다시 쓰임) `gh_rewritten` 으로 멈춤 → `S.serial` 안에서 `commitMainNow` · `merge --ff-only` · 숨은 끝 옮기기 → 색인 · 알림 → `in/` 지우기. 화면은 받는 동안 1.5초마다 상태를 읽는다. 열린 변형은 건드리지 않는다(`main` 이 움직인 것은 다른 변형이 반영된 것과 같다).

**선택하지 않은 안:** 두 쪽이 다 바뀌었을 때 세 갈래 병합 — 충돌을 사람에게 보여 줄 길이 필요하다. P1 에서 GitHub 의 새 커밋을 변형 하나로 만들어 지금의 일괄 반영(충돌 고르기 · 에이전트에게 맡기기)으로 합친다. 결과가 양쪽을 부모로 가진 커밋이라 올리기가 앞으로 감기가 된다. / 다시 쓰인 이력 따라가기 — 폴더의 커밋을 버리게 된다. P2.

### 7. 열 때 GitHub 끝을 5분에 한 번만 본다

`GET …/github/status` 가 `check(folder)` 를 부른다. `checked_at` 이 5분보다 오래됐을 때만 조건부 갱신이 이기고(`update … where checked_at < now() - 5분 returning id`), 이긴 요청 하나만 GitHub 에 묻는다 — 여러 사람 · 여러 파드가 동시에 열어도 한 번이다. 등록한 사람의 연결로 `ls-remote` 하고, 끝이 다르면 GitHub 의 compare API(`/repos/o/r/compare/<받은 끝>...<새 끝>`)로 받을 커밋 수를 센다. 객체가 없으니 폴더 안에서는 셀 수 없기 때문이다. compare 가 답하지 않으면 「받을 것 있음」이다. 실패는 `check_code` 에만 남기고 화면을 막지 않는다.

**선택하지 않은 안:** 서버가 주기로 모든 폴더를 확인 — 폴더 수만큼 GitHub 요청 · API 한도를 쓰고, 그 사람이 보지 않는 폴더까지 묻는다. 웹훅(아래 다음 단계)이 맞는 길이다.

### 8. 나갈 커밋에 비밀 모양이 있으면 올리지 않는다

`outgoing` 의 `broughtIn` 이 나갈 커밋들이 새로 들여오는 파일(지운 뒤의 것까지 — 이력에 남으므로)을 모아, 내 PC 올리기와 같은 `SECRETS.refusedIn`(이름 · 막는 열쇠 모양)과 GitHub 의 100MB 한도로 본다. 걸리면 확인 창에 경로를 보이고 「올리기」를 막으며, 서버도 `422 gh_secret` 으로 거절한다. 등록 때 GitHub 에 이미 있던 파일은 다시 막지 않는다(그쪽에 이미 있다).

### 9. 거절의 말은 git 출력에서 까닭을 읽어 정하고, GitHub 만 아는 것은 GitHub 의 말을 붙인다

`pushFailure` 가 git 의 stderr · stdout(ANSI 와 주소 속 자격 증명을 지운 것)을 읽어 코드를 정한다: `gh_protected`(GH006 · protected branch — GitHub 의 말 포함), `gh_sso`, `gh_workflow`, `gh_rejected`(GH013 · push protection · repository rule · 그 밖의 `[remote rejected]` — `remote:` 줄 그대로), `gh_must_pull`(`[rejected]` · fetch first · non-fast-forward), `gh_no_write`(403 · Permission denied — 등록한 사람이 눌렀는지에 따라 말이 다름), `gh_no_connection`(401 · 자격 증명 묻기), `gh_network`(시간 초과 · 연결 실패), `gh_failed`. 실패는 `sync.code/error` 에 남아 띠의 「지난번 동기화 — …」로 보인다. 실제 GitHub 의 문구(보호 규칙 · 비밀 차단 · 조직 SSO)는 대역으로 흉내 낸 것이라 손 점검이 남아 있다(「결과」).

### 10. 에이전트는 바뀌지 않는다

`kind='managed'` 라서 채팅의 변형 실행 · 프로세스 단계의 `projectRepoFor`(cli-agent 가 `/api/git` 으로 받고 `pgpt-agent/*` 만 올림) · 서버 작업실 · 내 PC 자리가 그대로 돈다. 고친 곳은 `gitHttp.js` 의 숨김 목록 하나다(`SERVER_REFS = ['refs/pgl-upstream', 'refs/pgl-import']`). 사람이 `main` 에 바로 하는 일(파일 올리기 · 문서 저장)도 그대로이고, 「올리기」를 누르기 전에는 GitHub 에 가지 않는다.

### 11. 등록한 사람이 떠나면 멈추고, 다른 소유자가 「내 GitHub 연결로 바꾸기」로 넘겨받는다 — P0 는 최소로

등록한 사람이 소유자에서 빠지면 `registrant` 가 `409 gh_registrant_gone` 을 내고, 소유자의 띠에 「내 GitHub 연결로 바꾸기」가 보인다. `relink` 는 누른 소유자의 연결로 GitHub 브랜치 끝을 볼 수 있을 때만 `by` · `by_name` 을 바꾸고 `relinked_at` · `relinked_from` 을 남긴다. 그 연결로 쓸 수 없으면(`permissions.push === false`) 「이 연결로는 받기만 돼요」라고 알린다. 소유권을 넘기는 화면 흐름(넘길 때 함께 묻기)은 P1 이다.

### 12. 채팅의 `folder_create` 는 이번에 동기화를 받지 않는다 — P1

채팅 도구에 `sync` 를 더하는 것은 코드로는 짧지만, 등록 확인(결정 3)과 올리기 확인(결정 5)을 채팅 안에서 어떻게 보일지(카드 · 사람 단계)를 함께 정해야 한다. 그래서 P1 로 두었다. 채팅에서 GitHub 주소로 만든 폴더는 지금처럼 「한 번 가져오기」다.

## 다음 단계: GitHub App (사람이 할 일 포함)

**무엇이 되나:**
- PAT 를 붙여 넣지 않는다. 사람은 「GitHub 연결」에서 GitHub 화면으로 가서 앱을 허락하고(OAuth — 사용자 토큰은 8시간에 만료되고 새로 고침 토큰으로 이어짐), 회사 관리자는 앱을 **저장소별로** 설치한다(어느 저장소를 Lite 가 볼 수 있는지 GitHub 에서 고름).
- 웹훅(`push` 이벤트)으로 GitHub 에 새 커밋이 생기면 Lite 가 곧 안다 — 5분 확인이 필요 없고, 원하면 폴더가 그대로일 때 자동 받기(앞으로 감기만)를 켤 수 있다.
- 권한이 저장소 · 항목별로 좁혀진다(Contents · Pull requests …). 보호된 브랜치에는 「브랜치로 올리고 PR 열기」(P1)를 앱 권한으로 한다.
- 등록한 사람이 떠나도 설치 토큰(앱 봇 이름)으로 받기를 이어 갈 수 있다(올리기는 사람 이름으로 남기려면 사용자 토큰).

**사람이 할 일(코드보다 먼저):**
1. **누가 · 어디서:** Lite 를 운영하는 쪽의 GitHub 조직 관리자(운영 서버 하나에 앱 하나. 설치형은 그 회사가 자기 조직에 하나). GitHub → 조직 Settings → Developer settings → GitHub Apps → New GitHub App.
2. **이름 · 주소:** 이름 「Process GPT Lite (회사)」, Homepage URL = Lite 공개 주소(`PRO_PUBLIC_URL`).
   - Callback URL: `<PRO_PUBLIC_URL>/api/connectors/github/app/callback`(만들 경로), 「Request user authorization (OAuth) during installation」 켬, 「Expire user authorization tokens」 켬.
   - Setup URL(선택): `<PRO_PUBLIC_URL>/api/connectors/github/app/setup` — 설치 · 저장소 바뀜 뒤 돌아올 곳.
   - Webhook: Active, URL `<PRO_PUBLIC_URL>/api/folders/github/webhook`(만들 경로), Secret = 32바이트 넘는 임의 값.
3. **권한(Repository permissions):** Contents — Read and write · Metadata — Read-only(필수) · Pull requests — Read and write(P1 의 PR 열기) · Workflows — 필요할 때만 Read and write(`.github/workflows` 를 바꾸는 커밋을 올리려면). Account permissions 는 없음.
4. **이벤트(Subscribe to events):** Push(자동 받기) · 설치(Installation · Installation repositories — 자동으로 옴).
5. **설치할 수 있는 곳:** 여러 회사가 쓰는 운영 서버는 「Any account」, 한 회사 설치형은 「Only on this account」.
6. **만든 뒤:** App ID · Client ID 를 적고, Client secret 과 Private key(.pem)를 만든다. 이 값들은 git 에 넣지 않는다.
7. **비밀 넣기(k8s):** 클러스터에 손으로 Secret 을 만든다 — `kubectl -n <Lite 네임스페이스> create secret generic pgpt-lite-github-app --from-literal=PRO_GITHUB_APP_ID=… --from-literal=PRO_GITHUB_APP_CLIENT_ID=… --from-literal=PRO_GITHUB_APP_CLIENT_SECRET=… --from-literal=PRO_GITHUB_APP_WEBHOOK_SECRET=… --from-file=PRO_GITHUB_APP_PRIVATE_KEY=<앱>.pem`. GitOps 저장소의 Lite Deployment 에는 `envFrom: secretRef: pgpt-lite-github-app` 만 더한다(값은 저장소에 없음).
8. **공개 주소:** 웹훅이 닿으려면 Lite 의 `/api/folders/github/webhook` 이 게이트웨이 밖에서 열려 있어야 한다(로그인 없이 — 서명으로 확인).

**코드에 남긴 이음매:**
- `gitImport.js tokenOf(user, spec)` — 토큰을 꺼내는 곳이 여기 하나다. 이미 보관함의 `oauth` 를 `apikey` 보다 먼저 본다. 앱의 사용자 토큰을 `oauth`/`github` 로 보관하면(새로 고침 포함) 받기 · 올리기 코드는 그대로다.
- `gitSync.js registrant(folder)` · `origin.by` — 누구의 연결인지 정하는 곳. 설치 토큰으로 받기를 하려면 `origin.via: 'app'` · `installation_id` 를 더하고 여기서 갈래를 낸다.
- `gitSync.js check(folder)` · `pull(folder, user)` — 웹훅 처리기는 저장소 · 브랜치가 맞는 동기화 폴더를 찾아 `check` 로 끝을 적고, 자동 받기를 켠 폴더만 `pull` 을 부르면 된다(앞으로 감기만, `409` 는 띠에 남김).
- `pushFailure` 코드 · 띠의 말은 앱 토큰에서도 같다. `ConnectorCards.vue` 의 GitHub 카드에 「GitHub 앱으로 연결」을 더한다.

## 그림

### 구조

```mermaid
classDiagram
  class FolderList["src/components/folders/FolderList.vue"] {
    <<component>>
    +ghMode sync | snapshot
    +pickMode(m)
    고르기 folder-gh-mode
    목록 꼬리표 GitHub 동기화 · 확인 기다림
  }
  class GithubSyncBand["src/components/folders/GithubSyncBand.vue (새로)"] {
    <<component>>
    +status() 열 때
    +pull() · consent() · toSnapshot() · relink()
    +openPush() 확인 창
    +push() head 그대로
    띠 folder-sync · 확인 창 folder-sync-push-sheet
  }
  class FolderDetail["src/components/folders/FolderDetail.vue"] {
    <<component>>
    origin.mode sync 이면 GithubSyncBand
  }
  class FoldersApi["src/foldersApi.js"] {
    +githubImport(body mode)
    +githubStatus · githubPull
    +githubPushPreview · githubPush(head)
    +githubConsent(sha) · githubToSnapshot · githubRelink
  }
  class Routes["server/routes/folders.js"] {
    POST /folders/github mode
    GET /folders/:slug origin 띠 상태
    GET .../github/status
    POST .../github/pull
    POST .../github/push/preview · push
    POST .../github/consent · snapshot · relink
  }
  class GitImport["server/lib/folders/gitImport.js (고침)"] {
    +startImport(user, mode)
    +pull(folder, user) sync 면 SYNC.pull
    +originView(o) mode · viewOf
    +tokenOf · remoteEnv · remoteArgs · runGit
    -job → SYNC.registerJob
  }
  class GitSync["server/lib/folders/gitSync.js (새로)"] {
    +registerJob(folder, o, set)
    +survey(repo, ref)
    +consent · toSnapshot · relink
    +statusOf(folder, view, user role)
    +check(folder) 5분
    +pull(folder, user) → pullJob
    +preview · push(head)
    +refspec(head, branch)
    +pushFailure(e)
    -registrant · claim · write
  }
  class GitHttp["server/lib/folders/gitHttp.js (고침)"] {
    +SERVER_REFS refs/pgl-upstream · refs/pgl-import
    hiddenFor(token)
  }
  class Service["server/lib/folders/service.js"] {
    serial · commitMain · commitMainNow
  }
  class Secrets["server/lib/folders/secrets.js"] {
    structureOf · groupOf · blockIn · refusedIn
  }
  class Vault["보관함 pro_vault_items"] {
    등록한 사람의 github oauth | apikey
  }
  class FolderRow["pro_folders.settings.origin"] {
    <<jsonb>>
    mode sync · by · upstream
    remote_tip · checked_at
    sync run · state · beat
    notes · consent
  }
  class Repo["폴더 저장소"] {
    main = GitHub 커밋
    refs/pgl-upstream/tip/브랜치
    refs/pgl-upstream/in/브랜치
    .git/shallow
  }
  class GitHub["github.com (시험: fakeGithub.mjs)"] {
    git smart HTTP 받기 · 올리기
    /repos/o/r · compare
  }
  FolderList --> FoldersApi
  FolderDetail --> GithubSyncBand
  GithubSyncBand --> FoldersApi
  FoldersApi --> Routes
  Routes --> GitImport
  Routes --> GitSync
  GitImport --> GitSync : mode sync
  GitSync --> GitImport : 안전한 git · 토큰 · 한도
  GitSync --> Service : 한 줄 쓰기
  GitSync --> Secrets : 등록 때 · 나갈 커밋
  GitSync --> Vault : 등록한 사람의 토큰(쓸 때마다)
  GitSync --> FolderRow : 실행 번호가 내 것일 때만
  GitSync --> Repo
  GitSync --> GitHub : fetch · ls-remote · push · compare
  GitHttp --> Repo : 숨은 이름은 안 보임
```

### 흐름 — 등록

```mermaid
sequenceDiagram
  participant P as 사람(소유자)
  participant W as Lite 화면
  participant S as Lite 서버(gitImport · gitSync)
  participant V as 보관함
  participant G as GitHub
  participant D as 폴더 저장소 · pro_folders
  P->>W: 주소 붙여 넣기
  W->>S: GET /folders/github/peek
  S->>V: 이 사람의 GitHub 토큰
  S->>G: GET /repos/o/r (permissions.push)
  S-->>W: 카드 · syncable · canPush
  W-->>P: 「GitHub 와 동기화」 골라 둠(쓸 수 있으면)
  P->>W: 「동기화 폴더 만들기」
  W->>S: POST /folders/github {url, mode: sync}
  S->>D: 폴더(빈 첫 커밋) · origin {mode sync, by, run, queued}
  S-->>W: 202
  par 요청 밖
    S->>V: 등록한 사람의 토큰
    S->>G: fetch --depth=1 → refs/pgl-upstream/tip/브랜치
    S->>S: survey — 비밀 · 링크 · 하위 저장소 · LFS · 큰 파일
    alt 뺐을 것이 있음
      S->>D: state review {notes, fetched} — main 그대로
    else 없음
      S->>D: serial — main 이 빈 첫 커밋이면 reset --hard 커밋
      S->>D: state done {commit = upstream = GitHub 커밋}
    end
  end
  opt 등록 확인
    W-->>P: 수와 경로 · 「그래도 동기화」
    P->>W: 그래도 동기화
    W->>S: POST .../github/consent {sha}
    S->>D: 본 커밋 그대로일 때만 main 으로 · consent 기록
  end
```

### 흐름 — 받기 · 올리기

```mermaid
sequenceDiagram
  participant E as 편집자
  participant O as 소유자(등록한 사람)
  participant W as 폴더 화면
  participant S as Lite 서버(gitSync)
  participant G as GitHub
  participant D as 폴더
  W->>S: GET .../github/status (열 때)
  S->>D: checked_at 이 5분 지났을 때만 이김
  S->>G: ls-remote · compare (등록한 사람의 토큰)
  S-->>W: 띠 — 받을 것 M
  E->>W: 「GitHub 에서 받기」
  W->>S: POST .../github/pull
  alt main 이 받은 끝과 다름
    S-->>W: 409 「GitHub 과 이 폴더가 따로 바뀌었어요」
  else
    S->>D: sync pulling (실행 번호)
    S-->>W: 202
    S->>G: fetch → refs/pgl-upstream/in/브랜치
    S->>D: serial — commitMainNow · merge --ff-only · tip 옮김
  end
  Note over D: 변형 반영 · 파일 올리기 → 올릴 것 N
  O->>W: 「GitHub 로 올리기」
  W->>S: POST .../github/push/preview
  S->>G: ls-remote
  alt GitHub 끝 ≠ 받은 끝
    S-->>W: 409 먼저 받기
  else
    S-->>W: 커밋 · 파일 · 이름과 메일 · 막을 것
  end
  O->>W: 「올리기」
  W->>S: POST .../github/push {head}
  S->>D: sync pushing (실행 번호)
  S->>G: push head:refs/heads/브랜치 (강제 없음)
  alt 거절
    S-->>W: 보호된 브랜치 · 규칙 · 쓰기 권한 … (GitHub 의 말)
  else
    S->>D: tip = head · pushed_at
    S-->>W: 올렸어요 — 커밋 N개
  end
```

### 배포

새 서비스 · 파드 · SQL 은 없다. Lite 서버와 웹만 바뀐다. 바깥으로 나가는 https(github.com · api.github.com)는 #226 과 같다. 새 환경 변수(선택, `server/.env.example`):

| 변수 | 기본 | 뜻 |
|---|---|---|
| `PRO_FOLDERS_SYNC` | 켬 | `0` 이면 「GitHub 와 동기화」를 끈다(고르기를 숨기고 서버도 `403`). `PRO_FOLDERS_IMPORT=0` 이면 함께 꺼진다 |

## 여러 사용자 · 여러 대일 때

- **상태:** 폴더 행(`settings.origin`)에 있다. 받기 · 올리기는 `sync.run` 을 조건부로 잡아 폴더마다 하나만 돈다(`409 gh_busy`). 박동이 90초 넘게 없으면 쉬는 상태로 보고 다시 잡을 수 있다.
- **확인:** 5분 확인은 행의 `checked_at` 조건부 갱신이 이긴 요청 하나만 GitHub 에 묻는다.
- **디스크:** 폴더 저장소는 그 서버 파드의 볼륨에 있고, 받기 · 올리기는 그 파드의 git 자식 프로세스다(#226 과 같음). 등록은 #226 의 동시 수 한도(`PRO_FOLDERS_IMPORT_PARALLEL`)를 같이 쓴다.
- **GitHub 한도:** 모두 등록한 사람의 토큰으로 묻는다. 한 사람이 폴더를 많이 등록하면 그 사람의 API 한도(시간당 5000)를 쓴다. 웹훅(다음 단계)으로 줄인다.

## Risks / Trade-offs

- [비밀 모양 파일이 git · 작업 사본 · 에이전트에게 간다] → 등록 때 보이고 소유자가 확인한다. 화면 · 찾기에서 가리기는 P1.
- [올리면 Lite 사람의 이름 · 메일이 GitHub 커밋에 남는다] → 확인 창에 이름 · 메일을 다 보이고, 공개 저장소면 경고한다.
- [두 쪽이 다 바뀌면 받지도 올리지도 못한다] → 까닭을 말한다. 합치기는 P1(변형 + 일괄 반영).
- [보호된 브랜치에는 올릴 수 없다] → GitHub 의 말과 함께 알린다. 「브랜치로 올리고 PR 열기」는 P1.
- [등록한 사람의 연결이 만료되면 폴더 전체의 동기화가 멈춘다] → 누가 무엇을 해야 하는지 말하고, 다른 소유자가 넘겨받을 수 있다. 앱 설치 토큰(다음 단계)이 근본 해결이다.
- [GitHub 의 실제 문구(보호 규칙 · 비밀 차단 · SSO)는 대역으로 흉내 냈다] → 병합 전 버려도 되는 비공개 저장소로 손 점검(사용자 몫).
- [얕은 폴더의 이력은 등록 시점부터] → 그 앞은 GitHub 에서 본다(띠의 커밋 링크).

## 결과

- 시험: `server/test/folderGithubSync.test.js`(GS-U-01~04, GS-I-01~13, 대역 GitHub — 올리기 · 쓰기 권한 · 보호된 브랜치 · 저장소 규칙 · compare 를 더함), 회귀 `folderGithub.test.js` · `folderGitRemote.test.js` · `championFolders.test.js` · `seatsPc.test.js` · `variationSeats.test.js` · `folderTrash.test.js` · `folderRefs.test.js`, Playwright `e2e/tests/feature/folder-github-sync.spec.js`(F-GS-01~08, 카탈로그 §133). 수는 `record.md`.
- 남은 손 점검(사용자 몫): 버려도 되는 비공개 저장소와 그 저장소에만 쓰기 권한이 있는 세분화 토큰으로 — 등록 · 받기 · 올리기, 보호된 브랜치 · 비밀 차단(push protection) · 조직 SSO 의 실제 문구, `permissions.push` 값.
- 지켜볼 것: 서버 기록의 `[folders/github] push`(예상하지 못한 거절), 폴더 행의 `settings->'origin'->'sync'->>'code'` · `check_code`.
