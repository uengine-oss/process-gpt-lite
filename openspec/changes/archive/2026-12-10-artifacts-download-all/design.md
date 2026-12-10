# ADR: 산출물 「모두 내려받기」는 화면이 보여 준 카드 목록을 서버가 파일마다 다시 확인해, 「따로 남긴 파일」 zip 과 같은 스트림 · 한도로 만든다

- 상태: 제안 · 2026-12-10
- 결정 기록: 별도 기록 없음. 채팅으로 받은 요청이라 계획 검토를 거치지 않으며, 아래 결정은 모두 구현자의 위임 판단이다(브리프의 지시 — 기존 zip 계승 · 같은 한도 · 권한은 서버 확인 — 를 따름).
- 스펙: `openspec/specs/chat-artifacts` 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」(추가), 「파일 공유는 파일 메뉴에 있다」 · 「프로젝트 방의 더미에는 계획도 있다」 · 「프로젝트의 산출물은 폴더로 본다」 · 「폴더 메뉴에서 팀원에게 폴더 링크를 보낸다」 · 「한 턴의 많은 파일은 카드 하나」(메뉴 · 머리 줄 수정). `openspec/specs/messenger-drop-folder` 「채팅의 파일 카드는 정리 제안을 카드의 메뉴에 두고, 카드에는 점만 보인다」(메뉴 항목 수정)
- 설계 노트: 이 문서
- 작업 보드: change `artifacts-download-all`

## Context

**2026-12-10 10:18** 휴대폰 녹화(안드로이드 Chrome): 프로젝트 화면의 산출물 상자 「이 프로젝트의 산출물 59개 · 모두 공유」. 폴더 산출물(파일 48개)과 낱개 파일이 섞여 있고, 파일을 길게 누르면 「열기 · 언급하기 · 팀원에게 공유」만 나온다. 말: 「전체를 zip으로 다운로드 받는 기능이 필요해요 … 전체를 통으로 누르면 길게 눌렀을 때도 다운받기도 해야 해요 … 모두 공유 옆에 다운로드 받기」.

코드로 확인한 것:

- **이미 있는 zip 만들기**: 작업본의 「따로 남긴 파일」 내려받기(`server/lib/folders/seats.js` keptZip, 경로 `GET /api/folders/:slug/variations/:vid/kept/:id`). jszip 스트림(`generateNodeStream`, `streamFiles`)으로 메모리에 통째로 만들지 않고, 파일은 zip 이 그 차례에 왔을 때만 연다. 한도는 `PRO_KEPT_ZIP_MAX_MB`(200) · `PRO_KEPT_FILE_MAX_MB`(100) · `PRO_KEPT_ZIP_MAX_FILES`(2만), 서버 하나에서 동시에 `PRO_KEPT_ZIPS_AT_ONCE`(2), 넘으면 413 `too-big` · 409 `busy`. 화면은 `?check=1` 로 먼저 묻고 `?token=` 주소를 `<a download>` 로 누른다. 이 네 설정은 아직 설치 문서에 없다.
- **한글 이름**: jszip 은 ASCII 가 아닌 이름에 UTF-8 이름 표시(일반 목적 비트 11)와 유니코드 경로 추가 필드를 함께 쓴다(라이브러리 `generate/ZipFileWorker.js`). 맥 · 윈도 · 휴대폰의 압축 풀기가 이 표시를 읽는다. 받은 zip 에서 이 비트를 직접 확인하는 시험을 둔다.
- **산출물 목록은 화면이 만든다**: `src/artifactScope.js` artifactItems(같은 경로는 최신 카드 하나, 대화 · 주제로 거르기)와 하위 방 규칙(`scopedItems` — 맡은 폴더의 프로젝트 파일 + 하위 방 파일), 폴더 보기(`src/folderView.js` pathIn · folderTree)가 모두 화면 쪽 순수 함수다. 서버 이미지에는 `src/` 가 없다(`install/docker/pgpt.Dockerfile`).
- **파일 하나를 열 때의 확인**: `server/lib/fileCards.js` cardFor(방 주인, 비공개 카드의 그 사람, 프로젝트 파일이면 프로젝트 참여자) → openFileCard(프로젝트 폴더 파일은 지금 그 경로의 내용을 저장소에 게시해 주소를 줌, 비공개 카드는 서명 주소, 작업 공간에만 있으면 게시). zip-as-folder(`server/lib/zipFolder.js` sourceOf)도 이 확인을 그대로 쓴다.
- **파일 하나 내려받기**: `src/download.js` saveFile + `src/downloadPlan.js`(스펙 `file-download`) — 페이지가 이미 가진 주소에서 받아 메모리에서 `<a download>` 로 저장(안드로이드 Chrome · iOS Safari 13+ · 데스크톱 앱 will-download), 300 MB(`BLOB_MAX`)를 넘으면 이 서버의 경로는 주소로 누름.
- **더미 메뉴는 없다**: 접힌 더미(`ArtifactStack.vue` 의 `pile` 단추)는 누르면 펼치고, 컴퓨터에서는 끌면 파일 전체를 끈다. 길게 누르기 · 오른쪽 클릭은 아무것도 하지 않는다(브라우저 기본 메뉴). 파일 · 폴더 · 사람 메뉴는 `holdMenu.js` 의 `v-hold` 로 연다.
- 고치기 전 코드(origin/main aea5e41f)에서 F-ADA-01(상자 머리에 「모두 내려받기」 없음) · 02(더미를 길게 눌러도 메뉴 없음) · 04(폴더 메뉴에 「내려받기」 없음)가 실패한다 — `openspec/specs/chat-artifacts/e2e/results/artifacts-download-all-before.txt`.

