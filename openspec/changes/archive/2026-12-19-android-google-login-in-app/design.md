# ADR: 안드로이드 앱의 Google 로그인 — 휴대폰 브라우저(Custom Tab)에서 하고, 봉한 세션을 이 앱의 패키지로만 넘겨 받는다

- 상태: 제안 · 2026-12-19 (구현 · 시험 끝, 검수 대기)
- 결정 기록: change 보드 `android-google-login-in-app`(채팅 요청 · PO — 구현 뒤 역으로 스펙 · 설계. 위임 판단: 돌아오는 길(앱 전용 스킴 · App Links), 세션을 넘기는 방법, 「앱에서 열기」를 언제 보일지)
- 스펙: `openspec/specs/android-app` — 추가 「앱의 Google 로그인은 휴대폰 브라우저에서 하고 앱으로 돌아온다」 · 「앱이 로그인을 거쳐 간 휴대폰 브라우저는 「앱에서 열기」를 보인다」. `openspec/specs/google-connect` — 수정 「로그인 완료 화면은 그 창에서 시작한 로그인만 받는다」. `openspec/specs/install-nudge` — 수정 「설치된 앱 안에서는 설치를 안내하지 않는다」(래퍼 표시 두 개) · 「Chrome 계열 브라우저에서는 브라우저의 설치 창을 「앱 설치」로 연다」(앱이 거쳐 간 Android 브라우저는 카드 대신 「앱에서 열기」)
- 설계 노트: 이 문서(따로 없음)
- PR: (이 change 의 PR)
- 작업 보드: 없음(change 보드)

## Context

사용자가 운영 Lite(게이트웨이 뒤 `…/lite`)에 안드로이드 앱 0.3.x 로 들어간 뒤 「설정에 상시 상황인식이 없다」고 했다(2026-12-19 스크린샷: 설정 › 계정 › 연결의 「이 기기의 알림 · 켜짐」에 「시험 알림 보내기」만 있었다). 녹화 0811(`Screen_Recording_20261219_081152_Chrome.mp4`)은 이름부터 Chrome 의 녹화였다. 로그인 화면 → 「Google로 계속하기」 → 주소창이 있는 Chrome 의 Google 계정 고르기 → 그 뒤의 Lite 가 모두 Chrome 에서 이어졌다.

- 원인: 앱의 WebView 는 고른 서버 밖의 http(s) 주소를 모두 휴대폰 브라우저로 연다(다른 사이트 링크 규칙). Google 계정 화면도 그렇게 Chrome 으로 갔고, 로그인 뒤 돌아오는 `/auth/done` 도 Chrome 에서 열렸다. Chrome 의 Lite 에는 앱 다리(`window.AndroidBridge`)가 없다. 그래서 다리가 있어야 보이는 단추(「강력 알람 시험」 · 「앱 알람 설정 열기」 · 「상시 상황인식 설정」)가 보이지 않았다.
- 그대로 WebView 안에서 Google 을 열 수는 없다. Google 은 앱에 들어 있는 WebView 의 로그인을 막는다(disallowed_useragent — User-Agent 의 `; wv)` 등).
- 재현(에뮬레이터, main 의 APK, 이 change 의 시험 스택 — 가짜 Google 은 WebView 를 막는다): 「Google로 계속하기」 → `ChromeTabbedActivity`(따로 된 작업)에 가짜 Google → 허용 → Chrome 의 `/api/auth/google/callback` 이 「이 브라우저에서 시작한 연결 요청이 아니에요」(설치형 — 상태 쿠키는 WebView 에 있음). 게이트웨이에서는 Chrome 이 `/auth/done#access_token=…` 을 받고, 그 브라우저에 로그인이 있으면 Chrome 에서 Lite 를 계속 쓰게 된다(사용자의 경우). 어느 쪽이든 앱은 로그인되지 않는다(`openspec/specs/android-app/e2e/results/ag-e-00-*.png`).

## Goals / Non-Goals

**Goals:**
- 앱에서 「Google로 계속하기」를 누르면 Google 은 휴대폰 브라우저에서, 로그인 결과는 앱의 WebView 에.
- 설치형(Lite 자신의 Google 로그인) · 게이트웨이(ProcessGPT 의 Supabase 로그인) 둘 다 같은 길.
- 운영 설정(Supabase Redirect URLs · assetlinks.json · Google OAuth 클라이언트) 변경 없이.
- 넘기는 동안 세션이 다른 앱 · 브라우저 기록 · 서버 기록에 남지 않게.
- 앱이 그 브라우저로 로그인한 적이 있는 휴대폰에서, Chrome 의 Lite 를 쓰는 사람이 앱으로 갈 수 있게(「앱에서 열기」). 이 change 전의 앱으로 Chrome 에 남은 사람은 새 앱에서 한 번 로그인한 뒤부터 이 안내를 본다.

