# ADR: 「모두 내려받기」는 서버가 zip 을 임시로 만들어 두고, 브라우저가 짧게 유효한 서명 주소로 직접 받는다

- 상태: 제안 · 2026-12-10
- 결정 기록: 따로 남기지 않았다. 채팅으로 받은 요청이라 계획 검토를 거치지 않으며, 아래 결정은 모두 구현자의 위임 판단이다. 브리프의 기본 방향을 따랐다: 큰 묶음을 기기 메모리에 담지 않기, 서명 주소로 받기, 진행은 서버 상태로 보이기, 읽지 못한 파일은 빼고 알리기.
- 스펙: `openspec/specs/chat-artifacts` 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」(둘 다 수정)
- 고치는 change: `lite/artifacts-download-all`(`openspec/changes/archive/2026-12-10-artifacts-download-all/`) — 그 설계의 결정 4(「받기는 POST 한 번, 화면이 받아 파일로 저장한다」)와 「여러 대」 절의 확장 방법을 이 문서가 바꾼다
- 설계 노트: 이 문서
- 작업 보드: change `download-all-large-fix`

## Context

**2026-12-10 19:17** 운영 · 태블릿(안드로이드 Chrome) 화면 사진이 근거다. 프로젝트 산출물 상자에 「이 프로젝트의 산출물 59개」가 있었고, 그 가운데 동영상이 셋(demo.mp4 둘 · demo.webm)이었다. 「모두 내려받기」를 누르자 빨간 글 「내려받지 못했어요 — 연결을 확인하고 다시 시도해 주세요.」가 나왔다. 운영에서 다시 해 보지는 못했다(운영 접속 · 로그인 금지). 그래서 개발 환경에서 같은 규모로 다시 만들고, 코드와 운영 설정을 읽어 원인 후보를 가렸다.

### 그 문구가 나오는 곳

이 문구는 화면의 zip 받기에서 두 경우에만 나온다. 하나는 요청이 서버에 닿지 못한 경우다(`fetch` 예외). 다른 하나는 받는 도중 흐름 읽기가 예외를 낸 경우다(`reader.read()` — 연결 끊김, 흐름 중단, 배열 버퍼를 잡지 못함). 서버가 까닭을 말한 거절(413 · 409 · 404)이나 앞단 프록시의 시간 초과 응답(524 · 504)은 다른 문구로 나온다. 따라서 이번 실패는 **응답 머리를 받은 뒤 흐름이 끊긴 경우**이거나 **연결 자체가 안 된 경우**다. 같은 화면의 다른 기능은 그때 잘 됐으므로 원인은 앞의 경우다.

### 후보와 확인한 것

| 후보 | 고치기 전 코드의 동작 | 확인한 방법 · 결과 |
|---|---|---|
| (가) 기기 메모리 | 페이지가 zip 전체를 조각 배열로 모은 뒤 `Blob` 하나로 만들어 저장했다. 받는 동안 묶음 크기만큼, `Blob` 을 만드는 순간에는 그 두 배까지 페이지 메모리를 잡는다. 휴대폰 · 태블릿 브라우저에서는 배열 버퍼를 잡지 못하면 `reader.read()` 가 예외를 내고, 그것이 이 문구가 된다 | F-DLF-00 고치기 전 실행(두 번): 59개 · 134 MB zip 을 받는 동안 페이지의 메모리(힙 + 배열 버퍼)가 48 → 최고 208 MB(**+160 MB**, 묶음의 1.2배 — 첫 실행 +169 MB)까지 늘었다. 데스크톱 Chromium 은 메모리가 넉넉해 받기에는 성공했다. 한도 200 MB 안의 묶음은 모두 이 길을 탔다 |
| (가′) 백그라운드 탭 | 페이지가 직접 읽는 흐름이다. 그래서 휴대폰 브라우저가 백그라운드 탭을 멈추면 읽기도 멈출 수 있다. 서버는 2분 동안 아무것도 보내지 못하는 연결을 끊는다(`IDLE_MS`). 돌아와서 읽으면 예외가 나고, 그것이 이 문구가 된다 | **재현 못 함.** 진단(HTTP): 받는 쪽이 135초 동안 읽지 않아도 끊기지 않았다 — 받는 쪽(Node fetch)이 그동안 134 MB 를 다 받아 두었다. 데스크톱 Chromium 에서 페이지를 얼려도(`Page.setWebLifecycleState`) 브라우저가 계속 받아 두었다. 안드로이드의 실제 동작(렌더러를 멈추거나 내림)은 이 맥에서 재현할 수 없다 |
| (나) 게이트웨이 · 프록시 | 운영 경로는 Cloudflare → process-gpt 게이트웨이(Spring Cloud Gateway) → Lite 웹(nginx) → Lite 서버다 | 설정을 읽었다(아래 「운영 경로의 한도」). 응답 머리까지는 한도가 있다: Cloudflare 100초(524), 게이트웨이 `response-timeout` 600초(504). 머리를 받은 뒤 본문의 전체 시간 · 크기 한도는 없다. nginx 는 `/api/` 에서 버퍼링을 끄고 쉬는 시간 3600초다. 이번 문구(머리 뒤 끊김)는 앞단의 한도로는 설명되지 않는다. 다만 고치기 전 길은 59개의 크기를 모두 잰 뒤에야 머리를 보냈다. 그래서 카드가 많거나 저장소가 느리면 100초를 넘겨 524 가 날 수 있었다 |
| (다) 서버에서 파일 읽기 | 크기는 보내기 전에 쟀다. 그러나 보내는 도중 한 파일이라도 읽지 못하면(저장소 객체가 그사이 바뀌거나 지워짐, 저장소 연결 실패, 작업 공간 파일이 바뀜) zip 흐름 전체를 끊었다. 서버 기록에는 까닭 코드 하나만 남고 어느 파일인지는 남지 않았다 | F-DLF-01 고치기 전 실행: 받는 도중 저장소 파일 하나를 지우자 서버가 zip 을 끊었고(기록은 `[artifacts] zip ZIP_SOURCE_CHANGED` 한 줄뿐), 늦춘 연결의 페이지는 「받는 중 99%」에서 10분 동안 끝나지 않았다. 끊김이 페이지에 예외로 닿으면 그대로 이 문구다. 운영은 앱 서버가 한 대(`replicas: 1`)다. 파일은 프로젝트 폴더(서버의 `/data`) · 저장소 · 방의 저장소에 나뉘어 있다 |