## Goals / Non-Goals

**Goals:**
- 산출물 상자 머리 · 더미 메뉴 · 오른쪽 목록에서 그 화면의 산출물 전체를 zip 하나로 받는다. 폴더째 · 경로 유지 · 한글 이름 그대로 · 겹치지 않게.
- 파일 메뉴에 「내려받기」(파일 하나), 폴더 메뉴에 「내려받기」(그 폴더 zip).
- 권한은 서버가 파일마다 「열기」와 같게 확인한다. 한도 · 동시 수는 기존 zip 과 같은 설정을 함께 쓴다.
- 휴대폰(안드로이드 Chrome · iOS Safari) · PC · 데스크톱 앱에서 새 창이 아니라 파일로 저장된다.

**Non-Goals:**
- 공유 폴더(폴더 화면) 전체의 zip 내려받기, 메신저의 받은 파일 묶음 내려받기 — 이번 요청의 화면이 아니다.
- 한도를 넘는 큰 묶음을 나눠 여러 zip 으로 자동 분할하기, 작업 파드에서 zip 을 만들어 저장소에 올리기(아래 「여러 대」의 확장 방법).
- zip 의 비밀번호 · 암호화.

## Decisions

### 1. 범위는 화면이 정하고, 권한은 서버가 카드마다 확인한다

화면은 상자에 보이는 산출물의 카드 id 목록을 보낸다(`POST /api/artifacts/zip {ids, name, under?}`). id 수가 파일 수 한도(`PRO_KEPT_ZIP_MAX_FILES`)를 넘으면 확인하기 전에 413 으로 거절한다. 서버는 「열기」의 확인 `cardFor` 를 여러 id 를 한 번에 받는 꼴(`cardsFor`)로 고쳐 그것 하나로 확인한다 — `cardFor(user, id)` 는 `cardsFor(user, [id])` 의 하나짜리가 되어 권한 규칙은 한 구현뿐이다(카드는 한 번의 질의로 읽고, 프로젝트 참여 확인은 방마다 한 번). 이 확인을 통과하지 못한 카드는 담지 않고 「뺀 수」에도 세지 않는다(하나도 없으면 404). zip 안의 경로는 서버가 카드 내용(프로젝트 폴더 경로, 없으면 작업 폴더 기준의 상대 경로 — 화면의 pathIn 과 같은 규칙)으로 정한다. 요청이 보낸 이름은 zip 파일 이름에만 쓰고 안의 경로에는 쓰지 않는다.

