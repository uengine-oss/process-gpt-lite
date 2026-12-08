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
- 남은 것: Playwright F-FIS-01~03, 고치기 전 코드의 실패 기록, FIS-R-01(github.com 실제 저장소), 이웃 묶음 회귀를 하나씩 — 12-09 새벽 로컬 Docker(Supabase)가 응답하지 않아 기다리는 중.

## 운영(결정 대기)

design.md 「운영」. 운영 폴더 볼륨을 늘릴지(안 1), 운영 한도를 1GB 로 낮출지(안 2)를 사람이 정한다. 이 PR 은 k8s 를 바꾸지 않는다.