결론: 운영 기록이 없어 셋 가운데 하나로 정하지는 못했다. 개발에서 재현한 것은 (가)의 메모리(묶음의 1.2배)와 (다)의 끊김(멈춤)이다(기록 `openspec/specs/chat-artifacts/e2e/results/download-all-large-fix-before.txt`). 다만 세 후보 모두 **페이지가 긴 흐름 하나를 끝까지 직접 읽어 메모리에 담는다**는 같은 설계에서 나온다. 그래서 이번 변경은 그 설계를 바꾼다. 서버는 실패 단계 · 파일 · 바이트를 남겨, 다음에는 기록으로 가릴 수 있게 한다.

### 운영 경로의 한도(읽기만 — process-gpt-k8s `ingress/gateway-ingress.yaml` · `deployments/gateway.yaml` · `deployments/process-gpt-lite.yaml`, 게이트웨이 0bbd434 `gateway/src/main/resources/application.yml`, Lite `install/docker/nginx.conf`)

| 단계 | 한도 | 이번 일과의 관계 |
|---|---|---|
| Cloudflare | 응답 머리까지 100초(524). 본문 크기 · 시간 한도는 없다(캐시하지 않는 응답) | 새 길의 응답은 모두 바로 머리를 보낸다(일 만들기 · 상태 · 이미 만든 파일) |
| process-gpt 게이트웨이(Spring Cloud Gateway, 1대 · 메모리 2Gi) | `httpclient.response-timeout: 600000`(머리까지), `connect-timeout: 10000`, 연결 풀 100. `/lite/**` 는 `X-Accel-Buffering: no` | 본문은 흘려보낸다. 바꿀 설정은 없다 |
| Lite 웹 nginx | `/api/`: `proxy_buffering off`, `proxy_read_timeout 3600s` | 바꿀 설정은 없다. `Range` 머리는 그대로 지나간다 |
| Lite 서버 | 1대(`replicas: 1`, `/data` 는 RWO). `/tmp` 는 emptyDir `sizeLimit: 5Gi` — 넘으면 파드를 다시 띄운다 | 임시 zip 의 자리는 `/tmp` 다. 그래서 이 서버의 임시 zip 크기 합에 상한을 둔다(결정 4) |

## Goals / Non-Goals

**Goals:**
- 묶음이 커도(동영상 · 수백 MB) 페이지 메모리에 담지 않는다. 브라우저의 내려받기(휴대폰 다운로드 · 데스크톱 앱 「다운로드」 폴더)가 받게 한다.
- 받는 도중 탭이 백그라운드로 가거나 연결이 잠깐 끊겨도 내려받기가 이어진다. 브라우저가 이어 받을 수 있게 한다(Range).
- 파일 하나를 읽지 못해도 묶음 전체가 실패하지 않는다. 그 파일은 빼고 이름과 함께 알린다.
- 진행은 서버가 아는 상태로 보인다(「만드는 중 N/M」 · 「묶는 중 N%」). 실패하면 서버가 말한 까닭을 보인다.
- 운영자가 실패 단계 · 파일 · 바이트를 기록으로 본다.

**Non-Goals:**
- 파일 메뉴의 「내려받기」(파일 하나 — `GET /api/artifacts/:id/raw`)는 그대로 둔다. 300 MB 까지는 페이지가 받아 저장하고, 그보다 크면 브라우저가 주소로 받는다. 이 길은 브라우저의 `Blob` 저장(디스크로 넘어감)을 쓴다. 조각 배열을 들고 있지 않으므로 이번 문제와 같은 길이 아니다(record.md 「시험하지 않은 것」).
- 묶음을 나눠 여러 zip 으로 자동 분할하기, zip 을 저장소에 올려 두고 다시 받기(아래 「고르지 않은 안」).
- 작업 파드로 옮기기 — 아래 「여러 사용자 · 여러 대일 때」의 확장 방법.

