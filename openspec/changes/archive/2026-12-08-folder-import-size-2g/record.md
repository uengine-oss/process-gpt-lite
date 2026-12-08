# 기록 — folder-import-size-2g

## 사용자 세 질문에 대한 답

- **왜 작았나:** 한도 `PRO_FOLDERS_IMPORT_MAX_MB`가 비어 있으면 업로드 한도(200MB)를 대신 사용했다. 게다가 받기 전에 GitHub API의 크기(모든 브랜치의 이력까지 포함한 크기, 1.7GB)를 한도의 5배와 비교해, 받아 보지도 않고 거절했다.
- **git 을 쓰나:** 쓴다. 이미 `git fetch --depth=1`로 해당 브랜치의 최신 커밋 하나만 받는다. API는 저장소 정보를 한 번 조회할 때만 쓴다.
- **어떻게 빨라졌나:** 보관하지 않을 50MB 초과 파일은 아예 받지 않는다(`--filter=blob:limit`). 사용자 저장소에서 받는 양은 646MiB에서 556MiB로, 시간은 약 33초에서 28초로 줄었다. 한도는 env로 정하며 기본값은 2GB다. 이력 크기를 이유로 거절하지 않는다.

## 측정

`openspec/specs/folder-from-github/e2e/results/folder-import-size-measure.txt`(스크립트 `folder-import-size-measure*.sh.txt`). 표는 design.md 「측정」에 있다.

| | 받은 크기 | 시간 | 최대 디스크 | 파일 |
|---|---|---|---|---|
| 고치기 전 코드 | 받지 않음(붙여 넣자마자 「약 1.7GB — 한 번에 200MB까지」) | 즉시 | — | — |
| 고치기 전 받기 명령(`--depth=1`) | 643~646MiB | 47.7 · 33.3 · 32.3초 | 1.98GB | 4,617 |
| 고친 뒤(+ `--filter=blob:limit=50MB+1`) | 555~558MiB | 26.7 · 27.1 · 29.6초 | 1.89GB | 4,617(남김 4,616) |

운영 이미지와 동일한 debian bookworm의 git 2.39.5에서도 확인했다(colima 컨테이너, `folder-import-size-git239.txt`). 부분 받기 설정이 남아 있으면 `ls-tree -l`이 누락된 blob을 다시 받는다(사본에서 확인). 설정을 되돌리면 크기가 BAD로 표시되고 다시 받으려는 요청을 보내지 않으며, 폴더로 옮기기 · fsck도 정상적으로 동작한다.

## 시험 · 결과

2026-12-08~09, 이 작업 트리에서 시험했다. 결과 파일과 사진은 `openspec/specs/folder-from-github/e2e/results/`에 있다.

- 단위(로컬 DB · 대역 GitHub, 12-09): `folderImportSize.test.js` FIS-U-01~02 · FIS-I-01~07, `folderGithub.test.js` GH 14개, `folderGithubSync.test.js` GS 17개 — 40/40(FIS-R-01은 별도) · `folder-import-size-unit.txt`. GH-I-05의 기대 결과를 「API 크기 6.2GB는 받기 전에 거절」에서 「거절하지 않음」으로 바꿨다.
- 실제 github.com(FIS-R-01, `FIS_GITHUB=1`): `uengine-new.github.io` main을 끝까지 가져왔다 — 46.2초 · 파일 4,615개 · 690MB, 「가져오지 않은 것」 큰 파일 1(87.8MB) · 링크 1, 폴더 디스크 1.30GB. 시험이 끝난 뒤 폴더 · 행을 지웠다(`folder-import-size-real.json`).
- 화면 F-FIS-01~03 4/4(`folder-import-size-e2e.txt`): `fis01-sheet-1280-light.png`(카드 「이력 포함 약 1.7GB」 · 「한 번에 2GB까지 받아요.」) · `fis01-coming-1280-light.png` · `fis01-folder-1280-light.png`(파일 5개 · 「가져오지 않은 것 1개 — 큰 파일」), `fis02-too-big-1280-light.png`(한도 1MB 서버 — 「… 한 번에 1MB까지 가져와요.」), `fis03-sheet-390-light.png` · `fis03-folder-390-light.png` · `fis03-sheet-1280-dark.png` · `fis03-folder-1280-dark.png`. 사진을 직접 열어 보다가 안내 글의 두 문장 사이에 공백이 빠진 것을 발견해 고쳤다.
- 고치기 전 코드(origin/main 09ad5da1)에서 F-FIS-01 실패: 카드 대신 「저장소가 너무 커요(약 1.7GB) — 이 서버는 한 번에 200MB까지 가져와요.」가 표시됐다 — 사용자 화면과 동일(`folder-import-size-before.txt` · `fis01-before-main-1280.png`).
- 인접 시험 묶음의 회귀 시험을 각각 실행했다(`folder-import-size-regress-unit.txt`): 작업 브랜치 · main 모두 folderGc 6/6 · templateMark 5/5 · templateFolders 27/27 · seatsPc 16/16. 12-08 18:58에 한 명령으로 실행했을 때 발생한 실패 30개는 실행 도중 로컬 Docker(Supabase)가 멈췄기 때문이었다(해당 실행이 남긴 `seats-pc-test` 행을 지우고 다시 실행).
- 화면 회귀(`folder-import-size-regress-e2e.txt`): F-GH-01 · 02 · 04~08 8/8. F-GH-03과 F-GS-01은 연결 토큰을 보관함에 넣는 단계에서 `vault KEK … is not in the keyring`(500)으로 실패한다 — origin/main에서도 동일하다(`folder-import-size-regress-main-gh03.txt` · `-main-gs01.txt`, 이 맥의 보관함 열쇠 문제). 동기화는 단위 GS 17/17로 확인했다.
- 운영 이미지와 동일한 git 2.39.5에서 확인(`folder-import-size-git239.txt`), `i18n-dictionary` 3/3, `npx vite build` 통과, `openspec validate --strict` 통과, `check_mermaid` 2/2.
- 시험하지 않은 것: 운영 서버(k3s)의 외부 대역폭으로 2GB를 받는 데 걸리는 시간(개발 맥은 약 25MiB/s), 회사 GitHub Enterprise의 부분 받기(대역에서 「지원하지 않는 곳」으로만 확인), 여러 서버가 같은 폴더 디스크를 쓰는 경우(운영은 한 대).

