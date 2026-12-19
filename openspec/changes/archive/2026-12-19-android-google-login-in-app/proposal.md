# 안드로이드 앱에서 Google 로그인하면 Chrome 으로 빠지는 것 고침(앱으로 돌아와 앱 화면에서 로그인)

## 요청

> (채팅 2026-12-19 08:22 · 사용자 스크린샷과 녹화 0811 분석) 안드로이드 앱에서 「Google로 계속하기」를 누르면 앱 WebView 가 다른 도메인(accounts.google.com)을 외부 브라우저(Chrome)로 연다(MainActivity.shouldOverrideUrlLoading → ACTION_VIEW). Google 로그인 뒤 돌아오는 곳도 Chrome 이라, 사람은 앱이 아닌 Chrome 에서 Lite 를 쓰게 된다. 그 페이지에는 앱 다리(window.AndroidBridge)가 없어 「강력 알람 시험」 · 「상시 상황인식 설정」 같은 앱 전용 단추가 보이지 않는다.
> > 사용자: 「https://www.uengine.org/docs/process-gpt-lite/tour.html#안드로이드-앱의-상시-상황인식 에 있는 설정이 없다. 지금 구글 드라이브에 올려진 안드로이드 앱에는」(스크린샷: 설정 › 계정 › 연결 — 「이 기기의 알림 · 켜짐」에 「시험 알림 보내기」만 있음)

- 받은 때: 2026-12-19 08:26 · 받은 곳: 채팅
- 요청자 역할: PO(proposal 승인 없이 곧바로 구현)
- 유형: 결함 수정

## 해석한 의도
안드로이드 앱에서 Google 로 로그인해도 **앱 안에서 로그인이 끝나고 앱 화면으로 돌아와야** 한다. 지금은 Chrome 으로 나가 거기서 Lite 를 쓰게 되어, 앱 기능(상시 상황인식 · 강력 알람 · 길 안내 · 알림 다리)이 모두 빠진다.

## Why
Google 은 WebView 안 로그인을 막으므로(disallowed_useragent) 바깥 브라우저가 필요하지만, 끝나면 앱으로 세션을 넘겨받아야 한다. 이게 빠져 앱의 거의 모든 기능이 쓰이지 않고 있다.

## What Changes
- Google 로그인은 Chrome Custom Tab(또는 시스템 브라우저)에서 하고, 끝나면 앱 링크(https App Links 또는 앱 전용 스킴)로 앱에 돌아와 그 세션(Supabase PKCE code · 토큰)을 WebView 에 넣는다. Lite 웹은 「앱 안에서 연 로그인」이면 돌아갈 주소를 앱으로 준다.
- 이메일 코드 로그인 등 다른 외부 주소 열기 규칙은 그대로(외부 링크는 계속 브라우저로).
- 앱이 Chrome 으로 빠졌을 때 사용자가 알 수 있게(웹 화면이 「앱에서 열기」 안내 — 앱이 깔린 안드로이드 Chrome 이면).
- 시험: 에뮬레이터에서 Google 로그인 흐름(대역 OAuth 제공자 · 로컬 Supabase)으로 앱에 돌아와 AndroidBridge 가 있는 화면에 로그인된 것까지.

## 범위 밖
iOS. Google 외 소셜 로그인 추가.

## 확인할 것 · 위임 판단
- Supabase 의 redirect URL 허용 목록 · App Links(assetlinks.json, 서명 지문 — 정식 키 DC:F0:83:75…2F:EC 와 디버그 키 둘 다)를 운영에 넣어야 하면 deploy.json · k8s PR 로.

## 구현에서 정한 것(위임 판단 · 2026-12-19)
- 돌아오는 길: 앱 전용 스킴 `pgptlite` 를 이 앱의 패키지로만 가는 intent:// 로 쓴다(design 결정 2). App Links(assetlinks.json · 서명 지문)와 Supabase Redirect URLs 변경은 쓰지 않는다. 그래서 운영 반영(deploy.json · k8s PR)은 없다.
- 세션을 넘기는 방법: Supabase PKCE 코드를 앱으로 넘기지 않는다. 브라우저가 로그인을 마치면 그 세션을 이 로그인 하나에만 쓰는 앱의 키로 봉해 넘긴다(design 결정 3). 게이트웨이의 `redirect_to` 는 그대로다.
- 「앱에서 열기」: 앱이 그 브라우저로 로그인한 적이 있는 안드로이드 브라우저에만 보인다(design 결정 5). 앱이 깔렸는지를 운영 설정 없이 알 수 있는 유일한 표시다. 앱이 없는 사람에게 헛 안내를 하지 않는다.

## Capabilities
- Modified: `android-app`(추가 2), `google-connect`(수정 1 — 「로그인 완료 화면은 그 창에서 시작한 로그인만 받는다」), `install-nudge`(수정 2 — 래퍼 표시 · 앱이 거쳐 간 Android 브라우저는 카드 대신 「앱에서 열기」)

## Impact
- 안드로이드 앱(APK): 로그인 흐름 · 앱 전용 스킴 · Custom Tab 라이브러리.
- 웹 번들: 로그인 화면 · `/auth/app`(새 화면) · `/auth/done` · 「앱에서 열기」 줄 · 「앱 설치」 카드 조건.
- 서버 · API · DB · 운영 설정: 바뀌지 않음.