## Decisions

### 1. 묶음은 서버가 임시 파일로 만들고, 브라우저가 서명 주소로 직접 받는다 — 크기와 상관없이 한 길

누르면 페이지는 `POST /api/artifacts/zip/jobs` 로 묶음을 맡긴다. 그 뒤 1초마다 `GET /api/artifacts/zip/jobs/:id` 로 상태를 묻는다. 서버는 그 묶음의 파일을 읽어 이 서버의 임시 폴더에 zip 을 만든다. 다 만들면 상태에 서명 주소를 싣는다. 페이지는 그 주소를 `<a download>` 로 누르고, 그다음부터는 브라우저가 받는다. 페이지는 zip 의 바이트를 한 번도 읽지 않는다. 서명 주소의 응답은 디스크의 파일이다. 그래서 `Content-Length` · `Accept-Ranges` 가 붙고, 브라우저의 내려받기가 끊기면 이어 받는다.

작은 묶음도 같은 길로 받는다(위임 판단). 작은 묶음을 예전처럼 페이지가 받게 하면 길이 둘이 되어 시험 · 문구 · 실패 처리가 두 벌이 된다. 그리고 탭이 멈추거나 보내는 도중 파일을 못 읽는 문제는 크기와 상관없이 같다. 대가는 작은 묶음에도 요청이 두세 번 더 드는 것뿐이다(일 만들기 → 상태 한두 번 → 받기).

**선택하지 않은 안:**
- 작은 묶음은 페이지가 받기(예전 길 유지) — 위와 같다.
- 서비스 워커가 흐름을 브라우저 내려받기로 돌리기(StreamSaver 방식) — 서비스 워커를 등록해야 하고, iOS Safari 와 데스크톱 앱의 동작이 다르다. 보내는 도중 파일을 못 읽으면 전체가 끊기는 문제도 그대로다.
- 파일 저장 API(`showSaveFilePicker`) — 안드로이드 · iOS 브라우저에 없다.
- 페이지가 GET 주소에 로그인 표를 실어 흐름을 브라우저가 바로 받게 하기 — 카드 id 수백 개가 주소에 들어가 길이 한도에 걸린다. 로그인 표가 주소 · 접근 기록에 남는다. 흐름이라 이어 받을 수 없고, 도중의 읽기 실패도 그대로다.
- 서버가 zip 을 저장소에 올리고 저장소의 서명 주소를 주기 — 저장소의 파일 하나 한도가 걸린다(이 맥의 로컬 저장소는 50 MB, 운영 값은 알 수 없음). 저장소로 한 번, 브라우저로 한 번, 두 번 옮긴다. 공유 버킷을 따로 정리해야 한다. 여러 대가 되면 다시 볼 안이다(「여러 대」).

### 2. 서버가 줄을 두고, 상태로 진행을 알린다

묶음 하나는 `preparing`(열기와 같은 확인 · 크기 재기 — 한도를 넘으면 여기서 too-big) → `queued`(차례를 기다림) → `collecting`(파일을 하나씩 다 읽음, N/M) → `zipping`(zip 을 씀, %) → `ready`(서명 주소) 또는 `failed`(까닭) 순서로 간다. 크기를 재는 일은 줄에 들어가기 전에 한다. 줄이 임시 자리를 미리 셈하려면 크기가 필요하기 때문이다. 동시에 만드는 수는 「따로 남긴 파일」 zip 과 같은 자리 셈(`PRO_KEPT_ZIPS_AT_ONCE`)을 함께 쓴다. 묶음은 `collecting` 을 시작할 때 자리 하나를 잡고 zip 을 다 쓰면 돌려준다(`ready` 로 남아 있거나 보내는 동안에는 잡지 않는다). 자리나 임시 공간이 없으면 줄에서 기다리고, 먼저 온 묶음이 먼저 시작한다. 줄 길이는 `PRO_ARTIFACTS_ZIP_QUEUE`(기본 20)까지이고, 넘으면 409 busy 다. 이때 화면은 예전처럼 「차례를 기다리는 중…」으로 1분까지 다시 요청한다.

한 사람은 이 서버에서 묶음을 하나씩 만든다. 같은 묶음(카드 id · 이름 · 폴더가 같음)을 다시 누르면 만드는 중인 그 묶음을 돌려준다(200). 새로 고침한 페이지가 진행을 이어서 본다. 다른 묶음이면 409 mine 이다. 다 만든 묶음을 다시 누르면 새로 만든다. 그사이 프로젝트 폴더의 파일이 바뀌었을 수 있기 때문이다.

