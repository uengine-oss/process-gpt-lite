# 작업 — folder-import-size-2g

바로 구현하는 change다(계획 검토 단계가 아님). 스펙 델타와 design.md는 구현한 내용에 맞춰 썼다. 끝낸 항목은 체크한다.

## 1. 확인 · 측정

- [x] 1.1 받는 방법 확인 — 이미 `git fetch --depth=1`(파일마다 API 를 부르지 않음), 한도는 업로드 한도 200MB 를 빌림, 받기 전 API 크기(이력 포함) × 1024 > 한도 × 5 이면 거절
- [x] 1.2 사용자 저장소 측정(github.com, 고치기 전 받기 명령 · filter 받기 각 3회, 옮기기 · 디스크) — design 「측정」, `folder-import-size-measure.txt`
- [x] 1.3 부분 받기의 함정 확인 — promisor 설정이 남으면 `ls-tree -l` 이 다시 받으러 나감(git 2.50 trace · git 2.39 사본), 되돌리면 BAD · 0회 — `folder-import-size-git239.txt`
- [x] 1.4 운영 매니페스트 읽기만 — 폴더 볼륨 · `/tmp` 임시 볼륨 · replicas 1 · `PRO_FOLDERS_IMPORT_*` 없음

## 2. 서버

- [x] 2.1 `gitImport.js` LIMITS — `PRO_FOLDERS_IMPORT_MAX_MB` 기본 2048(업로드 한도와 분리), `_MAX_FILES` 20000, `_TIMEOUT_S` 900, `filter`, `_KEEP_FREE_MB` 1024 · `_KEEP_FREE_PCT` 0
- [x] 2.2 probe — API 크기 거절 삭제, 디스크 `room(2 × 어림)`, `maxBytes` 돌려줌
- [x] 2.3 fetchSnapshot — `--filter=blob:limit=<largeFileBytes+1>`, 받는 동안 디스크 감시, 받은 직후 `.git/config` 되돌리기
- [x] 2.4 look — 크기 `BAD`(받지 않은 blob) = 큰 파일로 뺌
- [x] 2.5 job — 차례를 받으면 `room` · `setAside`, 살핀 뒤 `room(2 × 남길 크기)`, 끝나면 돌려줌, origin `size_kb`
- [x] 2.6 sweep — 살아 있는 실행으로 판단, 실행 시작 · 서버 시작 15초 뒤 · 밤 정리(`gc.js`)
- [x] 2.7 `gitSync.js` — 같은 한도, 받는 동안 디스크 감시, 등록 때 파일 자리 확인, 부분 받기는 쓰지 않음(design 결정 5)
- [x] 2.8 오류 글 — `fmtBytes` 「2GB」, 디스크 `507 gh_no_space`(남은 공간은 말하지 않음)

## 3. 화면

- [x] 3.1 카드 「이력 포함 약 …」, 안내 끝 「한 번에 {한도}까지 받아요.」(`data-test="folder-gh-limit"`)
- [x] 3.2 영어 사전 패턴 2개만 그 자리에 추가, `i18n-dictionary` 3/3
- [x] 3.3 `npx vite build` 통과

## 4. 시험

- [x] 4.1 대역 `fakeGithub.mjs` — 부분 받기를 GitHub 처럼(`filter:false` 로 끔), 요청마다 보낸 바이트 · v2 명령
- [x] 4.2 단위(DB 없이 12-09 다시: FIS-U-01~02 · GH-U-01~04 · GS-U-01~04 10/10, DB 시험 31개 건너뜀 — `folder-import-size-unit-nodb.txt`) `folderImportSize.test.js` FIS-U-01~02 · FIS-I-01~07 9/9, 기존 `folderGithub` 14/14 · `folderGithubSync` 17/17(GH-I-05 의 API 크기 거절 기대를 「거절하지 않음」으로)
- [ ] 4.3 FIS-R-01 — github.com 실제 저장소를 로컬 자기 스택에서 끝까지(`FIS_GITHUB=1`) — 맥 디스크가 모자라 보류(오케스트레이터 12-09), DB 도 필요
- [ ] 4.4 Playwright F-FIS-01~03(`e2e/tests/feature/folder-import-size.spec.js`, 작성함) — PC 1280 · 휴대폰 390 · 밤 1280, 사진 직접 확인 — 로컬 Docker(Supabase) 멈춤으로 대기
- [ ] 4.5 고치기 전 코드(origin/main)에서 F-FIS-01 실패 기록 — Docker 대기
- [ ] 4.6 이웃 묶음 회귀(`templateFolders` · `templateMark` · `folderGc` · `seatsPc`, F-GH · F-GS)를 하나씩 — origin/main 과 견줌. 가려냄: 12-08 함께 돌린 실행(18:58:14 시작)의 실패 30개는 로컬 Docker 가 멈춘 시각(18:58~18:59)과 겹치고 대부분 5ms 안에 실패(DB 없음). `folderGc` 의 DB 없는 3개는 이 가지에서 통과, gc.js 변경은 실패한 시험이 거르는 로그 줄(`[folders gc] <회사>/<폴더>:`)과 모양이 달라 영향 없음 — DB 시험 다시 돌리기는 Docker 복구 뒤

## 5. 스펙 · 문서

- [x] 5.1 스펙 델타 `folder-from-github`(수정 3 · 추가 1) · `folder-github-sync`(추가 1)
- [x] 5.2 design.md(측정 · 결정 · 설정 · 구조 · 흐름 그림 둘 `check_mermaid` 2/2 · 알려진 한계 · 운영 · 저장 방안)
- [x] 5.3 설정 문서 — `server/.env.example`, `install/README.md` 「GitHub 주소로 새 폴더 — 가져오기 한도」, `install/docker-compose.yml`, 튜토리얼 사이트 설치 장(한 · 영, 가지 `publish/folder-import-size-2g`)
- [x] 5.4 CHANGELOG, e2e/README §147, deploy.json(홈페이지 가지 · 배포 확인, k8s 항목 없음)
- [x] 5.5 `openspec validate folder-import-size-2g --strict` 통과

## 6. 영상 · 마무리

- [ ] 6.1 데모 영상(가나정밀 · 윤가람, 고치기 전 거절 장면과 견줌)
- [ ] 6.2 구현 설명 영상(세 질문 → 측정 표 → 설정 표 → 시험)
- [ ] 6.3 record.md 「## 영상」, PR ready → review-request.sh

## 7. 결정 대기(운영)

- [ ] 7.1 운영 폴더 볼륨을 늘릴지(안 1), 운영 한도를 1GB 로 낮출지(안 2) — design 「운영」, Accept 때 사람이 정함
