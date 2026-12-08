# ADR: GitHub 가져오기는 자기 한도(기본 2GB)로, 이력 크기로 미리 거절하지 않고, 큰 파일은 받지 않는다

- 상태: 구현함(2026-12-08~09), 검수 대기
- 관련 스펙: `folder-from-github`(수정 3 · 추가 1), `folder-github-sync`(추가 1)
- 바뀐 곳: `server/lib/folders/gitImport.js` · `gitSync.js` · `gc.js`, `src/components/folders/FolderList.vue`, `src/i18n/ko-en.json`, 시험 대역 `server/test/fixtures/fakeGithub.mjs`, 설정 문서(`server/.env.example` · `install/README.md` · `install/docker-compose.yml`)

## Context

사용자가 「새 폴더」에 `https://github.com/uengine-oss/uengine-new.github.io` 를 넣자 「저장소가 너무 커요(약 1.7GB) — 이 서버는 한 번에 200MB까지 가져와요.」가 나왔다. 사용자는 세 가지를 물었다.

| 질문 | 답(코드 · 측정으로 확인) |
|---|---|
| 왜 이렇게 작은가 | 한도 `PRO_FOLDERS_IMPORT_MAX_MB` 가 비어 있으면 업로드 한도(200MB)를 빌려 썼다. 게다가 받기 전에 GitHub API 의 `size`(모든 브랜치의 이력까지 든 크기)를 한도의 5배와 견줘, 받아 보지도 않고 거절했다. |
| git clone 이 아니라 API 를 하나씩 부르나 | 아니다. 이미 git 으로 그 브랜치의 최신 커밋 하나만 받는다(`git fetch --depth=1`). API 는 설명 · 기본 브랜치 · 크기를 한 번 묻는 데만 쓴다. |
| 빠른 방법 · 2GB · env | 한도를 가져오기 자신의 값(기본 2048MB, env)으로 떼어 내고, 이력 크기로는 거절하지 않으며, 어차피 남기지 않는 50MB 넘는 파일은 받지도 않는다(`--filter=blob:limit`). |

## 측정

2026-12-08, 개발 맥(git 2.50), github.com 공개 저장소 `uengine-oss/uengine-new.github.io` main. GitHub API 크기 1,730,771KB(약 1.7GB). 최신 판은 파일 4,617개 · 746MB이고, 그중 50MB 넘는 파일은 1개(87.8MB, Unity 빌드 자료)다. 같은 서버 인자(`remoteArgs` — 프로토콜 · 리디렉션 · 자격 증명 · fsck 설정)로 스테이징 저장소에 받았다.

| | 받은 크기 | 걸린 시간 | 스테이징 `.git/objects` | 최대 디스크(스테이징 + 폴더 git + 폴더 파일) | 파일 |
|---|---|---|---|---|---|
| 고치기 전 코드 | 받지 않음 — 붙여 넣자마자 「약 1.7GB — 한 번에 200MB까지」 | 즉시 | — | — | — |
| 고치기 전 받기 명령(`--depth=1`) 3회 | 643~646MiB | 47.7 · 33.3 · 32.3초 | 689MB | 1.98GB | 4,617 |
| 고친 뒤(`--depth=1` + `--filter=blob:limit=50MB+1`) 3회 | 555~558MiB (−14%) | 26.7 · 27.1 · 29.6초 | 588MB | 1.89GB | 4,617(남김 4,616) |

- 고치기 전 코드는 API 크기 거절이 없었더라도 받은 크기 200MB 에서 멈췄을 것이다. 이 저장소는 어떤 길로도 가져올 수 없었다.
- 받는 속도는 약 24~25MiB/s 로, 네트워크가 정한다. 그래서 시간은 받은 크기만큼 준다. 큰 파일이 많은 저장소일수록 더 준다.
- 디스크: 받는 동안의 최대 사용은 남길 크기(694MB)의 약 2.85배, 끝난 뒤(스테이징을 지운 뒤)는 약 1.85배다(폴더 git 592MB + 파일 699MB).
- 폴더로 옮기기(`land`): 8~10초. 살피기(`ls-tree` · 스냅숏 트리)는 0.2초.
- 실제 Lite 서버로 끝까지 가져온 결과(FIS-R-01)는 아래 「결과」에 있다.

