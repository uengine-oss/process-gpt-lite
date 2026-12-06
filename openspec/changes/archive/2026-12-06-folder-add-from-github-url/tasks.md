## 1. 서버 — 가져오기

- [x] 1.1 주소 읽기: 붙여 넣는 모양(`.git` · `/tree/<브랜치>` · `owner/repo` · `git@` · `www` · `http`)을 부분(호스트 · 소유자 · 저장소 · 브랜치)으로, 받을 주소는 부분으로 새로 만듦, 다른 곳 · 서버 경로 · 다른 전송 · 자격 증명이 든 주소는 요청 없이 거절(`server/lib/folders/gitImport.js` `parseRepoUrl` · `transport`)
- [x] 1.2 저장소 확인(peek): API(리디렉션 따르지 않음) + `ls-remote`, 브랜치는 가장 길게 맞는 이름, 크기로 미리 거절, 겹치지 않는 이름 「저장소 → 저장소 (소유자) → 저장소 N」(`probe` · `lsRemote` · `branchOf` · `freeName`)
- [x] 1.3 git 울타리: 시스템 · 전역 설정 없음, https 만, 리디렉션 · 하위 저장소 · LFS · 훅 없음, `fsckObjects`, 토큰은 `GIT_CONFIG_COUNT` 머리글로만(`remoteArgs` · `remoteEnv`, `git.js` `baseArgs`)
- [x] 1.4 요청 밖에서 받기: 폴더 먼저(202 · `queued`), 서버에 동시 2, 실행 번호가 내 것일 때만 상태 쓰기, 박동 90초, 얕게 받아 거른 트리를 커밋 하나로 main 에(`startImport` · `launch` · `job` · `fetchSnapshot` · `land` · `sweep`)
- [x] 1.5 거르기 · 한도: 링크 · 하위 저장소 · `.gitmodules` · `.lfsconfig` · 비밀 파일 · 큰 파일 · 경로, LFS 가리키는 글은 그대로 세기, 파일 수 · 크기 · 시간(`look` · `snapshot`)
- [x] 1.6 다시 받기 ff-only · 이미 최신, 다른 고침이 있으면 409 와 까닭(`pull`)
- [x] 1.7 경로: `GET /folders/github/peek` · `POST /folders/github` · `POST /folders/:slug/github/pull`, 폴더 응답의 `origin`, `caps.github`, 실패의 `needsToken`(`server/routes/folders.js`)
- [x] 1.8 「github」 는 폴더 이름(slug)으로 쓰지 않음, 빈 챔피언 폴더 지우기 · 휴지통 · 참조 · 색인이 가져온 폴더를 같게 다룸(`service.js` · `trash.js` · `refs.js` · `indexer.js`)
- [x] 1.9 채팅 `folder_create({ github })`(`server/mcp/folders.js` · `server/lib/chatFolders.js`)
- [x] 1.10 설정 `PRO_FOLDERS_IMPORT` · `PRO_FOLDERS_GIT_HOSTS` · `PRO_FOLDERS_IMPORT_MAX_MB` · `_MAX_FILES` · `_TIMEOUT_S` · `_PARALLEL`(`server/.env.example`)

## 2. 화면

- [x] 2.1 「새 폴더」의 GitHub 주소 칸 · 저장소 카드 · 이름 · 설명 채우기 · 「가져오기」 · 안내 · 거절 글 · 「GitHub 연결하기」(`FolderList.vue`)
- [x] 2.2 폴더 화면의 띠: 받는 단계 · %, 저장소 · 브랜치 · 커밋 링크, 「가져오지 않은 것」, 실패 · 다시 시도 · 폴더 지우기, 「GitHub 에서 다시 받기」와 그 까닭(`FolderDetail.vue`)
- [x] 2.3 목록의 「GitHub」 꼬리표, 놓은 사본(`.git/config` 원격)에서 「GitHub 주소로 가져오기」(`FolderList.vue` · `FolderDropSheet.vue`)
- [x] 2.4 영어 문구(`src/i18n/ko-en.json`), 아이콘(`FIcon.vue`), API(`src/foldersApi.js`)

## 3. 시험 · 문서

- [x] 3.1 대역 `server/test/fixtures/fakeGithub.mjs`(git smart HTTP + 저장소 API, 루프백) · `PRO_FOLDERS_GITHUB_STANDIN`
- [x] 3.2 단위 `server/test/folderGithub.test.js` GH-U-01~04 · GH-I-01~10
- [x] 3.3 Playwright `e2e/tests/feature/folder-from-github.spec.js` F-GH-01~08, 카탈로그 §130, 화면 `openspec/specs/folder-from-github/e2e/results/gh0*`
- [x] 3.4 스펙 델타 · ADR(design.md) · CHANGELOG · 영상 2편 · record.md
- [ ] 3.5 (다음 변경) 비공개 저장소용 GitHub 앱(OAuth) — 지금은 「연결 › GitHub」 토큰
- [ ] 3.6 (다음 변경) 다시 받기의 세 갈래 병합 · 받는 중 멈추기