zip 안 경로의 규칙(프로젝트 폴더 경로, 없으면 작업 폴더 기준 상대 경로)은 화면의 `src/folderView.js` pathIn · `src/fileGroups.js` relPath 와 같은 일을 서버에서 한 번 더 한다(위임 판단). 서버 이미지에 `src/` 가 없어 같은 모듈을 쓸 수 없고, 이 규칙은 정규식 네 줄 정도다. 대신 서버 단위 시험이 같은 카드 표를 두 함수(화면의 pathIn 과 서버의 경로 함수)에 넣어 같은 답을 내는지 확인한다 — 한쪽만 바뀌면 시험이 깨진다.

**선택하지 않은 안:** 서버가 방 · 대화 · 주제 · 하위 방 규칙을 다시 계산 — 같은 규칙이 화면과 서버에 두 벌 생기고(서버 이미지에 `src/` 가 없어 공유할 수 없음), 어긋나면 「상자에 보이는 범위」와 zip 이 달라진다. 화면이 경로까지 보내는 안 — 이름을 요청이 정하게 되어 서버의 이름 규칙이 둘이 된다.

### 2. zip 은 「따로 남긴 파일」 zip 을 계승한다 — 같은 스트림 · 같은 셈 · 같은 한도

keptZip 의 스트리밍 부분(늦게 여는 파일 스트림, 동시 수 셈, 그만두면 파일 닫기)을 같은 모듈 안의 공용 함수로 꺼내 두 내려받기가 함께 쓴다. 한도는 같은 네 설정을 읽고, 동시 수는 두 zip 이 함께 센다. 413 · 409 의 모양(`why: too-big | busy`)도 같다. 문구만 산출물에 맞게 다르다(「폴더별로 나눠 내려받거나 큰 파일은 따로 내려받아 주세요」). 사람마다 이 서버에서 한 번에 하나(`why: mine`)를 더한다.

스펙 `variation-seats` 의 「한 서버에서 동시에 만드는 zip은 2개(`PRO_KEPT_ZIPS_AT_ONCE`)까지」는 두 zip 을 함께 세어도 그대로 맞으므로 고치지 않는다(위임 판단 — 「따로 남긴 파일」이 산출물 zip 때문에 409 를 받을 수 있다는 점은 이 문서와 설명서에 적는다).

**선택하지 않은 안:** 새 zip 모듈 · 새 한도 설정 — 같은 일을 두 번 만들고 운영자가 맞출 값이 늘어난다. 한도를 넘는 파일만 빼고 나머지를 담기 — 받은 사람이 빠진 것을 모르고 넘길 수 있고, 브리프가 「지금 폴더 zip 과 같은 안내」를 정했다.

### 3. 파일 내용은 열 때와 같은 곳에서, 게시하지 않고 바로 읽는다

카드 하나를 여는 규칙(`server/lib/fileCards.js` — cardFor 로 확인한 뒤 openFileCard 가 카드 종류마다 내용이 있는 곳을 고름)을 그대로 따르되, 열기가 하는 「저장소에 게시해 주소 만들기」를 하지 않고 그 자리에서 바로 읽는다. 같은 모듈 안에서 「어디에 있나」와 「게시」를 나눠, 열기와 내려받기가 같은 「어디에 있나」를 쓴다.

| 카드 | 열기가 하는 일 | zip 이 읽는 곳 |
|---|---|---|
| 프로젝트 폴더의 파일(`projectFile`) | 그 줄(main · 작업본 가지)의 지금 그 경로를 게시 | 같은 줄의 같은 git 객체를 git 에서 스트림으로 |
| 그 경로에서 사라진 프로젝트 파일 | 카드의 사본(주소 · 작업 공간) | 같은 사본(아래 줄의 규칙) |
| 주소가 있는 카드(이 앱 저장소의 공개 객체 · 편집본) | 그 주소 | 그 저장소 객체를 서비스 키로(크기는 HEAD) |
| 비공개 카드(메일 첨부 등, 그 사람만) | 서명 주소를 새로 만듦 | 비공개 버킷의 그 객체를 서비스 키로 — 서명 주소를 만들지 않음 |
| 사본이 지워지고 폴더에 정리된 카드(`copyGone` · `filing.filed`) | 그 폴더의 그 객체를 게시(그 사람의 폴더 권한) | 같은 권한 확인 뒤 그 폴더의 git 객체를 바로(휴지통의 폴더는 휴지통 규칙 — 예전 구성원만) |
| 작업 공간에만 있는 카드(`path` 만) | 작업 공간 파일을 게시 | 이 서버의 작업 공간 파일, 없으면 방의 저장소(roomStore) 객체 |
| 이 앱 저장소가 아닌 주소 · 사본이 지워진 카드 · 그 밖 | 열지 못함(410 등) | 빼고 수를 알림 |