상태를 묻는 사람이 없어도 만든다(위임 판단). 휴대폰 브라우저는 백그라운드 탭을 멈춘다. 돌아왔을 때 다 만든 묶음을 바로 받는 쪽이, 멈춘 사이 버리는 쪽보다 낫다. 버려지는 일은 남는 시간(결정 4)과 상한으로 막는다. 그래서 그만두기 단추도 두지 않는다(위임 판단 — 고치는 change 도 취소 단추가 없었다). 줄에서 10분 안에 차례가 오지 않은 묶음은 `busy` 로 실패시켜, 줄이 끝없이 길어지지 않게 한다.

한 사람이 한 서버에 남겨 두는 다 만든 zip 은 하나다(사람별 상한). 새 묶음을 시작하면 그 사람의 예전 zip 을 지운다. 보내고 있으면 그 응답이 끝난 뒤 지운다. 이렇게 하면 한 사람이 큰 zip 여럿으로 임시 자리를 15분 동안 혼자 쓰지 못한다.

**선택하지 않은 안:** 줄 없이 409 busy 만 주고 화면이 다시 요청하기(예전 길) — 먼저 누른 사람이 먼저 받는다는 보장이 없고, 묶음이 커지면 기다림이 길어진다. 상태를 묻지 않으면 그만두기(예전 흐름의 「2분 동안 읽지 않으면」) — 휴대폰의 백그라운드 탭에서 이번과 같은 실패를 다시 만든다.

### 3. 파일은 하나씩 끝까지 읽어 확인한 뒤 zip 에 넣는다 — 못 읽은 파일은 빼고 알린다

`collecting` 에서 서버는 파일마다 내용이 있는 곳(프로젝트 폴더의 git 객체 · 저장소 객체 · 작업 공간 파일 — 열기와 같은 「어디에 있나」를 그대로 쓴다)에서 끝까지 읽는다. 읽은 내용은 그 묶음의 임시 폴더에 두고, 잰 크기와 같은지 확인한다. 읽다가 실패하면 한 번 더 읽는다. 그래도 안 되면 그 파일을 빼고 「뺀 파일」에 이름을 더한다. 이름은 그 사람이 열 수 있는 카드의 것만 보인다. `zipping` 은 다 읽어 확인한 파일로만 zip 을 쓴다. zip 쓰기에는 「따로 남긴 파일」 zip 과 같은 스트림 · 같은 이름 · 압축 규칙을 쓴다. 읽은 파일은 zip 이 그 파일을 다 쓴 뒤 바로 지운다. 그래서 임시 자리는 대략 「읽어 둔 파일 + 만드는 zip」 ≤ 담을 크기의 두 배를 넘지 않는다.

이렇게 하면 zip 쓰기가 실패하는 경우는 이 서버의 디스크 문제뿐이다. 그때는 묶음이 실패하고 까닭(「서버의 임시 자리에 쓰지 못했어요」)을 보인다.

**선택하지 않은 안:**
- 예전처럼 원본에서 바로 zip 에 흘려 넣기 — 한 파일이 도중에 실패하면 그 파일의 머리가 이미 zip 에 쓰여 있다. 그래서 빼는 방법이 처음부터 다시 만드는 것뿐이고, 흔들리는 연결에서는 멀쩡한 파일을 뺄 수도 있다.
- zip 을 직접 쓰는 새 모듈(실패한 항목을 잘라 내기) — 같은 일을 하는 두 번째 zip 구현이 된다. 이미 시험한 UTF-8 이름 표시 · STORE 규칙도 다시 만들어야 한다.

### 4. 한도 · 임시 자리 · 남는 시간

- 묶음 하나: `PRO_ARTIFACTS_ZIP_MAX_MB`(기본 1024 MB). 예전 200 MB 는 페이지 메모리(`BLOB_MAX` 300 MB) 안에 두려던 값이었다. 이제 페이지가 담지 않으므로 서버의 임시 자리가 기준이다. 파일 하나 한도는 따로 두지 않는다. 묶음 한도를 넘는 파일 하나는 그 파일 이름으로 알린다.
- 이 서버의 임시 자리: `PRO_ARTIFACTS_ZIP_SPACE_MB`(기본 2048 MB). 만드는 중인 묶음은 담을 크기의 두 배로, 다 만든 묶음은 zip 크기로 센다. 운영 `/tmp` 는 5Gi 이고 브라우저 작업 · 받은 파일도 그 자리를 쓴다. 그래서 그 절반 아래로 둔다. 자리가 모자라면 줄에서 기다린다. 묶음 하나가 이 값보다 크면 too-big 이다.
- 파일 수 `PRO_KEPT_ZIP_MAX_FILES`(2만)와 동시 수 `PRO_KEPT_ZIPS_AT_ONCE`(2)는 「따로 남긴 파일」 zip 과 함께 쓴다(예전과 같음).
- 다 만든 zip 은 `PRO_ARTIFACTS_ZIP_KEEP_MINUTES`(기본 15분) 동안 남는다. 서명 주소의 만료도 같은 시각이다. 그 시각에 보내고 있는 응답이 있으면 끝난 뒤 지운다. 실패한 묶음과 다 받아 간 뒤 남는 시간이 지난 묶음은 지운다. 묶음의 임시 폴더는 서버의 임시 폴더 정리 규칙(접두어 `pro-azip-` — `PRO_TEMP_KEEP_MINUTES` 이 지난 것)에도 들어간다. 그래서 서버가 도중에 멈춰도 남지 않는다.
- 크기 한도를 넘는 묶음은 예전처럼 거절한다(일부만 담지 않음). 받은 사람이 빠진 것을 모르고 넘기지 않게 하기 위해서다(고치는 change 의 결정 2 그대로).