### 부분 받기의 함정 — 측정으로 찾음

`git fetch --filter=…` 는 받은 곳을 그 저장소의 「빠진 것을 받을 곳」(`remote.<주소>.promisor=true`)으로 적는다. 그대로 두면 빠진 blob 의 크기를 묻는 `git ls-tree -l` 만으로도 git 이 그 주소에서 빠진 파일을 다시 받으러 나간다(trace 로 확인: `git -c fetch.negotiationAlgorithm=noop fetch https://github.com/… --filter=blob:none --stdin`). 이 자동 받기는 서버의 보안 인자(`protocol.allow` · 리디렉션 · 자격 증명 도우미 끔)가 없는 일반 git 명령에서 일어난다. 그래서 받은 직후 스테이징의 `.git/config` 를 `git init` 이 쓴 그대로 되돌린다. 되돌린 뒤에는 `ls-tree -l` 이 그 blob 의 크기를 `BAD`, `cat-file` 이 `missing` 이라 하고 아무 데도 나가지 않는다. `read-tree` · `update-index --force-remove` · `write-tree` · `commit-tree`, 그리고 폴더 저장소로 옮기는 `fetch` 와 `fsck` 도 그대로 된다. 운영 이미지(debian bookworm)의 git 2.39 에는 이 자동 받기를 끄는 `GIT_NO_LAZY_FETCH`(2.44~)가 없으므로, 설정을 되돌리는 것이 유일한 방어다.

## Goals / Non-Goals

- Goals: 가져오기 한도를 업로드 한도에서 떼어 내 env 로 정한다(기본 2GB). 이력 크기로 미리 거절하지 않는다. 남기지 않을 큰 파일은 받지 않는다. 함께 움직일 값(시간 · 파일 수 · 디스크)을 정한다. 「GitHub 와 동기화」도 같은 한도를 쓴다. 화면과 오류 글이 그 한도를 보여 준다.
- Non-Goals: 업로드 · 공유 받기 · git HTTP push · PC 작업본 zip 의 200MB 한도는 그대로 둔다(아래 「알려진 한계」). 운영 k8s 값(볼륨 · env) 변경은 이 PR 에서 하지 않는다(아래 「운영」, 결정 대기).

## Decisions

### 1. 한도는 가져오기 자신의 값: `PRO_FOLDERS_IMPORT_MAX_MB` 기본 2048

`LIMITS.maxBytes` 는 env 가 없으면 2048MB 다. `SECRETS.BATCH.uploadBytes` 와의 연결을 끊었다. 받는 동안 받은 바이트(스테이징 `objects` 크기와 git 진행 글의 크기)와 남길 파일의 합, 둘 다 이 값으로 묶는다. 사용자가 말한 값을 그대로 쓴다(위임 판단 — proposal). 2048 을 「2GB」로 보이도록 `fmtBytes` 가 소수점 `.0` 을 뗀다.

### 2. 이력 크기로 미리 거절하지 않는다

API 의 `size` 는 모든 브랜치의 이력까지 든 크기다. 측정한 저장소에서는 1.7GB 였지만 실제로 받은 것은 0.65GB 였다. 반대로 글 파일이 많은 저장소는 압축 때문에 남길 파일 크기가 API 크기보다 클 수도 있다. 한쪽으로 기울지 않은 비율이 없으니 「아주 큰 경우만 거절(한도×N)」의 N 을 정할 근거도 없다. 받는 중 감시가 한도에서 멈추므로, 최악의 비용은 한도만큼 받는 것이다(2GB · 측정 속도로 약 85초). 그래서 거절을 뺐다. API 크기는 카드에 「이력 포함 약 …」으로만 보이고, 디스크 자리 어림에 쓴다(결정 8).

- 버린 안: API 크기 > 한도×5 를 남김(지금 동작) — 사용자의 경우가 바로 이것이다. API 크기 > 한도×20 같은 큰 배수 — 위 이유로 기준이 없다.

### 3. 큰 파일은 받지 않는다: `--filter=blob:limit=<largeFileBytes+1>`