크기는 보내기 전에 모두 잰다(git 객체 크기 · HEAD · 파일 크기). 이 단계에서 읽을 수 없으면 「뺀 파일」로 세고, 보내기 시작한 뒤의 실패는 zip 전체의 실패다(「따로 남긴 파일」 zip 과 같음 — 빈 파일이나 다른 내용을 넣지 않음).

열기(`openFileCard`)를 `cardSource` 위에 다시 짜 하나로 합치지는 않았다(위임 판단). 열기는 갈래마다 화면에 돌려주는 모양(`fromFolder` · `folder` · `projectGone` · 편집 가능 여부)과 카드에 남기는 기록이 달라, 운영 중인 열기 길을 이번 변경에서 다시 짜는 위험이 더 크다. 대신 갈래가 갈리는 부분은 함수 하나로 함께 쓴다 — 프로젝트 파일의 줄 찾기(`projectFileAt`), 휴지통 폴더의 객체 찾기(`filedBlobFromTrash`), 권한(`cardsFor`/`cardFor`). 나머지 갈래의 순서(프로젝트 파일 → 카드의 주소 → 정리한 폴더 → 사본이 지워진 카드 → 비공개 사본 → 작업 공간)가 같은지는 단위 시험 ADA-I-03 이 같은 카드들을 두 함수에 넣어 같은 저장소 객체를 가리키는지(못 여는 카드는 둘 다 못 여는지) 대조한다. 열기의 갈래를 바꾸는 변경은 이 시험이 함께 바꾸게 한다.

**선택하지 않은 안:** 카드마다 `openFileCard` 그대로 — 프로젝트 파일마다 저장소 사본을 만들고(59개를 받으려고 59개를 올림), 작업 공간 파일은 공개 버킷에 게시되며, 비공개 카드에도 서명 주소가 생기고, 카드의 `folder` 기록 같은 부작용이 생긴다. 스펙의 「내려받기 때문에 사본 · 주소를 새로 만들지 않는다」와도 맞지 않는다.

### 3-1. zip 안의 이름은 기존 이름 함수를 쓴다

경로 조각(폴더 이름 · 파일 이름)마다 서버의 `server/lib/fileNames.js` plainName(NFC · 쓸 수 없는 글자 · `.`/`..`)을 쓰고, 스펙 `file-download` 의 이름 규칙 가운데 plainName 에 없는 것(보이지 않는 서식 문자 `\p{Cf}` · 맨 앞의 점 없애기, UTF-8 240바이트 줄이기 — 화면의 `src/downloadPlan.js` downloadName 과 같은 규칙)을 같은 모듈에 더해 함께 쓴다. 겹치는 이름의 「이름 (2).확장자」는 distinctName 을 쓰고, 대소문자만 다른 이름도 같게 보는 선택지를 distinctName 에 더한다. 파일과 폴더가 부딪치는 경우(파일 `a` 와 폴더 `a/`)만 zip 쪽에서 더 다룬다.

**선택하지 않은 안:** zip 전용 이름 함수 — 같은 일을 하는 두 번째 구현이 되고, file-download 와 규칙이 갈라진다.

### 4. 받기는 POST 한 번, 화면이 받아 파일로 저장한다

화면은 `api(..., {raw: true})` 로 POST 를 보내고, 거절이면 JSON 의 까닭을 보여 준다. 받는 동안 `X-Zip-Bytes`(담은 파일 크기 합)에 대한 받은 양으로 진행(%)을 그리고(압축이 되면 100% 보다 먼저 끝날 수 있어 99% 에서 멈춤), 다 받으면 `file-download` 와 같은 `<a download>` 로 저장한다. zip 한도(200 MB)가 `BLOB_MAX`(300 MB) 안이라 휴대폰에서도 같은 길을 쓴다.

