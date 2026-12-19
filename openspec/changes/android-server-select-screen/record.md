# 기록
- 검증 · 2026-12-19 10:01 · 단계 A+B · 통과 (verify.md)

## 구현 · 시험(2026-12-19)

- 원인: 앱 테마(`Theme.AppCompat.DayNight`)가 어두운 휴대폰에서 주소 칸의 글자색 · 자리 표시 글 색을 흰색에 가깝게 바꾸는데, 칸 상자는 코드로 흰색 — 흰 칸에 흰 글자(대비 1:1). 커서만 테마 강조색이라 보였다. 재현: 에뮬레이터 main APK · `cmd uimode night yes`(`openspec/specs/android-app/e2e/results/as-e-00-before-dark-field-invisible.png`).
- 고친 것: 화면의 모든 색을 밝은 · 어두운 두 벌로 한 곳에 둠(`SetupLook` — 칸 · 글자 · 자리 표시 · 커서 · 단추 · 바탕). 첫 화면을 Lite 로그인 화면처럼(하늘빛 그러데이션 · 「process gpt」 글자 · 둥근 칸 · 가운데 정렬 · 최대 너비). 첫 실행에서는 서버만 — 강력 알람 · 상시 상황인식 절은 앱 안 「서버 · 알람 설정」에만, 알림을 허용하면 한 줄 안내(토스트). 칸에 id 를 주어 돌려도 친 주소가 남음.
- 시험: 앱 JVM `SetupLookTest` 4/4(칸 글자 · 단추 7:1 이상, 그 밖 4.5:1, 자리 표시 3:1, 예전 흰 칸 흰 글자 1.1 미만 — 모두 52/52), 에뮬레이터 AS-E-00 재현 · 01 어두운 테마 · 02 밝은 테마 · 가로 · 03 허용 뒤 한 줄 · 설정의 두 절(AVD `pgpt-signin`, Android 14).
- 에뮬레이터에서 찾아 고친 것: 밝은 테마의 흐린 글 대비 3.75 → 하늘 윗색을 밝히고 글 진하기 85 · 80% 로(4.5 이상). 가로로 돌리면 친 주소가 지워짐 → 칸에 view id. 허용 뒤 안내가 두 줄에서 잘림 → 문구를 줄임.
- spec-check: 1회차 통과(verify.md).
- 같은 안드로이드 파일(`SetupActivity.kt` · `MainActivity.kt` · strings)을 고치는 열린 PR(#299 · #307 · android-nav-direct-route · android-release-publish · #311 android-google-login-in-app · 같은 녹화의 awareness-discoverable · notification-urgency-levels) — 판 번호는 건드리지 않음. 병합 순서에 따라 main 을 합칠 때 충돌을 풀어야 함.

## 영상

- 데모(1:07 · 일부 공개 · uEngine): https://youtu.be/uwyaiBB9m_k — 이 작업 트리의 디버그 APK 를 에뮬레이터(AVD `pgpt-signin`, Android 14)에서 `adb shell screenrecord` 로 찍었다. 고치기 전 첫 화면(같은 에뮬레이터의 main APK 사진 AS-E-00) → 어두운 테마로 처음 켬 · 주소를 치면 보임 → 연결 · 알림 허용 → 한 줄 안내 → 앱 안 「서버 · 알람 설정」의 두 절 → 밝은 테마로 처음 켬 → 가로로 돌려도 주소가 남음. 가로 16:9(휴대폰은 가로 틀 안), 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra 로 다듬음.
- 구현 설명(1:46 · 일부 공개 · uEngine): https://youtu.be/fAE9n44yNT4 — 문제 · 원인(테마가 정한 글자색 · 코드가 정한 흰 칸) · 구성(SetupLook 한 곳 · 첫 실행과 설정의 차이) · 고르지 않은 안 · 대비 시험 · 실제 앱 화면 · 시험 결과.
- 사진: `openspec/specs/android-app/e2e/results/android-server-select-demo-ko-frame-01~04.webp`(최종본 — 고치기 전 · 어두운 테마에서 보이는 주소 · 허용 뒤 한 줄 · 밝은 테마), 시험 사진 `as-e-*.png`.
- 제작 파일 삭제 · 2026-12-19 11:41 · 24곳 · 79MB (`pgpt-pro/demo/product/android-server-select-demo-ko` 폴더 전체 — 녹화 · 합성 · 고치기 전 그림 · 나레이션 · 최종본 · record.mjs · 대본, `pgpt-pro/demo/explain/` 의 `android-server-select-explain-ko` 도해 6 · 그림 6 · 나레이션 · 미리 보기 · 최종본 4 · 대본, 업로드 목록, /tmp 의 프레임 · 시험 APK)

## 검수 요청

- 검수 요청 · 2026-12-19 11:37
