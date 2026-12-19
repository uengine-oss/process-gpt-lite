# 작업 — android-google-login-in-app

구현 뒤 역으로 적은 검증 목록이다(PO 요청 — 곧바로 구현). 각 항목은 스펙 델타의 요구 · 시나리오와 시험 ID 를 잇는다.

- [x] 1. 고치기 전 재현 — main 의 APK 로 에뮬레이터에서 Google 로그인이 Chrome 으로 빠지고 앱이 로그인되지 않음(AG-E-00, `openspec/specs/android-app/e2e/results/ag-e-00-*.png`)
- [x] 2. 봉함 · 여는 법 — 웹 seal ↔ node:crypto, 키 보관 · 한 번 · 30분, intent 주소 꼴(AG-U `server/test/appSignIn.test.js`) · 「앱의 Google 로그인은 …」 · google-connect MODIFIED
- [x] 3. 앱이 웹의 seal 로 만든 벡터를 염, 다른 키 · 고친 글자 · 토큰 없음은 거절, 돌아오는 길 꼴(AG-J `SignInHandoffTest`) · 시나리오 「AG-J 다른 키로 봉했거나 고친 것은 열리지 않는다」
- [x] 4. 실제 Lite 화면 — 앱 로그인 화면은 WebView 안에서 Google 로 가지 않음 · 휴대폰 브라우저의 설치형 · 게이트웨이 로그인이 앱으로 봉해 넘어감 · 시작하지 않은 로그인은 실패만 · 「앱에서 열기」 조건 · 「앱 설치」 카드 대신(AG-F-01~05 `e2e/tests/feature/android-sign-in.spec.js`, install-nudge 수정)
- [x] 5. 기존 로그인 완료 화면 회귀 — F-AD-01~04(`e2e/tests/feature/auth-done.spec.js`) · 「앱 설치」 안내 단위(`server/test/installNudge.test.js`)
- [x] 6. 실제 앱(에뮬레이터, Chrome 113 Custom Tab, 가짜 Google) — 로그인 → 앱으로 돌아옴 → 설정의 「상시 상황인식 설정」(AG-E-01), Chrome 의 「앱에서 열기」(AG-E-02), 탭을 닫고 돌아옴(AG-E-03), 다른 곳에서 보낸 앱 주소(AG-E-04)
- [x] 7. 스펙 델타 · design.md(구현에 맞춰) · spec-check
- [x] 8. 영상 두 편(데모 · 구현 설명) — record.md 「## 영상」