**선택하지 않은 안:** `GET …?token=` 주소를 `<a download>` 로 누르기(「따로 남긴 파일」 방식) — 카드 id 수백 개가 주소에 들어가 프록시의 주소 길이 한도에 걸리고, 짧은 표를 쓰면 여러 대 서버가 함께 볼 저장소(새 테이블)가 필요하다. 서버가 zip 을 저장소에 올리고 서명 주소를 주기 — 저장 공간과 정리 작업이 생기고 두 번 옮긴다.

### 5. 바쁠 때는 화면이 줄을 서고, 같은 사람의 겹친 요청은 바로 거절한다

409 `busy` 면 화면이 「차례를 기다리는 중…」을 보여 주며 3초 간격으로 다시 요청하고 1분이 지나면 까닭을 알린다. 409 `mine`(같은 사람이 이 서버에서 이미 만드는 중)은 기다리지 않는다. 화면은 만드는 동안 같은 단추 · 메뉴 항목의 두 번째 누름을 무시한다.

**선택하지 않은 안:** 서버의 줄(테이블 · Redis) — 요청 하나 안에서 끝나는 일에 상태를 새로 두게 된다. 재시도는 화면이 한다. 그래서 먼저 누른 사람이 먼저 받는다는 보장은 없다(스펙에 적음).

취소 단추는 두지 않는다(위임 판단): 200 MB 안의 묶음은 보통 몇 초에서 수십 초에 끝나고, 페이지를 닫거나 다른 곳으로 가면 연결이 끊겨 서버가 그 zip 을 그만두고 파일을 닫는다(「따로 남긴 파일」 zip 과 같은 동작). 회사(테넌트)별 상한도 따로 두지 않는다(위임 판단): 한 앱 서버는 한 회사의 것이고(`PRO_TENANT_ID`), 서버마다의 동시 수가 곧 그 회사의 상한이다. 여러 회사가 한 서버를 함께 쓰게 되면 동시 수를 회사별로 나눈다.

### 6. 더미에도 메뉴를 준다

접힌 더미에 `v-hold` 를 걸어 길게 누르기 · 오른쪽 클릭 · Shift+F10 으로 더미 메뉴(펼치기/접기 · 모두 공유 · 모두 내려받기)를 연다. 생김새와 키보드는 파일 메뉴와 같다. 그냥 누르기(펼치기)와 컴퓨터의 끌기는 그대로다. 파일이 없는 더미에는 걸지 않는다(브라우저 기본 동작 그대로).

**선택하지 않은 안:** 길게 누르면 바로 내려받기 — 녹화의 「길게 눌렀을 때도 다운받기」는 메뉴의 항목으로도 충족되고, 실수로 받는 일을 막는다.

### 7. 파일 메뉴 「내려받기」는 같은 읽기 길을 파일 하나로, 폴더 메뉴 「내려받기」는 산출물 zip 그대로

파일 하나는 이 서버의 경로 `GET /api/artifacts/:id/raw` 로 받는다(`src/artifactsZip.js` saveArtifact). 서버는 결정 3 의 「어디에 있나」를 그대로 써서(cardFor 확인 → 게시 없이 그 자리에서 읽기) 그 파일의 바이트를 화면의 이름(`Content-Disposition`)으로 보낸다. 화면은 로그인 표를 머리(Authorization)에 실어 받아 메모리에서 `saveBlob` 으로 저장하고, 응답 크기가 300 MB(`BLOB_MAX`)를 넘을 때만 로그인 표를 주소(`?token=` — 「따로 남긴 파일」 zip 과 같은 방식)에 실어 `<a download>` 로 눌러 브라우저가 바로 받게 한다(주소의 표가 접근 기록에 남는 경우를 줄임). 파일 하나에는 zip 한도를 쓰지 않는다.

**선택하지 않은 안:** `open-file` 로 주소를 받아 `saveFile` — `openFileCard` 는 프로젝트 파일 · 작업 공간 파일을 저장소에 게시하고(공개 버킷 포함) 주인의 카드 기록을 고친다. 스펙 `file-download` 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」와 맞지 않는다. 카드의 `url` 을 그대로 받기 — 프로젝트 파일이면 지금 내용이 아닐 수 있고, 주소가 없는 카드는 받을 수 없다.

