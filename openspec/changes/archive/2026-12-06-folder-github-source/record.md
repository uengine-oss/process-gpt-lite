# 기록 — folder-github-source

GitHub 와 동기화하는 폴더 — 같은 커밋 번호로 받고, 등록한 소유자가 확인 창을 본 뒤 올린다.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/228 (feat/folder-github-source — #226 병합 뒤 main 을 합침)
- 요청: 2026-12-06 채팅 「GitHub이 중심이 되는 폴더도 동기화되는 폴더도 만들어줘. 얘는 GitHub 주소가 곧 원천이야. 그래서 푸시가 가능하지. …」 · 사용자 결정 「폴더 등록하는 사람의 계정으로 … 소유자가 올리는 거고」. 자세한 내용은 `proposal.md`, 결정은 `design.md`.

## 영상 (유튜브 일부 공개)

| 영상 | 링크 | 길이 |
|---|---|---|
| 데모(실제 화면 · GitHub 대역) | https://youtu.be/aTrlIvcf3gQ | 3:40 |
| 구현 설명(아키텍처) | https://youtu.be/Sn8I6MaofS4 | 4:40 |

### 데모에서 보이는 것

- **등록 — 고르기 · 같은 커밋**
  - 「새 폴더」에 `https://github.com/gana-lab/field-guide` 를 붙여 넣으면 카드 아래에 「GitHub 와 동기화」 · 「한 번 가져오기」가 뜬다. 쓸 수 있는 연결이라 동기화가 골라져 있고, 안내는 「내 GitHub 연결로 받고 올려요(토큰은 폴더에 남지 않아요) …」.
  - 「동기화 폴더 만들기」 → 띠에 저장소 · 브랜치 · 커밋(GitHub 의 커밋 번호 그대로) · 「GitHub 과 같아요」 · 「올릴 것 0」 · 「받을 것 0」 · 「정하윤 님의 GitHub 연결」.
- **넣기 전에 확인** — `gana-lab/site-kit`(설정 파일 `config/.env.production` · 링크 · 하위 저장소). 띠 「등록 전에 확인할 것이 있어요」에 비밀 파일 1 · 링크 1 · 하위 저장소 1과 경로 3개, 「그래도 동기화」 → 파일이 들어온다.
- **받기** — GitHub 에 도하람의 새 커밋 → 「받을 것 1」 → 「GitHub 에서 받기」 → 같은 번호, 바뀐 「안전 수칙」.
- **올리기** — 윤가람의 변형 반영 + 정하윤의 파일 올리기 → 「올릴 것 3」 → 확인 창 「커밋 3개 · 파일 2개를 gana-lab/field-guide 의 main 브랜치로 올려요.」 · 올라갈 커밋 · 「GitHub 에 남는 이름 · 메일」 · 「공개 저장소예요 — …」 · 「강제로 올리지 않아요 — …」 → 「올리기」 → 「GitHub 과 같아요」.
- **두 쪽이 다 바뀜** — 「GitHub 과 이 폴더가 따로 바뀌었어요」. 받기는 받지 않고 까닭, 올리기는 「… 먼저 「GitHub 에서 받기」를 해 주세요.」
- **보호된 브랜치** — `gana-lab/locked-guide` 로 올리기 → 「GitHub 에서 ‘main’ 브랜치가 보호돼 있어 바로 올릴 수 없어요. … (GitHub: …)」.

### 무엇이 실제였나

- **실제:**
  - 이 브랜치의 Lite 서버 · 화면, 개발 DB(자기 스택 — `e2e/lib/localStack.js`, 회사 `gsync-demo`)
  - 동기화 코드 전부: 얕은 등록 · 등록 확인 · 5분 확인 · 받기 · 올리기 확인 창 · 올리기 · 거절의 말, 보관함의 GitHub 연결(「연결」 API 로 넣음), 변형 반영
- **대역:**
  - GitHub. 같은 작업 트리의 `server/test/fixtures/fakeGithub.mjs`(루프백 — git smart HTTP 받기 · 올리기, 저장소 API · compare, 보호된 브랜치 GH006). 진짜 github.com · 진짜 토큰은 쓰지 않았다.
  - 「GitHub 에 새 커밋」 · 「두 쪽이 다 바뀜」은 대역 저장소에 직접 커밋해 만들었다. 5분을 기다리지 않으려고 `checked_at` 을 옛 시각으로 돌렸다(시험과 같음).
- 저장소 · 조직 · 사람 이름과 메일(example.test)은 지어낸 것이다. 모델 · deepagents 는 이 기능에 쓰이지 않아 부르지 않았다.
- 진짜 github.com 의 문구(보호 규칙 · push protection · 조직 SSO)는 손 점검으로 남아 있다.
- 녹화 1회차(`rec-failed-1/`)는 개발 DB 가 녹화 중에 복구 모드로 들어가(「the database system is in recovery mode」 — 다른 일로 Postgres 백엔드가 재시작) 등록에서 멈췄다. 2회차가 영상이다(`[demo] check` — 올린 뒤 GitHub 끝 = 폴더의 받은 끝).
- 영상 장면 6장: `openspec/specs/folder-github-sync/e2e/results/video-01-*.webp` ~ `video-06-*.webp`

## 시험 요약

자세한 것은 PR 본문 「시험」.

- 서버 `server/test/folderGithubSync.test.js` GS-U-01~04 · GS-I-01~13 — 17/17
- 회귀(서버) folderGithub · folderGitRemote · championFolders · seatsPc · variationSeats · folderTrash · folderRefs 146/146, 영문 사전 3/3 — 합쳐 166/166(main 합친 뒤)
- Playwright `e2e/tests/feature/folder-github-sync.spec.js` F-GS-01~08 — 9/9(main 합친 뒤). 화면 증거 `openspec/specs/folder-github-sync/e2e/results/gs01-*` ~ `gs08-*`
- 회귀 Playwright `e2e/tests/feature/folder-from-github.spec.js`(#226) F-GH-01~08 — 9/9. 공유 개발 DB 의 #226 시험 사람의 보관함 키가 #226 작업 트리의 keyring 으로 싸여 있어, 그 keyring 사본(`PRO_VAULT_KEYRING`)으로 돌렸다(이 변경과 무관).
- 얕은 저장소 시험(계획의 첫 시험) — 된다(GS-I-08 · GS-I-09). 「이력 전체로 바꾸기」는 하지 않았다.
- `openspec validate folder-github-source --strict` 통과, ADR 그림 `check_mermaid` 3/3

## 영상 원본 (작업 트리 밖, pgpt-pro/demo)

- 데모:
  - 녹화 스크립트 `demo/product/folder-github-sync-demo-ko/record.mjs`
  - 대본 `sections.json` · `cut.json`(codex astra 윤문), 메모 `NOTES.md`
- 설명:
  - 대본 `demo/explain/scripts/folder-github-sync-ko.json`(17장면, codex astra 윤문)
  - 그림 `demo/explain/diagrams/folder-github-sync-ko-*.html`(5장), 화면 사진 6장(F-GS-01~06)
  - 메모 `demo/product/folder-github-sync-explain-ko/NOTES.md`
