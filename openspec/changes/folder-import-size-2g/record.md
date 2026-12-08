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

- 단위(로컬 DB · 대역 GitHub, 12-09): `folderImportSize.test.js` FIS-U-01~02 · FIS-I-01~07, `folderGithub.test.js` GH 14개, `folderGithubSync.test.js` GS 17개 — 40/40(FIS-R-01 은 따로) · `folder-import-size-unit.txt`. GH-I-05 의 「API 크기 6.2GB 는 받기 전에 거절」 기대를 「거절하지 않음」으로 바꿨다.
- 실제 github.com(FIS-R-01, `FIS_GITHUB=1`): `uengine-new.github.io` main 을 끝까지 — 46.2초 · 파일 4,615개 · 690MB, 「가져오지 않은 것」 큰 파일 1(87.8MB) · 링크 1, 폴더 디스크 1.30GB. 시험이 끝나며 폴더 · 행을 지웠다(`folder-import-size-real.json`).
- 화면 F-FIS-01~03 4/4(`folder-import-size-e2e.txt`): `fis01-sheet-1280-light.png`(카드 「이력 포함 약 1.7GB」 · 「한 번에 2GB까지 받아요.」) · `fis01-coming-1280-light.png` · `fis01-folder-1280-light.png`(파일 5개 · 「가져오지 않은 것 1개 — 큰 파일」), `fis02-too-big-1280-light.png`(한도 1MB 서버 — 「… 한 번에 1MB까지 가져와요.」), `fis03-sheet-390-light.png` · `fis03-folder-390-light.png` · `fis03-sheet-1280-dark.png` · `fis03-folder-1280-dark.png`. 사진을 직접 열어 보다가 안내 글 두 문장 사이 띄어쓰기가 빠진 것을 찾아 고쳤다.
- 고치기 전 코드(origin/main 09ad5da1)에서 F-FIS-01 실패: 카드 대신 「저장소가 너무 커요(약 1.7GB) — 이 서버는 한 번에 200MB까지 가져와요.」 — 사용자 화면 그대로(`folder-import-size-before.txt` · `fis01-before-main-1280.png`).
- 이웃 묶음 회귀를 하나씩(`folder-import-size-regress-unit.txt`): 가지 · main 모두 folderGc 6/6 · templateMark 5/5 · templateFolders 27/27 · seatsPc 16/16. 12-08 18:58 에 한 명령으로 돌린 실행의 실패 30개는 그 실행 중 로컬 Docker(Supabase)가 멈춘 탓이었다(그 실행이 남긴 `seats-pc-test` 행을 지우고 다시 돌림).
- 화면 회귀(`folder-import-size-regress-e2e.txt`): F-GH-01 · 02 · 04~08 8/8. F-GH-03 과 F-GS-01 은 연결 토큰을 보관함에 넣는 단계에서 `vault KEK … is not in the keyring`(500)으로 실패한다 — origin/main 에서도 같다(`folder-import-size-regress-main-gh03.txt` · `-main-gs01.txt`, 이 맥의 보관함 열쇠 문제). 동기화는 단위 GS 17/17 로 확인했다.
- 운영 이미지와 같은 git 2.39.5 확인(`folder-import-size-git239.txt`), `i18n-dictionary` 3/3, `npx vite build` 통과, `openspec validate --strict` 통과, `check_mermaid` 2/2.
- 시험하지 않은 것: 운영 서버(k3s)의 바깥 대역폭으로 2GB 를 받는 시간(개발 맥은 약 25MiB/s), 회사 GitHub Enterprise 의 부분 받기(대역에서 「지원하지 않는 곳」으로만 확인), 여러 서버가 같은 폴더 디스크를 쓰는 경우(운영은 한 대).

## 운영(결정 대기)

design.md 「운영」. 운영 폴더 볼륨을 늘릴지(안 1), 운영 한도를 1GB 로 낮출지(안 2)를 사람이 정한다. 이 PR 은 k8s 를 바꾸지 않는다.