남길 파일 규칙은 「50MB(`largeFileBytes`)를 넘는 파일은 뺀다」다. `blob:limit=n` 은 n 바이트 「이상」인 blob 을 빼므로, `largeFileBytes + 1` 을 넘겨 정확히 50MB 인 파일은 지금처럼 남긴다. github.com 은 부분 받기를 지원한다. 지원하지 않는 곳(회사 GitHub Enterprise 의 설정 등)은 git 이 경고만 하고 다 보내므로, 그 파일은 살피기에서 「큰 파일」로 빠진다 — 결과는 같다(FIS-I-04). `LIMITS.filter` 로 끌 수 있다(시험용 · env 없음).

살피기(`look`)는 크기를 모르는 blob(`ls-tree` 의 `BAD`)을 「받지 않은 큰 파일」로 보고 「가져오지 않은 것」에 「큰 파일」로 남긴다. 그런 blob 은 언제나 뺄 것으로 정해지므로 스냅숏 트리에 들어가지 않고, `write-tree` 는 빠진 객체를 만나지 않는다.

### 4. 부분 받기 뒤 스테이징 설정을 되돌린다(보안)

위 「부분 받기의 함정」. `fetchSnapshot` 의 `finally` 에서 받기 전에 읽어 둔 `.git/config` 를 다시 쓴다. 되돌리지 못하면 오류로 끝난다(그 뒤로 가지 않는다). 보안 성질은 그대로다: https 만, 서버 git 설정 없음(자격 증명 도우미 · 주소 바꾸기), 리디렉션 안 따름, 하위 저장소 · LFS · 훅 없음, `fsckObjects`, 시간 한도. 시험 FIS-I-03 은 대역의 받기 요청이 한 번뿐인지(다시 받으러 나가지 않았는지) 센다.

### 5. 「GitHub 와 동기화」는 같은 한도 · 디스크, 부분 받기는 쓰지 않는다

`gitSync.js fetchInto` 는 이미 `IMP.LIMITS` 를 쓰므로 한도 2GB · 시간 900초가 그대로 온다. 디스크 감시(결정 8)를 더했다. 부분 받기는 쓰지 않는다. 동기화 폴더는 GitHub 의 커밋을 그대로 폴더의 `main` 으로 두고(같은 커밋 번호), 「한 번 가져오기라면 뺐을 것」도 소유자가 확인하면 넣는다. 50MB 넘는 파일을 받지 않으면 `reset --hard` 가 그 blob 을 찾지 못한다. GitHub 은 100MB 넘는 파일을 받지 않으므로(LFS 제외), 동기화 폴더에 오는 큰 파일은 50~100MB 다.

### 6. 시간 한도 900초(15분)

측정 속도(약 24~25MiB/s)면 2GB 는 약 85초다. 운영 서버의 바깥 대역폭은 모르므로 여유를 크게 두었다. 900초면 초당 약 2.3MB 로도 2GB 를 받는다. 멈춘 연결은 이와 별개로 git 의 `http.lowSpeedLimit=1000` · `lowSpeedTime=60`(60초 동안 초당 1KB 아래면 끊음)이 끊는다. 이 값은 살피기의 `cat-file` 과 「GitHub 로 올리기」의 시간 한도로도 쓰인다.

### 7. 파일 수 20000 은 그대로

측정한 저장소는 4,617개다. 파일 수는 색인 · 카드 일의 양과 PC 작업본 검사 한도(`headMaxFiles` 20000)에 걸리므로 그대로 두고, `PRO_FOLDERS_IMPORT_MAX_FILES` 로 올릴 수 있다. 기본값은 업로드 값을 빌리지 않고 숫자로 적었다.

### 8. 디스크: 받기 전 · 받는 동안 · 넣기 전, 같은 서버의 다른 가져오기 몫까지

