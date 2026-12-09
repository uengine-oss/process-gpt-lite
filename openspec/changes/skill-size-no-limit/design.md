# ADR: 스킬 등록에 스킬만의 크기 한도를 두지 않는다 — 폴더 올리기 한도만 남기고, 「＋ 스킬 추가」를 폴더 탭에도 둔다

- 상태: 계획 승인 · 2026-12-10 07:35(proposal · spec · design — record.md 「승인」). 첫 검증(07:33)의 고칠 것 1(내 PC 제안 임시 공간의 사람별 상한)을 결정 7로 반영했다. ⚠️ A1-2 · A1-3 · A2-2 · A2-3 · A4-3 · B1-3 · B1-4 · B2-3도 각 결정에 반영했다. A3-4(proposal의 실제 폴더 · 스킬 이름과 드라이브 링크)는 그대로 둔다 — 회사 저장소 · 교육 브랜드의 이름이고, 링크는 회사 계정만 열 수 있다(12-10 오케스트레이터 결정).
- 결정 기록: D-1210-NN. 사용자 요청은 Context에 그대로 옮겼다. 결정 1 · 2 · 3 · 5 · 7은 위임받아 판단한 것이고, 결정 4 · 6은 조사로 정한 것이다. 결정 기록에 옮길 문장은 맨 아래에 있다.
- 스펙: `folder-skills`(MODIFIED 1 · ADDED 2), `local-agents`(MODIFIED 1)
- 설계 노트: 이 문서
- PR: (초안 PR을 열면 적는다)
- 작업 보드: change `skill-size-no-limit`(고치는 change: `folder-as-skill`, #256)

## Context

**2026-12-10 07:20** 대시보드 요청(검토자): 「스킬등록 사이즈 한도가 있나? 없어야 할거 같은데... 그리고 스킬등록하는 버튼은 아직 반영이 안됐나? 폴더에 등록해서 등록하는 우회로만 반영된.. 아까 분명 구현된걸 봤었는데...」

함께 보낸 휴대폰 화면 사진에는 GitHub 원천 폴더 「skill-slide-msaschool」이 있다. 그 맨 위 스킬 「artifact-template-msaschool-purple」(파일 25개 · 14.0 MB — 글꼴 · 디자인 자산)이 「스킬로 등록하기에는 파일이 너무 많거나 커요(300개 · 8 MB 까지)」에 막혀 「등록」이 꺼져 있다.

조사한 것(origin/main f9044ff6):
- **스킬만의 한도.** 300개 · 8 MB는 내 PC 에이전트의 스킬 제안(`local-agents`, 데스크톱 0.2.8)에서 정한 값이다. #256(folder-as-skill)이 이 값을 폴더 · ZIP 등록에도 그대로 가져다 썼다. 한도가 걸리는 곳은 다음과 같다: 서버의 파일 검사(내 PC 제안과 함께 씀), 폴더 띠의 「too_big」 표시, 화면에서 등록할 때 한 요청의 본문 한도, 미리 보기의 스킬 찾기, 데스크톱 앱의 스킬 읽기, 오류 문구 다섯 곳.
- **일반 폴더 올리기 한도.** 폴더 올리기 규칙(챔피언 폴더와 함께 쓰는 설정값)은 다음과 같다: 한 번 올리기에 파일 20,000개 · 200 MB, 파일 하나 50 MB, 한 요청에 1,000개 · 50 MB. GitHub 가져오기는 따로 2 GB(`PRO_FOLDERS_IMPORT_MAX_MB`, folder-import-size-2g)다. 그래서 같은 14 MB 파일 묶음을 폴더로는 올릴 수 있는데 스킬로는 등록할 수 없었다.
- **설치 경로.** 비공개 스킬은 스킬 폴더 main을 풀어 작성자의 실행 사본(`/workspace/.pro-skills/<사람>/<이름>`)으로 둔다. 여기에는 크기 한도가 없다. 회사에 공유하면 ZIP으로 묶어 에이전트 서버(process-gpt-deepagents)의 `POST /skills/upload`로 보낸다.
  - 지금은 ZIP 전체를 메모리로 읽어 보낸다.
  - 에이전트 서버(origin/master c60be2c, 읽기만 함)는 `SKILL_UPLOAD_MAX_MB`(기본 100, 압축한 ZIP 크기)를 넘으면 413을 돌려준다. 받은 ZIP도 메모리에 다 올린다.
  - 에이전트 서버의 실행은 설치본을 실행 공간(샌드박스)의 `/skills/<회사>`에 읽기 전용으로 붙여 읽는다. 실행마다 사본을 만들지 않는다. 내 PC 단계 실행은 스킬 폴더를 git으로 받는다.
  - 그러므로 큰 스킬을 실행에 넘기는 길에서 Lite가 따로 막는 곳은 없다. 남는 한계는 에이전트 서버의 100 MB다.
- **앞단 본문 한도.** 설치판 · 운영 Lite의 nginx(`install/docker/nginx.conf`)는 `/api/` 본문을 100 MB로 자른다(`/api/local-git/`만 200 MB).
- **「＋ 스킬 추가」.** #256은 12-10 01:39에 운영 배포가 성공했고, 단추도 운영 번들에 있다. 다만 단추가 「설정 › 스킬」에만 있다. 폴더 탭에는 「이 폴더의 스킬을 등록할까요?」 띠만 보인다.

## Goals / Non-Goals

**Goals:**
- 스킬만의 300개 · 8 MB 한도를 모든 길에서 걷어 낸다. 남는 크기 한도는 한 번의 폴더 올리기 한도 하나다. 안전 검사(비밀 · 열쇠 모양 · git 제어 파일 · 링크 · 50 MB 넘는 파일 · 경로 · 실행 파일 표시 · 실행 설정 확인)는 그대로 둔다.
- 큰 스킬(15 MB · 50 MB · 파일 500개)이 비공개 사본 · 회사 공유 · 실행에서 실제로 쓰이는지 대역 에이전트 서버로 확인한다. Lite 쪽에서 막히는 곳은 고치고, 에이전트 서버 쪽 한도는 사람이 알아볼 수 있게 알린다.
- 내 PC 에이전트의 스킬 제안도 같은 한도를 쓴다.
- 「＋ 스킬 추가」를 폴더 목록과 폴더 화면 「올리기 ▾」에도 둔다(휴대폰 · PC).

**Non-Goals:**
- 스킬 저장 방식을 바꾸지 않는다(큰 자산을 다른 저장소로 옮기는 일 등 — proposal의 범위 밖).
- 에이전트 서버(process-gpt-deepagents)는 고치지 않는다. 한도 값과 메모리 사용은 보고하고, 오케스트레이터가 따로 맡긴다.
- 운영 k8s · 게이트웨이 설정은 바꾸지 않는다. 설치판 nginx 설정은 이 저장소에 있으므로 고친다(결정 2).
- 데스크톱 앱의 새 판을 내지 않는다. 데스크톱 코드는 고치지만, 사람들의 PC에서는 다음 판이 나와야 바뀐다(결정 3).

## Decisions

### 1. 스킬의 크기 한도 = 한 번의 폴더 올리기 한도(파일 20,000개 · 200 MB · 파일 하나 50 MB) — 모든 길에 같은 값 (위임 판단)

proposal의 위임 판단은 「「한도 없음」은 「스킬만의 한도 없음」으로 읽는다」였다. 그래서 스킬에는 폴더 올리기 규칙의 설정값(`secret-shapes.json`의 `headMaxFiles` · `pushMaxBytes` · `largeFileBytes`)만 적용한다. 이 값은 화면 · 서버 · 데스크톱 앱이 이미 함께 읽는 값이다. 새 설정이나 숫자를 만들지 않는다.

같은 값을 쓰는 길은 다음과 같다: 폴더 띠 · 폴더 메뉴의 「스킬로 등록」, 「＋ 스킬 추가」(폴더 · ZIP), 올리기 미리 보기, 원래 폴더가 바뀌어 만드는 개선 후보, 내 PC 에이전트의 스킬 제안. 한도를 넘으면 화면은 「한 번에 올릴 수 있는 한도(파일 20,000개 · 200 MB)를 넘어 스킬로 등록할 수 없어요」라고 알리고, 서버는 413(`too_many` · `too_big`)으로 거절한다. 문구의 숫자는 설정값에서 만든다.

예외는 하나다(검증 A1-2). 내 PC 제안에서 이전 버전 서버나 이전 버전 데스크톱 앱이 끼면, 그 앱이 지키는 이전 한도(300개 · 8 MB)가 남는다. 이 한도는 Lite가 새로 두는 것이 아니라 이미 나가 있는 앱의 동작이다. 새 서버와 새 앱이 만나면 사라진다(결정 3).

고르지 않은 안:
- (가) 한도를 아예 두지 않는다 — 스킬 하나를 등록하는 동안 그 파일을 서버 메모리와 임시 디스크에서 다룬다. 끝이 없으면 한 사람이 서버를 멈출 수 있다. 「폴더 올리기의 전체 한도(운영 디스크 보호)는 남긴다」는 위임 판단과도 다르다.
- (나) 원천 폴더마다 그 폴더의 한도를 쓴다(GitHub에서 온 폴더는 2 GB) — 2 GB를 한 요청 안에서 메모리로 읽게 된다. 회사 공유는 에이전트 서버의 100 MB에 어차피 걸린다. 길마다 한도가 달라 사람에게 설명하기도 어렵다.
- (다) 스킬 전용 설정(`PRO_SKILL_MAX_MB` 같은 것)을 새로 둔다 — 스킬만의 한도가 다시 생긴다. 사용자의 말과 반대다.

### 2. 화면의 스킬 등록은 지금처럼 한 요청으로 — 그 요청의 한도를 한 번 올리기 한도로 올리고, 앞단 nginx에 그 길만 200 MB를 연다 (위임 판단)

화면(폴더 고르기 · ZIP · 새 폴더로 놓은 스킬)은 고른 스킬 하나의 파일을 묶음 하나(폴더 올리기와 같은 이진 형식)로 보낸다. 서버는 받으면서 개수 · 크기를 세다가, 한도를 넘는 순간 413으로 끊는다. 나머지는 읽지 않는다.

한 요청 200 MB의 근거(검증 B2-3): BFF에는 이미 한 요청에 200 MB를 받는 길이 있다. 폴더 화면의 파일 하나 올리기(`POST /api/folders/:slug/files`, 본문 한도 200 MB)다. 다만 그 길도 앞단 nginx(`/api/` 100 MB)에서 100 MB로 잘려 왔다. 즉 「BFF가 200 MB 한 요청을 받는다」는 있던 일이고, 「앞단이 200 MB를 통과시킨다」는 이번에 새로 여는 일이다. 그래서 스킬 등록 경로 둘(화면의 등록, 내 PC 제안)에만 `client_max_body_size 200m`을 준다(`/api/local-git/`처럼). 다른 `/api/` 길은 그대로 둔다.

**처리 중 표는 폴더 올리기와 하나를 쓴다(검증 B1-3).** 화면의 스킬 등록(`/folders/skills/import`)과 폴더에서의 등록(띠 · 메뉴 — 서버의 폴더 저장소에서 파일을 읽어 메모리에 올린다)은 폴더 올리기 묶음(`/folders/:slug/files/batch`)의 사람별 표를 함께 쓴다. 한 사람이 한 앱 서버에서 동시에 보낼 수 있는 무거운 요청은 모두 합쳐 둘이다(지금 값 그대로). 넘으면 본문을 읽기 전에 429(`busy`)를 돌려준다. 그래서 한 사람의 동시 메모리는 한 곳에서 제한된다.

**두 번째 요청은 화면이 차례를 기다린다(검증 A4-3).** 폴더 올리기 화면은 429를 받으면 잠시 기다렸다 다시 보낸다(`uploadBatch`). 스킬 등록도 같은 방식으로 기다렸다 다시 보낸다. 그래서 사람에게는 실패로 보이지 않고, 앞 등록이 끝난 뒤 이어서 된다. 정해진 횟수만큼 기다려도 자리가 나지 않으면 「올리는 중인 것이 있어요 — 끝난 뒤에 다시 해 주세요」를 보여 준다. 서버에 새 줄(대기열)은 만들지 않는다.

**앞단이 연결을 끊으면(검증 A2-2).** 앞단 nginx · 게이트웨이가 본문이 크다고 응답 없이 연결을 끊으면, 화면은 「서버가 이 요청을 받지 않고 연결을 끊었어요 — 한 번에 올릴 수 있는 한도(…)를 넘었는지 확인해 주세요」를 보여 준다(지금 문구에서 「300개 · 8 MB」만 뺀다).

고르지 않은 안:
- (가) 여러 요청으로 나눠 서버 임시 자리에 모은 뒤 등록한다(폴더 올리기처럼 50 MB씩) — 운영 앞단에서 이미 지나가는 크기만 쓴다는 장점이 있다. 하지만 요청이 여러 앱 서버로 흩어지면 모을 곳이 공유 저장소여야 한다. 묶음의 수명과 정리, 중간 실패의 처리도 새로 생긴다. 스킬 하나의 크기에 비해 일이 크다.
- (나) 큰 스킬은 먼저 폴더로 올리게 하고, 폴더 띠에서 등록하게 안내한다 — 「＋ 스킬 추가」만 따로 작은 한도가 남는다. 스킬만의 한도를 없앤다는 요구와 다르다.

### 3. 내 PC 에이전트의 제안도 같은 한도 — 운반을 JSON(base64)에서 폴더 올리기와 같은 이진 묶음으로, 서버가 「묶음으로 받음」을 알릴 때만 (위임 판단)

지금 데스크톱 앱은 스킬 파일을 base64로 바꿔 JSON 본문 하나(16 MB까지)로 보낸다. 200 MB를 같은 방식으로 받으려면 본문이 약 270 MB가 된다. 서버는 그것을 글자열과 객체로 한 번 더 만들어야 하므로, 요청 하나에 1 GB 가까운 메모리를 쓴다. 그래서 운반을 바꾼다.

- 서버는 채팅 실행의 도구 정보(`tools`)에 「스킬 파일을 묶음으로 받는다」(`skillBatch: true`)를 넣는다. 그 실행의 제안 경로는 이진 묶음(`application/x-pgl-batch`)을 폴더 올리기 한도로 받으면서 확인한다. 같은 경로가 JSON(16 MB)도 계속 받는다.
- 새 데스크톱 앱은 `skillBatch`가 있는 실행에서만 묶음으로 보낸다. 이때 한도는 챔피언 폴더 검사(`scan`)가 이미 세는 한 번 올리기 한도다. `skillBatch`가 없는 서버(이전 버전)에는 지금처럼 JSON으로 보내고, 이전 한도(300개 · 8 MB)를 지킨다. 이전 앱 + 새 서버는 지금 그대로 JSON이다.
- 한 사람의 제안은 지금처럼 차례대로 처리한다(서버의 사람별 줄 — 검증 A4-3). 429로 바꾸지 않는다. 대신 그 줄에서 기다리는 본문까지 결정 7의 사람별 총량에 넣어, 줄이 메모리를 끝없이 붙잡지 못하게 한다.
- 그 밖의 검사(경로 · 비밀 · 열쇠 · git 제어 파일 · `SKILL.md` · 이름 · 실행 설정)는 바뀌지 않는다.
- **묶음 형식은 하나, 인코더는 둘(검증 B1-4).** 형식(`PGLB1`)은 서버의 읽는 쪽(`batchBody.readBatch`)이 정한다. 화면은 이미 인코더(`src/folderDrop.js batchBody`, 브라우저 Blob)를 가지고 있다. 데스크톱 앱은 묶어 낸 앱 안에서 돌기 때문에 화면이나 서버 모듈을 불러 쓸 수 없다. 그래서 데스크톱에 Node Buffer로 쓰는 짧은 인코더를 하나 둔다. 둘이 어긋나지 않도록, 서버 시험 하나가 화면 인코더와 데스크톱 인코더로 같은 파일을 묶은 뒤 서버의 읽는 쪽으로 읽어 같은 결과가 나오는지 확인한다(형식 시험).

고르지 않은 안:
- (가) JSON 본문 한도만 270 MB로 올린다 — 위의 메모리 문제가 있다.
- (나) 이 길에만 이전 한도를 남기고, 큰 스킬은 「폴더로 올리기」(`lite_propose_folder`) → 폴더 띠로 등록하게 안내한다 — 할 수는 있다. 하지만 같은 스킬이 채팅으로는 안 되고 폴더로는 되는 상황이 다시 생긴다. 사용자가 불편해한 바로 그 모양이다.

### 4. 회사 공유와 실행 사본 — Lite는 ZIP을 파일에서 바로 보내고, 에이전트 서버가 크기 때문에 거절하면 까닭을 알린다 (조사로 정함)

- 비공개 사본(`/workspace/.pro-skills/…`)은 스킬 폴더 main을 그대로 푼다. 크기 한도가 없다. 바꾸지 않는다.
- 회사 공유는 지금처럼 ZIP을 만들어 `POST /skills/upload`로 보낸다. 다만 ZIP을 메모리에 다 올리지 않고 파일에서 바로 보낸다(Node의 파일 Blob). 그러면 200 MB 스킬을 공유해도 BFF의 메모리가 ZIP 크기만큼 늘지 않는다.
- 에이전트 서버가 413을 돌려주면 공유만 실패한다. 이것은 기존 요구의 「회사 공유가 실패한다」(FSK-I-09)의 한 경우이고, 그 「실패 이유」를 크기로 알려 주는 것이다(검증 A1-3). 스킬은 「내 스킬」(비공개)로 남는다. 응답 `shareError`에는 「에이전트 서버가 받는 스킬 크기를 넘어 회사에 공유하지 못했어요(압축해서 N MB) — 스킬은 내 스킬로 남아 있어요. 에이전트 서버의 한도가 늘면 스킬 폴더에서 다시 공유할 수 있어요」를 담는다. 「다시 공유」를 「한도가 늘면」으로 묶은 까닭은, 같은 크기를 그대로 다시 보내면 또 실패하기 때문이다. N은 Lite가 보낸 ZIP의 크기다. 에이전트 서버의 글은 해석하지 않는다(상태 코드만 본다). 화면(미리 보기 · 띠 · 내 PC 제안 카드)은 이 `shareError`를 등록 결과 옆에 보여 준다.
- 실행은 고칠 것이 없다. 에이전트 서버는 설치본을 샌드박스에 읽기 전용으로 붙여 읽고, 실행마다 복사하지 않는다(그곳 `docker_sandbox._skill_volumes`). 그러니 「실행 사본에 큰 자산을 넣지 않고 폴더에서 읽게」는 이미 그렇게 되어 있다.
- **에이전트 서버 쪽(보고만 함):** `SKILL_UPLOAD_MAX_MB` 기본값이 100이다. 압축이 잘 안 되는 글꼴 · 그림이 100 MB를 넘는 스킬은 회사에 공유되지 않는다. 그쪽 `upload_skill`은 받은 ZIP을 메모리에 다 읽는다. 값을 Lite의 한도(200 MB)에 맞추거나 받는 방식을 바꾸는 일은 오케스트레이터가 따로 맡긴다.

고르지 않은 안:
- (가) 공유할 때 큰 자산을 빼고 설치하고, 실행은 Lite 폴더에서 읽게 한다 — 실행 공간이 Lite의 폴더 저장소에 닿아야 하고, 에이전트 서버도 바뀌어야 한다. 「스킬 저장 방식을 바꾸는 큰 작업」이라 범위 밖이다.
- (나) 에이전트 서버 한도를 Lite가 미리 묻거나 미리 막는다 — 그 값을 알려 주는 API가 없다. 미리 막으면 에이전트 서버의 한도를 올려도 Lite가 계속 막는다.

### 5. 「＋ 스킬 추가」는 한 부품으로 떼어 세 자리에서 쓴다 — 폴더 탭에서 고른 스킬도 스킬 폴더 하나가 된다 (위임 판단)

「설정 › 스킬」의 단추 · 메뉴 · 숨은 파일 고르기 · 미리 보기(스킬 모드) 묶음을 부품 하나로 뗀다. 그 부품을 세 자리에서 쓴다.
- 설정 › 스킬: 지금과 같다(등록 뒤 목록을 새로 읽는다).
- 폴더 목록: 머리줄 「새 폴더」 옆 「＋ 스킬 추가」(폴더 · 스킬 탭 모두). 등록하면 그 스킬 폴더를 연다(폴더 목록에 스킬 폴더를 놓았을 때와 같다).
- 폴더 화면: 「올리기 ▾」 메뉴에 「스킬 추가」. 누르면 같은 메뉴 안에서 세 가지(폴더 고르기 · ZIP 고르기 · 채팅으로 만들기)로 바뀐다. 등록하면 그 스킬 폴더를 연다.

폴더 화면에서 고른 스킬을 그 폴더에 넣지 않는 까닭: 「＋ 스킬 추가」의 약속은 「스킬만 올라가고 일반 폴더는 생기지 않는다」(F-FSK-06)이다. 지금 폴더에 파일로도 두려면 이미 「올리기 › 폴더 올리기」 + 미리 보기의 「스킬로 등록」이 있다. 두 길이 같은 이름으로 다른 일을 하지 않게 한다.

고르지 않은 안:
- (가) 폴더 화면의 「스킬 추가」는 고른 스킬을 그 폴더에 올리고 거기서 등록한다 — 「폴더 올리기」와 같은 일이 된다. 메뉴에 같은 일을 하는 항목이 둘 생긴다.
- (나) 폴더 탭에는 「설정 › 스킬」로 가는 링크만 둔다 — 화면을 한 번 더 옮겨야 한다. 사용자가 찾지 못했던 자리를 그대로 남긴다.

### 6. ZIP을 화면에서 여는 한도도 올리기 한도로 — 압축률 검사(폭탄)는 그대로 (조사로 정함)

화면에서 여는 ZIP의 한도도 한 번 올리기 한도로 바꾼다. 지금은 2,000개 · 풀어서 50 MB · 항목 50 MB · ZIP 100 MB다. 바꾼 뒤에는 20,000개 · 풀어서 200 MB · 항목 50 MB · ZIP 400 MB다(ZIP 파일 한도는 지금처럼 「풀어서 한도의 두 배」). 압축률 200배 검사 · 경로 탈출 · 크기 속임 · 잠긴 항목은 안전 검사이므로 그대로 둔다. 휴대폰 브라우저가 큰 ZIP을 열다 메모리가 모자라면(파일 읽기가 실패하면) 「ZIP 을 열지 못했어요 — 이 기기에서 열기에는 너무 클 수 있어요. 컴퓨터에서 열거나 폴더로 올려 주세요」로 끝난다(검증 A2-3). 서버에는 아무것도 가지 않는다.

### 7. 기다리는 스킬 제안은 한 사람에 모두 합쳐 한 번 올리기 한도(200 MB)까지 — 넘으면 413 `pending_too_big` (위임 판단, 검증 고칠 것 1)

내 PC 제안은 「등록」 전까지 서버 임시 공간(폴더 뿌리 아래 `.pc-proposals/<id>`)에 최대 한 시간 머문다. 한 사람에게 기다리는 제안이 10개까지 있을 수 있으므로, 한도가 200 MB가 되면 한 사람이 2 GB를 쌓을 수 있었다. 그래서 크기 총량에도 상한을 둔다.

- 총량에 넣는 것: 그 사람의 스킬 제안 가운데 아직 끝나지 않은 것(기다림 · 누름 처리 중)의 파일 크기(DB의 제안 행에 적힌 크기 — 앱 서버가 여러 대여도 같다), 그리고 이 앱 서버가 그 사람에게서 지금 받고 있거나 줄에서 기다리는 본문의 크기(요청 머리의 `Content-Length`).
- 새 제안이 오면 본문을 읽기 전에 「총량 + 이 본문」을 한도와 견준다. 넘으면 413 `pending_too_big`과 「확인을 기다리는 스킬 제안이 모두 합쳐 200 MB를 넘어요 — 사용자에게 채팅의 카드에서 등록하거나 그만두게 한 뒤 다시 요청해 주세요」를 돌려준다. 데스크톱 앱은 이 글을 그대로 CLI에 전한다. CLI는 사람에게 카드를 먼저 정리해 달라고 말한다.
- 본문의 크기를 미리 알 수 없으면(`Content-Length` 없음), 남은 몫만큼만 받으면서 세고 넘으면 그 자리에서 끊는다(묶음 읽기의 크기 한도를 남은 몫으로 준다).
- 기존 개수 상한(기다리는 제안 10개, 429 `too_many_pending`)은 그대로 둔다.

고르지 않은 안:
- (가) 큰 제안(예: 8 MB 넘음)은 사람당 하나만 기다리게 한다 — 기준 크기가 다시 스킬만의 숫자가 된다.
- (나) 제안 파일을 임시 공간에 두지 않고 「등록」 때 PC에서 다시 받는다 — PC가 그때 켜져 있어야 하고, 카드가 보여 준 것과 받은 것이 같은지 다시 확인해야 한다. 범위가 커진다.

## 그림

### 구조

```mermaid
classDiagram
  class SecretsLimits {
    <<secrets.js · secret-shapes.json>>
    BATCH.uploadFiles 20000
    BATCH.uploadBytes 200MB
    LIMITS.largeFileBytes 50MB
    skillLimits() files·bytes·fileBytes
    pageRules().limits
  }
  class PcTools {
    <<localAgents/pcTools.js>>
    checkSkillFiles(list) 개수·크기=skillLimits · 경로·비밀·열쇠
    proposeSkill(ctx, body | batch) 사람별 줄(oneAtATime)
    pendingRoom(ctx, contentLength) 413 pending_too_big
    forRun(job, link) tools.skillBatch
  }
  class SkillOffer {
    <<folders/skillOffer.js>>
    withLimits(skills) too_big=skillLimits
    filesUnder(folder, dir)
    importSkill(user, files)
    registerFrom(folder, user, dir)
    createSkill() → saveDraftPrivate · share
  }
  class Skills {
    <<folders/skills.js>>
    saveDraftPrivate · materialize(.pro-skills)
    share(folder) zip → openAsBlob → POST /skills/upload
    shareError 413 → 크기 안내
  }
  class FoldersRoute {
    <<routes/folders.js>>
    sending · sendingOf 사람별 표(폴더 묶음과 함께, 둘)
    POST /folders/skills/import readBatch(skillLimits) · busy 429
    POST /folders/:slug/skill-offer/register busy 429
  }
  class PcProposalsRoute {
    <<routes/pcProposals.js>>
    POST /api/local-agents/tools/skills/propose JSON 16MB | x-pgl-batch(skillLimits) · pending_too_big 413
  }
  class Desktop {
    <<desktop runner/tools.js>>
    packSkill(dir) scan 한도 too_big·too_many
    batchOf(files, meta) PGLB1 인코더(형식 시험)
    proposeSkill(run) skillBatch ? batch : JSON(300·8MB)
  }
  class Page {
    <<src>>
    SkillAdd.vue (설정·폴더 목록·폴더 화면)
    skillFind.skillsIn(up, limits)
    skillZip.readZip(file, zipLimits(rules))
    FolderDropSheet skill 모드 · shareError
  }
  class Deepagents {
    <<process-gpt-deepagents (읽기만)>>
    POST /skills/upload SKILL_UPLOAD_MAX_MB=100
    sandbox /skills/<tenant> ro 마운트
  }
  FoldersRoute --> SkillOffer
  PcProposalsRoute --> PcTools
  SkillOffer --> PcTools : checkSkillFiles
  PcTools --> SecretsLimits
  SkillOffer --> SecretsLimits
  FoldersRoute --> SecretsLimits
  SkillOffer --> Skills
  Skills --> Deepagents
  Page --> FoldersRoute
  Desktop --> PcProposalsRoute
  Page --> SecretsLimits : GET /folders/upload-rules
```

### 흐름 — 폴더 띠로 14 MB 스킬을 등록하고 회사에 공유한다

```mermaid
sequenceDiagram
  actor P as 윤가람
  participant UI as 폴더 화면(띠)
  participant R as routes/folders.js
  participant O as skillOffer
  participant C as pcTools.checkSkillFiles
  participant K as skills.js
  participant D as deepagents /skills/upload
  P->>UI: 폴더 열기
  UI->>R: GET /folders/:slug/skill-offer
  R->>O: offerView → withLimits(skillLimits)
  O-->>UI: 파일 25개 · 14.0 MB · problem 없음
  P->>UI: 체크 · 회사에 공유 · 두 번째 확인 · 등록
  UI->>R: POST …/skill-offer/register {dir, share, companyOk}
  R->>R: busy? (이 사람 처리 중이면 429)
  R->>O: registerFrom
  O->>O: filesUnder (개수·크기 ≤ 한 번 올리기 한도)
  O->>C: 경로·비밀·열쇠·git 제어 파일
  O->>K: saveDraftPrivate → 스킬 폴더 · .pro-skills 사본
  O->>K: share
  K->>K: git archive → zip(임시 파일)
  K->>D: POST /skills/upload (파일 Blob)
  D-->>K: 201
  K->>K: materialize(설치본)
  O-->>UI: {slug, visibility: tenant}
```

### 흐름 — 실패와 다른 길

```mermaid
sequenceDiagram
  actor P as 사람
  participant UI as 화면 · 데스크톱
  participant R as BFF
  participant K as skills.js
  participant D as deepagents
  alt 한 번 올리기 한도를 넘는 스킬(화면)
    UI-->>P: 「한 번에 올릴 수 있는 한도(…)를 넘어 스킬로 등록할 수 없어요」 · 체크 불가
  else 한도를 넘는 묶음이 서버로 옴(다른 주체)
    UI->>R: POST /folders/skills/import (묶음)
    R-->>UI: 413 too_big · too_many (받는 중에 끊고 나머지는 읽지 않음)
  else 같은 사람의 무거운 요청이 이미 둘(화면)
    UI->>R: 세 번째 등록
    R-->>UI: 429 busy (본문을 읽기 전)
    UI->>UI: 잠시 기다렸다 다시 보냄(uploadBatch 와 같음)
  else 기다리는 내 PC 제안이 모두 합쳐 200 MB를 넘음
    UI->>R: POST …/skills/propose (Content-Length)
    R-->>UI: 413 pending_too_big (본문을 읽기 전) → CLI 「카드를 먼저 정리해 달라」
  else 앞단이 본문을 끊음
    UI-->>P: 「서버가 이 요청을 받지 않고 연결을 끊었어요 — 한 번에 올릴 수 있는 한도(…)를 넘었는지…」
  else 에이전트 서버가 크기 때문에 거절
    K->>D: POST /skills/upload
    D-->>K: 413
    K-->>R: 공유 실패(비공개로 남김)
    R-->>UI: {visibility: private, shareError: 「에이전트 서버가 받는 스킬 크기를 넘어…(압축해서 N MB)…」}
  else 데스크톱 + 이전 서버(skillBatch 없음)
    UI->>R: JSON(base64) · 앱이 300개 · 8 MB로 자름
  else 이전 데스크톱 + 새 서버
    UI->>R: JSON(16 MB 본문) · 서버는 스킬만의 한도 없이 확인
  end
```

### 배포

새 서비스 · 파드 · 작업자는 없다. 바뀌는 환경 설정은 Lite 앞단 nginx(`install/docker/nginx.conf`, 운영 Lite 이미지도 같은 파일)의 두 경로뿐이다.

```mermaid
flowchart LR
  subgraph Client[사람의 기기]
    B[브라우저 · 휴대폰]
    DT[데스크톱 앱 runner]
  end
  subgraph LitePod[Lite 파드]
    N[nginx<br/>/api/ 100m<br/>/api/folders/skills/import 200m 새로<br/>/api/local-agents/tools/skills/propose 200m 새로<br/>/api/local-git/ 200m]
    S[BFF server]
    V[(폴더 저장소 · 작업 공간<br/>.pro-skills)]
  end
  subgraph DA[deepagents 파드]
    U[POST /skills/upload<br/>SKILL_UPLOAD_MAX_MB=100]
    SK[(skills/&lt;회사&gt;)]
    SB[샌드박스 /skills/&lt;회사&gt; ro]
  end
  B --> N --> S
  DT --> N
  S --> V
  S -- ZIP(파일 Blob) --> U --> SK --> SB
```

### API(바뀌는 것만)

| 경로 | 바뀌는 것 |
|---|---|
| `POST /api/folders/skills/import` | 본문 한도를 300개 · 8 MB에서 한 번 올리기 한도로 바꾼다. 폴더 올리기 묶음과 같은 사람별 표가 차 있으면 본문을 읽기 전에 429 `busy`(화면은 기다렸다 다시 보냄). 응답 `shareError`에 크기 안내 |
| `POST /api/folders/:slug/skill-offer/register` | 개수 · 크기 한도를 한 번 올리기 한도로 바꾼다. 429 `busy`. `shareError` 같음 |
| `GET /api/folders/:slug/skill-offer` | `too_big`의 기준을 한 번 올리기 한도로 바꾼다 |
| `POST /api/local-agents/tools/skills/propose` | `Content-Type: application/x-pgl-batch`(meta: name · description · scope · source · summary)를 받는다. JSON(16 MB)도 그대로 받는다. 개수 · 크기는 한 번 올리기 한도. 기다리는 제안 총량을 넘으면 본문을 읽기 전에 413 `pending_too_big`. 한 사람의 제안은 지금처럼 차례대로 |
| 채팅 실행의 `tools` | `skillBatch: true`를 더한다 |

### 검토 대상(구현 위치)

서버: `server/lib/folders/secrets.js`(한도 하나로) · `server/lib/localAgents/pcTools.js` · `server/lib/folders/skillOffer.js` · `server/lib/folders/skills.js`(share) · `server/routes/folders.js` · `server/routes/pcProposals.js` · `install/docker/nginx.conf`. 화면: `src/components/SkillAdd.vue`(새 부품) · `SkillList.vue` · `folders/FolderList.vue` · `folders/FolderDetail.vue` · `folders/FolderDropSheet.vue` · `folders/SkillOfferPanel.vue` · `src/skillFind.js` · `src/skillZip.js` · `src/foldersApi.js`. 데스크톱: `desktop/src/runner/tools.js` · `runner.js`.

## 여러 사용자 · 여러 서버 환경

- **상태를 두는 곳.** 한도는 설정 파일의 값이다. 화면 · 폴더에서의 등록 중인 파일은 그 요청의 메모리와 요청마다 만드는 임시 폴더에만 있고, 끝나면(실패해도) 지운다. 스킬 폴더 · 공개 범위 · 질문 상태는 지금처럼 DB와 폴더 저장소에 있다.
- **내 PC 제안의 임시 공간은 상태다(검증 고칠 것 1).** 제안 파일은 폴더 저장소 뿌리 아래 `<회사>/.pc-proposals/<제안 id>/`에 「등록」 · 「그만두기」 · 만료(한 시간) · 실패 때까지 남는다. 제안 행(DB)이 그 크기를 가진다. 서버의 정기 정리(10분마다, `PRO_BACKGROUND=0`이면 다음에 읽을 때)가 끝난 제안과 행이 없는 파일을 지운다(지금 그대로). 한 사람에게 쌓이는 양은 결정 7의 총량(200 MB)과 개수(10개)로 막는다. 회사 전체의 양은 「사람 수 × 200 MB」까지다.
- **상한.** 한 요청이 메모리에 올리는 파일은 한 번 올리기 한도(200 MB)까지다. 화면 · 폴더에서의 스킬 등록은 폴더 올리기 묶음과 같은 사람별 표를 쓴다. 한 사람이 한 앱 서버에서 동시에 보내는 무거운 요청은 모두 합쳐 둘이다(429 `busy`, 화면은 기다렸다 다시 보냄). 내 PC 제안은 사람별 줄로 차례대로 처리하고, 줄에서 기다리는 본문까지 결정 7의 총량에 넣는다. 회사 · 전체 상한은 따로 두지 않는다. 폴더 올리기(200 MB 요청)도 같은 수준이다. 회사별 동시 등록 상한(Redis나 DB에 두는 것)은 후속 작업 「skill-upload-company-cap」으로 남긴다(검증 A3-2).
- **앱 서버가 여러 대일 때.** 「처리 중」 표와 받는 중인 본문의 크기는 서버마다 있다. 한 사람이 두 서버에 동시에 보내면 둘 다 받아질 수 있다. 기다리는 제안의 크기는 DB에서 세므로 서버가 여러 대여도 같다. 같은 이름은 DB의 유일 키가 막는다(먼저 끝난 쪽만 등록, folder-as-skill 결정 10). 그래서 결과가 틀리지는 않는다. 메모리 상한만 서버 수만큼 느슨해진다.
- **무거운 일을 요청 안에서 한다.** 스킬 하나의 커밋 · ZIP · 에이전트 서버로 보내기를 요청 안에서 한다. 모두 디스크 · 네트워크 일이고, 사람마다 붙는 자원(브라우저 · CLI)이 아니다. 200 MB 등록에 걸리는 시간을 시험에서 재어 record.md에 남긴다. 이 시간이 앞단 시간 한도(nginx `proxy_read_timeout` 3600 s)에 가까워지면, 공유를 작업 파드로 옮기는 일을 후속으로 한다.
- **파드 장애.** 요청 도중 서버가 죽으면 그 등록은 끝나지 않는다. 확보했던 이름은 지금처럼 정리된다(스킬 폴더 없이 남은 공개 범위 행은 다음 등록 때 지움 — folder-as-skill). 임시 폴더는 OS 임시 폴더라 파드와 함께 사라진다.

## Risks / Trade-offs

- **운영 앞단(게이트웨이 · 인그레스)의 본문 한도를 이 저장소에서 확인할 수 없다.** 운영 Lite의 nginx는 이 저장소의 설정을 쓰므로 고친다. 그 앞의 게이트웨이(process-gpt-vue3)와 인그레스의 한도는 모른다. 폴더 올리기 묶음(50 MB)은 운영에서 지나가므로, 적어도 50 MB는 받는다. 50 MB를 넘는 한 요청이 운영에서 지나가는지는 Accept 때 확인 항목으로 묻는다. 막히면 화면은 결정 2의 「서버가 이 요청을 받지 않고 연결을 끊었어요 — …」로 알린다.
- **에이전트 서버 100 MB.** 압축해서 100 MB를 넘는 스킬은 회사 공유가 실패한다. 비공개로는 쓸 수 있고, 까닭은 화면에 나온다(결정 4). 에이전트 서버의 한도를 올리는 일은 그쪽 저장소에서 한다.
- **데스크톱 앱 판.** PC 쪽 한도는 새 데스크톱 판이 나와야 풀린다. 그 전에는 이전 앱이 8 MB로 자른다.
- **휴대폰에서 큰 ZIP.** 200 MB ZIP을 휴대폰 브라우저에서 풀면 메모리가 모자랄 수 있다. 실패하면 서버로 아무것도 가지 않고 그 자리에서 알린다.
- **한 요청 200 MB의 메모리.** 동시에 여러 사람이 큰 스킬을 보내면 BFF 메모리가 그만큼 늘어난다. 폴더 화면의 파일 하나 올리기(200 MB)도 같은 위험이 있다. 커지면 회사별 동시 등록 수 상한(DB나 Redis에 두는 것)을 후속 작업 「skill-upload-company-cap」으로 둔다.

## 결과

(구현 뒤 적는다 — 시험 숫자, 200 MB 등록 시간, 대역 에이전트 서버로 본 공유 · 사본, 화면 사진.)

## 결정 기록에 옮길 문장

- D-1210-NN(위임 판단): 스킬 등록에는 스킬만의 크기 한도를 두지 않는다. 한 번의 폴더 올리기 한도(파일 20,000개 · 200 MB · 파일 하나 50 MB, 설정값)만 모든 길에 쓴다.
- D-1210-NN(위임 판단): 화면의 스킬 등록은 한 요청(200 MB까지)으로 하고, 앞단 nginx에서 스킬 등록 두 경로만 200 MB를 연다. 화면 · 폴더에서의 등록은 폴더 올리기 묶음과 같은 사람별 표(둘)를 쓰고, 화면은 429면 기다렸다 다시 보낸다.
- D-1210-NN(위임 판단, 검증 고칠 것 1): 기다리는 내 PC 스킬 제안은 한 사람에 모두 합쳐 200 MB까지(받는 중 · 줄 포함), 넘으면 413 `pending_too_big`.
- D-1210-NN(위임 판단): 내 PC 에이전트의 스킬 제안은 서버가 `skillBatch`를 알릴 때 이진 묶음으로 보내고 같은 한도를 쓴다. 이전 서버에는 JSON과 이전 한도를 쓴다.
- D-1210-NN(조사): 회사 공유는 ZIP을 파일에서 보내고, 에이전트 서버의 413은 「내 스킬로는 등록됐어요」와 함께 알린다. 에이전트 서버의 `SKILL_UPLOAD_MAX_MB`(100)는 보고한다.
- D-1210-NN(위임 판단): 「＋ 스킬 추가」를 폴더 목록 · 폴더 화면 「올리기 ▾」에도 둔다. 폴더 화면에서 고른 스킬도 스킬 폴더 하나가 된다.
