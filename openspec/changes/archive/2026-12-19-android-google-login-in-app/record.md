# 기록
- 검증 · 2026-12-19 09:19 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 09:31 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 09:35 · 단계 A+B · 통과 (verify.md)

## 구현 · 시험(2026-12-19)

- 원인: 앱 WebView 가 고른 서버 밖 주소를 모두 휴대폰 브라우저로 연다 — Google 계정 화면과 돌아오는 `/auth/done` 이 Chrome 에서 열려 Lite 가 Chrome 에 남았고(앱 다리 없음), 설치형은 Chrome 의 콜백이 거절됐다. 재현: 에뮬레이터 main APK(`openspec/specs/android-app/e2e/results/ag-e-00-*.png`).
- 고친 것: Custom Tab 로그인 → 브라우저 `/auth/done` 이 세션을 앱의 일회용 키로 봉해 `intent://signin`(이 앱 패키지만) → 앱이 Lite 자신의 돌아오는 길로 WebView 에. 「앱에서 열기」 줄. 운영 설정(Supabase Redirect URLs · assetlinks.json) 변경 없음 — deploy.json 없음.
- 시험: 웹 단위 AG-U 7/7(+ installNudge · i18n 24/24), 앱 JVM 5/5(+ 48/48), Playwright 9/9(AG-F-01~05 · 회귀 F-AD-01~04), 에뮬레이터 AG-E-00 · 01~04(AVD `pgpt-signin` — 기존 `pgpt` AVD 는 zygote 가 계속 죽어 부팅되지 않아 새로 만듦).
- 에뮬레이터에서 찾아 고친 것: 진행 중인 로그인이 없을 때 다른 곳에서 보낸 `pgptlite://signin` 이 로그인한 앱을 로그인 화면으로 보냄 → 앞으로 오기만. 로그인 화면에서 「앱에서 열기」가 `/login` 을 열던 것 → `/chat`.
- spec-check: 1회차 고칠 것 1 · 물을 것 1, 2회차 고칠 것 2, 3회차 통과(verify.md). 물을 것(「앱에서 열기」를 누구에게)은 design 결정 5(앱이 그 브라우저로 로그인한 적이 있을 때만)대로 두었다 — 오케스트레이터 보고에 남김.
- 같은 안드로이드 파일을 고치는 열린 PR(#299 · #307 · android-nav-direct-route · android-release-publish) — 판 번호는 건드리지 않음. 병합 순서에 따라 main 을 합칠 때 충돌을 풀어야 함.

## 영상

- 데모(1:11 · 일부 공개 · uEngine): https://youtu.be/2vwvVHsw3nE — 이 작업 트리 코드로 띄운 Lite(BFF :8843 · `vite build` 로 고정한 웹 :5243, `e2e/android/sign-in-stack.mjs`)와 이 작업 트리의 디버그 APK 를 에뮬레이터(AVD `pgpt-signin`, Android 14 arm64, Chrome 113)에서 `adb shell screenrecord` 로 찍었다. 처음 켠 앱 → 서버 연결 → 로그인 화면 「Google로 계속하기」 → 휴대폰 브라우저 탭(Custom Tab)의 Google 화면 → 허용 → 탭이 닫히고 앱이 로그인된 Home(가나시 — 지어낸 도시) → 프로필 › 계정 › 연결의 「상시 상황인식 설정」 → 앱의 상시 상황인식 화면 → 같은 휴대폰 Chrome 의 「앱에서 열기」 → 앱. 가로 16:9(휴대폰은 가로 틀 안), 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra 로 다듬음.
  - 대역: Google 화면은 시험용 가짜 Google(`server/test/fixtures/fake-google.mjs`, 이 맥의 로컬 서버)이다 — 나레이션 첫 절과 설명란에 밝힘. 사람(윤가람)은 지어낸 이름. 에뮬레이터 WebView 의 로그인 화면 하늘이 어둡게 그려짐(에뮬레이터 그래픽 — 실기기 녹화 0811 에서는 정상).
- 구현 설명(2:17 · 일부 공개 · uEngine): https://youtu.be/IkqNu7DpR-o — 문제(슬라이드) · 원인 · 구성도(앱 · 휴대폰 브라우저 탭 · 로그인 서버, 새로 만듦/고침/그대로) · 흐름 7단계 · 고르지 않은 안과 독립 검토 · 에뮬레이터에서 고친 것 · 실제 앱 화면 네 장 · 시험 결과와 하지 않은 것.
- 사진: `openspec/specs/android-app/e2e/results/android-google-login-demo-ko-frame-01~04.webp`(최종본 — Custom Tab 의 Google · 앱으로 돌아와 로그인 · 앱 전용 단추 · Chrome 의 「앱에서 열기」), 시험 사진 `ag-e-*.png` · `ag-f-*.png`.
- 제작 파일 삭제 · 2026-12-19 10:46 · 25곳 · 75MB (`pgpt-pro/demo/product/android-google-login-demo-ko` 폴더 전체 — 녹화 · 합성 · 나레이션 · 최종본 · record.mjs · compose.py, `pgpt-pro/demo/explain/` 의 `android-google-login-explain-ko` 도해 7 · 그림 7 · 나레이션 · 미리 보기 · 최종본 4 · 대본, 업로드 목록, /tmp 의 녹화용 웹 빌드)

## 검수 요청

- 검수 요청 · 2026-12-19 10:43
