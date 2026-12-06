# GitHub 가 원천인 폴더 — 받기 · 올리기 동기화, 에이전트는 작업 트리에서

## 요청

> 2026-12-06 채팅(사용자):
> 
> 「그리고 지금 폴더 등록할 때 그냥 GitHub 주소만 있으면 GitHub 주소를 가지고 읽기 전용에 아니지, 얘도 커밋이 가능하니까 GitHub이 중심이 되는 폴더도 동기화되는 폴더도 만들어줘. 얘는 GitHub 주소가 곧 원천이야. 그래서 푸시가 가능하지. 그리고 동기화해서 가져올 수도 있고. 혹은 그렇지, GitHub 중심이 되는 폴더 등록할 때 바로 그냥 git 주소 넣어가지고 가져오는 폴더. 근데 그렇게 가져왔어. 어차피 실제 에이전트한테 일을 줄 때의 그 git 폴더가 이제 참고가 될 텐데, 그 원본을 쓰기를 못하게 해야 되니까 워크트리로 만들어져야 되겠군. 그거는 기존에 동작하듯이. 지금 이미 내가 예전에 몇 번 GitHub 주소만 넣어서 하는 그 폴더 구조에 대해서 언급한 적이 있는데, 그게 지금 기능상 반영된 부분이 있는지 먼저 체크는 해야 돼.」
> 
> 해석:
> - 지금 만든 「GitHub 주소로 폴더」(PR #226, folder-add-from-github-url)는 그 브랜치의 지금 판 한 장을 받아 보통 관리형 폴더로 두는 한 방향 가져오기다(GitHub 로 올리지 않음 · 자동으로 따라 받지 않음).
> - 새로 원하는 것: GitHub 저장소가 원천(source of truth)인 폴더 — 등록할 때 git 주소만 넣으면 가져오고, 폴더에서 한 커밋을 GitHub 로 올리고(push), GitHub 의 새 커밋을 받아 오는(pull) 동기화.
> - 에이전트에게 일을 줄 때는 원본(그 git 폴더)에 바로 쓰지 못하게 하고 작업 트리(변형)에서 일하게 한다 — 지금 변형 · 자리가 동작하는 방식 그대로.
> - 먼저: 예전에 사용자가 「GitHub 주소만으로 하는 폴더 구조」를 말한 적이 있는데(폴더 참조 11-26 · 템플릿 폴더 11-27 등), 그중 지금 기능으로 반영된 것이 있는지 확인한다.

- 받은 때: 2026-12-06 08:27 · 받은 곳: 채팅

## Why

먼저 확인한 것(요청의 「기능상 반영된 부분이 있는지 먼저 체크」): 예전에 말한 「GitHub 주소만으로 하는 폴더 구조」(11-26 폴더 참조의 「GitHub 에 동기화된 폴더」, 11-27 「그 git 주소로 공유」) 가운데 **GitHub 과 주고받는 코드는 main 에 없다**(`server/lib/folders` · `server/routes` 에 바깥 원격으로 `fetch` · `push` · `clone` 하는 호출 0건). 반영된 것은 PR #226 의 한 방향 · 한 장 가져오기(병합 전)뿐이고, #226 은 받은 파일에서 뺄 것을 빼고 폴더 자기 커밋으로 넣으므로 커밋 번호가 GitHub 과 달라 **올릴 수 없는 구조**다. 에이전트가 원본 대신 작업 트리(변형)에서 일하는 부분은 이미 운영 중이다(#23 `/api/git` · #86 변형 자리 · #103 템플릿 작업 공간).

그래서 GitHub 저장소를 원천으로 두고 쓰는 팀은 Lite 폴더에서 한 일을 GitHub 에 돌려줄 길이 없고, GitHub 에서 계속 바뀌는 자료를 폴더가 같은 이력으로 따라갈 길도 없다. 이 변경은 GitHub 저장소와 같은 커밋 번호를 쓰는 폴더를 만들어, 사람이 누를 때 받고(앞으로 감기) 확인 창을 본 뒤 올리게 한다. 에이전트는 지금처럼 변형에서 일한다.

## What Changes

- 「새 폴더」의 GitHub 주소 칸에 고르기를 더한다: 「GitHub 와 동기화」(새로) · 「한 번 가져오기」(#226). 쓸 수 있는 연결이면 동기화가 골라져 있다. 단추 「동기화 폴더 만들기」, 목록 꼬리표 「GitHub 동기화」.
- 동기화 폴더(`settings.origin.mode = 'sync'`, 관리형 그대로, **새 SQL 없음**): 그 브랜치의 지금 커밋을 폴더 저장소로 얕게(`--depth=1`) 받아 `main` 을 그 커밋 자체로 둔다(같은 커밋 번호). GitHub 쪽 끝은 숨은 이름 `refs/pgl-upstream/…` 에 둔다.
- 「한 번 가져오기」라면 뺐을 것(비밀 파일 · 열쇠 · 링크 · 하위 저장소 · LFS · 큰 파일)이 있으면 `main` 에 넣기 전에 수와 경로를 보이고 소유자의 「그래도 동기화」를 받는다(「한 번 가져오기로 바꾸기」 · 「그만두기」도).
- 폴더 머리 띠(`GithubSyncBand.vue`, 새로): 저장소 · 브랜치 · 커밋, 상태(같아요 · 올릴 것 · 새 커밋 · 따로 바뀜 · 받는 중 · 올리는 중), 「올릴 것 N」 · 「받을 것 M」 · 마지막 동기화 · 등록한 사람, 「GitHub 에서 받기」 · 「GitHub 로 올리기」. 열 때 GitHub 끝을 5분에 한 번만 본다(받지 않음).
- 받기: 편집자 이상, 요청 밖에서, 앞으로 감기만. 두 쪽이 다 바뀌면 받지 않고 말한다(합치기는 P1). GitHub 이력이 다시 쓰이면 받지 않는다.
- 올리기: 폴더를 등록한 소유자만(사용자 결정). 확인 창(커밋 수 · 파일 수 · 커밋 목록 · GitHub 에 남는 이름 · 메일 · 공개 저장소 알림) 뒤에, 창이 보인 커밋만 `<커밋>:refs/heads/<등록한 브랜치>` 로 강제 없이 올린다. GitHub 끝이 바뀌었으면 「먼저 받기」, 나갈 커밋에 비밀 모양이 있으면 막는다. 거절은 쉬운 말로(보호된 브랜치 · 저장소 규칙 · 쓰기 권한 · 연결 없음 · SSO · workflow · 네트워크 — GitHub 의 말과 함께).
- 동기화의 GitHub 요청은 모두 등록한 사람의 보관함 GitHub 연결로, 쓸 때마다 꺼낸다(사용자 결정). 토큰은 어디에도 남지 않는다. 등록한 사람이 떠나면 멈추고 다른 소유자가 「내 GitHub 연결로 바꾸기」로 넘겨받는다.
- `gitHttp.js` 의 숨김 목록에 `refs/pgl-upstream` · `refs/pgl-import` 를 더한다. 에이전트 · 변형 · 내 PC 자리는 바뀌지 않는다(얕은 폴더도 clone · 가지 올리기 · 반영 → 올리기가 된다).
- API: `GET /api/folders/:slug/github/status` · `POST …/github/push/preview` · `POST …/github/push` · `POST …/github/consent` · `POST …/github/snapshot` · `POST …/github/relink`, `POST /api/folders/github {mode}`, `GET /api/folders/caps` 의 `githubSync`.
- 서버 설정 `PRO_FOLDERS_SYNC=0` 으로 끌 수 있다.
- 대역 GitHub(`server/test/fixtures/fakeGithub.mjs`)에 올리기(receive-pack) · 쓰기 권한 · 보호된 브랜치 · 저장소 규칙 · compare · 이력 다시 쓰기를 더한다.
- 다음 단계로 남긴 것: 두 쪽 합치기(변형 + 일괄 반영) · 「브랜치로 올리고 PR 열기」 · 비밀 모양 화면 가리기 · 채팅 `folder_create` 동기화(P1), 자동 받기(P2), GitHub App · 웹훅(P3 — 사람이 할 일은 `design.md`).

## Capabilities

### New Capabilities
- `folder-github-sync`: GitHub 저장소가 원천인 폴더 — 등록 · 등록 확인 · 띠 · 받기 · 올리기 · 거절의 말 · 등록한 사람의 연결 · 에이전트

### Modified Capabilities
- `folder-from-github`: 「새 폴더」의 주소 칸에 「GitHub 와 동기화」 · 「한 번 가져오기」 고르기가 생기고, 「GitHub 에서 다시 받기」는 「한 번 가져오기」 폴더의 것이 된다(올리기 · 같은 번호 받기는 `folder-github-sync`)

## Impact

- 서버: `server/lib/folders/gitSync.js`(새로) · `gitImport.js` · `gitHttp.js` · `server/routes/folders.js` · `server/.env.example`
- 웹: `src/components/folders/GithubSyncBand.vue`(새로) · `FolderDetail.vue` · `FolderList.vue` · `FIcon.vue` · `src/foldersApi.js` · `src/i18n/ko-en.json`
- 시험: `server/test/folderGithubSync.test.js`(새로) · `server/test/fixtures/fakeGithub.mjs` · `e2e/tests/feature/folder-github-sync.spec.js`(새로) · 카탈로그 §133
- 데이터: 새 SQL 없음(`pro_folders.settings.origin` 의 칸만 더함). 운영 설정 바꿀 것 없음.