**선택하지 않은 안:** 「따로 남긴 파일」의 `PRO_KEPT_ZIP_MAX_MB` 를 같이 올리기 — 그 zip 은 아직 흐름으로 보낸다(그 길은 이번 범위가 아님). 설정 하나가 두 가지 뜻을 갖게 된다.

### 5. 서명 주소 — 그 zip 하나, 잠깐만, 로그인 머리 없이

주소는 `GET /api/artifacts/zip/jobs/:id/file?u=<사람>&exp=<초>&sig=<서명>` 이다. 서명은 메신저 미리 보기의 서명 주소(`server/lib/team/mediaLink.js` — 회사 · id · 사람 · 만료, 상수 시간 비교)를 그대로 쓴다. 다만 열쇠는 서버 비밀에서 이 용도의 이름표(`pgpt-lite/artifacts-zip/v1`)로 따로 뽑는다. 그래서 한 용도의 주소가 다른 용도에서 열리지 않는다. 그 모듈에는 이름표와 「만료가 얼마나 앞일 수 있나」만 인자로 더했다(기존 호출은 그대로). 브라우저의 내려받기는 로그인 머리를 실을 수 없다. 그래서 로그인 표 대신 이 주소가 권한이다. 로그인 표는 주소에 넣지 않는다. 확인 순서는 다음과 같다: 서명 → 만료(지났으면 410) → 묶음이 이 서버에 있고 같은 회사 · 같은 사람인가(아니면 410) → 파일을 보냄(`Range` 는 206). 서명을 바꾸면 403 이다.

상태(`GET …/jobs/:id`)는 로그인한 그 사람만 본다. 남이 물으면 404 다.

만료는 받기를 시작할 때만 본다. 그래서 만료 전에 시작한 내려받기는 끝까지 간다. 다만 아주 느린 연결로 큰 묶음을 받다가 끊기면, 만료 뒤의 이어 받기는 410 이 된다(아래 Risks).

**선택하지 않은 안:** 새 서명 함수 — 같은 일을 하는 구현이 둘이 된다(검증 지적). 한 번만 쓰는 주소 — 브라우저의 이어 받기와 다시 받기가 같은 주소를 다시 쓴다. `?token=` 로그인 표(파일 하나의 큰 파일 받기 방식) — 로그인 표가 주소 · 기록에 남고, 그 표로 다른 것도 할 수 있다.

### 6. 실패 기록 — 단계 · 파일 · 바이트, 이름과 내용은 없이

서버 기록에 `[artifacts] zip job <묶음 앞 8자> …` 한 줄을 남긴다. 들어가는 것은 단계(`collect` · `zip` · `send`), 몇 번째 / 전체, 카드 id, 출처 종류(`git` · `storage` · `file`), 읽은 바이트 / 크기, 까닭 코드(`ZIP_SOURCE_CHANGED`, `ECONNRESET`, HTTP 상태 등)다. 사람 이름 · 파일 이름 · 내용은 넣지 않는다. 예전 흐름(`POST /api/artifacts/zip` — 고치기 전 탭을 위해 남김)도 보내는 도중 끊길 때 같은 꼴의 줄을 남긴다.

### 7. 예전 길은 남긴다

배포 때 이미 열려 있던 페이지는 예전 코드로 `POST /api/artifacts/zip` 을 부른다. 그 길은 동작 · 한도를 그대로 남겨 둔다(실패 기록만 더함). 새 페이지는 그 길을 쓰지 않는다. 지우는 일은 다음 배포 뒤 따로 한다.

## 그림

### 구조