**Non-Goals:**
- iOS, Google 밖의 소셜 로그인.
- 앱 안에서 Google 계정을 고르는 네이티브 로그인(Credential Manager · Google Sign-In SDK) — 서버마다 OAuth 클라이언트가 달라 앱에 박을 수 없다.
- 옛 앱(다리에 `signInOutside` 가 없는 판)의 동작 — 웹은 예전처럼 주소를 연다.

## Decisions

### 1. 로그인은 Custom Tab 에서, 그 탭이 스스로 로그인을 시작한다

앱은 Google 주소를 직접 열지 않는다. `<서버>/auth/app#k=<공개 키>` 를 Custom Tab 으로 연다. 그 페이지(`AppSignIn.vue`)는 로그인 화면과 같은 판단으로 Google 로 간다(`googleStart` — 로그인 화면과 나눠 씀). 그래서 로그인의 상태(설치형의 상태 쿠키 · 시작 표시 `n`, 게이트웨이의 시작 표시)가 모두 그 탭 안에 있고, 돌아오는 `/auth/done` 도 같은 탭이 받는다. 서버 쪽 코드는 바뀌지 않는다.

**선택하지 않은 안:** WebView 가 `/api/auth/google/start` 로 가게 두고 그 뒤 Google 주소만 Custom Tab 으로 넘기기 — 상태 쿠키는 WebView 에, 콜백은 브라우저에 와서 재현과 같은 「시작한 연결 요청이 아니에요」가 된다. User-Agent 에서 `wv` 를 빼 WebView 에서 그대로 로그인하기 — Google 의 정책 위반이고, Google 은 User-Agent 말고도 WebView 를 가린다.

### 2. 돌아오는 길은 앱 전용 스킴 `pgptlite`, 이 앱의 패키지로만(intent://)

브라우저의 `/auth/done` 은 `intent://signin?…#Intent;scheme=pgptlite;package=org.uengine.pgptpro;S.browser_fallback_url=…;end` 로 간다. `package=` 가 있으니 Chrome 은 이 앱 말고는 아무 앱에도 넘기지 않는다(같은 스킴을 가로채려는 앱이 있어도). 앱이 없으면 그 브라우저의 로그인 화면으로 간다. 에뮬레이터의 Chrome 113 은 페이지가 스스로 연 이 주소로 바로 앱을 열었다(AG-E-01). 열지 않는 브라우저를 위해 「앱으로 돌아가기」 단추(누름 = 사람의 몸짓)를 함께 둔다.

**선택하지 않은 안:** App Links(https + `assetlinks.json`, 정식 키 지문 `DC:F0:83:75…2F:EC` 와 디버그 키) — Lite 서버는 회사마다 주소가 다르다(`*.process-gpt.io`, 설치형의 아무 도메인, 사내 IP, `localhost`). 와일드카드 확인은 뿌리 도메인의 파일과 설치 때 확인 성공에 기대고, 설치형 · 사내 서버는 확인할 수 없다. 운영에 파일을 게시해야 하는데 그 이득(가로채기 방지)은 2 · 3 으로 이미 얻는다. 그래서 이 change 에는 운영 반영(deploy.json · k8s PR)이 없다. Supabase `redirect_to` 를 앱 스킴으로 바꾸기 — 운영 Supabase 의 Redirect URLs 에 넣어야 하고 설치형에는 Supabase 로그인이 없다. 「주소창에 붙여 넣기」처럼 사람이 옮기는 방법 — 쓸 수 없다.

### 3. 세션은 그 로그인 하나에만 쓰는 키 쌍으로 봉해 넘긴다