폴더는 폴더 보기에 이미 있는 「그 폴더 아래 파일」 함수(`src/folderView.js` filesUnder — 폴더 칩을 AI 에게 물을 때 쓰는 것)로 카드를 모아 산출물 zip 에 `under` 와 함께 보낸다. 서버는 `under` 아래 경로만 담고, zip 안의 맨 위를 그 폴더로 둔다.

### 6-1. 오른쪽 목록의 단추는 안내 줄 끝에 둔다

넓은 화면의 오른쪽 목록(300px)에서 프로젝트 방의 「산출물 N」 머리 줄에는 이미 「최근 순 · 폴더」 · 「크게 보기」가 있다. 처음에 그 줄에 화살표 단추를 더했더니 「산출물」 · 「최근 순」 · 「크게 보기」가 두 줄로 꺾였다(F-ADA-03 첫 실행 사진). 그래서 「모두 내려받기」는 그 아래 안내 줄(「이 프로젝트의 산출물 · 누르면 그 자리에서 열려요」)의 오른쪽 끝에 두고, 진행과 결과는 그 안내 줄 자리에 보인다. 채팅 · 대화의 목록도 같은 자리다. 더미의 상자에서는 녹화의 말대로 「모두 공유」 바로 옆이다.

### 8. 이미 압축된 형식은 다시 압축하지 않는다

그림 · 소리 · 영상 · 오피스 문서 · PDF · zip 처럼 확장자로 압축된 형식임을 아는 파일은 저장만(STORE) 하고, 나머지는 DEFLATE 로 압축한다. 앱 서버의 CPU 를 아끼고 시간을 줄인다(형식 판단은 확장자 — 뜻이 아니라 구조).

## 그림

### 구조

```mermaid
classDiagram
  class ArtifactStack["src/components/ArtifactStack.vue"] {
    pile-download-all 단추 · 더미 v-hold
    pile-dl-note (상자 안 · 더미 옆)
    zipAll()
  }
  class PileMenu["src/components/PileMenu.vue"] {
    펼치기 · 모두 공유 · 모두 내려받기
  }
  class ArtifactList["src/components/ArtifactList.vue"] {
    안내 줄 끝의 artifact-download-all
  }
  class FileCardMenu["src/components/FileCardMenu.vue"] {
    file-menu-download (파일 하나)
  }
  class FolderView["src/components/FolderView.vue"] {
    download(folder)
  }
  class FolderMenu["src/components/FolderMenu.vue"] {
    folder-menu-download (폴더 zip)
  }
  class zipDownload["src/artifactsZip.js"] {
    +useZipDownload() st · start(req)
    +downloadZip(req, onState)
    +saveArtifact(msg)
    +viewZipName(app)
  }
  class download["src/download.js"] {
    +saveFile(src)
    +saveBlob(blob, name)
    +press(href, name)
  }
  class folderView["src/folderView.js"] {
    +filesUnder(items, path, max)
  }
  class route["server/routes/artifacts.js"] {
    POST /api/artifacts/zip
    GET /api/artifacts/:id/raw
  }
  class artifactsZip["server/lib/artifactsZip.js"] {
    +artifactsZip(user, body)
    +artifactFile(user, id)
    +sourcesOf(user, ids, under)
    +zipPlan(entries)
    +pathIn(c) · partsOf(c, under)
    +sizeOf(src) · openOf(src, size)
  }
  class fileCards["server/lib/fileCards.js"] {
    +cardsFor(user, ids)
    +cardFor(user, id)
    +openFileCard(user, id)
    +cardSource(user, row)
    -projectFileAt(user, m, c)
  }
  class trash["server/lib/folders/trash.js"] {
    +filedFromTrash(filed, user)
    +filedBlobFromTrash(filed, user)
  }
  class fileNames["server/lib/fileNames.js"] {
    +plainName(raw)
    +distinctName(name, taken, max, opts)
    +zipSegment(raw)
    +capBytes(s, max)
  }
  class seats["server/lib/folders/seats.js"] {
    +zipOut(files, opts)
    +keptZip(...)
    +zipLimits() · zipsFull() · zipsBusy()
    +lazyFile(full, size)
  }
  ArtifactStack --> PileMenu
  ArtifactStack --> zipDownload
  ArtifactList --> zipDownload
  FolderView --> FolderMenu
  FolderView --> zipDownload
  FolderView --> folderView
  FileCardMenu --> zipDownload : saveArtifact
  zipDownload --> download
  zipDownload --> route
  route --> artifactsZip
  artifactsZip --> fileCards
  artifactsZip --> seats
  artifactsZip --> fileNames
  fileCards --> trash
```