- 위치: 스테이징은 원래부터 `<PRO_FOLDERS_ROOT>/<회사>/.imports/<폴더>-<실행>` 이다(폴더와 같은 디스크 · 운영에서는 폴더 볼륨). `/tmp` 에는 받은 것을 쓰지 않는다(`ls-remote` 만 `os.tmpdir()` 에서 돌고 아무것도 남기지 않는다). 디스크 확인도 그 볼륨을 `statfs` 로 본다.
- 남겨 둘 공간 `keepFree` = max(`PRO_FOLDERS_IMPORT_KEEP_FREE_MB` 기본 1024, 디스크 × `PRO_FOLDERS_IMPORT_KEEP_FREE_PCT` 기본 0%). 비율의 기본을 0 으로 둔 까닭: 다른 일과 함께 쓰는 큰 디스크(개발 맥 1.8TB 에 남은 공간 16GB)에서 10% 는 모든 가져오기를 막는다. 폴더 전용 볼륨이면 비율을 켜는 것이 맞다.
- 붙여 넣을 때(peek)와 실행이 차례를 받았을 때: 2 × min(API 크기, 한도) — API 크기가 없으면 한도 — 가 들어갈 자리. 스테이징 + 폴더 복사본의 어림이다(측정: 최대 2.85×남길 크기, API 크기 기준이면 넉넉하다).
- 받는 동안: 1초마다 `diskLow()` — 남은 공간 < keepFree 이면 git 을 멈춘다(`stopped: 'disk'`).
- 남길 파일이 정해진 뒤: 2 × 남길 크기(폴더 pack + 폴더 파일) — 측정 1.85×.
- 같은 서버의 동시 가져오기(`PRO_FOLDERS_IMPORT_PARALLEL` 2): 실행마다 자기 어림을 `setAside` 로 잡아 두고, 다른 실행의 확인에서 뺀다. 끝나면(성공 · 실패) 돌려준다.
- 거절은 `507 gh_no_space` 이고, 필요한 크기만 말한다. 서버에 남은 공간은 말하지 않는다(여러 회사가 쓰는 서버).

### 9. 남은 스테이징 치우기: 살아 있는지로 판단

예전에는 실행을 시작할 때 6시간 지난 스테이징만 지웠다. 2GB 가 6시간 동안 남을 수 있어, 폴더 행의 지금 실행 · 심장 박동으로 판단하도록 바꿨다. 실행을 시작할 때 · 서버 시작 15초 뒤 · 밤 정리(`gc.js`) 때 돈다. 이 서버의 실행, 그리고 다른 서버의 살아 있는 실행(행의 `run` 이 같고 90초 안에 심장 박동)은 둔다. 데이터베이스가 답하지 않으면 예전처럼 6시간 지난 것만 지운다.

### 10. 화면

- 카드의 크기는 「이력 포함 약 1.7GB」로 바꿨다(받을 크기로 오해하지 않게).
- 안내 끝에 「한 번에 2GB까지 받아요.」 — peek 이 돌려주는 `maxBytes`(서버의 env)로 그린다. 하드코딩된 200MB 글은 이 창에 없었다. 다른 화면의 200MB 글(공유 받기 · PC 폴더 올리기)은 그 길의 한도라서 그대로다.
- 영어 사전에는 새 패턴 둘만 그 자리에 더했다(`이력 포함 약 {0}`, `한 번에 {0}까지 받아요.`). 서버의 말은 `L()` 로 이미 두 언어다.

## 설정

| 환경 변수 | 기본값 | 뜻 |
|---|---|---|
| `PRO_FOLDERS_IMPORT_MAX_MB` | `2048` | 한 번에 받는 크기(MB) — 받는 동안 받은 크기, 남길 파일의 합. 업로드 한도와 별개 |
| `PRO_FOLDERS_IMPORT_MAX_FILES` | `20000` | 남길 파일 수 |
| `PRO_FOLDERS_IMPORT_TIMEOUT_S` | `900` | 한 번 받는 시간(초). 300 → 900 |
| `PRO_FOLDERS_IMPORT_KEEP_FREE_MB` | `1024` | 가져온 뒤에도 폴더 디스크에 남길 공간(MB). `0` 이면 크기 기준 없음 |
| `PRO_FOLDERS_IMPORT_KEEP_FREE_PCT` | `0` | 남길 공간을 디스크의 비율(%)로도 — 둘 중 큰 쪽 |
| `PRO_FOLDERS_IMPORT_PARALLEL` | `2` | 서버 하나에서 동시에 받는 수(그대로) |
| `PRO_FOLDERS_IMPORT` | 켬 | `0` 이면 끔(그대로) |

설치판은 `install/.env` 의 `FOLDERS_IMPORT_MAX_MB` · `_MAX_FILES` · `_TIMEOUT_S` · `_KEEP_FREE_MB` · `_KEEP_FREE_PCT` 로 바꾼다(`install/README.md` 「GitHub 주소로 새 폴더 — 가져오기 한도」, 튜토리얼 사이트의 설치 장).

