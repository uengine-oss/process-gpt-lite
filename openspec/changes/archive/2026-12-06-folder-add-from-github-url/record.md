# 기록 — folder-add-from-github-url

GitHub 주소만으로 공유 폴더 만들기.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/226 (feat/folder-add-from-github-url)
- 요청: 2026-12-05 채팅 「폴더 등록시에 그냥 github 주소만으로 폴더 추가할 수 있는 기능도 만들어라.」 자세한 내용은 `proposal.md`, 결정은 `design.md`.

## 영상 (유튜브 일부 공개)

| 영상 | 링크 | 길이 |
|---|---|---|
| 데모(실제 화면 · 진짜 github.com) | https://youtu.be/BPtmkG9Kuvg | 3:12 |
| 구현 설명(아키텍처) | https://youtu.be/Ww2azjUFAUg | 4:27 |

### 데모에서 보이는 것

- **붙여 넣기 → 카드 → 가져오기**
  - 「새 폴더」 맨 위 「GitHub 주소 (선택)」에 `https://github.com/octocat/Spoon-Knife` 를 붙여 넣는다.
  - 저장소 카드(octocat/Spoon-Knife · 공개 · 「브랜치 main (기본)」 · 크기)가 뜨고, 이름 · 설명이 저장소의 것으로 채워진다. 단추는 「가져오기」, 안내는 「지난 이력 없이 지금 판의 파일만 받아요 …」.
  - 「가져오기」 → 폴더 화면이 바로 열리고 위의 띠에 받는 단계가 보인다. 끝나면 저장소 · 브랜치 · 커밋 링크(GitHub 의 그 화면)와 파일 3개가 보이고, 이력에 「GitHub 에서 가져옴: …」 커밋 하나가 있다.
- **파일이 많은 저장소** — `github/gitignore`. 파일 321개(약 190KB)를 받고, 띠의 「가져오지 않은 것」을 펼치면 링크 3개를 왜 뺐는지 보인다.
- **브랜치 주소** — `…/Spoon-Knife/tree/test-branch` → 카드 「브랜치 test-branch (주소의 브랜치)」, 같은 이름의 폴더가 있으니 이름은 「Spoon-Knife (octocat)」. 그 브랜치의 파일 4개를 받는다.
- **거절** — 요청을 보내기 전에 말로: gitlab.com 주소, 서버 경로, 이름 · 토큰이 든 주소. `torvalds/linux` 는 크기를 먼저 보고 「저장소가 너무 커요」. 없는(또는 비공개) 저장소는 「비공개 저장소라면 「연결」에서 GitHub 를 연결한 뒤 …」 + 「GitHub 연결하기」.
- **목록 · 다시 받기**
  - 목록에서 가져온 폴더에 「GitHub」 꼬리표.
  - 「GitHub 에서 다시 받기」 → 「이미 GitHub 의 최신 판이에요」.
  - 폴더에 「우리 메모.md」를 올린 뒤 다시 받으면 덮어쓰지 않고, 띠에 받을 수 없는 까닭이 남는다.

### 무엇이 실제였나

- **실제:**
  - 이 브랜치의 Lite 서버 · 화면, 개발 DB
  - 진짜 github.com: 저장소 API(인증 없이)와 git smart HTTP. 받은 저장소는 공개 연습 저장소 `octocat/Spoon-Knife`, `github/gitignore` 다. `torvalds/linux` 는 크기 확인만 했다(받지 않음).
  - 주소 읽기 · 거절, 저장소 확인, 요청 밖에서 받기, 거르기 · 한도, 한 커밋 넣기, 다시 받기(ff-only)
- **실제가 아닌 것:**
  - 비공개 저장소 장면은 없는 저장소 이름으로 보였다(GitHub 는 둘을 똑같이 404 로 답한다). 토큰으로 비공개 저장소를 받는 일은 대역으로 시험했다(F-GH-03 · GH-I-04).
  - 사람 이름은 지어낸 것이다. 모델 · 에이전트는 이 기능에 쓰이지 않는다.

### 녹화가 찾은 것

- 첫 녹화에서 `torvalds/linux` 를 붙여 넣으니 「GitHub 가 제때 답하지 않았어요」가 나왔다. 크기 확인이 git 의 브랜치 목록(ls-remote) 뒤에 있었고, 맥의 부하가 클 때 ls-remote 가 확인 시간을 넘겼다.
- 고침(553810fa): API 가 말하는 크기가 한도의 5배를 넘으면 git 에 묻지 않고 바로 「저장소가 너무 커요(약 6.2GB)」. GH-I-05 에 git 이 1분 걸리는 대역 저장소를 5초 안에 거절하는지 더했다. 두 번째 녹화가 영상이다.

## 시험 요약

자세한 것은 PR 본문 「시험」.

- 서버 단위 `server/test/folderGithub.test.js` GH-U-01~04 · GH-I-01~10 — 14/14 (GH-I-05 에 API 크기로 바로 거절하는 경우를 더한 뒤)
  - github.com 대신 대역 `server/test/fixtures/fakeGithub.mjs`(git `http-backend` + 저장소 API, 루프백)
- i18n 사전 3/3
- 이 변경이 닿는 폴더 서버 단위 묶음 — 102 중 101. 실패 1(`folderFindOpen.test.js` FFO-L3, `Cannot find package 'cfb'`)은 공유 `server/node_modules` 에 없는 꾸러미 때문이다. 이 변경과 무관하다.
- Playwright `e2e/tests/feature/folder-from-github.spec.js` F-GH-01~08 — 9/9 (마지막 커밋에서 다시 돌림)
  - 대역 github 로 돌렸다. 모델은 쓰지 않았다.
  - 중간 회차의 실패는 모두 같은 맥의 개발 DB 가 되살리는 중(`the database system is in recovery mode`, 로그인 확인 503)일 때였다. 다른 작업의 시험도 같은 때 같은 오류를 봤다.
  - 화면 증거: `openspec/specs/folder-from-github/e2e/results/gh01-*` ~ `gh08-*`
- `openspec validate --strict` 통과, ADR 그림 `check_mermaid` 3/3

## 영상 원본 (작업 트리 밖, pgpt-pro/demo)

- 데모:
  - 녹화 스크립트 `demo/product/folder-github-demo-ko/record.mjs`
  - 대본 `sections.json` · `cut.json`, 메모 `NOTES.md`
- 설명:
  - 대본 `demo/explain/scripts/folder-github-ko.json`
  - 그림 `demo/explain/diagrams/folder-github-ko-*.html`(5장)
  - 메모 `demo/product/folder-github-explain-ko/NOTES.md`