```mermaid
classDiagram
  class ArtifactStack["src/components/ArtifactStack.vue"] {
    pile-download-all · pile-dl-note
  }
  class ArtifactList["src/components/ArtifactList.vue"] {
    artifact-download-all · artifact-dl-note
  }
  class FolderView["src/components/FolderView.vue"] {
    folder-menu-download
  }
  class zipDownload["src/artifactsZip.js"] {
    +useZipDownload() st · start(req)
    +downloadZip(req, onState)
    +stateText(s) · buttonText(s)
  }
  class download["src/download.js"] {
    +press(href, name)
  }
  class route["server/routes/artifacts.js"] {
    POST /api/artifacts/zip/jobs
    GET /api/artifacts/zip/jobs/:id
    GET /api/artifacts/zip/jobs/:id/file
    POST /api/artifacts/zip (예전 화면)
  }
  class zipJobs["server/lib/artifactsZipJobs.js"] {
    +startJob(user, body)
    +jobView(user, id)
    +sweepJobs(now)
    -collect(job) · zipTo(job)
    +signLink(job) · checkLink(id, q)
    +takeFile(job)
  }
  class mediaLink["server/lib/team/mediaLink.js"] {
    +linkKey(secret, label)
    +signLink(...) · verifyLink(..., maxAheadS)
  }
  class artifactsZip["server/lib/artifactsZip.js"] {
    +sourcesOf(user, ids, under)
    +zipPlan(entries) · stored(rel)
    +sizeOf(src) · openOf(src, size)
  }
  class seats["server/lib/folders/seats.js"] {
    +zipOut(files, opts)
    +takeZipSlot()
    +lazyFile(full, size)
  }
  class tempDirs["server/lib/tempDirs.js"] {
    +makeTemp(prefix) · dropTemp(dir)
    PREFIXES += pro-azip-
  }
  class fileCards["server/lib/fileCards.js"] {
    +cardsFor(user, ids)
    +cardSource(user, row)
  }
  ArtifactStack --> zipDownload
  ArtifactList --> zipDownload
  FolderView --> zipDownload
  zipDownload --> route
  zipDownload --> download : press(서명 주소)
  route --> zipJobs
  zipJobs --> artifactsZip
  zipJobs --> seats
  zipJobs --> tempDirs
  zipJobs --> mediaLink
  artifactsZip --> fileCards
```

### 주 흐름과 다른 길

```mermaid
sequenceDiagram
  actor P as 사람(휴대폰 · 태블릿 · PC)
  participant UI as 산출물 상자 · 더미 메뉴 · 목록
  participant Z as src/artifactsZip.js
  participant R as routes/artifacts.js
  participant J as lib/artifactsZipJobs.js
  participant A as lib/artifactsZip.js
  participant T as 서버 임시 폴더(pro-azip-)
  participant B as 브라우저의 내려받기
  P->>UI: 「모두 내려받기」
  UI->>Z: 보이는 카드 id · zip 이름
  Z->>R: POST /zip/jobs {ids, name, under?}
  R->>J: startJob(user, body)
  alt 고른 것 없음 · 카드 수 한도 · 열 수 있는 카드 없음
    J-->>Z: 400 · 413 too-big · 404 none
  else 같은 사람이 다른 묶음을 만드는 중
    J-->>Z: 409 mine
  else 줄이 가득 참
    J-->>Z: 409 busy → 3초 뒤 다시(1분까지)
  else 같은 묶음을 만드는 중
    J-->>Z: 200 그 묶음
  else
    J-->>Z: 202 {id, state: preparing}
  end
  J->>A: sourcesOf — 열기와 같은 확인 · 크기(못 읽는 것은 뺀 파일)
  alt 읽을 것 없음
    J-->>J: failed none
  else 묶음 한도 · 임시 자리의 절반보다 큼
    J-->>J: failed too-big(어느 파일 · 얼마 · 한도)
  else
    J-->>J: queued — 자리 · 임시 자리가 나면 시작(먼저 온 순서, 10분 넘게 못 오면 failed busy)
  end
  loop 1초마다(탭이 멈추면 멈췄다가 돌아오면 이어서)
    Z->>R: GET /zip/jobs/:id
    R-->>Z: state · done/total · percent
    Z-->>UI: 차례를 기다리는 중 · 만드는 중 N/M · 묶는 중 N%
  end
  loop 파일마다(collecting · 자리 하나를 잡음)
    J->>A: openOf(src) → T 에 끝까지(크기 확인)
    alt 읽기 실패
      J->>A: 한 번 더
      J-->>J: 그래도 실패 → 뺀 파일(이름) · 기록 한 줄
    end
  end
  alt 읽은 파일 없음
    J-->>J: failed none · 임시 폴더 지움
  else
    J->>T: zipOut(읽어 둔 파일) → zip 파일(zipping %) · 다 쓰면 자리를 돌려줌
    J-->>J: ready · 서명 주소(만료 = 지금 + 남는 시간) · 그 사람의 예전 zip 지움
  end
  Z->>B: press(서명 주소) — 새 창 없이
  B->>R: GET /zip/jobs/:id/file?exp&sig (Range 가능)
  R->>J: checkLink(mediaLink.verifyLink) — 서명 · 만료 · 회사 · 사람
  alt 서명이 다름
    J-->>B: 403
  else 만료 · 지운 묶음
    J-->>B: 410
  else
    J-->>B: 200 · 206 application/zip
  end
  UI-->>P: 내려받기를 시작했어요 · 이름 · 파일 N개 · M개는 읽지 못해 뺐어요(이름)
  J->>T: 남는 시간 뒤 지움(보내는 중이면 끝난 뒤)
```

### 배포

새 서비스 · 파드 · 테이블은 없다. 일하는 곳은 예전과 같은 Lite 서버다. 다만 이 서버의 임시 폴더(운영 `/tmp` emptyDir)에 zip 파일을 쓰게 된다. 새 환경 변수 넷(`PRO_ARTIFACTS_ZIP_MAX_MB` · `PRO_ARTIFACTS_ZIP_SPACE_MB` · `PRO_ARTIFACTS_ZIP_KEEP_MINUTES` · `PRO_ARTIFACTS_ZIP_QUEUE`)은 기본값이 있다. 그래서 운영 매니페스트는 바꾸지 않아도 되고, 설명서(`server/.env.example` · `install/README.md`)에 적는다.