## 영상

- 데모 https://youtu.be/ISSWiIFueOo (일부 공개, 1:25) — 윤가람(가상)이 가나정밀 회사의 「새 폴더」에 사용자가 제공한 공개 저장소 `https://github.com/uengine-oss/uengine-new.github.io`를 붙여 넣는다. 고치기 전 코드(origin/main 09ad5da1)는 받아 보지도 않고 「저장소가 너무 커요(약 1.6GB) — 이 서버는 한 번에 200MB까지 가져와요.」라는 안내와 함께 거절한다(녹화 당시 GitHub API 크기가 1,692,667KB로 줄어 사용자 화면의 1.7GB가 1.6GB로 표시됨). 고친 코드는 같은 주소에 카드 「이력 포함 약 1.6GB」와 「한 번에 2GB까지 받아요.」를 표시하고, 「가져오기」 → 진행 표시줄(「GitHub 에서 받는 중 32% · 56.5 MB」) → 41초 만에 「파일 4,615개」, 「가져오지 않은 것 2개 — 큰 파일 1(golf-d50bfi/Build/WebGL.data.unityweb) · 링크 1」을 표시한다. 받는 과정은 시간을 줄여 보여 준다. 두 작업 트리를 각각 `vite build`한 뒤 preview로 띄우고 BFF를 각각의 포트에서 실행한 스택에서, 실제 github.com과 개발 DB를 사용해 녹화했다. 대역은 사용하지 않았다(모델은 호출하지 않음). 데모 계정 `pro-rt-import-2g-a@uengine.org`과 회사 `import-2g-demo`의 행 · 폴더는 녹화 뒤 지웠다(남은 수 0).
- 구현 설명 https://youtu.be/eJ7AFEzH1SY (일부 공개, 2:47) — 문제(사용자 화면을 그림으로 재현) · 원인(업로드 한도를 대신 사용 · 이력 크기를 기준으로 받기 전에 거절, 받기는 이미 git `--depth=1` 사용) · 측정(646MiB · 약 33초 → 556MiB · 약 28초) · 바뀐 파일 · 흐름(디스크 세 번 · 큰 파일은 받지 않음) · 부분 받기의 함정(promisor 설정 되돌리기, git 2.39 확인) · 새로 정한 것 · 실제 화면(F-FIS 사진) · 시험 · 시험하지 않은 것 · 운영 결정 대기. 대역은 사용하지 않았다(그림 · 시험 사진만 사용).
- 데모 장면 사진: `openspec/specs/folder-from-github/e2e/results/import-2g-demo-ko-frame-01~04.webp`(고치기 전 거절 · 고친 뒤 카드와 한도 · 진행 표시줄 · 「가져오지 않은 것」).
- 제작 파일(데모 · 설명 폴더 · explain의 import-2g 파일 · 녹화용 사본)은 업로드를 확인한 뒤 지웠다(video-brief 8번).

## 운영(결정 대기)

design.md 「운영」. 운영 폴더 볼륨을 늘릴지(안 1), 운영 한도를 1GB로 낮출지(안 2)는 사람이 결정한다. 이 PR은 k8s를 변경하지 않는다.

## 검수 요청

- 검수 요청 · 2026-12-09 07:50