## 그림

### 구조

```mermaid
classDiagram
  class FolderList_vue {
    ghFacts() 이력 포함 약 크기
    ghLimit() 한 번에 한도까지 받아요
  }
  class gitImport_js {
    LIMITS maxBytes maxFiles timeoutMs filter keepFreeBytes keepFreePct
    probe() API 크기로 거절하지 않음 · room(2×어림)
    job() room · setAside · look 뒤 room(2×남길 크기)
    fetchSnapshot() depth=1 + filter · 디스크 감시 · config 되돌리기
    look() BAD 크기 = 받지 않은 큰 파일
    diskOf() keepFree() room() diskLow() setAside() estimate()
    sweep() 살아 있는 실행만 남김
  }
  class gitSync_js {
    fetchInto() 같은 한도 · 디스크 감시 · filter 없음
    registerJob() 파일이 정해진 뒤 room(크기)
  }
  class gc_js {
    startFolderGc() 시작 15초 뒤 sweep
    gcTenant() 밤마다 sweep
  }
  class git_fetch {
    --depth=1
    --filter=blob:limit=50MB+1
    remote.url.promisor 를 적음
  }
  class statfs_PRO_FOLDERS_ROOT
  FolderList_vue --> gitImport_js : GET peek → maxBytes · sizeKb
  gitImport_js --> git_fetch : 스테이징으로 받기
  gitImport_js --> statfs_PRO_FOLDERS_ROOT : 남은 공간
  gitSync_js --> gitImport_js : LIMITS · room · diskLow
  gc_js --> gitImport_js : sweep()
```

### 흐름 — 한 번 가져오기

```mermaid
sequenceDiagram
  autonumber
  actor P as 윤가람
  participant UI as 「새 폴더」
  participant IMP as gitImport.js
  participant D as 폴더 디스크(statfs)
  participant GH as github.com
  participant ST as 스테이징(.imports)
  participant F as 폴더 저장소
  P->>UI: 주소 붙여 넣기
  UI->>IMP: peek
  IMP->>GH: API 저장소 정보(size = 이력 포함)
  IMP->>D: room(2 × min(API 크기, 한도))
  IMP->>GH: ls-remote(브랜치)
  IMP-->>UI: 카드 「이력 포함 약 1.7GB」 · maxBytes 2GB
  P->>UI: 가져오기
  UI->>IMP: startImport → 폴더(대기) 202
  IMP->>IMP: slot · sweep · room · setAside
  IMP->>ST: git init · config 사본
  IMP->>GH: fetch --depth=1 --filter=blob:limit=50MB+1
  loop 1초마다
    IMP->>D: 받은 크기 > 한도? 남은 공간 < keepFree?
  end
  GH-->>ST: 큰 파일 뺀 pack
  IMP->>ST: config 되돌리기(promisor 지움)
  IMP->>ST: ls-tree -l(BAD = 받지 않은 큰 파일) · cat-file(작은 글)
  IMP->>D: room(2 × 남길 크기)
  IMP->>ST: 스냅숏 트리(뺀 것 제외) · commit-tree
  IMP->>F: fetch 스테이징 → 커밋 하나 · ff
  IMP->>ST: 지우기 · 몫 돌려주기
  IMP-->>UI: done · 파일 N개 · 가져오지 않은 것(큰 파일)
```

### 배포

서버 코드와 화면만 바뀐다. 새 SQL 은 없다. 운영 env 를 넣지 않으면 위 기본값(2GB · 900초 · 1GB 남김)이 적용된다. 운영 볼륨 · 한도는 아래 「운영」에서 결정을 기다린다.

## 알려진 한계(조사만, 고치지 않음)

2GB 가까운 폴더가 들어온 뒤 다른 길에서 막히는 곳이다.