앱은 로그인마다 RSA-2048 키 쌍을 만들어 공개 키만 탭 주소의 조각(#, 서버에 가지 않음)으로 준다. 브라우저는 WebCrypto 로 새 AES-GCM-256 키를 만들어 세션 JSON 을 암호화하고, 그 키를 RSA-OAEP(SHA-256 · MGF1 SHA-256)로 감싼다. 앱은 개인 키로만 연다. 넘어가는 주소에는 토큰이 없다. 그래서 Chrome 기록 · 다른 앱 · 서버 로그에 세션이 남지 않는다. 개인 키는 앱 전용 저장소에 그 탭의 값 `n` 과 함께 15분 둔다. 열리면 지우고, 열리지 않는 것이 오면(다른 키 · 고친 글자) 진짜를 기다리며 둔다. 브라우저는 세션을 자기 쪽에 저장하지 않는다. 같은 휴대폰의 브라우저가 따로 로그인되는 일은 없다.

**선택하지 않은 안:** 서버가 한 번 쓰는 코드를 맡아 두고 앱이 코드 + 검증 값으로 바꿔 가기(PKCE 식) — 서버 여러 대에서 같이 보는 저장소(DB 테이블 · SQL)가 필요하다. 이 설계는 서버에 상태를 더하지 않는다. 세션을 그대로 주소에 싣기 — 브라우저 기록에 남는다. 안드로이드 키스토어 키 — 키스토어의 OAEP 는 MGF1 SHA-1 만 되어 WebCrypto 와 맞추려면 SHA-1 로 낮춰야 한다. 한 번 쓰고 15분 뒤 버리는 키라 앱 전용 저장소로 충분하다.

### 4. 앱은 Lite 자신의 돌아오는 길로 WebView 에 넣는다

앱은 연 세션을 `<서버>/auth/done?n=<n>#<encodeURIComponent(JSON)>` 으로 WebView 에 연다. 이것은 설치형 로그인이 돌아오는 꼴과 같다. 그래서 WebView 의 `/auth/done` 은 늘 하던 검사를 그대로 한다. 검사하는 것은 그 탭이 시작한 값인지, 이미 로그인한 사람이 있는지, 게이트웨이의 회사 계정인지(`/api/me` 403)다. `n` 은 로그인 화면이 「Google로 계속하기」 때 자기 탭에 남긴 값이고, 앱은 그것을 개인 키와 함께 둔 것뿐이다. Custom Tab 은 앱 작업 위에 열리고, 돌아올 때 `LinkActivity` 가 `CLEAR_TOP | SINGLE_TOP` 으로 MainActivity 를 부르므로 닫힌다(에뮬레이터에서 작업의 활동 수 2 → 1).

**선택하지 않은 안:** 앱이 `evaluateJavascript` 로 localStorage 에 세션을 직접 넣기 — 웹의 검사(그 탭이 시작한 로그인 · 다른 사람 세션 막기 · 회사 계정)를 건너뛴다.

### 5. 「앱에서 열기」는 앱이 거쳐 간 브라우저에서만

브라우저의 `/auth/done` 이 앱에 넘길 때 그 브라우저의 localStorage 에 표시(`pgl-android-app`)를 남긴다. Custom Tab 은 Chrome 과 저장소를 나눠 쓴다. 이 브라우저가 무엇인지는 「앱 설치」 안내가 쓰는 판별(`src/installEnv.js` detect — 래퍼 앱 · 다른 앱 안의 브라우저 · 설치한 웹 앱 · 운영체제)을 그대로 쓴다. 래퍼 앱 표시는 앱의 User-Agent 가 함께 싣는 두 표시(`pgpt-pro-android/` · `pgpt-lite-android/`) 어느 쪽이든 받도록 넓혔다(spec-check 1회차 지적). 표시가 있는 안드로이드 브라우저이고, 그 판별이 앱 · 설치한 웹 앱 · 다른 앱 안의 브라우저가 아니라고 하면 화면 아래에 줄을 보인다. 그때는 「앱 설치」 카드(로그인 화면 · Home)를 스스로 띄우지 않는다. 같은 화면에 두 안내가 겹치지 않게 하기 위해서다. 「앱에서 열기」는 `intent://open?path=…&server=…` 이다. 앱은 경로만 받는다(물음표 · # 뒤는 버림). 다른 페이지가 이 주소로 앱 화면에 글을 띄우지 못하게 하기 위해서다. 그리고 고른 서버와 같을 때만 그 자리를 연다. ✕ 는 하루 동안 숨긴다.

**선택하지 않은 안:** `navigator.getInstalledRelatedApps()` — 회사마다 다른 주소의 웹 manifest 와 앱의 `asset_statements` 를 맞춰야 하고 확인 파일 게시가 필요하다. 표시 없이 안드로이드 Chrome 모두에 보이기 — 앱이 없는 사람에게 헛 안내가 된다.

## 그림

### 구조

```mermaid
classDiagram
  class LoginView["src/views/LoginView.vue"] {
    google() — 앱이면 askApp(startSignIn())
  }
  class AppSignIn["src/views/AppSignIn.vue (/auth/app)"] {
    keepAppKey(#k) · googleStart(cfg)
  }
  class AuthDone["src/views/AuthDone.vue (/auth/done)"] {
    takeAppKey() → handToApp(seal → intent://signin)
    그 밖은 예전 그대로(doneStep)
  }
  class appSignIn["src/appSignIn.js"] {
    canSignInOutside() askApp(n) googleStart(cfg)
    keepAppKey() takeAppKey() seal(k, value)
    returnUrl() openInAppUrl() markAppHere() offerOpenInApp()
  }
  class OpenInApp["src/components/OpenInApp.vue"] {
    「앱에서 열기」 줄
  }
  class MainActivity["android MainActivity"] {
    Bridge.signInOutside(n) → Custom Tab
    signInPage(intent) → /auth/done?n=…#세션
  }
  class LinkActivity["android LinkActivity (pgptlite://)"] {
    signin → SignInHandoff.open · loginOf
    open → EXTRA_OPEN
  }
  class SignInHandoff["android SignInHandoff · SignInStore"] {
    newKeys() startUrl() open() loginOf() doneUrl()
    put(n, key) peek() drop() · 15분
  }
  LoginView --> appSignIn
  AppSignIn --> appSignIn
  AuthDone --> appSignIn
  OpenInApp --> appSignIn
  LoginView ..> MainActivity : AndroidBridge.signInOutside(n)
  MainActivity --> SignInHandoff
  LinkActivity --> SignInHandoff
  AuthDone ..> LinkActivity : intent signin · package 고정
  OpenInApp ..> LinkActivity : intent open
  LinkActivity --> MainActivity : CLEAR_TOP · SINGLE_TOP
```

### 흐름 — 앱에서 Google 로그인

```mermaid
sequenceDiagram
  participant W as 앱 WebView (LoginView)
  participant A as 앱 (MainActivity · SignInStore)
  participant T as 휴대폰 브라우저 탭 (Custom Tab)
  participant G as Google (게이트웨이: Supabase → Google)
  participant L as LinkActivity
  W->>W: startSignIn() → n (그 탭의 sessionStorage)
  W->>A: AndroidBridge.signInOutside(n)
  A->>A: RSA 키 쌍 · put(n, 개인 키) 15분
  A->>T: <서버>/auth/app#k=<공개 키>
  T->>T: keepAppKey(k) · googleStart → 시작 표시(그 탭)
  T->>G: /api/auth/google/start?n=… 또는 Supabase authorize(redirect_to=/auth/done)
  G-->>T: /auth/done?n=…#<세션> 또는 /auth/done#access_token=…
  T->>T: takeSignIn ✓ · takeAppKey ✓ → seal(세션) · markAppHere()
  T->>L: intent://signin?v=1&k&iv&c (package=org.uengine.pgptpro)
  L->>L: peek() → open(개인 키) → loginOf ✓ → drop()
  L->>A: MainActivity(CLEAR_TOP) — 탭이 닫힘
  A->>W: loadUrl(<서버>/auth/done?n=<n>#<세션>)
  W->>W: takeSignIn(n) ✓ · doneStep → auth.set · /api/me → /chat
  alt 그 탭이 시작하지 않은 로그인 · 세션 없음
    T->>L: intent://signin?v=1&error=1
    L->>A: EXTRA_SIGN_IN_FAILED
    A->>W: /login?error=「Google 로그인을 마치지 못했어요. 다시 해 주세요.」
  else 열리지 않는 것(다른 키 · 고친 글자) · 키 없음(15분 지남)
    L->>A: EXTRA_SIGN_IN_FAILED (키는 남김 / 없음)
  else 옛 앱(signInOutside 없음)
    W->>T: 예전처럼 Google 주소 → 브라우저(바뀌지 않음)
  end
```

### 흐름 — 「앱에서 열기」

```mermaid
sequenceDiagram
  participant C as 휴대폰 Chrome 의 Lite
  participant L as LinkActivity
  participant A as MainActivity
  C->>C: offerOpenInApp(ua, bridge, standalone, pgl-android-app)
  C->>L: (누름) intent://open?path=/chat&server=<origin+BASE>
  L->>A: server 가 같으면 EXTRA_OPEN=path, 아니면 그냥
  A->>A: loadUrl(<서버>+path)
```

### 배포

배포 변화 없음 — 서버 · 파드 · 운영 설정은 그대로다. 앱 판(APK)과 웹 번들만 바뀐다. 운영 Supabase 의 Redirect URLs(`https://*.process-gpt.io/lite/**`)는 그대로 쓴다. assetlinks.json 은 쓰지 않는다.

## 여러 사용자 · 여러 대일 때

- 서버에 새 상태가 없다. 로그인의 상태는 예전처럼 그 탭(시작 표시)과 설치형 서버의 OAuth 상태가 갖는다(이 부분은 바뀌지 않음 — `lib/googleConnect.js` 의 메모리 상태는 이 change 전부터 한 대 기준이다). 키 쌍과 `n` 은 그 휴대폰의 앱에만 있다.
- 여러 사람 · 여러 회사: 키는 로그인 하나에만 쓰고 15분 뒤 버린다. 앱이 고른 서버의 주소로만 탭을 열고, 돌아온 세션은 그 서버의 `/auth/done` 이 검사한다. 다른 서버의 세션이 오면 그 서버가 받지 않는다(게이트웨이 `/api/me` 403 · 설치형의 토큰 검증).
- 앱 서버를 늘려도 결과가 같다(서버는 이 흐름을 알지 못한다).

## Risks / Trade-offs

- 브라우저가 페이지가 스스로 연 intent:// 를 막으면 사람이 「앱으로 돌아가기」를 한 번 눌러야 한다(Chrome 113 은 막지 않았다. 다른 브라우저 · 판은 확인하지 않음).
- WebCrypto 는 보안 문맥(https · localhost)에서만 된다. 사내 http 서버(`http://10.x…`)에서는 탭이 Google 로 가기 전에 「이 주소(https 아님)에서는 … 이메일로 계속해 주세요」를 보인다(스펙에 적음). 그런 서버는 이메일 코드 로그인을 쓴다.
- 두 번 누르면 보관 칸이 하나라 가장 나중의 로그인만 받는다(앞의 탭이 돌아오면 「마치지 못했어요」). 사람이 탭을 닫고 돌아오면 안내 줄이 사라져 다시 누를 수 있다.
- 앱 프로세스가 탭 사이에 죽으면 WebView 의 sessionStorage(`n`)가 사라질 수 있다 — 그때는 「이 창에서 시작한 로그인만…」 · 다시 로그인.
- 앱이 받는 주소는 누구나 보낼 수 있다(`exported` 활동). 봉한 것은 앱의 개인 키로만 열리고, 열리지 않으면 아무것도 바꾸지 않는다. `error=1` 은 그 순간의 로그인 화면에 한 줄을 띄울 뿐이다.
- 같은 안드로이드 파일(MainActivity · Manifest · build.gradle)을 고치는 열린 PR(#299 · #307 · android-nav-direct-route · android-release-publish)이 있다. 이 change 는 판 번호를 건드리지 않았다. 병합 순서에 따라 main 을 합칠 때 충돌을 풀어야 한다.

## 결과

- 단위: 웹 `server/test/appSignIn.test.js` 7/7(키 보관 · 한 번 · 30분, 봉함 ↔ node:crypto 열기, intent 주소, 「앱에서 열기」 조건, JVM 벡터), 앱 JVM `SignInHandoffTest` 5/5(웹의 seal 로 만든 벡터를 앱이 염 · 다른 키 · 고친 글자 · 토큰 없음 · 돌아오는 길 꼴) + 기존 48/48.
- 화면(Playwright, 실제 Lite 화면 · 가짜 다리): `e2e/tests/feature/android-sign-in.spec.js` AG-F-01~05, 회귀 `auth-done.spec.js` F-AD-01~04.
- 에뮬레이터(실제 앱 · Chrome 113 Custom Tab · 가짜 Google): AG-E-00(고치기 전 재현) · 01~04 — `openspec/specs/android-app/e2e/README.md`. AG-E-04 에서 찾은 것(진행 중인 로그인이 없을 때 온 `pgptlite://signin` 이 로그인한 앱을 로그인 화면으로 보냄)은 고쳤다 — 이제는 앞으로 오기만 한다.
- spec-check 1회차(고칠 것 1 · 물을 것 1): 「앱에서 열기」 판별을 `installEnv.detect` 로 합침 · 래퍼 표시 두 개 · 「앱 설치」 카드와 겹치지 않게 · 앱 주소의 경로만 · 서버가 같을 때만 · https 아닌 주소 안내 · 탭을 닫고 돌아옴 · 두 번 누름 · tasks.md 를 고쳤다. 물을 것(「앱에서 열기」를 누구에게)은 결정 5 대로 두고 오케스트레이터에 올렸다. 2회차(고칠 것 2): install-nudge 수정 델타를 더하고, 카드를 띄우지 않는 조건을 「앱에서 열기」와 같은 브라우저(포털 앱 창 · 설치한 웹 앱 · 앱 속 브라우저 제외)로 좁혔다.