```mermaid
flowchart LR
  subgraph 기기[휴대폰 · 태블릿 · PC]
    page[Lite 페이지]
    dl[브라우저의 내려받기 · 데스크톱 앱 「다운로드」]
  end
  subgraph CF[Cloudflare]
    cf[머리까지 100초]
  end
  subgraph k3s[운영 k3s]
    gw[process-gpt 게이트웨이<br/>머리까지 600초]
    web[process-gpt-lite-web nginx<br/>/api/ 버퍼링 끔 · 3600초]
    subgraph srv[process-gpt-lite-server 1대]
      api[Lite 서버]
      tmp[(/tmp emptyDir 5Gi<br/>pro-azip-* ≤ PRO_ARTIFACTS_ZIP_SPACE_MB)]
      data[(/data PVC<br/>프로젝트 폴더 git)]
    end
  end
  st[(Supabase 저장소)]
  page -- 일 · 상태 --> cf --> gw --> web --> api
  dl -- 서명 주소 · Range --> cf
  api --> tmp
  api --> data
  api --> st
```

## 여러 사용자 · 여러 대일 때

- 이 절의 판단(위임 판단): 브리프가 고침의 기본 방향으로 「서버가 zip 을 임시로 만들어 두고(작업 공간의 임시 자리 · 크기 한도 · 일정 시간 뒤 지움, 여러 대 서버면 만든 서버로 가는 서명 주소 또는 공유 저장소) 짧게 유효한 서명 주소로」를 정했다. 지금 운영 결함을 먼저 고치는 것이 목적이고, Lite 서버는 다른 까닭(`/data` RWO · 실시간 흐름)으로 이미 한 대에 묶여 있다. 그래서 묶음 테이블 · 작업 파드 · 비공개 버킷은 이번에 만들지 않는다. 그 길은 아래 「늘릴 때 바뀌는 점」에 적었다.
- 상태: 묶음의 상태(줄 · 진행 · 뺀 파일 · 서명 주소의 대상)는 그 묶음을 만든 서버 프로세스의 메모리에 있다. zip 파일은 그 서버의 임시 폴더에 있다. 지금 운영 Lite 서버는 한 대다(`replicas: 1` — `/data` 가 RWO 이고, 실시간 흐름 · 진행 중인 턴도 프로세스에 있음). 그래서 상태와 파일이 같은 곳에 있다. 서버가 다시 뜨면 만들던 묶음은 사라진다. 그러면 화면은 상태를 물어 404 를 받고, 「다시 시도해 주세요」를 보인다(다시 누르면 처음부터 만든다).
- 상한: 동시 수(서버마다, 「따로 남긴 파일」 zip 과 함께), 임시 자리(서버마다), 줄 길이와 줄에서 기다리는 시간(서버마다 · 10분), 사람마다 만드는 묶음 하나와 남겨 두는 zip 하나(서버마다), 묶음 크기 · 파일 수(묶음마다)가 있다. 회사별 상한은 따로 두지 않는다. 한 서버의 상한이 그 서버를 함께 쓰는 회사들의 상한이고, 먼저 온 순서로 줄을 선다. 회사마다 나눠야 하면 줄을 회사별로 돌린다.
- 줄: 서버의 줄(먼저 온 순서)에서 기다리며 화면에 「차례를 기다리는 중…」을 보인다. 줄이 가득 차면 409 busy 이고, 화면이 1분까지 다시 요청한다.
- 서명 열쇠: 서버 비밀에서 뽑는다. 그래서 서버가 여러 대여도 어느 서버나 서명을 확인할 수 있다.
- **늘릴 때 바뀌는 점(확장 방법)**: Lite 서버를 여러 대로 늘리려면 묶음 상태를 공유 저장소로 옮긴다(묶음 테이블 — 상태 · 진행 · 만드는 서버 · 임대). 그리고 둘 가운데 하나를 고른다. (ㄱ) zip 을 만든 서버가 서명 주소를 받도록, 주소에 만든 서버를 넣고 게이트웨이가 그 서버로 보낸다. (ㄴ) zip 을 저장소의 비공개 버킷에 올리고 저장소의 서명 주소를 준다(그때 저장소의 파일 하나 한도를 확인한다). 묶음 만들기가 앱 서버의 CPU · 디스크를 눈에 띄게 잡으면, 같은 「모으기 → 묶기」를 작업 파드(KEDA 로 늘고 주는)가 묶음 테이블에서 일거리를 집어 하게 한다. 그때 (ㄴ)이 필요하다. 화면은 바뀌지 않는다(상태 · 서명 주소만 본다).
- 무거운 일의 자리: 지금은 앱 서버다(예전 흐름과 같은 자리). 한 묶음이 잡는 메모리는 대략 파일 하나의 읽기 조각이다. 디스크는 위의 임시 자리 상한 안에서 쓴다. CPU 는 압축된 형식(그림 · 소리 · 영상 · 오피스 문서 · PDF · zip)을 다시 압축하지 않아 적게 든다.