| 길 | 한도 | 2GB 폴더에서 |
|---|---|---|
| PC 작업본 · 챔피언 폴더의 올리기 검사(`sources.js inspect`, `seatLink.js afterPush`) | 올린 머리의 트리 전체 `headMaxBytes` 1GB · `headMaxFiles` 20000 | 트리가 1GB 를 넘는 폴더는 PC 작업본에서 올리면 「너무 커요」로 거절된다. 가져오기는 되지만 PC 에서 고쳐 올리는 길이 막힌다 |
| git HTTP push(`gitHttp.js MAX_PUSH`) | 한 번에 받는 pack 200MB | 새로 올리는 양에만 걸린다. 작은 고침은 괜찮다 |
| 남겨 둔 작업본 zip(`PRO_KEPT_ZIP_MAX_MB`) | 200MB · 파일 하나 100MB | 큰 폴더의 남겨 둔 작업본은 zip 으로 내려받지 못한다(413, 까닭을 말함) |
| 변형 · 작업 자리(`git worktree add`) | 없음 | 변형 하나 · 자리 하나마다 폴더 파일 전체를 꺼내 디스크가 그만큼 더 든다 |
| 색인(`indexer.js`) | 문서 카드 · 전문 단계 | 문서(md · pdf · office)마다 빠른 모델로 카드를 만든다 — 문서가 많은 저장소는 모델 비용과 시간이 든다 |
| 업로드 · 공유 받기 · 채팅으로 넣기 | 200MB | 다른 길이라 그대로다 |

## 운영

공개 저장소이므로 운영 서버의 구체적인 크기 · 보안 세부는 여기에 쓰지 않는다. 설정 이름과 기본값만 적는다.

### 지금

- 폴더(`PRO_FOLDERS_ROOT`)는 Lite 서버 파드에 붙은 영구 볼륨에 있다. 볼륨 하나를 모든 회사의 폴더가 함께 쓴다. 볼륨은 한 노드에만 붙는 종류(ReadWriteOnce)라서 Lite 서버는 한 대(replicas 1)로 돈다.
- 서버의 `/tmp` 는 크기 한도가 있는 임시 볼륨이고, 넘으면 파드가 다시 시작된다. 이 change 의 가져오기는 `/tmp` 를 쓰지 않는다(스테이징은 폴더 볼륨).
- 운영 매니페스트에는 `PRO_FOLDERS_IMPORT_*` 가 없다. 그래서 배포하면 기본값(2GB · 900초 · 1GB 남김)이 적용된다.

### 결정 대기: 운영의 한도와 볼륨

2GB 가져오기 하나는 받는 동안 약 6GB, 끝난 뒤 약 4GB 를 쓰고, 그 폴더의 변형 · 작업 자리마다 2GB 가 더 든다. 디스크 확인(결정 8)이 볼륨을 채우지는 못하게 막지만, 볼륨이 작으면 큰 가져오기는 「저장 공간이 모자라」로 거절된다.

| 안 | 하는 것 | 좋은 점 | 아쉬운 점 |
|---|---|---|---|
| 안 1 — 볼륨을 늘린다 | 폴더 볼륨을 2GB 가져오기 몇 개와 변형을 감당할 크기로 늘린다(PVC `storage`) | 사용자가 말한 2GB 를 운영에서도 그대로 쓴다. 코드 변경 없음 | 한 노드의 로컬 디스크에 묶인다. 백업 · 이전 크기도 함께 는다 |
| 안 2 — 운영 한도를 낮춘다 | 운영 서버 env `PRO_FOLDERS_IMPORT_MAX_MB=1024` | 볼륨을 그대로 두고 위험을 줄인다 | 사용자의 1.7GB(이력) 저장소는 최신 판 0.75GB 라 되지만, 1GB 넘는 판은 운영에서 막힌다 |

필요하면 둘을 함께 쓴다. 어느 쪽이든 `PRO_FOLDERS_IMPORT_KEEP_FREE_PCT`(예: 10)를 켜면 볼륨 크기에 맞춰 남길 공간이 는다.

### 결정(2026-12-09, 사용자 채팅 승인)

운영 폴더 볼륨은 노드의 로컬 디스크를 그대로 나눠 쓰는 방식이라, PVC 의 `storage` 값은 실제 한도로 작동하지 않고 늘리는 기능도 없다. 그래서 안 1 은 하지 않는다. 디스크 확인(결정 8)은 statfs 로 실제 노드 디스크를 보므로, 운영에서는 기본값(2GB · 900초)을 그대로 두고 `PRO_FOLDERS_IMPORT_KEEP_FREE_PCT=10` 만 켜서 노드 디스크의 10% 는 늘 남긴다(process-gpt-k8s 매니페스트). 사용자 선택: 「그대로 병합 + 운영은 10% 남기기」.

