# 「앱 설치」 안내 — 설계 노트

스펙 `openspec/specs/install-nudge` · 화면 `src/components/InstallNudge.vue` · 규칙 `src/installEnv.js` · 브라우저 쪽 `src/install.js`

이 노트에는 날짜별로 바뀐 내용을 적는다.

## 2026-12-03 Process GPT 앱 창 안에서 열린 Lite는 Lite 앱을 따로 설치하도록 안내한다

결정 기록 D-1203-03.

### 무엇이 있었나
사용자가 휴대폰 잠금 화면을 보내며 말했다. 「지금 로봇 아이콘이 process gpt lite 로딩할때 뜨던걸 위의 아이콘으로 통일하자.」 조사해 보니 로봇은 Lite가 아니라 Process GPT 본판(포털)의 홈 화면 앱 아이콘이었다(본판 `public/manifest.webmanifest` — 범위 `/`, 시작 화면 바탕 `#dceaf8`). 휴대폰에서 「라이트 모드」를 고르면 본판 앱이 열린 뒤 본판 페이지가 `/lite/`로 넘긴다. 그래서 로봇이 그려진 시작 화면이 먼저 보이고, Lite는 본판 앱의 창 안에서 실행된다. Lite 자체 앱(범위 `/lite/`, 화살표 아이콘)은 따로 있다. 하지만 Lite는 독립 창이면 모두 「설치됨」으로 보아 아무것도 안내하지 않았다.

본판 아이콘도 화살표로 바꾸는 안을 먼저 골랐다가 「설치시에 아이콘 또한 / 아니다 라이트만 바꿔」로 결정을 바꿨다. 본판 쪽 변경은 푸시하기 전에 되돌렸다.

### 바꾼 것
- 구조를 보고 「다른 앱의 창 안」인지 알아본다. 세 가지가 모두 맞아야 한다.
  1. 독립 창이다(`display-mode` standalone 등 · iOS `navigator.standalone`).
  2. Lite가 처음 시작할 때의 `document.referrer`가 같은 서버의 Lite 경로 밖이다(출처와 경로 앞부분만 비교).
  3. 브라우저가 Lite 자체 앱이 설치되었다고 알려 주지 않는다(`getInstalledRelatedApps` — 답을 기다린다. API가 없는 iOS는 1 · 2만 본다).
  - 휴대폰에서만 확인한다(본판의 「라이트 모드」는 휴대폰 설정). Android 래퍼와 데스크톱 앱은 뺀다. 처음 신호는 창마다 기억해 둔다(sessionStorage).
- 이때 「앱 설치」 카드는 종류 `otherApp`로 Lite 자체 앱 설치를 안내한다. Android는 「Chrome에서 열기」(같은 주소를 Chrome으로 여는 intent)와 「⋮ › 앱 설치, 메뉴가 없으면 홈 화면의 Process GPT 앱을 먼저 지우고 다시 열기」를 보여 준다. iPhone은 「주소 복사」와 Safari의 「공유 › 홈 화면에 추가」를 보여 준다. 로그인 화면 · 홈 · 설정의 「앱 설치」에 나오고, 「나중에」 · 「다시 보지 않기」를 따른다.
- 본판 앱 창 안에서는 「설치됨」 기록(`installedAt`)을 남기지 않는다.

### 시험
- 단위 U-IN-06…11(`server/test/installNudge.test.js`) — 처음 주소 규칙(본판 경로 · 비슷한 이름 `/lite-admin` · Lite 안 · 다른 출처 · 빈 값 · 루트에서 제공), Android · iPhone, 설치됨 · 답을 기다리는 중, 브라우저 탭 · 래퍼 · 컴퓨터는 제외, 「나중에」 · 「다시 보지 않기」
- Playwright F-IN-11…14 — Android 390(카드 · intent 주소 · 화면 밖으로 밀리지 않음 · 「나중에」), iPhone 홈 화면, 로그인 뒤 홈 카드와 설정, 밝은 · 어두운 화면 사진. Lite가 `/lite` 아래에서 제공될 때만 실행한다(루트에서 제공하면 건너뜀).

### 검토 반영 (같은 날)
- 처음 시작할 때만 판단한다: 창마다 「처음 어떻게 시작했나」(`pgl-window-start` — `outside` · `inside`)를 한 번만 적는다(`windowStart`). Lite 앱 창이 포털의 데스크톱 화면에 갔다가 `/lite/`로 돌아와도 Lite 앱 창이다.
- 브라우저의 답은 2.5초까지만 기다린다(`askInstalled`). 답이 없거나 실패하면 답이 없는 것으로 보고 1 · 2로 판단한다. 화면이 다시 보일 때(`visibilitychange`, bfcache의 `pageshow`) 다시 묻고, `appinstalled`가 발생하면 곧바로 설치한 것으로 본다.
- 예전 버전의 포털 창은 실행할 때마다 `installedAt`을 남겼고, Chrome은 그 저장소를 Chrome 탭과 함께 쓴다. Android Chrome이 「설치 안 됨」이라고 답하면 Lite 앱 창이 아닌 곳에서 그 기록을 지운다(`staleInstalledMark`). 삼성 인터넷 등은 이 답을 믿을 수 있는지 몰라 지우지 않는다.
- iPhone 포털 창은 Lite 앱이 있는지 알 수 없어 카드에 「이미 설치했다면 「다시 보지 않기」를 누르세요.」를 덧붙인다.
- 판단 규칙(`windowStart` · `askInstalled` · `staleInstalledMark`)은 `installEnv.js`의 순수 함수다(U-IN-12…14). Playwright F-IN-15(답 없음 · 실패 · 다시 묻기 · `appinstalled`) · F-IN-16(Chrome 탭의 오래된 기록).

### 확인하지 못한 것
- 본판 앱(범위 `/`)이 설치된 채로 Android Chrome이 Lite 설치를 제안하는지: 실제 기기에서 확인하지 못했다. Chromium 문서(같은 도메인에 여러 PWA)는 바깥 앱이 설치되어 있으면 안쪽 앱의 설치 배너가 뜨지 않을 수 있다고 한다. 그래서 카드에 「메뉴가 없으면 본판 앱을 먼저 지우고 다시 열기」를 적었다.
- 본판 앱 창 안에서 Chrome intent 링크가 실제로 그 창을 벗어나는지, 실제 휴대폰의 본판 페이지가 referrer를 남기는지: 실제 기기에서 확인하지 못했다.
- 이미 설치한 휴대폰은 저절로 바뀌지 않는다. 본판 앱을 지우고 Lite 앱을 설치해야 화살표 아이콘과 시작 화면으로 바뀐다.
