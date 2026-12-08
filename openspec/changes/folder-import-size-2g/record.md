# 기록 — folder-import-size-2g

## 사용자 세 질문에 대한 답

- **왜 작았나:** 한도 `PRO_FOLDERS_IMPORT_MAX_MB` 가 비어 있으면 업로드 한도(200MB)를 빌려 썼다. 게다가 받기 전에 GitHub API 의 크기(모든 브랜치의 이력까지 든 크기, 1.7GB)를 한도의 5배와 견줘 받아 보지도 않고 거절했다.
- **git 을 쓰나:** 쓴다. 이미 `git fetch --depth=1` 로 그 브랜치의 최신 커밋 하나만 받는다. API 는 저장소 정보를 한 번 물을 때만 쓴다.
- **어떻게 빨라졌나:** 남기지 않을 50MB 넘는 파일은 받지도 않는다(`--filter=blob:limit`). 사용자 저장소에서 받는 양은 646MiB 에서 556MiB, 시간은 약 33초에서 28초로 줄었다. 한도는 env 로 정하고 기본 2GB 다. 이력 크기로는 거절하지 않는다.

## 측정

`openspec/specs/folder-from-github/e2e/results/folder-import-size-measure.txt`(스크립트 `folder-import-size-measure*.sh.txt`). 표는 design.md 「측정」.

| | 받은 크기 | 시간 | 최대 디스크 | 파일 |
|---|---|---|---|---|
| 고치기 전 코드 | 받지 않음(붙여 넣자마자 「약 1.7GB — 한 번에 200MB까지」) | 즉시 | — | — |
| 고치기 전 받기 명령(`--depth=1`) | 643~646MiB | 47.7 · 33.3 · 32.3초 | 1.98GB | 4,617 |
| 고친 뒤(+ `--filter=blob:limit=50MB+1`) | 555~558MiB | 26.7 · 27.1 · 29.6초 | 1.89GB | 4,617(남김 4,616) |

운영 이미지와 같은 debian bookworm 의 git 2.39.5 에서도 확인했다(colima 컨테이너, `folder-import-size-git239.txt`). 부분 받기 설정이 남아 있으면 `ls-tree -l` 이 빠진 blob 을 다시 받는다(사본에서 확인). 설정을 되돌리면 크기가 BAD 로 나오고 다시 받으러 나가지 않으며, 폴더로 옮기기 · fsck 도 정상이다.

## 시험 · 결과

2026-12-08~09, 이 작업 트리. 결과 파일과 사진은 `openspec/specs/folder-from-github/e2e/results/` 에 있다.

- 단위(로컬 DB · 대역 GitHub): `folderImportSize.test.js` FIS-U-01~02 · FIS-I-01~07 9/9, `folderGithub.test.js` 14/14, `folderGithubSync.test.js` 17/17(12-08 실행). GH-I-05 의 「API 크기 6.2GB 는 받기 전에 거절」 기대를 「거절하지 않음」으로 바꿨다.
- `i18n-dictionary` 3/3, `npx vite build` 통과, `openspec validate --strict` 통과, `check_mermaid` 2/2.
- 12-09 DB 없이 다시: FIS-U-01~02 · GH-U-01~04 · GS-U-01~04 10/10(DB 시험 31개는 건너뜀) — `folder-import-size-unit-nodb.txt`.
- 이웃 묶음 가려내기: 12-08 18:58:14 에 `templateFolders` · `templateMark` · `folderGc` · `seatsPc` 를 한 명령으로 돌린 실행의 실패 30개는, 로컬 Docker(Supabase)가 멈춘 시각(18:58~18:59)과 겹치고 대부분 5ms 안에 끝났다(DB 연결 없음). `folderGc` 의 DB 없는 시험 3개는 이 가지에서 통과했다. gc.js 의 새 로그 줄은 실패한 시험이 세는 줄(`[folders gc] <회사>/<폴더>:`)과 모양이 달라 그 시험에 걸리지 않는다. DB 가 돌아오면 하나씩 다시 돌려 origin/main 과 견준다.
- 남은 것(로컬 Docker 가 12-08 18:58께부터 멈춤 — 맥 디스크 부족, 사람이 처리): Playwright F-FIS-01~03 과 사진, 고치기 전 코드의 실패 기록, DB 단위 시험 다시, FIS-R-01(github.com 실제 저장소 — 디스크가 모자라 보류), 데모 · 구현 설명 영상.

## 운영(결정 대기)

design.md 「운영」. 운영 폴더 볼륨을 늘릴지(안 1), 운영 한도를 1GB 로 낮출지(안 2)를 사람이 정한다. 이 PR 은 k8s 를 바꾸지 않는다.