### 저장 방안(이번 PR 에서 구현하지 않음)

| 방안 | 내용 | 좋은 점 | 아쉬운 점 |
|---|---|---|---|
| (a) 영구 볼륨 + 용량 늘리기 | 지금 구조 그대로, 측정(2GB 가져오기 ≈ 받는 동안 3배 · 끝난 뒤 2배 · 변형마다 1배)에 맞춰 늘린다 | 바로 된다. git · 색인 · 에이전트 코드가 그대로다 | 노드 하나의 디스크 · 한 대 서버에 묶인다. 큰 파일이 늘면 계속 늘려야 한다 |
| (b) 큰 파일 내용은 객체 저장소에 | git 에는 가리키는 글(LFS 같은)만 두고 내용은 S3 호환 저장소에 둔다 — 새로 운영할 MinIO, 또는 이미 쓰는 관리형 Supabase Storage(S3 호환) | 폴더 볼륨이 작게 유지된다. 큰 파일을 여러 서버가 함께 읽는다. 관리형 Storage 면 새로 운영할 서비스가 없다 | 쓰기 · 읽기 · 색인 · 에이전트 작업본 · 변형 병합 · 휴지통이 모두 가리키는 글을 알아야 한다(큰 작업). MinIO 는 운영할 서비스가 하나 는다 |
| (c) 한 대에 묶인 구조를 푸는 것 | ReadWriteOnce 볼륨이라 replicas 1 이다. 여러 서버로 늘리려면 여러 노드가 함께 쓰는 볼륨(ReadWriteMany), 회사별로 서버를 나누기, 또는 무거운 일(가져오기 · gc)을 작업 파드로 빼고 상태는 공유 저장소에 두기 | 사용자 · 회사가 늘어도 한 서버 디스크에 묶이지 않는다 | 폴더 잠금(`S.serial`) · git 쓰기가 한 서버를 전제로 한 곳을 손봐야 한다. 공유 볼륨은 git 성능이 떨어질 수 있다 |

추천: 지금은 (a) — 이 PR 의 디스크 확인을 믿고 볼륨을 측정에 맞춰 늘리거나(안 1), 늘리기 전까지는 안 2 로 운영 한도를 낮춘다. 큰 파일이 실제로 늘면 (b) 를 관리형 Supabase Storage 로 먼저 검토한다(새 서비스 없이 S3 호환). (c) 는 (b) 로 큰 내용이 볼륨 밖으로 나간 뒤, 가져오기 같은 무거운 일을 작업 파드로 빼는 순서로 간다.

## Risks / Trade-offs

- 부분 받기 설정을 되돌리지 못하면 이후 명령이 GitHub 로 다시 나갈 수 있다 → 되돌리기 실패는 오류로 끝낸다. 시험이 받기 요청 수를 센다. git 2.39(운영 이미지)에서의 확인은 아래 「결과」를 본다.
- 이력 크기로 거절하지 않으므로, 최신 판이 한도를 넘는 저장소는 한도만큼 받은 뒤 멈춘다(최악 2GB 를 받는 시간 · 대역폭).
- 디스크 어림은 API 크기를 쓴다. API 가 답하지 않으면 한도(2GB)로 어림하므로 작은 디스크에서는 작은 저장소도 거절될 수 있다(API 는 대개 답한다).
- 시간 한도 900초는 「GitHub 로 올리기」의 시간 한도도 늘린다(멈춘 연결은 lowSpeed 가 먼저 끊는다).

## 결과

- 실제 github.com 가져오기(FIS-R-01, 12-09, 개발 맥 · 로컬 DB, 이 가지의 `gitImport.js` 그대로): `uengine-new.github.io` main 을 끝까지 가져왔다. 붙여 넣기부터 색인 직전까지 **46.2초**, 파일 **4,615개 · 690MB**(남긴 크기), 「가져오지 않은 것」 큰 파일 1(87.8MB Unity 자료) · 링크 1, 폴더 디스크 1.30GB(폴더 git + 파일). 그때 API 크기는 1,692,667KB. 시험이 끝나며 폴더 · 행을 지웠다(`folder-import-size-real.json`).
- 시험 · 화면 사진은 record.md 「시험 · 결과」.