## Risks / Trade-offs

- [서버 디스크] 큰 묶음이 서버의 임시 자리를 쓴다 → 임시 자리 상한(기본 2 GB)과 줄로 막는다. 운영 `/tmp` 5Gi 의 절반 아래다.
- [같은 파일을 두 번 읽음] 읽어 둔 파일을 다시 읽어 zip 을 쓴다 → 로컬 디스크라 빠르다. 대신 도중 실패가 묶음 전체를 깨지 않는다.
- [다 만든 뒤 바뀐 파일] 남는 시간(15분) 동안 같은 주소는 만들 때의 내용을 준다 → 다시 누르면 새로 만든다.
- [서버가 다시 뜸] 만들던 묶음 · 다 만든 zip 이 사라진다 → 화면은 「다시 시도해 주세요」, 남은 임시 폴더는 정리 규칙이 지운다.
- [진행 글의 끝] 페이지는 브라우저가 언제 다 받았는지 모른다 → 결과 글은 「내려받기를 시작했어요」다. 다 받은 것은 브라우저의 내려받기 목록 · 데스크톱 앱의 「다운로드」 폴더에서 본다.
- [iOS Safari] 스크립트가 누른 `<a download>` 가 같은 출처의 `Content-Disposition: attachment` 응답이면 내려받는다. 실제 기기에서는 시험하지 않았다(record.md).
- [임시 폴더가 넘침] 운영 `/tmp` 는 5Gi 이고, 넘으면 파드가 다시 떠서 그 서버의 모든 회사 · 진행 중인 턴이 끊긴다 → 이 기능이 쓰는 몫을 `PRO_ARTIFACTS_ZIP_SPACE_MB`(기본 2 GB)로 묶고, 묶음마다 두 배를 미리 셈한다. 다른 기능이 `/tmp` 를 많이 쓰는 운영이면 이 값을 낮춘다.
- [줄 없는 「따로 남긴 파일」 zip] 그 zip 은 줄을 서지 않고 자리가 있으면 바로 잡는다. 그래서 산출물 묶음의 줄보다 먼저 자리를 차지할 수 있다 → 줄은 1초 뒤 다시 본다. 둘이 함께 몰리는 일은 드물다고 보고 그 zip 은 이번에 고치지 않았다(범위 밖).
- [만료 뒤 이어 받기] 만료(기본 15분) 뒤에는 끊긴 내려받기를 이어 받을 수 없다(410) → 다시 누르면 새로 만든다. 1 GB 를 초당 1 MB 로 받으면 17분쯤 걸리므로, 느린 곳에서 큰 묶음을 자주 받으면 `PRO_ARTIFACTS_ZIP_KEEP_MINUTES` 를 늘린다(그만큼 임시 자리를 오래 쓴다).

## 결과

- 상태: 구현 · 시험 끝(2026-12-10). 단위 · 통합 DLF 9/9 · ADA 9/9, 화면 F-DLF-00~04 5/5, 이웃은 record.md.
- 고치기 전과 후(같은 시험 파일, 같은 묶음): 134 MB 묶음을 받는 동안 페이지 메모리 +160 MB → +33 MB(314 MB 묶음은 +19 MB). 받는 도중 저장소 파일 하나가 사라지면 「받는 중 99%」에서 멈춤 → 나머지 59개를 받고 「1개는 읽지 못해 뺐어요 · 지난주 메모.md」. 서버 기록은 `[artifacts] zip ZIP_SOURCE_CHANGED` 한 줄 → `[artifacts] zip job cd34b121 collect 60/60 card <id> storage 0/19 B ZIP_SOURCE_CHANGED`.
- 설계와 달라진 것:
  - 서명은 새로 만들지 않고 메신저 미리 보기의 서명 모듈을 이 용도의 열쇠로 다시 썼다(독립 검증 B1-2). 그래서 주소에 `u`(사람 id)가 붙는다.
  - 상태에 `preparing`(크기 재기)을 더했다. 줄이 임시 자리를 미리 셈하려면 크기가 먼저 있어야 한다(검증 B4-1).
  - 사람마다 남기는 zip 하나 · 줄에서 10분은 첫 검증의 지적(A3-1 · A2-3)으로 더했다.
  - 진행 글 「만드는 중 N/M」은 로컬 디스크에서는 금방 지나가(63개 · 314 MB 에서 「만드는 중 0/63」 한 번), 대부분 「묶는 중 N%」로 보인다. 저장소에서 읽는 파일이 많은 운영에서는 더 오래 보일 것이다.
- 시험에서 안 것: 브라우저의 내려받기는 페이지의 네트워크 흉내(초당 4 MB)를 따르지 않아, 고친 뒤의 내려받기는 몇 초에 끝났다. 실제 기기의 느린 연결에서는 브라우저가 내려받기 목록에서 진행을 보인다.