### 주 흐름과 다른 길

```mermaid
sequenceDiagram
  actor P as 사람(휴대폰 · PC)
  participant UI as 산출물 상자 · 더미 메뉴
  participant Z as src/artifactsZip.js
  participant R as POST /api/artifacts/zip
  participant A as lib/artifactsZip.js
  participant F as lib/fileCards.js
  participant G as 프로젝트 폴더(git)
  participant St as 저장소
  P->>UI: 「모두 내려받기」(상자 머리 · 더미 길게 누르기 메뉴)
  UI->>Z: 보이는 카드 id · zip 이름
  Z->>R: {ids, name}
  R->>A: artifactsZip(user, req)
  A->>F: cardsFor(user, ids) — 열기와 같은 확인(cardFor 와 한 구현), 한 번의 질의
  F-->>A: 열 수 있는 카드만(나머지는 담지도 세지도 않음)
  loop 열 수 있는 카드마다(몇 개씩 함께)
    alt 프로젝트 폴더 파일
      A->>G: 열 때와 같은 줄의 그 경로 · 크기
    else 저장소 객체(공개 · 비공개 · 방의 저장소)
      A->>F: cardSource — 열기와 같은 「어디에 있나」, 게시 없음
      A->>St: HEAD(크기)
    else 읽을 수 없음
      F-->>A: 뺀 파일로 셈
    end
  end
  alt 담을 것 없음
    A-->>R: 404
  else 한도 넘음
    A-->>R: 413 too-big(어느 파일 · 얼마 · 한도)
  else 동시 수 참 · 같은 사람 진행 중
    A-->>R: 409 busy | mine
    R-->>Z: 409 → busy 면 3초 뒤 다시(1분까지)
  else 받는 쪽이 2분 동안 읽지 않음 · 연결이 끊김
    R->>A: 스트림을 그만둠 → 열어 둔 파일을 닫고 동시 수를 돌려줌
  else
    A->>A: zipPlan — 경로 · NFC · 금지 글자 · (2)
    A-->>R: zip 스트림(파일은 차례에 열기 — git · 저장소)
    R-->>Z: application/zip · X-Zip-Count · X-Zip-Skipped · X-Zip-Bytes
    Z-->>UI: 받는 중 N%
    Z->>P: <a download> 로 파일 저장
    UI-->>P: 「내려받았어요 · 이름 · 파일 N개」
  end
```

### 배포

배포 변화 없음 — 새 서비스 · 파드 · 테이블 · 환경 변수가 없다. 기존 `PRO_KEPT_ZIP_MAX_MB` · `PRO_KEPT_FILE_MAX_MB` · `PRO_KEPT_ZIP_MAX_FILES` · `PRO_KEPT_ZIPS_AT_ONCE` 를 함께 쓰며, 이 넷을 기본값과 함께 설명서(`server/.env.example`)에 적는다.

## 여러 사용자 · 여러 대일 때

- 상태: zip 은 요청 하나 안에서 만들어 보내고 끝난다. 서버 사이에 나눌 상태가 없다 — 어느 앱 서버가 받아도 같다. 서버에 파일로 남기지 않는다.
- 상한: 동시 수(`PRO_KEPT_ZIPS_AT_ONCE`)와 사람마다 하나는 앱 서버(프로세스)마다 센다 — 그 서버의 메모리 · CPU · 연결을 지키는 상한이다. 서버를 늘리면 전체 동시 수도 늘어난다. 크기 · 파일 수 한도는 요청마다다.
- 줄: 상한에 걸리면 409 이고 화면이 기다리며 다시 요청한다(최대 1분, 「차례를 기다리는 중…」).
- 무거운 일의 자리: zip 은 앱 서버에서 만든다(「따로 남긴 파일」 zip 과 같은 자리). 파일을 차례대로 스트림으로 읽고 압축된 형식은 다시 압축하지 않아, 한 zip 이 잡는 메모리는 대략 파일 하나의 읽기 조각 · git 객체 하나 크기다. 서버 장애로 연결이 끊기면 화면은 실패를 알리고 사람이 다시 누른다(다른 서버가 처음부터 만든다).
- 서버를 늘려도 사람마다 하나는 서버마다 센다(서버 N 대면 한 사람이 N 개까지). 사람별 상한을 서버 사이에서 지켜야 하면 그 셈을 공유 저장소(Redis 의 키 하나 · 임대)로 옮긴다.
- 확장 방법: 앱 서버의 부하가 문제가 되면 같은 `zipPlan` · 읽기 함수를 작업 파드에서 돌려 저장소에 zip 을 올리고 서명 주소를 주는 방식으로 옮긴다(화면은 진행 표시만 바뀜).

## Risks / Trade-offs

- [휴대폰 메모리] zip 을 메모리에서 저장하므로 최대 200 MB 를 페이지가 잡는다 → 기존 `BLOB_MAX`(300 MB) 정책 안이다. 한도를 낮추면 함께 줄어든다.
- [진행률이 정확하지 않음] 압축한 zip 의 크기를 미리 모른다 → 담은 파일 크기 합을 기준으로 그리고 99% 에서 멈춘다.
- [화면이 보낸 id 목록] 화면이 다른 카드 id 를 섞어 보내도 서버는 그 사람이 열 수 있는 카드만 담는다 — 권한은 넓어지지 않는다.
- [작업 공간에만 있는 카드] 이 서버에 작업 공간이 없고(운영의 에이전트 파드) 방의 저장소에도 사본이 없으면 읽지 못한다 → 그 파일은 「뺀 파일」로 세어 알린다(열기라면 410 을 받는 경우와 같음).
- [한도를 넘는 큰 파일 하나] 「모두 내려받기」가 거절된다 → 어느 파일인지 알리고 폴더별 · 파일 하나 내려받기로 안내한다.

## 결과

- 상태: 구현 · 시험 끝(2026-12-10). 단위 · 통합 9/9, 화면 F-ADA-01~07 7/7, 이웃 화면 묶음 통과(F-SPL-04 · 08 은 이 변경 전부터 실패), 「따로 남긴 파일」 zip 회귀 통과 — record.md.
- 설계와 달라진 것:
  - 오른쪽 목록의 단추 자리 — 머리 줄이 아니라 안내 줄 끝(결정 6-1). 스펙 델타도 그렇게 고쳤다.
  - 폴더의 파일 모으기 — 새 함수를 만들려다 이미 있는 `filesUnder`(폴더 칩을 AI 에게 물을 때 쓰는 것)를 다시 썼다.
  - 상자가 열려 있을 때의 결과 알림은 상자 안(머리 줄 아래), 닫혀 있을 때는 더미 옆(휴대폰: 왼쪽, 입력창 옆: 위). 처음에 늘 더미 왼쪽에 두었더니 PC 에서 입력창의 마이크 단추를 덮었다(F-ADA-03 사진).
- 찾은 결함: 「팀원에게 공유」 창이 파일 이름이 길게 이어지면 휴대폰 화면 오른쪽 밖으로 넓어졌다(그리드 항목의 최소 폭). 「모두 공유」에서도 같았다 — `SharePicker.vue` 에 `min-width: 0` 한 줄.
- 작업 파드로 옮길 기준: 앱 서버의 zip 이 동시 수 상한(409 busy)에 자주 걸리거나, zip 하나가 앱 서버 CPU 를 눈에 띄게 잡으면(압축된 형식은 STORE 라 문서가 많은 묶음만 DEFLATE) 「여러 대」 절의 방법으로 옮긴다. 지금은 재지 않았다.
